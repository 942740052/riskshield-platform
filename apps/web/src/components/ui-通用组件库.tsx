import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export const SCENE_LABELS: Record<string, string> = {
  LLM_INPUT: 'AI 提示词输入',
  LLM_OUTPUT: 'AI 生成输出',
  AGENT_TOOL_CALL: 'Agent 工具调用',
  SQL_QUERY: 'SQL 安全查询',
  TRANSACTION: '交易反欺诈',
  AUTH_LOGIN: '登录防爆破',
  API_INGRESS: '通用接口准入',
  DATA_EXPORT: '数据导出保护',
  UGC_CONTENT: 'UGC 内容审核',
  FILE_UPLOAD: '文件上传扫描',
  '*': '全类型通用兜底 (*)',
};

export const DOMAIN_LABELS: Record<string, string> = {
  AI_AGENT: 'AI Agent / 大模型',
  DATA_SQL: '数据中台 / SQL',
  BUSINESS_API: '业务 API / 交易',
  WEB_GENERAL: '通用 Web / UGC',
  CUSTOM: '红队对抗 / 自定义',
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
    <div className={`soc-card rounded-2xl border ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100/90 px-6 py-4">
          <div className="flex items-center gap-3">
            {icon && (
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                {icon}
              </div>
            )}
            <div>
              {title && <h3 className="text-[14px] font-semibold tracking-tight text-slate-900">{title}</h3>}
              {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-6">{children}</div>
    </div>
  );
}

/**
 * 简约 Apple/Linear 风格分段胶囊切换控件
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string; count?: number; icon?: React.ReactNode }>;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/60 p-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all duration-150 ${
              active
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                  active ? 'bg-slate-100 text-slate-700' : 'bg-slate-200/80 text-slate-500'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const ACTION_STYLE: Record<string, string> = {
  ALLOW: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  PASS: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  SANITIZE: 'bg-sky-50/90 text-sky-700 border-sky-200/80',
  RATE_LIMIT: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  WARN: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  CHALLENGE: 'bg-orange-50/90 text-orange-700 border-orange-200/80',
  BLOCK: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
  ENFORCE: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  SHADOW: 'bg-violet-50/90 text-violet-700 border-violet-200/80',
  DISABLED: 'bg-slate-100 text-slate-500 border-slate-200',
  CRITICAL: 'bg-rose-100/90 text-rose-700 border-rose-200',
  HIGH: 'bg-orange-50/90 text-orange-700 border-orange-200/80',
  MEDIUM: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  LOW: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  OPEN: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
  INVESTIGATING: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  MITIGATED: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  FALSE_POSITIVE: 'bg-slate-100 text-slate-600 border-slate-200',
  BLACKLIST: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
  WHITELIST: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  GRAYLIST: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  DELIVERED: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  FAILED: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
  PENDING: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
  ACTIVE: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  PAUSED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const cls = ACTION_STYLE[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}>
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
    info: 'text-blue-600',
  }[tone];

  const iconBg = {
    default: 'bg-slate-100 text-slate-600',
    danger: 'bg-rose-50 text-rose-600',
    success: 'bg-emerald-50 text-emerald-600',
    warn: 'bg-amber-50 text-amber-600',
    info: 'bg-sky-50 text-blue-600',
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`soc-card rounded-2xl border p-5 ${onClick ? 'soc-card-hover cursor-pointer' : ''}`}
    >
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-medium">{label}</span>
        {icon && <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${iconBg}`}>{icon}</span>}
      </div>
      <div className={`mt-3 text-[26px] font-semibold leading-none tracking-tight tabular-nums ${toneColor}`}>
        {value}
      </div>
      {sub && <div className="mt-2 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

/**
 * 极简圆弧仪表盘 (0 - 100)，支持风险模式(越高越红)和防御分模式(越高越绿)
 */
export function RiskGauge({
  score,
  label = '综合风险分',
  size = 128,
  invertColor = false,
}: {
  score: number;
  label?: string;
  size?: number;
  invertColor?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const arcLen = circumference * 0.75;
  const offset = arcLen - (clamped / 100) * arcLen;

  const strokeColor = invertColor
    ? clamped >= 90
      ? '#059669'
      : clamped >= 70
        ? '#d97706'
        : '#e11d48'
    : clamped >= 80
      ? '#e11d48'
      : clamped >= 55
        ? '#ea580c'
        : clamped >= 25
          ? '#d97706'
          : '#059669';

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-[225deg]">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="8.5"
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeLinecap="round"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8.5"
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 550ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease' }}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-2">
        <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">{clamped}</span>
        <span className="text-[10px] font-medium text-slate-500">{label}</span>
      </div>
    </div>
  );
}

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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[2px]" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in flex h-full w-full max-w-xl flex-col border-l border-slate-200/80 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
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
    primary: 'bg-blue-600 hover:bg-blue-500 text-white border-blue-600 shadow-sm shadow-blue-600/15 active:scale-[0.98]',
    secondary: 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/90 shadow-2xs active:scale-[0.98]',
    danger: 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 active:scale-[0.98]',
    ghost: 'bg-transparent hover:bg-slate-100 text-slate-600 border-transparent',
  }[variant];
  const s = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs';

  return (
    <button
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${props.className ?? ''}`}
    >
      {children}
    </button>
  );
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}
