import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { EntityType, WatchlistEntry, WatchlistType } from '@riskshield/shared';
import { ENTITY_TYPES, WATCHLIST_TYPES } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card, formatTime } from '../components/ui-通用组件库';

export function WatchlistsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [filter, setFilter] = useState<string>('');
  const [listType, setListType] = useState<WatchlistType>('BLACKLIST');
  const [entityType, setEntityType] = useState<EntityType>('IP');
  const [entityValue, setEntityValue] = useState('');
  const [riskTag, setRiskTag] = useState('MANUAL_BAN');
  const [reason, setReason] = useState('');

  const load = async () => {
    setEntries(await api.listWatchlists(filter || undefined));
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

  return (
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
                <th className="py-2 pr-3">原因</th>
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
                  <td className="max-w-xs truncate py-2.5 pr-3 text-slate-400">{item.reason || '—'}</td>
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
  );
}
