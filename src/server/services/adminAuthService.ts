import bcrypt from 'bcryptjs';
import { signAdminToken, verifyAdminToken, AdminJwtPayload } from '../auth/jwt.ts';
import { db } from '../db/index.ts';

export class AdminAuthService {
  static async login(username: string, password: string): Promise<{ success: boolean; token?: string; error?: string }> {
    const expectedUser = process.env.ADMIN_USERNAME?.trim();
    const expectedPass = process.env.ADMIN_PASSWORD?.trim();

    if (!expectedUser || !expectedPass) {
      console.error('[AdminAuthService] Error: ADMIN_USERNAME or ADMIN_PASSWORD environment variable is not configured.');
      return { success: false, error: 'Server authentication configuration error. Please contact administrator.' };
    }

    if (!username || !password) {
      return { success: false, error: 'Invalid username or password' };
    }

    if (username.trim() !== expectedUser) {
      return { success: false, error: 'Invalid username or password' };
    }

    // Check direct equality or bcrypt hash
    let isMatch = password === expectedPass;
    if (!isMatch && process.env.ADMIN_PASSWORD_HASH) {
      try {
        isMatch = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
      } catch {
        isMatch = false;
      }
    }

    if (!isMatch) {
      return { success: false, error: 'Invalid username or password' };
    }

    const token = signAdminToken(expectedUser);

    return { success: true, token };
  }

  static verifyToken(token: string): AdminJwtPayload | null {
    return verifyAdminToken(token);
  }
}
