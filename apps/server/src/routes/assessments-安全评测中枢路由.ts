import { Router } from 'express';
import {
  CreateAssessmentSuiteSchema,
  ERROR_CODES,
  RiskShieldError,
  RunAssessmentSchema,
} from '@riskshield/shared';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import type { ServerEnv } from '../config/env-环境配置.js';
import { genId, nowIso } from '../utils/id-标识与哈希工具.js';
import { ok } from '../middleware/context-请求上下文与错误处理.js';
import { requireRoles } from '../middleware/auth-身份与密钥鉴权.js';
import { appendAuditLog } from '../engine/audit-不可篡改审计链.js';
import {
  listAssessmentRuns,
  listSecuritySuites,
  runUniversalSecurityAssessment,
} from '../engine/assessment-全类型安全评测中枢引擎.js';

export function createAssessmentsRouter(db: SqliteDb, env: ServerEnv): Router {
  const router = Router();

  router.get('/suites', (req, res) => {
    ok(req, res, listSecuritySuites(db));
  });

  router.post('/suites', requireRoles('ADMIN', 'RISK_OPS'), (req, res, next) => {
    try {
      const parsed = CreateAssessmentSuiteSchema.parse(req.body);
      const exists = db.prepare('SELECT id FROM security_suites WHERE code = ?').get(parsed.code);
      if (exists) {
        throw new RiskShieldError(409, ERROR_CODES.CONFLICT, `评测套件编码 ${parsed.code} 已存在`);
      }

      const id = genId('suite');
      const now = nowIso();
      const normalizedCases = parsed.cases.map((c, idx) => ({
        ...c,
        id: c.id ?? `case_${idx + 1}`,
      }));

      db.prepare(
        `INSERT INTO security_suites (id, code, name, domain, description, is_builtin, cases_json, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(id, parsed.code, parsed.name, parsed.domain, parsed.description, JSON.stringify(normalizedCases), now);

      appendAuditLog(db, {
        actor: req.user!.username,
        role: req.user!.role,
        action: 'ASSESSMENT_SUITE_CREATE',
        resourceType: 'SECURITY_SUITE',
        resourceId: id,
        detail: { code: parsed.code, domain: parsed.domain, caseCount: normalizedCases.length },
      });

      const suites = listSecuritySuites(db);
      ok(req, res, suites.find((s) => s.id === id), 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/run', async (req, res, next) => {
    try {
      const parsed = RunAssessmentSchema.parse(req.body);
      if (parsed.mode === 'LIVE_ENDPOINT') {
        if (req.user?.role !== 'ADMIN' && req.user?.role !== 'RISK_OPS') {
          throw new RiskShieldError(403, ERROR_CODES.FORBIDDEN, '当前角色无权发起真实接口红队拨测（服务端外呼），仅限 ADMIN / RISK_OPS');
        }
        if (!parsed.targetEndpointUrl) {
          throw new RiskShieldError(400, ERROR_CODES.BAD_REQUEST, '真实接口红队拨测模式必须填写目标 URL');
        }
        let targetUrl: URL;
        try {
          targetUrl = new URL(parsed.targetEndpointUrl);
        } catch {
          throw new RiskShieldError(400, ERROR_CODES.BAD_REQUEST, '目标 URL 格式非法');
        }
        if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
          throw new RiskShieldError(400, ERROR_CODES.BAD_REQUEST, '目标 URL 仅支持 http 或 https 协议');
        }
        if (env.probeAllowlist.length > 0 && !env.probeAllowlist.includes(targetUrl.hostname.toLowerCase())) {
          throw new RiskShieldError(
            403,
            ERROR_CODES.FORBIDDEN,
            `目标主机 ${targetUrl.hostname} 不在 ASSESSMENT_PROBE_ALLOWLIST 允许范围内`
          );
        }
      }
      // 后端强约束：AUDITOR 角色禁止触发三台外部投递，仅可运行本地只读基准评测
      if (req.user?.role === 'AUDITOR') {
        parsed.syncToTriMesh = false;
      }
      const run = await runUniversalSecurityAssessment(db, parsed);
      appendAuditLog(db, {
        actor: req.user?.username ?? 'system',
        role: req.user?.role ?? 'ADMIN',
        action: 'ASSESSMENT_RUN',
        resourceType: 'ASSESSMENT_RUN',
        resourceId: run.id,
        detail: {
          runNo: run.runNo,
          appCode: run.appCode,
          defenseScore: run.defenseScore,
          verdict: run.verdict,
          syncedToTriMesh: run.syncedToTriMesh,
        },
      });
      ok(req, res, run, 201);
    } catch (err) {
      next(err);
    }
  });

  router.get('/runs', (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    ok(req, res, listAssessmentRuns(db, limit));
  });

  return router;
}
