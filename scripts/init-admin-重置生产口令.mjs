import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function hashScrypt(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function genStrongPassword() {
  return `Rs!${crypto.randomBytes(12).toString('base64url')}`;
}

function parseArgs(argv) {
  const out = {
    db: process.env.DB_PATH ?? 'apps/server/data/riskshield.db',
    admin: null,
    ops: null,
    auditor: null,
    genSecret: argv.includes('--gen-secret'),
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--db' && argv[i + 1]) out.db = argv[++i];
    else if (argv[i] === '--admin' && argv[i + 1]) out.admin = argv[++i];
    else if (argv[i] === '--ops' && argv[i + 1]) out.ops = argv[++i];
    else if (argv[i] === '--auditor' && argv[i + 1]) out.auditor = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const resolvedDb = path.resolve(args.db);
if (!fs.existsSync(resolvedDb)) {
  console.error(`[RiskShield-AuthInit] 数据库不存在: ${resolvedDb}（请先启动服务初始化表结构或通过 --db 指定路径）`);
  process.exit(1);
}

const targets = [
  { username: 'admin', password: args.admin ?? genStrongPassword() },
  { username: 'risk-ops', password: args.ops ?? genStrongPassword() },
  { username: 'auditor', password: args.auditor ?? genStrongPassword() },
];

for (const t of targets) {
  if (t.password.length < 10) {
    console.error(`[RiskShield-AuthInit] 账号 ${t.username} 新密码长度不足 10 位，已中止。`);
    process.exit(1);
  }
}

const db = new DatabaseSync(resolvedDb);
try {
  try {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;');
  } catch {
    // 列已存在
  }
  const update = db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE username = ?');
  const rotated = [];
  for (const t of targets) {
    const res = update.run(hashScrypt(t.password), t.username);
    if (res.changes > 0) {
      rotated.push({ username: t.username, newPassword: t.password });
    }
  }
  const output = {
    ok: true,
    db: resolvedDb,
    rotatedCount: rotated.length,
    note: '请立即安全保管以下新口令，所有历史登录 Token 已被强制吊销！',
    accounts: rotated,
    ...(args.genSecret ? { suggestedAuthSecret: crypto.randomBytes(32).toString('hex') } : {}),
  };
  console.log(JSON.stringify(output, null, 2));
} finally {
  db.close();
}
