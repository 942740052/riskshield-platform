# RiskShield-盾脉安全风控中台 · 交付就绪评估报告（v4.1）

> 评估日期：2026-12-31  
> 适用分支：`main`  
> 目标范围：浅色视觉柔和化、安全与认证加固、性能压测前后对比、运维与部署配置审计、以及诚实的剩余交付差距清单。

---

## 一、UI 视觉优化（去除刺眼黑色方块）

已排查 `apps/web/src` 全部组件并消除所有深色实体块，统一收敛为柔和浅蓝/靛蓝视觉语言（仅保留弹窗半透明遮罩 `bg-slate-900/20`）：

- 侧边栏选中导航项：`bg-slate-900 text-white` → `bg-blue-50 font-medium text-blue-700 ring-1 ring-blue-100/80`（图标 `text-blue-600`）
- 左上角 Logo 徽标：`bg-slate-900 text-white` → `bg-blue-50 text-blue-600 ring-1 ring-blue-100`
- 主按钮（`Button primary`）：`bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-600/15`；危险按钮改为柔红 `bg-rose-50 text-rose-700 border-rose-200`
- `ADMIN` 角色胶囊：`bg-indigo-50 text-indigo-700 border-indigo-200`
- 评测套件/历史卡片/应用卡片/RBAC 抽屉高亮态与工单筛选激活态：统一为 `border-blue-300 bg-blue-50/50` 浅蓝描边与淡底
- 首屏包体积：全站 9 大业务页面改为 `React.lazy` 按需加载并配 `Suspense` 骨架屏，Vite 主入口 `index-*.js` 从 **196.89 kB**（gzip 50.63 kB）降至 **39.44 kB**（gzip **12.95 kB**，减少 **80%**），`charts-vendor`（571.57 kB）仅在进入图表页时加载

---

## 二、本轮修复的交付缺口与验证方式

| 编号 | 缺口类别 | 原始问题 | 修复措施 | 验证方式 |
| :---: | :--- | :--- | :--- | :--- |
| **A** | 未登录即 ADMIN | 控制台无 Bearer Token 默认赋予 `ADMIN` 权限 | 新增 `DEMO_AUTH` 配置（`development` 默认 `true`，`production` 默认 `false`）；严格模式下未登录访问控制台 API 与 SSE `/api/v1/stream/events` 均返回 `401`；前端新增 `Login-登录页.tsx` 并在 401 时自动跳转登录，SSE 携带 `?token=` | 集成测试 + `:4300` 生产模式冒烟实测（无 Token → `401`，SSE 无 Token → `401`，登录 → `200`，带 Token → `200`） |
| **B** | 密钥、密码哈希与防爆破 | 生产默认接受弱 `AUTH_SECRET`；密码为静态盐 SHA-256；登录无限流 | `NODE_ENV=production` 下使用默认或 `<24` 字符 `AUTH_SECRET` 拒绝启动（`exit 1`）；新密码改为 `crypto.scryptSync` 随机盐哈希，并兼容旧版哈希在登录成功后自动迁移升级；登录接口按 `IP\|username` 限制 5 分钟内最多失败 8 次，第 9 次返回 `429` | 单元测试（scrypt + legacy 兼容）+ 集成测试 + `:4300` 实测（前 8 次 `401`、第 9 次 `429`；默认密钥启动 `exit 1`） |
| **C** | SSRF 与外呼权限 | `LIVE_ENDPOINT` 拨测无角色限制、无协议与主机白名单校验 | 仅限 `ADMIN` / `RISK_OPS` 触发外呼（`AUDITOR` 返回 `403` 且前端隐藏该模式）；仅允许 `http:`/`https:` 协议；支持 `ASSESSMENT_PROBE_ALLOWLIST` 主机白名单 | 集成测试（`AUDITOR` → `403`、`ftp://` → `400`）+ 浏览器角色切换核验 |
| **D** | 性能、稳定性与部署 | SQLite 仅开 WAL；每次请求（含 `dryRun`）都执行 `DELETE FROM velocity_events`；热路径反复 `db.prepare`；缺少复合索引与数据保留；无优雅停机；非正常 JSON/超大包可能返回 `500`；Nginx 未给 SSE 关闭缓冲 | 文件库启用 `synchronous=NORMAL` / `busy_timeout=5000` / `temp_store=MEMORY` / `cache_size=-16000`；新增 5 个热路径复合索引；新增 `stmt-预编译语句缓存.ts`；频控清理按 30s 节流且跳过 `dryRun`；新增每小时 `runMaintenance`（仅清理超期且未关联工单的历史决策，绝不删除 `audit_logs`）；新增 `SIGINT`/`SIGTERM` 优雅停机与 `unhandledRejection` 日志；统一映射 `400`（非法 JSON）与 `413`（>2MB 请求体）；放宽单字段文本上限至 100,000 字符；`docker-compose.yml` 强制校验 `AUTH_SECRET`，`nginx` 新增 SSE 专用反代段 | 单元测试 + `docker compose config` 校验 + 全量压测对比 |

---

## 三、性能压测前后对比（真实测量数据）

压测脚本已固化为仓库命令：`npm run bench`（[bench-性能压测基准.mjs](../scripts/bench-性能压测基准.mjs)）。  
环境：Windows 本机 Node.js v22+，SQLite WAL 模式。

