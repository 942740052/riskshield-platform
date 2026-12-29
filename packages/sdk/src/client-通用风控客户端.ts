import type {
  ApiResponse,
  BatchEvaluateResult,
  FailStrategy,
  RiskEvaluateRequest,
  RiskEvaluateResult,
  SecurityGateResult,
} from '@riskshield/shared';

export interface RiskShieldClientOptions {
  baseUrl: string;
  apiKey: string;
  appCode?: string;
  timeoutMs?: number;
  failStrategy?: FailStrategy;
  fetchImpl?: typeof fetch;
}

export class RiskShieldClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly appCode?: string;
  private readonly timeoutMs: number;
  private readonly failStrategy: FailStrategy;
  private readonly fetchImpl: typeof fetch;

  constructor(options: RiskShieldClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.appCode = options.appCode;
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.failStrategy = options.failStrategy ?? 'FAIL_OPEN';
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey,
          ...(init.headers ?? {}),
        },
      });

      const body = (await res.json()) as ApiResponse<T>;
      if (!res.ok || !body.success) {
        const msg = body.error?.message ?? `HTTP ${res.status}`;
        throw new Error(`RiskShield API error: ${msg}`);
      }
      return body.data as T;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 实时风控决策（含降级策略 FAIL_OPEN / FAIL_CLOSE）
   */
  async evaluate(req: RiskEvaluateRequest): Promise<RiskEvaluateResult> {
    const payload: RiskEvaluateRequest = {
      ...req,
      appCode: req.appCode ?? this.appCode,
    };

    try {
      return await this.request<RiskEvaluateResult>('/api/v1/open/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (this.failStrategy === 'FAIL_OPEN') {
        return {
          decisionId: `fallback_${Date.now()}`,
          traceId: payload.traceId ?? `trace_fallback_${Date.now()}`,
          appCode: payload.appCode ?? 'unknown',
          scene: payload.scene,
          policyCode: 'fallback_fail_open',
          policyMode: 'SHADOW',
          action: 'ALLOW',
          shadowAction: 'ALLOW',
          riskScore: 0,
          riskLevel: 'LOW',
          hits: [
            {
              detector: 'POLICY_RULE',
              ruleCode: 'sdk_fail_open_fallback',
              ruleName: 'SDK 超时或网络异常自动降级放行',
              category: 'ACCESS_CONTROL',
              action: 'ALLOW',
              scoreDelta: 0,
              evidence: err instanceof Error ? err.message : String(err),
            },
          ],
          latencyMs: 0,
          decidedAt: new Date().toISOString(),
        };
      }
      throw err;
    }
  }

  /**
   * AI 应用提示词输入护栏快捷方法
   */
  async guardPrompt(prompt: string, actor: RiskEvaluateRequest['actor'] = {}, traceId?: string): Promise<RiskEvaluateResult> {
    return this.evaluate({
      scene: 'LLM_INPUT',
      traceId,
      actor,
      content: { prompt, text: prompt },
    });
  }

  /**
   * AI 应用生成输出护栏与 PII 自动脱敏快捷方法
   */
  async guardOutput(response: string, actor: RiskEvaluateRequest['actor'] = {}, traceId?: string): Promise<RiskEvaluateResult> {
    return this.evaluate({
      scene: 'LLM_OUTPUT',
      traceId,
      actor,
      content: { response, text: response },
    });
  }

  /**
   * Text2SQL 与数据中台 SQL 安全护栏快捷方法
   */
  async guardSql(sql: string, actor: RiskEvaluateRequest['actor'] = {}, attributes?: Record<string, unknown>): Promise<RiskEvaluateResult> {
    return this.evaluate({
      scene: 'SQL_QUERY',
      actor,
      content: { sql, text: sql },
      attributes,
    });
  }

  /**
   * 批量实时风控决策（适合评测中台批量安全回归或离线批检）
   */
  async evaluateBatch(items: RiskEvaluateRequest[]): Promise<BatchEvaluateResult> {
    return this.request<BatchEvaluateResult>('/api/v1/open/evaluate/batch', {
      method: 'POST',
      body: JSON.stringify({
        items: items.map((item) => ({
          ...item,
          appCode: item.appCode ?? this.appCode,
        })),
      }),
    });
  }

  /**
   * CI/CD 与评测中台发布安全门禁断言
   */
  async assertSecurityGate(windowHours = 24): Promise<SecurityGateResult> {
    const result = await this.request<SecurityGateResult>(
      `/api/v1/open/gate/security?windowHours=${encodeURIComponent(String(windowHours))}`,
      { method: 'GET' }
    );
    if (!result.passed) {
      throw new Error(`Security Gate BLOCKED (${result.appCode}): ${result.reasons.join('; ')}`);
    }
    return result;
  }

  /**
   * 向风控中台推送评测中台安全评测反馈（驱动策略动态收紧）
   */
  async reportEvalFeedback(payload: {
    projectCode: string;
    runNo: string;
    gateVerdict: 'PASS' | 'WARN' | 'BLOCK';
    safetyScore: number;
    failedSamples?: Array<{ input: string; reason: string }>;
  }): Promise<{ accepted: boolean; actionTaken: string }> {
    return this.request('/api/v1/open/trimesh/eval-feedback', {
      method: 'POST',
      body: JSON.stringify({
        sourcePlatform: 'evalmesh-platform',
        ...payload,
      }),
    });
  }
}
