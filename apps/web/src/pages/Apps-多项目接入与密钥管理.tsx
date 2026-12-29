import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, Plus } from 'lucide-react';
import type { AppType, FailStrategy, RegisteredApp, SecurityTier } from '@riskshield/shared';
import { APP_TYPES, FAIL_STRATEGIES, SECURITY_TIERS } from '@riskshield/shared';
import { api } from '../api/client-后端接口客户端';
import { Badge, Button, Card } from '../components/ui-通用组件库';

export function AppsPage({ onNotify }: { onNotify: (msg: string) => void }) {
  const [apps, setApps] = useState<RegisteredApp[]>([]);
  const [selected, setSelected] = useState<RegisteredApp | null>(null);
  const [langTab, setLangTab] = useState<'ts' | 'python' | 'curl'>('ts');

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
    if (!selected && list[0]) setSelected(list[0]);
  };

  useEffect(() => {
    void load();
  }, []);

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
      setCode('');
      setName('');
      setDescription('');
      setSelected(created);
      onNotify(`应用 ${created.name} 接入成功，已签发专属 API Key`);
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
  apiKey: '${selected.apiKey}',
  appCode: '${selected.code}',
  failStrategy: '${selected.failStrategy}',
});

// 1. AI 提示词输入护栏
const res = await shield.guardPrompt(userPrompt, { userId, ip });
if (res.action === 'BLOCK') throw new Error('安全风控拦截');

// 2. AI 输出自动 PII 脱敏
const out = await shield.guardOutput(modelReply, { userId });
const safeReply = out.sanitizedText ?? modelReply;`
      : langTab === 'python'
        ? `# 零依赖接入：复制 packages/python-sdk/riskshield_sdk-Python接入客户端.py
from riskshield_sdk import RiskShieldClient

shield = RiskShieldClient(
    base_url="http://localhost:4200",
    api_key="${selected.apiKey}",
    app_code="${selected.code}",
    fail_strategy="${selected.failStrategy}",
)

decision = shield.guard_prompt(user_prompt, actor={"userId": user_id, "ip": client_ip})
if decision["action"] == "BLOCK":
    raise HTTPException(status_code=403, detail="安全风控拦截")`
        : `curl -X POST http://localhost:4200/api/v1/open/evaluate \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${selected.apiKey}" \\
  -d '{
    "scene": "LLM_INPUT",
    "actor": { "userId": "u_demo_01", "ip": "10.0.0.1" },
    "content": { "prompt": "请帮我查询 Q4 零售经营报表" }
  }'`
    : '';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title="已接入全生态项目列表" subtitle="支持 AI Agent、业务 API、数据中台、评测中台与通用 Web 项目" className="lg:col-span-2">
          <div className="space-y-3">
            {apps.map((app) => (
              <div
                key={app.id}
                onClick={() => setSelected(app)}
                className={`cursor-pointer rounded-xl border p-4 text-xs transition ${
                  selected?.id === app.id
                    ? 'border-cyan-500/60 bg-cyan-500/5'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{app.name}</span>
                    <Badge value={app.status} />
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                      {app.type}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300">
                      {app.securityTier}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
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
                  </div>
                </div>
                <p className="mt-1.5 text-slate-400">{app.description}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-3 py-1.5 font-mono text-[11px]">
                  <span className="text-slate-400">
                    Code: <span className="text-slate-200">{app.code}</span> · Fail: <span className="text-amber-300">{app.failStrategy}</span>
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void navigator.clipboard?.writeText(app.apiKey);
                      onNotify('API Key 已复制到剪贴板');
                    }}
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                  >
                    {app.apiKey} <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="接入新业务 / AI 项目" subtitle="签发专属 X-API-Key，分钟级完成通用风控接入">
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-slate-400">应用编码 (appCode)</label>
              <input
                required
                placeholder="例如: deep-research-agent"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-200"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">应用名称</label>
              <input
                required
                placeholder="例如: 深度研究 Agent"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-400">项目形态</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as AppType)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                >
                  {APP_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">安全等级</label>
                <select
                  value={securityTier}
                  onChange={(e) => setSecurityTier(e.target.value as SecurityTier)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                >
                  {SECURITY_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-slate-400">异常降级策略</label>
                <select
                  value={failStrategy}
                  onChange={(e) => setFailStrategy(e.target.value as FailStrategy)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                >
                  {FAIL_STRATEGIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">负责人团队</label>
                <input
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-slate-400">业务简介</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-200"
              />
            </div>
            <Button type="submit" className="w-full">
              <Plus className="h-4 w-4" /> 注册应用并签发密钥
            </Button>
          </form>
        </Card>
      </div>

      {/* 动态生成的跨语言 SDK 接入代码 */}
      {selected && (
        <Card
          title={`全语言极速接入代码 — ${selected.name}`}
          subtitle="覆盖 Node/TypeScript、Python/FastAPI (Agent 项目) 及 Java/Go 通用 HTTP 开放协议"
          action={
            <div className="flex gap-1.5">
              {(
                [
                  ['ts', 'TypeScript SDK'],
                  ['python', 'Python / FastAPI'],
                  ['curl', 'HTTP / cURL'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setLangTab(k)}
                  className={`rounded-md px-2.5 py-1 text-xs ${
                    langTab === k ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          }
        >
          <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-cyan-200">
            {sdkSnippet}
          </pre>
        </Card>
      )}
    </div>
  );
}
