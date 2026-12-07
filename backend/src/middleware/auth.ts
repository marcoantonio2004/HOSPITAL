import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { JwtPayload, AuthRequest } from '../types';
export type { AuthRequest };
import pool from '../config/database';

if (!process.env.VERCEL) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('dotenv').config();
  } catch (_) {}
}

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET is required in production');
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  let token = req.cookies?.token;
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ success: false, error: 'No autenticado' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET || 'expediente_clinico_secret') as JwtPayload;

    // Verificar usuario activo y rol actualizado directamente en BD
    const userResult = await pool.query(
      `SELECT u.activo, u.id_rol, r.nombre AS rol_nombre
       FROM usuarios u
       JOIN roles r ON u.id_rol = r.id_rol
       WHERE u.id_usuario = $1`,
      [decoded.id_usuario]
    );
    if (userResult.rows.length === 0 || !userResult.rows[0].activo) {
      return res.status(401).json({ success: false, error: 'Usuario inactivo o eliminado' });
    }

    req.user = {
      ...decoded,
      id_rol: userResult.rows[0].id_rol,
      rol_nombre: userResult.rows[0].rol_nombre,
    };
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Token inválido o expirado' });
  }
}

export function authorize(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'No autenticado' });
    }
    if (!roles.includes(req.user.rol_nombre)) {
      return res.status(403).json({ success: false, error: 'Sin permisos para esta acción' });
    }
    next();
  };
}
