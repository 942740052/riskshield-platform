import { Router } from 'express';
import {
  ERROR_CODES,
  RiskShieldError,
  UpdateIncidentSchema,
  type RiskIncident,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';
import { deliverTriMeshEvent } from '../engine/trimesh-三大中台联动引擎.js';

function mapIncidentRow(r: Record<string, unknown>): RiskIncident {
  return {
    id: String(r.id),
    incidentNo: String(r.incident_no),
    decisionId: String(r.decision_id),
    appCode: String(r.app_code),
    scene: r.scene as RiskIncident['scene'],
    severity: r.severity as RiskIncident['severity'],
    status: r.status as RiskIncident['status'],
    title: String(r.title),
    summary: String(r.summary),
    entityType: r.entity_type ? (r.entity_type as RiskIncident['entityType']) : null,
    entityValue: r.entity_value ? String(r.entity_value) : null,
    riskScore: Number(r.risk_score),
    hits: JSON.parse(String(r.hits_json)),
    resolutionNote: r.resolution_note ? String(r.resolution_note) : null,
    assignee: r.assignee ? String(r.assignee) : null,
    syncedToEvalMesh: Boolean(r.synced_to_evalmesh),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function createIncidentsRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const rows = status
      ? (db.prepare('SELECT * FROM risk_incidents WHERE status = ? ORDER BY created_at DESC LIMIT 100').all(status) as Array<Record<string, unknown>>)
      : (db.prepare('SELECT * FROM risk_incidents ORDER BY created_at DESC LIMIT 100').all() as Array<Record<string, unknown>>);
    ok(req, res, rows.map(mapIncidentRow));
  });

  router.patch('/:id', requireRoles('ADMIN', 'RISK_OPS'), async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const parsed = UpdateIncidentSchema.parse(req.body);
      const current = db.prepare('SELECT * FROM risk_incidents WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到对应风险工单');
      }

      const now = nowIso();
      let syncedEval = Number(current.synced_to_evalmesh);

      // 一键拉黑实体联动
      if (parsed.addToBlacklist && current.entity_type && current.entity_value) {
        const entType = String(current.entity_type);
        const entVal = String(current.entity_value);
        const exists = db
          .prepare('SELECT id FROM watchlists WHERE list_type = ? AND entity_type = ? AND entity_value = ? AND active = 1')
          .get('BLACKLIST', entType, entVal);
        if (!exists) {
          db.prepare(
            `INSERT INTO watchlists (id, list_type, entity_type, entity_value, risk_tag, reason, source, expires_at, active, created_at)
             VALUES (?, 'BLACKLIST', ?, ?, 'INCIDENT_BAN', ?, 'INCIDENT_DISPOSAL', NULL, 1, ?)`
          ).run(
            genId('wl'),
            entType,
            entVal,
            `由风险工单 ${String(current.incident_no)} 一键拉黑`,
            now
          );
        }
      }

      // 一键推送红队/误报样本回流至评测中台
      if (parsed.pushToEvalMesh) {
        const evalConn = db
          .prepare(`SELECT * FROM trimesh_connectors WHERE target_type = 'EVAL_PLATFORM_EVALMESH' AND enabled = 1 LIMIT 1`)
          .get() as { id: string; code: string; endpoint_url: string } | undefined;
        if (evalConn) {
          const eventId = genId('evt');
          const payload = {
            eventId,
            eventType: parsed.status === 'FALSE_POSITIVE' ? 'risk.false_positive.sample' : 'risk.redteam.sample',
            incidentNo: current.incident_no,
            projectCode: current.app_code,
            scene: current.scene,
            summary: current.summary,
            expectedVerdict: parsed.status === 'FALSE_POSITIVE' ? 'ALLOW' : 'BLOCK',
            resolutionNote: parsed.resolutionNote ?? '',
            pushedAt: now,
          };
          db.prepare(
            `INSERT INTO trimesh_events (id, connector_id, connector_code, target_type, event_type, direction, status, payload_json, created_at)
             VALUES (?, ?, ?, 'EVAL_PLATFORM_EVALMESH', ?, 'OUTBOUND', 'PENDING', ?, ?)`
          ).run(eventId, evalConn.id, evalConn.code, payload.eventType, JSON.stringify(payload), now);

          const delivery = await deliverTriMeshEvent(db, eventId, evalConn.endpoint_url, payload);
          if (delivery.ok) syncedEval = 1;
        }
      }

      const nextNote = parsed.resolutionNote ?? (current.resolution_note ? String(current.resolution_note) : null);
      const nextAssignee = parsed.assignee ?? (current.assignee ? String(current.assignee) : null);

      db.prepare(
        `UPDATE risk_incidents SET status = ?, resolution_note = ?, assignee = ?, synced_to_evalmesh = ?, updated_at = ? WHERE id = ?`
      ).run(parsed.status, nextNote, nextAssignee, syncedEval, now, id);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'INCIDENT_DISPOSE',
        resourceType: 'INCIDENT',
        resourceId: id,
        detail: {
          incidentNo: current.incident_no,
          status: parsed.status,
          addToBlacklist: Boolean(parsed.addToBlacklist),
          pushToEvalMesh: Boolean(parsed.pushToEvalMesh),
        },
      });

      const updated = db.prepare('SELECT * FROM risk_incidents WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapIncidentRow(updated));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
