import {
  ACTION_SEVERITY_ORDER,
  ERROR_CODES,
  RiskShieldError,
  type DecisionAction,
  type HitDetail,
  type PolicyMode,
  type PolicyReplayDiffItem,
  type PolicyReplayReport,
  type PolicySnapshot,
  type RiskPolicy,
  type RiskRule,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { appendAuditLog } from './audit-不可篡改审计链.js';

export function savePolicySnapshot(
  db: SqliteDb,
  policyId: string,
  createdBy: string,
  changeNote: string
): PolicySnapshot {
  const p = db.prepare('SELECT * FROM policies WHERE id = ?').get(policyId) as Record<string, unknown> | undefined;
  if (!p) {
    throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到策略，无法保存快照');
  }

  const ruleRows = db
    .prepare('SELECT * FROM rules WHERE policy_id = ? ORDER BY priority ASC')
    .all(policyId) as Array<Record<string, unknown>>;

  const rules: RiskRule[] = ruleRows.map((r) => ({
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
  }));

  const policyMeta: Omit<RiskPolicy, 'rules'> = {
    id: String(p.id),
    code: String(p.code),
    name: String(p.name),
    scene: p.scene as RiskPolicy['scene'],
    scope: (p.scope === 'APP' ? 'APP' : 'GLOBAL') as RiskPolicy['scope'],
    appCode: p.app_code ? String(p.app_code) : null,
    mode: p.mode as PolicyMode,
    blockThreshold: Number(p.block_threshold),
    challengeThreshold: Number(p.challenge_threshold),
    description: String(p.description),
    version: Number(p.version),
    updatedAt: String(p.updated_at),
  };

  const id = genId('snap');
  const createdAt = nowIso();
  const snapshotObj = { policy: policyMeta, rules };

  db.prepare(
    `INSERT INTO policy_snapshots (
      id, policy_id, version, mode, block_threshold, challenge_threshold, rules_count, change_note, snapshot_json, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    policyId,
    policyMeta.version,
    policyMeta.mode,
    policyMeta.blockThreshold,
    policyMeta.challengeThreshold,
    rules.length,
    changeNote,
    JSON.stringify(snapshotObj),
    createdBy,
    createdAt
  );

  return {
    id,
    policyId,
    version: policyMeta.version,
    mode: policyMeta.mode,
    blockThreshold: policyMeta.blockThreshold,
    challengeThreshold: policyMeta.challengeThreshold,
    rulesCount: rules.length,
    changeNote,
    createdBy,
    createdAt,
    snapshot: snapshotObj,
  };
}

export function listPolicySnapshots(db: SqliteDb, policyId: string): PolicySnapshot[] {
  const rows = db
    .prepare('SELECT * FROM policy_snapshots WHERE policy_id = ? ORDER BY version DESC, created_at DESC LIMIT 30')
    .all(policyId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    policyId: String(r.policy_id),
    version: Number(r.version),
    mode: r.mode as PolicyMode,
    blockThreshold: Number(r.block_threshold),
    challengeThreshold: Number(r.challenge_threshold),
    rulesCount: Number(r.rules_count),
    changeNote: String(r.change_note),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    snapshot: JSON.parse(String(r.snapshot_json)),
  }));
}

export function rollbackPolicyToVersion(
  db: SqliteDb,
  policyId: string,
  targetVersion: number,
  operator: { username: string; role: string },
  reason: string
): PolicySnapshot {
  const snapRow = db
    .prepare('SELECT * FROM policy_snapshots WHERE policy_id = ? AND version = ? ORDER BY created_at DESC LIMIT 1')
    .get(policyId, targetVersion) as Record<string, unknown> | undefined;

  if (!snapRow) {
    throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, `未找到策略版本 v${targetVersion} 的历史快照`);
  }

  const snapData = JSON.parse(String(snapRow.snapshot_json)) as {
    policy: Omit<RiskPolicy, 'rules'>;
    rules: RiskRule[];
  };
  const now = nowIso();

  // 更新策略本体并自增版本号（保留完整线性版本历史）
  db.prepare(
    `UPDATE policies
     SET name = ?, mode = ?, block_threshold = ?, challenge_threshold = ?, description = ?, version = version + 1, updated_at = ?
     WHERE id = ?`
  ).run(
    snapData.policy.name,
    snapData.policy.mode,
    snapData.policy.blockThreshold,
    snapData.policy.challengeThreshold,
    snapData.policy.description,
    now,
    policyId
  );

  // 恢复该版本下的全部规则集合
  db.prepare('DELETE FROM rules WHERE policy_id = ?').run(policyId);
  const insertRule = db.prepare(
    `INSERT INTO rules (id, policy_id, code, name, category, priority, weight, action, match_logic, enabled, conditions_json, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of snapData.rules) {
    insertRule.run(
      r.id,
      policyId,
      r.code,
      r.name,
      r.category,
      r.priority,
      r.weight,
      r.action,
      r.matchLogic === 'ANY' ? 'ANY' : 'ALL',
      r.enabled ? 1 : 0,
      JSON.stringify(r.conditions),
      r.description,
      r.createdAt
    );
  }

  const newSnap = savePolicySnapshot(db, policyId, operator.username, `回滚至 v${targetVersion}：${reason}`);

  appendAuditLog(db, {
    actor: operator.username,
    role: operator.role,
    action: 'POLICY_ROLLBACK',
    resourceType: 'POLICY',
    resourceId: policyId,
    detail: { targetVersion, newVersion: newSnap.version, reason },
  });

  return newSnap;
}

function pickHigher(a: DecisionAction, b: DecisionAction): DecisionAction {
  return ACTION_SEVERITY_ORDER[b] > ACTION_SEVERITY_ORDER[a] ? b : a;
}

/**
 * 历史流量回溯仿真：在策略上线或灰度切流前，基于真实历史决策记录评估新阈值/模式的拦截变化率
 */
export function simulatePolicyReplay(
  db: SqliteDb,
  policyId: string,
  options: {
    mode?: PolicyMode;
    blockThreshold?: number;
    challengeThreshold?: number;
    limit?: number;
  }
): PolicyReplayReport {
  const p = db.prepare('SELECT * FROM policies WHERE id = ?').get(policyId) as
    | { id: string; code: string; scene: RiskPolicy['scene']; mode: PolicyMode; block_threshold: number; challenge_threshold: number }
    | undefined;
  if (!p) {
    throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应风控策略');
  }

  const candidateMode = options.mode ?? p.mode;
  const candidateBlock = options.blockThreshold ?? p.block_threshold;
  const candidateChallenge = options.challengeThreshold ?? p.challenge_threshold;
  const limit = Math.min(200, Math.max(1, options.limit ?? 50));

  const decisions = db
    .prepare(
      `SELECT id, app_code, action, risk_score, hits_json, payload_preview, created_at
       FROM risk_decisions
       WHERE scene = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(p.scene, limit) as Array<Record<string, unknown>>;

  let originalBlocked = 0;
  let simulatedBlocked = 0;
  const diffs: PolicyReplayDiffItem[] = [];

  for (const row of decisions) {
    const origAction = row.action as DecisionAction;
    const origScore = Number(row.risk_score);
    const hits = JSON.parse(String(row.hits_json)) as HitDetail[];

    if (origAction === 'BLOCK') originalBlocked++;

    let simScore = origScore;
    let simShadow: DecisionAction = 'ALLOW';

    if (candidateMode === 'DISABLED') {
      simScore = 0;
      simShadow = 'ALLOW';
    } else {
      const hasWhitelist = hits.some((h) => h.ruleCode.startsWith('watchlist_whitelist_'));
      if (hasWhitelist) {
        simScore = 0;
        simShadow = 'ALLOW';
      } else {
        for (const h of hits) {
          simShadow = pickHigher(simShadow, h.action);
        }
        if (simScore >= candidateBlock) {
          simShadow = pickHigher(simShadow, 'BLOCK');
        } else if (simScore >= candidateChallenge && simShadow === 'ALLOW') {
          simShadow = 'CHALLENGE';
        } else if (simScore < candidateBlock && simShadow === 'BLOCK') {
          // 若仅由分数阈值提升为 BLOCK（无强硬 BLOCK 命中），调高阈值后可降级
          const hasHardBlockHit = hits.some((h) => h.action === 'BLOCK');
          if (!hasHardBlockHit) {
            simShadow = simScore >= candidateChallenge ? 'CHALLENGE' : 'ALLOW';
          }
        }
      }
    }

    const simAction: DecisionAction = candidateMode === 'SHADOW' ? 'ALLOW' : simShadow;
    if (simAction === 'BLOCK') simulatedBlocked++;

    if (simAction !== origAction || simScore !== origScore) {
      diffs.push({
        decisionId: String(row.id),
        appCode: String(row.app_code),
        createdAt: String(row.created_at),
        payloadPreview: String(row.payload_preview),
        originalAction: origAction,
        simulatedAction: simAction,
        originalScore: origScore,
        simulatedScore: simScore,
      });
    }
  }

  const sampleSize = decisions.length;
  return {
    policyId: p.id,
    policyCode: p.code,
    scene: p.scene,
    sampleSize,
    candidateConfig: {
      mode: candidateMode,
      blockThreshold: candidateBlock,
      challengeThreshold: candidateChallenge,
    },
    originalBlocked,
    simulatedBlocked,
    deltaBlocked: simulatedBlocked - originalBlocked,
    originalBlockRate: sampleSize > 0 ? Number(((originalBlocked / sampleSize) * 100).toFixed(2)) : 0,
    simulatedBlockRate: sampleSize > 0 ? Number(((simulatedBlocked / sampleSize) * 100).toFixed(2)) : 0,
    changedCount: diffs.length,
    diffs: diffs.slice(0, 20),
    replayedAt: nowIso(),
  };
}
