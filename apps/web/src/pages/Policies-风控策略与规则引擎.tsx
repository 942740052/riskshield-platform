import React, { useEffect, useState } from 'react';
import { FlaskConical, History, Plus, RotateCcw, ShieldPlus, Sliders, Trash2, Zap } from 'lucide-react';
import type {
  CustomGuardrailRule,
  DecisionAction,
  PolicyMode,
  PolicyReplayReport,
  PolicySnapshot,
  RiskPolicy,
  RiskScene,
  RuleOperator,
  VelocityPolicy,
} from '@riskshield/shared';
import { DECISION_ACTIONS, RISK_SCENES, RULE_OPERATORS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card, SCENE_LABELS, formatTime } from '../components/ui-通用组件库';

export function PoliciesPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [tab, setTab] = useState<'policies' | 'guardrails' | 'velocity'>('policies');
  const [policies, setPolicies] = useState<RiskPolicy[]>([]);
  const [velocities, setVelocities] = useState<VelocityPolicy[]>([]);
  const [guardrails, setGuardrails] = useState<CustomGuardrailRule[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');

  // 版本回滚与回溯仿真状态
  const [inspectPolicy, setInspectPolicy] = useState<RiskPolicy | null>(null);
  const [snapshots, setSnapshots] = useState<PolicySnapshot[]>([]);
  const [replayMode, setReplayMode] = useState<PolicyMode>('ENFORCE');
  const [replayBlockTh, setReplayBlockTh] = useState(60);
  const [replayChallengeTh, setReplayChallengeTh] = useState(35);
  const [replayReport, setReplayReport] = useState<PolicyReplayReport | null>(null);

  // 新动态规则表单
  const [ruleCode, setRuleCode] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [field, setField] = useState('attributes.amount');
  const [operator, setOperator] = useState<RuleOperator>('gte');
  const [value, setValue] = useState('5000');
  const [weight, setWeight] = useState(50);
  const [action, setAction] = useState<DecisionAction>('CHALLENGE');

  // 新自定义内容安全护栏表单
  const [cgCode, setCgCode] = useState('');
  const [cgName, setCgName] = useState('');
  const [cgCategory, setCgCategory] = useState<CustomGuardrailRule['category']>('PII_DLP');
  const [cgMatchType, setCgMatchType] = useState<'KEYWORD' | 'REGEX'>('KEYWORD');
  const [cgPattern, setCgPattern] = useState('');
  const [cgAction, setCgAction] = useState<DecisionAction>('SANITIZE');
  const [cgScore, setCgScore] = useState(35);
  const [cgReplacement, setCgReplacement] = useState('[已脱敏]');
  const [cgScene, setCgScene] = useState<RiskScene>('LLM_OUTPUT');

  const load = async () => {
    const [ps, vs, cgs] = await Promise.all([api.listPolicies(), api.listVelocity(), api.listGuardrails()]);
    setPolicies(ps);
    setVelocities(vs);
    setGuardrails(cgs);
    if (!selectedPolicyId && ps[0]) setSelectedPolicyId(ps[0].id);
    if (inspectPolicy) {
      const fresh = ps.find((p) => p.id === inspectPolicy.id);
      if (fresh) {
        setInspectPolicy(fresh);
        setSnapshots(await api.listPolicySnapshots(fresh.id));
      }
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openGovernancePanel = async (p: RiskPolicy) => {
    setInspectPolicy(p);
    setReplayMode(p.mode);
    setReplayBlockTh(p.blockThreshold);
    setReplayChallengeTh(p.challengeThreshold);
    setReplayReport(null);
    setSnapshots(await api.listPolicySnapshots(p.id));
  };

  const handleModeChange = async (policy: RiskPolicy, mode: PolicyMode) => {
    try {
      await api.updatePolicy(policy.id, { mode });
      onNotify(`策略 ${policy.name} 已切换为 ${mode} 模式并保存新版本快照`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '更新策略失败');
    }
  };

  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    try {
      await api.updateRule(ruleId, { enabled: !enabled });
      onNotify(`规则已${!enabled ? '启用' : '停用'}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '切换规则失败');
    }
  };

  const handleDeleteRule = async (ruleId: string, ruleNameText: string) => {
    try {
      await api.deleteRule(ruleId);
      onNotify(`规则「${ruleNameText}」已删除并归档新快照`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '删除规则失败');
    }
  };

  const handleRunReplay = async () => {
    if (!inspectPolicy) return;
    try {
      const report = await api.replayPolicy(inspectPolicy.id, {
        mode: replayMode,
        blockThreshold: Number(replayBlockTh),
        challengeThreshold: Number(replayChallengeTh),
        limit: 100,
      });
      setReplayReport(report);
      onNotify(`回溯仿真完成：回放 ${report.sampleSize} 条历史流量，裁决变化 ${report.changedCount} 条`);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '回溯仿真失败');
    }
  };

  const handleRollback = async (version: number) => {
    if (!inspectPolicy) return;
    try {
      const snap = await api.rollbackPolicy(inspectPolicy.id, version, `控制台回滚至 v${version}`);
      onNotify(`策略 ${inspectPolicy.name} 已回滚至 v${version}（当前最新版本号 v${snap.version}）`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '策略回滚失败');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolicyId || !ruleCode || !ruleName) return;
    try {
      const parsedVal =
        value === 'true'
          ? true
          : value === 'false'
            ? false
            : !Number.isNaN(Number(value)) && value.trim() !== ''
              ? Number(value)
              : value;
      await api.createRule(selectedPolicyId, {
        code: ruleCode.trim(),
        name: ruleName.trim(),
        category: 'CUSTOM_EXPRESSION',
        priority: 50,
        weight: Number(weight),
        action,
        enabled: true,
        conditions: [{ field: field.trim(), operator, value: parsedVal }],
        description: `动态配置条件: ${field} ${operator} ${value}`,
      });
      setRuleCode('');
      setRuleName('');
      onNotify('动态规则添加成功，已实时生效并归档版本快照');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加规则失败');
    }
  };

  const handleAddGuardrail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cgCode.trim() || !cgName.trim() || !cgPattern.trim()) return;
    try {
      await api.createGuardrail({
        code: cgCode.trim(),
        name: cgName.trim(),
        category: cgCategory,
        scenes: [cgScene, 'LLM_INPUT', 'LLM_OUTPUT'].filter((v, i, arr) => arr.indexOf(v) === i),
        matchType: cgMatchType,
        pattern: cgPattern.trim(),
        action: cgAction,
        score: Number(cgScore),
        replacement: cgAction === 'SANITIZE' ? cgReplacement || '[已脱敏]' : null,
        enabled: true,
        description: `控制台热配 ${cgMatchType} 护栏`,
      });
      setCgCode('');
      setCgName('');
      setCgPattern('');
      onNotify('自定义内容安全护栏已发布，全平台毫秒级热生效');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '发布护栏失败');
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部功能分区 Tab */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setTab('policies')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium transition ${
            tab === 'policies'
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" /> 场景策略与版本回溯 ({policies.length})
        </button>
        <button
          onClick={() => setTab('guardrails')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium transition ${
            tab === 'guardrails'
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldPlus className="h-3.5 w-3.5" /> 自定义内容护栏热配 ({guardrails.length})
        </button>
        <button
          onClick={() => setTab('velocity')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium transition ${
            tab === 'velocity'
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Zap className="h-3.5 w-3.5" /> 滑动窗口频控 ({velocities.length})
        </button>
      </div>

      {tab === 'policies' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card
              title="通用场景策略包"
              subtitle="支持 ENFORCE 强拦截 / SHADOW 影子灰度观察 / 版本回滚 / 历史流量回溯仿真"
              className="lg:col-span-2"
            >
              <div className="space-y-4">
                {policies.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">{p.name}</span>
                          <Badge value={p.mode} />
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                            {SCENE_LABELS[p.scene] ?? p.scene}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{p.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['ENFORCE', 'SHADOW', 'DISABLED'] as PolicyMode[]).map((m) => (
                          <button
                            key={m}
                            onClick={() => void handleModeChange(p, m)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                              p.mode === m
                                ? 'border-cyan-500 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                        <Button size="sm" variant="secondary" onClick={() => void openGovernancePanel(p)}>
                          <FlaskConical className="h-3 w-3" /> 仿真与版本
                        </Button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-400">
                      <span>
                        阻断阈值 ≥ <strong className="text-rose-400">{p.blockThreshold}</strong>
                      </span>
                      <span>
                        复核阈值 ≥ <strong className="text-amber-400">{p.challengeThreshold}</strong>
                      </span>
                      <span className="font-mono">版本 v{p.version}</span>
                    </div>

                    {p.rules && p.rules.length > 0 && (
                      <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
                        {p.rules.map((r) => (
                          <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-medium text-slate-200">{r.name}</span>
                              <span className="ml-2 font-mono text-[11px] text-slate-500">{r.code}</span>
                              <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                                {r.conditions.map((c) => `${c.field} ${c.operator} ${JSON.stringify(c.value)}`).join(' && ')}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Badge value={r.action} />
                              <span className="font-mono text-amber-400">+{r.weight}</span>
                              <Button
                                variant={r.enabled ? 'secondary' : 'ghost'}
                                size="sm"
                                onClick={() => void handleToggleRule(r.id, r.enabled)}
                              >
                                {r.enabled ? '启用中' : '已停用'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleDeleteRule(r.id, r.name)}
                                title="删除规则"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card title="热编排新增动态规则" subtitle="无需重启服务，提交后毫秒级同步生效">
              <form onSubmit={(e) => void handleAddRule(e)} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block text-slate-400">归属策略包</label>
                  <select
                    value={selectedPolicyId}
                    onChange={(e) => setSelectedPolicyId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                  >
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">规则编码 (英文/下划线)</label>
                  <input
                    required
                    placeholder="例如: custom_vip_amount_check"
                    value={ruleCode}
                    onChange={(e) => setRuleCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">规则名称</label>
                  <input
                    required
                    placeholder="例如: 夜间高危地区大额支付拦截"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-slate-400">属性路径 (field)</label>
                    <input
                      value={field}
                      onChange={(e) => setField(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">操作符</label>
                    <select
                      value={operator}
                      onChange={(e) => setOperator(e.target.value as RuleOperator)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                    >
                      {RULE_OPERATORS.map((op) => (
                        <option key={op} value={op}>
                          {op}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-slate-400">目标阈值</label>
                    <input
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 font-mono text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">加权分</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={weight}
                      onChange={(e) => setWeight(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">裁决动作</label>
                    <select
                      value={action}
                      onChange={(e) => setAction(e.target.value as DecisionAction)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-2 text-slate-200"
                    >
                      {DECISION_ACTIONS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> 发布动态规则
                </Button>
              </form>
            </Card>
          </div>

          {/* 策略治理扩展面板：历史流量回溯仿真 + 版本快照一键回滚 */}
          {inspectPolicy && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card
                title={`历史流量回溯仿真 (Policy Replay) — ${inspectPolicy.name}`}
                subtitle="上线前基于真实历史决策样本评估阈值/模式变更带来的拦截率变化"
              >
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-slate-400">候选模式</label>
                      <select
                        value={replayMode}
                        onChange={(e) => setReplayMode(e.target.value as PolicyMode)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                      >
                        <option value="ENFORCE">ENFORCE</option>
                        <option value="SHADOW">SHADOW</option>
                        <option value="DISABLED">DISABLED</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">候选阻断阈值</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={replayBlockTh}
                        onChange={(e) => setReplayBlockTh(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">候选复核阈值</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={replayChallengeTh}
                        onChange={(e) => setReplayChallengeTh(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                      />
                    </div>
                  </div>
                  <Button onClick={() => void handleRunReplay()}>
                    <FlaskConical className="h-3.5 w-3.5" /> 运行历史流量回溯仿真
                  </Button>

                  {replayReport && (
                    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-slate-900 p-2">
                          <div className="text-slate-400">回放样本数</div>
                          <div className="mt-1 font-mono text-base font-bold text-white">{replayReport.sampleSize}</div>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-2">
                          <div className="text-slate-400">原 → 新拦截率</div>
                          <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                            {replayReport.originalBlockRate}% → {replayReport.simulatedBlockRate}%
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-2">
                          <div className="text-slate-400">裁决变化样本</div>
                          <div className="mt-1 font-mono text-base font-bold text-amber-400">
                            {replayReport.changedCount}
                          </div>
                        </div>
                      </div>
                      {replayReport.diffs.length > 0 && (
                        <div className="max-h-44 space-y-1.5 overflow-y-auto">
                          {replayReport.diffs.map((d) => (
                            <div
                              key={d.decisionId}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5"
                            >
                              <span className="truncate text-slate-300">{d.payloadPreview}</span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <Badge value={d.originalAction} />
                                <span className="text-slate-500">→</span>
                                <Badge value={d.simulatedAction} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>

              <Card
                title={`不可变策略版本快照与一键回滚 — ${inspectPolicy.name}`}
                subtitle="每次策略/规则发布自动归档版本，支持异常误杀秒级回退"
              >
                <div className="max-h-72 space-y-2.5 overflow-y-auto text-xs">
                  {snapshots.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <History className="h-3.5 w-3.5 text-cyan-400" />
                          <span className="font-mono font-semibold text-white">v{s.version}</span>
                          <Badge value={s.mode} />
                          <span className="text-slate-400">
                            阻断≥{s.blockThreshold} · 规则 {s.rulesCount} 条
                          </span>
                        </div>
                        <div className="mt-1 text-slate-400">{s.changeNote}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {s.createdBy} · {formatTime(s.createdAt)}
                        </div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => void handleRollback(s.version)}>
                        <RotateCcw className="h-3 w-3" /> 回滚至此版本
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === 'guardrails' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card
            title="企业自定义内容安全护栏库"
            subtitle="零代码热配关键词/正则拦截与自动脱敏规则，内置防 ReDoS 安全校验"
            className="lg:col-span-2"
          >
            <div className="space-y-3 text-xs">
              {guardrails.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{g.name}</span>
                      <Badge value={g.action} />
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                        {g.matchType}
                      </span>
                      <span className="font-mono text-[11px] text-amber-400">+{g.score}分</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-300">
                      匹配表达式: <code className="rounded bg-slate-900 px-1.5 py-0.5 text-cyan-200">{g.pattern}</code>
                      {g.replacement && (
                        <span className="ml-2 text-sky-300">
                          → 替换为 <code className="rounded bg-slate-900 px-1.5 py-0.5">{g.replacement}</code>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      适用场景：{g.scenes.map((s) => SCENE_LABELS[s] ?? s).join(' / ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="热新增自定义护栏规则" subtitle="无需发版，立即保护所有接入 AI 与业务应用">
            <form onSubmit={(e) => void handleAddGuardrail(e)} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-slate-400">规则编码</label>
                <input
                  required
                  placeholder="例如: cg_contract_secret"
                  value={cgCode}
                  onChange={(e) => setCgCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">护栏名称</label>
                <input
                  required
                  placeholder="例如: 商业合同金额自动脱敏"
                  value={cgName}
                  onChange={(e) => setCgName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">匹配方式</label>
                  <select
                    value={cgMatchType}
                    onChange={(e) => setCgMatchType(e.target.value as 'KEYWORD' | 'REGEX')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                  >
                    <option value="KEYWORD">关键词匹配</option>
                    <option value="REGEX">正则表达式 (含ReDoS检测)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">风险类别</label>
                  <select
                    value={cgCategory}
                    onChange={(e) => setCgCategory(e.target.value as CustomGuardrailRule['category'])}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                  >
                    <option value="PII_DLP">PII_DLP</option>
                    <option value="PROMPT_INJECTION">PROMPT_INJECTION</option>
                    <option value="SQL_INJECTION">SQL_INJECTION</option>
                    <option value="CONTENT_SAFETY">CONTENT_SAFETY</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">匹配关键词或正则表达式</label>
                <input
                  required
                  placeholder={cgMatchType === 'REGEX' ? '例如: \\bORD-[0-9]{8}\\b' : '例如: 绝密报价单'}
                  value={cgPattern}
                  onChange={(e) => setCgPattern(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">裁决动作</label>
                  <select
                    value={cgAction}
                    onChange={(e) => setCgAction(e.target.value as DecisionAction)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-2 text-slate-200"
                  >
                    <option value="SANITIZE">SANITIZE</option>
                    <option value="BLOCK">BLOCK</option>
                    <option value="CHALLENGE">CHALLENGE</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">风险分</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cgScore}
                    onChange={(e) => setCgScore(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">主场景</label>
                  <select
                    value={cgScene}
                    onChange={(e) => setCgScene(e.target.value as RiskScene)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-2 text-slate-200"
                  >
                    {RISK_SCENES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {cgAction === 'SANITIZE' && (
                <div>
                  <label className="mb-1 block text-slate-400">脱敏替换文本</label>
                  <input
                    value={cgReplacement}
                    onChange={(e) => setCgReplacement(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-sky-200"
                  />
                </div>
              )}
              <Button type="submit" className="w-full">
                <ShieldPlus className="h-4 w-4" /> 发布自定义内容护栏
              </Button>
            </form>
          </Card>
        </div>
      )}

      {tab === 'velocity' && (
        <Card title="滑动窗口频控策略" subtitle="防登录爆破、防恶意刷大模型 Token、防高频爬取">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            {velocities.map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{v.name}</span>
                    <Badge value={v.action} />
                  </div>
                  <p className="mt-1.5 text-slate-400">{v.description}</p>
                  <div className="mt-3 rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] text-cyan-300">
                    {SCENE_LABELS[v.scene] ?? v.scene} · 按 {v.dimension} · {v.windowSeconds}s ≤ {v.maxRequests} 次
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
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
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
