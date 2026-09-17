import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'nss-sce-kiit-fcfs-secure-jwt-token-key-2026';
const JWT_EXPIRES_IN = '8h';

export interface AdminJwtPayload {
  sub: string;
  username: string;
  role: 'admin';
  iat?: number;
  exp?: number;
}

export function signAdminToken(username: string): string {
  const payload: AdminJwtPayload = {
    sub: 'admin-1',
    username,
    role: 'admin'
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyAdminToken(token: string): AdminJwtPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AdminJwtPayload;
    if (decoded.role !== 'admin') return null;
    return decoded;
  } catch {
    return null;
  }
}
