import {
  riskLevelFromScore,
  type EntityRiskProfile,
  type WatchlistType,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';

type ProfileEntityType = 'USER_ID' | 'IP' | 'DEVICE_ID';

export function listEntityRiskProfiles(
  db: SqliteDb,
  filterType?: ProfileEntityType
): EntityRiskProfile[] {
  const decisions = db
    .prepare(
      `SELECT actor_user_id, actor_ip, actor_device_id, scene, action, risk_score, created_at
       FROM risk_decisions
       ORDER BY created_at DESC
       LIMIT 1000`
    )
    .all() as Array<Record<string, unknown>>;

  const openIncidents = db
    .prepare(
      `SELECT entity_type, entity_value, COUNT(*) as cnt
       FROM risk_incidents
       WHERE status IN ('OPEN', 'INVESTIGATING') AND entity_type IS NOT NULL AND entity_value IS NOT NULL
       GROUP BY entity_type, entity_value`
    )
    .all() as Array<{ entity_type: string; entity_value: string; cnt: number }>;

  const watchlists = db
    .prepare(
      `SELECT list_type, entity_type, entity_value
       FROM watchlists
       WHERE active = 1 AND entity_type IN ('USER_ID', 'IP', 'DEVICE_ID')`
    )
    .all() as Array<{ list_type: WatchlistType; entity_type: ProfileEntityType; entity_value: string }>;

  const incMap = new Map<string, number>();
  for (const row of openIncidents) {
    incMap.set(`${row.entity_type}:${row.entity_value}`, Number(row.cnt));
  }

  const wlMap = new Map<string, WatchlistType>();
  for (const w of watchlists) {
    wlMap.set(`${w.entity_type}:${w.entity_value}`, w.list_type);
  }

  interface Agg {
    entityType: ProfileEntityType;
    entityValue: string;
    total: number;
    blocked: number;
    challenged: number;
    scoreSum: number;
    maxScore: number;
    lastSeenAt: string;
    scenes: Set<string>;
  }

  const map = new Map<string, Agg>();

  const record = (
    entityType: ProfileEntityType,
    entityValue: string | null,
    scene: string,
    action: string,
    score: number,
    createdAt: string
  ) => {
    if (!entityValue) return;
    if (filterType && entityType !== filterType) return;
    const key = `${entityType}:${entityValue}`;
    let agg = map.get(key);
    if (!agg) {
      agg = {
        entityType,
        entityValue,
        total: 0,
        blocked: 0,
        challenged: 0,
        scoreSum: 0,
        maxScore: 0,
        lastSeenAt: createdAt,
        scenes: new Set<string>(),
      };
      map.set(key, agg);
    }
    agg.total++;
    if (action === 'BLOCK') agg.blocked++;
    if (action === 'CHALLENGE') agg.challenged++;
    agg.scoreSum += score;
    if (score > agg.maxScore) agg.maxScore = score;
    if (createdAt > agg.lastSeenAt) agg.lastSeenAt = createdAt;
    agg.scenes.add(scene);
  };

  for (const d of decisions) {
    const scene = String(d.scene);
    const action = String(d.action);
    const score = Number(d.risk_score);
    const createdAt = String(d.created_at);
    record('USER_ID', d.actor_user_id ? String(d.actor_user_id) : null, scene, action, score, createdAt);
    record('IP', d.actor_ip ? String(d.actor_ip) : null, scene, action, score, createdAt);
    record('DEVICE_ID', d.actor_device_id ? String(d.actor_device_id) : null, scene, action, score, createdAt);
  }

  // 同时纳入已在名单中但暂无近期流量的风险实体
  for (const w of watchlists) {
    if (filterType && w.entity_type !== filterType) continue;
    const key = `${w.entity_type}:${w.entity_value}`;
    if (!map.has(key)) {
      map.set(key, {
        entityType: w.entity_type,
        entityValue: w.entity_value,
        total: 0,
        blocked: 0,
        challenged: 0,
        scoreSum: 0,
        maxScore: w.list_type === 'BLACKLIST' ? 95 : w.list_type === 'GRAYLIST' ? 55 : 0,
        lastSeenAt: new Date().toISOString(),
        scenes: new Set<string>(),
      });
    }
  }

  const profiles: EntityRiskProfile[] = [];
  for (const [key, agg] of map.entries()) {
    const wlStatus = wlMap.get(key) ?? 'NONE';
    const openInc = incMap.get(key) ?? 0;
    const avgScore = agg.total > 0 ? agg.scoreSum / agg.total : agg.maxScore;

    let compositeScore = Math.round(avgScore * 0.55 + agg.maxScore * 0.35 + openInc * 12);
    if (wlStatus === 'BLACKLIST') compositeScore = Math.max(compositeScore, 95);
    if (wlStatus === 'GRAYLIST') compositeScore = Math.max(compositeScore, 55);
    if (wlStatus === 'WHITELIST') compositeScore = 0;
    compositeScore = Math.min(100, Math.max(0, compositeScore));

    profiles.push({
      entityType: agg.entityType,
      entityValue: agg.entityValue,
      riskScore: compositeScore,
      riskLevel: riskLevelFromScore(compositeScore),
      watchlistStatus: wlStatus,
      totalDecisions: agg.total,
      blockedCount: agg.blocked,
      challengedCount: agg.challenged,
      openIncidents: openInc,
      lastSeenAt: agg.lastSeenAt,
      topScenes: Array.from(agg.scenes).slice(0, 4),
    });
  }

  return profiles.sort((a, b) => b.riskScore - a.riskScore || b.blockedCount - a.blockedCount).slice(0, 100);
}
