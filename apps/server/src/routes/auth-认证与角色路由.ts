import { Router } from 'express';
import {
  ChangePasswordSchema,
  CreateUserSchema,
  ERROR_CODES,
  LoginSchema,
  RiskShieldError,
  UpdateUserRoleSchema,
  type AuthUser,
  type UserAccountSummary,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, hashPassword, nowIso, signToken, verifyPassword } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

const MAX_LOGIN_FAILURES = 8;
const LOGIN_WINDOW_MS = 5 * 60 * 1000;

export function createAuthRouter(db: SqliteDb, authSecret: string): Router {
  const router = Router();
  const failureMap = new Map<string, { count: number; resetAt: number }>();

  router.post('/login', (req, res, next) => {
    try {
      const parsed = LoginSchema.parse(req.body);
      const key = `${req.ip ?? 'unknown'}|${parsed.username}`;
      const nowMs = Date.now();
      const entry = failureMap.get(key);
      if (entry && entry.resetAt > nowMs && entry.count >= MAX_LOGIN_FAILURES) {
        throw new RiskShieldError(429, ERROR_CODES.RATE_LIMITED, '登录失败次数过多，请 5 分钟后重试');
      }
      if (entry && entry.resetAt <= nowMs) {
        failureMap.delete(key);
      }

      const row = db
        .prepare('SELECT id, username, password_hash, display_name, role, token_version FROM users WHERE username = ?')
        .get(parsed.username) as
        | {
            id: string;
            username: string;
            password_hash: string;
            display_name: string;
            role: AuthUser['role'];
            token_version: number;
          }
        | undefined;

      const check = row ? verifyPassword(parsed.password, row.password_hash) : { valid: false, legacy: false };
      if (!row || !check.valid) {
        const curr = failureMap.get(key);
        if (!curr || curr.resetAt <= nowMs) {
          failureMap.set(key, { count: 1, resetAt: nowMs + LOGIN_WINDOW_MS });
        } else {
          curr.count += 1;
        }
        throw new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '用户名或密码错误');
      }

      failureMap.delete(key);
      if (check.legacy) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(parsed.password), row.id);
      }

      const user: AuthUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: row.role,
      };
      const token = signToken(user, authSecret, Number(row.token_version ?? 1));

      appendAuditLog(db, {
        actor: user.username,
        role: user.role,
        action: 'CONSOLE_LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
      });

      ok(req, res, { token, user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (req, res, next) => {
    try {
      if (!req.user) {
        throw new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '未登录会话');
      }
      db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.user.id);
      appendAuditLog(db, {
        actor: req.user.username,
        role: req.user.role,
        action: 'CONSOLE_LOGOUT',
        resourceType: 'USER',
        resourceId: req.user.id,
      });
      ok(req, res, { loggedOut: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/change-password', (req, res, next) => {
    try {
      if (!req.user) {
        throw new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '未登录会话');
      }
      const parsed = ChangePasswordSchema.parse(req.body);
      if (parsed.currentPassword === parsed.newPassword) {
        throw new RiskShieldError(400, ERROR_CODES.BAD_REQUEST, '新密码不能与当前密码相同');
      }

      const row = db
        .prepare('SELECT id, username, password_hash, display_name, role, token_version FROM users WHERE id = ?')
        .get(req.user.id) as
        | {
            id: string;
            username: string;
            password_hash: string;
            display_name: string;
            role: AuthUser['role'];
            token_version: number;
          }
        | undefined;

      if (!row || !verifyPassword(parsed.currentPassword, row.password_hash).valid) {
        throw new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '当前密码校验失败');
      }

      const nextVersion = Number(row.token_version ?? 1) + 1;
      db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
        hashPassword(parsed.newPassword),
        nextVersion,
        row.id
      );

      const user: AuthUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: row.role,
      };
      const newToken = signToken(user, authSecret, nextVersion);

      appendAuditLog(db, {
        actor: user.username,
        role: user.role,
        action: 'PASSWORD_CHANGED',
        resourceType: 'USER',
        resourceId: user.id,
        detail: { tokenVersion: nextVersion, revokedOldTokens: true },
      });

      ok(req, res, { changed: true, token: newToken, user });
    } catch (err) {
      next(err);
    }
  });

  router.get('/users', requireRoles('ADMIN'), (req, res) => {
    const rows = db
      .prepare('SELECT id, username, display_name, role, token_version, created_at FROM users ORDER BY created_at ASC')
      .all() as Array<Record<string, unknown>>;
    const users: UserAccountSummary[] = rows.map((r) => ({
      id: String(r.id),
      username: String(r.username),
      displayName: String(r.display_name),
      role: r.role as AuthUser['role'],
      tokenVersion: Number(r.token_version ?? 1),
      createdAt: String(r.created_at),
    }));
    ok(req, res, users);
  });

  router.post('/users', requireRoles('ADMIN'), (req, res, next) => {
    try {
      const parsed = CreateUserSchema.parse(req.body);
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(parsed.username);
      if (exists) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `账号 ${parsed.username} 已存在`);
      }
      const id = genId('usr');
      const now = nowIso();
      db.prepare(
        `INSERT INTO users (id, username, password_hash, display_name, role, token_version, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(id, parsed.username, hashPassword(parsed.password), parsed.displayName, parsed.role, now);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'USER_CREATE',
        resourceType: 'USER',
        resourceId: id,
        detail: { username: parsed.username, role: parsed.role },
      });

      ok(
        req,
        res,
        {
          id,
          username: parsed.username,
          displayName: parsed.displayName,
          role: parsed.role,
          tokenVersion: 1,
          createdAt: now,
        } satisfies UserAccountSummary,
        201
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch('/users/:id/role', requireRoles('ADMIN'), (req, res, next) => {
    try {
      const parsed = UpdateUserRoleSchema.parse(req.body);
      const targetId = String(req.params.id);
      const row = db
        .prepare('SELECT id, username, display_name, role, token_version, created_at FROM users WHERE id = ?')
        .get(targetId) as
        | {
            id: string;
            username: string;
            display_name: string;
            role: AuthUser['role'];
            token_version: number;
            created_at: string;
          }
        | undefined;

      if (!row) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '用户不存在');
      }

      const nextRole = parsed.role ?? row.role;
      const shouldRevoke = parsed.revokeSessions === true || nextRole !== row.role;
      const nextTv = shouldRevoke ? Number(row.token_version ?? 1) + 1 : Number(row.token_version ?? 1);

      db.prepare('UPDATE users SET role = ?, token_version = ? WHERE id = ?').run(nextRole, nextTv, row.id);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'USER_ROLE_OR_SESSION_UPDATE',
        resourceType: 'USER',
        resourceId: row.id,
        detail: { username: row.username, prevRole: row.role, nextRole, revokedSessions: shouldRevoke },
      });

      ok(req, res, {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: nextRole,
        tokenVersion: nextTv,
        createdAt: row.created_at,
      } satisfies UserAccountSummary);
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', (req, res) => {
    ok(req, res, { user: req.user });
  });

  router.get('/demo-accounts', (req, res) => {
    ok(req, res, {
      accounts: [
        { username: 'admin', displayName: '安全风控总监', role: 'ADMIN', hint: '全权限（策略/名单/应用/工单/审计）' },
        { username: 'risk-ops', displayName: '风控策略工程师', role: 'RISK_OPS', hint: '策略编排、名单维护与工单处置' },
        { username: 'auditor', displayName: '合规审计专员', role: 'AUDITOR', hint: '只读审计、哈希链校验与态势查看' },
      ],
    });
  });

  return router;
}
