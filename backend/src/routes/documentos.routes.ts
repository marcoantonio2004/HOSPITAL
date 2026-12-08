// ============================================================
// RUTAS DE LOS 15 DOCUMENTOS OFICIALES Y GENERACIÓN DE PDF
// Hospital General San Felipe del Progreso — Cumplimiento NOM-004-SSA3
// ============================================================

import { Router, Response } from 'express';
import pool from '../config/database';
import { authenticate, authorize } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { AuthRequest } from '../types';
import { PDFGeneratorService } from '../services/pdfGenerator';
import { OfficialPdfService } from '../services/officialPdfService';
import { LogoConfigService } from '../services/logoConfig';

const router = Router();
router.use(authenticate);

/** Helper para obtener paciente con edad calculada de un encuentro */
async function getPacientePorEncuentro(encuentroId: string | number) {
  const query = `
    SELECT
      e.*,
      p.*,
      DATE_PART('year', AGE(CURRENT_DATE, p.fecha_nacimiento))::INT AS edad,
      DATE_PART('month', AGE(CURRENT_DATE, p.fecha_nacimiento))::INT AS edad_meses,
      DATE_PART('day', AGE(CURRENT_DATE, p.fecha_nacimiento))::INT AS edad_dias
    FROM encuentro e
    JOIN paciente p ON e.id_paciente = p.id_paciente
    WHERE e.id_encuentro = $1
  `;
  const res = await pool.query(query, [encuentroId]);
  return res.rows[0] || null;
}

/** Valida y normaliza el firmante legal según la mayoría de edad del paciente */
async function validarYNormalizarFirmante(
  encuentroId: string | number,
  nombreRaw: any,
  parentescoRaw: any,
  defaultParentescoAdulto: string | null = 'Titular'
): Promise<{ nombre: string | null; parentesco: string | null; error?: string }> {
  const paciente = await getPacientePorEncuentro(encuentroId);
  const nombreLimpio = nombreRaw !== undefined && nombreRaw !== null
    ? String(nombreRaw).replace(/\s+/g, ' ').trim().toUpperCase() || null
    : null;
  const parentescoLimpio = parentescoRaw !== undefined && parentescoRaw !== null
    ? String(parentescoRaw).trim() || null
    : null;

  if (!paciente) {
    return { nombre: nombreLimpio, parentesco: parentescoLimpio || defaultParentescoAdulto };
  }

  const esMenor = paciente.edad !== null && paciente.edad !== undefined && Number(paciente.edad) < 18;
  const nombrePac = `${paciente.nombre || ''} ${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''}`
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  if (esMenor) {
    if (nombreLimpio && nombrePac && nombreLimpio === nombrePac) {
      return {
        nombre: nombreLimpio,
        parentesco: parentescoLimpio,
        error: 'En pacientes menores de edad, el formato debe ser firmado por el padre, madre, tutor legal o familiar responsable.',
      };
    }
    const parMenor =
      parentescoLimpio && parentescoLimpio.toLowerCase() !== 'titular'
        ? parentescoLimpio
        : String(paciente.tutor_parentesco || paciente.contacto_emergencia_parentesco || 'Padre/Madre').trim();
    return {
      nombre: nombreLimpio,
      parentesco: parMenor.toLowerCase() === 'titular' ? 'Padre/Madre' : parMenor,
    };
  }

  return {
    nombre: nombreLimpio,
    parentesco: parentescoLimpio || defaultParentescoAdulto,
  };
}

