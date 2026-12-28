/**
 * 本地快速内容安全脱敏与基础护栏辅助工具（可在 SDK 侧做毫秒级前置保护）
 */
const PHONE_REGEX = /(?<!\d)(1[3-9]\d)(\d{4})(\d{4})(?!\d)/g;
const ID_CARD_REGEX = /(?<!\d)([1-9]\d{5})(\d{8})(\d{3}[\dXx])(?!\d)/g;
const EMAIL_REGEX = /([a-zA-Z0-9._%+-]{2})[a-zA-Z0-9._%+-]*(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
const SECRET_REGEX = /\b(sk-[a-zA-Z0-9]{16,}|rs_live_[a-zA-Z0-9_-]{12,}|AKIA[0-9A-Z]{16})\b/g;

export function maskSensitiveTextLocal(text: string): { masked: string; redactedCount: number } {
  let redactedCount = 0;
  let masked = text.replace(PHONE_REGEX, (_m, p1: string, _p2: string, p3: string) => {
    redactedCount++;
    return `${p1}****${p3}`;
  });
  masked = masked.replace(ID_CARD_REGEX, (_m, p1: string, _p2: string, p3: string) => {
    redactedCount++;
    return `${p1}********${p3}`;
  });
  masked = masked.replace(EMAIL_REGEX, (_m, p1: string, p2: string) => {
    redactedCount++;
    return `${p1}***${p2}`;
  });
  masked = masked.replace(SECRET_REGEX, () => {
    redactedCount++;
    return '[REDACTED_SECRET]';
  });
  return { masked, redactedCount };
}
