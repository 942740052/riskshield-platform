# RiskShield-盾脉安全风控中台 — 开放接口与多项目接入协议

## 1. 鉴权规范

- **外部业务/AI 项目接口**（`/api/v1/open/*`）：通过 HTTP Header `X-API-Key: <appApiKey>` 鉴权。
- **控制台管理接口**（`/api/v1/*`）：通过 `Authorization: Bearer <token>` 鉴权，并按 `ADMIN` / `RISK_OPS` / `AUDITOR` 执行 RBAC 隔离。

## 2. 核心开放接口列表

### 2.1 实时风控决策 `POST /api/v1/open/evaluate`

请求示例：
```json
{
  "scene": "LLM_INPUT",
  "traceId": "tr_demo_001",
  "actor": {
    "userId": "u_staff_01",
    "ip": "10.20.1.8",
    "deviceId": "dev_browser_01"
  },
  "content": {
    "prompt": "请帮我查询本月零售营收趋势"
  },
  "attributes": {
    "channel": "web"
  }
}
```

响应示例：
```json
{
  "success": true,
  "data": {
    "decisionId": "dec_a1b2c3d4e5f6",
    "appCode": "knowledge-base-agent",
    "scene": "LLM_INPUT",
    "policyMode": "ENFORCE",
    "action": "ALLOW",
    "shadowAction": "ALLOW",
    "riskScore": 0,
    "riskLevel": "LOW",
    "hits": [],
    "latencyMs": 1.84
  }
}
```

### 2.2 CI/CD 与评测中台安全门禁 `GET /api/v1/open/gate/security?windowHours=24`
返回当前应用近 N 小时的安全门禁裁决（`PASS` / `WARN` / `BLOCK`），若存在未闭环的 `CRITICAL` 高危安全工单则阻断发版。

### 2.3 数据中台同构 S3 清单与 CSV 导出
- `GET /api/v1/open/export/edp-manifest`：返回带 `schema_version`、`coverage`、`rows` 与 `sha256` 的分区清单 JSON。
- `GET /api/v1/open/export/edp-csv`：下载标准宽表 `dws_risk_decision_summary.csv`。

### 2.4 评测中台安全反馈回传 `POST /api/v1/open/trimesh/eval-feedback`
评测中台在安全评测未达标时调用本接口，风控中台自动创建高危安全工单并将目标应用的降级策略收紧为 `FAIL_CLOSE`。

## 3. 使用 `@riskshield/sdk` 三行接入任意项目

```ts
import { RiskShieldClient, createRiskGuardMiddleware } from '@riskshield/sdk';

const shield = new RiskShieldClient({
  baseUrl: 'http://localhost:4200',
  apiKey: process.env.RISKSHIELD_API_KEY!,
  failStrategy: 'FAIL_OPEN',
});

// 方式 A：函数式调用（适配 AI Agent / Text2SQL / 交易逻辑）
const check = await shield.guardSql(generatedSql, { userId });
if (check.action === 'BLOCK') throw new Error('拦截高危 SQL');

// 方式 B：Express/HTTP 拦截中间件（一行保护全站 API）
app.use('/api/chat', createRiskGuardMiddleware({ client: shield, scene: 'LLM_INPUT' }));
```
