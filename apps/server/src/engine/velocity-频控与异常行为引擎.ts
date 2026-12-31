import type { DecisionAction, HitDetail, RiskEvaluateRequest } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { stmt } from '../db/stmt-预编译语句缓存.js';

const lastCleanupMs = new WeakMap<SqliteDb, number>();
const CLEANUP_INTERVAL_MS = 30 * 1000;

export function evaluateVelocity(
  db: SqliteDb,
  appCode: string,
  req: RiskEvaluateRequest
): HitDetail[] {
  const policies = stmt(
    db,
    'SELECT * FROM velocity_policies WHERE enabled = 1 AND scene = ?'
  ).all(req.scene) as Array<{
    id: string;
    code: string;
    name: string;
    scene: string;
    dimension: 'USER_ID' | 'IP' | 'DEVICE_ID' | 'APP_USER';
    window_seconds: number;
    max_requests: number;
    action: DecisionAction;
  }>;

  if (policies.length === 0) return [];

  const nowMs = Date.now();
  const hits: HitDetail[] = [];

  // 仅非 dryRun 且距离上次清理超过 30s 时清理陈旧频控事件，避免热路径反复触发写锁
  if (!req.dryRun) {
    const prev = lastCleanupMs.get(db) ?? 0;
    if (nowMs - prev >= CLEANUP_INTERVAL_MS) {
      lastCleanupMs.set(db, nowMs);
      stmt(db, 'DELETE FROM velocity_events WHERE created_at_ms < ?').run(nowMs - 3600 * 1000);
    }
  }

  for (const p of policies) {
    let dimVal: string | undefined;
    if (p.dimension === 'USER_ID') dimVal = req.actor.userId;
    else if (p.dimension === 'IP') dimVal = req.actor.ip;
    else if (p.dimension === 'DEVICE_ID') dimVal = req.actor.deviceId;
    else if (p.dimension === 'APP_USER' && req.actor.userId) dimVal = `${appCode}:${req.actor.userId}`;

    if (!dimVal) continue;

    const dimKey = `${p.dimension}:${dimVal}`;
    const windowStart = nowMs - p.window_seconds * 1000;

    if (!req.dryRun) {
      stmt(db, 'INSERT INTO velocity_events (scene, dim_key, created_at_ms) VALUES (?, ?, ?)').run(
        req.scene,
        dimKey,
        nowMs
      );
    }

    const row = stmt(
      db,
      'SELECT COUNT(*) as cnt FROM velocity_events WHERE scene = ? AND dim_key = ? AND created_at_ms >= ?'
    ).get(req.scene, dimKey, windowStart) as { cnt: number };

    const currentCount = req.dryRun ? row.cnt + 1 : row.cnt;
    if (currentCount > p.max_requests) {
      hits.push({
        detector: 'VELOCITY',
        ruleCode: p.code,
        ruleName: p.name,
        category: 'VELOCITY',
        action: p.action,
        scoreDelta: p.action === 'BLOCK' ? 85 : 50,
        evidence: `${p.window_seconds}s 窗口内 ${dimKey} 请求达到 ${currentCount} 次（阈值 ${p.max_requests}）`,
      });
    }
  }

  return hits;
}
