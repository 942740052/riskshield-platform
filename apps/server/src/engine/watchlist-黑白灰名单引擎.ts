import type { EntityType, HitDetail, RiskEvaluateRequest, WatchlistType } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { stmt } from '../db/stmt-预编译语句缓存.js';

export interface WatchlistCheckResult {
  whitelisted: boolean;
  hits: HitDetail[];
}

export function evaluateWatchlists(db: SqliteDb, req: RiskEvaluateRequest): WatchlistCheckResult {
  const now = new Date().toISOString();
  const rows = stmt(
    db,
    `SELECT id, list_type, entity_type, entity_value, risk_tag, reason, expires_at
     FROM watchlists
     WHERE active = 1 AND (expires_at IS NULL OR expires_at > ?)`
  ).all(now) as Array<{
    id: string;
    list_type: WatchlistType;
    entity_type: EntityType;
    entity_value: string;
    risk_tag: string;
    reason: string;
  }>;

  const fullText = [req.content?.text, req.content?.prompt, req.content?.response, req.content?.sql]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join('\n')
    .toLowerCase();

  const entityMap: Partial<Record<EntityType, string | undefined>> = {
    USER_ID: req.actor.userId,
    IP: req.actor.ip,
    DEVICE_ID: req.actor.deviceId,
  };

  let whitelisted = false;
  const hits: HitDetail[] = [];

  for (const item of rows) {
    let matched = false;
    if (item.entity_type === 'KEYWORD' || item.entity_type === 'SQL_PATTERN') {
      if (fullText && fullText.includes(item.entity_value.toLowerCase())) {
        matched = true;
      }
    } else if (item.entity_type === 'DOMAIN') {
      if (fullText && fullText.includes(item.entity_value.toLowerCase())) {
        matched = true;
      }
    } else {
      const targetVal = entityMap[item.entity_type];
      if (targetVal && targetVal === item.entity_value) {
        matched = true;
      }
    }

    if (!matched) continue;

    if (item.list_type === 'WHITELIST') {
      whitelisted = true;
      hits.push({
        detector: 'WATCHLIST',
        ruleCode: `watchlist_whitelist_${item.entity_type.toLowerCase()}`,
        ruleName: `白名单免检放行 (${item.entity_type})`,
        category: 'ACCESS_CONTROL',
        action: 'ALLOW',
        scoreDelta: 0,
        evidence: `${item.entity_type}=${item.entity_value} 命中白名单 [${item.risk_tag}]`,
      });
    } else if (item.list_type === 'BLACKLIST') {
      hits.push({
        detector: 'WATCHLIST',
        ruleCode: `watchlist_blacklist_${item.entity_type.toLowerCase()}`,
        ruleName: `黑名单实体拦截 (${item.entity_type})`,
        category: 'ACCESS_CONTROL',
        action: 'BLOCK',
        scoreDelta: 95,
        evidence: `${item.entity_type}=${item.entity_value} 命中黑名单 [${item.risk_tag}] ${item.reason}`,
      });
    } else if (item.list_type === 'GRAYLIST') {
      hits.push({
        detector: 'WATCHLIST',
        ruleCode: `watchlist_graylist_${item.entity_type.toLowerCase()}`,
        ruleName: `灰名单实体二次校验 (${item.entity_type})`,
        category: 'ACCESS_CONTROL',
        action: 'CHALLENGE',
        scoreDelta: 55,
        evidence: `${item.entity_type}=${item.entity_value} 命中灰名单 [${item.risk_tag}] ${item.reason}`,
      });
    }
  }

  return { whitelisted, hits };
}
