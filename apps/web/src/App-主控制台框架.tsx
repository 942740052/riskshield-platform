import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  FileCheck2,
  ListFilter,
  Network,
  PlayCircle,
  Shield,
  Sliders,
  UserCheck,
} from 'lucide-react';
import type { AuthUser } from '@riskshield/shared';
import { api, setAuthToken } from './api/client-后端接口客户端';
import { OverviewPage } from './pages/Overview-安全态势总览';
import { SandboxPage } from './pages/Sandbox-实时决策与AI护栏演练';
import { PoliciesPage } from './pages/Policies-风控策略与规则引擎';
import { WatchlistsPage } from './pages/Watchlists-黑白名单与实体画像';
import { IncidentsPage } from './pages/Incidents-风险告警与案件处置';
import { AppsPage } from './pages/Apps-多项目接入与密钥管理';
import { TriMeshPage } from './pages/TriMesh-三大中台联动中心';
import { AuditPage } from './pages/Audit-合规审计与链路溯源';

type NavKey =
  | 'overview'
  | 'sandbox'
  | 'policies'
  | 'watchlists'
  | 'incidents'
  | 'apps'
  | 'trimesh'
  | 'audit';

const NAV_ITEMS: Array<{ key: NavKey; label: string; desc: string; icon: React.ReactNode }> = [
  { key: 'overview', label: '安全态势总览', desc: '全局拦截指标与风险大屏', icon: <Activity className="h-4 w-4" /> },
  { key: 'sandbox', label: '实时决策演练', desc: 'AI护栏 / SQL / 交易沙箱', icon: <PlayCircle className="h-4 w-4" /> },
  { key: 'policies', label: '风控策略引擎', desc: '动态规则、灰度与频控', icon: <Sliders className="h-4 w-4" /> },
  { key: 'watchlists', label: '黑白灰名单库', desc: '多实体画像与免检短路', icon: <ListFilter className="h-4 w-4" /> },
  { key: 'incidents', label: '风险工单处置', desc: '告警闭环、拉黑与回流', icon: <AlertTriangle className="h-4 w-4" /> },
  { key: 'apps', label: '多项目接入中心', desc: '全生态密钥与 SDK 接入', icon: <Boxes className="h-4 w-4" /> },
  { key: 'trimesh', label: '三大中台联动', desc: 'EDP 数仓 & EvalMesh 闭环', icon: <Network className="h-4 w-4" /> },
  { key: 'audit', label: '合规审计哈希链', desc: '不可篡改操作追溯与验真', icon: <FileCheck2 className="h-4 w-4" /> },
];

const DEMO_USERS = [
  { username: 'admin', password: 'RiskAdmin!2026', label: '安全风控总监 (ADMIN)' },
  { username: 'risk-ops', password: 'RiskOps!2026', label: '风控策略师 (RISK_OPS)' },
  { username: 'auditor', password: 'RiskAudit!2026', label: '合规审计员 (AUDITOR)' },
];

export default function App() {
  const [active, setActive] = useState<NavKey>('overview');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null));
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleSwitchRole = async (username: string, password: string) => {
    try {
      const res = await api.login(username, password);
      setAuthToken(res.token);
      setUser(res.user);
      showToast(`已切换身份为：${res.user.displayName} (${res.user.role})`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : '身份切换失败');
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* 左侧导航栏 */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800/90 bg-slate-900/60">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/20">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-white">RiskShield 盾脉</div>
            <div className="text-[11px] text-cyan-400">安全风控中台 · 三大中台之一</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const selected = active === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActive(item.key)}
                className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition ${
                  selected
                    ? 'border border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                    : 'border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                <span className="mt-0.5">{item.icon}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">{item.label}</div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* 底部生态端口与身份切换 */}
        <div className="border-t border-slate-800 p-3.5 text-xs">
          <div className="mb-2 flex items-center gap-1.5 text-slate-400">
            <UserCheck className="h-3.5 w-3.5 text-cyan-400" />
            <span>RBAC 演示角色切换</span>
          </div>
          <select
            value={user?.username ?? 'admin'}
            onChange={(e) => {
              const target = DEMO_USERS.find((u) => u.username === e.target.value);
              if (target) void handleSwitchRole(target.username, target.password);
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            {DEMO_USERS.map((u) => (
              <option key={u.username} value={u.username}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="mt-3 space-y-1 rounded-lg bg-slate-950/70 p-2.5 text-[11px] text-slate-500">
            <div className="flex justify-between">
              <span>数据中台 EDP</span>
              <span className="font-mono text-slate-400">:5174</span>
            </div>
            <div className="flex justify-between">
              <span>评测中台 EvalMesh</span>
              <span className="font-mono text-slate-400">:4100 / :5173</span>
            </div>
            <div className="flex justify-between">
              <span>安全风控中台 RiskShield</span>
              <span className="font-mono text-cyan-400">:4200 / :5175</span>
            </div>
          </div>
        </div>
      </aside>

      {/* 主内容区域 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800/90 bg-slate-900/40 px-6 py-3.5">
          <div>
            <h1 className="text-base font-semibold text-white">
              {NAV_ITEMS.find((n) => n.key === active)?.label}
            </h1>
            <p className="text-xs text-slate-400">
              {NAV_ITEMS.find((n) => n.key === active)?.desc}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              引擎在线 · 毫秒级实时防护
            </span>
            {user && (
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1 text-slate-300">
                {user.displayName} · <span className="font-mono text-cyan-400">{user.role}</span>
              </span>
            )}
          </div>
        </header>

        {toast && (
          <div className="fixed right-6 top-16 z-50 rounded-lg border border-cyan-500/40 bg-slate-900 px-4 py-2.5 text-sm text-cyan-200 shadow-xl">
            {toast}
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-6">
          {active === 'overview' && <OverviewPage />}
          {active === 'sandbox' && <SandboxPage onNotify={showToast} />}
          {active === 'policies' && <PoliciesPage onNotify={showToast} />}
          {active === 'watchlists' && <WatchlistsPage onNotify={showToast} />}
          {active === 'incidents' && <IncidentsPage onNotify={showToast} />}
          {active === 'apps' && <AppsPage onNotify={showToast} />}
          {active === 'trimesh' && <TriMeshPage onNotify={showToast} />}
          {active === 'audit' && <AuditPage onNotify={showToast} />}
        </main>
      </div>
    </div>
  );
}