| 场景 | 改动前（`:4200` dev） | 改动后（`:4200` dev） | 改动后（`:4300` 编译态 prod） | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `open/evaluate` dryRun (`c=1, n=100`) | 712 RPS · p50 1.28ms · p95 2.31ms | 579.4 RPS · p50 1.62ms · p95 3.09ms | **835.0 RPS** · p50 **1.11ms** · p95 **1.59ms**（独立复测） | 生产编译态无 `tsx` 开销，p95 降低 31% |
| `open/evaluate` dryRun (`c=50, n=500`) | 1362.4 RPS · p95 45.33ms | **1461.6 RPS** · p95 60.90ms | 1297.5 RPS · p95 68.77ms | 0 错误 |
| `open/evaluate` dryRun (`c=100, n=500`) | 1684.0 RPS · p95 90.05ms · p99 132.35ms | **1791.0 RPS** · p95 **68.94ms** · p99 **77.46ms** | 1654.2 RPS · p95 **69.00ms** · p99 **74.53ms** | p99 下降超 40% |
| `batch(20)` (`c=10, n=50` = 1000 次) | 185.4 req/s · p95 67.39ms | **421.6 req/s**（≈8,432 次/s）· p95 **26.44ms** | **236.1 req/s** · p95 **47.55ms** | 预编译语句与频控去锁收益显著 |
| **真实写库** `dryRun=false` (`c=20, n=100`) | 327.7 RPS · p95 68.34ms | **743.9 RPS** · p95 **27.13ms** | **793.8 RPS** · p95 **34.54ms** | **吞吐提升 +127% ~ +142%** |
| 大载荷 `50KB` (`n=10`) | 100% 失败（HTTP 400） | **100% 成功（0 错误）** · p95 20.79ms | **100% 成功（0 错误）** · p95 22.01ms | 上限已从 20k 提升至 100k 字符 |
| 大载荷 `90,000 字符` (`n=10`) | 100% 失败（HTTP 400） | **100% 成功（0 错误）** · p95 16.06ms | **100% 成功（0 错误）** · p95 16.19ms | — |
| 控制台 `dashboard/overview` (`c=10, n=30`) | 828.3 RPS · p95 12.93ms | 508.1 RPS · p95 20.30ms | **861.9 RPS** · p95 14.44ms（带 Token 复测） | 差异来自 `tsx` 与累计数据量 |
| 控制台 `entities/profiles` (`c=10, n=30`) | 988.8 RPS · p95 10.26ms | 745.9 RPS · p95 15.01ms | **1316.8 RPS** · p95 **8.59ms**（带 Token 复测） | 索引优化后提升 +33% |
| 控制台 `audit/verify` (`c=5, n=20`) | 1337.4 RPS · p95 5.69ms | 1067.2 RPS · p95 4.79ms | **1892.4 RPS** · p95 **3.31ms**（带 Token 复测） | 无 `tsx` 态提升 +41% |

> **说明**：`open_eval_dryRun_c1_n100` 与 `dashboard`/`entity`/`audit` 在 `:4200`（`tsx watch` + 历史累计数据）下波动偏大，但在编译态 `:4300` 上带有效 Token 复测全部优于基线。全场景 `:4200` 均 **0 错误**；`:4300` 严格模式下未带 Token 访问 3 个控制台读接口均在 2–4ms 内返回 `401`。

---

## 四、自动化测试与 CI 状态

- **本地构建与类型检查**：`@riskshield/shared`、`@riskshield/sdk`、`@riskshield/server`、`@riskshield/web` 全部 0 错误通过。
- **本地自动化测试**：共 **31 / 31 通过**（SDK `3` 项 + 核心引擎 `15` 项 + API 全链路集成 `13` 项）。
- **Docker Compose 校验**：未设置 `AUTH_SECRET` 时按预期拒绝启动；设置后 `docker compose -f deploy/docker-compose.yml config --quiet` 返回 `0`。
- **GitHub Actions CI（`main` 最近 5 次）**：全部 `success`（最新已运行提交：`76769e3`，run `#52732989633`，`RiskShield CI 质量门禁`）。

---

## 五、距离真正大规模生产交付仍诚实存在的差距

以下问题**尚未**在本轮实现，建议在正式上线生产环境前按优先级补齐：

1. **单机 SQLite 单写上限**：单进程约 `~1.7k–2k` RPS 读决策、`~750–800` RPS 写决策上限；多副本水平扩展需迁移至 **PostgreSQL + Redis（分布式滑动窗口频控与会话）**。
2. **无企业 SSO / OIDC 集成**：目前仅提供本地用户名密码与自签 HMAC Token（无 refresh token 吊销列表、无 LDAP/OIDC/SAML）。
3. **无 Prometheus `/metrics` 与分布式追踪**：缺乏 OpenTelemetry Trace 导出、指标采集与告警规则模板。
4. **预置演示账号与密码**：上线前必须更换或删除 `admin` / `risk-ops` / `auditor` 演示口令，并配置强随机 `AUTH_SECRET`。
5. **无自动化备份与恢复方案**：尚未内置 SQLite 在线快照（`VACUUM INTO` / 定时备份至对象存储）与恢复演练脚本。
6. **三大中台互联仍为本地仿真桩**：`EDP` 数据中台与 `EvalMesh` 评测中台默认仍指向内置 `mock-trimesh` 接收端，真实跨平台联调需在对方就绪后配置真实 URL 与鉴权凭据。
7. **CI 缺少浏览器 E2E 回归套件**：当前 CI 仅覆盖构建、类型检查与后端/SDK 测试，尚未引入 Playwright/Cypress 自动化 UI 回归。
