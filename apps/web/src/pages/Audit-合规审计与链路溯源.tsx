import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldX } from 'lucide-react';
import type { AuditLogEntry } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Button, Card, formatTime } from '../components/ui-通用组件库';

export function AuditPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [verify, setVerify] = useState<{
    valid: boolean;
    totalChecked: number;
    brokenAtSeq: number | null;
    reason?: string;
  } | null>(null);

  const load = async () => {
    const [list, v] = await Promise.all([api.listAuditLogs(80), api.verifyAuditChain()]);
    setLogs(list);
    setVerify(v);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleVerify = async () => {
    const v = await api.verifyAuditChain();
    setVerify(v);
    onNotify(v.valid ? `哈希链校验通过，共验证 ${v.totalChecked} 条审计记录` : `审计链异常：${v.reason}`);
  };

  return (
    <div className="space-y-6">
      {verify && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${
            verify.valid
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {verify.valid ? <ShieldCheck className="h-6 w-6 text-emerald-400" /> : <ShieldX className="h-6 w-6 text-rose-400" />}
            <div>
              <div className="text-sm font-semibold">
                {verify.valid ? 'SHA-256 不可篡改审计链完整可信' : '警告：审计链检测到篡改或断裂'}
              </div>
              <div className="mt-0.5 text-slate-300">
                已逐条重算核验 {verify.totalChecked} 条链式记录（每条记录哈希均绑定前序记录哈希，满足等保与金融级合规审计要求）
              </div>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => void handleVerify()}>
            重新执行全链验真
          </Button>
        </div>
      )}

      <Card title="合规操作审计流水" subtitle="涵盖策略发布、灰度切换、黑白名单修改、密钥轮换、工单处置与中台联动">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">时间</th>
                <th className="py-2 pr-3">操作人</th>
                <th className="py-2 pr-3">动作</th>
                <th className="py-2 pr-3">资源对象</th>
                <th className="py-2 pr-3">哈希指纹 (entryHash)</th>
                <th className="py-2">详情</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono text-slate-500">{log.seq}</td>
                  <td className="py-2 pr-3 font-mono text-slate-400">{formatTime(log.createdAt)}</td>
                  <td className="py-2 pr-3">
                    <span className="font-medium text-slate-200">{log.actor}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-cyan-400">{log.role}</span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-amber-300">{log.action}</td>
                  <td className="py-2 pr-3 font-mono text-slate-300">
                    {log.resourceType}:{log.resourceId}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-emerald-400">
                    {log.entryHash.slice(0, 16)}...
                  </td>
                  <td className="max-w-xs truncate py-2 font-mono text-[11px] text-slate-400">
                    {JSON.stringify(log.detail)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
