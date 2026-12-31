import type {
  ApiResponse,
  AuditLogEntry,
  AuthUser,
  ConnectorProbeResult,
  CustomGuardrailRule,
  DashboardOverview,
  EdpThreatSyncResult,
  EntityRiskProfile,
  PolicyReplayReport,
  PolicySnapshot,
  RegisteredApp,
  RiskDecisionRecord,
  RiskEvaluateRequest,
  RiskEvaluateResult,
  RiskIncident,
  RiskPolicy,
  RiskRule,
  SecurityAssessmentRun,
  SecurityAssessmentSuite,
  TriMeshConnector,
  TriMeshEvent,
  UserAccountSummary,
  UserRole,
  VelocityPolicy,
  WatchlistEntry,
} from '@riskshield/shared';

let authToken: string | null = localStorage.getItem('rs_token');

export function getAuthToken(): string | null {
  return authToken;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
  if (token) localStorage.setItem('rs_token', token);
  else localStorage.removeItem('rs_token');
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(path, { ...init, headers });
  const body = (await res.json()) as ApiResponse<T>;
  if (res.status === 401 && path !== '/api/v1/auth/login' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('rs:unauthorized'));
  }
  if (!res.ok || !body.success) {
    throw new Error(body.error?.message ?? `请求失败 (${res.status})`);
  }
  return body.data as T;
}

