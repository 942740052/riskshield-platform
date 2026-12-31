import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Command,
  Eye,
  FileCheck2,
  FlaskConical,
  ListFilter,
  Lock,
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
import type { AuthUser, LivePlatformEvent, UserAccountSummary, UserRole } from '@riskshield/shared';
import { api, getAuthToken, setAuthToken } from './api/client-后端接口客户端';
import { PERMISSION_MATRIX_ROWS, ROLE_META } from './utils/rbac-角色权限矩阵';
import { Button, SegmentedControl, SlideDrawer } from './components/ui-通用组件库';
import { LoginPage } from './pages/Login-登录页';

const OverviewPage = lazy(() => import('./pages/Overview-安全态势总览').then((m) => ({ default: m.OverviewPage })));
const AssessmentsPage = lazy(() =>
  import('./pages/Assessments-全类型安全评测中枢').then((m) => ({ default: m.AssessmentsPage }))
);
const SandboxPage = lazy(() =>
  import('./pages/Sandbox-实时决策与AI护栏演练').then((m) => ({ default: m.SandboxPage }))
);
const PoliciesPage = lazy(() =>
  import('./pages/Policies-风控策略与规则引擎').then((m) => ({ default: m.PoliciesPage }))
);
const WatchlistsPage = lazy(() =>
  import('./pages/Watchlists-黑白名单与实体画像').then((m) => ({ default: m.WatchlistsPage }))
);
const IncidentsPage = lazy(() =>
  import('./pages/Incidents-风险告警与案件处置').then((m) => ({ default: m.IncidentsPage }))
);
const AppsPage = lazy(() =>
  import('./pages/Apps-多项目接入与密钥管理').then((m) => ({ default: m.AppsPage }))
);
const TriMeshPage = lazy(() =>
  import('./pages/TriMesh-三大中台联动中心').then((m) => ({ default: m.TriMeshPage }))
);
const AuditPage = lazy(() =>
  import('./pages/Audit-合规审计与链路溯源').then((m) => ({ default: m.AuditPage }))
);

function PageSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
      </div>
      <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
    </div>
  );
}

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

const DEMO_USERS: Array<{ username: string; password: string; role: UserRole; label: string }> = [
  { username: 'admin', password: 'RiskAdmin!2026', role: 'ADMIN', label: '安全风控总监 (ADMIN)' },
  { username: 'risk-ops', password: 'RiskOps!2026', role: 'RISK_OPS', label: '风控策略师 (RISK_OPS)' },
  { username: 'auditor', password: 'RiskAudit!2026', role: 'AUDITOR', label: '合规审计员 (AUDITOR)' },
];

