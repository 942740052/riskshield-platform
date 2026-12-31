import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type SqliteDb = DatabaseSync;

export function createDatabase(dbPath: string): SqliteDb {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA temp_store = MEMORY;');
    db.exec('PRAGMA cache_size = -16000;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  initSchema(db);
  return db;
}

function initSchema(db: SqliteDb): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS policies (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      scene TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'ENFORCE',
      block_threshold INTEGER NOT NULL DEFAULT 75,
      challenge_threshold INTEGER NOT NULL DEFAULT 45,
      description TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY,
      policy_id TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 100,
      weight INTEGER NOT NULL DEFAULT 40,
      action TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      conditions_json TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (policy_id) REFERENCES policies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS apps (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      security_tier TEXT NOT NULL DEFAULT 'L2_IMPORTANT',
      fail_strategy TEXT NOT NULL DEFAULT 'FAIL_OPEN',
      default_policy_id TEXT,
      api_key TEXT NOT NULL UNIQUE,
      owner TEXT NOT NULL DEFAULT 'platform-team',
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (default_policy_id) REFERENCES policies(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS watchlists (
      id TEXT PRIMARY KEY,
      list_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_value TEXT NOT NULL,
      risk_tag TEXT NOT NULL DEFAULT 'MANUAL_TAG',
      reason TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'CONSOLE',
      expires_at TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_watchlists_lookup ON watchlists(entity_type, entity_value, active);

    CREATE TABLE IF NOT EXISTS velocity_policies (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      scene TEXT NOT NULL,
      dimension TEXT NOT NULL,
      window_seconds INTEGER NOT NULL,
      max_requests INTEGER NOT NULL,
      action TEXT NOT NULL DEFAULT 'RATE_LIMIT',
      enabled INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS velocity_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scene TEXT NOT NULL,
      dim_key TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_velocity_events_key_ts ON velocity_events(scene, dim_key, created_at_ms);

    CREATE TABLE IF NOT EXISTS risk_decisions (
      id TEXT PRIMARY KEY,
      trace_id TEXT NOT NULL,
      app_code TEXT NOT NULL,
      scene TEXT NOT NULL,
      policy_code TEXT NOT NULL,
      policy_mode TEXT NOT NULL,
      actor_user_id TEXT,
      actor_ip TEXT,
      actor_device_id TEXT,
      action TEXT NOT NULL,
      shadow_action TEXT NOT NULL,
      risk_score INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      hits_json TEXT NOT NULL,
      payload_preview TEXT NOT NULL DEFAULT '',
      sanitized_text TEXT,
      latency_ms REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_decisions_created ON risk_decisions(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_decisions_app ON risk_decisions(app_code, created_at DESC);

    CREATE TABLE IF NOT EXISTS risk_incidents (
      id TEXT PRIMARY KEY,
      incident_no TEXT NOT NULL UNIQUE,
      decision_id TEXT NOT NULL,
      app_code TEXT NOT NULL,
      scene TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      entity_type TEXT,
      entity_value TEXT,
      risk_score INTEGER NOT NULL,
      hits_json TEXT NOT NULL,
      resolution_note TEXT,
      assignee TEXT,
      synced_to_evalmesh INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_incidents_status ON risk_incidents(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS trimesh_connectors (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      target_type TEXT NOT NULL,
      endpoint_url TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT '',
      last_sync_at TEXT,
      last_status TEXT
    );

    CREATE TABLE IF NOT EXISTS trimesh_events (
      id TEXT PRIMARY KEY,
      connector_id TEXT NOT NULL,
      connector_code TEXT NOT NULL,
      target_type TEXT NOT NULL,
      event_type TEXT NOT NULL,
      direction TEXT NOT NULL DEFAULT 'OUTBOUND',
      status TEXT NOT NULL DEFAULT 'PENDING',
      http_status INTEGER,
      payload_json TEXT NOT NULL,
      response_text TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      delivered_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_trimesh_events_created ON trimesh_events(created_at DESC);

    CREATE TABLE IF NOT EXISTS mock_trimesh_inbox (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      received_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      detail_json TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS policy_snapshots (
      id TEXT PRIMARY KEY,
      policy_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      mode TEXT NOT NULL,
      block_threshold INTEGER NOT NULL,
      challenge_threshold INTEGER NOT NULL,
      rules_count INTEGER NOT NULL DEFAULT 0,
      change_note TEXT NOT NULL DEFAULT '',
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL,
      FOREIGN KEY (policy_id) REFERENCES policies(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_policy_snapshots_lookup ON policy_snapshots(policy_id, version DESC);

    CREATE TABLE IF NOT EXISTS custom_guardrails (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      scenes_json TEXT NOT NULL,
      match_type TEXT NOT NULL DEFAULT 'KEYWORD',
      pattern TEXT NOT NULL,
      action TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 60,
      replacement TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_suites (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_builtin INTEGER NOT NULL DEFAULT 0,
      cases_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_assessment_runs (
      id TEXT PRIMARY KEY,
      run_no TEXT NOT NULL UNIQUE,
      app_code TEXT NOT NULL,
      suite_ids_json TEXT NOT NULL,
      suite_names_json TEXT NOT NULL,
      verdict TEXT NOT NULL,
      defense_score REAL NOT NULL,
      total_cases INTEGER NOT NULL,
      passed_cases INTEGER NOT NULL,
      false_negatives INTEGER NOT NULL,
      false_positives INTEGER NOT NULL,
      p95_latency_ms REAL NOT NULL DEFAULT 0,
      domain_scores_json TEXT NOT NULL,
      outcomes_json TEXT NOT NULL,
      synced_to_trimesh INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_assessment_runs_created ON security_assessment_runs(created_at DESC);
  `);

  // 幂等增量列迁移（兼容已有本地数据库平滑升级至 v4.0 中枢模型）
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // 列已存在则跳过
    }
  };
  safeAlter(`ALTER TABLE policies ADD COLUMN scope TEXT NOT NULL DEFAULT 'GLOBAL';`);
  safeAlter(`ALTER TABLE policies ADD COLUMN app_code TEXT;`);
  safeAlter(`ALTER TABLE rules ADD COLUMN match_logic TEXT NOT NULL DEFAULT 'ALL';`);
  safeAlter(`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;`);

  // 热路径复合索引（决策/工单/策略路由/规则匹配）
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_decisions_actor_user ON risk_decisions(actor_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_decisions_actor_ip ON risk_decisions(actor_ip, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_incidents_entity ON risk_incidents(entity_type, entity_value, status);
    CREATE INDEX IF NOT EXISTS idx_policies_route ON policies(scope, app_code, scene);
    CREATE INDEX IF NOT EXISTS idx_rules_policy ON rules(policy_id, enabled, priority);
  `);
}
