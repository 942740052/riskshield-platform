import type { RiskEvaluateResult, RiskScene } from '@riskshield/shared';
import type { RiskShieldClient } from './client-通用风控客户端.js';

export interface GenericHttpRequest {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
  path?: string;
  method?: string;
}

export interface GenericHttpResponse {
  status(code: number): GenericHttpResponse;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

export interface RiskMiddlewareOptions {
  client: RiskShieldClient;
  scene?: RiskScene;
  extractText?: (req: GenericHttpRequest) => string | undefined;
  extractUserId?: (req: GenericHttpRequest) => string | undefined;
  onDecision?: (decision: RiskEvaluateResult, req: GenericHttpRequest) => void;
}

/**
 * 通用 HTTP / Express 风格实时风控拦截中间件：一行代码接入任意 Node 业务服务
 */
export function createRiskGuardMiddleware(options: RiskMiddlewareOptions) {
  const scene = options.scene ?? 'API_INGRESS';

  return async function riskGuardMiddleware(
    req: GenericHttpRequest,
    res: GenericHttpResponse,
    next: (err?: unknown) => void
  ): Promise<void> {
    try {
      const userId =
        options.extractUserId?.(req) ??
        (typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'] : undefined);
      const deviceId =
        typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : undefined;
      const text =
        options.extractText?.(req) ??
        (typeof req.body?.prompt === 'string'
          ? req.body.prompt
          : typeof req.body?.sql === 'string'
            ? req.body.sql
            : typeof req.body?.text === 'string'
              ? req.body.text
              : undefined);

      const decision = await options.client.evaluate({
        scene,
        actor: {
          userId,
          ip: req.ip,
          deviceId,
        },
        content: text ? { text, prompt: scene === 'LLM_INPUT' ? text : undefined, sql: scene === 'SQL_QUERY' ? text : undefined } : undefined,
        attributes: {
          path: req.path,
          method: req.method,
          ...(req.body ?? {}),
        },
      });

      options.onDecision?.(decision, req);
      res.setHeader?.('X-RiskShield-Decision-Id', decision.decisionId);
      res.setHeader?.('X-RiskShield-Action', decision.action);

      if (decision.action === 'BLOCK') {
        res.status(403).json({
          success: false,
          code: 'RISK_BLOCKED',
          message: '请求已被安全风控中台拦截',
          decisionId: decision.decisionId,
          riskScore: decision.riskScore,
          hits: decision.hits.map((h) => h.ruleName),
        });
        return;
      }

      if (decision.action === 'RATE_LIMIT') {
        res.status(429).json({
          success: false,
          code: 'RISK_RATE_LIMITED',
          message: '触发风控频率限制，请稍后重试',
          decisionId: decision.decisionId,
        });
        return;
      }

      if (decision.action === 'CHALLENGE') {
        res.status(401).json({
          success: false,
          code: 'RISK_CHALLENGE_REQUIRED',
          message: '当前操作存在中高风险，需完成二次验证',
          decisionId: decision.decisionId,
          riskScore: decision.riskScore,
        });
        return;
      }

      if (decision.action === 'SANITIZE' && decision.sanitizedText && req.body) {
        if (typeof req.body.prompt === 'string') req.body.prompt = decision.sanitizedText;
        if (typeof req.body.text === 'string') req.body.text = decision.sanitizedText;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
