import { Router } from 'express';
import {
  CreatePolicySchema,
  CreateRuleSchema,
  ERROR_CODES,
  PolicyReplaySchema,
  PolicyRollbackSchema,
  RiskShieldError,
  UpdatePolicySchema,
  UpdateRuleSchema,
  type RiskPolicy,
  type RiskRule,
  type VelocityPolicy,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';
import {
  listPolicySnapshots,
  rollbackPolicyToVersion,
  savePolicySnapshot,
  simulatePolicyReplay,
} from '../engine/replay-策略版本与回溯仿真引擎.js';

function mapRuleRow(r: Record<string, unknown>): RiskRule {
  return {
    id: String(r.id),
    policyId: String(r.policy_id),
    code: String(r.code),
    name: String(r.name),
    category: r.category as RiskRule['category'],
    priority: Number(r.priority),
    weight: Number(r.weight),
    action: r.action as RiskRule['action'],
    matchLogic: (r.match_logic === 'ANY' ? 'ANY' : 'ALL') as RiskRule['matchLogic'],
    enabled: Boolean(r.enabled),
    conditions: JSON.parse(String(r.conditions_json)),
    description: String(r.description),
    createdAt: String(r.created_at),
  };
}

function mapPolicyRow(r: Record<string, unknown>, rules: RiskRule[]): RiskPolicy {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    scene: r.scene as RiskPolicy['scene'],
    scope: (r.scope === 'APP' ? 'APP' : 'GLOBAL') as RiskPolicy['scope'],
    appCode: r.app_code ? String(r.app_code) : null,
    mode: r.mode as RiskPolicy['mode'],
    blockThreshold: Number(r.block_threshold),
    challengeThreshold: Number(r.challenge_threshold),
    description: String(r.description),
    version: Number(r.version),
    updatedAt: String(r.updated_at),
    rules,
  };
}

