import pool from '../config/database';
import { AuthRequest } from '../types';

function cleanIp(rawIp: any): string {
  if (!rawIp) return '127.0.0.1';
  const str = Array.isArray(rawIp) ? rawIp[0] : String(rawIp);
  if (!str) return '127.0.0.1';
  const first = str.split(',')[0].trim();
  const clean = first.replace(/^::ffff:/, '');
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean)) return clean;
  if (clean.includes(':')) return clean;
  return '127.0.0.1';
}

function extractClientIp(req: any): string {
  const forwarded = req?.headers?.['x-forwarded-for'];
  const realIp = req?.headers?.['x-real-ip'];
  const vercelIp = req?.headers?.['x-vercel-forwarded-for'];
  const remote = req?.socket?.remoteAddress;
  return cleanIp(forwarded || vercelIp || realIp || req?.ip || remote);
}

/**
 * Registra una acción en la bitácora de auditoría (audit_log).
 * Operación estrictamente append-only (INSERT).
 */
export async function logAudit(
  req: AuthRequest,
  accion: string,
  tabla: string,
  id_registro: number | null,
  datosAnteriores: any | null,
  datosNuevos: any | null
) {
  try {
    const accionNorm = String(accion || 'EVENTO').trim().toUpperCase().slice(0, 20);
    const tablaNorm = String(tabla || 'desconocida').trim().slice(0, 100);
    const userAgentRaw = (req as any)?.headers?.['user-agent'];
    const userAgent = typeof userAgentRaw === 'string' ? userAgentRaw.slice(0, 500) : null;

    await pool.query(
      `INSERT INTO audit_log (id_usuario, accion, tabla, id_registro, datos_anteriores, datos_nuevos, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        req.user?.id_usuario || null,
        accionNorm,
        tablaNorm,
        id_registro,
        datosAnteriores ? JSON.stringify(datosAnteriores) : null,
        datosNuevos ? JSON.stringify(datosNuevos) : null,
        extractClientIp(req),
        userAgent,
      ]
    );
  } catch (err) {
    console.error('Error en audit_log:', err);
    // No fallar la operación por error de auditoría
  }
}

export function auditMiddleware(accion: string, tabla: string) {
  return async (req: AuthRequest, res: import('express').Response, next: import('express').NextFunction) => {
    // Para capturar la respuesta
    const originalSend = res.send;
    res.send = function (body) {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        try {
          const bodyJson = JSON.parse(body);
          if (bodyJson.success && bodyJson.data) {
            const id_registro = bodyJson.data.id || bodyJson.data[`id_${tabla}`] || null;
            logAudit(req, accion, tabla, id_registro, req.body, bodyJson.data).catch(console.error);
          }
        } catch (_e) {}
      }
      return originalSend.call(this, body);
    };
    next();
  };
}
