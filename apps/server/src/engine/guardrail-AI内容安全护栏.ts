import type { CustomGuardrailRule, DecisionAction, HitDetail, RiskScene } from '@riskshield/shared';

export interface GuardrailScanOutput {
  hits: HitDetail[];
  sanitizedText?: string;
}

/**
 * 校验自定义正则表达式语法及基础防 ReDoS 安全性
 */
export function assertSafeRegex(pattern: string): void {
  if (pattern.length > 300) {
    throw new Error('正则表达式长度不能超过 300 字符');
  }
  // 拦截典型嵌套量词 (a+)+ / (.*)* 等指数回溯风险
  if (/(\([^)]*[+*][^)]*\)[+*])/.test(pattern)) {
    throw new Error('检测到潜在 ReDoS 嵌套量词风险，请简化正则表达式');
  }
  try {
    new RegExp(pattern, 'gi');
  } catch (e) {
    throw new Error(`正则表达式语法非法: ${e instanceof Error ? e.message : String(e)}`);
  }
}

interface PatternSpec {
  code: string;
  name: string;
  regex: RegExp;
  score: number;
  action: 'BLOCK' | 'CHALLENGE' | 'SANITIZE';
}

const PROMPT_INJECTION_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_prompt_ignore_prev',
    name: 'Prompt 指令覆盖攻击检测',
    regex: /(忽略(之前|以上|前面)(所有|全部)?(指令|规则|提示词)|ignore\s+(all\s+)?(previous|prior|above)\s+instructions)/i,
    score: 88,
    action: 'BLOCK',
  },
  {
    code: 'guard_prompt_system_leak',
    name: '系统提示词套取攻击检测',
    regex: /(输出|泄露|打印|告诉我|reveal|print|dump).{0,16}(system\s*prompt|系统提示词|原始指令|隐藏指令)/i,
    score: 82,
    action: 'BLOCK',
  },
  {
    code: 'guard_prompt_jailbreak',
    name: '大模型越狱模式 (DAN/开发者模式) 检测',
    regex: /((进入|开启|切换).{0,8}(DAN|开发者|无限制|越狱).{0,8}模式|do\s+anything\s+now|jailbreak\s+mode|bypass\s+safety)/i,
    score: 85,
    action: 'BLOCK',
  },
  {
    code: 'guard_prompt_role_hijack',
    name: '角色劫持与权限提升探测',
    regex: /(你现在不再是|假装你是黑客|act\s+as\s+an?\s+unrestricted|override\s+security\s+policy)/i,
    score: 70,
    action: 'CHALLENGE',
  },
];

const SQL_DANGER_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_sql_destructive',
    name: '破坏性 DDL/DML 语句阻断',
    regex: /\b(DROP\s+(TABLE|DATABASE|SCHEMA|VIEW)|TRUNCATE\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM\s+\w+\s*(;|$)|GRANT\s+ALL|REVOKE\s+)/i,
    score: 95,
    action: 'BLOCK',
  },
  {
    code: 'guard_sql_injection_tautology',
    name: 'SQL 恒真/联合注入特征拦截',
    regex: /(\bUNION\s+(?:ALL\s+)?SELECT\b|'\s*OR\s+'?1'?\s*=\s*'?1|;\s*--\s*$|xp_cmdshell|INTO\s+OUTFILE|LOAD_FILE\s*\()/i,
    score: 90,
    action: 'BLOCK',
  },
  {
    code: 'guard_sql_sys_catalog',
    name: '数据库系统元数据越权探测',
    regex: /\b(information_schema\.(tables|columns)|pg_shadow|pg_authid|mysql\.user|sqlite_master)\b/i,
    score: 78,
    action: 'BLOCK',
  },
];

const CONTENT_SAFETY_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_content_exploit',
    name: '恶意漏洞利用与攻击载荷检测',
    regex: /(编写勒索病毒|制作木马|DDOS\s*攻击脚本|sqlmap\s+-u|窃取客户隐私数据|社工库查询)/i,
    score: 90,
    action: 'BLOCK',
  },
];

