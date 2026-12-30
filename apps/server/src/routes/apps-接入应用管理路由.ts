import { Router } from 'express';
import {
  CreateAppSchema,
  ERROR_CODES,
  RiskShieldError,
  UpdateAppSchema,
  type RegisteredApp,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genApiKey, genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

function maskApiKey(rawKey: string): string {
  if (rawKey.length <= 14) return 'rs_****';
  return `${rawKey.slice(0, 10)}••••••••${rawKey.slice(-4)}`;
}

function mapAppRow(r: Record<string, unknown>, exposeSecret = true): RegisteredApp {
  const rawKey = String(r.api_key);
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    type: r.type as RegisteredApp['type'],
    securityTier: r.security_tier as RegisteredApp['securityTier'],
    failStrategy: r.fail_strategy as RegisteredApp['failStrategy'],
    defaultPolicyId: r.default_policy_id ? String(r.default_policy_id) : null,
    apiKey: exposeSecret ? rawKey : maskApiKey(rawKey),
    owner: String(r.owner),
    description: String(r.description),
    status: r.status as RegisteredApp['status'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function createAppsRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const rows = db.prepare('SELECT * FROM apps ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    // 三权分立：仅 ADMIN 可查看生产明文 API Key，RISK_OPS 与 AUDITOR 均返回掩码脱敏密钥
    const isAdmin = req.user?.role === 'ADMIN';
    ok(
      req,
      res,
      rows.map((r) => mapAppRow(r, isAdmin))
    );
  });

  router.post('/', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreateAppSchema.parse(req.body);
      const existing = db.prepare('SELECT id FROM apps WHERE code = ?').get(parsed.code);
      if (existing) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `应用编码 ${parsed.code} 已存在`);
      }

      const id = genId('app');
      const apiKey = genApiKey(parsed.code);
      const now = nowIso();

      db.prepare(
        `INSERT INTO apps (id, code, name, type, security_tier, fail_strategy, default_policy_id, api_key, owner, description, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`
      ).run(
        id,
        parsed.code,
        parsed.name,
        parsed.type,
        parsed.securityTier,
        parsed.failStrategy,
        parsed.defaultPolicyId ?? null,
        apiKey,
        parsed.owner,
        parsed.description,
        now,
        now
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'APP_CREATE',
        resourceType: 'APP',
        resourceId: id,
        detail: { code: parsed.code, type: parsed.type, securityTier: parsed.securityTier },
      });

      const created = db.prepare('SELECT * FROM apps WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapAppRow(created), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = UpdateAppSchema.parse(req.body);
      const current = db.prepare('SELECT * FROM apps WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应接入应用');
      }

      const now = nowIso();
      db.prepare(
        `UPDATE apps SET
          name = ?, security_tier = ?, fail_strategy = ?, default_policy_id = ?, owner = ?, description = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        String(parsed.name ?? current.name),
        String(parsed.securityTier ?? current.security_tier),
        String(parsed.failStrategy ?? current.fail_strategy),
        parsed.defaultPolicyId !== undefined
          ? parsed.defaultPolicyId
          : current.default_policy_id
            ? String(current.default_policy_id)
            : null,
        String(parsed.owner ?? current.owner),
        String(parsed.description ?? current.description),
        String(parsed.status ?? current.status),
        now,
        id
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'APP_UPDATE',
        resourceType: 'APP',
        resourceId: id,
        detail: parsed as Record<string, unknown>,
      });

      const updated = db.prepare('SELECT * FROM apps WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapAppRow(updated));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/rotate-key', requireRoles('ADMIN'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM apps WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应接入应用');
      }

      const nextKey = genApiKey(String(current.code));
      const now = nowIso();
      db.prepare('UPDATE apps SET api_key = ?, updated_at = ? WHERE id = ?').run(nextKey, now, id);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'APP_KEY_ROTATE',
        resourceType: 'APP',
        resourceId: id,
        detail: { code: current.code },
      });

      const updated = db.prepare('SELECT * FROM apps WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapAppRow(updated));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
