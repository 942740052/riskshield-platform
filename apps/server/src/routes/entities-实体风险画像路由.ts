import { Router } from 'express';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { listEntityRiskProfiles } from '../engine/entity-风险实体画像引擎.js';

export function createEntitiesRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/profiles', (req, res) => {
    const rawType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const validType =
      rawType === 'USER_ID' || rawType === 'IP' || rawType === 'DEVICE_ID' ? rawType : undefined;
    ok(req, res, listEntityRiskProfiles(db, validType));
  });

  router.get('/:entityType/:entityValue/timeline', (req, res) => {
    const entityType = String(req.params.entityType);
    const entityValue = String(req.params.entityValue);

    const col =
      entityType === 'USER_ID'
        ? 'actor_user_id'
        : entityType === 'IP'
          ? 'actor_ip'
          : 'actor_device_id';

    const decisions = db
      .prepare(`SELECT id, app_code, scene, action, risk_score, risk_level, payload_preview, created_at FROM risk_decisions WHERE ${col} = ? ORDER BY created_at DESC LIMIT 30`)
      .all(entityValue) as Array<Record<string, unknown>>;

    const incidents = db
      .prepare(`SELECT id, incident_no, severity, status, title, risk_score, created_at FROM risk_incidents WHERE entity_type = ? AND entity_value = ? ORDER BY created_at DESC LIMIT 20`)
      .all(entityType, entityValue) as Array<Record<string, unknown>>;

    ok(req, res, {
      entityType,
      entityValue,
      decisions: decisions.map((d) => ({
        id: String(d.id),
        appCode: String(d.app_code),
        scene: String(d.scene),
        action: String(d.action),
        riskScore: Number(d.risk_score),
        riskLevel: String(d.risk_level),
        payloadPreview: String(d.payload_preview),
        createdAt: String(d.created_at),
      })),
      incidents: incidents.map((i) => ({
        id: String(i.id),
        incidentNo: String(i.incident_no),
        severity: String(i.severity),
        status: String(i.status),
        title: String(i.title),
        riskScore: Number(i.risk_score),
        createdAt: String(i.created_at),
      })),
    });
  });

  return router;
}