export function createPoliciesRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const policies = db.prepare('SELECT * FROM policies ORDER BY scene ASC').all() as Array<Record<string, unknown>>;
    const allRules = db.prepare('SELECT * FROM rules ORDER BY priority ASC').all() as Array<Record<string, unknown>>;
    const rulesByPolicy = new Map<string, RiskRule[]>();
    for (const r of allRules) {
      const mapped = mapRuleRow(r);
      const list = rulesByPolicy.get(mapped.policyId) ?? [];
      list.push(mapped);
      rulesByPolicy.set(mapped.policyId, list);
    }

    ok(
      req,
      res,
      policies.map((p) => mapPolicyRow(p, rulesByPolicy.get(String(p.id)) ?? []))
    );
  });

  router.post('/', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreatePolicySchema.parse(req.body);
      const existing = db.prepare('SELECT id FROM policies WHERE code = ?').get(parsed.code);
      if (existing) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `策略编码 ${parsed.code} 已存在`);
      }

      const id = genId('pol');
      const now = nowIso();
      db.prepare(
        `INSERT INTO policies (id, code, name, scene, scope, app_code, mode, block_threshold, challenge_threshold, description, version, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(
        id,
        parsed.code,
        parsed.name,
        parsed.scene,
        parsed.scope,
        parsed.scope === 'APP' ? (parsed.appCode ?? null) : null,
        parsed.mode,
        parsed.blockThreshold,
        parsed.challengeThreshold,
        parsed.description,
        now
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'POLICY_CREATE',
        resourceType: 'POLICY',
        resourceId: id,
        detail: parsed as Record<string, unknown>,
      });

      savePolicySnapshot(db, id, req.user!.username, '新建风控策略 v1');

      const created = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapPolicyRow(created, []), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = UpdatePolicySchema.parse(req.body);
      const current = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应风控策略');
      }

      const now = nowIso();
      const nextScope = String(parsed.scope ?? current.scope ?? 'GLOBAL');
      const nextAppCode =
        nextScope === 'APP'
          ? parsed.appCode !== undefined
            ? parsed.appCode
            : current.app_code
              ? String(current.app_code)
              : null
          : null;
      db.prepare(
        `UPDATE policies SET name = ?, scope = ?, app_code = ?, mode = ?, block_threshold = ?, challenge_threshold = ?, description = ?, version = version + 1, updated_at = ?
         WHERE id = ?`
      ).run(
        String(parsed.name ?? current.name),
        nextScope,
        nextAppCode,
        String(parsed.mode ?? current.mode),
        Number(parsed.blockThreshold ?? current.block_threshold),
        Number(parsed.challengeThreshold ?? current.challenge_threshold),
        String(parsed.description ?? current.description),
        now,
        id
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'POLICY_UPDATE',
        resourceType: 'POLICY',
        resourceId: id,
        detail: { previousMode: current.mode, ...parsed },
      });

      savePolicySnapshot(
        db,
        id,
        req.user!.username,
        `策略配置更新 (mode=${String(parsed.mode ?? current.mode)}, block>=${Number(parsed.blockThreshold ?? current.block_threshold)})`
      );

      const updated = db.prepare('SELECT * FROM policies WHERE id = ?').get(id) as Record<string, unknown>;
      const rules = (db.prepare('SELECT * FROM rules WHERE policy_id = ? ORDER BY priority ASC').all(id) as Array<Record<string, unknown>>).map(mapRuleRow);
      ok(req, res, mapPolicyRow(updated, rules));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:policyId/rules', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const policyId = String(req.params.policyId);
      const policy = db.prepare('SELECT id FROM policies WHERE id = ?').get(policyId);
      if (!policy) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到目标策略');
      }

      const parsed = CreateRuleSchema.parse(req.body);
      const existing = db.prepare('SELECT id FROM rules WHERE code = ?').get(parsed.code);
      if (existing) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `规则编码 ${parsed.code} 已存在`);
      }

      const id = genId('rul');
      const now = nowIso();
      db.prepare(
        `INSERT INTO rules (id, policy_id, code, name, category, priority, weight, action, match_logic, enabled, conditions_json, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        policyId,
        parsed.code,
        parsed.name,
        parsed.category,
        parsed.priority,
        parsed.weight,
        parsed.action,
        parsed.matchLogic,
        parsed.enabled ? 1 : 0,
        JSON.stringify(parsed.conditions),
        parsed.description,
        now
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'RULE_CREATE',
        resourceType: 'RULE',
        resourceId: id,
        detail: { policyId, code: parsed.code, action: parsed.action },
      });

      db.prepare('UPDATE policies SET version = version + 1, updated_at = ? WHERE id = ?').run(now, policyId);
      savePolicySnapshot(db, policyId, req.user!.username, `新增动态规则 ${parsed.code}`);

      const created = db.prepare('SELECT * FROM rules WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapRuleRow(created), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/rules/:ruleId', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const ruleId = String(req.params.ruleId);
      const parsed = UpdateRuleSchema.parse(req.body);
      const current = db.prepare('SELECT * FROM rules WHERE id = ?').get(ruleId) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应风控规则');
      }

      db.prepare(
        `UPDATE rules SET name = ?, priority = ?, weight = ?, action = ?, match_logic = ?, enabled = ?, conditions_json = ?, description = ?
         WHERE id = ?`
      ).run(
        String(parsed.name ?? current.name),
        Number(parsed.priority ?? current.priority),
        Number(parsed.weight ?? current.weight),
        String(parsed.action ?? current.action),
        String(parsed.matchLogic ?? current.match_logic ?? 'ALL'),
        parsed.enabled !== undefined ? (parsed.enabled ? 1 : 0) : Number(current.enabled),
        parsed.conditions ? JSON.stringify(parsed.conditions) : String(current.conditions_json),
        String(parsed.description ?? current.description),
        ruleId
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'RULE_UPDATE',
        resourceType: 'RULE',
        resourceId: ruleId,
        detail: parsed as Record<string, unknown>,
      });

      const updated = db.prepare('SELECT * FROM rules WHERE id = ?').get(ruleId) as Record<string, unknown>;
      ok(req, res, mapRuleRow(updated));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/rules/:ruleId', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const ruleId = String(req.params.ruleId);
      const current = db.prepare('SELECT * FROM rules WHERE id = ?').get(ruleId) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应风控规则');
      }
      const policyId = String(current.policy_id);
      const now = nowIso();
      db.prepare('DELETE FROM rules WHERE id = ?').run(ruleId);
      db.prepare('UPDATE policies SET version = version + 1, updated_at = ? WHERE id = ?').run(now, policyId);
      savePolicySnapshot(db, policyId, req.user!.username, `删除规则 ${String(current.code)}`);
      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'RULE_DELETE',
        resourceType: 'RULE',
        resourceId: ruleId,
        detail: { policyId, code: current.code },
      });
      ok(req, res, { deleted: true, id: ruleId });
    } catch (err) {
      next(err);
    }
  });

  router.get('/velocity/list', (req, res) => {
    const rows = db.prepare('SELECT * FROM velocity_policies ORDER BY scene ASC').all() as Array<Record<string, unknown>>;
    const list: VelocityPolicy[] = rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      scene: r.scene as VelocityPolicy['scene'],
      dimension: r.dimension as VelocityPolicy['dimension'],
      windowSeconds: Number(r.window_seconds),
      maxRequests: Number(r.max_requests),
      action: r.action as VelocityPolicy['action'],
      enabled: Boolean(r.enabled),
      description: String(r.description),
    }));
    ok(req, res, list);
  });

  router.patch('/velocity/:id/toggle', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM velocity_policies WHERE id = ?').get(id) as
        | { id: string; enabled: number }
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到频控策略');
      }
      const nextState = current.enabled ? 0 : 1;
      db.prepare('UPDATE velocity_policies SET enabled = ? WHERE id = ?').run(nextState, id);
      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'VELOCITY_TOGGLE',
        resourceType: 'VELOCITY_POLICY',
        resourceId: id,
        detail: { enabled: Boolean(nextState) },
      });
      ok(req, res, { id, enabled: Boolean(nextState) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/snapshots', (req, res) => {
    const id = String(req.params.id);
    ok(req, res, listPolicySnapshots(db, id));
  });

  router.post('/:id/rollback', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = PolicyRollbackSchema.parse(req.body);
      const snap = rollbackPolicyToVersion(
        db,
        id,
        parsed.targetVersion,
        { username: req.user!.username, role: req.user!.role },
        parsed.reason
      );
      ok(req, res, snap);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/replay', (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = PolicyReplaySchema.parse(req.body ?? {});
      const report = simulatePolicyReplay(db, id, parsed);
      ok(req, res, report);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
