# RiskShield-盾脉安全风控中台 — 三大中台联动落地方案

> **生态三仓协同**：
> 1. **数据中台**：`942740052/enterprise-data-platform` (EDP, `:5174`)
> 2. **评测中台**：`942740052/evalmesh-platform` (EvalMesh, `:4100` / `:5173`)
> 3. **安全风控中台**：`riskshield-platform` (RiskShield, `:4200` / `:5175`)

## 1. 三台协同数据流闭环

1. **业务流量实时防护（All Projects → RiskShield）**：
   - `knowledge-base-agent`、`text2sql-agent`、业务 API 及 EDP SQL 工作台均通过 `@riskshield/sdk` 接入风控中台。
2. **风控宽表沉淀入仓（RiskShield → EDP）**：
   - 实时路径：中高危风控决策经 Outbox 推送至 EDP（默认指向内置仿真端 `/api/v1/mock-trimesh/edp/ingest`，可随时切换至真实 EDP 网关）。
   - 批量路径：调用 `GET http://localhost:4200/api/v1/open/export/edp-manifest` 与 `edp-csv`，上传至 EDP SeaweedFS 即可注册 `riskshield` 业务域，与 `retail`/`techops`/`evalmesh` 共享同一套资产目录、质量中心与版本发布机制。
3. **红队样本驱动评测回归（RiskShield → EvalMesh）**：
   - 线上真实拦截到的 Prompt 注入、SQL 注入攻击或运营标记的误报样本，通过 Outbox 或工单「一键回流」推送至 EvalMesh `/api/v1/open/telemetry`，自动沉淀为安全回归评测集。
4. **安全评测反向加固防线（EvalMesh → RiskShield）**：
   - 当 EvalMesh 对某个项目执行安全评测得出 `BLOCK` 或安全分低于 80 时，回传至 RiskShield `/api/v1/open/trimesh/eval-feedback`，风控中台自动创建高危工单并将目标应用降级策略收紧为 `FAIL_CLOSE`。

## 2. 本地同时启动三大中台端口对照

| 平台 | 启动命令 | 访问地址 |
| :--- | :--- | :--- |
| **数据中台 (EDP)** | `.env` 设置 `APP_PORT=5174` 后 `docker compose up -d` | `http://localhost:5174` |
| **评测中台 (EvalMesh)** | `npm run dev` | 前端 `http://localhost:5173` · 后端 `http://localhost:4100` |
| **安全风控中台 (RiskShield)** | `npm run dev` | 前端 `http://localhost:5175` · 后端 `http://localhost:4200` |
