import { Router } from 'express';
import {
  CreateTriMeshConnectorSchema,
  ERROR_CODES,
  RiskShieldError,
  type TriMeshConnector,
  type TriMeshEvent,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';
import {
  buildEdpRiskExport,
  deliverTriMeshEvent,
  probeTriMeshConnector,
  pullEdpHighRiskEntities,
} from '../engine/trimesh-三大中台联动引擎.js';

function mapConnector(r: Record<string, unknown>): TriMeshConnector {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    targetType: r.target_type as TriMeshConnector['targetType'],
    endpointUrl: String(r.endpoint_url),
    enabled: Boolean(r.enabled),
    description: String(r.description),
    lastSyncAt: r.last_sync_at ? String(r.last_sync_at) : null,
    lastStatus: r.last_status ? String(r.last_status) : null,
  };
}

function mapEvent(r: Record<string, unknown>): TriMeshEvent {
  return {
    id: String(r.id),
    connectorId: String(r.connector_id),
    connectorCode: String(r.connector_code),
    targetType: r.target_type as TriMeshEvent['targetType'],
    eventType: String(r.event_type),
    direction: r.direction as TriMeshEvent['direction'],
    status: r.status as TriMeshEvent['status'],
    httpStatus: r.http_status !== null && r.http_status !== undefined ? Number(r.http_status) : null,
    payload: JSON.parse(String(r.payload_json)),
    responseText: r.response_text ? String(r.response_text) : null,
    retryCount: Number(r.retry_count),
    createdAt: String(r.created_at),
    deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
  };
}

export function createTriMeshRouter(db: SqliteDb): Router {
  const router = Router();

  router.get('/connectors', (req, res) => {
    const rows = db.prepare('SELECT * FROM trimesh_connectors ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    ok(req, res, rows.map(mapConnector));
  });

  router.post('/connectors', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreateTriMeshConnectorSchema.parse(req.body);
      const id = genId('conn');
      db.prepare(
        `INSERT INTO trimesh_connectors (id, code, name, target_type, endpoint_url, enabled, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, parsed.code, parsed.name, parsed.targetType, parsed.endpointUrl, parsed.enabled ? 1 : 0, parsed.description);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'TRIMESH_CONNECTOR_CREATE',
        resourceType: 'TRIMESH_CONNECTOR',
        resourceId: id,
        detail: parsed as Record<string, unknown>,
      });

      const created = db.prepare('SELECT * FROM trimesh_connectors WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapConnector(created), 201);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/connectors/:id', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const id = String(req.params.id);
      const current = db.prepare('SELECT * FROM trimesh_connectors WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!current) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到三大中台连接器');
      }
      const nextUrl = typeof req.body?.endpointUrl === 'string' ? req.body.endpointUrl : String(current.endpoint_url);
      const nextEnabled = typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : Number(current.enabled);
      db.prepare('UPDATE trimesh_connectors SET endpoint_url = ?, enabled = ? WHERE id = ?').run(
        nextUrl,
        nextEnabled,
        id
      );

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'TRIMESH_CONNECTOR_UPDATE',
        resourceType: 'TRIMESH_CONNECTOR',
        resourceId: id,
        detail: { endpointUrl: nextUrl, enabled: Boolean(nextEnabled) },
      });

      const updated = db.prepare('SELECT * FROM trimesh_connectors WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, mapConnector(updated));
    } catch (err) {
      next(err);
    }
  });

  router.get('/events', (req, res) => {
    const rows = db.prepare('SELECT * FROM trimesh_events ORDER BY created_at DESC LIMIT 80').all() as Array<Record<string, unknown>>;
    ok(req, res, rows.map(mapEvent));
  });

  router.post('/events/:id/retry', requireRoles('ADMIN', 'RISK_OPS'), async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const evt = db.prepare('SELECT * FROM trimesh_events WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!evt) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '未找到 Outbox 联动事件');
      }
      const conn = db.prepare('SELECT endpoint_url FROM trimesh_connectors WHERE id = ?').get(String(evt.connector_id)) as
        | { endpoint_url: string }
        | undefined;
      if (!conn) {
        throw new RiskShieldError(404, ERROR_CODES.NOT_FOUND, '关联的连接器不存在');
      }
      const delivery = await deliverTriMeshEvent(db, String(evt.id), conn.endpoint_url, JSON.parse(String(evt.payload_json)));
      const updated = db.prepare('SELECT * FROM trimesh_events WHERE id = ?').get(id) as Record<string, unknown>;
      ok(req, res, { event: mapEvent(updated), delivery });
    } catch (err) {
      next(err);
    }
  });

  // 手动触发一次全量摘要推送至数据中台（EDP）仿真/真实端
  router.post('/sync-edp-snapshot', requireRoles('ADMIN', 'RISK_OPS'), async (req, res, next) => {
    try {
      const edpConn = db
        .prepare(`SELECT * FROM trimesh_connectors WHERE target_type = 'DATA_PLATFORM_EDP' AND enabled = 1 LIMIT 1`)
        .get() as { id: string; code: string; endpoint_url: string } | undefined;
      if (!edpConn) {
        throw new RiskShieldError(400, ERROR_CODES.VALIDATION_ERROR, '未启用任何数据中台 (EDP) 连接器');
      }
      const { manifest } = buildEdpRiskExport(db);
      const eventId = genId('evt');
      const now = nowIso();
      db.prepare(
        `INSERT INTO trimesh_events (id, connector_id, connector_code, target_type, event_type, direction, status, payload_json, created_at)
         VALUES (?, ?, ?, 'DATA_PLATFORM_EDP', 'edp.manifest.snapshot', 'OUTBOUND', 'PENDING', ?, ?)`
      ).run(eventId, edpConn.id, edpConn.code, JSON.stringify(manifest), now);

      const delivery = await deliverTriMeshEvent(db, eventId, edpConn.endpoint_url, manifest);
      db.prepare('UPDATE trimesh_connectors SET last_sync_at = ?, last_status = ? WHERE id = ?').run(
        now,
        delivery.ok ? 'DELIVERED' : 'FAILED',
        edpConn.id
      );

      ok(req, res, { eventId, delivery, manifest });
    } catch (err) {
      next(err);
    }
  });

  router.get('/edp-preview', (req, res) => {
    const { manifest, csv } = buildEdpRiskExport(db);
    ok(req, res, { manifest, csvPreview: csv.split('\n').slice(0, 12).join('\n') });
  });

  router.post('/connectors/:id/probe', requireRoles('ADMIN', 'RISK_OPS'), async (req, res, next) => {
    try {
      const result = await probeTriMeshConnector(db, String(req.params.id));
      ok(req, res, result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/pull-edp-threats', requireRoles('ADMIN', 'RISK_OPS'), async (req, res, next) => {
    try {
      const host = req.get('host') ?? '127.0.0.1:4200';
      const defaultFeed = `http://${host}/api/v1/mock-trimesh/edp/high-risk-entities`;
      const sourceUrl =
        typeof req.body?.sourceUrl === 'string' && req.body.sourceUrl.trim()
          ? req.body.sourceUrl.trim()
          : defaultFeed;

      const result = await pullEdpHighRiskEntities(db, sourceUrl);
      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'TRIMESH_EDP_THREAT_PULL',
        resourceType: 'WATCHLIST',
        resourceId: result.lineageSnapshotId,
        detail: result as unknown as Record<string, unknown>,
      });
      ok(req, res, result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/mock-inbox', (req, res) => {
    const rows = db.prepare('SELECT * FROM mock_trimesh_inbox ORDER BY received_at DESC LIMIT 50').all() as Array<Record<string, unknown>>;
    ok(
      req,
      res,
      rows.map((r) => ({
        id: String(r.id),
        platform: String(r.platform),
        eventType: String(r.event_type),
        payload: JSON.parse(String(r.payload_json)),
        receivedAt: String(r.received_at),
      }))
    );
  });

  router.get('/edp/high-risk-entities', (_req, res) => {
    const today = nowIso().slice(0, 10).replace(/-/g, '');
    res.status(200).json({
      sourcePlatform: 'enterprise-data-platform',
      domain: 'retail',
      sourceTable: 'ads_risk_high_frequency_entities_df',
      lineageSnapshotId: `edp_snap_${today}_001`,
      generatedAt: nowIso(),
      entities: [
        {
          listType: 'BLACKLIST',
          entityType: 'IP',
          entityValue: '198.51.100.204',
          riskTag: 'EDP_SCRAPER_CLUSTER',
          reason: '数仓离线识别出的高频批量套现与接口爬虫源 IP',
        },
        {
          listType: 'GRAYLIST',
          entityType: 'USER_ID',
          entityValue: 'u_retail_anomaly_512',
          riskTag: 'EDP_REFUND_ABUSE',
          reason: '近 7 天异常退款率超过 65% 的灰产疑似账号',
        },
      ],
    });
  });

  return router;
}

