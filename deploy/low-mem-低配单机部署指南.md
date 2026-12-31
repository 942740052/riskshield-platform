# RiskShield 低配云服务器（1C1G / 1C2G 阿里云 ECS）免 Docker 单进程部署指南

当云服务器内存紧张（例如 1GB / 2GB 阿里云 ECS）时，**不建议运行 Docker Daemon + 多容器 + 独立 Nginx**（仅容器引擎与双容器基础占用就会消耗 350–550 MB 内存）。

RiskShield v4.2 原生支持 **单进程前后端一体托管模式**（`SERVE_WEB_DIST=true`）：单个 Node.js 进程同时提供全部 REST/SSE API 与静态 React 控制台，实测常驻内存仅 **~60–95 MB RSS**，可在 1C1G 机器上稳定运行。

---

## 一、构建与单进程运行（仅需 Node.js >= 22.13）

> 建议在本地开发机或 CI 完成 `npm run build` 后将仓库（含 `dist` 产物）同步到低配云主机，避免在 1G 内存机器上执行 Vite 打包。

```bash
# 1. 本地构建（前后端 + 共享契约）
npm ci
npm run build

# 2. 在云主机生成强随机 AUTH_SECRET 并写入 .env（严禁使用默认开发密钥）
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. 首次启动后立刻重置 3 个预置演示账号口令（自动 scrypt 哈希并吊销旧会话）
npm run auth:rotate-passwords -- --db ./data/riskshield.db

# 4. 限内存单进程启动（API + 前端控制台同端口 :4200）
NODE_ENV=production \
SERVE_WEB_DIST=true \
DEMO_AUTH=false \
AUTH_SECRET="<上一步生成的64位十六进制密钥>" \
LOG_FORMAT=json \
PORT=4200 \
DB_PATH=/var/lib/riskshield/riskshield.db \
node --max-old-space-size=192 apps/server/dist/index-服务启动入口.js
```

启动后直接访问 `http://<服务器IP>:4200/` 即可进入登录页与完整控制台，`/api/v1/health` 与 `/api/v1/metrics`（Prometheus 指标）同步就绪。

---

## 二、systemd 守护进程模板（`/etc/systemd/system/riskshield.service`）

```ini
[Unit]
Description=RiskShield Security & Risk Control Middle Platform
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/riskshield-platform
EnvironmentFile=/opt/riskshield-platform/.env
ExecStart=/usr/bin/node --max-old-space-size=192 apps/server/dist/index-服务启动入口.js
Restart=always
RestartSec=3
MemoryMax=256M

[Install]
WantedBy=multi-user.target
```

---

## 三、每日定时在线热备（crontab，零停机）

基于 SQLite `VACUUM INTO` 实现运行中无锁热备与 SHA-256 校验，默认滚动保留最近 14 份：

```cron
0 3 * * * cd /opt/riskshield-platform && /usr/bin/node scripts/backup-sqlite-在线备份与恢复.mjs --db /var/lib/riskshield/riskshield.db --out /var/backups/riskshield --keep 14 >> /var/log/riskshield-backup.log 2>&1
```

需要恢复时执行（会自动验证 SHA-256 与 `PRAGMA integrity_check`）：

```bash
node scripts/backup-sqlite-在线备份与恢复.mjs --restore /var/backups/riskshield/riskshield-xxxx.db --db /var/lib/riskshield/riskshield.db
```

---

## 四、Prometheus 指标采集片段

```yaml
scrape_configs:
  - job_name: riskshield
    metrics_path: /api/v1/metrics
    # 如设置了 METRICS_TOKEN，请取消下方注释
    # authorization:
    #   credentials: "<your-metrics-token>"
    static_configs:
      - targets: ['127.0.0.1:4200']
```
