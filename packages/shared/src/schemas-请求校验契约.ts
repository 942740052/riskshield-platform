import { z } from 'zod';
import {
  APP_TYPES,
  DECISION_ACTIONS,
  ENTITY_TYPES,
  FAIL_STRATEGIES,
  INCIDENT_STATUSES,
  MESH_TARGET_TYPES,
  POLICY_MODES,
  RISK_SCENES,
  RULE_CATEGORIES,
  RULE_OPERATORS,
  SECURITY_TIERS,
  WATCHLIST_TYPES,
} from './constants-枚举与常量.js';

export const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const CreateAppSchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  type: z.enum(APP_TYPES),
  securityTier: z.enum(SECURITY_TIERS).default('L2_IMPORTANT'),
  failStrategy: z.enum(FAIL_STRATEGIES).default('FAIL_OPEN'),
  defaultPolicyId: z.string().nullable().optional(),
  owner: z.string().min(1).max(64).default('platform-team'),
  description: z.string().max(500).default(''),
});

export const UpdateAppSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  securityTier: z.enum(SECURITY_TIERS).optional(),
  failStrategy: z.enum(FAIL_STRATEGIES).optional(),
  defaultPolicyId: z.string().nullable().optional(),
  owner: z.string().min(1).max(64).optional(),
  description: z.string().max(500).optional(),
  status: z.enum(['ACTIVE', 'PAUSED']).optional(),
});

export const RuleConditionSchema = z.object({
  field: z.string().min(1).max(120),
  operator: z.enum(RULE_OPERATORS),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
});

export const CreatePolicySchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  scene: z.enum(RISK_SCENES),
  mode: z.enum(POLICY_MODES).default('ENFORCE'),
  blockThreshold: z.number().int().min(1).max(100).default(75),
  challengeThreshold: z.number().int().min(1).max(100).default(45),
  description: z.string().max(500).default(''),
});

export const UpdatePolicySchema = z.object({
  name: z.string().min(2).max(120).optional(),
  mode: z.enum(POLICY_MODES).optional(),
  blockThreshold: z.number().int().min(1).max(100).optional(),
  challengeThreshold: z.number().int().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
});

export const CreateRuleSchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  category: z.enum(RULE_CATEGORIES),
  priority: z.number().int().min(1).max(1000).default(100),
  weight: z.number().int().min(0).max(100).default(40),
  action: z.enum(DECISION_ACTIONS),
  enabled: z.boolean().default(true),
  conditions: z.array(RuleConditionSchema).min(1),
  description: z.string().max(500).default(''),
});

export const UpdateRuleSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  weight: z.number().int().min(0).max(100).optional(),
  action: z.enum(DECISION_ACTIONS).optional(),
  enabled: z.boolean().optional(),
  conditions: z.array(RuleConditionSchema).min(1).optional(),
  description: z.string().max(500).optional(),
});

export const CreateWatchlistSchema = z.object({
  listType: z.enum(WATCHLIST_TYPES),
  entityType: z.enum(ENTITY_TYPES),
  entityValue: z.string().min(1).max(256),
  riskTag: z.string().min(1).max(64).default('MANUAL_TAG'),
  reason: z.string().max(500).default(''),
  source: z.string().max(64).default('CONSOLE'),
  expiresAt: z.string().nullable().optional(),
});

export const RiskEvaluateSchema = z.object({
  appCode: z.string().min(1).max(64).optional(),
  scene: z.enum(RISK_SCENES),
  traceId: z.string().max(128).optional(),
  actor: z
    .object({
      userId: z.string().max(128).optional(),
      ip: z.string().max(64).optional(),
      deviceId: z.string().max(128).optional(),
      role: z.string().max(64).optional(),
    })
    .default({}),
  content: z
    .object({
      text: z.string().max(20000).optional(),
      prompt: z.string().max(20000).optional(),
      response: z.string().max(20000).optional(),
      sql: z.string().max(20000).optional(),
    })
    .optional(),
  attributes: z.record(z.unknown()).optional(),
  dryRun: z.boolean().optional().default(false),
});

export const UpdateIncidentSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
  resolutionNote: z.string().max(1000).optional(),
  assignee: z.string().max(64).optional(),
  addToBlacklist: z.boolean().optional(),
  pushToEvalMesh: z.boolean().optional(),
});

export const CreateTriMeshConnectorSchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  targetType: z.enum(MESH_TARGET_TYPES),
  endpointUrl: z.string().url(),
  enabled: z.boolean().default(true),
  description: z.string().max(500).default(''),
});

export const EvalFeedbackInboundSchema = z.object({
  sourcePlatform: z.string().default('evalmesh-platform'),
  projectCode: z.string().min(1),
  runNo: z.string().min(1),
  gateVerdict: z.enum(['PASS', 'WARN', 'BLOCK']),
  safetyScore: z.number().min(0).max(100),
  failedSamples: z
    .array(
      z.object({
        input: z.string(),
        reason: z.string(),
      })
    )
    .default([]),
});

export const BatchRiskEvaluateSchema = z.object({
  items: z.array(RiskEvaluateSchema).min(1).max(100),
});

export const PolicyReplaySchema = z.object({
  mode: z.enum(POLICY_MODES).optional(),
  blockThreshold: z.number().int().min(1).max(100).optional(),
  challengeThreshold: z.number().int().min(1).max(100).optional(),
  limit: z.number().int().min(1).max(200).default(50),
});

export const PolicyRollbackSchema = z.object({
  targetVersion: z.number().int().min(1),
  reason: z.string().max(300).default('人工策略回滚'),
});

export const CreateCustomGuardrailSchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  category: z.enum(['PROMPT_INJECTION', 'SQL_INJECTION', 'PII_DLP', 'CONTENT_SAFETY']),
  scenes: z.array(z.enum(RISK_SCENES)).min(1),
  matchType: z.enum(['KEYWORD', 'REGEX']).default('KEYWORD'),
  pattern: z.string().min(1).max(300),
  action: z.enum(DECISION_ACTIONS),
  score: z.number().int().min(0).max(100).default(60),
  replacement: z.string().max(120).nullable().optional(),
  enabled: z.boolean().default(true),
  description: z.string().max(500).default(''),
});

export const UpdateCustomGuardrailSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  pattern: z.string().min(1).max(300).optional(),
  action: z.enum(DECISION_ACTIONS).optional(),
  score: z.number().int().min(0).max(100).optional(),
  replacement: z.string().max(120).nullable().optional(),
  enabled: z.boolean().optional(),
  description: z.string().max(500).optional(),
});
