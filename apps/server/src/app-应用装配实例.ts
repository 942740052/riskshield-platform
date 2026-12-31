import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { SqliteDb } from './db/database-数据库与表结构.js';
import type { ServerEnv } from './config/env-环境配置.js';
import { attachRequestContext, errorHandler, ok } from './middleware/context-请求上下文与错误处理.js';
import { createConsoleAuthMiddleware } from './middleware/auth-身份与密钥鉴权.js';
import { verifyToken } from './utils/id-标识与哈希工具.js';
import { ERROR_CODES, RiskShieldError } from '@riskshield/shared';
import { createAuthRouter } from './routes/auth-认证与角色路由.js';
import { createDashboardRouter } from './routes/dashboard-安全态势路由.js';
import { createAppsRouter } from './routes/apps-接入应用管理路由.js';
import { createPoliciesRouter } from './routes/policies-风控策略与规则路由.js';
import { createWatchlistsRouter } from './routes/watchlists-名单与实体路由.js';
import { createDecisionsRouter } from './routes/decisions-实时决策与沙箱路由.js';
import { createIncidentsRouter } from './routes/incidents-风险工单与处置路由.js';
import {
  createMockTriMeshReceiverRouter,
  createTriMeshRouter,
} from './routes/trimesh-三大中台联动路由.js';
import { createAuditRouter } from './routes/audit-合规审计日志路由.js';
import { createOpenApiRouter } from './routes/open-外部开放接口路由.js';
import { createEntitiesRouter } from './routes/entities-实体风险画像路由.js';
import { createGuardrailsRouter } from './routes/guardrails-自定义内容护栏路由.js';
import { createStreamRouter } from './routes/stream-实时事件流路由.js';
import { createAssessmentsRouter } from './routes/assessments-安全评测中枢路由.js';
import { realtimeBus } from './engine/realtime-实时事件推送总线.js';

export function createApp(db: SqliteDb, env: ServerEnv): express.Express {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors({ origin: env.corsOrigin === '*' ? true : env.corsOrigin }));
  app.use(express.json({ limit: '2mb' }));
  app.use(attachRequestContext);

  // 健康检查接口（供三大中台互通探测与运维诊断使用）
  app.get('/api/v1/health', (req, res) => {
    const dbCheck = db.prepare('SELECT COUNT(*) as cnt FROM policies').get() as { cnt: number };
    const cgCheck = db.prepare('SELECT COUNT(*) as cnt FROM custom_guardrails WHERE enabled = 1').get() as { cnt: number };
    ok(req, res, {
      service: 'riskshield-platform',
      name: 'RiskShield-盾脉安全风控中台',
      status: 'UP',
      version: '4.1.0',
      uptimeSec: Math.round(process.uptime()),
      diagnostics: {
        dbConnected: true,
        policiesCount: dbCheck.cnt,
        activeCustomGuardrails: cgCheck.cnt,
        sseSubscribers: realtimeBus.getSubscriberCount(),
        memoryRssMb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
      },
    });
  });

  // SSE 实时风控事件推送流（严格模式下需携带 ?token=<JWT>）
  app.use(
    '/api/v1/stream',
    (req, _res, next) => {
      if (env.demoAuth) {
        next();
        return;
      }
      const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      if (!token || !verifyToken(token, env.authSecret)) {
        next(new RiskShieldError(401, ERROR_CODES.UNAUTHORIZED, 'SSE 实时流鉴权失败，请先登录'));
        return;
      }
      next();
    },
    createStreamRouter()
  );

  // 内置数据中台 & 评测中台仿真接收端
  app.use('/api/v1/mock-trimesh', createMockTriMeshReceiverRouter(db));

  // 外部项目与三大中台开放 API（使用 X-API-Key 或公开导出契约）
  app.use('/api/v1/open', createOpenApiRouter(db));

  // 控制台管理接口（开发演示模式允许免登录体验，生产环境强制 Bearer Token 鉴权）
  const consoleAuth = createConsoleAuthMiddleware(env.authSecret, env.demoAuth);
  app.use('/api/v1/auth', consoleAuth, createAuthRouter(db, env.authSecret));
  app.use('/api/v1/dashboard', consoleAuth, createDashboardRouter(db));
  app.use('/api/v1/apps', consoleAuth, createAppsRouter(db));
  app.use('/api/v1/policies', consoleAuth, createPoliciesRouter(db));
  app.use('/api/v1/watchlists', consoleAuth, createWatchlistsRouter(db));
  app.use('/api/v1/decisions', consoleAuth, createDecisionsRouter(db));
  app.use('/api/v1/incidents', consoleAuth, createIncidentsRouter(db));
  app.use('/api/v1/trimesh', consoleAuth, createTriMeshRouter(db));
  app.use('/api/v1/audit', consoleAuth, createAuditRouter(db));
  app.use('/api/v1/entities', consoleAuth, createEntitiesRouter(db));
  app.use('/api/v1/guardrails', consoleAuth, createGuardrailsRouter(db));
  app.use('/api/v1/assessments', consoleAuth, createAssessmentsRouter(db, env));

  app.use(errorHandler);
  return app;
}
