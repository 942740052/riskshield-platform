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
    <div className={`soc-card rounded-2xl border border-slate-200/90 ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {icon && (
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-600">
                {icon}
              </div>
            )}
            <div>
              {title && <h3 className="text-sm font-semibold tracking-tight text-slate-900">{title}</h3>}
              {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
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
  ALLOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SANITIZE: 'bg-sky-50 text-sky-700 border-sky-200',
  RATE_LIMIT: 'bg-amber-50 text-amber-700 border-amber-200',
  CHALLENGE: 'bg-orange-50 text-orange-700 border-orange-200',
  BLOCK: 'bg-rose-50 text-rose-700 border-rose-200',
  ENFORCE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SHADOW: 'bg-violet-50 text-violet-700 border-violet-200',
  DISABLED: 'bg-slate-100 text-slate-500 border-slate-200',
  CRITICAL: 'bg-rose-100 text-rose-700 border-rose-300',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OPEN: 'bg-rose-50 text-rose-700 border-rose-200',
  INVESTIGATING: 'bg-amber-50 text-amber-700 border-amber-200',
  MITIGATED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FALSE_POSITIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  BLACKLIST: 'bg-rose-50 text-rose-700 border-rose-200',
  WHITELIST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  GRAYLIST: 'bg-amber-50 text-amber-700 border-amber-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PAUSED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const cls = ACTION_STYLE[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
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
    default: 'text-slate-900',
    danger: 'text-rose-600',
    success: 'text-emerald-600',
    warn: 'text-amber-600',
    info: 'text-sky-600',
  }[tone];

  const accentBar = {
    default: 'from-slate-400/70 to-slate-200/0',
    danger: 'from-rose-500 to-rose-200/0',
    success: 'from-emerald-500 to-emerald-200/0',
    warn: 'from-amber-500 to-amber-200/0',
    info: 'from-sky-500 to-blue-200/0',
  }[tone];

  const iconBg = {
    default: 'bg-slate-100 text-slate-600 border border-slate-200',
    danger: 'bg-rose-50 text-rose-600 border border-rose-200',
    success: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
    warn: 'bg-amber-50 text-amber-600 border border-amber-200',
    info: 'bg-sky-50 text-sky-600 border border-sky-200',
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`soc-card relative overflow-hidden rounded-2xl border border-slate-200/90 p-4 ${
        onClick ? 'soc-card-hover cursor-pointer' : ''
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${accentBar}`} />
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-medium">{label}</span>
        {icon && <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${iconBg}`}>{icon}</span>}
      </div>
      <div className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${toneColor}`}>{value}</div>
      {sub && <div className="mt-1.5 text-[11px] text-slate-500">{sub}</div>}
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
  const arcLen = circumference * 0.75;
  const offset = arcLen - (clamped / 100) * arcLen;
  const strokeColor =
    clamped >= 80 ? '#e11d48' : clamped >= 55 ? '#ea580c' : clamped >= 25 ? '#d97706' : '#059669';

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-[225deg]">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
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
          }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-2">
        <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">{clamped}</span>
        <span className="text-[10px] text-slate-500">{label}</span>
      </div>
    </div>
  );
}

/**
 * 右侧滑出诊断详情抽屉（浅色清爽版）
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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-xs" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 font-mono text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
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
      'bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white border-blue-600/20 shadow-sm shadow-blue-500/20',
    secondary: 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 shadow-xs',
    danger: 'bg-rose-600 hover:bg-rose-500 text-white border-rose-600/20 shadow-sm shadow-rose-500/15',
    ghost: 'bg-transparent hover:bg-slate-100 text-slate-600 border-transparent',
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
