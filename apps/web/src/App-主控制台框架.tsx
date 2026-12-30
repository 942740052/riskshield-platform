import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Command,
  FileCheck2,
  FlaskConical,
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
import { AssessmentsPage } from './pages/Assessments-全类型安全评测中枢';
import { SandboxPage } from './pages/Sandbox-实时决策与AI护栏演练';
import { PoliciesPage } from './pages/Policies-风控策略与规则引擎';
import { WatchlistsPage } from './pages/Watchlists-黑白名单与实体画像';
import { IncidentsPage } from './pages/Incidents-风险告警与案件处置';
import { AppsPage } from './pages/Apps-多项目接入与密钥管理';
import { TriMeshPage } from './pages/TriMesh-三大中台联动中心';
import { AuditPage } from './pages/Audit-合规审计与链路溯源';

export type NavKey =
  | 'overview'
  | 'assessments'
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

interface NavItem {
  key: NavKey;
  group: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'overview', group: '中枢核心', label: '安全态势总览', desc: '全生态实时安全水位与趋势', icon: <Activity className="h-4 w-4" /> },
  { key: 'assessments', group: '中枢核心', label: '通用评测中枢', desc: '全类型安全基线一键回归与打分', icon: <FlaskConical className="h-4 w-4" /> },
  { key: 'sandbox', group: '中枢核心', label: '实时决策演练', desc: 'AI / SQL / Web / 交易毫秒沙箱', icon: <PlayCircle className="h-4 w-4" /> },

  { key: 'policies', group: '策略与资产', label: '风控策略引擎', desc: '四级路由、护栏热配与回溯回滚', icon: <Sliders className="h-4 w-4" /> },
  { key: 'watchlists', group: '策略与资产', label: '名单与实体画像', desc: '黑白灰名单与 360° 风险信用', icon: <ListFilter className="h-4 w-4" /> },
  { key: 'incidents', group: '策略与资产', label: '风险工单处置', desc: '告警闭环、一键拉黑与样本回流', icon: <AlertTriangle className="h-4 w-4" /> },

  { key: 'apps', group: '协同与合规', label: '多项目接入中心', desc: '全生态密钥与跨语言 SDK', icon: <Boxes className="h-4 w-4" /> },
  { key: 'trimesh', group: '协同与合规', label: '三大中台联动', desc: 'EDP 数仓 & EvalMesh 动态拓扑', icon: <Network className="h-4 w-4" /> },
  { key: 'audit', group: '协同与合规', label: '合规审计哈希链', desc: 'SHA-256 防篡改溯源与验真', icon: <FileCheck2 className="h-4 w-4" /> },
];

const NAV_GROUPS = ['中枢核心', '策略与资产', '协同与合规'] as const;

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
        // ignore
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
      group: n.group,
      label: n.label,
      desc: n.desc,
      run: () => setActive(n.key),
    })),
    {
      id: 'act_verify_audit',
      group: '快捷指令',
      label: '立即执行全链 SHA-256 审计验真',
      desc: '校验全部操作记录哈希链完整无篡改',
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
      group: '快捷指令',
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
      {/* 极简分组式白色侧边导航 */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200/70 bg-white/90 backdrop-blur-md">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[14px] font-bold tracking-tight text-slate-900">
              RiskShield
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
                中枢
              </span>
            </div>
            <div className="text-[11px] text-slate-400">盾脉全类型安全风控</div>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
          {NAV_GROUPS.map((group) => (
            <div key={group}>
              <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {group}
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const selected = active === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => setActive(item.key)}
                      className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-all duration-150 ${
                        selected
                          ? 'bg-slate-900 font-medium text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                      }`}
                    >
                      <span className={selected ? 'text-sky-300' : 'text-slate-400 group-hover:text-slate-700'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* 精简底部身份与三台状态 */}
        <div className="border-t border-slate-100 p-3.5 text-xs">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            <UserCheck className="h-3.5 w-3.5" />
            <span>角色视图</span>
          </div>
          <select
            value={user?.username ?? 'admin'}
            onChange={(e) => {
              const target = DEMO_USERS.find((u) => u.username === e.target.value);
              if (target) void handleSwitchRole(target.username, target.password);
            }}
            className="w-full rounded-xl border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 transition focus:border-slate-400 focus:bg-white focus:outline-none"
          >
            {DEMO_USERS.map((u) => (
              <option key={u.username} value={u.username}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="mt-3 flex items-center justify-between px-1 text-[10px] text-slate-400">
            <span>EDP :5174</span>
            <span>·</span>
            <span>Eval :4100</span>
            <span>·</span>
            <span className="font-semibold text-slate-700">RS :4200</span>
          </div>
        </div>
      </aside>

      {/* 主内容区域 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 bg-white/75 px-7 py-3.5 backdrop-blur-xl">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[16px] font-semibold tracking-tight text-slate-900">{activeNav?.label}</h1>
            <span className="hidden text-xs text-slate-400 sm:inline">{activeNav?.desc}</span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <button
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-1.5 text-slate-500 transition hover:border-slate-300 hover:bg-white hover:text-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">快速跳转或执行指令</span>
              <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-200">
                ⌘K
              </kbd>
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                sseConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              <Radio className={`h-3 w-3 ${sseConnected ? 'animate-pulse text-emerald-500' : 'text-amber-500'}`} />
              {sseConnected ? '实时流' : '重连'}
            </span>

            {user && (
              <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-700 sm:inline">
                {user.displayName}
              </span>
            )}
          </div>
        </header>

        {/* 轻盈 Toast 提示 */}
        <div className="pointer-events-none fixed right-6 top-16 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="animate-toast-in pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-xs text-slate-800 shadow-lg backdrop-blur-md"
            >
              {t.tone === 'danger' ? (
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              )}
              <span>{t.message}</span>
            </div>
          ))}
        </div>

        {/* 带丝滑入场动效的主画布 */}
        <main key={active} className="animate-page-enter mx-auto w-full max-w-[1440px] flex-1 p-7">
          {active === 'overview' && (
            <OverviewPage
              onNavigate={setActive}
              onNotify={(m) => showToast(m, 'success')}
              liveEventTick={liveEventTick}
              latestLiveEvent={latestLiveEvent}
            />
          )}
          {active === 'assessments' && <AssessmentsPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'sandbox' && <SandboxPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'policies' && <PoliciesPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'watchlists' && <WatchlistsPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'incidents' && <IncidentsPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'apps' && <AppsPage onNotify={(m) => showToast(m, 'success')} />}
          {active === 'trimesh' && <TriMeshPage onNotify={(m) => showToast(m, 'info')} />}
          {active === 'audit' && <AuditPage onNotify={(m) => showToast(m, 'success')} />}
        </main>
      </div>

      {/* Ctrl+K 全局命令面板 */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/20 pt-24 backdrop-blur-[2px]"
          onClick={() => setCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3.5">
              <Command className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                placeholder="输入模块名称或指令（如：评测中枢、策略、演练、审计）..."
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
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-900">{cmd.label}</div>
                    <div className="text-[11px] text-slate-500">{cmd.desc}</div>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">{cmd.group}</span>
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
