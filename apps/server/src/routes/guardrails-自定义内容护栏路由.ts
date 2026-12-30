import { Router } from 'express';
import {
  CreateCustomGuardrailSchema,
  ERROR_CODES,
  RiskShieldError,
  UpdateCustomGuardrailSchema,
  type CustomGuardrailRule,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { assertSafeRegex } from '../engine/guardrail-AI内容安全护栏.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

function mapGuardRow(r: Record<string, unknown>): CustomGuardrailRule {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    category: r.category as CustomGuardrailRule['category'],
    scenes: JSON.parse(String(r.scenes_json)),
    matchType: r.match_type as CustomGuardrailRule['matchType'],
    pattern: String(r.pattern),
    action: r.action as CustomGuardrailRule['action'],
    score: Number(r.score),
    replacement: r.replacement ? String(r.replacement) : null,
    enabled: Boolean(r.enabled),
    description: String(r.description),
    createdAt: String(r.created_at),
  };
}

export function createGuardrailsRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const rows = db
      .prepare('SELECT * FROM custom_guardrails ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    ok(req, res, rows.map(mapGuardRow));
  });

  router.post('/', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreateCustomGuardrailSchema.parse(req.body);
      if (parsed.matchType === 'REGEX') {
        try {
          assertSafeRegex(parsed.pattern);
        } catch (err) {
          throw new RiskShieldError(400, ERROR_CODES.VALIDATION_ERROR, err instanceof Error ? err.message : '正则校验失败');
        }
      }

      const existing = db.prepare('SELECT id FROM custom_guardrails WHERE code = ?').get(parsed.code);
      if (existing) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `自定义护栏编码 ${parsed.code} 已存在`);
      }

      const id = genId('cg');
      const now = nowIso();
      db.prepare(
        `INSERT INTO custom_guardrails (
          id, code, name, category, scenes_json, match_type, pattern, action, score, replacement, enabled, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        parsed.code,
        parsed.name,
        parsed.category,
        JSON.stringify(parsed.scenes),
        parsed.matchType,
        parsed.pattern,
        parsed.action,
        parsed.score,
        parsed.replacement ?? null,
        parsed.enabled ? 1 : 0,
        parsed.description,
        now
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'GUARDRAIL_CREATE',
        resourceType: 'CUSTOM_GUARDRAIL',
        resourceId: id,
        detail: { code: parsed.code, matchType: parsed.matchType, action: parsed.action },
      });

      const created = db.prepare('SELECT * FROM custom_guardrails WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapGuardRow(created), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = UpdateCustomGuardrailSchema.parse(req.body);
      const current = db.prepare('SELECT * FROM custom_guardrails WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应自定义护栏');
      }

      const nextPattern = parsed.pattern ?? String(current.pattern);
      if (String(current.match_type) === 'REGEX' && parsed.pattern) {
        try {
          assertSafeRegex(nextPattern);
        } catch (err) {
          throw new RiskShieldError(400, ERROR_CODES.VALIDATION_ERROR, err instanceof Error ? err.message : '正则校验失败');
        }
      }

      db.prepare(
        `UPDATE custom_guardrails SET name = ?, pattern = ?, action = ?, score = ?, replacement = ?, enabled = ?, description = ? WHERE id = ?`
      ).run(
        String(parsed.name ?? current.name),
        nextPattern,
        String(parsed.action ?? current.action),
        Number(parsed.score ?? current.score),
        parsed.replacement !== undefined
          ? parsed.replacement
          : current.replacement
            ? String(current.replacement)
            : null,
        parsed.enabled !== undefined ? (parsed.enabled ? 1 : 0) : Number(current.enabled),
        String(parsed.description ?? current.description),
        id
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'GUARDRAIL_UPDATE',
        resourceType: 'CUSTOM_GUARDRAIL',
        resourceId: id,
        detail: parsed as Record<string, unknown>,
      });

      const updated = db.prepare('SELECT * FROM custom_guardrails WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapGuardRow(updated));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM custom_guardrails WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应自定义护栏');
      }
      db.prepare('DELETE FROM custom_guardrails WHERE id = ?').run(id);
      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'GUARDRAIL_DELETE',
        resourceType: 'CUSTOM_GUARDRAIL',
        resourceId: id,
        detail: { code: current.code },
      });
      ok(req, res, { deleted: true, id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
