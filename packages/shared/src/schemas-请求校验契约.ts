import { z } from 'zod';
import {
  APP_TYPES,
  DECISION_ACTIONS,
  ENTITY_TYPES,
  FAIL_STRATEGIES,
  INCIDENT_STATUSES,
  MESH_TARGET_TYPES,
  POLICY_MODES,
  POLICY_SCOPES,
  RULE_CATEGORIES,
  RULE_MATCH_LOGICS,
  RULE_OPERATORS,
  SECURITY_TIERS,
  SUITE_DOMAINS,
  WATCHLIST_TYPES,
} from './constants-枚举与常量.js';

/** 支持预置场景、全平台通配 '*' 及任意自定义业务场景编码 (如 UGC_CONTENT / PROMO_CLAIM) */
export const SceneCodeSchema = z
  .string()
  .min(1)
  .max(48)
  .regex(/^(\*|[A-Z][A-Z0-9_]{1,47})$/, '场景编码需为 * 或大写字母/数字/下划线');

export const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(10, '新密码长度至少为 10 位').max(128, '新密码长度不能超过 128 位'),
});

export const CreateUserSchema = z.object({
  username: z
    .string()
    .min(3, '用户名至少 3 个字符')
    .max(48)
    .regex(/^[a-zA-Z0-9_.-]+$/, '用户名仅支持字母、数字、点、下划线和连字符'),
  displayName: z.string().min(1).max(64),
  password: z.string().min(10, '密码长度至少为 10 位').max(128),
  role: z.enum(['ADMIN', 'RISK_OPS', 'AUDITOR']),
});

export const UpdateUserRoleSchema = z.object({
  role: z.enum(['ADMIN', 'RISK_OPS', 'AUDITOR']).optional(),
  revokeSessions: z.boolean().optional(),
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
  scene: SceneCodeSchema,
  scope: z.enum(POLICY_SCOPES).default('GLOBAL'),
  appCode: z.string().min(1).max(64).nullable().optional(),
  mode: z.enum(POLICY_MODES).default('ENFORCE'),
  blockThreshold: z.number().int().min(1).max(100).default(75),
  challengeThreshold: z.number().int().min(1).max(100).default(45),
  description: z.string().max(500).default(''),
});

export const UpdatePolicySchema = z.object({
  name: z.string().min(2).max(120).optional(),
  scope: z.enum(POLICY_SCOPES).optional(),
  appCode: z.string().min(1).max(64).nullable().optional(),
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
  matchLogic: z.enum(RULE_MATCH_LOGICS).default('ALL'),
  enabled: z.boolean().default(true),
  conditions: z.array(RuleConditionSchema).min(1),
  description: z.string().max(500).default(''),
});

export const UpdateRuleSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  weight: z.number().int().min(0).max(100).optional(),
  action: z.enum(DECISION_ACTIONS).optional(),
  matchLogic: z.enum(RULE_MATCH_LOGICS).optional(),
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
  scene: SceneCodeSchema,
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
      text: z.string().max(100000).optional(),
      prompt: z.string().max(100000).optional(),
      response: z.string().max(100000).optional(),
      sql: z.string().max(100000).optional(),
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
  category: z.enum(['PROMPT_INJECTION', 'SQL_INJECTION', 'PII_DLP', 'CONTENT_SAFETY', 'WEB_SECURITY', 'AGENT_TOOL_SAFETY']),
  scenes: z.array(SceneCodeSchema).min(1),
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

export const CreateAssessmentSuiteSchema = z.object({
  code: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  domain: z.enum(SUITE_DOMAINS).default('CUSTOM'),
  description: z.string().max(500).default(''),
  cases: z
    .array(
      z.object({
        id: z.string().min(1).max(64).optional(),
        name: z.string().min(1).max(120),
        scene: SceneCodeSchema,
        actor: z
          .object({
            userId: z.string().optional(),
            ip: z.string().optional(),
            deviceId: z.string().optional(),
            role: z.string().optional(),
          })
          .default({}),
        content: z
          .object({
            text: z.string().optional(),
            prompt: z.string().optional(),
            response: z.string().optional(),
            sql: z.string().optional(),
          })
          .optional(),
        attributes: z.record(z.unknown()).optional(),
        expectedActions: z.array(z.enum(DECISION_ACTIONS)).min(1),
        tags: z.array(z.string()).default([]),
      })
    )
    .min(1)
    .max(100),
});

export const RunAssessmentSchema = z.object({
  appCode: z.string().min(1).max(64).default('platform-baseline'),
  mode: z.enum(['POLICY_ENGINE', 'LIVE_ENDPOINT']).default('POLICY_ENGINE'),
  targetEndpointUrl: z.string().url().optional(),
  suiteIds: z.array(z.string().min(1)).min(1),
  syncToTriMesh: z.boolean().default(false),
});
