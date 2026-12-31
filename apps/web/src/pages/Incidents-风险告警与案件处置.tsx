import React, { useEffect, useState } from 'react';
import { CheckCircle, Send, ShieldBan } from 'lucide-react';
import type { IncidentStatus, RiskIncident, UserRole } from '@riskshield/shared';
import { INCIDENT_STATUSES } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import { Badge, Button, Card, formatTime } from '../components/ui-通用组件库';

export function IncidentsPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [incidents, setIncidents] = useState<RiskIncident[]>([]);
  const [filter, setFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    setIncidents(await api.listIncidents(filter || undefined));
  };

  useEffect(() => {
    void load();
  }, [filter]);

  const dispose = async (
    inc: RiskIncident,
    status: IncidentStatus,
    extra: { addToBlacklist?: boolean; pushToEvalMesh?: boolean } = {}
  ) => {
    try {
      await api.updateIncident(inc.id, {
        status,
        resolutionNote: notes[inc.id] ?? inc.resolutionNote ?? `控制台处置为 ${status}`,
        ...extra,
      });
      onNotify(
        `工单 ${inc.incidentNo} 已更新为 ${status}${extra.addToBlacklist ? ' 并拉黑实体' : ''}${extra.pushToEvalMesh ? ' 并推送样本至评测中台' : ''}`
      );
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '工单处置失败');
    }
  };

  return (
    <Card
      title="高危风险告警与案件处置台"
      subtitle="支持闭环处置、一键实体拉黑及红队/误报样本回流至 EvalMesh 评测中台"
      action={
        <div className="flex gap-1.5">
          {['', ...INCIDENT_STATUSES].map((s) => (
            <button
              key={s || 'ALL'}
              onClick={() => setFilter(s)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                filter === s ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s || '全部'}
            </button>
          ))}
        </div>
      }
    >
      <div className="space-y-4">
        {incidents.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">当前筛选条件下暂无风险工单</div>
        ) : (
          incidents.map((inc) => (
            <div key={inc.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-blue-700">{inc.incidentNo}</span>
                    <Badge value={inc.severity} />
                    <Badge value={inc.status} />
                    <span className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700">
                      {inc.appCode}
                    </span>
                    {inc.syncedToEvalMesh && (
                      <span className="rounded border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                        已回流 EvalMesh
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900">{inc.title}</div>
                  <p className="mt-1 text-slate-600">{inc.summary}</p>
                </div>
                <div className="shrink-0 text-right text-slate-500">
                  <div>
                    风险分: <span className="font-mono text-base font-bold text-rose-600">{inc.riskScore}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{formatTime(inc.createdAt)}</div>
                </div>
              </div>

              {inc.entityValue && (
                <div className="mt-2 font-mono text-[11px] text-slate-500">
                  关联实体:{' '}
                  <span className="font-semibold text-amber-700">
                    {inc.entityType} = {inc.entityValue}
                  </span>
                </div>
              )}

              {perms.canDisposeIncidents ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                  <input
                    placeholder="填写工单处置备注或复核结论..."
                    value={notes[inc.id] ?? inc.resolutionNote ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [inc.id]: e.target.value }))}
                    className="min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                  <Button size="sm" variant="secondary" onClick={() => void dispose(inc, 'MITIGATED')}>
                    <CheckCircle className="h-3.5 w-3.5" /> 标记已处置
                  </Button>
                  {inc.entityValue && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => void dispose(inc, 'MITIGATED', { addToBlacklist: true, pushToEvalMesh: true })}
                    >
                      <ShieldBan className="h-3.5 w-3.5" /> 处置 + 拉黑 + 回流评测
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void dispose(inc, 'FALSE_POSITIVE', { pushToEvalMesh: true })}
                  >
                    <Send className="h-3.5 w-3.5" /> 标为误报并回流
                  </Button>
                </div>
              ) : (
                <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
                  审计只读视图 · 处置结论：{inc.resolutionNote ?? '尚无人工处置备注'}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
