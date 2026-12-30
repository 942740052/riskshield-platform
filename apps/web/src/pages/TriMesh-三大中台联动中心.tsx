import React, { useEffect, useState } from 'react';
import { Activity, ArrowRightLeft, DownloadCloud, RefreshCw, Save, UploadCloud } from 'lucide-react';
import type { ConnectorProbeResult, TriMeshConnector, TriMeshEvent, UserRole } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import { Badge, Button, Card, formatTime } from '../components/ui-通用组件库';

export function TriMeshPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [connectors, setConnectors] = useState<TriMeshConnector[]>([]);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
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
    setUrlDrafts((prevDraft) => {
      const next = { ...prevDraft };
      for (const c of cs) {
        if (next[c.id] === undefined) next[c.id] = c.endpointUrl;
      }
      return next;
    });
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

  const handleSaveUrl = async (conn: TriMeshConnector, overrideUrl?: string) => {
    const nextUrl = (overrideUrl ?? urlDrafts[conn.id] ?? conn.endpointUrl).trim();
    if (!nextUrl) return;
    try {
      await api.updateConnector(conn.id, { endpointUrl: nextUrl });
      setUrlDrafts((prev) => ({ ...prev, [conn.id]: nextUrl }));
      onNotify(`已更新 ${conn.name} 地址为 ${nextUrl}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '更新地址失败');
    }
  };

  const edpConn = connectors.find((c) => c.targetType === 'DATA_PLATFORM_EDP');
  const evalConn = connectors.find((c) => c.targetType === 'EVAL_PLATFORM_EVALMESH');
  const edpProbe = edpConn ? probeResults[edpConn.id] : undefined;
  const evalProbe = evalConn ? probeResults[evalConn.id] : undefined;

  return (
    <div className="space-y-6">
      {/* 清爽浅色动态脉冲 SVG 三大中台协同拓扑图 */}
      <Card
        title="企业三大中台全景互联拓扑"
        subtitle="数据中台 (EDP) ↔ 安全风控中台 (RiskShield) ↔ 评测中台 (EvalMesh) 实时数据与安全策略双闭环"
      >
        <div className="overflow-x-auto rounded-xl border border-slate-100 bg-slate-50/70 py-2">
          <svg viewBox="0 0 960 210" className="mx-auto h-48 w-full max-w-4xl">
            <defs>
              <linearGradient id="meshLightHub" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#eff6ff" />
                <stop offset="100%" stopColor="#e0f2fe" />
              </linearGradient>
              <marker id="arrowSky" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
              </marker>
              <marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb" />
              </marker>
              <marker id="arrowViolet" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
              </marker>
            </defs>

            {/* 左连接线 */}
            <path
              d="M 245 82 L 355 82"
              stroke="#2563eb"
              strokeWidth="2"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrowBlue)"
            />
            <text x="300" y="72" textAnchor="middle" fill="#1d4ed8" fontSize="10.5" fontWeight="500">
              上游高危实体血缘
            </text>

            <path
              d="M 355 128 L 245 128"
              stroke="#0284c7"
              strokeWidth="2"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrowSky)"
            />
            <text x="300" y="148" textAnchor="middle" fill="#0369a1" fontSize="10.5" fontWeight="500">
              宽表 Outbox / S3 清单
            </text>

            {/* 右连接线 */}
            <path
              d="M 605 82 L 715 82"
              stroke="#0284c7"
              strokeWidth="2"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrowSky)"
            />
            <text x="660" y="72" textAnchor="middle" fill="#0369a1" fontSize="10.5" fontWeight="500">
              红队攻击 / 误报样本
            </text>

            <path
              d="M 715 128 L 605 128"
              stroke="#7c3aed"
              strokeWidth="2"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrowViolet)"
            />
            <text x="660" y="148" textAnchor="middle" fill="#6d28d9" fontSize="10.5" fontWeight="500">
              安全评测反馈 / 策略收紧
            </text>

            {/* 节点 1：数据中台 EDP */}
            <g transform="translate(20, 42)">
              <rect width="220" height="126" rx="16" fill="#ffffff" stroke="#93c5fd" strokeWidth="1.5" />
              <circle cx="24" cy="26" r="5" fill={edpProbe ? (edpProbe.reachable ? '#10b981' : '#e11d48') : '#2563eb'} />
              <text x="38" y="30" fill="#0f172a" fontSize="13" fontWeight="700">数据中台 (EDP)</text>
              <text x="20" y="54" fill="#64748b" fontSize="11" fontFamily="monospace">enterprise-data-platform</text>
              <text x="20" y="76" fill="#2563eb" fontSize="11" fontFamily="monospace">Port :5174 · SeaweedFS</text>
              <text x="20" y="102" fill="#334155" fontSize="10.5">
                {edpProbe ? `探活: ${edpProbe.reachable ? `${edpProbe.latencyMs}ms OK` : '不可达'}` : 'dws_risk_decision_summary'}
              </text>
            </g>

            {/* 中心枢纽节点：安全风控中台 RiskShield */}
            <g transform="translate(360, 32)">
              <rect width="240" height="146" rx="18" fill="url(#meshLightHub)" stroke="#0284c7" strokeWidth="2" />
              <circle cx="26" cy="28" r="5.5" fill="#10b981" />
              <text x="42" y="33" fill="#0f172a" fontSize="14" fontWeight="700">安全风控中台 (本平台)</text>
              <text x="22" y="58" fill="#0369a1" fontSize="11" fontFamily="monospace" fontWeight="600">RiskShield · Port :4200 / :5175</text>
              <text x="22" y="84" fill="#334155" fontSize="11">• AI 护栏 / Text2SQL / 反欺诈实时决策</text>
              <text x="22" y="104" fill="#334155" fontSize="11">• Outbox HMAC-SHA256 签名投递</text>
              <text x="22" y="124" fill="#0284c7" fontSize="11" fontWeight="500">• 已纳管 KBA / Text2SQL / 业务 API</text>
            </g>

            {/* 节点 3：评测中台 EvalMesh */}
            <g transform="translate(720, 42)">
              <rect width="220" height="126" rx="16" fill="#ffffff" stroke="#c4b5fd" strokeWidth="1.5" />
              <circle cx="24" cy="26" r="5" fill={evalProbe ? (evalProbe.reachable ? '#10b981' : '#e11d48') : '#7c3aed'} />
              <text x="38" y="30" fill="#0f172a" fontSize="13" fontWeight="700">评测中台 (EvalMesh)</text>
              <text x="20" y="54" fill="#64748b" fontSize="11" fontFamily="monospace">evalmesh-platform</text>
              <text x="20" y="76" fill="#7c3aed" fontSize="11" fontFamily="monospace">Port :4100 / :5173</text>
              <text x="20" y="102" fill="#334155" fontSize="10.5">
                {evalProbe ? `探活: ${evalProbe.reachable ? `${evalProbe.latencyMs}ms OK` : '不可达'}` : '红队安全回归集 & CI门禁'}
              </text>
            </g>
          </svg>
        </div>
      </Card>

      {/* 连接器配置与在线切换 */}
      <Card
        title="三大中台双向连接器与实时探活"
        subtitle="支持在线编辑 Endpoint URL 一键切换内置仿真端或真实本地 EDP (:5174) / EvalMesh (:4100)"
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> 刷新
            </Button>
            {perms.canOperateTriMesh && (
              <>
                <Button size="sm" variant="secondary" onClick={() => void handlePullEdpThreats()}>
                  <DownloadCloud className="h-3.5 w-3.5" /> 拉取 EDP 高危实体快照
                </Button>
                <Button size="sm" onClick={() => void handleSyncEdp()}>
                  <UploadCloud className="h-3.5 w-3.5" /> 推送 EDP 宽表快照
                </Button>
              </>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {connectors.map((c) => {
            const probe = probeResults[c.id];
            const isEdp = c.targetType === 'DATA_PLATFORM_EDP';
            const mockUrl = isEdp
              ? 'http://127.0.0.1:4200/api/v1/mock-trimesh/edp/ingest'
              : 'http://127.0.0.1:4200/api/v1/mock-trimesh/evalmesh/telemetry';
            const realUrl = isEdp
              ? 'http://localhost:5174/api/v1/ingest/riskshield'
              : 'http://localhost:4100/api/v1/open/telemetry';

            return (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-blue-600" />
                    <span className="font-semibold text-slate-900">{c.name}</span>
                  </div>
                  <Badge value={c.lastStatus ?? (c.enabled ? 'ACTIVE' : 'PAUSED')} />
                </div>
                <p className="mt-1.5 text-slate-500">{c.description}</p>

                <div className="mt-3 flex items-center gap-1.5">
                  <input
                    value={urlDrafts[c.id] ?? c.endpointUrl}
                    disabled={!perms.canOperateTriMesh}
                    onChange={(e) => setUrlDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-blue-700 focus:border-blue-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {perms.canOperateTriMesh && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => void handleSaveUrl(c)} title="保存地址">
                        <Save className="h-3 w-3" /> 保存
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void handleProbe(c)}>
                        <Activity className="h-3 w-3" /> 探活
                      </Button>
                    </>
                  )}
                </div>

                {perms.canOperateTriMesh && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void handleSaveUrl(c, mockUrl)}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-sky-300 hover:text-blue-700"
                      >
                        切内置仿真端
                      </button>
                      <button
                        onClick={() => void handleSaveUrl(c, realUrl)}
                        className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-violet-300 hover:text-violet-700"
                      >
                        切本地真实中台 ({isEdp ? ':5174' : ':4100'})
                      </button>
                    </div>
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
                )}

                {probe && (
                  <div
                    className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      probe.reachable
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    探活反馈：{probe.message}
                  </div>
                )}
                <div className="mt-2 text-[11px] text-slate-400">最近投递/探活: {formatTime(c.lastSyncAt)}</div>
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
          <pre className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-[11px] text-emerald-800">
            {edpPreview ? JSON.stringify(edpPreview.manifest, null, 2) : '加载中...'}
          </pre>
        </Card>

        <Card title="内置仿真中台收件箱 (Mock EDP & EvalMesh)" subtitle="验证 Outbox 真实 HTTP + HMAC 签名投递落地记录">
          <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {mockInbox.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                暂无仿真接收记录，点击上方「推送 EDP 宽表快照」或在演练台触发一次拦截即可观察实时回流
              </div>
            ) : (
              mockInbox.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-medium text-blue-700">{m.platform}</span>
                    <span className="font-mono text-[11px] text-slate-400">{formatTime(m.receivedAt)}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-700">{m.eventType}</div>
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
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">时间</th>
                <th className="py-2 pr-3 font-medium">方向</th>
                <th className="py-2 pr-3 font-medium">目标中台</th>
                <th className="py-2 pr-3 font-medium">事件类型</th>
                <th className="py-2 pr-3 font-medium">状态</th>
                <th className="py-2 pr-3 font-medium">HTTP</th>
                <th className="py-2 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="py-2 pr-3 font-mono text-slate-500">{formatTime(ev.createdAt)}</td>
                  <td className="py-2 pr-3 font-mono text-slate-700">{ev.direction}</td>
                  <td className="py-2 pr-3 font-medium text-blue-700">{ev.targetType}</td>
                  <td className="py-2 pr-3 font-mono text-slate-700">{ev.eventType}</td>
                  <td className="py-2 pr-3">
                    <Badge value={ev.status} />
                  </td>
                  <td className="py-2 pr-3 font-mono text-slate-500">{ev.httpStatus ?? '—'}</td>
                  <td className="py-2">
                    {perms.canOperateTriMesh && ev.direction === 'OUTBOUND' && ev.status !== 'DELIVERED' && (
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
