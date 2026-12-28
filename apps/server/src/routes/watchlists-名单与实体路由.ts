import { Router } from 'express';
import {
  CreateWatchlistSchema,
  ERROR_CODES,
  RiskShieldError,
  type WatchlistEntry,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';

function mapWlRow(r: Record<string, unknown>): WatchlistEntry {
  return {
    id: String(r.id),
    listType: r.list_type as WatchlistEntry['listType'],
    entityType: r.entity_type as WatchlistEntry['entityType'],
    entityValue: String(r.entity_value),
    riskTag: String(r.risk_tag),
    reason: String(r.reason),
    source: String(r.source),
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  };
}

export function createWatchlistsRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const listType = typeof req.query.listType === 'string' ? req.query.listType : undefined;
    const rows = listType
      ? (db.prepare('SELECT * FROM watchlists WHERE list_type = ? ORDER BY created_at DESC').all(listType) as Array<Record<string, unknown>>)
      : (db.prepare('SELECT * FROM watchlists ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);
    ok(req, res, rows.map(mapWlRow));
  });

  router.post('/', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreateWatchlistSchema.parse(req.body);
      const id = genId('wl');
      const now = nowIso();
      db.prepare(
        `INSERT INTO watchlists (id, list_type, entity_type, entity_value, risk_tag, reason, source, expires_at, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(
        id,
        parsed.listType,
        parsed.entityType,
        parsed.entityValue,
        parsed.riskTag,
        parsed.reason,
        parsed.source,
        parsed.expiresAt ?? null,
        now
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'WATCHLIST_ADD',
        resourceType: 'WATCHLIST',
        resourceId: id,
        detail: parsed as Record<string, unknown>,
      });

      const created = db.prepare('SELECT * FROM watchlists WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapWlRow(created), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/toggle', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM watchlists WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到名单条目');
      }
      const nextActive = current.active ? 0 : 1;
      db.prepare('UPDATE watchlists SET active = ? WHERE id = ?').run(nextActive, id);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'WATCHLIST_TOGGLE',
        resourceType: 'WATCHLIST',
        resourceId: id,
        detail: { entityValue: current.entity_value, active: Boolean(nextActive) },
      });

      const updated = db.prepare('SELECT * FROM watchlists WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapWlRow(updated));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireRoles('ADMIN'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM watchlists WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到名单条目');
      }
      db.prepare('DELETE FROM watchlists WHERE id = ?').run(id);
      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'WATCHLIST_DELETE',
        resourceType: 'WATCHLIST',
        resourceId: id,
        detail: { entityType: current.entity_type, entityValue: current.entity_value },
      });
      ok(req, res, { deleted: true, id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
