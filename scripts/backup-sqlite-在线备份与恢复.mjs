import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function parseArgs(argv) {
  const out = { restore: null, db: process.env.DB_PATH ?? 'apps/server/data/riskshield.db', outDir: process.env.BACKUP_DIR ?? 'backups', keep: Number(process.env.KEEP_BACKUPS ?? 14) };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--restore' && argv[i + 1]) out.restore = argv[++i];
    else if (a === '--db' && argv[i + 1]) out.db = argv[++i];
    else if (a === '--out' && argv[i + 1]) out.outDir = argv[++i];
    else if (a === '--keep' && argv[i + 1]) out.keep = Number(argv[++i]);
  }
  return out;
}

function runBackup({ db: dbPath, outDir, keep }) {
  const resolvedDb = path.resolve(dbPath);
  if (!fs.existsSync(resolvedDb)) {
    console.error(`[RiskShield-Backup] 数据库文件不存在: ${resolvedDb}`);
    process.exit(1);
  }
  const resolvedOut = path.resolve(outDir);
  fs.mkdirSync(resolvedOut, { recursive: true });

  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = path.join(resolvedOut, `riskshield-${ts}.db`);
  const escapedTarget = backupFile.replace(/'/g, "''");

  const db = new DatabaseSync(resolvedDb, { readOnly: false });
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(`VACUUM INTO '${escapedTarget}';`);
  } finally {
    db.close();
  }

  // 对生成的备份做完整性自检
  const checkDb = new DatabaseSync(backupFile, { readOnly: true });
  let integrity = 'unknown';
  let auditCount = 0;
  let decisionCount = 0;
  try {
    const ic = checkDb.prepare('PRAGMA integrity_check;').get();
    integrity = ic?.integrity_check ?? 'failed';
    auditCount = Number(checkDb.prepare('SELECT COUNT(*) as cnt FROM audit_logs').get()?.cnt ?? 0);
    decisionCount = Number(checkDb.prepare('SELECT COUNT(*) as cnt FROM risk_decisions').get()?.cnt ?? 0);
  } finally {
    checkDb.close();
  }

  if (integrity !== 'ok') {
    fs.rmSync(backupFile, { force: true });
    console.error(`[RiskShield-Backup] 备份完整性校验失败: ${integrity}`);
    process.exit(1);
  }

  const sha256 = sha256File(backupFile);
  const sizeBytes = fs.statSync(backupFile).size;
  const manifest = {
    backupFile: path.basename(backupFile),
    sourceDb: resolvedDb,
    createdAt: new Date().toISOString(),
    sizeBytes,
    sha256,
    integrity,
    auditLogsCount: auditCount,
    decisionsCount: decisionCount,
  };
  fs.writeFileSync(`${backupFile}.sha256.json`, JSON.stringify(manifest, null, 2), 'utf8');

  // 滚动清理超出保留数量的旧备份
  const files = fs
    .readdirSync(resolvedOut)
    .filter((f) => f.startsWith('riskshield-') && f.endsWith('.db'))
    .sort()
    .reverse();
  let pruned = 0;
  for (const old of files.slice(Math.max(1, keep))) {
    fs.rmSync(path.join(resolvedOut, old), { force: true });
    fs.rmSync(path.join(resolvedOut, `${old}.sha256.json`), { force: true });
    pruned++;
  }

  console.log(JSON.stringify({ ok: true, action: 'backup', backupFile, sizeBytes, sha256, auditCount, decisionCount, pruned }));
}

function runRestore({ restore, db: targetPath }) {
  const backupFile = path.resolve(restore);
  const targetDb = path.resolve(targetPath);
  if (!fs.existsSync(backupFile)) {
    console.error(`[RiskShield-Restore] 备份文件不存在: ${backupFile}`);
    process.exit(1);
  }

  const manifestPath = `${backupFile}.sha256.json`;
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const actualSha = sha256File(backupFile);
    if (manifest.sha256 && manifest.sha256 !== actualSha) {
      console.error(`[RiskShield-Restore] SHA-256 校验不匹配！期望 ${manifest.sha256}，实际 ${actualSha}`);
      process.exit(1);
    }
  }

  const checkDb = new DatabaseSync(backupFile, { readOnly: true });
  try {
    const ic = checkDb.prepare('PRAGMA integrity_check;').get();
    if (ic?.integrity_check !== 'ok') {
      console.error(`[RiskShield-Restore] 备份文件损坏: ${ic?.integrity_check}`);
      process.exit(1);
    }
  } finally {
    checkDb.close();
  }

  fs.mkdirSync(path.dirname(targetDb), { recursive: true });
  if (fs.existsSync(targetDb)) {
    fs.copyFileSync(targetDb, `${targetDb}.pre-restore.bak`);
  }
  fs.rmSync(`${targetDb}-wal`, { force: true });
  fs.rmSync(`${targetDb}-shm`, { force: true });
  fs.copyFileSync(backupFile, targetDb);

  console.log(JSON.stringify({ ok: true, action: 'restore', backupFile, targetDb, preRestoreSnapshot: `${targetDb}.pre-restore.bak` }));
}

const args = parseArgs(process.argv.slice(2));
if (args.restore) runRestore(args);
else runBackup(args);