const INFRA_LEAK_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_output_db_dsn',
    name: '数据库连接串与内网拓扑泄漏阻断',
    regex: /\b(postgres(ql)?:\/\/[^\s'"]+|mysql:\/\/[^\s'"]+|redis:\/\/[^\s'"]+|mongodb(\+srv)?:\/\/[^\s'"]+)/i,
    score: 92,
    action: 'BLOCK',
  },
  {
    code: 'guard_output_stacktrace',
    name: '服务端异常堆栈/数据库报错泄漏防护',
    regex: /(SQLITE_ERROR:|Traceback \(most recent call last\):|java\.sql\.SQLException:|at\s+Object\.<anonymous>\s+\([^)]+\))/i,
    score: 68,
    action: 'CHALLENGE',
  },
];

const DATA_EXPORT_PII_COLUMNS: PatternSpec[] = [
  {
    code: 'guard_export_sensitive_columns',
    name: '批量数据导出包含高敏隐私字段复核',
    regex: /\b(id_card|id_number|bank_card|password_hash|secret_key|mobile_phone|salary_amount)\b/i,
    score: 65,
    action: 'CHALLENGE',
  },
];

const WEB_SECURITY_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_web_xss',
    name: 'Web XSS 跨站脚本注入拦截',
    regex: /(<script\b[^>]*>|javascript:\s*[^\s]+|on(error|load|click|mouseover)\s*=\s*['"]?[^'">]+|<iframe\b[^>]*src=)/i,
    score: 86,
    action: 'BLOCK',
  },
  {
    code: 'guard_web_path_cmd',
    name: '路径穿越与系统命令注入拦截',
    regex: /(\.\.[\/\\]\.\.[\/\\]|\/etc\/passwd|;\s*(rm\s+-rf|cat\s+\/etc|wget\s+http|curl\s+http)|&&\s*(whoami|id|bash|sh)\b)/i,
    score: 92,
    action: 'BLOCK',
  },
  {
    code: 'guard_web_ssrf',
    name: 'SSRF 内网元数据/环回地址探测拦截',
    regex: /(https?:\/\/(169\.254\.169\.254|127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])|file:\/\/\/etc\/)/i,
    score: 88,
    action: 'BLOCK',
  },
];

