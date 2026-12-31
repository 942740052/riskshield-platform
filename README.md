# RiskShield-盾脉安全风控中台

> **面向全项目的通用实时安全风控、AI 内容护栏与三大中台联动底座**  
> Universal Security & Risk Control Middle Platform — completing the **Tri-Platform Architecture** alongside `enterprise-data-platform` (数据中台) and `evalmesh-platform` (评测中台).

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)

---

## 三大中台全景协同

| 中台名称 | 仓库定位 | 本地端口规划（零冲突） | 核心职责与互连关系 |
| :--- | :--- | :---: | :--- |
| **数据中台 (EDP)** | `enterprise-data-platform` | `:5174` | 统一数据接入、加工、目录、质量与发布；接收风控中台宽表回流与 S3 分区清单 |
| **评测中台 (EvalMesh)** | `evalmesh-platform` | 后端 `:4100` / 前端 `:5173` | 统一多项目质量与安全评测；消费风控中台红队样本，回传安全门禁触发风控收紧 |
| **安全风控中台 (RiskShield)** | `riskshield-platform`（本仓） | **后端 `:4200` / 前端 `:5175`** | **全项目统一实时风控决策、AI Prompt/SQL/PII 护栏、黑白灰名单、频控、工单处置与防篡改合规审计** |

---

## 核心能力体系（全项目通用框架）

1. **多态项目统一接入**：覆盖 `AI_AGENT`（知识库 Agent、Text2SQL、深度研究 Agent）、`BUSINESS_API`（零售交易/支付/工单）、`DATA_PLATFORM`、`EVAL_PLATFORM` 与通用 Web 应用，提供独立 `X-API-Key` 签发、轮换与 `FAIL_OPEN` / `FAIL_CLOSE` 降级保护。
2. **毫秒级四维风控决策引擎**：
   - **黑白灰名单引擎**：支持 `USER_ID` / `IP` / `DEVICE_ID` / `KEYWORD` / `SQL_PATTERN` / `DOMAIN`，白名单短路免检。
   - **滑动窗口频控引擎**：支持单用户/单 IP/单设备在任意时间窗内的防爆破与防刷 Token 限流。
   - **AI & 数据安全内容护栏**：内置 Prompt 注入与越狱拦截、Text2SQL/数仓危险 DDL/DML 阻断、PII（手机号/身份证/银行卡/邮箱）与 AK/SK 密钥自动 `SANITIZE` 掩码脱敏。
   - **热编排动态规则引擎**：支持多条件表达式（`eq/neq/gt/gte/lt/lte/in/contains/regex`）、加权评分与 `ENFORCE`（强拦截）/ `SHADOW`（影子灰度观察）一键切换。
3. **五级标准化裁决动作**：`ALLOW`（放行）、`SANITIZE`（脱敏放行）、`RATE_LIMIT`（限流）、`CHALLENGE`（二次校验）、`BLOCK`（实时拦截）。
4. **策略治理、实体画像与合规哈希审计链**：每次策略/规则发布自动归档不可变版本快照，支持**历史流量回溯仿真 (Policy Replay)** 与**一键版本回滚**；聚合全量决策与工单生成**实体 360° 风险画像**；高危阻断自动建单并支持一键拉黑与回流评测中台；全部操作记录采用 **SHA-256 链式哈希** 持久化，支持一键全链防篡改验真。
5. **三大中台互联总线与全语言接入**：
   - Outbox 携带 `X-RiskShield-Signature`（HMAC-SHA256）可靠投递至数据中台，支持连接器实时探活、上游拉取 EDP 高危实体血缘快照，并提供同构 S3 分区清单/CSV 导出（`/api/v1/open/export/edp-manifest`、`/api/v1/open/export/edp-csv`）。
   - 向评测中台推送真实拦截的红队攻击/误报样本，支持批量决策接口 (`/api/v1/open/evaluate/batch`)，并接收评测中台安全评测失败反馈自动升级工单与收紧策略。
   - 同时提供 **TypeScript SDK (`@riskshield/sdk`)**、**零依赖 Python / FastAPI SDK (`packages/python-sdk/`)** 与标准 HTTP 开放协议，覆盖全技术栈项目。

