import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertOctagon, CheckCircle2, Clock, RefreshCw, ShieldAlert } from 'lucide-react';
import type { DashboardOverview } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card, StatCard } from '../components/ui-通用组件库';

export function OverviewPage() {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setData(await api.getOverview());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading || !data) {
    return <div className="py-12 text-center text-sm text-slate-400">正在加载安全风控态势数据...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-400">
          覆盖全项目实时决策、AI 内容护栏、Text2SQL 拦截与三大中台联动状态
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> 刷新态势
        </Button>
      </div>

      {/* 顶部 KPI 指标栏 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="累计实时风控决策"
          value={data.totalDecisions}
          sub={`放行 ${data.allowedCount} · 脱敏 ${data.sanitizedCount}`}
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          label="高危拦截阻断 (BLOCK)"
          value={data.blockedCount}
          sub={`拦截率 ${data.blockRate}% · 复核 ${data.challengedCount}`}
          tone="danger"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label="未闭环风险工单"
          value={data.openIncidents}
          sub={`启用策略 ${data.activePolicies} · 名单 ${data.activeWatchlistCount}`}
          tone={data.openIncidents > 0 ? 'warn' : 'success'}
          icon={<AlertOctagon className="h-4 w-4" />}
        />
        <StatCard
          label="决策引擎平均耗时"
          value={`${data.avgLatencyMs} ms`}
          sub={`活跃接入项目 ${data.activeApps} 个`}
          tone="info"
          icon={<Clock className="h-4 w-4" />}
        />
        <StatCard
          label="合规审计哈希链"
          value={data.auditChainValid ? '完整可信' : '校验异常'}
          sub="SHA-256 防篡改实时验真"
          tone={data.auditChainValid ? 'success' : 'danger'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* 图表行 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="风险决策时序趋势" subtitle="按小时统计总决策量与高危拦截量">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.hourlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="bucket" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="total" name="总决策" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.18} />
                <Area type="monotone" dataKey="blocked" name="高危拦截" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="业务场景风险分布" subtitle="AI 输入/输出、SQL 查询、交易与通用接口防护覆盖">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sceneDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="scene" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }}
                />
                <Bar dataKey="total" name="请求总数" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="blocked" name="阻断数" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* 接入应用风险排行 + 裁决动作分布 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="全生态接入应用风险画像" subtitle="按平均风险分排序，联动数据中台与评测中台" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4">应用名称</th>
                  <th className="py-2.5 pr-4">应用编码</th>
                  <th className="py-2.5 pr-4">决策次数</th>
                  <th className="py-2.5 pr-4">拦截次数</th>
                  <th className="py-2.5">平均风险分</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.appRiskRanking.map((row) => (
                  <tr key={row.appCode} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{row.appName}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-400">{row.appCode}</td>
                    <td className="py-2.5 pr-4">{row.total}</td>
                    <td className="py-2.5 pr-4 text-rose-400">{row.blocked}</td>
                    <td className="py-2.5">
                      <span
                        className={`font-mono font-semibold ${
                          row.avgScore >= 60 ? 'text-rose-400' : row.avgScore >= 30 ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {row.avgScore}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="裁决动作占比" subtitle="ALLOW / SANITIZE / CHALLENGE / RATE_LIMIT / BLOCK">
          <div className="space-y-3">
            {data.actionDistribution.map((item) => {
              const pct = data.totalDecisions > 0 ? Math.round((item.count / data.totalDecisions) * 100) : 0;
              return (
                <div key={item.action} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <Badge value={item.action} />
                    <span className="font-mono text-slate-300">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-cyan-500"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
