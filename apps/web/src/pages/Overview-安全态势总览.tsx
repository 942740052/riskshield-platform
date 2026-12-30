import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  PlayCircle,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { DashboardOverview, LivePlatformEvent } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import type { NavKey } from '../App-主控制台框架';
import { Badge, Button, Card, SCENE_LABELS, StatCard } from '../components/ui-通用组件库';

const ACTION_COLORS: Record<string, string> = {
  ALLOW: '#10b981',
  SANITIZE: '#38bdf8',
  RATE_LIMIT: '#f59e0b',
  CHALLENGE: '#fb923c',
  BLOCK: '#f43f5e',
};

export function OverviewPage({
  onNavigate,
  onNotify,
  liveEventTick,
  latestLiveEvent,
}: {
  onNavigate: (tab: NavKey) => void;
  onNotify: (msg: string) => void;
  liveEventTick: number;
  latestLiveEvent: LivePlatformEvent | null;
}) {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(0);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setData(await api.getOverview());
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  // 收到 SSE 实时风控事件时静默刷新态势大屏
  useEffect(() => {
    if (liveEventTick > 0) {
      void load(true);
    }
  }, [liveEventTick]);

  // 可选定时轮询
  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const timer = setInterval(() => void load(true), autoRefreshSec * 1000);
    return () => clearInterval(timer);
  }, [autoRefreshSec]);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        ))}
      </div>
    );
  }

  const postureHealthy = data.auditChainValid && data.avgLatencyMs < 50;
  const sceneChartData = data.sceneDistribution.map((s) => ({
    ...s,
    label: SCENE_LABELS[s.scene] ?? s.scene,
  }));

  return (
    <div className="space-y-6">
      {/* 顶部安全态势 Hero 横幅 */}
      <div className="soc-card relative overflow-hidden rounded-2xl border border-cyan-500/25 p-5">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 text-cyan-300 shadow-lg shadow-cyan-500/10">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-white">全生态实时安全防护运行中</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    postureHealthy
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {postureHealthy ? '防线健康 · 毫秒级响应' : '需关注异常指标'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                已统一纳管 <strong className="text-slate-200">{data.activeApps}</strong> 个生态项目、
                <strong className="text-slate-200">{data.activePolicies}</strong> 套场景策略与{' '}
                <strong className="text-slate-200">{data.activeWatchlistCount}</strong> 条实体名单，实时联动数据中台 EDP 与评测中台 EvalMesh。
              </p>
              {latestLiveEvent && (
                <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] text-cyan-300">
                  <Radio className="h-3 w-3 animate-pulse text-cyan-400" />
                  <span>最新实时流事件：{latestLiveEvent.title}</span>
                  {latestLiveEvent.action && <Badge value={latestLiveEvent.action} />}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={autoRefreshSec}
              onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300"
            >
              <option value={0}>自动轮询: 关闭 (SSE 驱动)</option>
              <option value={10}>每 10 秒刷新</option>
              <option value={30}>每 30 秒刷新</option>
            </select>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('sandbox')}>
              <PlayCircle className="h-3.5 w-3.5" /> 实时演练
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const v = await api.verifyAuditChain();
                onNotify(v.valid ? `全链验真通过（${v.totalChecked} 条记录完好无损）` : `审计异常: ${v.reason}`);
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" /> 审计验真
            </Button>
            <Button size="sm" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> 刷新态势
            </Button>
          </div>
        </div>
      </div>

      {/* 顶部可点击穿透 KPI 指标栏 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="累计实时风控决策"
          value={data.totalDecisions}
          sub={`放行 ${data.allowedCount} · 自动脱敏 ${data.sanitizedCount}`}
          icon={<Activity className="h-4 w-4" />}
          onClick={() => onNavigate('sandbox')}
        />
        <StatCard
          label="高危拦截阻断 (BLOCK)"
          value={data.blockedCount}
          sub={`拦截率 ${data.blockRate}% · 二次复核 ${data.challengedCount}`}
          tone="danger"
          icon={<ShieldAlert className="h-4 w-4" />}
          onClick={() => onNavigate('sandbox')}
        />
        <StatCard
          label="未闭环风险工单"
          value={data.openIncidents}
          sub={`启用策略 ${data.activePolicies} · 名单 ${data.activeWatchlistCount}`}
          tone={data.openIncidents > 0 ? 'warn' : 'success'}
          icon={<AlertOctagon className="h-4 w-4" />}
          onClick={() => onNavigate('incidents')}
        />
        <StatCard
          label="决策引擎平均耗时"
          value={`${data.avgLatencyMs} ms`}
          sub={`活跃接入项目 ${data.activeApps} 个`}
          tone="info"
          icon={<Clock className="h-4 w-4" />}
          onClick={() => onNavigate('apps')}
        />
        <StatCard
          label="合规审计哈希链"
          value={data.auditChainValid ? '完整可信' : '校验异常'}
          sub="SHA-256 防篡改实时验真"
          tone={data.auditChainValid ? 'success' : 'danger'}
          icon={<CheckCircle2 className="h-4 w-4" />}
          onClick={() => onNavigate('audit')}
        />
      </div>

      {/* 图表行 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="风险决策时序趋势" subtitle="按小时统计全平台决策吞吐与高危拦截量">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.hourlyTrend}>
                <defs>
                  <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradBlocked" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="bucket" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#334155',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="总决策"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#gradTotal)"
                />
                <Area
                  type="monotone"
                  dataKey="blocked"
                  name="高危拦截"
                  stroke="#fb7185"
                  strokeWidth={2}
                  fill="url(#gradBlocked)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="业务场景风险分布" subtitle="AI 输入/输出、SQL 查询、交易与数据导出多场景防护覆盖">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sceneChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderColor: '#334155',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="total" name="请求总数" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="blocked" name="阻断拦截" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 接入应用风险排行 + 彩色环形裁决占比 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          title="全生态接入应用风险画像"
          subtitle="按平均风险分排序，支持点击查看对应项目接入配置"
          className="lg:col-span-2"
          action={
            <button
              onClick={() => onNavigate('apps')}
              className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300"
            >
              管理应用 <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">应用名称</th>
                  <th className="py-2.5 pr-4">应用编码</th>
                  <th className="py-2.5 pr-4">决策量</th>
                  <th className="py-2.5 pr-4">拦截量</th>
                  <th className="py-2.5">平均风险水位</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.appRiskRanking.map((row) => {
                  const barColor =
                    row.avgScore >= 60 ? 'bg-rose-500' : row.avgScore >= 30 ? 'bg-amber-400' : 'bg-emerald-400';
                  return (
                    <tr key={row.appCode} className="transition hover:bg-slate-800/35">
                      <td className="py-3 pr-4 font-medium text-slate-100">{row.appName}</td>
                      <td className="py-3 pr-4 font-mono text-slate-400">{row.appCode}</td>
                      <td className="py-3 pr-4 font-mono tabular-nums">{row.total}</td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-rose-400">{row.blocked}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.max(4, Math.min(100, row.avgScore))}%` }}
                            />
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-slate-200">{row.avgScore}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="裁决动作分布 (Donut)" subtitle="五级标准化裁决动作比例">
          <div className="flex flex-col items-center">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.actionDistribution}
                    dataKey="count"
                    nameKey="action"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {data.actionDistribution.map((entry) => (
                      <Cell key={entry.action} fill={ACTION_COLORS[entry.action] ?? '#64748b'} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(15, 23, 42, 0.95)',
                      borderColor: '#334155',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 w-full space-y-2">
              {data.actionDistribution.map((item) => {
                const pct = data.totalDecisions > 0 ? Math.round((item.count / data.totalDecisions) * 100) : 0;
                return (
                  <div key={item.action} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: ACTION_COLORS[item.action] ?? '#64748b' }}
                      />
                      <Badge value={item.action} />
                    </div>
                    <span className="font-mono tabular-nums text-slate-300">
                      {item.count} <span className="text-slate-500">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