let planificacionTablesEnsured = false;
async function ensurePlanificacionFamiliarTables(): Promise<void> {
  if (planificacionTablesEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS doc_anticoncepcion_quirurgica (
      id_aqf SERIAL PRIMARY KEY,
      id_encuentro INT NOT NULL UNIQUE REFERENCES encuentro(id_encuentro) ON DELETE CASCADE,
      unidad_medica VARCHAR(200) DEFAULT 'Hospital General San Felipe del Progreso',
      fecha DATE DEFAULT CURRENT_DATE,
      hora VARCHAR(15),
      direccion_unidad TEXT,
      telefono_unidad VARCHAR(40),
      ocupacion VARCHAR(150),
      estado_civil VARCHAR(50),
      domicilio_paciente TEXT,
      telefono_paciente VARCHAR(40),
      nombre_quien_autoriza VARCHAR(200),
      testigo1_nombre VARCHAR(200),
      testigo2_nombre VARCHAR(200),
      firmado BOOLEAN DEFAULT FALSE,
      fecha_firma TIMESTAMPTZ,
      firmado_por INT REFERENCES usuarios(id_usuario),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS doc_consentimiento_anticonceptivo (
      id_cons_anti SERIAL PRIMARY KEY,
      id_encuentro INT NOT NULL UNIQUE REFERENCES encuentro(id_encuentro) ON DELETE CASCADE,
      unidad_medica VARCHAR(200) DEFAULT 'Hospital General San Felipe del Progreso',
      fecha DATE DEFAULT CURRENT_DATE,
      nombre_aceptante VARCHAR(200),
      metodo_anticonceptivo VARCHAR(250),
      personal_salud_nombre VARCHAR(200),
      personal_salud_cedula VARCHAR(40),
      testigo_nombre VARCHAR(200),
      firmado BOOLEAN DEFAULT FALSE,
      fecha_firma TIMESTAMPTZ,
      firmado_por INT REFERENCES usuarios(id_usuario),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  planificacionTablesEnsured = true;
}

// ============================================================
// 4.1 AVISO DE PRIVACIDAD
// ============================================================
router.get('/encuentros/:id/aviso-privacidad', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_aviso_privacidad WHERE id_encuentro = $1 ORDER BY id_aviso DESC LIMIT 1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener aviso de privacidad:', err);
    res.status(500).json({ success: false, error: 'Error al obtener aviso de privacidad' });
  }
});

router.post('/encuentros/:id/aviso-privacidad', authorize('admin', 'admision', 'medico'), async (req: AuthRequest, res: Response) => {
  const data = req.body;
  try {
    const firmante = await validarYNormalizarFirmante(req.params.id, data.firma_nombre, data.firma_parentesco, 'Titular');
    if (firmante.error) {
      return res.status(400).json({ success: false, error: firmante.error });
    }

    const result = await pool.query(
      `INSERT INTO doc_aviso_privacidad (
        id_encuentro, autoriza_transferencia, unidad_medica, municipio, fecha,
        firmado, fecha_firma, firmado_por, firma_nombre, firma_parentesco,
        huella_registrada, urgencia_vital_pendiente
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id_encuentro) DO UPDATE SET
        autoriza_transferencia = EXCLUDED.autoriza_transferencia,
        unidad_medica = EXCLUDED.unidad_medica,
        municipio = EXCLUDED.municipio,
        fecha = EXCLUDED.fecha,
        firmado = EXCLUDED.firmado, 
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        firma_nombre = EXCLUDED.firma_nombre,
        firma_parentesco = EXCLUDED.firma_parentesco,
        huella_registrada = EXCLUDED.huella_registrada,
        urgencia_vital_pendiente = EXCLUDED.urgencia_vital_pendiente,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id,
        data.autoriza_transferencia !== false,
        data.unidad_medica || 'Hospital General San Felipe del Progreso',
        data.municipio || 'San Felipe del Progreso',
        data.fecha || new Date(),
        data.firmado !== false,
        data.firmado ? new Date() : null,
        req.user?.id_usuario || null,
        firmante.nombre,
        firmante.parentesco,
        data.huella_registrada || false,
        data.urgencia_vital_pendiente || false,
      ]
    );

    await logAudit(req, 'UPSERT', 'doc_aviso_privacidad', result.rows[0].id_aviso, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar aviso de privacidad:', err);
    res.status(500).json({ success: false, error: 'Error al guardar aviso de privacidad' });
  }
});

router.delete('/encuentros/:id/aviso-privacidad', authorize('admin', 'admision', 'medico'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_aviso_privacidad WHERE id_encuentro = $1 RETURNING id_aviso', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Aviso de privacidad no encontrado' });
    res.json({ success: true, message: 'Aviso de privacidad eliminado correctamente' });
  } catch (err) {
    console.error('Error al eliminar aviso de privacidad:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar aviso de privacidad' });
  }
});

// ============================================================
// 4.2 CONSENTIMIENTO INFORMADO
// ============================================================
router.get('/encuentros/:id/consentimientos-oficiales', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_consentimiento_informado WHERE id_encuentro = $1 ORDER BY id_consentimiento DESC',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('Error al obtener consentimientos:', err);
    res.status(500).json({ success: false, error: 'Error al obtener consentimientos' });
  }
});

router.post('/encuentros/:id/consentimientos-oficiales', authorize('admin', 'medico', 'admision'), async (req: AuthRequest, res: Response) => {
  const data = req.body;
  try {
    const firmante = await validarYNormalizarFirmante(req.params.id, data.familiar_nombre, data.familiar_parentesco, null);
    if (firmante.error) {
      return res.status(400).json({ success: false, error: firmante.error });
    }

    const result = await pool.query(
      `INSERT INTO doc_consentimiento_informado (
        id_encuentro, unidad_medica, lugar, fecha, hora, ocupacion, servicio,
        diagnosticos_clinicos, estudios_previos, actos_anestesicos, tratamiento_medico,
        tratamiento_quirurgico, riesgos_complicaciones, personal_medico_nombre,
        personal_medico_cedula, familiar_nombre, familiar_parentesco,
        testigo1_nombre, testigo2_nombre, firmado, fecha_firma, firmado_por
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
      RETURNING *`,
      [
        req.params.id,
        data.unidad_medica || 'Hospital General San Felipe del Progreso',
        data.lugar || 'San Felipe del Progreso, México',
        data.fecha || new Date(),
        data.hora || '12:00',
        data.ocupacion || null,
        data.servicio || 'Cirugía General',
        data.diagnosticos_clinicos || null,
        data.estudios_previos || null,
        data.actos_anestesicos || null,
        data.tratamiento_medico || null,
        data.tratamiento_quirurgico || null,
        data.riesgos_complicaciones || null,
        data.personal_medico_nombre || req.user?.username,
        data.personal_medico_cedula || null,
        firmante.nombre,
        firmante.parentesco,
        data.testigo1_nombre ? String(data.testigo1_nombre).trim().toUpperCase() : null,
        data.testigo2_nombre ? String(data.testigo2_nombre).trim().toUpperCase() : null,
        data.firmado !== false,
        new Date(),
        req.user?.id_usuario || null,
      ]
    );

    await logAudit(req, 'INSERT', 'doc_consentimiento_informado', result.rows[0].id_consentimiento, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar consentimiento informado:', err);
    res.status(500).json({ success: false, error: 'Error al guardar consentimiento informado' });
  }
});

router.put('/encuentros/:id/consentimientos-oficiales/:id_consentimiento', authorize('admin', 'medico', 'admision'), async (req: AuthRequest, res: Response) => {
  const data = req.body;
  try {
    const firmante = await validarYNormalizarFirmante(req.params.id, data.familiar_nombre, data.familiar_parentesco, null);
    if (firmante.error) {
      return res.status(400).json({ success: false, error: firmante.error });
    }

    const result = await pool.query(
      `UPDATE doc_consentimiento_informado SET
        unidad_medica = COALESCE($1, unidad_medica),
        lugar = COALESCE($2, lugar),
        fecha = COALESCE($3, fecha),
        hora = COALESCE($4, hora),
        ocupacion = COALESCE($5, ocupacion),
        servicio = COALESCE($6, servicio),
        diagnosticos_clinicos = COALESCE($7, diagnosticos_clinicos),
        estudios_previos = COALESCE($8, estudios_previos),
        actos_anestesicos = COALESCE($9, actos_anestesicos),
        tratamiento_medico = COALESCE($10, tratamiento_medico),
        tratamiento_quirurgico = COALESCE($11, tratamiento_quirurgico),
        riesgos_complicaciones = COALESCE($12, riesgos_complicaciones),
        personal_medico_nombre = COALESCE($13, personal_medico_nombre),
        personal_medico_cedula = COALESCE($14, personal_medico_cedula),
        familiar_nombre = COALESCE($15, familiar_nombre),
        familiar_parentesco = COALESCE($16, familiar_parentesco),
        testigo1_nombre = COALESCE($17, testigo1_nombre),
        testigo2_nombre = COALESCE($18, testigo2_nombre),
        firmado = COALESCE($19, firmado),
        updated_at = NOW()
      WHERE id_consentimiento = $20 AND id_encuentro = $21
      RETURNING *`,
      [
        data.unidad_medica || null, data.lugar || null, data.fecha || null, data.hora || null, data.ocupacion ?? null, data.servicio || null,
        data.diagnosticos_clinicos ?? null, data.estudios_previos ?? null, data.actos_anestesicos ?? null,
        data.tratamiento_medico ?? null, data.tratamiento_quirurgico ?? null, data.riesgos_complicaciones ?? null,
        data.personal_medico_nombre || null, data.personal_medico_cedula ?? null, firmante.nombre,
        firmante.parentesco,
        data.testigo1_nombre !== undefined ? (String(data.testigo1_nombre).trim().toUpperCase() || null) : null,
        data.testigo2_nombre !== undefined ? (String(data.testigo2_nombre).trim().toUpperCase() || null) : null,
        data.firmado,
        req.params.id_consentimiento, req.params.id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Consentimiento no encontrado' });
    }

    await logAudit(req, 'UPDATE', 'doc_consentimiento_informado', result.rows[0].id_consentimiento, null, result.rows[0]);
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al actualizar consentimiento:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar consentimiento' });
  }
});

router.delete('/encuentros/:id/consentimientos-oficiales/:id_consentimiento', authorize('admin', 'medico', 'admision'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'DELETE FROM doc_consentimiento_informado WHERE id_consentimiento = $1 AND id_encuentro = $2 RETURNING id_consentimiento',
      [req.params.id_consentimiento, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Consentimiento no encontrado' });
    }
    res.json({ success: true, message: 'Consentimiento eliminado correctamente' });
  } catch (err) {
    console.error('Error al eliminar consentimiento:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar consentimiento' });
  }
});

// ============================================================
// 4.2B AUTORIZACIÓN VOLUNTARIA DE ANTICONCEPCIÓN QUIRÚRGICA FEMENINA (OTB)
// Formato oficial 208C0101100000L-087-19
// ============================================================
router.get('/encuentros/:id/anticoncepcion-quirurgica', async (req: AuthRequest, res: Response) => {
  try {
    await ensurePlanificacionFamiliarTables();
    const result = await pool.query(
      'SELECT * FROM doc_anticoncepcion_quirurgica WHERE id_encuentro = $1 LIMIT 1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener autorización de anticoncepción quirúrgica:', err);
    res.status(500).json({ success: false, error: 'Error al obtener autorización de anticoncepción quirúrgica' });
  }
});

router.post('/encuentros/:id/anticoncepcion-quirurgica', authorize('admin', 'admision', 'medico', 'obstetricia'), async (req: AuthRequest, res: Response) => {
  const d = req.body || {};
  const clean = (v: any, maxLen: number) => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s ? s.slice(0, maxLen) : null;
  };
  try {
    await ensurePlanificacionFamiliarTables();
    const firmadoVal = d.firmado !== false;
    const result = await pool.query(
      `INSERT INTO doc_anticoncepcion_quirurgica (
        id_encuentro, unidad_medica, fecha, hora, direccion_unidad, telefono_unidad,
        ocupacion, estado_civil, domicilio_paciente, telefono_paciente,
        nombre_quien_autoriza, testigo1_nombre, testigo2_nombre,
        firmado, fecha_firma, firmado_por
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      ON CONFLICT (id_encuentro) DO UPDATE SET
        unidad_medica = EXCLUDED.unidad_medica,
        fecha = EXCLUDED.fecha,
        hora = EXCLUDED.hora,
        direccion_unidad = EXCLUDED.direccion_unidad,
        telefono_unidad = EXCLUDED.telefono_unidad,
        ocupacion = EXCLUDED.ocupacion,
        estado_civil = EXCLUDED.estado_civil,
        domicilio_paciente = EXCLUDED.domicilio_paciente,
        telefono_paciente = EXCLUDED.telefono_paciente,
        nombre_quien_autoriza = EXCLUDED.nombre_quien_autoriza,
        testigo1_nombre = EXCLUDED.testigo1_nombre,
        testigo2_nombre = EXCLUDED.testigo2_nombre,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id,
        clean(d.unidad_medica, 200) || 'Hospital General San Felipe del Progreso',
        d.fecha || new Date(),
        clean(d.hora, 15),
        clean(d.direccion_unidad, 400),
        clean(d.telefono_unidad, 40),
        clean(d.ocupacion, 150),
        clean(d.estado_civil, 50),
        clean(d.domicilio_paciente, 400),
        clean(d.telefono_paciente, 40),
        clean(d.nombre_quien_autoriza, 200),
        clean(d.testigo1_nombre, 200),
        clean(d.testigo2_nombre, 200),
        firmadoVal,
        firmadoVal ? new Date() : null,
        req.user?.id_usuario || null,
      ]
    );
    await logAudit(req, 'UPSERT', 'doc_anticoncepcion_quirurgica', result.rows[0].id_aqf, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar autorización de anticoncepción quirúrgica:', err);
    res.status(500).json({ success: false, error: 'Error al guardar autorización de anticoncepción quirúrgica' });
  }
});

router.delete('/encuentros/:id/anticoncepcion-quirurgica', authorize('admin', 'admision', 'medico', 'obstetricia'), async (req: AuthRequest, res: Response) => {
  try {
    await ensurePlanificacionFamiliarTables();
    const result = await pool.query(
      'DELETE FROM doc_anticoncepcion_quirurgica WHERE id_encuentro = $1 RETURNING id_aqf',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Autorización no encontrada' });
    }
    res.json({ success: true, message: 'Autorización eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar autorización de anticoncepción quirúrgica:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar autorización de anticoncepción quirúrgica' });
  }
});

// ============================================================
// 4.2C CARTA DE CONSENTIMIENTO INFORMADO PARA USAR UN MÉTODO ANTICONCEPTIVO
// Formato oficial 208C0101100000L-290-24
// ============================================================
router.get('/encuentros/:id/consentimiento-anticonceptivo', async (req: AuthRequest, res: Response) => {
  try {
    await ensurePlanificacionFamiliarTables();
    const result = await pool.query(
      'SELECT * FROM doc_consentimiento_anticonceptivo WHERE id_encuentro = $1 LIMIT 1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener consentimiento de método anticonceptivo:', err);
    res.status(500).json({ success: false, error: 'Error al obtener consentimiento de método anticonceptivo' });
  }
});

router.post('/encuentros/:id/consentimiento-anticonceptivo', authorize('admin', 'admision', 'medico', 'enfermeria', 'obstetricia'), async (req: AuthRequest, res: Response) => {
  const d = req.body || {};
  const clean = (v: any, maxLen: number) => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s ? s.slice(0, maxLen) : null;
  };
  try {
    await ensurePlanificacionFamiliarTables();
    const firmadoVal = d.firmado !== false;
    const result = await pool.query(
      `INSERT INTO doc_consentimiento_anticonceptivo (
        id_encuentro, unidad_medica, fecha, nombre_aceptante, metodo_anticonceptivo,
        personal_salud_nombre, personal_salud_cedula, testigo_nombre,
        firmado, fecha_firma, firmado_por
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (id_encuentro) DO UPDATE SET
        unidad_medica = EXCLUDED.unidad_medica,
        fecha = EXCLUDED.fecha,
        nombre_aceptante = EXCLUDED.nombre_aceptante,
        metodo_anticonceptivo = EXCLUDED.metodo_anticonceptivo,
        personal_salud_nombre = EXCLUDED.personal_salud_nombre,
        personal_salud_cedula = EXCLUDED.personal_salud_cedula,
        testigo_nombre = EXCLUDED.testigo_nombre,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id,
        clean(d.unidad_medica, 200) || 'Hospital General San Felipe del Progreso',
        d.fecha || new Date(),
        clean(d.nombre_aceptante, 200),
        clean(d.metodo_anticonceptivo, 250),
        clean(d.personal_salud_nombre, 200),
        clean(d.personal_salud_cedula, 40),
        clean(d.testigo_nombre, 200),
        firmadoVal,
        firmadoVal ? new Date() : null,
        req.user?.id_usuario || null,
      ]
    );
    await logAudit(req, 'UPSERT', 'doc_consentimiento_anticonceptivo', result.rows[0].id_cons_anti, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar consentimiento de método anticonceptivo:', err);
    res.status(500).json({ success: false, error: 'Error al guardar consentimiento de método anticonceptivo' });
  }
});

router.delete('/encuentros/:id/consentimiento-anticonceptivo', authorize('admin', 'admision', 'medico', 'enfermeria', 'obstetricia'), async (req: AuthRequest, res: Response) => {
  try {
    await ensurePlanificacionFamiliarTables();
    const result = await pool.query(
      'DELETE FROM doc_consentimiento_anticonceptivo WHERE id_encuentro = $1 RETURNING id_cons_anti',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Consentimiento no encontrado' });
    }
    res.json({ success: true, message: 'Consentimiento eliminado correctamente' });
  } catch (err) {
    console.error('Error al eliminar consentimiento de método anticonceptivo:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar consentimiento de método anticonceptivo' });
  }
});

// ============================================================
// 4.3 HOJA FRONTAL
// ============================================================
router.get('/encuentros/:id/hoja-frontal', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_hoja_frontal WHERE id_encuentro = $1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener hoja frontal:', err);
    res.status(500).json({ success: false, error: 'Error al obtener hoja frontal' });
  }
});

router.post('/encuentros/:id/hoja-frontal', authorize('admin', 'medico', 'admision'), async (req: AuthRequest, res: Response) => {
  const data = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO doc_hoja_frontal (
        id_encuentro, fecha, personal_medico_tratante, cedula_profesional, diagnosticos_json,
        firmado, fecha_firma, firmado_por, unidad_medica, direccion, telefono, grupo_sanguineo, factor_rh, alergias
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      ON CONFLICT (id_encuentro) DO UPDATE SET
        fecha = EXCLUDED.fecha,
        personal_medico_tratante = EXCLUDED.personal_medico_tratante,
        cedula_profesional = EXCLUDED.cedula_profesional,
        diagnosticos_json = EXCLUDED.diagnosticos_json,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        unidad_medica = EXCLUDED.unidad_medica,
        direccion = EXCLUDED.direccion,
        telefono = EXCLUDED.telefono,
        grupo_sanguineo = EXCLUDED.grupo_sanguineo,
        factor_rh = EXCLUDED.factor_rh,
        alergias = EXCLUDED.alergias,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id,
        data.fecha || new Date(),
        data.personal_medico_tratante || null,
        data.cedula_profesional || null,
        JSON.stringify(data.diagnosticos_json || []),
        data.firmado || false,
        data.firmado ? new Date() : null,
        req.user?.id_usuario || null,
        data.unidad_medica || null,
        data.direccion || null,
        data.telefono || null,
        data.grupo_sanguineo || null,
        data.factor_rh || null,
        data.alergias || null,
      ]
    );

    if (data.grupo_sanguineo || data.factor_rh || data.alergias !== undefined || data.direccion || data.telefono) {
      const enc = await pool.query('SELECT id_paciente FROM encuentro WHERE id_encuentro = $1', [req.params.id]);
      if (enc.rows[0]) {
        const rhCorto = data.factor_rh
          ? (String(data.factor_rh).includes('-') || String(data.factor_rh).toUpperCase().includes('NEG') ? '-' : '+')
          : null;
        await pool.query(
          `UPDATE paciente SET
            grupo_sanguineo = COALESCE($1, grupo_sanguineo),
            rh = COALESCE($2, rh),
            alergias = COALESCE($3, alergias),
            domicilio = COALESCE($4, domicilio),
            telefono = COALESCE($5, telefono)
           WHERE id_paciente = $6`,
          [
            data.grupo_sanguineo || null,
            rhCorto,
            data.alergias !== undefined ? data.alergias : null,
            data.direccion || null,
            data.telefono || null,
            enc.rows[0].id_paciente,
          ]
        );
      }
    }

    await logAudit(req, 'UPSERT', 'doc_hoja_frontal', result.rows[0].id_hoja_frontal, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar hoja frontal:', err);
    res.status(500).json({ success: false, error: 'Error al guardar hoja frontal' });
  }
});

router.delete('/encuentros/:id/hoja-frontal', authorize('admin', 'medico', 'admision'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_hoja_frontal WHERE id_encuentro = $1 RETURNING id_hoja_frontal', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Hoja frontal no encontrada' });
    res.json({ success: true, message: 'Hoja frontal eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar hoja frontal:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar hoja frontal' });
  }
});

// ============================================================
// 4.5 HISTORIA CLÍNICA PEDIÁTRICA (< 18 AÑOS)
// ============================================================
router.get('/encuentros/:id/hc-pediatrica-oficial', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_historia_clinica_pediatrica WHERE id_encuentro = $1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener HC pediátrica:', err);
    res.status(500).json({ success: false, error: 'Error al obtener HC pediátrica' });
  }
});

router.post('/encuentros/:id/hc-pediatrica-oficial', authorize('admin', 'medico', 'pediatria'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO doc_historia_clinica_pediatrica (
        id_encuentro, fecha, hora, tipo_interrogatorio, ocupacion,
        antecedentes_perinatales, alimentacion, inmunizaciones, desarrollo_psicomotor,
        antecedentes_heredofamiliares, antecedentes_no_patologicos, antecedentes_patologicos,
        padecimiento_actual, int_cardiovascular, int_respiratorio, int_gastrointestinal,
        int_genitourinario, int_hematico_linfatico, int_endocrino, int_nervioso,
        int_musculoesqueletico, int_piel_mucosas, temperatura, presion_arterial,
        frecuencia_cardiaca, frecuencia_respiratoria, peso, talla, habitus_exterior_neurologico,
        ef_cabeza, ef_cuello, ef_torax, ef_abdomen, ef_genitales, ef_extremidades, ef_piel,
        resultados_laboratorio, diagnosticos, terapeutica_empleada, pronostico,
        medico_nombre, medico_cedula, firmado, fecha_firma, firmado_por
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44, $45
      )
      ON CONFLICT (id_encuentro) DO UPDATE SET
        fecha = EXCLUDED.fecha,
        hora = EXCLUDED.hora,
        tipo_interrogatorio = EXCLUDED.tipo_interrogatorio,
        ocupacion = EXCLUDED.ocupacion,
        antecedentes_perinatales = EXCLUDED.antecedentes_perinatales,
        alimentacion = EXCLUDED.alimentacion,
        inmunizaciones = EXCLUDED.inmunizaciones,
        desarrollo_psicomotor = EXCLUDED.desarrollo_psicomotor,
        antecedentes_heredofamiliares = EXCLUDED.antecedentes_heredofamiliares,
        antecedentes_no_patologicos = EXCLUDED.antecedentes_no_patologicos,
        antecedentes_patologicos = EXCLUDED.antecedentes_patologicos,
        padecimiento_actual = EXCLUDED.padecimiento_actual,
        int_cardiovascular = EXCLUDED.int_cardiovascular,
        int_respiratorio = EXCLUDED.int_respiratorio,
        int_gastrointestinal = EXCLUDED.int_gastrointestinal,
        int_genitourinario = EXCLUDED.int_genitourinario,
        int_hematico_linfatico = EXCLUDED.int_hematico_linfatico,
        int_endocrino = EXCLUDED.int_endocrino,
        int_nervioso = EXCLUDED.int_nervioso,
        int_musculoesqueletico = EXCLUDED.int_musculoesqueletico,
        int_piel_mucosas = EXCLUDED.int_piel_mucosas,
        temperatura = EXCLUDED.temperatura,
        presion_arterial = EXCLUDED.presion_arterial,
        frecuencia_cardiaca = EXCLUDED.frecuencia_cardiaca,
        frecuencia_respiratoria = EXCLUDED.frecuencia_respiratoria,
        peso = EXCLUDED.peso,
        talla = EXCLUDED.talla,
        habitus_exterior_neurologico = EXCLUDED.habitus_exterior_neurologico,
        ef_cabeza = EXCLUDED.ef_cabeza,
        ef_cuello = EXCLUDED.ef_cuello,
        ef_torax = EXCLUDED.ef_torax,
        ef_abdomen = EXCLUDED.ef_abdomen,
        ef_genitales = EXCLUDED.ef_genitales,
        ef_extremidades = EXCLUDED.ef_extremidades,
        ef_piel = EXCLUDED.ef_piel,
        resultados_laboratorio = EXCLUDED.resultados_laboratorio,
        diagnosticos = EXCLUDED.diagnosticos,
        terapeutica_empleada = EXCLUDED.terapeutica_empleada,
        pronostico = EXCLUDED.pronostico,
        medico_nombre = EXCLUDED.medico_nombre,
        medico_cedula = EXCLUDED.medico_cedula,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id, d.fecha || new Date(), d.hora || '10:00', d.tipo_interrogatorio || 'Indirecto', d.ocupacion || null,
        d.antecedentes_perinatales || null, d.alimentacion || null, d.inmunizaciones || null, d.desarrollo_psicomotor || null,
        d.antecedentes_heredofamiliares || null, d.antecedentes_no_patologicos || null, d.antecedentes_patologicos || null,
        d.padecimiento_actual || 'Padecimiento pediátrico', d.int_cardiovascular || null, d.int_respiratorio || null, d.int_gastrointestinal || null,
        d.int_genitourinario || null, d.int_hematico_linfatico || null, d.int_endocrino || null, d.int_nervioso || null,
        d.int_musculoesqueletico || null, d.int_piel_mucosas || null, d.temperatura || null, d.presion_arterial || null,
        d.frecuencia_cardiaca || null, d.frecuencia_respiratoria || null, d.peso || null, d.talla || null, d.habitus_exterior_neurologico || null,
        d.ef_cabeza || null, d.ef_cuello || null, d.ef_torax || null, d.ef_abdomen || null, d.ef_genitales || null, d.ef_extremidades || null, d.ef_piel || null,
        d.resultados_laboratorio || null, d.diagnosticos || null, d.terapeutica_empleada || null, d.pronostico || null,
        d.medico_nombre || req.user?.username, d.medico_cedula || null, d.firmado || false, d.firmado ? new Date() : null, req.user?.id_usuario || null
      ]
    );

    await logAudit(req, 'UPSERT', 'doc_historia_clinica_pediatrica', result.rows[0].id_hc_pediatrica, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar HC pediátrica:', err);
    res.status(500).json({ success: false, error: 'Error al guardar HC pediátrica' });
  }
});

router.delete('/encuentros/:id/hc-pediatrica-oficial', authorize('admin', 'medico', 'pediatria'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_historia_clinica_pediatrica WHERE id_encuentro = $1 RETURNING id_hc_pediatrica', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'HC pediátrica no encontrada' });
    res.json({ success: true, message: 'Historia clínica pediátrica eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar HC pediátrica:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar HC pediátrica' });
  }
});

// ============================================================
// 4.7 HOJA DE INDICACIONES MÉDICAS (SOLO-ANEXAR)
// ============================================================
router.get('/encuentros/:id/hoja-indicaciones', async (req: AuthRequest, res: Response) => {
  try {
    const qH = await pool.query(
      'SELECT * FROM doc_hoja_indicaciones WHERE id_encuentro = $1 ORDER BY id_hoja_indicaciones DESC LIMIT 1',
      [req.params.id]
    );

    let hoja = qH.rows[0];
    let ordenes: any[] = [];

    if (hoja?.id_hoja_indicaciones) {
      const qO = await pool.query(
        'SELECT * FROM doc_indicacion_orden WHERE id_hoja_indicaciones = $1 ORDER BY id_orden ASC',
        [hoja.id_hoja_indicaciones]
      );
      ordenes = qO.rows;
    }

    if (ordenes.length === 0) {
      const qIM = await pool.query(`
        SELECT im.id_indicacion as id_orden, im.fecha_hora_registro::date as fecha, im.fecha_hora_registro::time as hora,
               im.indicacion,
               COALESCE(CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, '')), u.username, 'Médico tratante') as medico_nombre,
               COALESCE(im.medico_cedula, pm.cedula_profesional) as medico_cedula
        FROM indicaciones_medicas im
        LEFT JOIN usuarios u ON im.registrado_por = u.id_usuario
        LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
        WHERE im.id_encuentro = $1
        ORDER BY im.id_indicacion ASC
      `, [req.params.id]);
      if (qIM.rows.length > 0) {
        ordenes = qIM.rows;
      }
    }

    if (!hoja) {
      hoja = {
        id_encuentro: parseInt(req.params.id),
        hoja_num: 1,
        servicio: 'Hospitalización General',
        fecha: new Date().toISOString().substring(0, 10),
        hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false }),
        ta: '',
        temp: null,
        fc: null,
        fr: null,
        peso: null,
        talla: null,
        unidad_medica: 'Hospital General San Felipe del Progreso',
      };
    }

    res.json({ success: true, data: { ...hoja, ordenes } });
  } catch (err) {
    console.error('Error al obtener hoja de indicaciones:', err);
    res.status(500).json({ success: false, error: 'Error al obtener hoja de indicaciones' });
  }
});

router.post('/encuentros/:id/hoja-indicaciones', authorize('admin', 'medico', 'enfermeria'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    const qCheck = await pool.query(
      'SELECT id_hoja_indicaciones FROM doc_hoja_indicaciones WHERE id_encuentro = $1 ORDER BY id_hoja_indicaciones DESC LIMIT 1',
      [req.params.id]
    );

    let result;
    if (qCheck.rows.length > 0) {
      result = await pool.query(
        `UPDATE doc_hoja_indicaciones SET
          hoja_num = COALESCE($2, hoja_num),
          servicio = COALESCE($3, servicio),
          fecha = COALESCE($4, fecha),
          hora = COALESCE($5, hora),
          ta = $6,
          temp = $7,
          fc = $8,
          fr = $9,
          peso = $10,
          talla = $11,
          unidad_medica = COALESCE($12, unidad_medica),
          updated_at = NOW()
        WHERE id_hoja_indicaciones = $1 RETURNING *`,
        [
          qCheck.rows[0].id_hoja_indicaciones,
          d.hoja_num ? parseInt(d.hoja_num) : null,
          d.servicio || null,
          d.fecha || null,
          d.hora || null,
          d.ta || null,
          d.temp ? parseFloat(d.temp) : null,
          d.fc ? parseInt(d.fc) : null,
          d.fr ? parseInt(d.fr) : null,
          d.peso ? parseFloat(d.peso) : null,
          d.talla ? parseFloat(d.talla) : null,
          d.unidad_medica || null,
        ]
      );
    } else {
      result = await pool.query(
        `INSERT INTO doc_hoja_indicaciones (
          id_encuentro, hoja_num, servicio, fecha, hora, ta, temp, fc, fr, peso, talla, unidad_medica
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [
          req.params.id,
          d.hoja_num ? parseInt(d.hoja_num) : 1,
          d.servicio || 'Hospitalización General',
          d.fecha || new Date(),
          d.hora || '10:00',
          d.ta || null,
          d.temp ? parseFloat(d.temp) : null,
          d.fc ? parseInt(d.fc) : null,
          d.fr ? parseInt(d.fr) : null,
          d.peso ? parseFloat(d.peso) : null,
          d.talla ? parseFloat(d.talla) : null,
          d.unidad_medica || 'Hospital General San Felipe del Progreso',
        ]
      );
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar cabecera de indicaciones:', err);
    res.status(500).json({ success: false, error: 'Error al guardar cabecera de indicaciones' });
  }
});

router.post('/encuentros/:id/indicaciones-orden', authorize('admin', 'medico', 'enfermeria'), async (req: AuthRequest, res: Response) => {
  const { indicacion, servicio, fecha, hora, medico_nombre, medico_cedula } = req.body;
  if (!indicacion) {
    return res.status(400).json({ success: false, error: 'La indicación médica es requerida' });
  }

  try {
    let hojaResult = await pool.query(
      'SELECT id_hoja_indicaciones FROM doc_hoja_indicaciones WHERE id_encuentro = $1 ORDER BY id_hoja_indicaciones DESC LIMIT 1',
      [req.params.id]
    );

    let hojaId = hojaResult.rows[0]?.id_hoja_indicaciones;
    if (!hojaId) {
      const nuevaHoja = await pool.query(
        'INSERT INTO doc_hoja_indicaciones (id_encuentro, servicio, fecha, hora) VALUES ($1, $2, CURRENT_DATE, CURRENT_TIME) RETURNING id_hoja_indicaciones',
        [req.params.id, servicio || 'Hospitalización General']
      );
      hojaId = nuevaHoja.rows[0].id_hoja_indicaciones;
    }

    const medNombre = medico_nombre || req.user?.username || 'Médico tratante';
    const medCed = medico_cedula || null;
    const fVal = fecha || new Date().toISOString().substring(0, 10);
    const hVal = hora || new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });

    const ordenResult = await pool.query(
      `INSERT INTO doc_indicacion_orden (
        id_hoja_indicaciones, fecha, hora, indicacion, medico_nombre, medico_cedula, firmado, firmado_por
      ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7) RETURNING *`,
      [hojaId, fVal, hVal, indicacion, medNombre, medCed, req.user?.id_usuario || null]
    );

    await logAudit(req, 'INSERT', 'doc_indicacion_orden', ordenResult.rows[0].id_orden, null, ordenResult.rows[0]);
    res.status(201).json({ success: true, data: ordenResult.rows[0] });
  } catch (err) {
    console.error('Error al agregar orden de indicación médica:', err);
    res.status(500).json({ success: false, error: 'Error al agregar indicación médica' });
  }
});

