import jwt from 'jsonwebtoken';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not defined.');
  }
  return secret;
}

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
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

export function verifyAdminToken(token: string): AdminJwtPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AdminJwtPayload;
    if (decoded.role !== 'admin') return null;
    return decoded;
  } catch {
    return null;
  }
}
