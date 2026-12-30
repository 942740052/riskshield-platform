import type {
  CustomGuardrailRule,
  DecisionAction,
  HitDetail,
  PolicyMode,
  RiskEvaluateRequest,
  RiskEvaluateResult,
  RuleCondition,
} from '@riskshield/shared';
import { ACTION_SEVERITY_ORDER, riskLevelFromScore } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { evaluateWatchlists } from './watchlist-黑白灰名单引擎.js';
import { evaluateVelocity } from './velocity-频控与异常行为引擎.js';
import { runGuardrailScan } from './guardrail-AI内容安全护栏.js';
import { dispatchDecisionToTriMesh } from './trimesh-三大中台联动引擎.js';
import { realtimeBus } from './realtime-实时事件推送总线.js';

function getPathValue(obj: Record<string, unknown>, pathExpr: string): unknown {
  const segments = pathExpr.split('.');
  let curr: unknown = obj;
  for (const seg of segments) {
    if (curr === null || curr === undefined || typeof curr !== 'object') return undefined;
    curr = (curr as Record<string, unknown>)[seg];
  }
  return curr;
}

function matchCondition(context: Record<string, unknown>, cond: RuleCondition): boolean {
  const actual = getPathValue(context, cond.field);
  const expected = cond.value;

  switch (cond.operator) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'gte':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'lte':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case 'in':
      return Array.isArray(expected) && actual !== undefined && expected.includes(String(actual));
    case 'contains':
      return (
        typeof actual === 'string' &&
        typeof expected === 'string' &&
        actual.toLowerCase().includes(expected.toLowerCase())
      );
    case 'regex':
      if (typeof actual !== 'string' || typeof expected !== 'string') return false;
      try {
        return new RegExp(expected, 'i').test(actual);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

function pickHigherSeverity(a: DecisionAction, b: DecisionAction): DecisionAction {
  return ACTION_SEVERITY_ORDER[b] > ACTION_SEVERITY_ORDER[a] ? b : a;
}

export function evaluateRiskDecision(
  db: SqliteDb,
  req: RiskEvaluateRequest,
  resolvedAppCode?: string
): RiskEvaluateResult {
  const startHr = process.hrtime.bigint();
  const appCode = resolvedAppCode ?? req.appCode ?? 'sandbox-console';
  const traceId = req.traceId ?? genId('tr');
  const decisionId = genId('dec');
  const decidedAt = nowIso();

  // 1. 解析目标场景策略（优先匹配场景策略，其次应用默认策略）
  const policyRow = db
    .prepare(
      `SELECT * FROM policies WHERE scene = ? ORDER BY CASE WHEN mode = 'ENFORCE' THEN 0 WHEN mode = 'SHADOW' THEN 1 ELSE 2 END LIMIT 1`
    )
    .get(req.scene) as
    | {
        id: string;
        code: string;
        mode: PolicyMode;
        block_threshold: number;
        challenge_threshold: number;
      }
    | undefined;

  const policyCode = policyRow?.code ?? 'pol_builtin_default';
  const policyMode: PolicyMode = policyRow?.mode ?? 'ENFORCE';
  const blockThreshold = policyRow?.block_threshold ?? 75;
  const challengeThreshold = policyRow?.challenge_threshold ?? 45;

  const hits: HitDetail[] = [];
  let sanitizedText: string | undefined;

  // 2. 黑白灰名单检测（白名单短路直接放行）
  const wlRes = evaluateWatchlists(db, req);
  hits.push(...wlRes.hits);

  if (!wlRes.whitelisted && policyMode !== 'DISABLED') {
    // 3. 滑动窗口频控检测
    const velHits = evaluateVelocity(db, appCode, req);
    hits.push(...velHits);

    // 4. AI / SQL / PII 内置护栏 + 企业自定义可热配护栏检测
    const customGuardRows = db
      .prepare('SELECT * FROM custom_guardrails WHERE enabled = 1')
      .all() as Array<Record<string, unknown>>;
    const customRules: CustomGuardrailRule[] = customGuardRows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      category: r.category as CustomGuardrailRule['category'],
      scenes: JSON.parse(String(r.scenes_json)),
      matchType: r.match_type as CustomGuardrailRule['matchType'],
      pattern: String(r.pattern),
      action: r.action as DecisionAction,
      score: Number(r.score),
      replacement: r.replacement ? String(r.replacement) : null,
      enabled: Boolean(r.enabled),
      description: String(r.description),
      createdAt: String(r.created_at),
    }));
    const guardRes = runGuardrailScan(req.scene, req.content, customRules);
    hits.push(...guardRes.hits);
    sanitizedText = guardRes.sanitizedText;

    // 5. 动态策略规则引擎检测
    if (policyRow) {
      const ruleRows = db
        .prepare('SELECT * FROM rules WHERE policy_id = ? AND enabled = 1 ORDER BY priority ASC')
        .all(policyRow.id) as Array<{
        code: string;
        name: string;
        category: string;
        weight: number;
        action: DecisionAction;
        conditions_json: string;
      }>;

      const textCombined =
        req.content?.prompt ?? req.content?.text ?? req.content?.sql ?? req.content?.response ?? '';
      const evalContext: Record<string, unknown> = {
        appCode,
        scene: req.scene,
        actor: req.actor ?? {},
        content: req.content ?? {},
        attributes: {
          ...(req.attributes ?? {}),
          promptLength: textCombined.length,
        },
      };

      for (const r of ruleRows) {
        let conditions: RuleCondition[] = [];
        try {
          conditions = JSON.parse(r.conditions_json) as RuleCondition[];
        } catch {
          conditions = [];
        }
        if (conditions.length > 0 && conditions.every((c) => matchCondition(evalContext, c))) {
          hits.push({
            detector: 'POLICY_RULE',
            ruleCode: r.code,
            ruleName: r.name,
            category: r.category,
            action: r.action,
            scoreDelta: r.weight,
            evidence: conditions.map((c) => `${c.field} ${c.operator} ${JSON.stringify(c.value)}`).join(' && '),
          });
        }
      }
    }
  }

  // 6. 综合风险评分与裁决动作计算
  let rawScore = 0;
  let shadowAction: DecisionAction = 'ALLOW';

  if (wlRes.whitelisted) {
    rawScore = 0;
    shadowAction = 'ALLOW';
  } else {
    for (const h of hits) {
      rawScore += h.scoreDelta;
      shadowAction = pickHigherSeverity(shadowAction, h.action);
    }
    rawScore = Math.min(100, Math.max(0, rawScore));

    if (rawScore >= blockThreshold) {
      shadowAction = pickHigherSeverity(shadowAction, 'BLOCK');
    } else if (rawScore >= challengeThreshold && shadowAction === 'ALLOW') {
      shadowAction = 'CHALLENGE';
    }
  }

  // SHADOW 灰度模式下仅记录建议动作，不对业务方实际拦截
  const effectiveAction: DecisionAction = policyMode === 'SHADOW' ? 'ALLOW' : shadowAction;
  const riskLevel = riskLevelFromScore(rawScore);

  if (policyMode === 'SHADOW') {
    for (const h of hits) {
      h.shadowOnly = true;
    }
  }

  const latencyMs = Number(((Number(process.hrtime.bigint() - startHr) / 1e6)).toFixed(2));

  const previewSource =
    req.content?.prompt ??
    req.content?.sql ??
    req.content?.response ??
    req.content?.text ??
    JSON.stringify(req.attributes ?? {});
  const payloadPreview = previewSource.slice(0, 240);

  let incidentId: string | undefined;

  if (!req.dryRun) {
    db.prepare(
      `INSERT INTO risk_decisions (
        id, trace_id, app_code, scene, policy_code, policy_mode,
        actor_user_id, actor_ip, actor_device_id,
        action, shadow_action, risk_score, risk_level, hits_json,
        payload_preview, sanitized_text, latency_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      decisionId,
      traceId,
      appCode,
      req.scene,
      policyCode,
      policyMode,
      req.actor.userId ?? null,
      req.actor.ip ?? null,
      req.actor.deviceId ?? null,
      effectiveAction,
      shadowAction,
      rawScore,
      riskLevel,
      JSON.stringify(hits),
      payloadPreview,
      sanitizedText ?? null,
      latencyMs,
      decidedAt
    );

    // 7. 高危阻断/二次验证事件自动生成工单
    if (effectiveAction === 'BLOCK' || effectiveAction === 'CHALLENGE' || rawScore >= 65) {
      incidentId = genId('inc');
      const countRow = db.prepare('SELECT COUNT(*) as cnt FROM risk_incidents').get() as { cnt: number };
      const dateStr = decidedAt.slice(0, 10).replace(/-/g, '');
      const incidentNo = `INC-${dateStr}-${String(countRow.cnt + 1).padStart(3, '0')}`;
      const topRule = hits[0]?.ruleName ?? '高风险策略触发';
      const entityType = req.actor.userId ? 'USER_ID' : req.actor.ip ? 'IP' : req.actor.deviceId ? 'DEVICE_ID' : null;
      const entityValue = req.actor.userId ?? req.actor.ip ?? req.actor.deviceId ?? null;

      db.prepare(
        `INSERT INTO risk_incidents (
          id, incident_no, decision_id, app_code, scene, severity, status, title, summary,
          entity_type, entity_value, risk_score, hits_json, resolution_note, assignee, synced_to_evalmesh, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, NULL, 'risk-ops', 0, ?, ?)`
      ).run(
        incidentId,
        incidentNo,
        decisionId,
        appCode,
        req.scene,
        riskLevel,
        `[${req.scene}] ${topRule}`,
        `应用 ${appCode} 触发 ${effectiveAction}（风险分 ${rawScore}），共命中 ${hits.length} 条规则。载荷摘要: ${payloadPreview.slice(0, 100)}`,
        entityType,
        entityValue,
        rawScore,
        JSON.stringify(hits),
        decidedAt,
        decidedAt
      );
    }

    // 8. 异步投递至三大中台 Outbox（仅对中高危事件或定期摘要触发，不阻塞主链路）
    if (rawScore >= 25 || effectiveAction !== 'ALLOW') {
      void dispatchDecisionToTriMesh(db, {
        decisionId,
        appCode,
        scene: req.scene,
        action: effectiveAction,
        riskScore: rawScore,
        riskLevel,
        payloadPreview,
        hits,
        decidedAt,
      });
    }

    // 9. 通过 SSE 实时事件总线推送至前端 SOC 控制台
    realtimeBus.publish({
      id: genId('live'),
      type: incidentId ? 'incident.created' : 'decision.created',
      title: incidentId
        ? `[${req.scene}] 触发 ${effectiveAction} 并自动生成工单`
        : `[${req.scene}] ${appCode} 实时裁决 ${effectiveAction}`,
      severity: riskLevel,
      appCode,
      action: effectiveAction,
      riskScore: rawScore,
      resourceId: incidentId ?? decisionId,
      timestamp: decidedAt,
    });
  }

  return {
    decisionId,
    traceId,
    appCode,
    scene: req.scene,
    policyCode,
    policyMode,
    action: effectiveAction,
    shadowAction,
    riskScore: rawScore,
    riskLevel,
    sanitizedText,
    hits,
    latencyMs,
    incidentId,
    decidedAt,
  };
}
