// ============================================================
// BITÁCORA DE AUDITORÍA (audit_log) — SOLO LECTURA (NOM-004-SSA3)
// Exclusivo para rol 'admin'. No expone rutas de modificación ni borrado.
// ============================================================

import { Router, Response } from 'express';
import pool from '../config/database';
import { authenticate, authorize } from '../middleware/auth';
import { AuthRequest } from '../types';

const router = Router();
router.use(authenticate);
router.use(authorize('admin'));

// GET /api/auditoria — Consulta cronológica con filtros (estrictamente solo lectura)
router.get('/', async (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  try {
    const accion = typeof req.query.accion === 'string' ? req.query.accion.trim().toUpperCase() : '';
    const tabla = typeof req.query.tabla === 'string' ? req.query.tabla.trim() : '';
    const idUsuarioRaw = typeof req.query.id_usuario === 'string' ? req.query.id_usuario.trim() : '';
    const desde = typeof req.query.desde === 'string' ? req.query.desde.trim() : '';
    const hasta = typeof req.query.hasta === 'string' ? req.query.hasta.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const limitParsed = parseInt(String(req.query.limit || '50'), 10);
    const offsetParsed = parseInt(String(req.query.offset || '0'), 10);
    const limit = Number.isFinite(limitParsed) ? Math.min(Math.max(limitParsed, 1), 200) : 50;
    const offset = Number.isFinite(offsetParsed) ? Math.max(offsetParsed, 0) : 0;

    const conditions: string[] = [];
    const params: any[] = [];

    if (accion) {
      params.push(accion);
      conditions.push(`UPPER(a.accion) = $${params.length}`);
    }
    if (tabla) {
      params.push(tabla);
      conditions.push(`a.tabla = $${params.length}`);
    }
    if (idUsuarioRaw && /^\d+$/.test(idUsuarioRaw)) {
      params.push(parseInt(idUsuarioRaw, 10));
      conditions.push(`a.id_usuario = $${params.length}`);
    }
    if (desde) {
      params.push(desde);
      conditions.push(`a.fecha_hora >= $${params.length}::timestamptz`);
    }
    if (hasta) {
      params.push(hasta);
      conditions.push(`a.fecha_hora <= ($${params.length}::date + INTERVAL '1 day')`);
    }
    if (q) {
      params.push(`%${q}%`);
      const pIdx = `$${params.length}`;
      conditions.push(`(
        COALESCE(u.username, '') ILIKE ${pIdx}
        OR COALESCE(pm.nombre, '') ILIKE ${pIdx}
        OR COALESCE(pm.apellido_paterno, '') ILIKE ${pIdx}
        OR COALESCE(a.tabla, '') ILIKE ${pIdx}
        OR COALESCE(a.accion, '') ILIKE ${pIdx}
        OR COALESCE(HOST(a.ip_address), a.ip_address::text, '') ILIKE ${pIdx}
        OR COALESCE(a.id_registro::text, '') ILIKE ${pIdx}
        OR COALESCE(a.id_usuario::text, '') ILIKE ${pIdx}
      )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const dataParams = [...params, limit, offset];
    const limitIdx = `$${params.length + 1}`;
    const offsetIdx = `$${params.length + 2}`;

    const [rowsRes, countRes, resumenRes, catRes] = await Promise.all([
      pool.query(
        `SELECT
          a.id_log,
          a.id_usuario,
          u.username,
          COALESCE(
            NULLIF(TRIM(CONCAT_WS(' ', pm.nombre, pm.apellido_paterno, pm.apellido_materno)), ''),
            u.username,
            'Sistema'
          ) AS nombre_completo,
          r.nombre AS rol,
          a.accion,
          a.tabla,
          a.id_registro,
          a.datos_anteriores,
          a.datos_nuevos,
          COALESCE(HOST(a.ip_address), a.ip_address::text) AS ip_address,
          a.user_agent,
          a.fecha_hora
        FROM audit_log a
        LEFT JOIN usuarios u ON a.id_usuario = u.id_usuario
        LEFT JOIN roles r ON u.id_rol = r.id_rol
        LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
        ${whereClause}
        ORDER BY a.fecha_hora DESC, a.id_log DESC
        LIMIT ${limitIdx} OFFSET ${offsetIdx}`,
        dataParams
      ),
      pool.query(
        `SELECT COUNT(*)::INT AS total
         FROM audit_log a
         LEFT JOIN usuarios u ON a.id_usuario = u.id_usuario
         LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
         ${whereClause}`,
        params
      ),
      pool.query(
        `SELECT
          COUNT(*)::INT AS total,
          COUNT(*) FILTER (WHERE UPPER(accion) = 'UPDATE')::INT AS updates,
          COUNT(*) FILTER (WHERE UPPER(accion) IN ('INSERT', 'UPSERT'))::INT AS inserts,
          COUNT(*) FILTER (WHERE UPPER(accion) IN ('DELETE', 'DEACTIVATE'))::INT AS deletes,
          COUNT(*) FILTER (WHERE UPPER(accion) IN ('LOGIN', 'LOGOUT'))::INT AS sesiones
         FROM audit_log`
      ),
      pool.query(
        `SELECT
          ARRAY(SELECT DISTINCT tabla FROM audit_log WHERE tabla IS NOT NULL ORDER BY tabla) AS tablas,
          ARRAY(SELECT DISTINCT UPPER(accion) FROM audit_log WHERE accion IS NOT NULL ORDER BY 1) AS acciones`
      ),
    ]);

    res.json({
      success: true,
      data: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      limit,
      offset,
      resumen: resumenRes.rows[0] || { total: 0, updates: 0, inserts: 0, deletes: 0, sesiones: 0 },
      tablas: catRes.rows[0]?.tablas || [],
      acciones: catRes.rows[0]?.acciones || [],
    });
  } catch (err) {
    console.error('Error al consultar bitácora de auditoría:', err);
    res.status(500).json({ success: false, error: 'Error al consultar la bitácora de auditoría' });
  }
});

export default router;
