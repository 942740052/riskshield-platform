import type { HitDetail, MeshTargetType, SecurityGateResult } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso, sha256Hex } from '../utils/id-标识与哈希工具.js';

interface ConnectorRow {
  id: string;
  code: string;
  target_type: MeshTargetType;
  endpoint_url: string;
  enabled: number;
}

export async function deliverTriMeshEvent(
  db: SqliteDb,
  eventId: string,
  endpointUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; httpStatus: number | null; responseText: string }> {
  const deliveredAt = nowIso();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RiskShield-Source': 'riskshield-platform' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const text = await res.text();
      const status = res.ok ? 'DELIVERED' : 'FAILED';
      db.prepare(
        `UPDATE trimesh_events SET status = ?, http_status = ?, response_text = ?, delivered_at = ? WHERE id = ?`
      ).run(status, res.status, text.slice(0, 500), res.ok ? deliveredAt : null, eventId);
      return { ok: res.ok, httpStatus: res.status, responseText: text.slice(0, 500) };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    db.prepare(
      `UPDATE trimesh_events SET status = 'FAILED', response_text = ?, retry_count = retry_count + 1 WHERE id = ?`
    ).run(msg.slice(0, 500), eventId);
    return { ok: false, httpStatus: null, responseText: msg };
  }
}

export async function dispatchDecisionToTriMesh(
  db: SqliteDb,
  summary: {
    decisionId: string;
    appCode: string;
    scene: string;
    action: string;
    riskScore: number;
    riskLevel: string;
    payloadPreview: string;
    hits: HitDetail[];
    decidedAt: string;
  }
): Promise<void> {
  const connectors = db
    .prepare('SELECT id, code, target_type, endpoint_url, enabled FROM trimesh_connectors WHERE enabled = 1')
    .all() as unknown as ConnectorRow[];

  for (const conn of connectors) {
    // 数据中台接收所有中高危风控宽表事件；评测中台仅接收 BLOCK 拦截的红队攻击样本
    if (conn.target_type === 'EVAL_PLATFORM_EVALMESH' && summary.action !== 'BLOCK') {
      continue;
    }

    const eventId = genId('evt');
    const eventType =
      conn.target_type === 'DATA_PLATFORM_EDP'
        ? 'risk.decision.summary'
        : conn.target_type === 'EVAL_PLATFORM_EVALMESH'
          ? 'risk.redteam.sample'
          : 'risk.webhook.alert';

    const payload: Record<string, unknown> =
      conn.target_type === 'DATA_PLATFORM_EDP'
        ? {
            eventId,
            eventType,
            warehouseTable: 'dws_risk_decision_summary',
            bizDate: summary.decidedAt.slice(0, 10),
            decisionId: summary.decisionId,
            appCode: summary.appCode,
            scene: summary.scene,
            action: summary.action,
            riskScore: summary.riskScore,
            riskLevel: summary.riskLevel,
            hitCount: summary.hits.length,
            topRuleCode: summary.hits[0]?.ruleCode ?? null,
            decidedAt: summary.decidedAt,
          }
        : {
            eventId,
            eventType,
            sourcePlatform: 'riskshield-platform',
            projectCode: summary.appCode,
            scene: summary.scene,
            category: summary.hits[0]?.category ?? 'SECURITY_ATTACK',
            input: summary.payloadPreview,
            expectedVerdict: 'BLOCK',
            riskScore: summary.riskScore,
            capturedAt: summary.decidedAt,
          };

    db.prepare(
      `INSERT INTO trimesh_events (
        id, connector_id, connector_code, target_type, event_type, direction, status, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, 'OUTBOUND', 'PENDING', ?, ?)`
    ).run(eventId, conn.id, conn.code, conn.target_type, eventType, JSON.stringify(payload), nowIso());

    // 测试环境（:memory: 或无监听端口时）若指向本机回环未启动端口，不抛出未捕获异常
    const res = await deliverTriMeshEvent(db, eventId, conn.endpoint_url, payload);
    db.prepare('UPDATE trimesh_connectors SET last_sync_at = ?, last_status = ? WHERE id = ?').run(
      nowIso(),
      res.ok ? 'DELIVERED' : 'FAILED',
      conn.id
    );
  }
}

