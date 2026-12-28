import { loadEnv } from './config/env-环境配置.js';
import { createDatabase } from './db/database-数据库与表结构.js';
import { seedDatabase } from './db/seed-演示与预置数据.js';
import { createApp } from './app-应用装配实例.js';

const env = loadEnv();
const db = createDatabase(env.dbPath);
seedDatabase(db, env.port);

const app = createApp(db, env);

app.listen(env.port, env.host, () => {
  console.log(`[RiskShield-盾脉安全风控中台] 服务已启动: http://localhost:${env.port}`);
  console.log(`[RiskShield] 健康检查: http://localhost:${env.port}/api/v1/health`);
  console.log(`[RiskShield] EDP 分区清单导出: http://localhost:${env.port}/api/v1/open/export/edp-manifest`);
});
