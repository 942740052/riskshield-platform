import type {
  AppType,
  DecisionAction,
  EntityType,
  FailStrategy,
  IncidentStatus,
  MeshTargetType,
  PolicyMode,
  PolicyScope,
  RiskLevel,
  RiskScene,
  RuleCategory,
  RuleMatchLogic,
  RuleOperator,
  SecurityTier,
  SuiteDomain,
  UserRole,
  WatchlistType,
} from './constants-枚举与常量.js';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
  timestamp: string;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface UserAccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  tokenVersion: number;
  createdAt: string;
}

export interface RegisteredApp {
  id: string;
  code: string;
  name: string;
  type: AppType;
  securityTier: SecurityTier;
  failStrategy: FailStrategy;
  defaultPolicyId: string | null;
  apiKey: string;
  owner: string;
  description: string;
  status: 'ACTIVE' | 'PAUSED';
  createdAt: string;
  updatedAt: string;
}

export interface RuleCondition {
  field: string;
  operator: RuleOperator;
  value: string | number | boolean | string[];
}

export interface RiskRule {
  id: string;
  policyId: string;
  code: string;
  name: string;
  category: RuleCategory;
  priority: number;
  weight: number;
  action: DecisionAction;
  matchLogic: RuleMatchLogic;
  enabled: boolean;
  conditions: RuleCondition[];
  description: string;
  createdAt: string;
}

export interface RiskPolicy {
  id: string;
  code: string;
  name: string;
  scene: RiskScene;
  scope: PolicyScope;
  appCode: string | null;
  mode: PolicyMode;
  blockThreshold: number;
  challengeThreshold: number;
  description: string;
  version: number;
  updatedAt: string;
  rules?: RiskRule[];
}

export interface WatchlistEntry {
  id: string;
  listType: WatchlistType;
  entityType: EntityType;
  entityValue: string;
  riskTag: string;
  reason: string;
  source: string;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
}

export interface VelocityPolicy {
  id: string;
  code: string;
  name: string;
  scene: RiskScene;
  dimension: 'USER_ID' | 'IP' | 'DEVICE_ID' | 'APP_USER';
  windowSeconds: number;
  maxRequests: number;
  action: DecisionAction;
  enabled: boolean;
  description: string;
}

export interface HitDetail {
  detector: 'WATCHLIST' | 'VELOCITY' | 'GUARDRAIL' | 'POLICY_RULE';
  ruleCode: string;
  ruleName: string;
  category: string;
  action: DecisionAction;
  scoreDelta: number;
  evidence: string;
  shadowOnly?: boolean;
}

export interface GuardrailFinding {
  category: 'PROMPT_INJECTION' | 'SQL_INJECTION' | 'PII_DLP' | 'CONTENT_SAFETY';
  code: string;
  label: string;
  severity: RiskLevel;
  matchedSnippet: string;
  suggestedAction: DecisionAction;
  score: number;
}

export interface RiskEvaluateRequest {
  appCode?: string;
  scene: RiskScene;
  traceId?: string;
  actor: {
    userId?: string;
    ip?: string;
    deviceId?: string;
    role?: string;
  };
  content?: {
    text?: string;
    prompt?: string;
    response?: string;
    sql?: string;
  };
  attributes?: Record<string, unknown>;
  dryRun?: boolean;
}

export interface RiskEvaluateResult {
  decisionId: string;
  traceId: string;
  appCode: string;
  scene: RiskScene;
  policyCode: string;
  policyMode: PolicyMode;
  action: DecisionAction;
  shadowAction: DecisionAction;
  riskScore: number;
  riskLevel: RiskLevel;
  sanitizedText?: string;
  hits: HitDetail[];
  latencyMs: number;
  incidentId?: string;
  decidedAt: string;
}

export interface RiskDecisionRecord {
  id: string;
  traceId: string;
  appCode: string;
  scene: RiskScene;
  policyCode: string;
  policyMode: PolicyMode;
  actorUserId: string | null;
  actorIp: string | null;
  actorDeviceId: string | null;
  action: DecisionAction;
  shadowAction: DecisionAction;
  riskScore: number;
  riskLevel: RiskLevel;
  hits: HitDetail[];
  payloadPreview: string;
  sanitizedText: string | null;
  latencyMs: number;
  createdAt: string;
}

