# RiskShield-盾脉安全风控中台 — 系统架构与三大中台联动设计

## 1. 总体分层架构

```mermaid
flowchart TB
    subgraph Callers["全生态接入方"]
        KBA["企业知识库 Agent\n(LLM Input/Output)"]
        T2S["Text2SQL Agent\n(SQL Guard)"]
        BIZ["通用业务/交易 API\n(反欺诈/防刷)"]
        UI["安全风控控制台\n(React :5175)"]
    end

    subgraph SDK["通用接入层 (@riskshield/sdk)"]
        Client["RiskShieldClient\n(FAIL_OPEN / FAIL_CLOSE)"]
        MW["HTTP 拦截中间件\ncreateRiskGuardMiddleware"]
    end

    subgraph Server["安全风控核心服务 (@riskshield/server :4200)"]
        OpenAPI["开放网关 /api/v1/open/*\n(X-API-Key 鉴权)"]
        ConsoleAPI["控制台接口 /api/v1/*\n(RBAC 鉴权)"]

        subgraph Engine["四维实时决策引擎"]
            WL["黑白灰名单引擎\n(白名单短路)"]
            VEL["滑动窗口频控引擎"]
            GRD["AI/SQL/PII 内容安全护栏"]
            POL["动态条件与灰度策略引擎"]
        end

        INC["高危工单自动建单"]
        AUD["SHA-256 不可篡改审计链"]
        MESH["三大中台 Outbox 联动总线"]
    end

    subgraph Siblings["兄弟中台"]
        EDP["数据中台 EDP (:5174)\ndws_risk_decision_summary"]
        EM["评测中台 EvalMesh (:4100)\n红队样本集 & 安全门禁"]
    end

    KBA --> Client
    T2S --> Client
    BIZ --> MW
    Client --> OpenAPI
    MW --> OpenAPI
    UI --> ConsoleAPI

    OpenAPI --> Engine
    Engine --> INC
    Engine --> MESH
    ConsoleAPI --> AUD
    MESH -->|"Outbox / S3 Manifest"| EDP
    MESH <-->|"红队样本回流 / 安全评测反馈"| EM
```

## 2. 实时决策管线执行顺序

每次调用 `/api/v1/open/evaluate` 或沙箱演练接口，决策引擎按固定确定性管道执行：

1. **策略解析**：按请求 `scene` 匹配生效中的策略包（优先 `ENFORCE`，其次 `SHADOW`）。
2. **黑白灰名单检测**：若命中 `WHITELIST`，立即短路放行（`score = 0, action = ALLOW`）；命中 `BLACKLIST` 加分 `+95` 并建议 `BLOCK`；命中 `GRAYLIST` 加分 `+55` 并建议 `CHALLENGE`。
3. **滑动窗口频控检测**：统计当前时间窗内同维度实体请求数，超限触发 `RATE_LIMIT` 或 `BLOCK`。
4. **AI / SQL / PII 内容护栏**：
   - `LLM_INPUT`：检测 Prompt 指令覆盖、系统提示词套取、DAN 越狱、角色劫持。
   - `SQL_QUERY`：拦截 `DROP`、`TRUNCATE`、`ALTER`、无条件 `DELETE`、`UNION SELECT` 与系统表探测。
   - `LLM_OUTPUT` / 全场景：扫描手机号、身份证号、银行卡、邮箱与 `sk-`/`AKIA`/`ghp_` 密钥，自动输出脱敏文本 `sanitizedText`。
5. **动态规则引擎**：基于 `actor.*`、`attributes.*`、`content.*` 执行多条件组合判定，累计风险分（上限 100）。
6. **灰度与裁决输出**：若策略处于 `SHADOW` 模式，完整保留 `shadowAction` 与命中明细落库分析，但对外返回 `action = ALLOW` 实现零风险灰度验证。
7. **后置闭环**：高危决策自动生成工单并写入三大中台 Outbox 队列异步投递。
