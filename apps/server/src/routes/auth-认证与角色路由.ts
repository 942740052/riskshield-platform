import { Router } from 'express';
import { ERROR_CODES, LoginSchema, RiskShieldError, type AuthUser } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { hashPassword, signToken } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

export function createAuthRouter(db: SqliteDb, authSecret: string): Router {
  const router = Router();

  router.post('/login', (req, res, next) => {
    try {
      const parsed = LoginSchema.parse(req.body);
      const row = db
        .prepare('SELECT id, username, password_hash, display_name, role FROM users WHERE username = ?')
        .get(parsed.username) as
        | { id: string; username: string; password_hash: string; display_name: string; role: AuthUser['role'] }
        | undefined;

      if (!row || row.password_hash !== hashPassword(parsed.password)) {
        throw new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, '用户名或密码错误');
      }

      const user: AuthUser = {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: row.role,
      };
      const token = signToken(user, authSecret);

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
