import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// apps/server/src/config (or apps/server/dist/config) -> apps/web/dist
const DEFAULT_WEB_DIST_DIR = path.resolve(__dirname, '../../../web/dist');

export interface ServerEnv {
  port: number;
  host: string;
  nodeEnv: string;
  dbPath: string;
  authSecret: string;
  demoAuth: boolean;
  serveWebDist: boolean;
  webDistDir: string;
  metricsToken: string;
  logFormat: 'pretty' | 'json';
  decisionRetentionDays: number;
  probeAllowlist: string[];
  corsOrigin: string;
  edpBaseUrl: string;
  edpBearerToken: string;
  evalMeshBaseUrl: string;
  evalMeshApiKey: string;
}

export function loadEnv(): ServerEnv {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const demoAuth = process.env.DEMO_AUTH ? process.env.DEMO_AUTH === 'true' : nodeEnv !== 'production';
  const serveWebDist = process.env.SERVE_WEB_DIST ? process.env.SERVE_WEB_DIST === 'true' : nodeEnv === 'production';
  const rawAllowlist = process.env.ASSESSMENT_PROBE_ALLOWLIST ?? '';
  const probeAllowlist = rawAllowlist
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? 4200),
    host: process.env.HOST ?? '0.0.0.0',
    nodeEnv,
    dbPath: process.env.DB_PATH ?? './data/riskshield.db',
    authSecret: process.env.AUTH_SECRET ?? 'riskshield-dev-secret-change-in-prod',
    demoAuth,
    serveWebDist,
    webDistDir: process.env.WEB_DIST_DIR ? path.resolve(process.env.WEB_DIST_DIR) : DEFAULT_WEB_DIST_DIR,
    metricsToken: process.env.METRICS_TOKEN ?? '',
    logFormat: process.env.LOG_FORMAT === 'json' ? 'json' : 'pretty',
    decisionRetentionDays: Number(process.env.DECISION_RETENTION_DAYS ?? 30),
    probeAllowlist,
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
    edpBaseUrl: process.env.EDP_BASE_URL ?? 'http://localhost:5174',
    edpBearerToken: process.env.EDP_BEARER_TOKEN ?? '',
    evalMeshBaseUrl: process.env.EVALMESH_BASE_URL ?? 'http://localhost:4100',
    evalMeshApiKey: process.env.EVALMESH_API_KEY ?? '',
  };
}