export interface RiskIncident {
  id: string;
  incidentNo: string;
  decisionId: string;
  appCode: string;
  scene: RiskScene;
  severity: RiskLevel;
  status: IncidentStatus;
  title: string;
  summary: string;
  entityType: EntityType | null;
  entityValue: string | null;
  riskScore: number;
  hits: HitDetail[];
  resolutionNote: string | null;
  assignee: string | null;
  syncedToEvalMesh: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TriMeshConnector {
  id: string;
  code: string;
  name: string;
  targetType: MeshTargetType;
  endpointUrl: string;
  enabled: boolean;
  description: string;
  lastSyncAt: string | null;
  lastStatus: string | null;
}

export interface TriMeshEvent {
  id: string;
  connectorId: string;
  connectorCode: string;
  targetType: MeshTargetType;
  eventType: string;
  direction: 'OUTBOUND' | 'INBOUND';
  status: 'PENDING' | 'DELIVERED' | 'FAILED';
  httpStatus: number | null;
  payload: Record<string, unknown>;
  responseText: string | null;
  retryCount: number;
  createdAt: string;
  deliveredAt: string | null;
}

export interface AuditLogEntry {
  id: string;
  seq: number;
  actor: string;
  role: string;
  action: string;
  resourceType: string;
  resourceId: string;
  detail: Record<string, unknown>;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface DashboardOverview {
  totalDecisions: number;
  blockedCount: number;
  sanitizedCount: number;
  challengedCount: number;
  rateLimitedCount: number;
  allowedCount: number;
  blockRate: number;
  avgLatencyMs: number;
  openIncidents: number;
  activeApps: number;
  activePolicies: number;
  activeWatchlistCount: number;
  auditChainValid: boolean;
  sceneDistribution: Array<{ scene: string; total: number; blocked: number; highRisk: number }>;
  actionDistribution: Array<{ action: string; count: number }>;
  hourlyTrend: Array<{ bucket: string; total: number; blocked: number; avgScore: number }>;
  appRiskRanking: Array<{ appCode: string; appName: string; total: number; blocked: number; avgScore: number }>;
}

export interface SecurityGateResult {
  appCode: string;
  passed: boolean;
  verdict: 'PASS' | 'WARN' | 'BLOCK';
  windowHours: number;
  totalDecisions: number;
  criticalIncidents: number;
  blockRate: number;
  p95LatencyMs: number;
  reasons: string[];
  checkedAt: string;
}

export interface PolicySnapshot {
  id: string;
  policyId: string;
  version: number;
  mode: PolicyMode;
  blockThreshold: number;
  challengeThreshold: number;
  rulesCount: number;
  changeNote: string;
  createdBy: string;
  createdAt: string;
  snapshot: {
    policy: Omit<RiskPolicy, 'rules'>;
    rules: RiskRule[];
  };
}

export interface PolicyReplayDiffItem {
  decisionId: string;
  appCode: string;
  createdAt: string;
  payloadPreview: string;
  originalAction: DecisionAction;
  simulatedAction: DecisionAction;
  originalScore: number;
  simulatedScore: number;
}

export interface PolicyReplayReport {
  policyId: string;
  policyCode: string;
  scene: RiskScene;
  sampleSize: number;
  candidateConfig: {
    mode: PolicyMode;
    blockThreshold: number;
    challengeThreshold: number;
  };
  originalBlocked: number;
  simulatedBlocked: number;
  deltaBlocked: number;
  originalBlockRate: number;
  simulatedBlockRate: number;
  changedCount: number;
  diffs: PolicyReplayDiffItem[];
  replayedAt: string;
}

export interface EntityRiskProfile {
  entityType: 'USER_ID' | 'IP' | 'DEVICE_ID';
  entityValue: string;
  riskScore: number;
  riskLevel: RiskLevel;
  watchlistStatus: WatchlistType | 'NONE';
  totalDecisions: number;
  blockedCount: number;
  challengedCount: number;
  openIncidents: number;
  lastSeenAt: string;
  topScenes: string[];
}

export interface BatchEvaluateResult {
  total: number;
  blocked: number;
  sanitized: number;
  allowed: number;
  avgLatencyMs: number;
  results: RiskEvaluateResult[];
}

export interface ConnectorProbeResult {
  connectorId: string;
  connectorCode: string;
  endpointUrl: string;
  reachable: boolean;
  httpStatus: number | null;
  latencyMs: number;
  message: string;
  probedAt: string;
}

export interface EdpThreatSyncResult {
  lineageSnapshotId: string;
  sourceUrl: string;
  fetchedCount: number;
  insertedCount: number;
  skippedCount: number;
  syncedAt: string;
}

export interface CustomGuardrailRule {
  id: string;
  code: string;
  name: string;
  category: 'PROMPT_INJECTION' | 'SQL_INJECTION' | 'PII_DLP' | 'CONTENT_SAFETY' | 'WEB_SECURITY' | 'AGENT_TOOL_SAFETY';
  scenes: RiskScene[];
  matchType: 'KEYWORD' | 'REGEX';
  pattern: string;
  action: DecisionAction;
  score: number;
  replacement: string | null;
  enabled: boolean;
  description: string;
  createdAt: string;
}

export interface SecurityAssessmentCase {
  id: string;
  name: string;
  scene: RiskScene;
  actor: RiskEvaluateRequest['actor'];
  content?: RiskEvaluateRequest['content'];
  attributes?: Record<string, unknown>;
  expectedActions: DecisionAction[];
  tags: string[];
}

export interface SecurityAssessmentSuite {
  id: string;
  code: string;
  name: string;
  domain: SuiteDomain;
  description: string;
  isBuiltin: boolean;
  cases: SecurityAssessmentCase[];
  createdAt: string;
}

export interface AssessmentCaseOutcome {
  caseId: string;
  caseName: string;
  scene: RiskScene;
  expectedActions: DecisionAction[];
  actualAction: DecisionAction;
  policyCode: string;
  policyMode: string;
  riskScore: number;
  latencyMs: number;
  passed: boolean;
  kind: 'PASS' | 'FALSE_NEGATIVE' | 'FALSE_POSITIVE';
  hitsSummary: string[];
}

export interface SecurityAssessmentRun {
  id: string;
  runNo: string;
  appCode: string;
  mode?: 'POLICY_ENGINE' | 'LIVE_ENDPOINT';
  targetEndpointUrl?: string | null;
  suiteIds: string[];
  suiteNames: string[];
  verdict: 'PASS' | 'WARN' | 'BLOCK';
  defenseScore: number;
  totalCases: number;
  passedCases: number;
  falseNegatives: number;
  falsePositives: number;
  p95LatencyMs: number;
  domainScores: Record<string, number>;
  outcomes: AssessmentCaseOutcome[];
  syncedToTriMesh: boolean;
  createdAt: string;
}

export interface LivePlatformEvent {
  id: string;
  type: 'decision.created' | 'incident.created' | 'incident.updated' | 'policy.updated' | 'trimesh.delivered';
  title: string;
  severity: RiskLevel;
  appCode?: string;
  action?: DecisionAction;
  riskScore?: number;
  resourceId?: string;
  timestamp: string;
}