export const api = {
  // 鉴权与身份
  login: (username: string, password: string) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => apiFetch<{ loggedOut: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ changed: boolean; token: string; user: AuthUser }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  listUsers: () => apiFetch<UserAccountSummary[]>('/api/v1/auth/users'),
  createUser: (payload: { username: string; displayName: string; password: string; role: UserRole }) =>
    apiFetch<UserAccountSummary>('/api/v1/auth/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUserRole: (id: string, payload: { role?: UserRole; revokeSessions?: boolean }) =>
    apiFetch<UserAccountSummary>(`/api/v1/auth/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getMe: () => apiFetch<{ user: AuthUser }>('/api/v1/auth/me'),

  // 安全态势大屏
  getOverview: () => apiFetch<DashboardOverview>('/api/v1/dashboard/overview'),

  // 接入应用管理
  listApps: () => apiFetch<RegisteredApp[]>('/api/v1/apps'),
  createApp: (payload: Record<string, unknown>) =>
    apiFetch<RegisteredApp>('/api/v1/apps', { method: 'POST', body: JSON.stringify(payload) }),
  updateApp: (id: string, payload: Record<string, unknown>) =>
    apiFetch<RegisteredApp>(`/api/v1/apps/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  rotateAppKey: (id: string) =>
    apiFetch<RegisteredApp>(`/api/v1/apps/${id}/rotate-key`, { method: 'POST' }),

  // 风控策略与规则
  listPolicies: () => apiFetch<RiskPolicy[]>('/api/v1/policies'),
  createPolicy: (payload: Record<string, unknown>) =>
    apiFetch<RiskPolicy>('/api/v1/policies', { method: 'POST', body: JSON.stringify(payload) }),
  updatePolicy: (id: string, payload: Record<string, unknown>) =>
    apiFetch<RiskPolicy>(`/api/v1/policies/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createRule: (policyId: string, payload: Record<string, unknown>) =>
    apiFetch<RiskRule>(`/api/v1/policies/${policyId}/rules`, { method: 'POST', body: JSON.stringify(payload) }),
  updateRule: (ruleId: string, payload: Record<string, unknown>) =>
    apiFetch<RiskRule>(`/api/v1/policies/rules/${ruleId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteRule: (ruleId: string) =>
    apiFetch<{ deleted: boolean }>(`/api/v1/policies/rules/${ruleId}`, { method: 'DELETE' }),

  // 自定义可热配内容安全护栏
  listGuardrails: () => apiFetch<CustomGuardrailRule[]>('/api/v1/guardrails'),
  createGuardrail: (payload: Record<string, unknown>) =>
    apiFetch<CustomGuardrailRule>('/api/v1/guardrails', { method: 'POST', body: JSON.stringify(payload) }),
  updateGuardrail: (id: string, payload: Record<string, unknown>) =>
    apiFetch<CustomGuardrailRule>(`/api/v1/guardrails/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteGuardrail: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/v1/guardrails/${id}`, { method: 'DELETE' }),
  listVelocity: () => apiFetch<VelocityPolicy[]>('/api/v1/policies/velocity/list'),
  toggleVelocity: (id: string) =>
    apiFetch<{ id: string; enabled: boolean }>(`/api/v1/policies/velocity/${id}/toggle`, { method: 'PATCH' }),
  listPolicySnapshots: (policyId: string) =>
    apiFetch<PolicySnapshot[]>(`/api/v1/policies/${policyId}/snapshots`),
  rollbackPolicy: (policyId: string, targetVersion: number, reason: string) =>
    apiFetch<PolicySnapshot>(`/api/v1/policies/${policyId}/rollback`, {
      method: 'POST',
      body: JSON.stringify({ targetVersion, reason }),
    }),
  replayPolicy: (policyId: string, payload: Record<string, unknown>) =>
    apiFetch<PolicyReplayReport>(`/api/v1/policies/${policyId}/replay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // 实体 360° 风险画像
  listEntityProfiles: (entityType?: string) =>
    apiFetch<EntityRiskProfile[]>(
      `/api/v1/entities/profiles${entityType ? `?entityType=${encodeURIComponent(entityType)}` : ''}`
    ),
  getEntityTimeline: (entityType: string, entityValue: string) =>
    apiFetch<{
      entityType: string;
      entityValue: string;
      decisions: Array<{
        id: string;
        appCode: string;
        scene: string;
        action: string;
        riskScore: number;
        riskLevel: string;
        payloadPreview: string;
        createdAt: string;
      }>;
      incidents: Array<{
        id: string;
        incidentNo: string;
        severity: string;
        status: string;
        title: string;
        riskScore: number;
        createdAt: string;
      }>;
    }>(`/api/v1/entities/${encodeURIComponent(entityType)}/${encodeURIComponent(entityValue)}/timeline`),

  // 黑白灰名单
  listWatchlists: (listType?: string) =>
    apiFetch<WatchlistEntry[]>(`/api/v1/watchlists${listType ? `?listType=${encodeURIComponent(listType)}` : ''}`),
  createWatchlist: (payload: Record<string, unknown>) =>
    apiFetch<WatchlistEntry>('/api/v1/watchlists', { method: 'POST', body: JSON.stringify(payload) }),
  toggleWatchlist: (id: string) =>
    apiFetch<WatchlistEntry>(`/api/v1/watchlists/${id}/toggle`, { method: 'PATCH' }),
  deleteWatchlist: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/v1/watchlists/${id}`, { method: 'DELETE' }),

  // 实时风控决策与沙箱
  evaluateDecision: (payload: RiskEvaluateRequest) =>
    apiFetch<RiskEvaluateResult>('/api/v1/decisions/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  listDecisions: (params: number | { limit?: number; q?: string; action?: string; scene?: string } = 40) => {
    const query = new URLSearchParams();
    if (typeof params === 'number') {
      query.set('limit', String(params));
    } else {
      query.set('limit', String(params.limit ?? 40));
      if (params.q) query.set('q', params.q);
      if (params.action) query.set('action', params.action);
      if (params.scene) query.set('scene', params.scene);
    }
    return apiFetch<RiskDecisionRecord[]>(`/api/v1/decisions?${query.toString()}`);
  },
  getDecision: (id: string) => apiFetch<RiskDecisionRecord>(`/api/v1/decisions/${encodeURIComponent(id)}`),

  // 风险工单处置
  listIncidents: (status?: string) =>
    apiFetch<RiskIncident[]>(`/api/v1/incidents${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  updateIncident: (id: string, payload: Record<string, unknown>) =>
    apiFetch<RiskIncident>(`/api/v1/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // 三大中台联动
  listConnectors: () => apiFetch<TriMeshConnector[]>('/api/v1/trimesh/connectors'),
  updateConnector: (id: string, payload: Record<string, unknown>) =>
    apiFetch<TriMeshConnector>(`/api/v1/trimesh/connectors/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  listMeshEvents: () => apiFetch<TriMeshEvent[]>('/api/v1/trimesh/events'),
  retryMeshEvent: (id: string) =>
    apiFetch<{ event: TriMeshEvent }>(`/api/v1/trimesh/events/${id}/retry`, { method: 'POST' }),
  syncEdpSnapshot: () =>
    apiFetch<{ eventId: string; delivery: { ok: boolean }; manifest: Record<string, unknown> }>(
      '/api/v1/trimesh/sync-edp-snapshot',
      { method: 'POST' }
    ),
  probeConnector: (id: string) =>
    apiFetch<ConnectorProbeResult>(`/api/v1/trimesh/connectors/${id}/probe`, { method: 'POST' }),
  pullEdpThreats: (sourceUrl?: string) =>
    apiFetch<EdpThreatSyncResult>('/api/v1/trimesh/pull-edp-threats', {
      method: 'POST',
      body: JSON.stringify(sourceUrl ? { sourceUrl } : {}),
    }),
  getEdpPreview: () =>
    apiFetch<{ manifest: Record<string, unknown>; csvPreview: string }>('/api/v1/trimesh/edp-preview'),
  listMockInbox: () =>
    apiFetch<Array<{ id: string; platform: string; eventType: string; payload: Record<string, unknown>; receivedAt: string }>>(
      '/api/v1/trimesh/mock-inbox'
    ),

  // 合规审计链
  listAuditLogs: (limit = 80) => apiFetch<AuditLogEntry[]>(`/api/v1/audit?limit=${limit}`),
  verifyAuditChain: () =>
    apiFetch<{ valid: boolean; totalChecked: number; brokenAtSeq: number | null; reason?: string }>(
      '/api/v1/audit/verify'
    ),

  // 全类型通用安全评测中枢
  listAssessmentSuites: () => apiFetch<SecurityAssessmentSuite[]>('/api/v1/assessments/suites'),
  createAssessmentSuite: (payload: Record<string, unknown>) =>
    apiFetch<SecurityAssessmentSuite>('/api/v1/assessments/suites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runAssessment: (payload: {
    appCode: string;
    mode?: 'POLICY_ENGINE' | 'LIVE_ENDPOINT';
    targetEndpointUrl?: string;
    suiteIds: string[];
    syncToTriMesh: boolean;
  }) =>
    apiFetch<SecurityAssessmentRun>('/api/v1/assessments/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listAssessmentRuns: (limit = 20) => apiFetch<SecurityAssessmentRun[]>(`/api/v1/assessments/runs?limit=${limit}`),
};
