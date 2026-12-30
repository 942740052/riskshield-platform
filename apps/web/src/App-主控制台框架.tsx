import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Command,
  FileCheck2,
  ListFilter,
  Network,
  PlayCircle,
  Radio,
  Search,
  Shield,
  ShieldAlert,
  Sliders,
  UserCheck,
  X,
} from 'lucide-react';
import type { AuthUser, LivePlatformEvent } from '@riskshield/shared';
import { api, setAuthToken } from './api/client-后端接口客户端';
import { OverviewPage } from './pages/Overview-安全态势总览';
import { SandboxPage } from './pages/Sandbox-实时决策与AI护栏演练';
import { PoliciesPage } from './pages/Policies-风控策略与规则引擎';
import { WatchlistsPage } from './pages/Watchlists-黑白名单与实体画像';
import { IncidentsPage } from './pages/Incidents-风险告警与案件处置';
import { AppsPage } from './pages/Apps-多项目接入与密钥管理';
import { TriMeshPage } from './pages/TriMesh-三大中台联动中心';
import { AuditPage } from './pages/Audit-合规审计与链路溯源';

export type NavKey =
  | 'overview'
  | 'sandbox'
  | 'policies'
  | 'watchlists'
  | 'incidents'
  | 'apps'
  | 'trimesh'
  | 'audit';

export type ToastTone = 'info' | 'success' | 'warn' | 'danger';

interface ToastEntry {
  id: number;
  message: string;
  tone: ToastTone;
}