/**
 * 内置数据中台 & 评测中台仿真接收端（便于无外部依赖时开箱验证三台闭环）
 */
export function createMockTriMeshReceiverRouter(db: SqliteDb): Router {
  const router = Router();

  router.post('/edp/ingest', (req, res) => {
    const id = genId('edp_in');
    const now = nowIso();
    db.prepare(
      `INSERT INTO mock_trimesh_inbox (id, platform, event_type, payload_json, received_at) VALUES (?, 'DATA_PLATFORM_EDP', ?, ?, ?)`
    ).run(id, String(req.body?.eventType ?? 'edp.ingest'), JSON.stringify(req.body ?? {}), now);

    res.status(200).json({
      accepted: true,
      receiptId: id,
      warehouseTable: 'dws_risk_decision_summary',
      receivedAt: now,
    });
  });

  router.post('/evalmesh/telemetry', (req, res) => {
    const id = genId('em_in');
    const now = nowIso();
    db.prepare(
      `INSERT INTO mock_trimesh_inbox (id, platform, event_type, payload_json, received_at) VALUES (?, 'EVAL_PLATFORM_EVALMESH', ?, ?, ?)`
    ).run(id, String(req.body?.eventType ?? 'evalmesh.telemetry'), JSON.stringify(req.body ?? {}), now);

    res.status(200).json({
      accepted: true,
      receiptId: id,
      datasetTarget: 'ds_security_redteam_auto',
      receivedAt: now,
    });
  });

  router.get('/edp/high-risk-entities', (_req, res) => {
    const today = nowIso().slice(0, 10).replace(/-/g, '');
    res.status(200).json({
      sourcePlatform: 'enterprise-data-platform',
      domain: 'retail',
      sourceTable: 'ads_risk_high_frequency_entities_df',
      lineageSnapshotId: `edp_snap_${today}_001`,
      generatedAt: nowIso(),
      entities: [
        {
          listType: 'BLACKLIST',
          entityType: 'IP',
          entityValue: '198.51.100.204',
          riskTag: 'EDP_SCRAPER_CLUSTER',
          reason: '数仓离线识别出的高频批量套现与接口爬虫源 IP',
        },
        {
          listType: 'GRAYLIST',
          entityType: 'USER_ID',
          entityValue: 'u_retail_anomaly_512',
          riskTag: 'EDP_REFUND_ABUSE',
          reason: '近 7 天异常退款率超过 65% 的灰产疑似账号',
        },
      ],
    });
  });

  return router;
}
