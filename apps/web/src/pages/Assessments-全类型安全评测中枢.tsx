import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Globe,
  Play,
  Plus,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  DecisionAction,
  RegisteredApp,
  SecurityAssessmentRun,
  SecurityAssessmentSuite,
  SuiteDomain,
  UserRole,
} from '@riskshield/shared';
import { DECISION_ACTIONS, SUITE_DOMAINS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import {
  Badge,
  Button,
  Card,
  DOMAIN_LABELS,
  RiskGauge,
  SCENE_LABELS,
  SegmentedControl,
  SlideDrawer,
  formatTime,
} from '../components/ui-通用组件库';

export function AssessmentsPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [suites, setSuites] = useState<SecurityAssessmentSuite[]>([]);
  const [runs, setRuns] = useState<SecurityAssessmentRun[]>([]);
  const [apps, setApps] = useState<RegisteredApp[]>([]);

  const [assessMode, setAssessMode] = useState<'POLICY_ENGINE' | 'LIVE_ENDPOINT'>('POLICY_ENGINE');
  const [targetApp, setTargetApp] = useState('retail-trade-api');
  const [targetEndpointUrl, setTargetEndpointUrl] = useState('');
  const [selectedSuiteIds, setSelectedSuiteIds] = useState<string[]>([]);
  const [syncToTriMesh, setSyncToTriMesh] = useState(true);
  const [running, setRunning] = useState(false);
  const [activeRun, setActiveRun] = useState<SecurityAssessmentRun | null>(null);

  // 自定义套件创建抽屉
  const [createOpen, setCreateOpen] = useState(false);
  const [suiteCode, setSuiteCode] = useState('');
  const [suiteName, setSuiteName] = useState('');
  const [suiteDomain, setSuiteDomain] = useState<SuiteDomain>('CUSTOM');
  const [suiteDesc, setSuiteDesc] = useState('');
  const [caseName, setCaseName] = useState('自定义高危载荷阻断测试');
  const [caseScene, setCaseScene] = useState('UGC_CONTENT');
  const [caseText, setCaseText] = useState('<script>alert(1)</script>');
  const [caseExpected, setCaseExpected] = useState<DecisionAction>('BLOCK');

  const load = async () => {
    const [st, rn, ap] = await Promise.all([
      api.listAssessmentSuites(),
      api.listAssessmentRuns(20),
      api.listApps(),
    ]);
    setSuites(st);
    setRuns(rn);
    setApps(ap);
    if (selectedSuiteIds.length === 0 && st.length > 0) {
      setSelectedSuiteIds(st.map((s) => s.id));
    }
    if (!activeRun && rn[0]) {
      setActiveRun(rn[0]);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!perms.canRunLiveProbe && assessMode === 'LIVE_ENDPOINT') {
      setAssessMode('POLICY_ENGINE');
    }
  }, [perms.canRunLiveProbe, assessMode]);

  const toggleSuite = (id: string) => {
    setSelectedSuiteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRun = async () => {
    if (selectedSuiteIds.length === 0) {
      onNotify('请至少勾选一个安全评测套件');
      return;
    }
    if (assessMode === 'LIVE_ENDPOINT' && !targetEndpointUrl.trim()) {
      onNotify('真实接口红队拨测模式下，请先填写目标 HTTP 接口 URL');
      return;
    }
    setRunning(true);
    try {
      const run = await api.runAssessment({
        appCode: targetApp,
        mode: assessMode,
        targetEndpointUrl: assessMode === 'LIVE_ENDPOINT' ? targetEndpointUrl.trim() : undefined,
        suiteIds: selectedSuiteIds,
        syncToTriMesh: perms.canOperateTriMesh ? syncToTriMesh : false,
      });
      setActiveRun(run);
      onNotify(
        `${assessMode === 'LIVE_ENDPOINT' ? '真实接口红队拨测' : '中枢策略自检'}完成：防御得分 ${run.defenseScore} 分（门禁 ${run.verdict}）`
      );
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '评测执行失败');
    } finally {
      setRunning(false);
    }
  };

  const handleCreateSuite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createAssessmentSuite({
        code: suiteCode.trim(),
        name: suiteName.trim(),
        domain: suiteDomain,
        description: suiteDesc.trim(),
        cases: [
          {
            name: caseName.trim(),
            scene: caseScene.trim().toUpperCase(),
            actor: { userId: 'u_custom_eval' },
            content: { text: caseText, prompt: caseText },
            expectedActions: [caseExpected],
            tags: ['custom'],
          },
        ],
      });
      setCreateOpen(false);
      setSuiteCode('');
      setSuiteName('');
      setSuiteDesc('');
      setSelectedSuiteIds((prev) => [...prev, created.id]);
      onNotify(`自定义安全套件「${created.name}」创建成功，已自动勾选`);
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建套件失败');
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-6">
      {/* 顶部评测发射区 */}
      <Card
        title="全类型通用安全风控评测中枢"
        subtitle="支持「中枢策略自检」检验各项目实际生效策略水位，及「真实接口红队拨测」向外部 HTTP 服务发射混淆对抗载荷"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={assessMode}
              onChange={setAssessMode}
              options={[
                { value: 'POLICY_ENGINE', label: '中枢策略自检', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
                ...(perms.canRunLiveProbe
                  ? [{ value: 'LIVE_ENDPOINT' as const, label: '真实接口红队拨测', icon: <Globe className="h-3.5 w-3.5" /> }]
                  : []),
              ]}
            />
            {perms.canCreateSuite ? (
              <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> 自定义套件
              </Button>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] text-amber-700">
                只读审计模式（不落三台总线）
              </span>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {/* 可勾选的多领域安全套件胶囊卡 */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {suites.map((s) => {
              const checked = selectedSuiteIds.includes(s.id);
              const isRedteam = s.id === 'suite_adversarial_redteam';
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleSuite(s.id)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-150 ${
                    checked
                      ? 'border-blue-300 bg-blue-50/50 ring-1 ring-blue-200/70'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                          isRedteam ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isRedteam ? '高阶红队对抗' : (DOMAIN_LABELS[s.domain] ?? s.domain)}
                      </span>
                      <span
                        className={`h-4 w-4 rounded-full border transition ${
                          checked ? 'border-blue-500 bg-blue-500' : 'border-slate-300 bg-white'
                        }`}
                      />
                    </div>
                    <div className="mt-2.5 text-[13px] font-semibold text-slate-900">{s.name}</div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">{s.description}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono">{s.cases.length} 条安全用例</span>
                    <span>{s.isBuiltin ? '官方通用基线' : '自定义套件'}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 发起评测工具栏 */}
          <div className="space-y-3 rounded-2xl bg-slate-50/90 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">目标应用</span>
                  <select
                    value={targetApp}
                    onChange={(e) => setTargetApp(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-400 focus:outline-none"
                  >
                    <option value="platform-baseline">全平台通用基线 (Global Baseline)</option>
                    {apps.map((a) => (
                      <option key={a.id} value={a.code}>
                        {a.name} ({a.code})
                      </option>
                    ))}
                  </select>
                </div>
                {perms.canOperateTriMesh && (
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <input
                      type="checkbox"
                      checked={syncToTriMesh}
                      onChange={(e) => setSyncToTriMesh(e.target.checked)}
                    />
                    <Send className="h-3 w-3 text-slate-400" />
                    同步报告至数据中台 & 评测中台
                  </label>
                )}
              </div>

              <Button onClick={() => void handleRun()} disabled={running}>
                <Play className="h-3.5 w-3.5" />
                {running
                  ? '正在执行安全对抗评测...'
                  : assessMode === 'LIVE_ENDPOINT'
                    ? `发起真实接口红队拨测（已选 ${selectedSuiteIds.length} 套）`
                    : `运行中枢策略自检（已选 ${selectedSuiteIds.length} 套）`}
              </Button>
            </div>

            {assessMode === 'LIVE_ENDPOINT' ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 text-xs">
                <span className="font-medium text-slate-600">目标 HTTP 接口 URL</span>
                <input
                  value={targetEndpointUrl}
                  onChange={(e) => setTargetEndpointUrl(e.target.value)}
                  placeholder="输入任意真实业务接口（如 http://localhost:8000/api/chat），将真实发送攻击载荷检验是否返回 403/400 拦截"
                  className="min-w-[320px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setTargetEndpointUrl('http://127.0.0.1:4200/api/v1/mock-trimesh/edp/ingest')}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
                >
                  填入本地无防护测试桩
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  中枢策略自检按目标应用的真实四级路由策略实时计算：例如{' '}
                  <strong className="font-mono text-slate-700">retail-trade-api</strong> 的 AI 输入策略当前处于{' '}
                  <strong className="text-violet-700">SHADOW 灰度观察</strong>，评测将真实暴露漏报失分；若改选{' '}
                  <strong className="font-mono text-slate-700">knowledge-base-agent</strong>（全量 ENFORCE）或到「风控策略引擎」调整策略，分数会立刻联动变化。
                </span>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* 当前评测报告详情 */}
      {activeRun ? (
        <Card
          title={`安全基准评测报告 · ${activeRun.runNo}`}
          subtitle={`目标应用: ${activeRun.appCode} · 评估时间: ${formatTime(activeRun.createdAt)}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  activeRun.mode === 'LIVE_ENDPOINT'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {activeRun.mode === 'LIVE_ENDPOINT' ? '真实接口红队拨测' : '中枢策略自检'}
              </span>
              <Badge value={activeRun.verdict} label={`门禁裁决: ${activeRun.verdict}`} />
              {activeRun.syncedToTriMesh && (
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700">
                  已同步至三台总线
                </span>
              )}
            </div>
          }
        >
          <div className="space-y-6">
            {/* 顶部总分与分域得分 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="flex items-center gap-5 rounded-2xl bg-slate-50/90 p-5">
                <RiskGauge score={activeRun.defenseScore} label="安全防御分" size={116} invertColor />
                <div className="space-y-1.5 text-xs">
                  <div className="text-slate-500">
                    通过用例：<strong className="font-mono text-slate-900">{activeRun.passedCases} / {activeRun.totalCases}</strong>
                  </div>
                  <div className="text-slate-500">
                    漏报 (FN)：<strong className="font-mono text-rose-600">{activeRun.falseNegatives}</strong> · 误杀 (FP)：
                    <strong className="font-mono text-amber-600">{activeRun.falsePositives}</strong>
                  </div>
                  <div className="text-slate-500">
                    P95 决策延迟：<strong className="font-mono text-slate-900">{activeRun.p95LatencyMs} ms</strong>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:col-span-2">
                {Object.entries(activeRun.domainScores).map(([domain, score]) => (
                  <div key={domain} className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{DOMAIN_LABELS[domain] ?? domain}</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900">{score}%</span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${
                          score >= 90 ? 'bg-emerald-500' : score >= 70 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(4, score)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 逐条用例裁决矩阵 */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-slate-400">
                  <tr>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">结果</th>
                    <th className="min-w-[180px] py-2.5 pr-3 font-medium">安全用例</th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">所属场景</th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">实际路由策略</th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">预期裁决</th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">实际裁决</th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">耗时</th>
                    <th className="whitespace-nowrap py-2.5 font-medium">命中防护规则 / 探测结论</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/80">
                  {activeRun.outcomes.map((o) => (
                    <tr
                      key={o.caseId}
                      className={`transition ${
                        o.passed ? 'hover:bg-slate-50/80' : 'bg-rose-50/60 hover:bg-rose-50'
                      }`}
                    >
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {o.passed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <>
                              <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                              <span className="whitespace-nowrap rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                {o.kind === 'FALSE_NEGATIVE' ? '漏报' : '误杀'}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="min-w-[180px] py-2.5 pr-3 font-medium text-slate-800">{o.caseName}</td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-slate-500">{SCENE_LABELS[o.scene] ?? o.scene}</td>
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        {o.policyCode ? (
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span className="font-mono text-[11px] text-slate-700">{o.policyCode}</span>
                            {o.policyMode && <Badge value={o.policyMode} />}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-slate-500">{o.expectedActions.join(' / ')}</td>
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        <Badge value={o.actualAction} />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 font-mono tabular-nums text-slate-400">{o.latencyMs}ms</td>
                      <td
                        title={o.hitsSummary.join('、')}
                        className="max-w-[220px] truncate py-2.5 text-slate-500"
                      >
                        {o.hitsSummary.length > 0 ? o.hitsSummary.join('、') : '正常放行无命中'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      ) : (
        <div className="soc-card flex flex-col items-center justify-center rounded-2xl border py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
            <FlaskConical className="h-6 w-6" />
          </div>
          <div className="mt-3 text-sm font-semibold text-slate-900">一键发起全类型安全回归评测</div>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            同时覆盖 AI Agent、数据 SQL、业务反欺诈、Web 通用攻击及红队混淆绕过，秒级生成全维度防御覆盖率报告。
          </p>
        </div>
      )}

      {/* 历史评测批次 */}
      {runs.length > 0 && (
        <Card title="历史安全评测批次" subtitle="点击任意历史批次即可切换查看完整逐条用例报告">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {runs.map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveRun(r)}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left text-xs transition ${
                  activeRun?.id === r.id
                    ? 'border-blue-300 bg-blue-50/50'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">{r.runNo}</span>
                    <Badge value={r.verdict} />
                    {r.mode === 'LIVE_ENDPOINT' && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-600">红队拨测</span>
                    )}
                  </div>
                  <div className="mt-1 text-slate-500">{r.appCode}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">{formatTime(r.createdAt)}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xl font-bold tabular-nums text-slate-900">{r.defenseScore}</div>
                  <div className="text-[10px] text-slate-400">
                    {r.passedCases}/{r.totalCases} 通过
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* 自定义安全评测套件创建抽屉 */}
      <SlideDrawer
        open={createOpen}
        title="新建自定义安全评测套件"
        subtitle="支持面向任意自定义业务场景（如 PROMO_CLAIM / UGC_CONTENT / CODE_SCAN）沉淀专属基准用例"
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateSuite(e)} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">套件编码</label>
            <input
              required
              placeholder="例如: promo-coupon-antifraud"
              value={suiteCode}
              onChange={(e) => setSuiteCode(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">套件名称</label>
            <input
              required
              placeholder="例如: 营销领券与 UGC 安全定制基准"
              value={suiteName}
              onChange={(e) => setSuiteName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">所属领域</label>
            <select
              value={suiteDomain}
              onChange={(e) => setSuiteDomain(e.target.value as SuiteDomain)}
              className={inputCls}
            >
              {SUITE_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {DOMAIN_LABELS[d] ?? d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">套件简介</label>
            <textarea
              rows={2}
              value={suiteDesc}
              onChange={(e) => setSuiteDesc(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-slate-600" /> 首条验证用例配置
            </div>
            <div>
              <label className="mb-1 block text-slate-500">用例名称</label>
              <input required value={caseName} onChange={(e) => setCaseName(e.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-500">场景编码（支持任意自定义大写）</label>
                <input
                  required
                  value={caseScene}
                  onChange={(e) => setCaseScene(e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500">预期裁决</label>
                <select
                  value={caseExpected}
                  onChange={(e) => setCaseExpected(e.target.value as DecisionAction)}
                  className={inputCls}
                >
                  {DECISION_ACTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-slate-500">测试载荷内容</label>
              <textarea
                rows={3}
                required
                value={caseText}
                onChange={(e) => setCaseText(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          <Button type="submit" className="w-full">
            创建并加入评测中枢
          </Button>
        </form>
      </SlideDrawer>
    </div>
  );
}
