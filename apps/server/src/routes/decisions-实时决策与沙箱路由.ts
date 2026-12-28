import { Router } from 'express';
import { RiskEvaluateSchema, type RiskDecisionRecord } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { evaluateRiskDecision } from '../engine/decision-实时风控决策引擎.js';

function mapDecisionRow(r: Record<string, unknown>): RiskDecisionRecord {
  return {
    id: String(r.id),
    traceId: String(r.trace_id),
    appCode: String(r.app_code),
    scene: r.scene as RiskDecisionRecord['scene'],
    policyCode: String(r.policy_code),
    policyMode: r.policy_mode as RiskDecisionRecord['policyMode'],
    actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
    actorIp: r.actor_ip ? String(r.actor_ip) : null,
    actorDeviceId: r.actor_device_id ? String(r.actor_device_id) : null,
    action: r.action as RiskDecisionRecord['action'],
    shadowAction: r.shadow_action as RiskDecisionRecord['shadowAction'],
    riskScore: Number(r.risk_score),
    riskLevel: r.risk_level as RiskDecisionRecord['riskLevel'],
    hits: JSON.parse(String(r.hits_json)),
    payloadPreview: String(r.payload_preview),
    sanitizedText: r.sanitized_text ? String(r.sanitized_text) : null,
    latencyMs: Number(r.latency_ms),
    createdAt: String(r.created_at),
  };
}

export function createDecisionsRouter(db: SqliteDb): Router {
  const router = Router();

  router.post('/evaluate', (req, res, next) => {
    try {
      const parsed = RiskEvaluateSchema.parse(req.body);
      const result = evaluateRiskDecision(db, parsed);
      ok(req, res, result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
    const action = typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined;
    const scene = typeof req.query.scene === 'string' && req.query.scene ? req.query.scene : undefined;
    const appCode = typeof req.query.appCode === 'string' && req.query.appCode ? req.query.appCode : undefined;

    const where: string[] = [];
    const params: Array<string | number> = [];
    if (action) {
      where.push('action = ?');
      params.push(action);
    }
    if (scene) {
      where.push('scene = ?');
      params.push(scene);
    }
    if (appCode) {
      where.push('app_code = ?');
      params.push(appCode);
    }

    const sql = `SELECT * FROM risk_decisions ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`;
    params.push(limit);

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    ok(req, res, rows.map(mapDecisionRow));
  });

  return router;
}
