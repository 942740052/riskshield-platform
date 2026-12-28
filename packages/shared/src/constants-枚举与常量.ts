export const APP_TYPES = [
  'AI_AGENT',
  'BUSINESS_API',
  'DATA_PLATFORM',
  'EVAL_PLATFORM',
  'GENERAL_WEB',
] as const;
export type AppType = (typeof APP_TYPES)[number];

export const RISK_SCENES = [
  'LLM_INPUT',
  'LLM_OUTPUT',
  'SQL_QUERY',
  'TRANSACTION',
  'AUTH_LOGIN',
  'API_INGRESS',
  'DATA_EXPORT',
] as const;
export type RiskScene = (typeof RISK_SCENES)[number];

export const DECISION_ACTIONS = [
  'ALLOW',
  'SANITIZE',
  'CHALLENGE',
  'RATE_LIMIT',
  'BLOCK',
] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

export const RISK_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const POLICY_MODES = ['ENFORCE', 'SHADOW', 'DISABLED'] as const;
export type PolicyMode = (typeof POLICY_MODES)[number];

export const RULE_CATEGORIES = [
  'PROMPT_INJECTION',
  'SQL_INJECTION',
  'PII_DLP',
  'CONTENT_SAFETY',
  'VELOCITY',
  'TRANSACTION_FRAUD',
  'ACCESS_CONTROL',
  'CUSTOM_EXPRESSION',
] as const;
export type RuleCategory = (typeof RULE_CATEGORIES)[number];

export const RULE_OPERATORS = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'in',
  'contains',
  'regex',
] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];

export const WATCHLIST_TYPES = ['BLACKLIST', 'WHITELIST', 'GRAYLIST'] as const;
export type WatchlistType = (typeof WATCHLIST_TYPES)[number];

export const ENTITY_TYPES = [
  'USER_ID',
  'IP',
  'DEVICE_ID',
  'API_KEY',
  'KEYWORD',
  'SQL_PATTERN',
  'DOMAIN',
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const INCIDENT_STATUSES = [
  'OPEN',
  'INVESTIGATING',
  'MITIGATED',
  'FALSE_POSITIVE',
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const FAIL_STRATEGIES = ['FAIL_OPEN', 'FAIL_CLOSE'] as const;
export type FailStrategy = (typeof FAIL_STRATEGIES)[number];

export const SECURITY_TIERS = ['L1_CORE', 'L2_IMPORTANT', 'L3_STANDARD'] as const;
export type SecurityTier = (typeof SECURITY_TIERS)[number];

export const USER_ROLES = ['ADMIN', 'RISK_OPS', 'AUDITOR'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MESH_TARGET_TYPES = ['DATA_PLATFORM_EDP', 'EVAL_PLATFORM_EVALMESH', 'WEBHOOK'] as const;
export type MeshTargetType = (typeof MESH_TARGET_TYPES)[number];

export const ACTION_SEVERITY_ORDER: Record<DecisionAction, number> = {
  ALLOW: 0,
  SANITIZE: 1,
  RATE_LIMIT: 2,
  CHALLENGE: 3,
  BLOCK: 4,
};

export function riskLevelFromScore(score: number): RiskLevel {
  if (score >= 80) return 'CRITICAL';
  if (score >= 55) return 'HIGH';
  if (score >= 25) return 'MEDIUM';
  return 'LOW';
}