export default function App() {
  const [active, setActive] = useState<NavKey>('overview');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [latestLiveEvent, setLatestLiveEvent] = useState<LivePlatformEvent | null>(null);
  const [liveEventTick, setLiveEventTick] = useState(0);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [rbacDrawerOpen, setRbacDrawerOpen] = useState(false);
  const [rbacTab, setRbacTab] = useState<'matrix' | 'security' | 'users'>('matrix');

  // 账号改密与管理员用户管理状态
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [usersList, setUsersList] = useState<UserAccountSummary[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUserPwd, setNewUserPwd] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('RISK_OPS');

  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const currentRole: UserRole = user?.role ?? 'ADMIN';
  const roleMeta = ROLE_META[currentRole];

  const showToast = (message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  // 切换页面时主画布平滑回到顶部，左侧导航栏始终锁定不动
  const navigateTo = (tab: NavKey) => {
    setActive(tab);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const onUnauthorized = () => {
      setAuthToken(null);
      setUser(null);
      setAuthRequired(true);
    };
    window.addEventListener('rs:unauthorized', onUnauthorized);
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setAuthRequired(false);
      })
      .catch(() => {
        setUser(null);
        setAuthRequired(true);
      });
    return () => window.removeEventListener('rs:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (authRequired) return;
    const token = getAuthToken();
    const url = token ? `/api/v1/stream/events?token=${encodeURIComponent(token)}` : '/api/v1/stream/events';
    const es = new EventSource(url);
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
  }, [authRequired, user?.id]);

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
      showToast(`已切换为【${res.user.displayName} · ${res.user.role}】，界面权限已实时同步`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : '身份切换失败', 'danger');
    }
  };

  const loadUsers = async () => {
    if (currentRole !== 'ADMIN') return;
    try {
      setUsersList(await api.listUsers());
    } catch {
      setUsersList([]);
    }
  };

  useEffect(() => {
    if (rbacDrawerOpen && rbacTab === 'users' && currentRole === 'ADMIN') {
      void loadUsers();
    }
  }, [rbacDrawerOpen, rbacTab, currentRole]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 10) {
      showToast('新密码长度至少为 10 位', 'danger');
      return;
    }
    if (newPwd !== confirmPwd) {
      showToast('两次输入的新密码不一致', 'danger');
      return;
    }
    setPwdBusy(true);
    try {
      const res = await api.changePassword(curPwd, newPwd);
      setAuthToken(res.token);
      setUser(res.user);
      setCurPwd('');
      setNewPwd('');
      setConfirmPwd('');
      showToast('密码已更新（scrypt 加密），其余历史登录凭证已立即吊销', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '修改密码失败', 'danger');
    } finally {
      setPwdBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setRbacDrawerOpen(false);
    showToast('当前会话已安全退出并吊销令牌', 'info');
    try {
      const me = await api.getMe();
      setUser(me.user);
    } catch {
      setUser(null);
      setAuthRequired(true);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({
        username: newUsername.trim(),
        displayName: newDisplayName.trim(),
        password: newUserPwd,
        role: newUserRole,
      });
      setNewUsername('');
      setNewDisplayName('');
      setNewUserPwd('');
      showToast('新账号创建成功', 'success');
      void loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '创建账号失败', 'danger');
    }
  };

  const quickCommands = [
    ...NAV_ITEMS.map((n) => ({
      id: `nav_${n.key}`,
      group: n.group,
      label: n.label,
      desc: n.desc,
      run: () => navigateTo(n.key),
    })),
    {
      id: 'act_rbac_matrix',
      group: '快捷指令',
      label: '查看 RBAC 三角色权限矩阵',
      desc: '对比 ADMIN / RISK_OPS / AUDITOR 权限边界并快速切换',
      run: () => setRbacDrawerOpen(true),
    },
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
        navigateTo('audit');
      },
    },
  ].filter(
    (c) =>
      !cmdQuery.trim() ||
      c.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      c.desc.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  const activeNav = NAV_ITEMS.find((n) => n.key === active);

  if (authRequired) {
    return (
      <LoginPage
        onLoggedIn={(loggedUser) => {
          setUser(loggedUser);
          setAuthRequired(false);
        }}
      />
    );
  }

  return (
    /* 锁定整屏高度 h-screen overflow-hidden：侧栏与顶栏永久固定，仅右侧主内容区独立滚动 */
    <div className="flex h-screen overflow-hidden text-slate-900">
      {/* 左侧永久固定导航栏 */}
      <aside className="flex h-full w-60 shrink-0 flex-col border-r border-slate-200/75 bg-white/95 backdrop-blur-md">
        <div className="flex shrink-0 items-center gap-3 px-5 py-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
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
                      onClick={() => navigateTo(item.key)}
                      className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-all duration-150 ${
                        selected
                          ? 'bg-blue-50 font-medium text-blue-700 ring-1 ring-blue-100/80'
                          : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900'
                      }`}
                    >
                      <span className={selected ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-700'}>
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

        {/* 固定在左下角的 RBAC 角色切换与权限摘要 */}
        <div className="shrink-0 border-t border-slate-100 bg-slate-50/50 p-3.5 text-xs">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-medium text-slate-500">
              <UserCheck className="h-3.5 w-3.5 text-slate-600" /> RBAC 角色
            </span>
            <button
              onClick={() => setRbacDrawerOpen(true)}
              className="text-[11px] font-medium text-blue-600 hover:text-blue-700"
            >
              权限矩阵
            </button>
          </div>
          <select
            value={user?.username ?? 'admin'}
            onChange={(e) => {
              const target = DEMO_USERS.find((u) => u.username === e.target.value);
              if (target) void handleSwitchRole(target.username, target.password);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition focus:border-slate-400 focus:outline-none"
          >
            {DEMO_USERS.map((u) => (
              <option key={u.username} value={u.username}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[10px] leading-relaxed text-slate-500 ring-1 ring-slate-200/70">
            {currentRole === 'ADMIN' && '全权限：策略 / 处置 / 密钥轮换 / 永久删除'}
            {currentRole === 'RISK_OPS' && '日常运营：可编排与处置，无密钥轮换/删除权'}
            {currentRole === 'AUDITOR' && '只读监督：仅核查态势、仿真与审计链验真'}
          </div>
        </div>
      </aside>

      {/* 右侧主容器：顶栏固定，内部主区域独立滚动 */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 bg-white/85 px-7 py-3.5 backdrop-blur-xl">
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

            {/* 可点击角色身份胶囊，直达 RBAC 权限矩阵 */}
            <button
              onClick={() => setRbacDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition hover:opacity-90 ${roleMeta.badgeCls}`}
              title="点击查看当前角色权限边界与切换角色"
            >
              {currentRole === 'AUDITOR' ? <Eye className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
              <span>{roleMeta.shortTag}</span>
            </button>
          </div>
        </header>

        {/* 非 ADMIN 角色顶部极简权限提示条（让三权分立清晰可见） */}
        {currentRole === 'AUDITOR' && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/90 px-7 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 text-amber-600" />
              <span>
                当前处于 <strong>合规审计只读监督模式 (AUDITOR)</strong>：全站写入/修改/删除操作已锁定，实时演练自动开启 Dry-Run 不污染生产数据。
              </span>
            </div>
            <button
              onClick={() => setRbacDrawerOpen(true)}
              className="shrink-0 font-medium text-amber-800 underline hover:text-amber-950"
            >
              查看权限说明
            </button>
          </div>
        )}
        {currentRole === 'RISK_OPS' && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-200/70 bg-sky-50/80 px-7 py-2 text-xs text-sky-900">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-sky-600" />
              <span>
                当前为 <strong>风控策略师视角 (RISK_OPS)</strong>：可编排策略、维护名单与处置工单；「应用密钥轮换」与「永久删除名单」受三权分立保护，仅限 ADMIN 执行。
              </span>
            </div>
            <button
              onClick={() => setRbacDrawerOpen(true)}
              className="shrink-0 font-medium text-sky-800 underline hover:text-sky-950"
            >
              查看权限矩阵
            </button>
          </div>
        )}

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

        {/* 唯一独立滚动容器 */}
        <div ref={mainScrollRef} className="flex-1 overflow-y-auto">
          <main key={active} className="animate-page-enter mx-auto w-full max-w-[1440px] p-7">
            <Suspense fallback={<PageSkeleton />}>
              {active === 'overview' && (
                <OverviewPage
                  onNavigate={navigateTo}
                  onNotify={(m) => showToast(m, 'success')}
                  liveEventTick={liveEventTick}
                  latestLiveEvent={latestLiveEvent}
                />
              )}
              {active === 'assessments' && (
                <AssessmentsPage role={currentRole} onNotify={(m) => showToast(m, 'success')} />
              )}
              {active === 'sandbox' && (
                <SandboxPage role={currentRole} onNotify={(m) => showToast(m, 'info')} />
              )}
              {active === 'policies' && (
                <PoliciesPage role={currentRole} onNotify={(m) => showToast(m, 'success')} />
              )}
              {active === 'watchlists' && (
                <WatchlistsPage role={currentRole} onNotify={(m) => showToast(m, 'info')} />
              )}
              {active === 'incidents' && (
                <IncidentsPage role={currentRole} onNotify={(m) => showToast(m, 'success')} />
              )}
              {active === 'apps' && (
                <AppsPage role={currentRole} onNotify={(m) => showToast(m, 'success')} />
              )}
              {active === 'trimesh' && (
                <TriMeshPage role={currentRole} onNotify={(m) => showToast(m, 'info')} />
              )}
              {active === 'audit' && <AuditPage onNotify={(m) => showToast(m, 'success')} />}
            </Suspense>
          </main>
        </div>
      </div>

      {/* RBAC 三角色权限与账号安全抽屉 */}
      <SlideDrawer
        open={rbacDrawerOpen}
        title="RBAC 权限体系与账号安全"
        subtitle="前后端双重鉴权、scrypt 强密码哈希、令牌版本吊销与多账号管理"
        onClose={() => setRbacDrawerOpen(false)}
      >
        <div className="space-y-5 text-xs">
          <SegmentedControl
            value={rbacTab}
            onChange={setRbacTab}
            options={[
              { value: 'matrix', label: '权限矩阵' },
              { value: 'security', label: '密码与会话' },
              ...(currentRole === 'ADMIN' ? [{ value: 'users' as const, label: '账号管理' }] : []),
            ]}
          />

          {rbacTab === 'matrix' && (
            <div className="space-y-6">
              {/* 一键切换三角色卡片 */}
              <div className="grid grid-cols-1 gap-3">
                {DEMO_USERS.map((u) => {
                  const meta = ROLE_META[u.role];
                  const isCurrent = currentRole === u.role;
                  return (
                    <button
                      key={u.role}
                      onClick={() => void handleSwitchRole(u.username, u.password)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        isCurrent
                          ? 'border-blue-300 bg-blue-50/50 ring-1 ring-blue-200/60'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{meta.label}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeCls}`}>
                            {u.role}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500">
                          {isCurrent ? '当前生效' : '点击切换'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-600">{meta.summary}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {meta.restrictions.map((r) => (
                          <span key={r} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                            {r}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 完整权限边界对照表 */}
              <div>
                <div className="mb-2 font-semibold text-slate-900">全平台操作权限矩阵</div>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">能力项</th>
                        <th className="px-2.5 py-2 font-medium">ADMIN</th>
                        <th className="px-2.5 py-2 font-medium">RISK_OPS</th>
                        <th className="px-2.5 py-2 font-medium">AUDITOR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {PERMISSION_MATRIX_ROWS.map((row) => (
                        <tr key={row.capability}>
                          <td className="px-3 py-2 text-slate-700">{row.capability}</td>
                          <td className="px-2.5 py-2 font-medium text-emerald-700">{row.admin}</td>
                          <td
                            className={`px-2.5 py-2 font-medium ${
                              row.ops.includes('禁止') ? 'text-rose-500' : 'text-sky-700'
                            }`}
                          >
                            {row.ops}
                          </td>
                          <td
                            className={`px-2.5 py-2 font-medium ${
                              row.auditor.includes('禁止') ? 'text-rose-500' : 'text-amber-700'
                            }`}
                          >
                            {row.auditor}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {rbacTab === 'security' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="font-semibold text-slate-900">当前登录身份</div>
                <div className="mt-1.5 text-slate-600">
                  账号 <span className="font-mono font-semibold text-slate-900">{user?.username ?? 'admin'}</span> ·{' '}
                  {user?.displayName ?? '安全风控总监'}（{currentRole}）
                </div>
                <div className="mt-3">
                  <Button size="sm" variant="danger" onClick={() => void handleLogout()}>
                    退出登录并吊销旧令牌
                  </Button>
                </div>
              </div>

              <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="font-semibold text-slate-900">自助修改密码（scrypt 加密）</div>
                <p className="text-[11px] text-slate-500">
                  修改成功后将递增令牌版本号（token_version），所有其他终端的旧 Token 立即失效。
                </p>
                <div>
                  <label className="mb-1 block text-slate-600">当前密码</label>
                  <input
                    required
                    type="password"
                    value={curPwd}
                    onChange={(e) => setCurPwd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-blue-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-600">新密码（至少 10 位）</label>
                  <input
                    required
                    type="password"
                    minLength={10}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-blue-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-600">确认新密码</label>
                  <input
                    required
                    type="password"
                    minLength={10}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-blue-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <Button type="submit" disabled={pwdBusy} className="w-full">
                  {pwdBusy ? '正在更新密码...' : '更新密码并吊销旧会话'}
                </Button>
              </form>
            </div>
          )}

          {rbacTab === 'users' && currentRole === 'ADMIN' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">已纳管控制台账号（{usersList.length}）</div>
                {usersList.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">{acc.username}</span>
                        <span className="text-slate-500">{acc.displayName}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                        token_v{acc.tokenVersion} · 创建于 {acc.createdAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={acc.role}
                        onChange={async (e) => {
                          try {
                            await api.updateUserRole(acc.id, { role: e.target.value as UserRole });
                            showToast(`已调整 ${acc.username} 角色并吊销旧会话`, 'success');
                            void loadUsers();
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : '更新角色失败', 'danger');
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="RISK_OPS">RISK_OPS</option>
                        <option value="AUDITOR">AUDITOR</option>
                      </select>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await api.updateUserRole(acc.id, { revokeSessions: true });
                          showToast(`已强制下线 ${acc.username} 全部会话`, 'info');
                          void loadUsers();
                        }}
                      >
                        强制下线
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={(e) => void handleCreateAccount(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="font-semibold text-slate-900">新建控制台账号</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="用户名 (如 ops_zhang)"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs focus:border-blue-400 focus:outline-none"
                  />
                  <input
                    required
                    placeholder="显示名称"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-blue-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="password"
                    minLength={10}
                    placeholder="初始密码 (至少10位)"
                    value={newUserPwd}
                    onChange={(e) => setNewUserPwd(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-blue-400 focus:outline-none"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-blue-400 focus:outline-none"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="RISK_OPS">RISK_OPS</option>
                    <option value="AUDITOR">AUDITOR</option>
                  </select>
                </div>
                <Button type="submit" size="sm" className="w-full">
                  创建账号
                </Button>
              </form>
            </div>
          )}
        </div>
      </SlideDrawer>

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
                placeholder="输入模块名称或指令（如：评测中枢、权限矩阵、策略、演练）..."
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
