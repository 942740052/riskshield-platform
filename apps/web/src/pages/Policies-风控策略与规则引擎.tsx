import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { DecisionAction, PolicyMode, RiskPolicy, RuleOperator, VelocityPolicy } from '@riskshield/shared';
import { DECISION_ACTIONS, RULE_OPERATORS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card } from '../components/ui-通用组件库';

export function PoliciesPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [policies, setPolicies] = useState<RiskPolicy[]>([]);
  const [velocities, setVelocities] = useState<VelocityPolicy[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');

  // 新规则表单
  const [ruleCode, setRuleCode] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [field, setField] = useState('attributes.amount');
  const [operator, setOperator] = useState<RuleOperator>('gte');
  const [value, setValue] = useState('5000');
  const [weight, setWeight] = useState(50);
  const [action, setAction] = useState<DecisionAction>('CHALLENGE');

  const load = async () => {
    const [ps, vs] = await Promise.all([api.listPolicies(), api.listVelocity()]);
    setPolicies(ps);
    setVelocities(vs);
    if (!selectedPolicyId && ps[0]) setSelectedPolicyId(ps[0].id);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleModeChange = async (policy: RiskPolicy, mode: PolicyMode) => {
    try {
      await api.updatePolicy(policy.id, { mode });
      onNotify(`策略 ${policy.name} 已切换为 ${mode} 模式`);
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

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolicyId || !ruleCode || !ruleName) return;
    try {
      const parsedVal = value === 'true' ? true : value === 'false' ? false : !Number.isNaN(Number(value)) && value.trim() !== '' ? Number(value) : value;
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
      onNotify('动态规则添加成功，已实时生效');
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '添加规则失败');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 策略包列表 */}
        <Card title="通用场景策略包" subtitle="支持 ENFORCE 强拦截 / SHADOW 影子灰度观察 / DISABLED" className="lg:col-span-2">
          <div className="space-y-4">
            {policies.map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p.name}</span>
                      <Badge value={p.mode} />
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                        {p.scene}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{p.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-400">
                  <span>阻断阈值 ≥ <strong className="text-rose-400">{p.blockThreshold}</strong></span>
                  <span>复核阈值 ≥ <strong className="text-amber-400">{p.challengeThreshold}</strong></span>
                  <span>版本 v{p.version}</span>
                </div>

                {/* 下属规则列表 */}
                {p.rules && p.rules.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
                    {p.rules.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-3 py-2 text-xs">
                        <div>
                          <span className="font-medium text-slate-200">{r.name}</span>
                          <span className="ml-2 font-mono text-[11px] text-slate-500">{r.code}</span>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                            {r.conditions.map((c) => `${c.field} ${c.operator} ${JSON.stringify(c.value)}`).join(' && ')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge value={r.action} />
                          <span className="font-mono text-amber-400">+{r.weight}</span>
                          <Button
                            variant={r.enabled ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => void handleToggleRule(r.id, r.enabled)}
                          >
                            {r.enabled ? '已启用' : '已停用'}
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

        {/* 右侧：新增动态规则 + 滑动窗口频控 */}
        <div className="space-y-6">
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
                      {p.name} ({p.scene})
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
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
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
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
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
                  <label className="mb-1 block text-slate-400">阈值/目标值</label>
                  <input
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 font-mono text-slate-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">风险加权</label>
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
                  <label className="mb-1 block text-slate-400">动作</label>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as DecisionAction)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-200"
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

          <Card title="滑动窗口频控策略" subtitle="防爆破、防刷 Token、防高频爬取">
            <div className="space-y-2.5 text-xs">
              {velocities.map((v) => (
                <div key={v.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <div>
                    <div className="font-medium text-slate-200">{v.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {v.scene} · 按 {v.dimension} · {v.windowSeconds}s 内 ≤ {v.maxRequests} 次 → {v.action}
                    </div>
                  </div>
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
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
