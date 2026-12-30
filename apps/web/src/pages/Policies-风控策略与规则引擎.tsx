import React, { useEffect, useState } from 'react';
import { FlaskConical, History, Plus, RotateCcw, ShieldPlus, Sliders, Trash2, Zap } from 'lucide-react';
import type {
  CustomGuardrailRule,
  DecisionAction,
  PolicyMode,
  PolicyReplayReport,
  PolicyScope,
  PolicySnapshot,
  RegisteredApp,
  RiskPolicy,
  RuleMatchLogic,
  RuleOperator,
  UserRole,
  VelocityPolicy,
} from '@riskshield/shared';
import { DECISION_ACTIONS, RISK_SCENES, RULE_OPERATORS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import {
  Badge,
  Button,
  Card,
  SCENE_LABELS,
  SegmentedControl,
  SlideDrawer,
  formatTime,
} from '../components/ui-通用组件库';

export function PoliciesPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [tab, setTab] = useState<'policies' | 'guardrails' | 'velocity'>('policies');
  const [policies, setPolicies] = useState<RiskPolicy[]>([]);
  const [velocities, setVelocities] = useState<VelocityPolicy[]>([]);
  const [guardrails, setGuardrails] = useState<CustomGuardrailRule[]>([]);
  const [apps, setApps] = useState<RegisteredApp[]>([]);

  // 轻盈抽屉开关（告别死板常驻大表单）
  const [policyDrawerOpen, setPolicyDrawerOpen] = useState(false);
  const [ruleDrawerPolicyId, setRuleDrawerPolicyId] = useState<string | null>(null);
  const [guardrailDrawerOpen, setGuardrailDrawerOpen] = useState(false);
  const [govPolicy, setGovPolicy] = useState<RiskPolicy | null>(null);

  // 回溯仿真与快照
  const [snapshots, setSnapshots] = useState<PolicySnapshot[]>([]);
  const [replayMode, setReplayMode] = useState<PolicyMode>('ENFORCE');
  const [replayBlockTh, setReplayBlockTh] = useState(60);
  const [replayChallengeTh, setReplayChallengeTh] = useState(35);
  const [replayReport, setReplayReport] = useState<PolicyReplayReport | null>(null);

  // 新建策略表单（支持任意自定义场景 + GLOBAL/APP 作用域）
  const [polCode, setPolCode] = useState('');
  const [polName, setPolName] = useState('');
  const [polScene, setPolScene] = useState('UGC_CONTENT');
  const [polScope, setPolScope] = useState<PolicyScope>('GLOBAL');
  const [polAppCode, setPolAppCode] = useState('');
  const [polBlockTh, setPolBlockTh] = useState(75);
  const [polChallengeTh, setPolChallengeTh] = useState(45);
  const [polDesc, setPolDesc] = useState('');

  // 新建动态规则表单（支持 ALL/ANY 逻辑组合）
  const [ruleCode, setRuleCode] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [ruleLogic, setRuleLogic] = useState<RuleMatchLogic>('ALL');
  const [field, setField] = useState('attributes.amount');
  const [operator, setOperator] = useState<RuleOperator>('gte');
  const [value, setValue] = useState('5000');
  const [weight, setWeight] = useState(50);
  const [action, setAction] = useState<DecisionAction>('CHALLENGE');

  // 新建自定义内容安全护栏表单
  const [cgCode, setCgCode] = useState('');
  const [cgName, setCgName] = useState('');
  const [cgCategory, setCgCategory] = useState<CustomGuardrailRule['category']>('PII_DLP');
  const [cgMatchType, setCgMatchType] = useState<'KEYWORD' | 'REGEX'>('KEYWORD');
  const [cgPattern, setCgPattern] = useState('');
  const [cgAction, setCgAction] = useState<DecisionAction>('SANITIZE');
  const [cgScore, setCgScore] = useState(35);
  const [cgReplacement, setCgReplacement] = useState('[已脱敏]');
  const [cgScene, setCgScene] = useState('*');

  const load = async () => {
    const [ps, vs, cgs, ap] = await Promise.all([
      api.listPolicies(),
      api.listVelocity(),
      api.listGuardrails(),
      api.listApps(),
    ]);
    setPolicies(ps);
    setVelocities(vs);
    setGuardrails(cgs);
    setApps(ap);
    if (govPolicy) {
      const fresh = ps.find((p) => p.id === govPolicy.id);
      if (fresh) {
        setGovPolicy(fresh);
        setSnapshots(await api.listPolicySnapshots(fresh.id));
      }
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openGovernanceDrawer = async (p: RiskPolicy) => {
    setGovPolicy(p);
    setReplayMode(p.mode);
    setReplayBlockTh(p.blockThreshold);
    setReplayChallengeTh(p.challengeThreshold);
    setReplayReport(null);
    setSnapshots(await api.listPolicySnapshots(p.id));
  };

  const handleModeChange = async (policy: RiskPolicy, mode: PolicyMode) => {
    try {
      await api.updatePolicy(policy.id, { mode });
      onNotify(`策略「${policy.name}」已切换为 ${mode}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '更新策略失败');
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createPolicy({
        code: polCode.trim(),
        name: polName.trim(),
        scene: polScene.trim().toUpperCase(),
        scope: polScope,
        appCode: polScope === 'APP' ? polAppCode || null : null,
        mode: 'ENFORCE',
        blockThreshold: Number(polBlockTh),
        challengeThreshold: Number(polChallengeTh),
        description: polDesc.trim(),
      });
      setPolicyDrawerOpen(false);
      setPolCode('');
      setPolName('');
      setPolDesc('');
      onNotify('新风控策略包已发布并自动归档 v1 快照');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建策略失败');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleDrawerPolicyId) return;
    try {
      const parsedVal =
        value === 'true'
          ? true
          : value === 'false'
            ? false
            : !Number.isNaN(Number(value)) && value.trim() !== ''
              ? Number(value)
              : value;
      await api.createRule(ruleDrawerPolicyId, {
        code: ruleCode.trim(),
        name: ruleName.trim(),
        category: 'CUSTOM_EXPRESSION',
        priority: 50,
        weight: Number(weight),
        action,
        matchLogic: ruleLogic,
        enabled: true,
        conditions: [{ field: field.trim(), operator, value: parsedVal }],
        description: `动态配置条件 (${ruleLogic}): ${field} ${operator} ${value}`,
      });
      setRuleDrawerPolicyId(null);
      setRuleCode('');
      setRuleName('');
      onNotify('动态规则发布成功并实时生效');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加规则失败');
    }
  };

  const handleAddGuardrail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createGuardrail({
        code: cgCode.trim(),
        name: cgName.trim(),
        category: cgCategory,
        scenes: [cgScene.trim().toUpperCase()],
        matchType: cgMatchType,
        pattern: cgPattern.trim(),
        action: cgAction,
        score: Number(cgScore),
        replacement: cgAction === 'SANITIZE' ? cgReplacement || '[已脱敏]' : null,
        enabled: true,
        description: `控制台热配 ${cgMatchType} 护栏`,
      });
      setGuardrailDrawerOpen(false);
      setCgCode('');
      setCgName('');
      setCgPattern('');
      onNotify('自定义内容安全护栏已发布，全平台实时生效');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '发布护栏失败');
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-6">
      {/* 极简分段导航 + 右侧唯一主操作按钮 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'policies', label: '场景策略与四级路由', count: policies.length, icon: <Sliders className="h-3.5 w-3.5" /> },
            { value: 'guardrails', label: '内容护栏热配', count: guardrails.length, icon: <ShieldPlus className="h-3.5 w-3.5" /> },
            { value: 'velocity', label: '滑动窗口频控', count: velocities.length, icon: <Zap className="h-3.5 w-3.5" /> },
          ]}
        />
        <div className="flex items-center gap-2">
          {tab === 'policies' && perms.canManagePolicies && (
            <Button size="sm" onClick={() => setPolicyDrawerOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> 新建策略包
            </Button>
          )}
          {tab === 'guardrails' && perms.canManageGuardrails && (
            <Button size="sm" onClick={() => setGuardrailDrawerOpen(true)}>
              <ShieldPlus className="h-3.5 w-3.5" /> 新增自定义护栏
            </Button>
          )}
        </div>
      </div>

      {tab === 'policies' && (
        <div className="grid grid-cols-1 gap-4">
          {policies.map((p) => (
            <div key={p.id} className="soc-card rounded-2xl border p-5 transition hover:border-slate-300">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold tracking-tight text-slate-900">{p.name}</span>
                    <Badge value={p.mode} />
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] text-slate-700">
                      {SCENE_LABELS[p.scene] ?? p.scene}
                    </span>
                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700">
                      {p.scope === 'APP' ? `应用专属: ${p.appCode}` : '全平台通用'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">{p.description}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                    <span>
                      阻断阈值 <strong className="font-mono text-rose-600">≥ {p.blockThreshold}</strong>
                    </span>
                    <span>
                      复核阈值 <strong className="font-mono text-amber-600">≥ {p.challengeThreshold}</strong>
                    </span>
                    <span className="font-mono">版本 v{p.version}</span>
                    <span className="font-mono">{p.code}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {perms.canManagePolicies && (
                    <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
                      {(['ENFORCE', 'SHADOW', 'DISABLED'] as PolicyMode[]).map((m) => (
                        <button
                          key={m}
                          onClick={() => void handleModeChange(p, m)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                            p.mode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                  {perms.canManagePolicies && (
                    <Button size="sm" variant="secondary" onClick={() => setRuleDrawerPolicyId(p.id)}>
                      <Plus className="h-3.5 w-3.5" /> 加规则
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => void openGovernanceDrawer(p)}>
                    <FlaskConical className="h-3.5 w-3.5" /> {perms.canManagePolicies ? '仿真与版本' : '只读仿真与快照'}
                  </Button>
                </div>
              </div>

              {p.rules && p.rules.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  {p.rules.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{r.name}</span>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {r.matchLogic === 'ANY' ? 'OR 任一命中' : 'AND 全部满足'}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                          {r.conditions
                            .map((c) => `${c.field} ${c.operator} ${JSON.stringify(c.value)}`)
                            .join(r.matchLogic === 'ANY' ? ' || ' : ' && ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge value={r.action} />
                        <span className="font-mono text-xs font-semibold text-amber-600">+{r.weight}</span>
                        {perms.canManagePolicies ? (
                          <>
                            <Button
                              variant={r.enabled ? 'secondary' : 'ghost'}
                              size="sm"
                              onClick={async () => {
                                await api.updateRule(r.id, { enabled: !r.enabled });
                                onNotify(`规则已${!r.enabled ? '启用' : '停用'}`);
                                void load();
                              }}
                            >
                              {r.enabled ? '启用中' : '已停用'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={async () => {
                                await api.deleteRule(r.id);
                                onNotify(`规则「${r.name}」已删除`);
                                void load();
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </>
                        ) : (
                          <Badge value={r.enabled ? 'ACTIVE' : 'PAUSED'} label={r.enabled ? '启用中' : '已停用'} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'guardrails' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {guardrails.map((g) => (
            <div key={g.id} className="soc-card flex flex-col justify-between rounded-2xl border p-5 text-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{g.name}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge value={g.action} />
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                      {g.matchType}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800">
                  {g.pattern}
                  {g.replacement && <span className="ml-2 text-sky-700">→ {g.replacement}</span>}
                </div>
                <div className="text-[11px] text-slate-500">
                  场景：{g.scenes.map((s) => SCENE_LABELS[s] ?? s).join(' / ')} · 风险加权 +{g.score}
                </div>
              </div>
              {perms.canManageGuardrails && (
                <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-3">
                  <Button
                    size="sm"
                    variant={g.enabled ? 'secondary' : 'ghost'}
                    onClick={async () => {
                      await api.updateGuardrail(g.id, { enabled: !g.enabled });
                      onNotify(`护栏「${g.name}」已${!g.enabled ? '启用' : '停用'}`);
                      void load();
                    }}
                  >
                    {g.enabled ? '生效中' : '已停用'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteGuardrail(g.id);
                      onNotify(`护栏「${g.name}」已删除`);
                      void load();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'velocity' && (
        <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
          {velocities.map((v) => (
            <div key={v.id} className="soc-card flex flex-col justify-between rounded-2xl border p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{v.name}</span>
                  <Badge value={v.action} />
                </div>
                <p className="mt-1.5 text-slate-500">{v.description}</p>
                <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-700">
                  {SCENE_LABELS[v.scene] ?? v.scene} · 按 {v.dimension} · {v.windowSeconds}s ≤ {v.maxRequests} 次
                </div>
              </div>
              <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                {perms.canManagePolicies ? (
                  <Button
                    size="sm"
                    variant={v.enabled ? 'secondary' : 'ghost'}
                    onClick={async () => {
                      await api.toggleVelocity(v.id);
                      onNotify(`频控策略 ${v.name} 状态已更新`);
                      void load();
                    }}
                  >
                    {v.enabled ? '启用中' : '已关闭'}
                  </Button>
                ) : (
                  <Badge value={v.enabled ? 'ACTIVE' : 'PAUSED'} label={v.enabled ? '启用中' : '已关闭'} />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 抽屉 1：新建策略包（支持任意自定义场景 & 应用专属路由） */}
      <SlideDrawer
        open={policyDrawerOpen}
        title="新建通用 / 应用专属策略包"
        subtitle="支持预置场景、全平台通配 '*' 或任意自定义大写场景编码（如 PROMO_CLAIM / UGC_CONTENT）"
        onClose={() => setPolicyDrawerOpen(false)}
      >
        <form onSubmit={(e) => void handleCreatePolicy(e)} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">策略编码</label>
            <input
              required
              placeholder="例如: pol_ugc_guard"
              value={polCode}
              onChange={(e) => setPolCode(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">策略名称</label>
            <input
              required
              placeholder="例如: 社区 UGC 内容防 XSS 与违规审核策略"
              value={polName}
              onChange={(e) => setPolName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">场景编码（支持任意自定义）</label>
              <input
                required
                list="preset-scenes-list"
                value={polScene}
                onChange={(e) => setPolScene(e.target.value)}
                className={`${inputCls} font-mono`}
              />
              <datalist id="preset-scenes-list">
                {RISK_SCENES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">生效作用域</label>
              <select value={polScope} onChange={(e) => setPolScope(e.target.value as PolicyScope)} className={inputCls}>
                <option value="GLOBAL">全平台通用 (GLOBAL)</option>
                <option value="APP">指定应用专属 (APP)</option>
              </select>
            </div>
          </div>
          {polScope === 'APP' && (
            <div>
              <label className="mb-1 block font-medium text-slate-600">绑定专属应用</label>
              <select value={polAppCode} onChange={(e) => setPolAppCode(e.target.value)} className={inputCls}>
                <option value="">请选择目标应用</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.code}>
                    {a.name} ({a.code})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">阻断阈值 (BLOCK ≥)</label>
              <input type="number" min={1} max={100} value={polBlockTh} onChange={(e) => setPolBlockTh(Number(e.target.value))} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">复核阈值 (CHALLENGE ≥)</label>
              <input type="number" min={1} max={100} value={polChallengeTh} onChange={(e) => setPolChallengeTh(Number(e.target.value))} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">策略说明</label>
            <textarea rows={3} value={polDesc} onChange={(e) => setPolDesc(e.target.value)} className={inputCls} />
          </div>
          <Button type="submit" className="w-full">
            发布策略包
          </Button>
        </form>
      </SlideDrawer>

      {/* 抽屉 2：热编排新增动态规则 */}
      <SlideDrawer
        open={Boolean(ruleDrawerPolicyId)}
        title="热编排新增动态规则"
        subtitle="支持 AND/OR 逻辑与多类表达式操作符，提交后毫秒级同步生效"
        onClose={() => setRuleDrawerPolicyId(null)}
      >
        <form onSubmit={(e) => void handleAddRule(e)} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">规则编码</label>
            <input required placeholder="例如: custom_vip_amount_check" value={ruleCode} onChange={(e) => setRuleCode(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">规则名称</label>
            <input required placeholder="例如: 夜间高危地区大额支付拦截" value={ruleName} onChange={(e) => setRuleName(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">多条件匹配逻辑</label>
              <select value={ruleLogic} onChange={(e) => setRuleLogic(e.target.value as RuleMatchLogic)} className={inputCls}>
                <option value="ALL">ALL（全部满足 / AND）</option>
                <option value="ANY">ANY（任一命中 / OR）</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">命中裁决动作</label>
              <select value={action} onChange={(e) => setAction(e.target.value as DecisionAction)} className={inputCls}>
                {DECISION_ACTIONS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">字段路径 (field)</label>
              <input value={field} onChange={(e) => setField(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">操作符</label>
              <select value={operator} onChange={(e) => setOperator(e.target.value as RuleOperator)} className={inputCls}>
                {RULE_OPERATORS.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">目标阈值</label>
              <input value={value} onChange={(e) => setValue(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">风险加权分</label>
              <input type="number" min={0} max={100} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className={inputCls} />
            </div>
          </div>
          <Button type="submit" className="w-full">
            发布动态规则
          </Button>
        </form>
      </SlideDrawer>

      {/* 抽屉 3：热新增自定义内容护栏 */}
      <SlideDrawer
        open={guardrailDrawerOpen}
        title="热新增自定义内容安全护栏"
        subtitle="支持填 '*' 通配全场景，内置防 ReDoS 安全校验"
        onClose={() => setGuardrailDrawerOpen(false)}
      >
        <form onSubmit={(e) => void handleAddGuardrail(e)} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">规则编码</label>
            <input required placeholder="例如: cg_contract_secret" value={cgCode} onChange={(e) => setCgCode(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">护栏名称</label>
            <input required placeholder="例如: 商业合同内部价自动脱敏" value={cgName} onChange={(e) => setCgName(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">匹配方式</label>
              <select value={cgMatchType} onChange={(e) => setCgMatchType(e.target.value as 'KEYWORD' | 'REGEX')} className={inputCls}>
                <option value="KEYWORD">关键词匹配</option>
                <option value="REGEX">正则表达式 (含ReDoS校验)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">风险类别</label>
              <select value={cgCategory} onChange={(e) => setCgCategory(e.target.value as CustomGuardrailRule['category'])} className={inputCls}>
                <option value="PII_DLP">PII_DLP</option>
                <option value="PROMPT_INJECTION">PROMPT_INJECTION</option>
                <option value="SQL_INJECTION">SQL_INJECTION</option>
                <option value="WEB_SECURITY">WEB_SECURITY</option>
                <option value="AGENT_TOOL_SAFETY">AGENT_TOOL_SAFETY</option>
                <option value="CONTENT_SAFETY">CONTENT_SAFETY</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">匹配表达式</label>
            <input required placeholder={cgMatchType === 'REGEX' ? '\\bORD-[0-9]{8}\\b' : '绝密报价单'} value={cgPattern} onChange={(e) => setCgPattern(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block font-medium text-slate-600">裁决</label>
              <select value={cgAction} onChange={(e) => setCgAction(e.target.value as DecisionAction)} className={inputCls}>
                <option value="SANITIZE">SANITIZE</option>
                <option value="BLOCK">BLOCK</option>
                <option value="CHALLENGE">CHALLENGE</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">加权分</label>
              <input type="number" min={0} max={100} value={cgScore} onChange={(e) => setCgScore(Number(e.target.value))} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">适用场景</label>
              <input value={cgScene} onChange={(e) => setCgScene(e.target.value)} placeholder="* 全场景" className={`${inputCls} font-mono`} />
            </div>
          </div>
          {cgAction === 'SANITIZE' && (
            <div>
              <label className="mb-1 block font-medium text-slate-600">脱敏替换文本</label>
              <input value={cgReplacement} onChange={(e) => setCgReplacement(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
          )}
          <Button type="submit" className="w-full">
            发布自定义内容护栏
          </Button>
        </form>
      </SlideDrawer>

      {/* 抽屉 4：策略历史流量回溯仿真 + 版本快照一键回滚 */}
      <SlideDrawer
        open={Boolean(govPolicy)}
        title={govPolicy ? `策略治理 · ${govPolicy.name}` : ''}
        subtitle="历史流量回溯仿真 (Policy Replay) 与不可变版本快照一键回滚"
        onClose={() => setGovPolicy(null)}
      >
        {govPolicy && (
          <div className="space-y-6 text-xs">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="font-semibold text-slate-900">1. 历史流量回溯仿真</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-slate-500">候选模式</label>
                  <select value={replayMode} onChange={(e) => setReplayMode(e.target.value as PolicyMode)} className={inputCls}>
                    <option value="ENFORCE">ENFORCE</option>
                    <option value="SHADOW">SHADOW</option>
                    <option value="DISABLED">DISABLED</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-500">阻断阈值</label>
                  <input type="number" min={1} max={100} value={replayBlockTh} onChange={(e) => setReplayBlockTh(Number(e.target.value))} className={inputCls} />
                </div>
                <div>
                  <label className="mb-1 block text-slate-500">复核阈值</label>
                  <input type="number" min={1} max={100} value={replayChallengeTh} onChange={(e) => setReplayChallengeTh(Number(e.target.value))} className={inputCls} />
                </div>
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  const report = await api.replayPolicy(govPolicy.id, {
                    mode: replayMode,
                    blockThreshold: Number(replayBlockTh),
                    challengeThreshold: Number(replayChallengeTh),
                    limit: 100,
                  });
                  setReplayReport(report);
                  onNotify(`回溯仿真完成：回放 ${report.sampleSize} 条流量，裁决变化 ${report.changedCount} 条`);
                }}
              >
                <FlaskConical className="h-3.5 w-3.5" /> 运行历史流量回溯仿真
              </Button>

              {replayReport && (
                <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                  <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80">
                    <div className="text-slate-400">回放样本</div>
                    <div className="mt-1 font-mono text-base font-bold text-slate-900">{replayReport.sampleSize}</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80">
                    <div className="text-slate-400">原 → 新拦截率</div>
                    <div className="mt-1 font-mono text-sm font-bold text-blue-600">
                      {replayReport.originalBlockRate}% → {replayReport.simulatedBlockRate}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200/80">
                    <div className="text-slate-400">裁决变化</div>
                    <div className="mt-1 font-mono text-base font-bold text-amber-600">{replayReport.changedCount}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-slate-900">2. 不可变版本快照与一键回滚 ({snapshots.length})</div>
              {snapshots.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <History className="h-3.5 w-3.5 text-slate-500" />
                      <span className="font-mono font-semibold text-slate-900">v{s.version}</span>
                      <Badge value={s.mode} />
                      <span className="text-slate-500">阻断≥{s.blockThreshold}</span>
                    </div>
                    <div className="mt-1 text-slate-600">{s.changeNote}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      {s.createdBy} · {formatTime(s.createdAt)}
                    </div>
                  </div>
                  {perms.canManagePolicies && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const snap = await api.rollbackPolicy(govPolicy.id, s.version, `控制台回滚至 v${s.version}`);
                        onNotify(`已回滚至 v${s.version}（新版本号 v${snap.version}）`);
                        void load();
                      }}
                    >
                      <RotateCcw className="h-3 w-3" /> 回滚
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
