import React, { useEffect, useState } from 'react';
import { Plus, Radar, ShieldBan, Trash2 } from 'lucide-react';
import type { EntityRiskProfile, EntityType, WatchlistEntry, WatchlistType } from '@riskshield/shared';
import { ENTITY_TYPES, WATCHLIST_TYPES } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card, formatTime } from '../components/ui-通用组件库';

export function WatchlistsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [tab, setTab] = useState<'watchlist' | 'profiles'>('watchlist');
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [profiles, setProfiles] = useState<EntityRiskProfile[]>([]);
  const [selectedTimeline, setSelectedTimeline] = useState<{
    entityType: string;
    entityValue: string;
    decisions: Array<{ id: string; appCode: string; scene: string; action: string; riskScore: number; payloadPreview: string; createdAt: string }>;
    incidents: Array<{ id: string; incidentNo: string; severity: string; status: string; title: string; createdAt: string }>;
  } | null>(null);

  const [filter, setFilter] = useState<string>('');
  const [listType, setListType] = useState<WatchlistType>('BLACKLIST');
  const [entityType, setEntityType] = useState<EntityType>('IP');
  const [entityValue, setEntityValue] = useState('');
  const [riskTag, setRiskTag] = useState('MANUAL_BAN');
  const [reason, setReason] = useState('');

  const load = async () => {
    const [wl, pf] = await Promise.all([
      api.listWatchlists(filter || undefined),
      api.listEntityProfiles(),
    ]);
    setEntries(wl);
    setProfiles(pf);
  };

  useEffect(() => {
    void load();
  }, [filter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityValue.trim()) return;
    try {
      await api.createWatchlist({
        listType,
        entityType,
        entityValue: entityValue.trim(),
        riskTag: riskTag.trim() || 'MANUAL_TAG',
        reason: reason.trim(),
      });
      setEntityValue('');
      setReason('');
      onNotify(`已加入${listType}名单：${entityValue}`);
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '新增名单失败');
    }
  };

  const quickTagEntity = async (p: EntityRiskProfile, targetList: WatchlistType) => {
    try {
      await api.createWatchlist({
        listType: targetList,
        entityType: p.entityType,
        entityValue: p.entityValue,
        riskTag: targetList === 'BLACKLIST' ? 'PROFILE_HIGH_RISK' : 'PROFILE_TRUSTED',
        reason: `由实体 360° 风险画像一键加入${targetList}（画像风险分 ${p.riskScore}）`,
      });
      onNotify(`实体 ${p.entityValue} 已加入 ${targetList}`);
      void load();
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '操作失败');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setTab('watchlist')}
          className={`rounded-lg border px-4 py-2 text-xs font-medium transition ${
            tab === 'watchlist'
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          黑白灰名单管理 ({entries.length})
        </button>
        <button
          onClick={() => setTab('profiles')}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium transition ${
            tab === 'profiles'
              ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Radar className="h-3.5 w-3.5" /> 实体 360° 风险画像 ({profiles.length})
        </button>
      </div>

      {tab === 'watchlist' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card
            title="全平台黑白灰名单库"
            subtitle="支持 IP / 用户 / 设备 / 关键词 / SQL 模式，白名单支持短路免检"
            className="lg:col-span-2"
            action={
              <div className="flex gap-1.5">
                {['', ...WATCHLIST_TYPES].map((t) => (
                  <button
                    key={t || 'ALL'}
                    onClick={() => setFilter(t)}
                    className={`rounded-md px-2.5 py-1 text-xs ${
                      filter === t ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t || '全部'}
                  </button>
                ))}
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">名单类型</th>
                    <th className="py-2 pr-3">实体维度</th>
                    <th className="py-2 pr-3">实体值</th>
                    <th className="py-2 pr-3">风险标签</th>
                    <th className="py-2 pr-3">来源 / 原因</th>
                    <th className="py-2 pr-3">创建时间</th>
                    <th className="py-2">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {entries.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3">
                        <Badge value={item.listType} />
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">{item.entityType}</td>
                      <td className="py-2.5 pr-3 font-mono font-medium text-white">{item.entityValue}</td>
                      <td className="py-2.5 pr-3 text-cyan-300">{item.riskTag}</td>
                      <td className="max-w-xs truncate py-2.5 pr-3 text-slate-400">
                        [{item.source}] {item.reason || '—'}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-500">{formatTime(item.createdAt)}</td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={item.active ? 'secondary' : 'ghost'}
                            onClick={async () => {
                              await api.toggleWatchlist(item.id);
                              void load();
                            }}
                          >
                            {item.active ? '生效中' : '已停用'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              try {
                                await api.deleteWatchlist(item.id);
                                onNotify('名单条目已删除');
                                void load();
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : '删除失败');
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="新增名单实体" subtitle="即时同步至所有接入应用的决策引擎">
            <form onSubmit={(e) => void handleAdd(e)} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-slate-400">名单类型</label>
                <select
                  value={listType}
                  onChange={(e) => setListType(e.target.value as WatchlistType)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
                >
                  {WATCHLIST_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">实体类型</label>
                <select
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value as EntityType)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
                >
                  {ENTITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">实体值</label>
                <input
                  required
                  placeholder="例如: 198.51.100.77 或 高危敏感词"
                  value={entityValue}
                  onChange={(e) => setEntityValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">风险标签</label>
                <input
                  value={riskTag}
                  onChange={(e) => setRiskTag(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">加白/拉黑说明</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-200"
                />
              </div>
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" /> 添加至名单库
              </Button>
            </form>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card
            title="全生态实体 360° 风险画像排行"
            subtitle="综合历史决策分、拦截次数、未闭环工单与名单状态动态评估实体信用分"
            className="lg:col-span-2"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">实体</th>
                    <th className="py-2 pr-3">风险分 / 等级</th>
                    <th className="py-2 pr-3">名单状态</th>
                    <th className="py-2 pr-3">决策 / 拦截 / 工单</th>
                    <th className="py-2">快捷处置</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {profiles.map((p) => (
                    <tr
                      key={`${p.entityType}:${p.entityValue}`}
                      onClick={async () => setSelectedTimeline(await api.getEntityTimeline(p.entityType, p.entityValue))}
                      className="cursor-pointer hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-medium text-white">{p.entityValue}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.entityType} · {p.topScenes.join(', ') || '名单导入'}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-white">{p.riskScore}</span>
                          <Badge value={p.riskLevel} />
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {p.watchlistStatus === 'NONE' ? (
                          <span className="text-slate-500">未入库</span>
                        ) : (
                          <Badge value={p.watchlistStatus} />
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">
                        {p.totalDecisions} / <span className="text-rose-400">{p.blockedCount}</span> /{' '}
                        <span className="text-amber-400">{p.openIncidents}</span>
                      </td>
                      <td className="py-2.5">
                        {p.watchlistStatus !== 'BLACKLIST' && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              void quickTagEntity(p, 'BLACKLIST');
                            }}
                          >
                            <ShieldBan className="h-3 w-3" /> 拉黑
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="实体行为与告警时间线" subtitle="点击左侧任意实体行查看完整溯源记录">
            {!selectedTimeline ? (
              <div className="py-12 text-center text-xs text-slate-500">
                点击左侧实体画像行查看最近决策流水与关联高危工单
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 font-mono">
                  <div className="text-[11px] text-slate-400">{selectedTimeline.entityType}</div>
                  <div className="text-sm font-semibold text-cyan-300">{selectedTimeline.entityValue}</div>
                </div>
                <div>
                  <div className="mb-1.5 font-medium text-slate-300">
                    关联工单 ({selectedTimeline.incidents.length})
                  </div>
                  <div className="space-y-1.5">
                    {selectedTimeline.incidents.map((i) => (
                      <div key={i.id} className="rounded border border-slate-800 bg-slate-950/70 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-cyan-300">{i.incidentNo}</span>
                          <Badge value={i.status} />
                        </div>
                        <div className="mt-1 text-slate-300">{i.title}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 font-medium text-slate-300">
                    近期决策流水 ({selectedTimeline.decisions.length})
                  </div>
                  <div className="max-h-60 space-y-1.5 overflow-y-auto">
                    {selectedTimeline.decisions.map((d) => (
                      <div key={d.id} className="rounded border border-slate-800 bg-slate-950/70 p-2">
                        <div className="flex items-center justify-between">
                          <Badge value={d.action} />
                          <span className="font-mono text-[11px] text-slate-500">{formatTime(d.createdAt)}</span>
                        </div>
                        <div className="mt-1 truncate text-slate-300">{d.payloadPreview}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
