# RiskShield-盾脉安全风控中台 — 项目交付与验收指南

## 1. 交付物清单

| 维度 | 交付路径 | 说明 |
| :--- | :--- | :--- |
| **共享契约层** | `packages/shared/` | TypeScript 实体类型、Zod 校验契约、错误码与常量 |
| **TypeScript SDK** | `packages/sdk/` | 实时决策、批量决策、AI/SQL 护栏快捷方法、HTTP 拦截中间件、降级策略 |
| **Python/FastAPI SDK** | `packages/python-sdk/` | 零外部依赖 Python 客户端与 FastAPI 一行拦截中间件（适配全部 Agent 项目） |
| **后端核心服务** | `apps/server/` | Express + `node:sqlite` + 实时决策/护栏/名单/频控/回溯仿真/实体画像/审计链/三大中台总线 |
| **前端管理控制台** | `apps/web/` | React + Vite + Tailwind + Recharts 8 大核心模块（含策略回滚、回溯仿真、实体画像） |
| **容器部署与 CI** | `deploy/`、`.github/workflows/` | Docker Compose 一键编排、前后端镜像、Nginx 代理与 GitHub Actions CI |
| **文档与示例** | `docs/`、`examples/`、`scripts/` | PRD、系统架构、开放协议、三台联动方案、联调演示脚本 |

## 2. 一键验收命令

```powershell
# 1. 全量构建（含前端生产分包构建）
npm run build

# 2. 四端严格类型检查
npm run typecheck

# 3. 自动化测试套件（SDK 单元测试 + 引擎单元测试 + 全链路 API 集成测试）
npm test

# 4. 启动本地开发环境（后端 :4200 + 前端 :5175）
npm run dev

# 5. 运行 7 步三大中台全链路联调演示
npm run demo:trimesh
```

## 3. 核心验收场景对照

1. **AI 安全护栏验收**：在「实时决策演练」执行剧本 1（Prompt 注入越狱）与剧本 2（手机号/身份证/密钥输出），验证 `BLOCK` 自动建单与 `SANITIZE` 精准掩码脱敏。
2. **Text2SQL & 数仓保护验收**：执行剧本 3（`DROP TABLE` 阻断）以及 `DATA_EXPORT` 高敏字段复核。
3. **策略治理与灰度验收**：在「风控策略引擎」点击「仿真与版本」，先运行 **历史流量回溯仿真** 观察拦截率变化，再切换 `SHADOW`/`ENFORCE` 并验证 **版本快照一键回滚**。
4. **名单与实体 360° 画像验收**：在「黑白灰名单库」切换至「实体 360° 风险画像」查看实体综合风险评分、关联工单与近期决策时间线，支持一键拉黑。
5. **三大中台双向闭环验收**：在「三大中台联动」分别点击 **探活**、**拉取 EDP 高危实体快照**、**推送 EDP 宽表快照**，并核验 EDP S3 同构 Manifest SHA-256 清单与内置仿真中台收件箱。
6. **合规审计防篡改验收**：在「合规审计哈希链」点击 **重新执行全链验真**，确认所有变更记录 SHA-256 链式完整可信。
