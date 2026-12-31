import { loadEnv } from './config/env-环境配置.js';
import { createDatabase } from './db/database-数据库与表结构.js';
import { seedDatabase } from './db/seed-演示与预置数据.js';
import { createApp } from './app-应用装配实例.js';
import { startMaintenanceScheduler } from './engine/maintenance-数据保留与运维任务.js';

const env = loadEnv();

if (
  env.nodeEnv === 'production' &&
  (env.authSecret === 'riskshield-dev-secret-change-in-prod' || env.authSecret.length < 24)
) {
  console.error(
    '[RiskShield-安全阻断] 生产环境 (NODE_ENV=production) 必须配置强随机 AUTH_SECRET（长度至少 24 字符），严禁使用默认开发密钥启动！'
  );
  process.exit(1);
}

process.on('unhandledRejection', (reason) => {
  console.error('[RiskShield-未捕获Promise异常]', reason);
});

const db = createDatabase(env.dbPath);
seedDatabase(db, env.port);
const maintenanceTimer = startMaintenanceScheduler(db, env);

const app = createApp(db, env);

const server = app.listen(env.port, env.host, () => {
  console.log(`[RiskShield-盾脉安全风控中台] 服务已启动: http://localhost:${env.port} (demoAuth=${env.demoAuth})`);
  console.log(`[RiskShield] 健康检查: http://localhost:${env.port}/api/v1/health`);
  console.log(`[RiskShield] EDP 分区清单导出: http://localhost:${env.port}/api/v1/open/export/edp-manifest`);
});

let shuttingDown = false;
function gracefulShutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[RiskShield] 收到 ${signal}，正在优雅停机...`);
  clearInterval(maintenanceTimer);

  const forceTimer = setTimeout(() => {
    console.error('[RiskShield] 优雅停机超时 (5s)，强制退出');
    process.exit(1);
  }, 5000);
  forceTimer.unref();

  server.close(() => {
    try {
      db.close();
    } catch (err) {
      console.error('[RiskShield] 关闭数据库失败:', err);
    }
    console.log('[RiskShield] 服务已安全退出');
    process.exit(0);
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