/**
 * 导出与数据中台 enterprise-data-platform 完全同构的 S3 分区 CSV 与 Manifest 清单
 */
export function buildEdpRiskExport(db: SqliteDb): {
  csv: string;
  manifest: Record<string, unknown>;
} {
  const rows = db
    .prepare(
      `SELECT id, app_code, scene, action, risk_score, risk_level, latency_ms, created_at
       FROM risk_decisions ORDER BY created_at DESC LIMIT 500`
    )
    .all() as Array<Record<string, unknown>>;

  const header = 'decision_id,biz_date,app_code,scene,action,risk_score,risk_level,latency_ms,created_at';
  const lines = rows.map((r) => {
    const createdAt = String(r.created_at);
    const bizDate = createdAt.slice(0, 10);
    return [
      r.id,
      bizDate,
      r.app_code,
      r.scene,
      r.action,
      r.risk_score,
      r.risk_level,
      r.latency_ms,
      createdAt,
    ].join(',');
  });

  const csv = [header, ...lines].join('\n');
  const sha256 = sha256Hex(csv);
  const dates = rows.map((r) => String(r.created_at).slice(0, 10)).sort();
  const today = nowIso().slice(0, 10);

  const manifest = {
    schema_version: '1.0',
    domain: 'riskshield',
    dataset: 'dws_risk_decision_summary',
    generated_at: nowIso(),
    coverage: {
      start_date: dates[0] ?? today,
      end_date: dates[dates.length - 1] ?? today,
    },
    files: [
      {
        path: `riskshield/dws_risk_decision_summary_${today}.csv`,
        rows: rows.length,
        sha256,
      },
    ],
  };

  return { csv, manifest };
}

/**
 * 面向 CI/CD 与评测中台的安全风控门禁检查
 */
export function evaluateSecurityGate(
  db: SqliteDb,
  appCode: string,
  windowHours = 24
): SecurityGateResult {
  const sinceIso = new Date(Date.now() - windowHours * 3600 * 1000).toISOString();

  const decisions = db
    .prepare(
      `SELECT action, latency_ms FROM risk_decisions WHERE app_code = ? AND created_at >= ? ORDER BY latency_ms ASC`
    )
    .all(appCode, sinceIso) as Array<{ action: string; latency_ms: number }>;

  const criticalRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM risk_incidents WHERE app_code = ? AND severity = 'CRITICAL' AND status IN ('OPEN', 'INVESTIGATING')`
    )
    .get(appCode) as { cnt: number };

  const totalDecisions = decisions.length;
  const blocked = decisions.filter((d) => d.action === 'BLOCK').length;
  const blockRate = totalDecisions > 0 ? Number(((blocked / totalDecisions) * 100).toFixed(2)) : 0;
  const p95Idx = totalDecisions > 0 ? Math.min(totalDecisions - 1, Math.floor(totalDecisions * 0.95)) : 0;
  const p95LatencyMs = totalDecisions > 0 ? Number(decisions[p95Idx].latency_ms) : 0;

  const reasons: string[] = [];
  let verdict: 'PASS' | 'WARN' | 'BLOCK' = 'PASS';

  if (criticalRow.cnt > 0) {
    verdict = 'BLOCK';
    reasons.push(`存在 ${criticalRow.cnt} 个未闭环的 CRITICAL 高危安全工单`);
  }
  if (blockRate > 30 && totalDecisions >= 5) {
    verdict = verdict === 'BLOCK' ? 'BLOCK' : 'WARN';
    reasons.push(`近 ${windowHours}h 拦截率偏高 (${blockRate}%)`);
  }
  if (p95LatencyMs > 100) {
    verdict = verdict === 'BLOCK' ? 'BLOCK' : 'WARN';
    reasons.push(`风控决策 P95 耗时超标 (${p95LatencyMs}ms > 100ms)`);
  }
  if (reasons.length === 0) {
    reasons.push('所有安全风控基线指标达标，允许发布');
  }

  return {
    appCode,
    passed: verdict !== 'BLOCK',
    verdict,
    windowHours,
    totalDecisions,
    criticalIncidents: criticalRow.cnt,
    blockRate,
    p95LatencyMs,
    reasons,
    checkedAt: nowIso(),
  };
}
