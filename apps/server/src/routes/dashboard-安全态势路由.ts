import { Router } from 'express';
import type { DashboardOverview } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { verifyAuditChain } from '../engine/audit-不可篡改审计链.js';

export function createDashboardRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/overview', (req, res) => {
    const totals = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN action = 'BLOCK' THEN 1 ELSE 0 END) as blocked,
           SUM(CASE WHEN action = 'SANITIZE' THEN 1 ELSE 0 END) as sanitized,
           SUM(CASE WHEN action = 'CHALLENGE' THEN 1 ELSE 0 END) as challenged,
           SUM(CASE WHEN action = 'RATE_LIMIT' THEN 1 ELSE 0 END) as rateLimited,
           SUM(CASE WHEN action = 'ALLOW' THEN 1 ELSE 0 END) as allowed,
           AVG(latency_ms) as avgLatency
         FROM risk_decisions`
      )
      .get() as Record<string, number | null>;

    const openInc = db
      .prepare(`SELECT COUNT(*) as cnt FROM risk_incidents WHERE status IN ('OPEN', 'INVESTIGATING')`)
      .get() as { cnt: number };
    const activeApps = db
      .prepare(`SELECT COUNT(*) as cnt FROM apps WHERE status = 'ACTIVE'`)
      .get() as { cnt: number };
    const activePolicies = db
      .prepare(`SELECT COUNT(*) as cnt FROM policies WHERE mode != 'DISABLED'`)
      .get() as { cnt: number };
    const activeWl = db
      .prepare(`SELECT COUNT(*) as cnt FROM watchlists WHERE active = 1`)
      .get() as { cnt: number };

    const sceneDistribution = db
      .prepare(
        `SELECT scene,
                COUNT(*) as total,
                SUM(CASE WHEN action = 'BLOCK' THEN 1 ELSE 0 END) as blocked,
                SUM(CASE WHEN risk_score >= 55 THEN 1 ELSE 0 END) as highRisk
         FROM risk_decisions
         GROUP BY scene
         ORDER BY total DESC`
      )
      .all() as Array<{ scene: string; total: number; blocked: number; highRisk: number }>;

    const actionDistribution = db
      .prepare(`SELECT action, COUNT(*) as count FROM risk_decisions GROUP BY action ORDER BY count DESC`)
      .all() as Array<{ action: string; count: number }>;

    const hourlyTrend = db
      .prepare(
        `SELECT substr(created_at, 12, 2) || ':00' as bucket,
                COUNT(*) as total,
                SUM(CASE WHEN action = 'BLOCK' THEN 1 ELSE 0 END) as blocked,
                ROUND(AVG(risk_score), 1) as avgScore
         FROM risk_decisions
         GROUP BY substr(created_at, 1, 13)
         ORDER BY substr(created_at, 1, 13) ASC
         LIMIT 24`
      )
      .all() as Array<{ bucket: string; total: number; blocked: number; avgScore: number }>;

    const appRiskRanking = db
      .prepare(
        `SELECT d.app_code as appCode,
                COALESCE(a.name, d.app_code) as appName,
                COUNT(*) as total,
                SUM(CASE WHEN d.action = 'BLOCK' THEN 1 ELSE 0 END) as blocked,
                ROUND(AVG(d.risk_score), 1) as avgScore
         FROM risk_decisions d
         LEFT JOIN apps a ON a.code = d.app_code
         GROUP BY d.app_code
         ORDER BY avgScore DESC, blocked DESC
         LIMIT 10`
      )
      .all() as Array<{ appCode: string; appName: string; total: number; blocked: number; avgScore: number }>;

    const total = Number(totals.total ?? 0);
    const blocked = Number(totals.blocked ?? 0);
    const chainCheck = verifyAuditChain(db);

    const overview: DashboardOverview = {
      totalDecisions: total,
      blockedCount: blocked,
      sanitizedCount: Number(totals.sanitized ?? 0),
      challengedCount: Number(totals.challenged ?? 0),
      rateLimitedCount: Number(totals.rateLimited ?? 0),
      allowedCount: Number(totals.allowed ?? 0),
      blockRate: total > 0 ? Number(((blocked / total) * 100).toFixed(2)) : 0,
      avgLatencyMs: Number(Number(totals.avgLatency ?? 0).toFixed(2)),
      openIncidents: openInc.cnt,
      activeApps: activeApps.cnt,
      activePolicies: activePolicies.cnt,
      activeWatchlistCount: activeWl.cnt,
      auditChainValid: chainCheck.valid,
      sceneDistribution,
      actionDistribution,
      hourlyTrend,
      appRiskRanking,
    };

    ok(req, res, overview);
  });

  return router;
}
