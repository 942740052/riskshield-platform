import type { UserRole } from '@riskshield/shared';

export interface RoleCapabilities {
  canManagePolicies: boolean;
  canManageGuardrails: boolean;
  canAddWatchlist: boolean;
  canDeleteWatchlist: boolean;
  canDisposeIncidents: boolean;
  canCreateApp: boolean;
  canViewPlainApiKey: boolean;
  canRotateApiKey: boolean;
  canOperateTriMesh: boolean;
  canCreateSuite: boolean;
  canRunLiveProbe: boolean;
  forceDryRunSandbox: boolean;
}

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortTag: string;
    badgeCls: string;
    summary: string;
    highlights: string[];
    restrictions: string[];
  }
> = {
  ADMIN: {
    label: '安全风控总监',
    shortTag: 'ADMIN · 全权限',
    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    summary: '拥有平台最高治理权，涵盖策略发布、工单处置、明文密钥管理与名单永久删除。',
    highlights: ['全量策略/护栏/频控编排与回滚', '生产应用注册、查看/轮换明文 API Key', '黑白灰名单增删改与工单闭环处置', '三大中台连接器配置与全链审计验真'],
    restrictions: ['无功能受限（全部高危写操作自动写入 SHA-256 不可篡改审计链）'],
  },
  RISK_OPS: {
    label: '风控策略工程师',
    shortTag: 'RISK_OPS · 策略与处置',
    badgeCls: 'bg-sky-50 text-sky-700 border-sky-200',
    summary: '负责日常风控策略运营、灰度回溯、名单维护与风险案件处置，与密钥管理权隔离。',
    highlights: ['策略/规则/自定义护栏编排、仿真与回滚', '添加/启停黑白灰名单与处置风险工单', '接入新项目、三台探活与快照同步', '运行全类型安全评测与自定义套件'],
    restrictions: ['API Key 由后端强制脱敏隐藏，禁止查看明文与轮换密钥（仅 ADMIN）', '禁止永久删除名单记录，仅可停用留痕（仅 ADMIN）'],
  },
  AUDITOR: {
    label: '合规审计专员',
    shortTag: 'AUDITOR · 只读监督',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    summary: '遵循三权分立原则的全局只读监督视角，专注审计验真、策略复核与无污染仿真。',
    highlights: ['全局安全态势、决策诊断与实体 360° 溯源', 'SHA-256 合规审计哈希链一键防篡改验真', '策略只读历史回溯仿真与 Dry-Run 演练', '查看全部历史安全评测报告与三台投递日志'],
    restrictions: ['禁止任何写入/修改/删除操作（后端强制返回 HTTP 403）', '后端强制 API Key 脱敏且强制演练 Dry-Run，绝不污染生产库'],
  },
};

export function getRoleCapabilities(role: UserRole = 'ADMIN'): RoleCapabilities {
  return {
    canManagePolicies: role === 'ADMIN' || role === 'RISK_OPS',
    canManageGuardrails: role === 'ADMIN' || role === 'RISK_OPS',
    canAddWatchlist: role === 'ADMIN' || role === 'RISK_OPS',
    canDeleteWatchlist: role === 'ADMIN',
    canDisposeIncidents: role === 'ADMIN' || role === 'RISK_OPS',
    canCreateApp: role === 'ADMIN' || role === 'RISK_OPS',
    canViewPlainApiKey: role === 'ADMIN',
    canRotateApiKey: role === 'ADMIN',
    canOperateTriMesh: role === 'ADMIN' || role === 'RISK_OPS',
    canCreateSuite: role === 'ADMIN' || role === 'RISK_OPS',
    canRunLiveProbe: role === 'ADMIN' || role === 'RISK_OPS',
    forceDryRunSandbox: role === 'AUDITOR',
  };
}

export const PERMISSION_MATRIX_ROWS: Array<{
  capability: string;
  admin: string;
  ops: string;
  auditor: string;
}> = [
  { capability: '安全态势大屏 / 实体 360° 画像 / 决策诊断', admin: '查看', ops: '查看', auditor: '查看' },
  { capability: 'SHA-256 合规审计哈希链验真', admin: '查看 / 验真', ops: '查看 / 验真', auditor: '核心主责' },
  { capability: '实时决策演练 & 策略历史回溯仿真', admin: '完整演练', ops: '完整演练', auditor: '后端锁定 Dry-Run' },
  { capability: '策略/规则/护栏发布、灰度切换与回滚', admin: '允许', ops: '允许', auditor: '禁止 (403)' },
  { capability: '风险工单处置 / 一键拉黑 / 样本回流', admin: '允许', ops: '允许', auditor: '禁止 (403)' },
  { capability: '添加与启停黑白灰名单', admin: '允许', ops: '允许', auditor: '禁止 (403)' },
  { capability: '永久删除黑白灰名单记录', admin: '专属特权', ops: '禁止 (403)', auditor: '禁止 (403)' },
  { capability: '查看明文与轮换生产 X-API-Key 密钥', admin: '专属明文', ops: '后端脱敏 / 403', auditor: '后端脱敏 / 403' },
  { capability: '真实接口红队拨测（服务端外呼）', admin: '允许', ops: '允许', auditor: '禁止 (403)' },
];