router.put('/encuentros/:id/indicaciones-orden/:idOrden', authorize('admin', 'medico', 'enfermeria'), async (req: AuthRequest, res: Response) => {
  const { indicacion, fecha, hora, medico_nombre, medico_cedula } = req.body;
  try {
    const result = await pool.query(
      `UPDATE doc_indicacion_orden SET
        indicacion = COALESCE($2, indicacion),
        fecha = COALESCE($3, fecha),
        hora = COALESCE($4, hora),
        medico_nombre = COALESCE($5, medico_nombre),
        medico_cedula = COALESCE($6, medico_cedula)
      WHERE id_orden = $1 RETURNING *`,
      [req.params.idOrden, indicacion || null, fecha || null, hora || null, medico_nombre || null, medico_cedula ?? null]
    );

    if (result.rows.length === 0) {
      const qIM = await pool.query(
        `UPDATE indicaciones_medicas SET
          indicacion = COALESCE($2, indicacion),
          medico_cedula = COALESCE($3, medico_cedula),
          updated_at = NOW()
        WHERE id_indicacion = $1 RETURNING *`,
        [req.params.idOrden, indicacion || null, medico_cedula ?? null]
      );
      if (qIM.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Orden no encontrada' });
      }
      return res.json({ success: true, data: qIM.rows[0] });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al actualizar orden de indicación médica:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar indicación médica' });
  }
});

router.delete('/encuentros/:id/indicaciones-orden/:idOrden', authorize('admin', 'medico', 'enfermeria'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'DELETE FROM doc_indicacion_orden WHERE id_orden = $1 RETURNING id_orden',
      [req.params.idOrden]
    );

    if (result.rows.length === 0) {
      await pool.query('DELETE FROM indicaciones_medicas WHERE id_indicacion = $1', [req.params.idOrden]);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error al eliminar orden de indicación médica:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar indicación médica' });
  }
});


