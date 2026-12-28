import { Router } from 'express';
import type { AuditLogEntry } from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { verifyAuditChain } from '../engine/audit-不可篡改审计链.js';

export function createAuditRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 80)));
    const rows = db
      .prepare('SELECT * FROM audit_logs ORDER BY seq DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;

    const logs: AuditLogEntry[] = rows.map((r) => ({
      id: String(r.id),
      seq: Number(r.seq),
      actor: String(r.actor),
      role: String(r.role),
      action: String(r.action),
      resourceType: String(r.resource_type),
      resourceId: String(r.resource_id),
      detail: JSON.parse(String(r.detail_json)),
      prevHash: String(r.prev_hash),
      entryHash: String(r.entry_hash),
      createdAt: String(r.created_at),
    }));

    ok(req, res, logs);
  });

  router.get('/verify', (req, res) => {
    const result = verifyAuditChain(db);
    ok(req, res, result);
  });

  return router;
}
