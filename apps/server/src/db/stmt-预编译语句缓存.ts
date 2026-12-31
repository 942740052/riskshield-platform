import type { StatementSync } from 'node:sqlite';
import type { SqliteDb } from './database-数据库与表结构.js';

const stmtCache = new WeakMap<SqliteDb, Map<string, StatementSync>>();

/**
 * 按数据库实例缓存静态 SQL 预编译语句，减少热路径反复解析开销。
 * 注意：仅可用于静态固定 SQL 字符串，切勿传入拼接动态参数的 SQL。
 */
export function stmt(db: SqliteDb, sql: string): StatementSync {
  let map = stmtCache.get(db);
  if (!map) {
    map = new Map<string, StatementSync>();
    stmtCache.set(db, map);
  }
  let cached = map.get(sql);
  if (!cached) {
    cached = db.prepare(sql);
    map.set(sql, cached);
  }
  return cached;
}
