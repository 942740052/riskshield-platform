import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export const SCENE_LABELS: Record<string, string> = {
  LLM_INPUT: 'AI 提示词输入',
  LLM_OUTPUT: 'AI 生成输出',
  SQL_QUERY: 'SQL 安全查询',
  TRANSACTION: '交易反欺诈',
  AUTH_LOGIN: '登录防爆破',
  API_INGRESS: '通用接口准入',
  DATA_EXPORT: '数据导出保护',
};

export const ACTION_LABELS: Record<string, string> = {
  ALLOW: '放行 ALLOW',
  SANITIZE: '脱敏 SANITIZE',
  RATE_LIMIT: '限流 RATE_LIMIT',
  CHALLENGE: '复核 CHALLENGE',
  BLOCK: '阻断 BLOCK',
};

export function Card({
  title,
  subtitle,
  action,
  icon,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`soc-card rounded-2xl border border-slate-800/90 ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                {icon}
              </div>
            )}
            <div>
              {title && <h3 className="text-sm font-semibold tracking-tight text-slate-100">{title}</h3>}
              {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

const ACTION_STYLE: Record<string, string> = {
  ALLOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 shadow-[0_0_12px_-4px_rgba(16,185,129,0.45)]',
  SANITIZE: 'bg-sky-500/15 text-sky-300 border-sky-500/35 shadow-[0_0_12px_-4px_rgba(14,165,233,0.45)]',
  RATE_LIMIT: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  CHALLENGE: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  BLOCK: 'bg-rose-500/15 text-rose-300 border-rose-500/40 shadow-[0_0_12px_-4px_rgba(244,63,94,0.5)]',
  ENFORCE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  SHADOW: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  DISABLED: 'bg-slate-700/40 text-slate-400 border-slate-700',
  CRITICAL: 'bg-rose-600/20 text-rose-300 border-rose-500/45',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  LOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  OPEN: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  INVESTIGATING: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  MITIGATED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  FALSE_POSITIVE: 'bg-slate-600/30 text-slate-300 border-slate-600',
  BLACKLIST: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  WHITELIST: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  GRAYLIST: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  ACTIVE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  PAUSED: 'bg-slate-700/40 text-slate-400 border-slate-700',
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const cls = ACTION_STYLE[value] ?? 'bg-slate-800 text-slate-300 border-slate-700';
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {label ?? value}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone = 'default',
  icon,
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'danger' | 'success' | 'warn' | 'info';
  icon?: React.ReactNode;
  onClick?: () => void;
}) {
  const toneColor = {
    default: 'text-white',
    danger: 'text-rose-400',
    success: 'text-emerald-400',
    warn: 'text-amber-400',
    info: 'text-cyan-300',
  }[tone];

  const accentBar = {
    default: 'from-slate-500/60 to-slate-700/0',
    danger: 'from-rose-500/80 to-rose-500/0',
    success: 'from-emerald-500/80 to-emerald-500/0',
    warn: 'from-amber-500/80 to-amber-500/0',
    info: 'from-cyan-400/80 to-blue-500/0',
  }[tone];

  const iconBg = {
    default: 'bg-slate-800 text-slate-300',
    danger: 'bg-rose-500/15 text-rose-400 border border-rose-500/25',
    success: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25',
    warn: 'bg-amber-500/15 text-amber-400 border border-amber-500/25',
    info: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/25',
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`soc-card relative overflow-hidden rounded-2xl border border-slate-800/90 p-4 ${
        onClick ? 'soc-card-hover cursor-pointer' : ''
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${accentBar}`} />
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-medium">{label}</span>
        {icon && <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBg}`}>{icon}</span>}
      </div>
      <div className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${toneColor}`}>{value}</div>
      {sub && <div className="mt-1.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

/**
 * SVG 风险分弧形仪表盘 (0 - 100)
 */
export function RiskGauge({ score, label = '综合风险分', size = 128 }: { score: number; label?: string; size?: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const arcLen = circumference * 0.75; // 270度仪表弧
  const offset = arcLen - (clamped / 100) * arcLen;
  const strokeColor =
    clamped >= 80 ? '#f43f5e' : clamped >= 55 ? '#fb923c' : clamped >= 25 ? '#fbbf24' : '#10b981';

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-[225deg]">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="rgba(30,41,59,0.9)"
          strokeWidth="10"
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeLinecap="round"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="10"
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{
            transition: 'stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease',
            filter: `drop-shadow(0 0 6px ${strokeColor}66)`,
          }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-2">
        <span className="font-mono text-2xl font-bold tabular-nums text-white">{clamped}</span>
        <span className="text-[10px] text-slate-400">{label}</span>
      </div>
    </div>
  );
}

/**
 * 右侧滑出诊断详情抽屉
 */
export function SlideDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 font-mono text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const v = {
    primary:
      'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white border-cyan-400/30 shadow-sm shadow-cyan-900/40',
    secondary: 'bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 border-slate-700/90',
    danger: 'bg-rose-600/90 hover:bg-rose-500 text-white border-rose-400/40',
    ghost: 'bg-transparent hover:bg-slate-800/80 text-slate-300 border-transparent',
  }[variant];
  const s = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm';

  return (
    <button
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${props.className ?? ''}`}
    >
      {children}
    </button>
  );
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}