// ============================================================
// 4.11 SOLICITUD DE GABINETE
// ============================================================
router.get('/encuentros/:id/gabinete-oficial', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_solicitud_gabinete WHERE id_encuentro = $1 ORDER BY id_solicitud DESC',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('Error al obtener solicitudes de gabinete:', err);
    res.status(500).json({ success: false, error: 'Error al obtener solicitudes de gabinete' });
  }
});

router.post('/encuentros/:id/gabinete-oficial', authorize('admin', 'medico', 'laboratorio'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    const fechaInterp = d.fecha_interpretacion ? new Date(d.fecha_interpretacion) : (d.interpretacion ? new Date() : null);
    const firmadoVal = d.firmado !== false;
    const existing = await pool.query(
      'SELECT id_solicitud FROM doc_solicitud_gabinete WHERE id_encuentro = $1 ORDER BY id_solicitud DESC LIMIT 1',
      [req.params.id]
    );

    let result;
    if (existing.rows.length > 0 && !d.nueva) {
      result = await pool.query(
        `UPDATE doc_solicitud_gabinete SET
          fecha = COALESCE($2, fecha),
          hora = COALESCE($3, hora),
          procedencia = $4,
          servicio = $5,
          cama = $6,
          tipo_paciente = $7,
          datos_clinicos = $8,
          diagnostico = $9,
          estudios_solicitados = $10,
          fecha_proxima_consulta = $11,
          medico_solicitante = $12,
          medico_cedula = $13,
          vobo_gestor = $14,
          observaciones = $15,
          placa_utilizada = $16,
          clave_estudio = $17,
          interpretacion = $18,
          fecha_interpretacion = $19,
          medico_interpreta = $20,
          medico_interpreta_cedula = $21,
          observaciones_interpretacion = $22,
          unidad_medica = $23,
          firmado = $24,
          fecha_firma = CASE WHEN $24 = true THEN COALESCE(fecha_firma, NOW()) ELSE NULL END,
          firmado_por = $25,
          updated_at = NOW()
        WHERE id_solicitud = $1
        RETURNING *`,
        [
          existing.rows[0].id_solicitud,
          d.fecha || null,
          d.hora || null,
          d.procedencia || 'Hospitalización',
          d.servicio || 'General',
          d.cama || 'N/A',
          d.tipo_paciente || '1ª vez',
          d.datos_clinicos || null,
          d.diagnostico || 'En estudio',
          d.estudios_solicitados || 'Radiografía simple',
          d.fecha_proxima_consulta || null,
          d.medico_solicitante || req.user?.username,
          d.medico_cedula || null,
          d.vobo_gestor || null,
          d.observaciones || null,
          d.placa_utilizada || null,
          d.clave_estudio || null,
          d.interpretacion || null,
          fechaInterp,
          d.medico_interpreta || null,
          d.medico_interpreta_cedula || null,
          d.observaciones_interpretacion || null,
          d.unidad_medica || 'HOSPITAL GENERAL SAN FELIPE DEL PROGRESO',
          firmadoVal,
          req.user?.id_usuario || null
        ]
      );
      return res.json({ success: true, data: result.rows[0] });
    }

    result = await pool.query(
      `INSERT INTO doc_solicitud_gabinete (
        id_encuentro, fecha, hora, procedencia, servicio, cama, tipo_paciente, datos_clinicos,
        diagnostico, estudios_solicitados, fecha_proxima_consulta, medico_solicitante,
        medico_cedula, vobo_gestor, observaciones, placa_utilizada, clave_estudio,
        interpretacion, fecha_interpretacion, medico_interpreta, medico_interpreta_cedula,
        observaciones_interpretacion, unidad_medica, firmado, fecha_firma, firmado_por
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26)
      RETURNING *`,
      [
        req.params.id, d.fecha || new Date(), d.hora || '11:00',
        d.procedencia || 'Hospitalización', d.servicio || 'General', d.cama || 'N/A',
        d.tipo_paciente || '1ª vez', d.datos_clinicos || null, d.diagnostico || 'En estudio',
        d.estudios_solicitados || 'Radiografía simple', d.fecha_proxima_consulta || null,
        d.medico_solicitante || req.user?.username, d.medico_cedula || null, d.vobo_gestor || null,
        d.observaciones || null, d.placa_utilizada || null, d.clave_estudio || null,
        d.interpretacion || null, fechaInterp, d.medico_interpreta || null,
        d.medico_interpreta_cedula || null, d.observaciones_interpretacion || null,
        d.unidad_medica || 'HOSPITAL GENERAL SAN FELIPE DEL PROGRESO',
        firmadoVal, firmadoVal ? new Date() : null, req.user?.id_usuario || null
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al crear solicitud de gabinete:', err);
    res.status(500).json({ success: false, error: 'Error al crear solicitud de gabinete' });
  }
});

router.delete('/encuentros/:id/gabinete-oficial', authorize('admin', 'medico', 'laboratorio'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_solicitud_gabinete WHERE id_encuentro = $1 RETURNING id_solicitud', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Solicitud de gabinete no encontrada' });
    res.json({ success: true, message: 'Solicitud de gabinete eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar solicitud de gabinete:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar solicitud de gabinete' });
  }
});

// ============================================================
// 4.12 SOLICITUD DE LABORATORIO (16 CATEGORÍAS)
// ============================================================
router.get('/encuentros/:id/laboratorio-oficial', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_solicitud_laboratorio WHERE id_encuentro = $1 ORDER BY id_solicitud_lab DESC',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('Error al obtener solicitudes de laboratorio:', err);
    res.status(500).json({ success: false, error: 'Error al obtener solicitudes de laboratorio' });
  }
});