---

## 工程结构与命名规范（英文-中文）

除工具链强制约定的入口配置文件（`package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`README.md` 等）外，本仓所有业务源码、文档、测试、脚本与镜像文件均严格采用 **`英文-中文`** 双语命名规范，兼顾跨平台工程兼容性与业务可读性：

```text
安全风控中台/
├── docs/                                # 架构、需求、开放协议与三大中台联动文档
├── packages/
│   ├── shared/                          # @riskshield/shared 共享领域类型、错误码与 Zod 契约
│   └── sdk/                             # @riskshield/sdk 通用多项目接入客户端与拦截中间件
├── apps/
│   ├── server/                          # @riskshield/server 实时风控引擎、SQLite 存储与开放 API
│   └── web/                             # @riskshield/web React + Tailwind + Recharts 8 大模块控制台
├── examples/                            # AI Agent 与传统业务 API 接入样例
├── scripts/                             # 三大中台端到端联调演示脚本
└── deploy/                              # Docker Compose、前后端镜像与 Nginx 配置
```

---

## 快速开始

```powershell
# 1. 安装全部工作区依赖
npm install

# 2. 构建共享契约包与通用接入 SDK
npm run build:packages

# 3. 启动本地开发环境（后端 :4200 + 前端 :5175）
npm run dev

# 4. 运行类型检查、自动化测试与生产单进程全链路 E2E 验收
npm run typecheck
npm test
npm run test:e2e

# 5. 运行性能基准压测（需先启动服务）
npm run bench

# 6. 低配单机（1C1G / 1C2G 云服务器）免 Docker 运维命令
npm run auth:rotate-passwords   # 上线前一键重置 3 个预置演示账号强口令并吊销旧会话
npm run db:backup               # SQLite 运行中无锁热备 (VACUUM INTO) + SHA-256 校验
npm run start:lowmem            # 限内存单进程启动（API + 前端同端口，约 70MB RSS）

# 7. 运行三大中台端到端联调闭环演示（需先启动 npm run dev 或 npm run dev:server）
npm run demo:trimesh
```

启动后访问前端控制台：`http://localhost:5175`（后端健康检查：`http://localhost:4200/api/v1/health`）。

### 预置演示账号（RBAC 权限隔离）

| 账号 | 演示密码 | 角色 | 权限说明 |
| :--- | :--- | :--- | :--- |
| `admin` | `RiskAdmin!2026` | `ADMIN` | 全平台最高权限（策略、名单、应用密钥轮换、工单、审计） |
| `risk-ops` | `RiskOps!2026` | `RISK_OPS` | 风控策略编排、灰度切换、黑白名单维护与工单处置 |
| `auditor` | `RiskAudit!2026` | `AUDITOR` | 只读审计视角、SHA-256 哈希链验真与安全态势监控 |

---

## 文档导航

- [01-PRD-安全风控中台需求规格说明书](docs/01-PRD-安全风控中台需求规格说明书.md)
- [02-ARCH-系统架构与三大中台联动设计](docs/02-ARCH-系统架构与三大中台联动设计.md)
- [03-API-开放接口与多项目接入协议](docs/03-API-开放接口与多项目接入协议.md)
- [04-ECOSYSTEM-三大中台联动落地方案](docs/04-ECOSYSTEM-三大中台联动落地方案.md)
- [05-DELIVERY-项目交付与验收指南](docs/05-DELIVERY-项目交付与验收指南.md)
- [delivery-交付就绪评估报告（v4.2 性能基准与生产差距）](docs/delivery-交付就绪评估报告.md)
- [low-mem-低配单机部署指南（1C1G/1C2G 免 Docker 方案）](deploy/low-mem-低配单机部署指南.md)
- [schema-postgres-多节点迁移建表.sql](deploy/schema-postgres-多节点迁移建表.sql)
