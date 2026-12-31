import type { SqliteDb } from '../db/database-数据库与表结构.js';
import type { ServerEnv } from '../config/env-环境配置.js';

export interface MaintenanceStats {
  deletedDecisions: number;
  deletedVelocityEvents: number;
  deletedMockInbox: number;
}

/**
 * 数据保留与运维清理任务：
 * - 清理超出保留期且未被工单引用的历史 risk_decisions（绝不删除 audit_logs 或 risk_incidents）
 * - 清理超过 1 小时的 velocity_events 与超过 7 天的 mock_trimesh_inbox
 */
export function runMaintenance(
  db: SqliteDb,
  options: { decisionRetentionDays?: number } = {}
): MaintenanceStats {
  const days = Math.max(1, Number(options.decisionRetentionDays ?? 30));
  const nowMs = Date.now();
  const decisionCutoffIso = new Date(nowMs - days * 24 * 3600 * 1000).toISOString();
  const inboxCutoffIso = new Date(nowMs - 7 * 24 * 3600 * 1000).toISOString();
  const velocityCutoffMs = nowMs - 3600 * 1000;

  const decRes = db
    .prepare(
      `DELETE FROM risk_decisions
       WHERE created_at < ?
         AND id NOT IN (SELECT decision_id FROM risk_incidents)`
    )
    .run(decisionCutoffIso);

  const velRes = db.prepare('DELETE FROM velocity_events WHERE created_at_ms < ?').run(velocityCutoffMs);

  const inboxRes = db
    .prepare('DELETE FROM mock_trimesh_inbox WHERE received_at < ?')
    .run(inboxCutoffIso);

  return {
    deletedDecisions: Number(decRes.changes ?? 0),
    deletedVelocityEvents: Number(velRes.changes ?? 0),
    deletedMockInbox: Number(inboxRes.changes ?? 0),
  };
}

export function startMaintenanceScheduler(db: SqliteDb, env: ServerEnv): NodeJS.Timeout {
  const exec = () => {
    try {
      const stats = runMaintenance(db, { decisionRetentionDays: env.decisionRetentionDays });
      if (stats.deletedDecisions > 0 || stats.deletedVelocityEvents > 0 || stats.deletedMockInbox > 0) {
        console.log('[RiskShield-运维清理]', JSON.stringify(stats));
      }
    } catch (err) {
      console.error('[RiskShield-运维清理失败]', err);
    }
  };

  exec();
  const timer = setInterval(exec, 60 * 60 * 1000);
  timer.unref();
  return timer;
}
