export interface ServerEnv {
  port: number;
  host: string;
  nodeEnv: string;
  dbPath: string;
  authSecret: string;
  corsOrigin: string;
  edpBaseUrl: string;
  edpBearerToken: string;
  evalMeshBaseUrl: string;
  evalMeshApiKey: string;
}

export function loadEnv(): ServerEnv {
  return {
    port: Number(process.env.PORT ?? 4200),
    host: process.env.HOST ?? '0.0.0.0',
    nodeEnv: process.env.NODE_ENV ?? 'development',
    dbPath: process.env.DB_PATH ?? './data/riskshield.db',
    authSecret: process.env.AUTH_SECRET ?? 'riskshield-dev-secret-change-in-prod',
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
    edpBaseUrl: process.env.EDP_BASE_URL ?? 'http://localhost:5174',
    edpBearerToken: process.env.EDP_BEARER_TOKEN ?? '',
    evalMeshBaseUrl: process.env.EVALMESH_BASE_URL ?? 'http://localhost:4100',
    evalMeshApiKey: process.env.EVALMESH_API_KEY ?? '',
  };
}