router.post('/encuentros/:id/laboratorio-oficial', authorize('admin', 'medico', 'laboratorio'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    const firmadoVal = d.firmado !== false;
    const existing = await pool.query(
      'SELECT id_solicitud_lab FROM doc_solicitud_laboratorio WHERE id_encuentro = $1 ORDER BY id_solicitud_lab DESC LIMIT 1',
      [req.params.id]
    );

    let result;
    if (existing.rows.length > 0 && !d.nueva) {
      result = await pool.query(
        `UPDATE doc_solicitud_laboratorio SET
          fecha_solicitud = COALESCE($2, fecha_solicitud),
          cama = $3,
          tipo_servicio = $4,
          especialidad_medica = $5,
          medico_solicitante = $6,
          medico_cedula = $7,
          diagnostico = $8,
          medicamentos_observaciones = $9,
          estudios_seleccionados = $10,
          otros_estudios = $11,
          sello_digital = $12,
          firmado = $13,
          fecha_firma = CASE WHEN $13 = true THEN COALESCE(fecha_firma, NOW()) ELSE NULL END,
          firmado_por = $14,
          unidad_medica = $15,
          updated_at = NOW()
        WHERE id_solicitud_lab = $1
        RETURNING *`,
        [
          existing.rows[0].id_solicitud_lab,
          d.fecha_solicitud || null,
          d.cama || 'N/A',
          d.tipo_servicio || 'Hospitalización',
          d.especialidad_medica || 'Medicina General',
          d.medico_solicitante || req.user?.username,
          d.medico_cedula || null,
          d.diagnostico || 'En protocolo',
          d.medicamentos_observaciones || null,
          JSON.stringify(d.estudios_seleccionados || []),
          d.otros_estudios || null,
          d.sello_digital || 'DIGITAL-ISEM-VALIDATED',
          firmadoVal,
          req.user?.id_usuario || null,
          d.unidad_medica || 'HOSPITAL GENERAL SAN FELIPE DEL PROGRESO'
        ]
      );
      return res.json({ success: true, data: result.rows[0] });
    }

    result = await pool.query(
      `INSERT INTO doc_solicitud_laboratorio (
        id_encuentro, fecha_solicitud, cama, tipo_servicio, especialidad_medica, medico_solicitante,
        medico_cedula, diagnostico, medicamentos_observaciones, estudios_seleccionados,
        otros_estudios, sello_digital, firmado, fecha_firma, firmado_por, unidad_medica
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        req.params.id, d.fecha_solicitud || new Date(),
        d.cama || 'N/A', d.tipo_servicio || 'Hospitalización', d.especialidad_medica || 'Medicina General',
        d.medico_solicitante || req.user?.username, d.medico_cedula || null, d.diagnostico || 'En protocolo',
        d.medicamentos_observaciones || null, JSON.stringify(d.estudios_seleccionados || []),
        d.otros_estudios || null, d.sello_digital || 'DIGITAL-ISEM-VALIDATED', firmadoVal, firmadoVal ? new Date() : null, req.user?.id_usuario || null,
        d.unidad_medica || 'HOSPITAL GENERAL SAN FELIPE DEL PROGRESO'
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al crear solicitud de laboratorio:', err);
    res.status(500).json({ success: false, error: 'Error al crear solicitud de laboratorio' });
  }
});

router.delete('/encuentros/:id/laboratorio-oficial', authorize('admin', 'medico', 'laboratorio'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_solicitud_laboratorio WHERE id_encuentro = $1 RETURNING id_solicitud_lab', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Solicitud de laboratorio no encontrada' });
    res.json({ success: true, message: 'Solicitud de laboratorio eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar solicitud de laboratorio:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar solicitud de laboratorio' });
  }
});

// ============================================================
// 4.14 HOJA DE HOSPITALIZACIÓN (SINBA-14)
// ============================================================
router.get('/encuentros/:id/sinba-14', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      'SELECT * FROM doc_hoja_hospitalizacion_sinba14 WHERE id_encuentro = $1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener SINBA-14:', err);
    res.status(500).json({ success: false, error: 'Error al obtener SINBA-14' });
  }
});

let sinba16ColsEnsured = false;
async function ensureSinba16ExtraCols(): Promise<void> {
  if (sinba16ColsEnsured) return;
  try {
    await pool.query(
      `ALTER TABLE doc_hoja_diaria_urgencias_sinba16 ADD COLUMN IF NOT EXISTS gratuidad BOOLEAN`
    );
    sinba16ColsEnsured = true;
  } catch (err) {
    console.warn('No se pudo asegurar columna gratuidad en sinba16:', err);
  }
}

async function resolveEncuentroExpediente(encuentroId: string | number): Promise<string | null> {
  const res = await pool.query(
    `SELECT p.expediente_clinico
     FROM encuentro e
     JOIN paciente p ON p.id_paciente = e.id_paciente
     WHERE e.id_encuentro = $1
     LIMIT 1`,
    [encuentroId]
  );
  return res.rows[0]?.expediente_clinico || null;
}

/**
 * Sincroniza los campos demográficos/DGIS editables capturados en SINBA-14 / SINBA-16
 * (que no forman parte del formulario de Nuevo Paciente) hacia la tabla `paciente`.
 */
async function syncPacienteDatosDgis(encuentroId: string | number, d: any): Promise<void> {
  const updates: string[] = [];
  const params: any[] = [encuentroId];
  const pushField = (col: string, val: any) => {
    params.push(val);
    updates.push(`${col} = $${params.length}`);
  };
  const normStr = (v: any, maxLen: number) => {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s ? s.slice(0, maxLen) : null;
  };
  const normBool = (v: any) => {
    if (v === true || v === 'true' || v === 'si' || v === 'sí' || v === 1) return true;
    if (v === false || v === 'false' || v === 'no' || v === 0) return false;
    return false;
  };

  if (d.afiliacion !== undefined) pushField('afiliacion', normStr(d.afiliacion, 50) || 'No especificado');
  if (d.num_afiliacion !== undefined) pushField('num_afiliacion', normStr(d.num_afiliacion, 50));
  if (d.estado_civil !== undefined) pushField('estado_civil', normStr(d.estado_civil, 30));
  if (d.entidad_nacimiento !== undefined) pushField('entidad_nacimiento', normStr(d.entidad_nacimiento, 100));
  if (d.es_indigena !== undefined) pushField('es_indigena', normBool(d.es_indigena));
  if (d.habla_lengua_indigena !== undefined) pushField('habla_lengua_indigena', normBool(d.habla_lengua_indigena));
  if (d.lengua_indigena !== undefined) pushField('lengua_indigena', normStr(d.lengua_indigena, 100));
  if (d.es_afromexicano !== undefined) pushField('es_afromexicano', normBool(d.es_afromexicano));
  if (d.es_migrante_retornado !== undefined) pushField('es_migrante_retornado', normBool(d.es_migrante_retornado));

  if (d.comunidad_lgbt_estado !== undefined) {
    const st = String(d.comunidad_lgbt_estado || '').toLowerCase();
    if (st === 'si') {
      pushField('comunidad_lgbt', true);
      pushField('identidad_lgbt', normStr(d.identidad_lgbt, 50));
    } else if (st.includes('pref')) {
      pushField('comunidad_lgbt', false);
      pushField('identidad_lgbt', 'Prefiere no responder');
    } else {
      pushField('comunidad_lgbt', false);
      pushField('identidad_lgbt', null);
    }
  } else if (d.comunidad_lgbt !== undefined) {
    pushField('comunidad_lgbt', normBool(d.comunidad_lgbt));
    if (d.identidad_lgbt !== undefined) pushField('identidad_lgbt', normStr(d.identidad_lgbt, 50));
  }

  if (d.domicilio_entidad !== undefined) pushField('domicilio_entidad', normStr(d.domicilio_entidad, 100));
  if (d.domicilio_municipio !== undefined) pushField('domicilio_municipio', normStr(d.domicilio_municipio, 100));
  if (d.domicilio_localidad !== undefined) pushField('domicilio_localidad', normStr(d.domicilio_localidad, 150));
  if (d.domicilio_cp !== undefined) pushField('domicilio_cp', normStr(d.domicilio_cp, 10));
  if (d.domicilio_tipo_vialidad !== undefined) pushField('domicilio_tipo_vialidad', normStr(d.domicilio_tipo_vialidad, 50));
  if (d.domicilio_nombre_vialidad !== undefined) pushField('domicilio_nombre_vialidad', normStr(d.domicilio_nombre_vialidad, 150));
  if (d.domicilio_num_exterior !== undefined) pushField('domicilio_num_exterior', normStr(d.domicilio_num_exterior, 20));
  if (d.domicilio_num_interior !== undefined) pushField('domicilio_num_interior', normStr(d.domicilio_num_interior, 20));
  if (d.domicilio_tipo_asentamiento !== undefined) pushField('domicilio_tipo_asentamiento', normStr(d.domicilio_tipo_asentamiento, 50));
  if (d.domicilio_nombre_asentamiento !== undefined) pushField('domicilio_nombre_asentamiento', normStr(d.domicilio_nombre_asentamiento, 150));

  if (updates.length === 0) return;

  await pool.query(
    `UPDATE paciente p
     SET ${updates.join(', ')}, updated_at = NOW()
     FROM encuentro e
     WHERE p.id_paciente = e.id_paciente AND e.id_encuentro = $1`,
    params
  );
}

router.post('/encuentros/:id/sinba-14', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    await syncPacienteDatosDgis(req.params.id, d);
    const rawFolio = d.folio !== undefined && d.folio !== null ? String(d.folio).trim() : '';
    const folioFinal = (rawFolio || (await resolveEncuentroExpediente(req.params.id)) || 'HOSP-001').slice(0, 30);
    const gratuidadVal = d.gratuidad === true ? true : (d.gratuidad === false ? false : null);
    const result = await pool.query(
      `INSERT INTO doc_hoja_hospitalizacion_sinba14 (
        id_encuentro, clues, folio, gratuidad, nacio_en_hospital, peso_kg, talla_cm,
        tipo_servicio, fecha_ingreso, fecha_egreso, traslados_internos, dias_uti,
        dias_terapia_intermedia, procedencia, motivo_egreso, mujer_edad_fertil,
        afeccion_principal, afeccion_principal_cie, afeccion_primera_vez, comorbilidades,
        causa_externa, infeccion_intrahospitalaria, procedimientos_quirurgicos,
        tipo_anestesia, hoja_lesiones_violencia, hoja_lesiones_folio, metodo_gineco_obstetrico,
        tipo_procedimiento_aborto, tipo_parto, producto_embarazo, semanas_gestacion,
        metodo_planificacion_familiar, productos_recien_nacidos, tipo_unidad_egreso,
        medico_responsable, medico_curp, medico_cedula, firmado, fecha_firma, firmado_por,
        gesta, para, abortos, cesareas
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44
      )
      ON CONFLICT (id_encuentro) DO UPDATE SET
        clues = EXCLUDED.clues,
        folio = EXCLUDED.folio,
        gratuidad = EXCLUDED.gratuidad,
        nacio_en_hospital = EXCLUDED.nacio_en_hospital,
        peso_kg = EXCLUDED.peso_kg,
        talla_cm = EXCLUDED.talla_cm,
        tipo_servicio = EXCLUDED.tipo_servicio,
        fecha_ingreso = EXCLUDED.fecha_ingreso,
        fecha_egreso = EXCLUDED.fecha_egreso,
        traslados_internos = EXCLUDED.traslados_internos,
        dias_uti = EXCLUDED.dias_uti,
        dias_terapia_intermedia = EXCLUDED.dias_terapia_intermedia,
        procedencia = EXCLUDED.procedencia,
        motivo_egreso = EXCLUDED.motivo_egreso,
        mujer_edad_fertil = EXCLUDED.mujer_edad_fertil,
        afeccion_principal = EXCLUDED.afeccion_principal,
        afeccion_principal_cie = EXCLUDED.afeccion_principal_cie,
        afeccion_primera_vez = EXCLUDED.afeccion_primera_vez,
        comorbilidades = EXCLUDED.comorbilidades,
        causa_externa = EXCLUDED.causa_externa,
        infeccion_intrahospitalaria = EXCLUDED.infeccion_intrahospitalaria,
        procedimientos_quirurgicos = EXCLUDED.procedimientos_quirurgicos,
        tipo_anestesia = EXCLUDED.tipo_anestesia,
        hoja_lesiones_violencia = EXCLUDED.hoja_lesiones_violencia,
        hoja_lesiones_folio = EXCLUDED.hoja_lesiones_folio,
        metodo_gineco_obstetrico = EXCLUDED.metodo_gineco_obstetrico,
        tipo_procedimiento_aborto = EXCLUDED.tipo_procedimiento_aborto,
        tipo_parto = EXCLUDED.tipo_parto,
        producto_embarazo = EXCLUDED.producto_embarazo,
        semanas_gestacion = EXCLUDED.semanas_gestacion,
        metodo_planificacion_familiar = EXCLUDED.metodo_planificacion_familiar,
        productos_recien_nacidos = EXCLUDED.productos_recien_nacidos,
        tipo_unidad_egreso = EXCLUDED.tipo_unidad_egreso,
        medico_responsable = EXCLUDED.medico_responsable,
        medico_curp = EXCLUDED.medico_curp,
        medico_cedula = EXCLUDED.medico_cedula,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        gesta = EXCLUDED.gesta,
        para = EXCLUDED.para,
        abortos = EXCLUDED.abortos,
        cesareas = EXCLUDED.cesareas,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id, (d.clues && d.clues !== 'MCSSA004921' ? d.clues : 'MCIMB004694'), folioFinal, gratuidadVal, d.nacio_en_hospital || false,
        d.peso_kg || null, d.talla_cm || null, d.tipo_servicio || 'Hospitalización', d.fecha_ingreso || new Date(), d.fecha_egreso || null,
        d.traslados_internos || null, d.dias_uti || 0, d.dias_terapia_intermedia || 0, d.procedencia || 'Consulta externa',
        d.motivo_egreso || 'Mejoría', d.mujer_edad_fertil || 'No estaba embarazada ni en puerperio',
        d.afeccion_principal || null, d.afeccion_principal_cie || null, d.afeccion_primera_vez !== false,
        JSON.stringify(d.comorbilidades || []), d.causa_externa || null, d.infeccion_intrahospitalaria || false,
        JSON.stringify(d.procedimientos_quirurgicos || []), d.tipo_anestesia || 'Local', d.hoja_lesiones_violencia || false,
        d.hoja_lesiones_folio || null, d.metodo_gineco_obstetrico || null, d.tipo_procedimiento_aborto || null,
        d.tipo_parto || null, d.producto_embarazo || 'Único', d.semanas_gestacion || null,
        d.metodo_planificacion_familiar || null, JSON.stringify(d.productos_recien_nacidos || []),
        d.tipo_unidad_egreso || 'Hospital General', d.medico_responsable || req.user?.username, d.medico_curp || null,
        d.medico_cedula || null, d.firmado || false, d.firmado ? new Date() : null, req.user?.id_usuario || null,
        d.gesta !== undefined ? d.gesta : null, d.para !== undefined ? d.para : null,
        d.abortos !== undefined ? d.abortos : (d.aborto !== undefined ? d.aborto : null),
        d.cesareas !== undefined ? d.cesareas : (d.cesarea !== undefined ? d.cesarea : null)
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar SINBA-14:', err);
    res.status(500).json({ success: false, error: 'Error al guardar SINBA-14' });
  }
});