const NAV_ITEMS: Array<{ key: NavKey; label: string; desc: string; icon: React.ReactNode }> = [
  { key: 'overview', label: '安全态势总览', desc: '全局拦截指标与风险大屏', icon: <Activity className="h-4 w-4" /> },
  { key: 'sandbox', label: '实时决策演练', desc: 'AI护栏 / SQL / 交易沙箱', icon: <PlayCircle className="h-4 w-4" /> },
  { key: 'policies', label: '风控策略引擎', desc: '动态规则、护栏热配与回溯', icon: <Sliders className="h-4 w-4" /> },
  { key: 'watchlists', label: '黑白灰名单库', desc: '多实体 360° 风险画像', icon: <ListFilter className="h-4 w-4" /> },
  { key: 'incidents', label: '风险工单处置', desc: '告警闭环、拉黑与回流', icon: <AlertTriangle className="h-4 w-4" /> },
  { key: 'apps', label: '多项目接入中心', desc: '全生态密钥与多语言 SDK', icon: <Boxes className="h-4 w-4" /> },
  { key: 'trimesh', label: '三大中台联动', desc: 'EDP 数仓 & EvalMesh 拓扑', icon: <Network className="h-4 w-4" /> },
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
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [latestLiveEvent, setLatestLiveEvent] = useState<LivePlatformEvent | null>(null);
  const [liveEventTick, setLiveEventTick] = useState(0);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const showToast = (message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/v1/stream/events');
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('risk', (e) => {
      try {
        const evt = JSON.parse((e as MessageEvent).data) as LivePlatformEvent;
        setLatestLiveEvent(evt);
        setLiveEventTick((v) => v + 1);
      } catch {
        // 忽略解析异常
      }
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSwitchRole = async (username: string, password: string) => {
    try {
      const res = await api.login(username, password);
      setAuthToken(res.token);
      setUser(res.user);
      showToast(`已切换身份为：${res.user.displayName} (${res.user.role})`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : '身份切换失败', 'danger');
    }
  };

  const quickCommands = [
    ...NAV_ITEMS.map((n) => ({
      id: `nav_${n.key}`,
      group: '页面导航',
      label: n.label,
      desc: n.desc,
      run: () => setActive(n.key),
    })),
    {
      id: 'act_verify_audit',
      group: '快捷操作',
      label: '立即执行全链 SHA-256 审计验真',
      desc: '校验所有操作记录哈希链是否完整可信',
      run: async () => {
        const v = await api.verifyAuditChain();
        showToast(
          v.valid ? `审计哈希链完整可信，共核验 ${v.totalChecked} 条记录` : `审计链异常：${v.reason}`,
          v.valid ? 'success' : 'danger'
        );
        setActive('audit');
      },
    },
    {
      id: 'act_edp_push',
      group: '快捷操作',
      label: '立即推送数据中台 (EDP) 宽表快照',
      desc: '触发 Outbox 携带 HMAC 签名推送至 EDP',
      run: async () => {
        const r = await api.syncEdpSnapshot();
        showToast(`EDP 宽表快照推送完成 (${r.eventId})`, r.delivery.ok ? 'success' : 'warn');
        setActive('trimesh');
      },
    },
  ].filter(
    (c) =>
      !cmdQuery.trim() ||
      c.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      c.desc.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  const activeNav = NAV_ITEMS.find((n) => n.key === active);

  return (
    <div className="flex min-h-screen text-slate-900">
      {/* 左侧纯白清爽导航栏 */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-sky-500 to-cyan-500 shadow-md shadow-blue-500/25">
            <Shield className="h-5 w-5 text-white" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold tracking-wide text-slate-900">
              RiskShield 盾脉
              <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-700 border border-sky-200">
                v3.0
              </span>
            </div>
            <div className="text-[11px] text-slate-500">安全风控中台 · 三大中台之一</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const selected = active === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActive(item.key)}
                className={`group relative flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  selected
                    ? 'border border-sky-200 bg-gradient-to-r from-sky-50 to-blue-50/60 text-blue-700 shadow-xs'
                    : 'border border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                {selected && (
                  <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-gradient-to-b from-blue-600 to-sky-400" />
                )}
                <span className={`mt-0.5 transition ${selected ? 'text-blue-600' : 'text-slate-400 group-hover:text-blue-600'}`}>
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">{item.label}</div>
                  <div className={`mt-0.5 truncate text-[11px] ${selected ? 'text-sky-700/80' : 'text-slate-400'}`}>
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* 底部生态端口与 RBAC 角色切换 */}
        <div className="border-t border-slate-100 p-3.5 text-xs">
          <div className="mb-2 flex items-center gap-1.5 text-slate-500">
            <UserCheck className="h-3.5 w-3.5 text-blue-600" />
            <span className="font-medium">RBAC 演示角色切换</span>
          </div>
          <select
            value={user?.username ?? 'admin'}
            onChange={(e) => {
              const target = DEMO_USERS.find((u) => u.username === e.target.value);
              if (target) void handleSwitchRole(target.username, target.password);
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            {DEMO_USERS.map((u) => (
              <option key={u.username} value={u.username}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 text-[11px] text-slate-500">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> 数据中台 EDP
              </span>
              <span className="font-mono text-slate-700">:5174</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> 评测中台 EvalMesh
              </span>
              <span className="font-mono text-slate-700">:4100 / :5173</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-blue-700">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> 安全风控 RiskShield
              </span>
              <span className="font-mono font-semibold text-blue-700">:4200 / :5175</span>
            </div>
          </div>
        </div>
      </aside>

      {/* 主内容区域 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 bg-white/85 px-6 py-3 backdrop-blur-md">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">{activeNav?.label}</h1>
            <p className="text-xs text-slate-500">{activeNav?.desc}</p>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <button
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-slate-500 transition hover:border-sky-300 hover:bg-white hover:text-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">搜索模块或快捷操作...</span>
              <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                Ctrl K
              </kbd>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
                sseConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <Radio className={`h-3 w-3 ${sseConnected ? 'animate-pulse text-emerald-500' : 'text-amber-500'}`} />
              {sseConnected ? 'SSE 实时流在线' : '重连中'}
            </span>

            {user && (
              <span className="rounded-xl border border-slate-200 bg-white px-3 py-1 text-slate-700 shadow-xs">
                {user.displayName} · <span className="font-mono font-semibold text-blue-600">{user.role}</span>
              </span>
            )}
          </div>
        </header>

        {/* 多语义浅色 Toast 提示栈 */}
        <div className="pointer-events-none fixed right-6 top-16 z-50 flex flex-col gap-2">
          {toasts.map((t) => {
            const toneCls = {
              info: 'border-sky-200 bg-white text-slate-800',
              success: 'border-emerald-200 bg-white text-emerald-800',
              warn: 'border-amber-200 bg-white text-amber-800',
              danger: 'border-rose-200 bg-white text-rose-800',
            }[t.tone];
            return (
              <div
                key={t.id}
                className={`animate-toast-in pointer-events-auto flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs shadow-lg ${toneCls}`}
              >
                {t.tone === 'danger' ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                )}
                <span>{t.message}</span>
              </div>
            );
          })}
        </div>

        <main className="flex-1 overflow-y-auto p-6">
          {active === 'overview' && (
            <OverviewPage
              onNavigate={setActive}
              onNotify={(m) => showToast(m, 'success')}
              liveEventTick={liveEventTick}
              latestLiveEvent={latestLiveEvent}
            />
          )}
          {active === 'sandbox' && <SandboxPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'policies' && <PoliciesPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'watchlists' && <WatchlistsPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'incidents' && <IncidentsPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'apps' && <AppsPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'trimesh' && <TriMeshPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'audit' && <AuditPage onNotify={(m) => showToast(m, 'success')} />}
        </main>
      </div>

      {/* Ctrl+K 全局快捷命令面板（浅色版） */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/30 pt-24 backdrop-blur-xs"
          onClick={() => setCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
              <Command className="h-4 w-4 text-blue-600" />
              <input
                autoFocus
                placeholder="输入模块名称或快捷指令（如：演练、策略、三台、审计验真）..."
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd.id}
                  onClick={() => {
                    setCmdOpen(false);
                    void cmd.run();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-sky-50"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-900">{cmd.label}</div>
                    <div className="text-[11px] text-slate-500">{cmd.desc}</div>
                  </div>
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-500">
                    {cmd.group}
                  </span>
                </button>
              ))}
              {quickCommands.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">未匹配到对应模块或命令</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
