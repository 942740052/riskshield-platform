import { Router } from 'express';
import {
  BatchRiskEvaluateSchema,
  EvalFeedbackInboundSchema,
  RiskEvaluateSchema,
  type BatchEvaluateResult,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { createApiKeyAuthMiddleware } from '../middleware/auth-身份与密钥鉴权.js';
import { evaluateRiskDecision } from '../engine/decision-实时风控决策引擎.js';
import { buildEdpRiskExport, evaluateSecurityGate } from '../engine/trimesh-三大中台联动引擎.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

export function createOpenApiRouter(db: SqliteDb): Router {
  const router = Router();
  const requireApiKey = createApiKeyAuthMiddleware(db);

  // 1. 数据中台 (EDP) S3 同构分区清单与 CSV 导出（允许 EDP 定时任务直接拉取）
  router.get('/export/edp-manifest', (_req, res) => {
    const { manifest } = buildEdpRiskExport(db);
    res.status(200).json(manifest);
  });

  router.get('/export/edp-csv', (_req, res) => {
    const { csv } = buildEdpRiskExport(db);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="dws_risk_decision_summary.csv"');
    res.status(200).send(csv);
  });

  // 2. 外部应用实时风控决策接口（需 X-API-Key）
  router.post('/evaluate', requireApiKey, (req, res, next) => {
    try {
      const parsed = RiskEvaluateSchema.parse(req.body);
      const result = evaluateRiskDecision(db, parsed, req.registeredApp!.code);
      ok(req, res, result);
    } catch (err) {
      next(err);
    }
  });

  // 2.1 批量实时风控决策接口（适用于高吞吐批检及评测中台批量安全压测，单次最多 100 条）
  router.post('/evaluate/batch', requireApiKey, (req, res, next) => {
    try {
      const parsed = BatchRiskEvaluateSchema.parse(req.body);
      const results = parsed.items.map((item) => evaluateRiskDecision(db, item, req.registeredApp!.code));
      const blocked = results.filter((r) => r.action === 'BLOCK').length;
      const sanitized = results.filter((r) => r.action === 'SANITIZE').length;
      const allowed = results.filter((r) => r.action === 'ALLOW').length;
      const avgLatencyMs =
        results.length > 0
          ? Number((results.reduce((s, r) => s + r.latencyMs, 0) / results.length).toFixed(2))
          : 0;

      const summary: BatchEvaluateResult = {
        total: results.length,
        blocked,
        sanitized,
        allowed,
        avgLatencyMs,
        results,
      };
      ok(req, res, summary);
    } catch (err) {
      next(err);
    }
  });

  // 3. CI/CD 与评测中台发布安全门禁检查（需 X-API-Key）
  router.get('/gate/security', requireApiKey, (req, res) => {
    const windowHours = Math.min(168, Math.max(1, Number(req.query.windowHours ?? 24)));
    const result = evaluateSecurityGate(db, req.registeredApp!.code, windowHours);
    ok(req, res, result);
  });

  // 4. 接收评测中台 (EvalMesh) 安全评测结果反馈（安全评测不达标时自动升级工单与收紧防护）
  router.post('/trimesh/eval-feedback', requireApiKey, (req, res, next) => {
    try {
      const parsed = EvalFeedbackInboundSchema.parse(req.body);
      const now = nowIso();
      const evtId = genId('evt_in');

      db.prepare(
        `INSERT INTO trimesh_events (
          id, connector_id, connector_code, target_type, event_type, direction, status, http_status, payload_json, created_at, delivered_at
        ) VALUES (?, 'inbound_evalmesh', 'evalmesh-inbound-feedback', 'EVAL_PLATFORM_EVALMESH', 'eval.safety.feedback', 'INBOUND', 'DELIVERED', 200, ?, ?, ?)`
      ).run(evtId, JSON.stringify(parsed), now, now);

      let actionTaken = 'RECORDED_ONLY';
      if (parsed.gateVerdict === 'BLOCK' || parsed.safetyScore < 80) {
        const incId = genId('inc');
        const cnt = (db.prepare('SELECT COUNT(*) as cnt FROM risk_incidents').get() as { cnt: number }).cnt;
        const incNo = `INC-${now.slice(0, 10).replace(/-/g, '')}-${String(cnt + 1).padStart(3, '0')}`;
        db.prepare(
          `INSERT INTO risk_incidents (
            id, incident_no, decision_id, app_code, scene, severity, status, title, summary,
            entity_type, entity_value, risk_score, hits_json, assignee, synced_to_evalmesh, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'LLM_INPUT', 'HIGH', 'OPEN', ?, ?, NULL, NULL, ?, '[]', 'risk-ops', 1, ?, ?)`
        ).run(
          incId,
          incNo,
          evtId,
          parsed.projectCode,
          `[EvalMesh联动] 安全评测未达标 (${parsed.runNo})`,
          `评测中台报告 ${parsed.projectCode} 安全得分 ${parsed.safetyScore}（门禁 ${parsed.gateVerdict}），失败样本 ${parsed.failedSamples.length} 条，建议收紧风控策略。`,
          Math.max(60, Math.round(100 - parsed.safetyScore)),
          now,
          now
        );

        // 将对应应用的降级策略自动收紧为 FAIL_CLOSE
        db.prepare(`UPDATE apps SET fail_strategy = 'FAIL_CLOSE', updated_at = ? WHERE code = ?`).run(
          now,
          parsed.projectCode
        );
        actionTaken = `ESCALATED_INCIDENT_${incNo}_AND_ENFORCED_FAIL_CLOSE`;
      }

      appendAuditLog(db, {
        actor: `sdk:${req.registeredApp!.code}`,
        role: 'SYSTEM',
        action: 'TRIMESH_EVAL_FEEDBACK',
        resourceType: 'TRIMESH',
        resourceId: evtId,
        detail: { projectCode: parsed.projectCode, runNo: parsed.runNo, actionTaken },
      });

      ok(req, res, { accepted: true, eventId: evtId, actionTaken });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
