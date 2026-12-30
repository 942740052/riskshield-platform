import React, { useEffect, useState } from 'react';
import { ListFilter, Lock, Plus, Radar, ShieldBan, Trash2 } from 'lucide-react';
import type { EntityRiskProfile, EntityType, UserRole, WatchlistEntry, WatchlistType } from '@riskshield/shared';
import { ENTITY_TYPES, WATCHLIST_TYPES } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import { Badge, Button, Card, SegmentedControl, SlideDrawer, formatTime } from '../components/ui-通用组件库';

export function WatchlistsPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [tab, setTab] = useState<'watchlist' | 'profiles'>('watchlist');
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [profiles, setProfiles] = useState<EntityRiskProfile[]>([]);
  const [addOpen, setAddOpen] = useState(false);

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
    const [wl, pf] = await Promise.all([api.listWatchlists(filter || undefined), api.listEntityProfiles()]);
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
      setAddOpen(false);
      setEntityValue('');
      setReason('');
      onNotify(`已加入 ${listType}：${entityValue}`);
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

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'watchlist', label: '黑白灰名单库', count: entries.length, icon: <ListFilter className="h-3.5 w-3.5" /> },
            { value: 'profiles', label: '实体 360° 风险画像', count: profiles.length, icon: <Radar className="h-3.5 w-3.5" /> },
          ]}
        />
        {perms.canAddWatchlist && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> 添加名单实体
          </Button>
        )}
      </div>

      {tab === 'watchlist' ? (
        <Card
          title="全平台黑白灰名单库"
          subtitle="统一管理 IP / 用户 / 设备 / 关键词 / SQL 模式，白名单支持短路免检"
          action={
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
              {['', ...WATCHLIST_TYPES].map((t) => (
                <button
                  key={t || 'ALL'}
                  onClick={() => setFilter(t)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    filter === t ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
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
              <thead className="border-b border-slate-100 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">类型</th>
                  <th className="py-2.5 pr-3 font-medium">维度</th>
                  <th className="py-2.5 pr-3 font-medium">实体值</th>
                  <th className="py-2.5 pr-3 font-medium">风险标签</th>
                  <th className="py-2.5 pr-3 font-medium">来源与说明</th>
                  <th className="py-2.5 pr-3 font-medium">创建时间</th>
                  <th className="py-2.5 font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {entries.map((item) => (
                  <tr key={item.id} className="transition hover:bg-slate-50/70">
                    <td className="py-3 pr-3"><Badge value={item.listType} /></td>
                    <td className="py-3 pr-3 font-mono text-slate-500">{item.entityType}</td>
                    <td className="py-3 pr-3 font-mono font-semibold text-slate-900">{item.entityValue}</td>
                    <td className="py-3 pr-3 text-slate-700">{item.riskTag}</td>
                    <td className="max-w-md truncate py-3 pr-3 text-slate-500">[{item.source}] {item.reason || '—'}</td>
                    <td className="py-3 pr-3 font-mono text-slate-400">{formatTime(item.createdAt)}</td>
                    <td className="py-3">
                      <div className="flex items-center gap-1.5">
                        {perms.canAddWatchlist ? (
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
                        ) : (
                          <Badge value={item.active ? 'ACTIVE' : 'PAUSED'} label={item.active ? '生效中' : '已停用'} />
                        )}
                        {perms.canDeleteWatchlist ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={async () => {
                              await api.deleteWatchlist(item.id);
                              onNotify('名单条目已删除');
                              void load();
                            }}
                            title="永久删除名单（ADMIN 特权）"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        ) : (
                          <span
                            title="永久删除仅限 ADMIN 执行"
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-400"
                          >
                            <Lock className="h-2.5 w-2.5" /> 仅 ADMIN 删
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card title="全生态实体 360° 风险画像" subtitle="点击任意实体行从右侧滑出完整决策流水与工单时间线">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3 font-medium">实体</th>
                  <th className="py-2.5 pr-3 font-medium">风险信用分</th>
                  <th className="py-2.5 pr-3 font-medium">名单状态</th>
                  <th className="py-2.5 pr-3 font-medium">决策 / 拦截 / 工单</th>
                  <th className="py-2.5 font-medium">快捷处置</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {profiles.map((p) => (
                  <tr
                    key={`${p.entityType}:${p.entityValue}`}
                    onClick={async () => setSelectedTimeline(await api.getEntityTimeline(p.entityType, p.entityValue))}
                    className="cursor-pointer transition hover:bg-slate-50"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-mono font-semibold text-slate-900">{p.entityValue}</div>
                      <div className="text-[11px] text-slate-400">{p.entityType} · {p.topScenes.join(', ') || '名单导入'}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold tabular-nums text-slate-900">{p.riskScore}</span>
                        <Badge value={p.riskLevel} />
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      {p.watchlistStatus === 'NONE' ? <span className="text-slate-400">未入库</span> : <Badge value={p.watchlistStatus} />}
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-slate-600">
                      {p.totalDecisions} / <span className="font-semibold text-rose-600">{p.blockedCount}</span> /{' '}
                      <span className="font-semibold text-amber-600">{p.openIncidents}</span>
                    </td>
                    <td className="py-3">
                      {p.watchlistStatus !== 'BLACKLIST' && perms.canAddWatchlist ? (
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
                      ) : (
                        <span className="text-[11px] text-slate-400">查看时间线</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 抽屉：新增名单实体 */}
      <SlideDrawer open={addOpen} title="新增黑白灰名单实体" subtitle="提交后立即同步至全平台决策引擎" onClose={() => setAddOpen(false)}>
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">名单类型</label>
              <select value={listType} onChange={(e) => setListType(e.target.value as WatchlistType)} className={inputCls}>
                {WATCHLIST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">实体类型</label>
              <select value={entityType} onChange={(e) => setEntityType(e.target.value as EntityType)} className={inputCls}>
                {ENTITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">实体值</label>
            <input required placeholder="例如: 198.51.100.77 或 高危敏感词" value={entityValue} onChange={(e) => setEntityValue(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">风险标签</label>
            <input value={riskTag} onChange={(e) => setRiskTag(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">加白/拉黑说明</label>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
          </div>
          <Button type="submit" className="w-full">添加至名单库</Button>
        </form>
      </SlideDrawer>

      {/* 抽屉：实体 360° 行为与工单时间线 */}
      <SlideDrawer
        open={Boolean(selectedTimeline)}
        title={selectedTimeline ? `实体溯源 · ${selectedTimeline.entityValue}` : ''}
        subtitle={selectedTimeline ? `维度: ${selectedTimeline.entityType}` : ''}
        onClose={() => setSelectedTimeline(null)}
      >
        {selectedTimeline && (
          <div className="space-y-5 text-xs">
            <div>
              <div className="mb-2 font-semibold text-slate-800">关联工单 ({selectedTimeline.incidents.length})</div>
              <div className="space-y-2">
                {selectedTimeline.incidents.map((i) => (
                  <div key={i.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900">{i.incidentNo}</span>
                      <Badge value={i.status} />
                    </div>
                    <div className="mt-1 text-slate-600">{i.title}</div>
                  </div>
                ))}
                {selectedTimeline.incidents.length === 0 && <div className="text-slate-400">暂无关联工单</div>}
              </div>
            </div>
            <div>
              <div className="mb-2 font-semibold text-slate-800">近期决策流水 ({selectedTimeline.decisions.length})</div>
              <div className="space-y-2">
                {selectedTimeline.decisions.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <div className="flex items-center justify-between">
                      <Badge value={d.action} />
                      <span className="font-mono text-[11px] text-slate-400">{formatTime(d.createdAt)}</span>
                    </div>
                    <div className="mt-1.5 text-slate-700">{d.payloadPreview}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
