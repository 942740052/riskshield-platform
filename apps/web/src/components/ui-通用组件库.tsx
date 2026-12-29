import React from 'react';

export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-slate-800 bg-slate-900/80 shadow-sm ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5">
          <div>
            {title && <h3 className="text-sm font-semibold text-slate-100">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

const ACTION_STYLE: Record<string, string> = {
  ALLOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  SANITIZE: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  RATE_LIMIT: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  CHALLENGE: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  BLOCK: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  ENFORCE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  SHADOW: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  DISABLED: 'bg-slate-700/40 text-slate-400 border-slate-700',
  CRITICAL: 'bg-rose-600/20 text-rose-300 border-rose-500/40',
  HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  LOW: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  OPEN: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  INVESTIGATING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  MITIGATED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  FALSE_POSITIVE: 'bg-slate-600/30 text-slate-300 border-slate-600',
  BLACKLIST: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  WHITELIST: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  GRAYLIST: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DELIVERED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  PENDING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ACTIVE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  PAUSED: 'bg-slate-700/40 text-slate-400 border-slate-700',
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const cls = ACTION_STYLE[value] ?? 'bg-slate-800 text-slate-300 border-slate-700';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cls}`}>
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
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'default' | 'danger' | 'success' | 'warn' | 'info';
  icon?: React.ReactNode;
}) {
  const toneColor = {
    default: 'text-slate-100',
    danger: 'text-rose-400',
    success: 'text-emerald-400',
    warn: 'text-amber-400',
    info: 'text-cyan-400',
  }[tone];

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        {icon && <span className="text-slate-500">{icon}</span>}
      </div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${toneColor}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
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
    primary: 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-500/50',
    secondary: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700',
    danger: 'bg-rose-600/90 hover:bg-rose-500 text-white border-rose-500/50',
    ghost: 'bg-transparent hover:bg-slate-800 text-slate-300 border-transparent',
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