router.delete('/encuentros/:id/sinba-14', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_hoja_hospitalizacion_sinba14 WHERE id_encuentro = $1 RETURNING id_sinba14', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Hoja SINBA-14 no encontrada' });
    res.json({ success: true, message: 'Hoja SINBA-14 eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar SINBA-14:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar SINBA-14' });
  }
});

// ============================================================
// 4.15 HOJA DIARIA DEL SERVICIO DE URGENCIAS (SINBA-16)
// ============================================================
router.get('/encuentros/:id/sinba-16', async (req: AuthRequest, res: Response) => {
  try {
    await ensureSinba16ExtraCols();
    const result = await pool.query(
      'SELECT * FROM doc_hoja_diaria_urgencias_sinba16 WHERE id_encuentro = $1',
      [req.params.id]
    );
    res.json({ success: true, data: result.rows[0] || null });
  } catch (err) {
    console.error('Error al obtener SINBA-16:', err);
    res.status(500).json({ success: false, error: 'Error al obtener SINBA-16' });
  }
});

router.post('/encuentros/:id/sinba-16', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    await ensureSinba16ExtraCols();
    await syncPacienteDatosDgis(req.params.id, d);
    const rawFolio = d.folio !== undefined && d.folio !== null ? String(d.folio).trim() : '';
    const folioFinal = (rawFolio || (await resolveEncuentroExpediente(req.params.id)) || 'URG-SINBA-001').slice(0, 30);
    const gratuidadVal = d.gratuidad === true ? true : (d.gratuidad === false ? false : null);
    const result = await pool.query(
      `INSERT INTO doc_hoja_diaria_urgencias_sinba16 (
        id_encuentro, clues, folio, gratuidad, atencion_prehospitalaria, tiempo_traslado_horas,
        fecha_hora_ingreso, fecha_hora_alta, tipo_urgencia, motivo_atencion, tipo_caso,
        traslado_transferido, destino_unidad, alta_por, mujer_edad_fertil, afeccion_principal,
        afeccion_principal_cie, comorbilidades, causa_externa, hoja_lesiones_violencia,
        hoja_lesiones_folio, interconsultas_urgencias, procedimientos_realizados,
        medicamentos_administrados, seccion_menores_5_anios, medico_responsable,
        medico_curp, medico_cedula, firmado, fecha_firma, firmado_por, semanas_gestacion
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32
      )
      ON CONFLICT (id_encuentro) DO UPDATE SET
        clues = EXCLUDED.clues,
        folio = EXCLUDED.folio,
        gratuidad = EXCLUDED.gratuidad,
        atencion_prehospitalaria = EXCLUDED.atencion_prehospitalaria,
        tiempo_traslado_horas = EXCLUDED.tiempo_traslado_horas,
        fecha_hora_ingreso = EXCLUDED.fecha_hora_ingreso,
        fecha_hora_alta = EXCLUDED.fecha_hora_alta,
        tipo_urgencia = EXCLUDED.tipo_urgencia,
        motivo_atencion = EXCLUDED.motivo_atencion,
        tipo_caso = EXCLUDED.tipo_caso,
        traslado_transferido = EXCLUDED.traslado_transferido,
        destino_unidad = EXCLUDED.destino_unidad,
        alta_por = EXCLUDED.alta_por,
        mujer_edad_fertil = EXCLUDED.mujer_edad_fertil,
        afeccion_principal = EXCLUDED.afeccion_principal,
        afeccion_principal_cie = EXCLUDED.afeccion_principal_cie,
        comorbilidades = EXCLUDED.comorbilidades,
        causa_externa = EXCLUDED.causa_externa,
        hoja_lesiones_violencia = EXCLUDED.hoja_lesiones_violencia,
        hoja_lesiones_folio = EXCLUDED.hoja_lesiones_folio,
        interconsultas_urgencias = EXCLUDED.interconsultas_urgencias,
        procedimientos_realizados = EXCLUDED.procedimientos_realizados,
        medicamentos_administrados = EXCLUDED.medicamentos_administrados,
        seccion_menores_5_anios = EXCLUDED.seccion_menores_5_anios,
        medico_responsable = EXCLUDED.medico_responsable,
        medico_curp = EXCLUDED.medico_curp,
        medico_cedula = EXCLUDED.medico_cedula,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        semanas_gestacion = EXCLUDED.semanas_gestacion,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id, (d.clues && d.clues !== 'MCSSA004921' ? d.clues : 'MCIMB004694'), folioFinal, gratuidadVal, d.atencion_prehospitalaria || false,
        d.atencion_prehospitalaria ? (d.tiempo_traslado_horas || null) : null, d.fecha_hora_ingreso || new Date(), d.fecha_hora_alta || null,
        d.tipo_urgencia || 'Urgencia calificada', d.motivo_atencion || 'Médico', d.tipo_caso || 'Caso de observación',
        d.traslado_transferido || false, d.destino_unidad || null, d.alta_por || 'Domicilio',
        d.mujer_edad_fertil || 'No estaba embarazada ni en puerperio', d.afeccion_principal || null,
        d.afeccion_principal_cie || null, JSON.stringify(d.comorbilidades || []), d.causa_externa || null,
        d.hoja_lesiones_violencia || false, d.hoja_lesiones_folio || null, JSON.stringify(d.interconsultas_urgencias || []),
        JSON.stringify(d.procedimientos_realizados || []), JSON.stringify(d.medicamentos_administrados || []),
        JSON.stringify(d.seccion_menores_5_anios || {}), d.medico_responsable || req.user?.username,
        d.medico_curp || null, d.medico_cedula || null, d.firmado || false, d.firmado ? new Date() : null, req.user?.id_usuario || null,
        d.semanas_gestacion || null
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar SINBA-16:', err);
    res.status(500).json({ success: false, error: 'Error al guardar SINBA-16' });
  }
});

router.delete('/encuentros/:id/sinba-16', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_hoja_diaria_urgencias_sinba16 WHERE id_encuentro = $1 RETURNING id_sinba16', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Hoja SINBA-16 no encontrada' });
    res.json({ success: true, message: 'Hoja SINBA-16 eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar SINBA-16:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar SINBA-16' });
  }
});

// ============================================================
// 4.8 NOTA DE EGRESO
// ============================================================
router.get('/encuentros/:id/nota-egreso', async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT dne.*,
             COALESCE(dne.diagnostico_ingreso, 'En estudio') as diagnostico_ingreso_val,
             COALESCE(dne.fecha_ingreso, e.fecha_hora_ingreso::date, CURRENT_DATE) as fecha_ingreso_val
      FROM doc_nota_egreso dne
      RIGHT JOIN encuentro e ON e.id_encuentro = $1
      WHERE dne.id_encuentro = $1 OR (dne.id_encuentro IS NULL AND e.id_encuentro = $1)
      LIMIT 1
    `, [req.params.id]);

    let data = result.rows[0];
    if (data) {
      if (!data.diagnostico_ingreso && data.diagnostico_ingreso_val) data.diagnostico_ingreso = data.diagnostico_ingreso_val;
      if (!data.fecha_ingreso && data.fecha_ingreso_val) data.fecha_ingreso = data.fecha_ingreso_val;
    }
    res.json({ success: true, data: data || null });
  } catch (err) {
    console.error('Error al obtener nota de egreso:', err);
    res.status(500).json({ success: false, error: 'Error al obtener nota de egreso' });
  }
});

router.post('/encuentros/:id/nota-egreso', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  const d = req.body;
  try {
    const fechaEgresoVal = d.fecha_hora_egreso ? new Date(d.fecha_hora_egreso) : new Date();
    const motivoEgreso = d.motivo_egreso || 'Mejoría';
    const estatusEncuentro =
      motivoEgreso === 'Defunción'
        ? 'defuncion'
        : motivoEgreso === 'Traslado a otra unidad'
        ? 'referido'
        : 'alta';

    const result = await pool.query(
      `INSERT INTO doc_nota_egreso (
        id_encuentro, tipo_ingreso, fecha_hora_egreso, motivo_egreso, servicio_egreso,
        diagnosticos_finales, resumen_evaluacion, tratamiento_intrahospitalario,
        problemas_pendientes, plan_manejo_egreso, recomendaciones_ambulatorias,
        factores_riesgo, pronostico, medico_responsable, medico_cedula, firmado,
        fecha_firma, firmado_por, unidad_medica, diagnostico_ingreso, fecha_ingreso
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
      )
      ON CONFLICT (id_encuentro) DO UPDATE SET
        tipo_ingreso = EXCLUDED.tipo_ingreso,
        fecha_hora_egreso = EXCLUDED.fecha_hora_egreso,
        motivo_egreso = EXCLUDED.motivo_egreso,
        servicio_egreso = EXCLUDED.servicio_egreso,
        diagnosticos_finales = EXCLUDED.diagnosticos_finales,
        resumen_evaluacion = EXCLUDED.resumen_evaluacion,
        tratamiento_intrahospitalario = EXCLUDED.tratamiento_intrahospitalario,
        problemas_pendientes = EXCLUDED.problemas_pendientes,
        plan_manejo_egreso = EXCLUDED.plan_manejo_egreso,
        recomendaciones_ambulatorias = EXCLUDED.recomendaciones_ambulatorias,
        factores_riesgo = EXCLUDED.factores_riesgo,
        pronostico = EXCLUDED.pronostico,
        medico_responsable = EXCLUDED.medico_responsable,
        medico_cedula = EXCLUDED.medico_cedula,
        firmado = EXCLUDED.firmado,
        fecha_firma = EXCLUDED.fecha_firma,
        firmado_por = EXCLUDED.firmado_por,
        unidad_medica = EXCLUDED.unidad_medica,
        diagnostico_ingreso = EXCLUDED.diagnostico_ingreso,
        fecha_ingreso = EXCLUDED.fecha_ingreso,
        updated_at = NOW()
      RETURNING *`,
      [
        req.params.id, d.tipo_ingreso || 'Urgencias directo', fechaEgresoVal,
        motivoEgreso, d.servicio_egreso || 'Hospitalización General',
        d.diagnosticos_finales || '', d.resumen_evaluacion || '', d.tratamiento_intrahospitalario || '',
        d.problemas_pendientes || '', d.plan_manejo_egreso || '', d.recomendaciones_ambulatorias || '',
        d.factores_riesgo || '', d.pronostico || 'Favorable para la vida y la función', d.medico_responsable || req.user?.username,
        d.medico_cedula || null, d.firmado !== false, d.firmado ? new Date() : null, req.user?.id_usuario || null,
        d.unidad_medica || 'Hospital General San Felipe del Progreso', d.diagnostico_ingreso || null,
        d.fecha_ingreso ? new Date(d.fecha_ingreso) : null
      ]
    );

    await pool.query(
      `UPDATE encuentro SET
        estatus = $2,
        fecha_hora_alta = COALESCE($3, fecha_hora_alta, NOW()),
        diagnostico_egreso = COALESCE(NULLIF($4, ''), diagnostico_egreso),
        updated_at = NOW()
       WHERE id_encuentro = $1`,
      [req.params.id, estatusEncuentro, fechaEgresoVal, d.diagnosticos_finales || null]
    );

    await logAudit(req, 'UPSERT', 'doc_nota_egreso', result.rows[0].id_nota_egreso, null, result.rows[0]);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error al guardar nota de egreso:', err);
    res.status(500).json({ success: false, error: 'Error al guardar nota de egreso' });
  }
});

