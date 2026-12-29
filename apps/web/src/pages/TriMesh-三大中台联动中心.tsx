import React, { useEffect, useState } from 'react';
import { Activity, ArrowRightLeft, DownloadCloud, RefreshCw, UploadCloud } from 'lucide-react';
import type { ConnectorProbeResult, TriMeshConnector, TriMeshEvent } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card, formatTime } from '../components/ui-通用组件库';

export function TriMeshPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [connectors, setConnectors] = useState<TriMeshConnector[]>([]);
  const [events, setEvents] = useState<TriMeshEvent[]>([]);
  const [probeResults, setProbeResults] = useState<Record<string, ConnectorProbeResult>>({});
  const [edpPreview, setEdpPreview] = useState<{ manifest: Record<string, unknown>; csvPreview: string } | null>(null);
  const [mockInbox, setMockInbox] = useState<
    Array<{ id: string; platform: string; eventType: string; payload: Record<string, unknown>; receivedAt: string }>
  >([]);

  const load = async () => {
    const [cs, evs, prev, inbox] = await Promise.all([
      api.listConnectors(),
      api.listMeshEvents(),
      api.getEdpPreview(),
      api.listMockInbox(),
    ]);
    setConnectors(cs);
    setEvents(evs);
    setEdpPreview(prev);
    setMockInbox(inbox);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSyncEdp = async () => {
    try {
      const res = await api.syncEdpSnapshot();
      onNotify(`已推送数据中台宽表快照 (${res.eventId})，状态: ${res.delivery.ok ? '成功' : '失败'}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '快照推送失败');
    }
  };

  const handlePullEdpThreats = async () => {
    try {
      const res = await api.pullEdpThreats();
      onNotify(
        `已从数据中台同步高危实体快照 [${res.lineageSnapshotId}]：拉取 ${res.fetchedCount} 条，新增入库 ${res.insertedCount} 条`
      );
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '拉取威胁情报失败');
    }
  };

  const handleProbe = async (conn: TriMeshConnector) => {
    try {
      const res = await api.probeConnector(conn.id);
      setProbeResults((prev) => ({ ...prev, [conn.id]: res }));
      onNotify(`${conn.name} 探活结果：${res.message}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '探活失败');
    }
  };

  return (
    <div className="space-y-6">
      {/* 三大中台架构协同卡片 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 text-xs">
          <div className="font-semibold text-blue-300">1. 数据中台 (enterprise-data-platform)</div>
          <p className="mt-1.5 text-slate-400">
            下游接收 <code className="text-slate-200">dws_risk_decision_summary</code> 宽表与 SHA-256 S3 清单；上游向风控中台推送离线高危实体血缘快照。
          </p>
        </div>
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4 text-xs">
          <div className="font-semibold text-cyan-200">2. 安全风控中台 (riskshield-platform)</div>
          <p className="mt-1.5 text-slate-300">
            实时守护全项目流量（AI护栏 / SQL拦截 / 反欺诈），所有 Outbox 投递均携带 <code className="text-cyan-200">X-RiskShield-Signature</code> HMAC 签名。
          </p>
        </div>
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 text-xs">
          <div className="font-semibold text-violet-300">3. 评测中台 (evalmesh-platform)</div>
          <p className="mt-1.5 text-slate-400">
            消费本平台实时捕获的红队攻击与误报样本自动沉淀回归评测集；安全评测未达标时自动回传触发风控策略收紧。
          </p>
        </div>
      </div>

      {/* 连接器配置 */}
      <Card
        title="三大中台双向连接器与实时探活"
        subtitle="支持一键探活连通性、下游宽表回流与上游 EDP 威胁情报拉取"
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> 刷新
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handlePullEdpThreats()}>
              <DownloadCloud className="h-3.5 w-3.5" /> 拉取 EDP 高危实体快照
            </Button>
            <Button size="sm" onClick={() => void handleSyncEdp()}>
              <UploadCloud className="h-3.5 w-3.5" /> 推送 EDP 宽表快照
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {connectors.map((c) => {
            const probe = probeResults[c.id];
            return (
              <div key={c.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-cyan-400" />
                    <span className="font-semibold text-white">{c.name}</span>
                  </div>
                  <Badge value={c.lastStatus ?? (c.enabled ? 'ACTIVE' : 'PAUSED')} />
                </div>
                <p className="mt-1.5 text-slate-400">{c.description}</p>
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300">
                  <span className="truncate">{c.endpointUrl}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="secondary" onClick={() => void handleProbe(c)}>
                      <Activity className="h-3 w-3" /> 探活
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await api.updateConnector(c.id, { enabled: !c.enabled });
                        onNotify(`连接器 ${c.name} 已${!c.enabled ? '启用' : '停用'}`);
                        void load();
                      }}
                    >
                      {c.enabled ? '停用' : '启用'}
                    </Button>
                  </div>
                </div>
                {probe && (
                  <div
                    className={`mt-2 rounded px-2.5 py-1 text-[11px] ${
                      probe.reachable
                        ? 'bg-emerald-500/10 text-emerald-300'
                        : 'bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    探活反馈：{probe.message}
                  </div>
                )}
                <div className="mt-2 text-[11px] text-slate-500">最近投递/探活: {formatTime(c.lastSyncAt)}</div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* EDP Manifest 同构导出预览 + 内置仿真收件箱 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="数据中台 EDP S3 同构清单预览"
          subtitle="GET /api/v1/open/export/edp-manifest & edp-csv（含 SHA-256 完整性校验）"
        >
          <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
            {edpPreview ? JSON.stringify(edpPreview.manifest, null, 2) : '加载中...'}
          </pre>
        </Card>

        <Card title="内置仿真中台收件箱 (Mock EDP & EvalMesh)" subtitle="验证 Outbox 真实 HTTP + HMAC 签名投递落地记录">
          <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {mockInbox.length === 0 ? (
              <div className="py-8 text-center text-slate-500">
                暂无仿真接收记录，点击上方「推送 EDP 宽表快照」或在演练台触发一次拦截即可观察实时回流
              </div>
            ) : (
              mockInbox.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-cyan-300">{m.platform}</span>
                    <span className="font-mono text-[11px] text-slate-500">{formatTime(m.receivedAt)}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-300">{m.eventType}</div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Outbox 投递事件历史 */}
      <Card title="三大中台联动事件日志 (Outbox / Inbound)" subtitle="支持失败事件一键重试，确保零数据丢失">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">时间</th>
                <th className="py-2 pr-3">方向</th>
                <th className="py-2 pr-3">目标中台</th>
                <th className="py-2 pr-3">事件类型</th>
                <th className="py-2 pr-3">状态</th>
                <th className="py-2 pr-3">HTTP</th>
                <th className="py-2">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono text-slate-400">{formatTime(ev.createdAt)}</td>
                  <td className="py-2 pr-3 font-mono">{ev.direction}</td>
                  <td className="py-2 pr-3 text-cyan-300">{ev.targetType}</td>
                  <td className="py-2 pr-3 font-mono">{ev.eventType}</td>
                  <td className="py-2 pr-3">
                    <Badge value={ev.status} />
                  </td>
                  <td className="py-2 pr-3 font-mono text-slate-400">{ev.httpStatus ?? '—'}</td>
                  <td className="py-2">
                    {ev.direction === 'OUTBOUND' && ev.status !== 'DELIVERED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await api.retryMeshEvent(ev.id);
                          onNotify(`已重试投递事件 ${ev.id}`);
                          void load();
                        }}
                      >
                        重试投递
                      </Button>
                    )}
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
