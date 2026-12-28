import type { AuditLogEntry } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso, sha256Hex } from '../utils/id-标识与哈希工具.js';

export function appendAuditLog(
  db: SqliteDb,
  params: {
    actor: string;
    role: string;
    action: string;
    resourceType: string;
    resourceId: string;
    detail?: Record<string, unknown>;
  }
): AuditLogEntry {
  const last = db
    .prepare('SELECT entry_hash FROM audit_logs ORDER BY seq DESC LIMIT 1')
    .get() as { entry_hash: string } | undefined;

  const prevHash = last ? last.entry_hash : '0'.repeat(64);
  const id = genId('aud');
  const createdAt = nowIso();
  const detailJson = JSON.stringify(params.detail ?? {});
  const raw = `${prevHash}|${params.actor}|${params.role}|${params.action}|${params.resourceType}|${params.resourceId}|${detailJson}|${createdAt}`;
  const entryHash = sha256Hex(raw);

  const info = db
    .prepare(
      `INSERT INTO audit_logs (id, actor, role, action, resource_type, resource_id, detail_json, prev_hash, entry_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      params.actor,
      params.role,
      params.action,
      params.resourceType,
      params.resourceId,
      detailJson,
      prevHash,
      entryHash,
      createdAt
    );

  return {
    id,
    seq: Number(info.lastInsertRowid),
    actor: params.actor,
    role: params.role,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    detail: params.detail ?? {},
    prevHash,
    entryHash,
    createdAt,
  };
}

export function verifyAuditChain(db: SqliteDb): {
  valid: boolean;
  totalChecked: number;
  brokenAtSeq: number | null;
  reason?: string;
} {
  const rows = db
    .prepare('SELECT * FROM audit_logs ORDER BY seq ASC')
    .all() as Array<Record<string, unknown>>;

  let expectedPrev = '0'.repeat(64);
  for (const row of rows) {
    const seq = Number(row.seq);
    const prevHash = String(row.prev_hash);
    if (prevHash !== expectedPrev) {
      return {
        valid: false,
        totalChecked: seq,
        brokenAtSeq: seq,
        reason: `第 ${seq} 条记录前置哈希断裂，疑似被篡改或删除`,
      };
    }

    const raw = `${prevHash}|${String(row.actor)}|${String(row.role)}|${String(row.action)}|${String(row.resource_type)}|${String(row.resource_id)}|${String(row.detail_json)}|${String(row.created_at)}`;
    const recomputed = sha256Hex(raw);
    if (recomputed !== String(row.entry_hash)) {
      return {
        valid: false,
        totalChecked: seq,
        brokenAtSeq: seq,
        reason: `第 ${seq} 条记录内容哈希校验不匹配`,
      };
    }
    expectedPrev = recomputed;
  }

  return { valid: true, totalChecked: rows.length, brokenAtSeq: null };
}
