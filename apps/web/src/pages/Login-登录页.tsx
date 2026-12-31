import React, { useState } from 'react';
import { Lock, Shield, User } from 'lucide-react';
import type { AuthUser } from '@riskshield/shared';
import { api, setAuthToken } from '../api/client-后端接口客户端';
import { Button } from '../components/ui-通用组件库';

const DEV_QUICK_ACCOUNTS = [
  { username: 'admin', password: 'RiskAdmin!2026', label: '安全风控总监 (ADMIN)' },
  { username: 'risk-ops', password: 'RiskOps!2026', label: '风控策略师 (RISK_OPS)' },
  { username: 'auditor', password: 'RiskAudit!2026', label: '合规审计员 (AUDITOR)' },
];

export function LoginPage({ onLoggedIn }: { onLoggedIn: (user: AuthUser) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password);
      setAuthToken(res.token);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请检查账号或密码');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-slate-900">
      <div className="soc-card w-full max-w-md rounded-3xl border p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">RiskShield 安全风控中台</h1>
          <p className="mt-1 text-xs text-slate-500">当前环境已开启严格认证，请登录后访问控制台</p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4 text-xs">
          <div>
            <label className="mb-1.5 block font-medium text-slate-600">用户名</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                autoComplete="username"
                placeholder="请输入用户名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-medium text-slate-600">密码</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                type="password"
                autoComplete="current-password"
                placeholder="请输入密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
            {submitting ? '正在验证身份...' : '登录控制台'}
          </Button>
        </form>

        {import.meta.env.DEV && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="mb-2 text-center text-[11px] text-slate-400">开发环境快捷填充</div>
            <div className="flex flex-wrap justify-center gap-2">
              {DEV_QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword(acc.password);
                    setError(null);
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
