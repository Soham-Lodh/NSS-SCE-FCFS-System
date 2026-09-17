import { Request, Response, NextFunction } from 'express';
import { verifyAdminToken, AdminJwtPayload } from '../auth/jwt.ts';

export interface AdminRequest extends Request {
  admin?: AdminJwtPayload;
}

export function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  // Check cookie or Bearer header
  let token = req.cookies?.['nss_admin_token'];

  if (!token && req.headers.authorization) {
    const parts = req.headers.authorization.split(' ');
    if (parts.length === 2 && parts[0] === 'Bearer') {
      token = parts[1];
    }
  }

  if (!token) {
    res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Admin authorization required. Please log in.'
      }
    });
    return;
  }

  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Admin session has expired or is invalid.'
      }
    });
    return;
  }

  req.admin = payload;
  next();
}