router.delete('/encuentros/:id/nota-egreso', authorize('admin', 'medico'), async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query('DELETE FROM doc_nota_egreso WHERE id_encuentro = $1 RETURNING id_nota_egreso', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, error: 'Nota de egreso no encontrada' });

    // Revertir el encuentro a estado activo al eliminar la nota de egreso
    await pool.query(
      `UPDATE encuentro SET estatus = 'activo', fecha_hora_alta = NULL, updated_at = NOW() WHERE id_encuentro = $1`,
      [req.params.id]
    );

    res.json({ success: true, message: 'Nota de egreso eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar nota de egreso:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar nota de egreso' });
  }
});

// ============================================================
// RESUMEN DE ESTATUS DE DOCUMENTOS (SEMÁFORO CLÍNICO)
// ============================================================
router.get('/encuentros/:id/resumen-documentos', async (req: AuthRequest, res: Response) => {
  try {
    await ensurePlanificacionFamiliarTables();
    const encId = parseInt(req.params.id, 10);
    const result = await pool.query(
      `SELECT
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false), 'count', 1)
           FROM doc_aviso_privacidad WHERE id_encuentro = $1 LIMIT 1) AS aviso,
        (SELECT COUNT(*)::int FROM doc_consentimiento_informado WHERE id_encuentro = $1) AS consent_count,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false), 'count', 1)
           FROM doc_anticoncepcion_quirurgica WHERE id_encuentro = $1 LIMIT 1) AS aqf,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false), 'count', 1)
           FROM doc_consentimiento_anticonceptivo WHERE id_encuentro = $1 LIMIT 1) AS cons_anti,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false), 'count', 1)
           FROM doc_hoja_frontal WHERE id_encuentro = $1 LIMIT 1) AS frontal,
        (SELECT COUNT(*)::int FROM historia_clinica WHERE id_encuentro = $1) AS hc_adulto_count,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false))
           FROM doc_historia_clinica_pediatrica WHERE id_encuentro = $1 LIMIT 1) AS hc_ped,
        (SELECT COUNT(*)::int FROM nota_urgencias WHERE id_encuentro = $1) AS urgencias_count,
        (SELECT json_build_object('count', COUNT(*)::int, 'ultima_fecha', MAX(fecha))
           FROM nota_evolucion_diaria WHERE id_encuentro = $1) AS evolucion,
        ((SELECT COUNT(*)::int FROM doc_indicacion_orden io
            JOIN doc_hoja_indicaciones hi ON io.id_hoja_indicaciones = hi.id_hoja_indicaciones
            WHERE hi.id_encuentro = $1)
         + (SELECT COUNT(*)::int FROM indicaciones_medicas WHERE id_encuentro = $1)) AS indicaciones_count,
        (SELECT COUNT(*)::int FROM doc_solicitud_laboratorio WHERE id_encuentro = $1) AS lab_count,
        (SELECT COUNT(*)::int FROM doc_solicitud_gabinete WHERE id_encuentro = $1) AS gab_count,
        (SELECT COUNT(*)::int FROM interconsulta WHERE id_encuentro = $1) AS intercon_count,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false))
           FROM doc_hoja_diaria_urgencias_sinba16 WHERE id_encuentro = $1 LIMIT 1) AS sinba16,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false))
           FROM doc_hoja_hospitalizacion_sinba14 WHERE id_encuentro = $1 LIMIT 1) AS sinba14,
        ((SELECT COUNT(*)::int FROM partograma WHERE id_encuentro = $1)
         + (SELECT COUNT(*)::int FROM doc_partograma_ingreso WHERE id_encuentro = $1)) AS partograma_count,
        (SELECT json_build_object('registrado', true, 'firmado', COALESCE(firmado, false))
           FROM doc_nota_egreso WHERE id_encuentro = $1 LIMIT 1) AS egreso,
        (SELECT COUNT(*)::int FROM nota_ingreso WHERE id_encuentro = $1) AS nota_ingreso_count,
        (SELECT COUNT(*)::int FROM internamiento WHERE id_encuentro = $1) AS internamiento_count,
        (SELECT COUNT(*)::int FROM referencia WHERE id_encuentro = $1) AS referencia_count,
        (SELECT COUNT(*)::int FROM atencion_parto WHERE id_encuentro = $1) AS atencion_parto_count`,
      [encId]
    );

    const r = result.rows[0] || {};
    const hcAdultoCount = r.hc_adulto_count || 0;
    const hcPedReg = Boolean(r.hc_ped?.registrado);
    const evolCount = r.evolucion?.count || 0;

    const data = {
      aviso_privacidad: { registrado: Boolean(r.aviso?.registrado), firmado: Boolean(r.aviso?.firmado), count: r.aviso?.registrado ? 1 : 0 },
      consentimiento: { registrado: (r.consent_count || 0) > 0, firmado: true, count: r.consent_count || 0 },
      anticoncepcion_quirurgica: { registrado: Boolean(r.aqf?.registrado), firmado: Boolean(r.aqf?.firmado), count: r.aqf?.registrado ? 1 : 0 },
      consentimiento_anticonceptivo: { registrado: Boolean(r.cons_anti?.registrado), firmado: Boolean(r.cons_anti?.firmado), count: r.cons_anti?.registrado ? 1 : 0 },
      hoja_frontal: { registrado: Boolean(r.frontal?.registrado), firmado: Boolean(r.frontal?.firmado), count: r.frontal?.registrado ? 1 : 0 },
      historia_clinica: { registrado: hcAdultoCount > 0 || hcPedReg, firmado: hcPedReg ? Boolean(r.hc_ped?.firmado) : hcAdultoCount > 0, count: hcAdultoCount + (hcPedReg ? 1 : 0) },
      evolucion: { registrado: evolCount > 0, firmado: true, count: evolCount, ultima_fecha: r.evolucion?.ultima_fecha || null },
      indicaciones: { registrado: (r.indicaciones_count || 0) > 0, firmado: true, count: r.indicaciones_count || 0 },
      laboratorio: { registrado: (r.lab_count || 0) > 0, firmado: true, count: r.lab_count || 0 },
      gabinete: { registrado: (r.gab_count || 0) > 0, firmado: true, count: r.gab_count || 0 },
      interconsulta: { registrado: (r.intercon_count || 0) > 0, firmado: true, count: r.intercon_count || 0 },
      urgencias: { registrado: (r.urgencias_count || 0) > 0, firmado: true, count: r.urgencias_count || 0 },
      partograma: { registrado: (r.partograma_count || 0) > 0, firmado: false, count: r.partograma_count || 0 },
      sinba16: { registrado: Boolean(r.sinba16?.registrado), firmado: Boolean(r.sinba16?.firmado), count: r.sinba16?.registrado ? 1 : 0 },
      sinba14: { registrado: Boolean(r.sinba14?.registrado), firmado: Boolean(r.sinba14?.firmado), count: r.sinba14?.registrado ? 1 : 0 },
      nota_egreso: { registrado: Boolean(r.egreso?.registrado), firmado: Boolean(r.egreso?.firmado), count: r.egreso?.registrado ? 1 : 0 },
      nota_ingreso: { registrado: (r.nota_ingreso_count || 0) > 0, firmado: true, count: r.nota_ingreso_count || 0 },
      internamiento: { registrado: (r.internamiento_count || 0) > 0, firmado: true, count: r.internamiento_count || 0 },
      referencia: { registrado: (r.referencia_count || 0) > 0, firmado: true, count: r.referencia_count || 0 },
      atencion_parto: { registrado: (r.atencion_parto_count || 0) > 0, firmado: true, count: r.atencion_parto_count || 0 },
    };

    res.json({ success: true, data });
  } catch (err) {
    console.error('Error al obtener resumen de documentos:', err);
    res.status(500).json({ success: false, error: 'Error al consultar resumen de documentos' });
  }
});

