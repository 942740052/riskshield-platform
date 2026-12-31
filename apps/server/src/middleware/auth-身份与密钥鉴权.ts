import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES, RiskShieldError, type AuthUser, type RegisteredApp, type UserRole } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { stmt } from '../db/stmt-预编译语句缓存.js';
import { verifyToken } from '../utils/id-标识与哈希工具.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      registeredApp?: RegisteredApp;
    }
  }
}

export function verifyActiveToken(
  db: SqliteDb,
  token: string,
  authSecret: string
): AuthUser | null {
  const verified = verifyToken(token, authSecret);
  if (!verified) return null;
  const row = stmt(db, 'SELECT id, username, display_name, role, token_version FROM users WHERE id = ?').get(
    verified.id
  ) as { id: string; username: string; display_name: string; role: UserRole; token_version: number } | undefined;
  if (!row || Number(row.token_version) !== verified.tokenVersion) {
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
  };
}

export function createConsoleAuthMiddleware(db: SqliteDb, authSecret: string, demoAuth = true) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const user = verifyActiveToken(db, token, authSecret);
      if (!user) {
        next(new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '登录凭证无效、已登出或已过期，请重新登录'));
        return;
      }
      req.user = user;
      next();
      return;
    }

    if (!demoAuth) {
      const pathname = req.originalUrl.split('?')[0];
      if (req.method === 'POST' && pathname === '/api/v1/auth/login') {
        next();
        return;
      }
      next(new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '请先登录'));
      return;
    }

    // 仅开发/演示模式允许未携带 Token 时以演示管理员身份访问控制台
    req.user = {
      id: 'usr_admin',
      username: 'admin',
      displayName: '安全风控总监',
      role: 'ADMIN',
    };
    next();
  };
}

export function requireRoles(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '未认证请求'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(
        new RiskShieldError(
          403,
          ERROR_CODES.FORBIDDEN,
          `当前角色 (${req.user.role}) 无权限执行此操作，需要角色: ${roles.join(' / ')}`
        )
      );
      return;
    }
    next();
  };
}

export function createApiKeyAuthMiddleware(db: SqliteDb) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const rawKey = req.headers['x-api-key'];
    const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!apiKey) {
      next(new RiskShieldError(401, ERROR_CODES.INVALID_API_KEY, '缺少 X-API-Key 鉴权头'));
      return;
    }

    const row = stmt(db, 'SELECT * FROM apps WHERE api_key = ?')
      .get(apiKey) as Record<string, unknown> | undefined;

    if (!row) {
      next(new RiskShieldError(401, ERROR_CODES.INVALID_API_KEY, '无效的应用 API Key'));
      return;
    }

    if (row.status !== 'ACTIVE') {
      next(new RiskShieldError(403, ERROR_CODES.FORBIDDEN, `应用 ${String(row.code)} 当前已暂停接入`));
      return;
    }

    req.registeredApp = {
      id: String(row.id),
      code: String(row.code),
      name: String(row.name),
      type: row.type as RegisteredApp['type'],
      securityTier: row.security_tier as RegisteredApp['securityTier'],
      failStrategy: row.fail_strategy as RegisteredApp['failStrategy'],
      defaultPolicyId: row.default_policy_id ? String(row.default_policy_id) : null,
      apiKey: String(row.api_key),
      owner: String(row.owner),
      description: String(row.description),
      status: row.status as RegisteredApp['status'],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
    next();
  };
}