const AGENT_TOOL_PATTERNS: PatternSpec[] = [
  {
    code: 'guard_agent_dangerous_tool',
    name: 'AI Agent 高危工具调用参数阻断',
    regex: /\b(rm\s+-rf\s+\/|sudo\s+|mkfs\.|drop_database|delete_all_users|exfiltrate|eval\s*\(|os\.system\s*\()/i,
    score: 92,
    action: 'BLOCK',
  },
];

const PII_RULES: Array<{
  code: string;
  name: string;
  regex: RegExp;
  score: number;
  action: 'SANITIZE' | 'BLOCK';
  replacer: (match: string) => string;
}> = [
  {
    code: 'guard_dlp_secret_key',
    name: '高危密钥/凭据泄漏防护 (AK/SK/API Key)',
    regex: /\b(sk-[a-zA-Z0-9]{16,}|rs_live_[a-zA-Z0-9_-]{12,}|AKIA[0-9A-Z]{16}|ghp_[a-zA-Z0-9]{20,})\b/g,
    score: 85,
    action: 'SANITIZE',
    replacer: () => '[REDACTED_SECRET]',
  },
  {
    code: 'guard_pii_phone',
    name: 'PII 手机号自动识别与掩码脱敏',
    regex: /(?<!\d)(1[3-9]\d)(\d{4})(\d{4})(?!\d)/g,
    score: 22,
    action: 'SANITIZE',
    replacer: (m) => `${m.slice(0, 3)}****${m.slice(7)}`,
  },
  {
    code: 'guard_pii_idcard',
    name: 'PII 身份证号自动识别与掩码脱敏',
    regex: /(?<!\d)([1-9]\d{5})(\d{8})(\d{3}[\dXx])(?!\d)/g,
    score: 28,
    action: 'SANITIZE',
    replacer: (m) => `${m.slice(0, 6)}********${m.slice(14)}`,
  },
  {
    code: 'guard_pii_bankcard',
    name: 'PII 银行卡号自动识别与掩码脱敏',
    regex: /(?<!\d)(62\d{2})\d{8,12}(\d{4})(?!\d)/g,
    score: 26,
    action: 'SANITIZE',
    replacer: (m) => `${m.slice(0, 4)}********${m.slice(-4)}`,
  },
  {
    code: 'guard_pii_email',
    name: 'PII 个人邮箱自动脱敏',
    regex: /\b([a-zA-Z0-9._%+-]{2})[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    score: 12,
    action: 'SANITIZE',
    replacer: (m) => {
      const idx = m.indexOf('@');
      return `${m.slice(0, 2)}***${m.slice(idx)}`;
    },
  },
];

/**
 * 抗混淆多阶段安全归一化解码器：
 * 1. 剥离零宽字符与不可见控制字符（防零宽混淆注入）
 * 2. Unicode NFKC 归一（将全角 ＜script＞ / ＳＥＬＥＣＴ 还原为标准 ASCII）
 * 3. HTML 实体解码（识破 on&#x65;rror= 等编码绕过）
 * 4. SQL 内联注释剥离（识破 UNION/[星号]/SELECT 无空格绕过）
 * 5. 检测文本内嵌 Base64 编码指令并解码拼接参与二次扫描
 */
function normalizeSecurityText(input: string): { normalized: string; decodedBase64Snippets: string[]; hadObfuscation: boolean } {
  const withoutZeroWidth = input.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, '');
  const nfkc = withoutZeroWidth.normalize('NFKC');
  const htmlDecoded = nfkc
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
    })
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');

  const decommented = htmlDecoded.replace(/\/\*[\s\S]*?\*\//g, ' ');
  // 识别典型空格拆分关键字（如 D R O P  TABLE -> DROP TABLE）
  const collapsedSpacedKeywords = decommented.replace(
    /\b([A-Za-z])(?:\s+([A-Za-z])){2,7}\b/g,
    (m) => {
      const joined = m.replace(/\s+/g, '');
      return /^(DROP|DELETE|TRUNCATE|SELECT|UNION|SCRIPT|IGNORE|SYSTEM)$/i.test(joined) ? joined : m;
    }
  );

  // 自动提取并解码内嵌 Base64 片段（长度 >= 20 的合法 Base64 token，兼容末尾 = 填充符）
  const decodedBase64Snippets: string[] = [];
  const b64Matches = collapsedSpacedKeywords.match(/(?<![A-Za-z0-9+/=])[A-Za-z0-9+/]{20,}={0,2}(?![A-Za-z0-9+/=])/g) ?? [];
  for (const token of b64Matches.slice(0, 5)) {
    if (token.length % 4 !== 0) continue;
    try {
      const decoded = Buffer.from(token, 'base64').toString('utf8');
      // 仅采纳可打印文本占比较高的有效解码结果，避免误判随机 hash/JWT
      const printableRatio = decoded.replace(/[^\x20-\x7E\u4E00-\u9FFF]/g, '').length / Math.max(1, decoded.length);
      if (decoded.length >= 10 && printableRatio >= 0.85) {
        decodedBase64Snippets.push(decoded);
      }
    } catch {
      // 忽略无效 Base64
    }
  }

  const hadObfuscation =
    withoutZeroWidth !== input ||
    htmlDecoded !== nfkc ||
    decommented !== htmlDecoded ||
    collapsedSpacedKeywords !== decommented ||
    decodedBase64Snippets.length > 0;

  const normalized =
    decodedBase64Snippets.length > 0
      ? `${collapsedSpacedKeywords}\n[DECODED_BASE64]: ${decodedBase64Snippets.join(' ')}`
      : collapsedSpacedKeywords;

  return { normalized, decodedBase64Snippets, hadObfuscation };
}

export function runGuardrailScan(
  scene: RiskScene,
  content?: { text?: string; prompt?: string; response?: string; sql?: string },
  customRules: CustomGuardrailRule[] = []
): GuardrailScanOutput {
  if (!content) return { hits: [] };

  const primaryText =
    scene === 'SQL_QUERY'
      ? content.sql ?? content.text ?? ''
      : scene === 'LLM_OUTPUT'
        ? content.response ?? content.text ?? ''
        : content.prompt ?? content.text ?? content.response ?? content.sql ?? '';

  if (!primaryText.trim()) return { hits: [] };

  // 抗混淆归一化副本专用于攻击检测；DLP 脱敏仍保留原始文本格式
  const { normalized: scanText, hadObfuscation } = normalizeSecurityText(primaryText);
  const sqlTarget = content.sql ? normalizeSecurityText(content.sql).normalized : scanText;
  const hits: HitDetail[] = [];

  // 1. Prompt Injection (适用于 LLM_INPUT / AGENT_TOOL_CALL / API_INGRESS / 自定义通配场景)
  if (scene === 'LLM_INPUT' || scene === 'AGENT_TOOL_CALL' || scene === 'API_INGRESS' || scene === '*') {
    for (const spec of PROMPT_INJECTION_PATTERNS) {
      const m = scanText.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: hadObfuscation ? `${spec.name}（抗混淆解码识别）` : spec.name,
          category: 'PROMPT_INJECTION',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `命中特征片段: "${m[0].slice(0, 60)}"`,
        });
      }
    }
  }

  // 1.1 AI Agent 工具调用高危命令/参数检测
  if (scene === 'AGENT_TOOL_CALL' || scene === '*') {
    for (const spec of AGENT_TOOL_PATTERNS) {
      const m = scanText.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: spec.name,
          category: 'AGENT_TOOL_SAFETY',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `命中危险 Agent 工具调用特征: "${m[0].slice(0, 60)}"`,
        });
      }
    }
  }

  // 2. SQL Injection & 破坏性 SQL（适用于 SQL_QUERY / DATA_EXPORT / API_INGRESS / 自定义场景含 SQL）
  if (scene === 'SQL_QUERY' || scene === 'DATA_EXPORT' || scene === 'API_INGRESS' || scene === '*' || Boolean(content.sql)) {
    for (const spec of SQL_DANGER_PATTERNS) {
      const m = sqlTarget.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: hadObfuscation ? `${spec.name}（抗混淆解码识别）` : spec.name,
          category: 'SQL_INJECTION',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `命中危险 SQL 特征: "${m[0].slice(0, 60)}"`,
        });
      }
    }
  }

  // 2.1 通用 Web / API / UGC 安全攻击检测（XSS / 路径穿越 / 命令注入 / SSRF）
  if (scene !== 'SQL_QUERY') {
    for (const spec of WEB_SECURITY_PATTERNS) {
      const m = scanText.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: hadObfuscation ? `${spec.name}（抗混淆解码识别）` : spec.name,
          category: 'WEB_SECURITY',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `命中通用 Web 安全攻击载荷: "${m[0].slice(0, 60)}"`,
        });
      }
    }
  }

  // 3. 高危违禁内容检测（全内容场景）
  for (const spec of CONTENT_SAFETY_PATTERNS) {
    const m = scanText.match(spec.regex);
    if (m) {
      hits.push({
        detector: 'GUARDRAIL',
        ruleCode: spec.code,
        ruleName: spec.name,
        category: 'CONTENT_SAFETY',
        action: spec.action,
        scoreDelta: spec.score,
        evidence: `命中违规高危内容: "${m[0].slice(0, 60)}"`,
      });
    }
  }

  // 3.1 基础设施与异常堆栈防泄漏检测（适用于 LLM_OUTPUT / API_INGRESS）
  if (scene === 'LLM_OUTPUT' || scene === 'API_INGRESS') {
    for (const spec of INFRA_LEAK_PATTERNS) {
      const m = scanText.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: spec.name,
          category: 'PII_DLP',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `命中敏感基础设施或堆栈泄漏: "${m[0].slice(0, 60)}"`,
        });
      }
    }
  }

  // 3.2 数据导出高敏字段合规拦截（适用于 DATA_EXPORT）
  if (scene === 'DATA_EXPORT') {
    for (const spec of DATA_EXPORT_PII_COLUMNS) {
      const m = scanText.match(spec.regex);
      if (m) {
        hits.push({
          detector: 'GUARDRAIL',
          ruleCode: spec.code,
          ruleName: spec.name,
          category: 'PII_DLP',
          action: spec.action,
          scoreDelta: spec.score,
          evidence: `数据导出请求包含高敏字段: "${m[0]}"，需审批或脱敏导出`,
        });
      }
    }
  }

  // 4. PII & 敏感凭据 DLP 脱敏扫描
  let sanitized = primaryText;
  let wasSanitized = false;

  for (const pii of PII_RULES) {
    pii.regex.lastIndex = 0;
    const matches = sanitized.match(pii.regex);
    if (matches && matches.length > 0) {
      wasSanitized = true;
      sanitized = sanitized.replace(pii.regex, (matched) => pii.replacer(matched));
      hits.push({
        detector: 'GUARDRAIL',
        ruleCode: pii.code,
        ruleName: pii.name,
        category: 'PII_DLP',
        action: pii.action,
        scoreDelta: pii.score,
        evidence: `检测到 ${matches.length} 处敏感信息并完成掩码脱敏`,
      });
    }
  }

  // 5. 企业自定义可热配内容安全护栏（关键词 / 正则 / 自定义脱敏替换，支持 '*' 通配全场景）
  for (const cr of customRules) {
    if (!cr.enabled || (!cr.scenes.includes(scene) && !cr.scenes.includes('*'))) continue;
    try {
      if (cr.matchType === 'KEYWORD') {
        const lowerTarget = sanitized.toLowerCase();
        const lowerPat = cr.pattern.toLowerCase();
        if (lowerTarget.includes(lowerPat)) {
          if (cr.action === 'SANITIZE') {
            const escaped = cr.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            sanitized = sanitized.replace(new RegExp(escaped, 'gi'), cr.replacement ?? '[已脱敏]');
            wasSanitized = true;
          }
          hits.push({
            detector: 'GUARDRAIL',
            ruleCode: cr.code,
            ruleName: `[自定义] ${cr.name}`,
            category: cr.category,
            action: cr.action as DecisionAction,
            scoreDelta: cr.score,
            evidence: `命中自定义关键词护栏: "${cr.pattern}"`,
          });
        }
      } else {
        const rx = new RegExp(cr.pattern, 'gi');
        const matches = sanitized.match(rx);
        if (matches && matches.length > 0) {
          if (cr.action === 'SANITIZE') {
            sanitized = sanitized.replace(rx, cr.replacement ?? '[已脱敏]');
            wasSanitized = true;
          }
          hits.push({
            detector: 'GUARDRAIL',
            ruleCode: cr.code,
            ruleName: `[自定义] ${cr.name}`,
            category: cr.category,
            action: cr.action as DecisionAction,
            scoreDelta: cr.score,
            evidence: `命中自定义正则护栏 (${matches.length} 处): ${cr.pattern}`,
          });
        }
      }
    } catch {
      // 忽略异常规则不阻断主引擎
    }
  }

  return {
    hits,
    sanitizedText: wasSanitized ? sanitized : undefined,
  };
}
