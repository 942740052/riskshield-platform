import fs from 'node:fs';
import type { SqliteDb } from '../db/database-数据库与表结构.js';
import { realtimeBus } from './realtime-实时事件推送总线.js';

const LATENCY_BUCKETS_MS = [1, 5, 10, 25, 50, 100, 250, 500];

class MetricsRegistry {
  private readonly httpCounters = new Map<string, number>();
  private readonly decisionCounters = new Map<string, number>();
  private readonly latencyBucketCounts = new Array<number>(LATENCY_BUCKETS_MS.length + 1).fill(0);
  private decisionLatencySumMs = 0;
  private decisionLatencyCount = 0;

  recordHttp(method: string, statusCode: number): void {
    const statusClass = `${Math.floor(statusCode / 100)}xx`;
    const key = `${method.toUpperCase()}|${statusClass}`;
    this.httpCounters.set(key, (this.httpCounters.get(key) ?? 0) + 1);
  }

  recordDecision(action: string, latencyMs: number): void {
    this.decisionCounters.set(action, (this.decisionCounters.get(action) ?? 0) + 1);
    this.decisionLatencySumMs += latencyMs;
    this.decisionLatencyCount += 1;
    let placed = false;
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i++) {
      if (latencyMs <= LATENCY_BUCKETS_MS[i]) {
        this.latencyBucketCounts[i] += 1;
        placed = true;
        break;
      }
    }
    if (!placed) {
      this.latencyBucketCounts[LATENCY_BUCKETS_MS.length] += 1;
    }
  }

  renderPrometheus(db: SqliteDb, dbPath: string): string {
    const mem = process.memoryUsage();
    const lines: string[] = [];

    lines.push('# HELP riskshield_up Service health indicator (1 = up)');
    lines.push('# TYPE riskshield_up gauge');
    lines.push('riskshield_up 1');

    lines.push('# HELP riskshield_uptime_seconds Process uptime in seconds');
    lines.push('# TYPE riskshield_uptime_seconds gauge');
    lines.push(`riskshield_uptime_seconds ${Math.round(process.uptime())}`);

    lines.push('# HELP riskshield_process_rss_bytes Resident set size in bytes');
    lines.push('# TYPE riskshield_process_rss_bytes gauge');
    lines.push(`riskshield_process_rss_bytes ${mem.rss}`);

    lines.push('# HELP riskshield_process_heap_used_bytes V8 heap used in bytes');
    lines.push('# TYPE riskshield_process_heap_used_bytes gauge');
    lines.push(`riskshield_process_heap_used_bytes ${mem.heapUsed}`);

    lines.push('# HELP riskshield_sse_subscribers Active SSE console stream subscribers');
    lines.push('# TYPE riskshield_sse_subscribers gauge');
    lines.push(`riskshield_sse_subscribers ${realtimeBus.getSubscriberCount()}`);

    let dbFileBytes = 0;
    if (dbPath !== ':memory:') {
      try {
        dbFileBytes = fs.statSync(dbPath).size;
      } catch {
        dbFileBytes = 0;
      }
    }
    lines.push('# HELP riskshield_db_file_bytes SQLite main database file size in bytes');
    lines.push('# TYPE riskshield_db_file_bytes gauge');
    lines.push(`riskshield_db_file_bytes ${dbFileBytes}`);

    const openIncidents = (
      db.prepare(`SELECT COUNT(*) as cnt FROM risk_incidents WHERE status IN ('OPEN', 'INVESTIGATING')`).get() as {
        cnt: number;
      }
    ).cnt;
    const totalAudit = (db.prepare('SELECT COUNT(*) as cnt FROM audit_logs').get() as { cnt: number }).cnt;
    const totalPolicies = (db.prepare('SELECT COUNT(*) as cnt FROM policies').get() as { cnt: number }).cnt;

    lines.push('# HELP riskshield_incidents_open Current open or investigating risk incidents');
    lines.push('# TYPE riskshield_incidents_open gauge');
    lines.push(`riskshield_incidents_open ${openIncidents}`);

    lines.push('# HELP riskshield_audit_logs_total Total immutable audit log entries');
    lines.push('# TYPE riskshield_audit_logs_total counter');
    lines.push(`riskshield_audit_logs_total ${totalAudit}`);

    lines.push('# HELP riskshield_policies_total Total configured risk policies');
    lines.push('# TYPE riskshield_policies_total gauge');
    lines.push(`riskshield_policies_total ${totalPolicies}`);

    lines.push('# HELP riskshield_http_requests_total Total HTTP requests processed');
    lines.push('# TYPE riskshield_http_requests_total counter');
    for (const [key, count] of this.httpCounters.entries()) {
      const [method, statusClass] = key.split('|');
      lines.push(`riskshield_http_requests_total{method="${method}",status_class="${statusClass}"} ${count}`);
    }

    lines.push('# HELP riskshield_decisions_total Total risk decisions evaluated by action');
    lines.push('# TYPE riskshield_decisions_total counter');
    for (const [action, count] of this.decisionCounters.entries()) {
      lines.push(`riskshield_decisions_total{action="${action}"} ${count}`);
    }

    lines.push('# HELP riskshield_decision_latency_ms Risk decision engine latency histogram in milliseconds');
    lines.push('# TYPE riskshield_decision_latency_ms histogram');
    let cumulative = 0;
    for (let i = 0; i < LATENCY_BUCKETS_MS.length; i++) {
      cumulative += this.latencyBucketCounts[i];
      lines.push(`riskshield_decision_latency_ms_bucket{le="${LATENCY_BUCKETS_MS[i]}"} ${cumulative}`);
    }
    cumulative += this.latencyBucketCounts[LATENCY_BUCKETS_MS.length];
    lines.push(`riskshield_decision_latency_ms_bucket{le="+Inf"} ${cumulative}`);
    lines.push(`riskshield_decision_latency_ms_sum ${Number(this.decisionLatencySumMs.toFixed(2))}`);
    lines.push(`riskshield_decision_latency_ms_count ${this.decisionLatencyCount}`);

    return `${lines.join('\n')}\n`;
  }
}

export const metricsRegistry = new MetricsRegistry();
