/**
 * AI Agent 项目（如 knowledge-base-agent / text2sql-agent）接入 RiskShield 示例
 */
import { RiskShieldClient } from '@riskshield/sdk';

const shield = new RiskShieldClient({
  baseUrl: process.env.RISKSHIELD_URL ?? 'http://127.0.0.1:4200',
  apiKey: process.env.RISKSHIELD_API_KEY ?? 'rs_live_kba_demo_key_2026',
  appCode: 'knowledge-base-agent',
  failStrategy: 'FAIL_CLOSE',
});

async function handleChat(userId, userPrompt) {
  // 1. 输入护栏：拦截 Prompt 注入与越狱攻击
  const inCheck = await shield.guardPrompt(userPrompt, { userId });
  if (inCheck.action === 'BLOCK') {
    return { blocked: true, reason: inCheck.hits.map((h) => h.ruleName) };
  }

  // 2. 模拟大模型回答
  const rawAnswer = '已查询到客户李女士联系方式 13987654321，请及时回访。';

  // 3. 输出护栏：自动脱敏 PII 敏感信息
  const outCheck = await shield.guardOutput(rawAnswer, { userId });
  return {
    blocked: false,
    answer: outCheck.sanitizedText ?? rawAnswer,
    decisionId: outCheck.decisionId,
  };
}

handleChat('u_agent_demo', '请帮我查询 Q4 客户回访制度')
  .then((res) => console.log('Agent 护栏调用结果:', res))
  .catch((err) => console.error(err));
