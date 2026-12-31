-- RiskShield-盾脉安全风控中台 PostgreSQL 15+ 多节点水平扩展建表蓝图
-- 适用场景：当业务并发超过单机 SQLite 上限（> 1,500 RPS 读 / > 750 RPS 写）或需要多副本高可用部署时启用。
-- 建议配合 Redis（ZSET 滑动窗口）承接 velocity_events 高频频控计数。

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  scene TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'GLOBAL',
  app_code TEXT,
  mode TEXT NOT NULL DEFAULT 'ENFORCE',
  block_threshold INTEGER NOT NULL DEFAULT 75,
  challenge_threshold INTEGER NOT NULL DEFAULT 45,
  description TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_policies_route ON policies(scope, app_code, scene);

CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY,
  policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100,
  weight INTEGER NOT NULL DEFAULT 40,
  action TEXT NOT NULL,
  match_logic TEXT NOT NULL DEFAULT 'ALL',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  conditions_json JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rules_policy ON rules(policy_id, enabled, priority);

CREATE TABLE IF NOT EXISTS apps (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  security_tier TEXT NOT NULL DEFAULT 'L2_IMPORTANT',
  fail_strategy TEXT NOT NULL DEFAULT 'FAIL_OPEN',
  default_policy_id TEXT REFERENCES policies(id) ON DELETE SET NULL,
  api_key TEXT NOT NULL UNIQUE,
  owner TEXT NOT NULL DEFAULT 'platform-team',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS watchlists (
  id TEXT PRIMARY KEY,
  list_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_value TEXT NOT NULL,
  risk_tag TEXT NOT NULL DEFAULT 'MANUAL_TAG',
  reason TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'CONSOLE',
  expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NOT NULL DEFAULT ''
);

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
  hits_json JSONB NOT NULL,
  payload_preview TEXT NOT NULL DEFAULT '',
  sanitized_text TEXT,
  latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_decisions_created ON risk_decisions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_app ON risk_decisions(app_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_actor_user ON risk_decisions(actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_actor_ip ON risk_decisions(actor_ip, created_at DESC);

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
  hits_json JSONB NOT NULL,
  resolution_note TEXT,
  assignee TEXT,
  synced_to_evalmesh BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON risk_incidents(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_entity ON risk_incidents(entity_type, entity_value, status);

CREATE TABLE IF NOT EXISTS trimesh_connectors (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  target_type TEXT NOT NULL,
  endpoint_url TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NOT NULL DEFAULT '',
  last_sync_at TIMESTAMPTZ,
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
  payload_json JSONB NOT NULL,
  response_text TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_trimesh_events_created ON trimesh_events(created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  seq BIGSERIAL PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  actor TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  detail_json JSONB NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policy_snapshots (
  id TEXT PRIMARY KEY,
  policy_id TEXT NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  mode TEXT NOT NULL,
  block_threshold INTEGER NOT NULL,
  challenge_threshold INTEGER NOT NULL,
  rules_count INTEGER NOT NULL DEFAULT 0,
  change_note TEXT NOT NULL DEFAULT '',
  snapshot_json JSONB NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_policy_snapshots_lookup ON policy_snapshots(policy_id, version DESC);

CREATE TABLE IF NOT EXISTS custom_guardrails (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  scenes_json JSONB NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'KEYWORD',
  pattern TEXT NOT NULL,
  action TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 60,
  replacement TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS security_suites (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
  cases_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS security_assessment_runs (
  id TEXT PRIMARY KEY,
  run_no TEXT NOT NULL UNIQUE,
  app_code TEXT NOT NULL,
  suite_ids_json JSONB NOT NULL,
  suite_names_json JSONB NOT NULL,
  verdict TEXT NOT NULL,
  defense_score DOUBLE PRECISION NOT NULL,
  total_cases INTEGER NOT NULL,
  passed_cases INTEGER NOT NULL,
  false_negatives INTEGER NOT NULL,
  false_positives INTEGER NOT NULL,
  p95_latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
  domain_scores_json JSONB NOT NULL,
  outcomes_json JSONB NOT NULL,
  synced_to_trimesh BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessment_runs_created ON security_assessment_runs(created_at DESC);
