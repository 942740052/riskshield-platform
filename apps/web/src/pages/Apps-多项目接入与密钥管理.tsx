import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, Lock, Plus } from 'lucide-react';
import type { AppType, FailStrategy, RegisteredApp, SecurityTier, UserRole } from '@riskshield/shared';
import { APP_TYPES, FAIL_STRATEGIES, SECURITY_TIERS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { getRoleCapabilities } from '../utils/rbac-角色权限矩阵';
import { Badge, Button, Card, SegmentedControl, SlideDrawer } from '../components/ui-通用组件库';

export function AppsPage({ role, onNotify }: { role: UserRole; onNotify: (msg: string) => void }) {
  const perms = getRoleCapabilities(role);
  const [apps, setApps] = useState<RegisteredApp[]>([]);
  const [selected, setSelected] = useState<RegisteredApp | null>(null);
  const [langTab, setLangTab] = useState<'ts' | 'python' | 'curl'>('ts');
  const [addOpen, setAddOpen] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AppType>('AI_AGENT');
  const [securityTier, setSecurityTier] = useState<SecurityTier>('L2_IMPORTANT');
  const [failStrategy, setFailStrategy] = useState<FailStrategy>('FAIL_OPEN');
  const [owner, setOwner] = useState('platform-team');
  const [description, setDescription] = useState('');

  const load = async () => {
    const list = await api.listApps();
    setApps(list);
    setSelected((prev) => list.find((a) => a.id === prev?.id) ?? list[0] ?? null);
  };

  // 当切换 RBAC 角色时重新拉取接口：后端按角色实时返回明文或脱敏 API Key
  useEffect(() => {
    void load();
  }, [role]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createApp({
        code: code.trim(),
        name: name.trim(),
        type,
        securityTier,
        failStrategy,
        owner: owner.trim() || 'platform-team',
        description: description.trim(),
      });
      setAddOpen(false);
      setCode('');
      setName('');
      setDescription('');
      setSelected(created);
      onNotify(`应用「${created.name}」接入成功，已签发专属密钥`);
      void load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '注册应用失败');
    }
  };

  const sdkSnippet = selected
    ? langTab === 'ts'
      ? `import { RiskShieldClient } from '@riskshield/sdk';

const shield = new RiskShieldClient({
  baseUrl: 'http://localhost:4200',
  apiKey: '${perms.canViewPlainApiKey ? selected.apiKey : '<仅 ADMIN 角色可见明文 API Key>'}',
  appCode: '${selected.code}',
  failStrategy: '${selected.failStrategy}',
});

// 适用于任意业务/AI/Web/数据场景（支持自定义 scene）
const res = await shield.evaluate({
  scene: 'LLM_INPUT',
  actor: { userId, ip },
  content: { prompt: userPrompt },
});`
      : langTab === 'python'
        ? `# 零依赖 Python SDK：packages/python-sdk/riskshield_sdk-Python接入客户端.py
from riskshield_sdk import RiskShieldClient

shield = RiskShieldClient(
    base_url="http://localhost:4200",
    api_key="${perms.canViewPlainApiKey ? selected.apiKey : '<仅 ADMIN 角色可见明文 API Key>'}",
    app_code="${selected.code}",
    fail_strategy="${selected.failStrategy}",
)

decision = shield.guard_prompt(user_prompt, actor={"userId": user_id, "ip": client_ip})
if decision["action"] == "BLOCK":
    raise HTTPException(status_code=403, detail="安全风控拦截")`
        : `curl -X POST http://localhost:4200/api/v1/open/evaluate \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${perms.canViewPlainApiKey ? selected.apiKey : '<仅 ADMIN 角色可见明文 API Key>'}" \\
  -d '{
    "scene": "API_INGRESS",
    "actor": { "userId": "u_demo_01", "ip": "10.0.0.1" },
    "content": { "text": "任意业务请求载荷" }
  }'`
    : '';

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none';

  return (
    <div className="space-y-6">
      <Card
        title="全生态已接入项目"
        subtitle="统一纳管 AI Agent、业务 API、数据中台、移动端与通用 Web 项目，点击任意卡片切换下方接入代码"
        action={
          perms.canCreateApp ? (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> 接入新项目
            </Button>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] text-amber-700">只读视图</span>
          )
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {apps.map((app) => {
            const isSel = selected?.id === app.id;
            return (
              <div
                key={app.id}
                onClick={() => setSelected(app)}
                className={`cursor-pointer rounded-2xl border p-4 text-xs transition-all duration-150 ${
                  isSel
                    ? 'border-slate-900 bg-slate-50/90 shadow-xs'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{app.name}</span>
                    <Badge value={app.status} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {perms.canRotateApiKey ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async (e) => {
                          e.stopPropagation();
                          const updated = await api.rotateAppKey(app.id);
                          setSelected(updated);
                          onNotify(`已轮换 ${app.code} 的 API Key`);
                          void load();
                        }}
                      >
                        <KeyRound className="h-3 w-3" /> 轮换密钥
                      </Button>
                    ) : (
                      <span
                        title="生产密钥轮换受三权分立保护，仅限 ADMIN 执行"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] text-slate-400"
                      >
                        <Lock className="h-2.5 w-2.5" /> 仅 ADMIN 轮换
                      </span>
                    )}
                    {perms.canCreateApp && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await api.updateApp(app.id, { status: app.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' });
                          onNotify(`应用 ${app.code} 状态已切换`);
                          void load();
                        }}
                      >
                        {app.status === 'ACTIVE' ? '暂停' : '启用'}
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-2 text-slate-500">{app.description}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-3 py-2 font-mono text-[11px]">
                  <span className="text-slate-500">
                    {app.type} · <strong className="text-slate-800">{app.failStrategy}</strong>
                  </span>
                  {perms.canViewPlainApiKey ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void navigator.clipboard?.writeText(app.apiKey);
                        onNotify('明文 API Key 已复制到剪贴板');
                      }}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950"
                    >
                      {app.apiKey.slice(0, 22)}... <Copy className="h-3 w-3" />
                    </button>
                  ) : (
                    <span
                      title="后端接口已按 RBAC 角色自动脱敏，明文密钥仅 ADMIN 角色可见与复制"
                      className="inline-flex items-center gap-1.5 text-slate-500"
                    >
                      <Lock className="h-3 w-3 text-amber-500" />
                      <span>{app.apiKey}</span>
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] text-amber-700">
                        已脱敏
                      </span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {selected && (
        <Card
          title={`极速接入指南 · ${selected.name}`}
          subtitle="三行代码覆盖 TypeScript / Python FastAPI / Java 等任意技术栈"
          action={
            <SegmentedControl
              value={langTab}
              onChange={setLangTab}
              options={[
                { value: 'ts', label: 'TypeScript SDK' },
                { value: 'python', label: 'Python / FastAPI' },
                { value: 'curl', label: 'HTTP / cURL' },
              ]}
            />
          }
        >
          <pre className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
            {sdkSnippet}
          </pre>
        </Card>
      )}

      <SlideDrawer open={addOpen} title="接入新业务 / AI 项目" subtitle="自动签发专属 X-API-Key 并支持配置熔断降级策略" onClose={() => setAddOpen(false)}>
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">应用编码 (appCode)</label>
            <input required placeholder="例如: ugc-community-api" value={code} onChange={(e) => setCode(e.target.value)} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">应用名称</label>
            <input required placeholder="例如: 内容社区 UGC 服务" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">项目形态</label>
              <select value={type} onChange={(e) => setType(e.target.value as AppType)} className={inputCls}>
                {APP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">安全等级</label>
              <select value={securityTier} onChange={(e) => setSecurityTier(e.target.value as SecurityTier)} className={inputCls}>
                {SECURITY_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-600">异常降级策略</label>
              <select value={failStrategy} onChange={(e) => setFailStrategy(e.target.value as FailStrategy)} className={inputCls}>
                {FAIL_STRATEGIES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-600">负责人团队</label>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-600">业务简介</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
          </div>
          <Button type="submit" className="w-full">注册应用并签发密钥</Button>
        </form>
      </SlideDrawer>
    </div>
  );
}
