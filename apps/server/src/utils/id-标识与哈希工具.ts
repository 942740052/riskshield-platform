import crypto from 'node:crypto';
import type { AuthUser } from '@riskshield/shared';

export function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function genApiKey(appCode: string): string {
  const safe = appCode.replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'app';
  return `rs_live_${safe}_${crypto.randomBytes(12).toString('hex')}`;
}

export function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): { valid: boolean; legacy: boolean } {
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return { valid: false, legacy: false };
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return { valid: false, legacy: false };
    return { valid: crypto.timingSafeEqual(derived, expected), legacy: false };
  }

  // 兼容旧版静态盐 SHA-256 哈希，登录成功后自动升级为 scrypt
  const legacyHash = sha256Hex(`riskshield_salt_v1::${password}`);
  const actualBuf = Buffer.from(legacyHash, 'utf8');
  const storedBuf = Buffer.from(stored, 'utf8');
  const valid = actualBuf.length === storedBuf.length && crypto.timingSafeEqual(actualBuf, storedBuf);
  return { valid, legacy: valid };
}

export function signToken(user: AuthUser, secret: string, tokenVersion = 1): string {
  const payload = Buffer.from(
    JSON.stringify({
      ...user,
      tv: tokenVersion,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token: string, secret: string): (AuthUser & { tokenVersion: number }) | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AuthUser & {
      exp?: number;
      tv?: number;
    };
    if (parsed.exp && parsed.exp < Date.now()) return null;
    return {
      id: parsed.id,
      username: parsed.username,
      displayName: parsed.displayName,
      role: parsed.role,
      tokenVersion: typeof parsed.tv === 'number' ? parsed.tv : 1,
    };
  } catch {
    return null;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
