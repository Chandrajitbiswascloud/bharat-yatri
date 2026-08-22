/// <reference path="../types/global.d.ts" />
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  userId: string;
  role: string;
  phone: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
  headers: Record<string, string | string[] | undefined>;
}

const JWT_SECRET: string = process.env.JWT_SECRET || 'bharat_yatri_jwt_secret_key_2026_sih_super_secure';

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): any {
  const authHeader = req.headers.authorization as string | undefined;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: missing or invalid token' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      userId: decoded.userId,
      role: decoded.role || 'user',
      phone: decoded.phone || ''
    };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized: invalid or expired token' });
  }
}

export function authorizeRoles(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): any => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: role '${req.user.role}' is not authorized for this resource` });
    }
    return next();
  };
}