// ============================================================
// GENERACIÓN DE PDF OFICIAL (15 DOCUMENTOS)
// ============================================================
router.get('/encuentros/:id/pdf/:tipo', async (req: AuthRequest, res: Response) => {
  const { id, tipo } = req.params;

  try {
    // Lanzar inicialización de logos y consulta de paciente en paralelo con la consulta del documento
    const logoPromise = LogoConfigService.isReady()
      ? Promise.resolve()
      : LogoConfigService.ensureInitialized().catch(() => {});
    const pacPromise = getPacientePorEncuentro(id);

    const resolveBase = async <T>(docPromise: Promise<T>): Promise<{ paciente: any; docRes: T } | null> => {
      const [, paciente, docRes] = await Promise.all([logoPromise, pacPromise, docPromise]);
      if (!paciente) {
        res.status(404).json({ success: false, error: 'Encuentro o paciente no encontrado' });
        return null;
      }
      return { paciente, docRes };
    };

    switch (tipo) {
      case 'aviso-privacidad': {
        const ctx = await resolveBase(
          pool.query('SELECT * FROM doc_aviso_privacidad WHERE id_encuentro = $1 ORDER BY id_aviso DESC LIMIT 1', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarAvisoPrivacidad(res, ctx.docRes.rows[0] || {}, ctx.paciente);
      }
      case 'consentimiento': {
        const ctx = await resolveBase(
          pool.query('SELECT * FROM doc_consentimiento_informado WHERE id_encuentro = $1 ORDER BY id_consentimiento DESC LIMIT 1', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarConsentimiento(res, ctx.docRes.rows[0] || {}, ctx.paciente);
      }
      case 'anticoncepcion-quirurgica': {
        await ensurePlanificacionFamiliarTables();
        const ctx = await resolveBase(
          pool.query('SELECT * FROM doc_anticoncepcion_quirurgica WHERE id_encuentro = $1 LIMIT 1', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarAnticoncepcionQuirurgica(res, ctx.docRes.rows[0] || {}, ctx.paciente);
      }
      case 'consentimiento-anticonceptivo': {
        await ensurePlanificacionFamiliarTables();
        const ctx = await resolveBase(
          pool.query('SELECT * FROM doc_consentimiento_anticonceptivo WHERE id_encuentro = $1 LIMIT 1', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarConsentimientoAnticonceptivo(res, ctx.docRes.rows[0] || {}, ctx.paciente);
      }
      case 'hoja-frontal': {
        const ctx = await resolveBase(
          pool.query('SELECT * FROM doc_hoja_frontal WHERE id_encuentro = $1', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarHojaFrontal(res, ctx.docRes.rows[0] || {}, ctx.paciente);
      }
      case 'historia-clinica': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT hc.*,
                   COALESCE(hc.medico_nombre, CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) as medico_nombre_completo,
                   COALESCE(hc.medico_cedula, pm.cedula_profesional) as medico_cedula_val
            FROM historia_clinica hc
            LEFT JOIN usuarios u ON hc.registrado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE hc.id_encuentro = $1
            ORDER BY hc.id_historia_clinica DESC LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosHC = ctx.docRes.rows[0] || {};
        if (datosHC.medico_nombre_completo) datosHC.medico_nombre = datosHC.medico_nombre_completo.trim();
        if (datosHC.medico_cedula_val) datosHC.medico_cedula = datosHC.medico_cedula_val;
        return PDFGeneratorService.generarHCGeneral(res, datosHC, ctx.paciente);
      }
      case 'hc-pediatrica': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT hp.*,
                   COALESCE(hp.medico_nombre, CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) as medico_nombre_completo,
                   COALESCE(hp.medico_cedula, pm.cedula_profesional) as medico_cedula_val
            FROM doc_historia_clinica_pediatrica hp
            LEFT JOIN usuarios u ON hp.firmado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE hp.id_encuentro = $1
            ORDER BY hp.id_hc_pediatrica DESC LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosHP = ctx.docRes.rows[0] || {};
        if (datosHP.medico_nombre_completo) datosHP.medico_nombre = datosHP.medico_nombre_completo.trim();
        if (datosHP.medico_cedula_val) datosHP.medico_cedula = datosHP.medico_cedula_val;
        return PDFGeneratorService.generarHCPediatrica(res, datosHP, ctx.paciente);
      }
      case 'urgencias': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT nu.*,
                   COALESCE(nu.medico_nombre, CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) as medico_nombre_completo,
                   COALESCE(nu.medico_cedula, pm.cedula_profesional) as medico_cedula_val
            FROM nota_urgencias nu
            LEFT JOIN usuarios u ON nu.registrado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE nu.id_encuentro = $1
            ORDER BY nu.id_nota_urgencias DESC LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosUrg = ctx.docRes.rows[0] || {};
        if (datosUrg.medico_nombre_completo) datosUrg.medico_nombre = datosUrg.medico_nombre_completo.trim();
        if (datosUrg.medico_cedula_val) datosUrg.medico_cedula = datosUrg.medico_cedula_val;
        return PDFGeneratorService.generarConsultaUrgencias(res, datosUrg, ctx.paciente);
      }
      case 'indicaciones': {
        const ctx = await resolveBase(
          Promise.all([
            pool.query('SELECT * FROM doc_hoja_indicaciones WHERE id_encuentro = $1 ORDER BY id_hoja_indicaciones DESC LIMIT 1', [id]),
            pool.query(`
              SELECT io.*
              FROM doc_indicacion_orden io
              WHERE io.id_hoja_indicaciones = (
                SELECT id_hoja_indicaciones FROM doc_hoja_indicaciones
                WHERE id_encuentro = $1 ORDER BY id_hoja_indicaciones DESC LIMIT 1
              )
              ORDER BY io.id_orden ASC
            `, [id]),
            pool.query(`
              SELECT im.id_indicacion as id_orden, im.fecha_hora_registro::date as fecha, im.fecha_hora_registro::time as hora,
                     im.indicacion,
                     COALESCE(CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, '')), u.username, 'Médico tratante') as medico_nombre,
                     COALESCE(im.medico_cedula, pm.cedula_profesional) as medico_cedula
              FROM indicaciones_medicas im
              LEFT JOIN usuarios u ON im.registrado_por = u.id_usuario
              LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
              WHERE im.id_encuentro = $1
              ORDER BY im.id_indicacion ASC
            `, [id]),
          ])
        );
        if (!ctx) return;
        const [qH, qO, qIM] = ctx.docRes;
        const hoja = qH.rows[0] || {};
        hoja.ordenes = qO.rows.length > 0 ? qO.rows : qIM.rows;
        return PDFGeneratorService.generarIndicaciones(res, hoja, ctx.paciente);
      }
      case 'nota-egreso': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT dne.*,
                   COALESCE(dne.diagnostico_ingreso, 'En estudio') as diagnostico_ingreso,
                   COALESCE(dne.fecha_ingreso, e.fecha_hora_ingreso::date, CURRENT_DATE) as fecha_ingreso,
                   COALESCE(dne.unidad_medica, 'Hospital General San Felipe del Progreso') as unidad_medica,
                   COALESCE(dne.medico_responsable, CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) as medico_nombre_completo,
                   COALESCE(dne.medico_cedula, pm.cedula_profesional) as medico_cedula_val
            FROM doc_nota_egreso dne
            RIGHT JOIN encuentro e ON e.id_encuentro = $1
            LEFT JOIN usuarios u ON dne.firmado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE dne.id_encuentro = $1
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosEgreso = ctx.docRes.rows[0] || {};
        if (datosEgreso.medico_nombre_completo && !datosEgreso.medico_responsable) {
          datosEgreso.medico_responsable = datosEgreso.medico_nombre_completo.trim();
        }
        if (datosEgreso.medico_cedula_val && !datosEgreso.medico_cedula) {
          datosEgreso.medico_cedula = datosEgreso.medico_cedula_val;
        }
        return PDFGeneratorService.generarNotaEgreso(res, datosEgreso, ctx.paciente);
      }
      case 'evolucion': {
        const ctx = await resolveBase(
          pool.query('SELECT * FROM nota_evolucion_diaria WHERE id_encuentro = $1 ORDER BY id_nota_evolucion ASC', [id])
        );
        if (!ctx) return;
        return PDFGeneratorService.generarNotasEvolucion(res, ctx.docRes.rows, ctx.paciente);
      }
      case 'partograma': {
        const ctx = await resolveBase(
          Promise.all([
            pool.query(`
              SELECT dpi.*,
                     COALESCE(dpi.medico_responsable, CONCAT('DR. ', pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) as medico_nombre_completo,
                     COALESCE(dpi.medico_cedula, pm.cedula_profesional) as medico_cedula
              FROM doc_partograma_ingreso dpi
              LEFT JOIN usuarios u ON dpi.registrado_por = u.id_usuario
              LEFT JOIN personal_medico pm ON (u.id_medico = pm.id_medico OR dpi.registrado_por = pm.id_medico)
              WHERE dpi.id_encuentro = $1
              LIMIT 1
            `, [id]),
            pool.query(`
              SELECT p.*,
                     CASE
                       WHEN pm.id_medico IS NOT NULL THEN CONCAT('DR. ', pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))
                       ELSE NULL
                     END as medico_nombre
              FROM partograma p
              LEFT JOIN usuarios u ON p.registrado_por = u.id_usuario
              LEFT JOIN personal_medico pm ON (u.id_medico = pm.id_medico OR p.registrado_por = pm.id_medico)
              WHERE p.id_encuentro = $1
              ORDER BY p.id_partograma DESC
              LIMIT 1
            `, [id]),
          ])
        );
        if (!ctx) return;
        const [qIngreso, qPart] = ctx.docRes;
        const datos = qIngreso.rows[0] || qPart.rows[0] || {};
        if (datos.medico_nombre_completo && !datos.medico_responsable) {
          datos.medico_responsable = datos.medico_nombre_completo;
        }
        return PDFGeneratorService.generarPartograma(res, datos, ctx.paciente);
      }
      case 'gabinete': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT g.*,
                   CASE
                     WHEN pm.id_medico IS NOT NULL THEN CONCAT('DR. ', pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))
                     ELSE g.medico_solicitante
                   END as medico_nombre_completo
            FROM doc_solicitud_gabinete g
            LEFT JOIN usuarios u ON (g.firmado_por = u.id_usuario OR g.medico_solicitante = u.username)
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE g.id_encuentro = $1
            ORDER BY g.id_solicitud DESC
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosGab = ctx.docRes.rows[0] || {};
        if (datosGab.medico_nombre_completo) {
          datosGab.medico_solicitante = datosGab.medico_nombre_completo.trim();
        }
        return PDFGeneratorService.generarGabinete(res, datosGab, ctx.paciente);
      }
      case 'laboratorio': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT l.*,
                   CASE
                     WHEN pm.id_medico IS NOT NULL THEN CONCAT('DR. ', pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))
                     ELSE l.medico_solicitante
                   END as medico_nombre_completo,
                   COALESCE(l.medico_cedula, pm.cedula_profesional) as medico_cedula_calc
            FROM doc_solicitud_laboratorio l
            LEFT JOIN usuarios u ON (l.firmado_por = u.id_usuario OR l.medico_solicitante = u.username)
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE l.id_encuentro = $1
            ORDER BY l.id_solicitud_lab DESC
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosLab = ctx.docRes.rows[0] || {};
        if (datosLab.medico_nombre_completo) {
          datosLab.medico_solicitante = datosLab.medico_nombre_completo.trim();
        }
        if (datosLab.medico_cedula_calc && !datosLab.medico_cedula) {
          datosLab.medico_cedula = datosLab.medico_cedula_calc;
        }
        return PDFGeneratorService.generarLaboratorio(res, datosLab, ctx.paciente);
      }
      case 'interconsulta': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT ic.*,
                   COALESCE(ic.medico_solicitante_nombre, CONCAT(pms.nombre, ' ', pms.apellido_paterno, ' ', COALESCE(pms.apellido_materno, ''))) as medico_solicitante_calc,
                   COALESCE(ic.medico_receptor_nombre, CONCAT(pmr.nombre, ' ', pmr.apellido_paterno, ' ', COALESCE(pmr.apellido_materno, ''))) as medico_receptor_calc
            FROM interconsulta ic
            LEFT JOIN personal_medico pms ON ic.medico_solicitante = pms.id_medico
            LEFT JOIN personal_medico pmr ON ic.medico_receptor = pmr.id_medico
            WHERE ic.id_encuentro = $1
            ORDER BY ic.id_interconsulta DESC
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosIC = ctx.docRes.rows[0] || {};
        if (datosIC.medico_solicitante_calc && !datosIC.medico_solicitante_nombre) {
          datosIC.medico_solicitante_nombre = datosIC.medico_solicitante_calc.trim();
        }
        if (datosIC.medico_receptor_calc && !datosIC.medico_receptor_nombre) {
          datosIC.medico_receptor_nombre = datosIC.medico_receptor_calc.trim();
        }
        return PDFGeneratorService.generarInterconsulta(res, datosIC, ctx.paciente);
      }
      case 'sinba-14': {
        const ctx = await resolveBase(
          pool.query(`
            SELECT s.*,
                   COALESCE(NULLIF(TRIM(s.medico_responsable), ''), CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) AS medico_responsable_calc,
                   COALESCE(NULLIF(TRIM(s.medico_cedula), ''), pm.cedula_profesional) AS medico_cedula_calc
            FROM doc_hoja_hospitalizacion_sinba14 s
            LEFT JOIN usuarios u ON s.firmado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE s.id_encuentro = $1
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosS14 = ctx.docRes.rows[0] || {};
        if (datosS14.medico_responsable_calc && !datosS14.medico_responsable) {
          datosS14.medico_responsable = datosS14.medico_responsable_calc.trim();
        }
        if (datosS14.medico_cedula_calc && !datosS14.medico_cedula) {
          datosS14.medico_cedula = datosS14.medico_cedula_calc.trim();
        }
        return await OfficialPdfService.generarSINBA14(res, datosS14, ctx.paciente);
      }
      case 'sinba-16': {
        await ensureSinba16ExtraCols();
        const ctx = await resolveBase(
          pool.query(`
            SELECT s.*,
                   COALESCE(NULLIF(TRIM(s.medico_responsable), ''), CONCAT(pm.nombre, ' ', pm.apellido_paterno, ' ', COALESCE(pm.apellido_materno, ''))) AS medico_responsable_calc,
                   COALESCE(NULLIF(TRIM(s.medico_cedula), ''), pm.cedula_profesional) AS medico_cedula_calc
            FROM doc_hoja_diaria_urgencias_sinba16 s
            LEFT JOIN usuarios u ON s.firmado_por = u.id_usuario
            LEFT JOIN personal_medico pm ON u.id_medico = pm.id_medico
            WHERE s.id_encuentro = $1
            LIMIT 1
          `, [id])
        );
        if (!ctx) return;
        const datosS16 = ctx.docRes.rows[0] || {};
        if (datosS16.medico_responsable_calc && !datosS16.medico_responsable) {
          datosS16.medico_responsable = datosS16.medico_responsable_calc.trim();
        }
        if (datosS16.medico_cedula_calc && !datosS16.medico_cedula) {
          datosS16.medico_cedula = datosS16.medico_cedula_calc.trim();
        }
        return await OfficialPdfService.generarSINBA16(res, datosS16, ctx.paciente);
      }
      default:
        return res.status(400).json({ success: false, error: `Tipo de documento inválido: ${tipo}` });
    }
  } catch (err: any) {
    console.error('Error al generar PDF:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: 'Error al generar documento PDF' });
    }
  }
});

export default router;
