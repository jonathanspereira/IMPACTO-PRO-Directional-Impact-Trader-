// Persistência SQLite (node:sqlite, Node 22+). Banco persistente em disco.
// Tabelas para notícias, dados econômicos, decisões, preços, análises, alertas,
// fontes, runs de coleta, eventos, cache.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DB_PATH = process.env.EI_DB_PATH || resolve(process.cwd(), 'data', 'economic-intelligence.db');
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  source TEXT, source_name TEXT, provider TEXT, source_url TEXT,
  title TEXT, title_pt_br TEXT, summary TEXT, summary_pt_br TEXT, link TEXT,
  country TEXT, institution TEXT, currency TEXT,
  published_at TEXT, fetched_at TEXT, last_update TEXT,
  validation_status TEXT DEFAULT 'unconfirmed',
  raw TEXT
);
CREATE TABLE IF NOT EXISTS indicators (
  id TEXT PRIMARY KEY,
  indicator TEXT, country TEXT, currency TEXT, source TEXT, source_name TEXT,
  previous TEXT, forecast TEXT, actual TEXT, unit TEXT,
  reference_period TEXT, event_time TEXT, impact_expected TEXT,
  published_at TEXT, fetched_at TEXT, last_update TEXT, validation_status TEXT, raw TEXT
);
CREATE TABLE IF NOT EXISTS central_bank_decisions (
  id TEXT PRIMARY KEY, bank TEXT, country TEXT, currency TEXT,
  decision TEXT, rate TEXT, previous_rate TEXT, effective_at TEXT,
  published_at TEXT, fetched_at TEXT, source TEXT, source_url TEXT, raw TEXT
);
CREATE TABLE IF NOT EXISTS market_quotes (
  id TEXT PRIMARY KEY, symbol TEXT, name TEXT, region TEXT, country TEXT, currency_pair TEXT,
  price REAL, change REAL, change_pct REAL, source TEXT,
  as_of TEXT, fetched_at TEXT, validation_status TEXT
);
CREATE TABLE IF NOT EXISTS economic_events (
  id TEXT PRIMARY KEY, title TEXT, country TEXT, currency TEXT, event_time TEXT,
  impact_expected TEXT, previous TEXT, forecast TEXT, actual TEXT, source TEXT, fetched_at TEXT
);
CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY, news_id TEXT, kind TEXT,
  impact TEXT, affected_assets TEXT, facts TEXT, expectations TEXT, hypotheses TEXT,
  price_reaction TEXT, divergence TEXT, summary TEXT, provider TEXT,
  created_at TEXT, FOREIGN KEY (news_id) REFERENCES news(id)
);
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY, type TEXT, severity TEXT, title TEXT, message TEXT,
  country TEXT, currency TEXT, asset TEXT, source TEXT, source_url TEXT,
  news_id TEXT, created_at TEXT, read INTEGER DEFAULT 0, filters TEXT
);
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY, name TEXT, kind TEXT, status TEXT, last_test TEXT, last_error TEXT,
  last_fetch_at TEXT, last_count INTEGER, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS collection_runs (
  id TEXT PRIMARY KEY, source TEXT, started_at TEXT, finished_at TEXT,
  ok INTEGER, count INTEGER, error TEXT
);
CREATE TABLE IF NOT EXISTS alert_preferences (
  id TEXT PRIMARY KEY, countries TEXT, currencies TEXT, assets TEXT,
  min_severity TEXT DEFAULT 'IMPACTO_MODERADO', types TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY, value TEXT, expires_at TEXT
);
`;
db.exec(SCHEMA);\n\n// Migração compatível com bancos SQLite persistentes já existentes.\nconst newsColumns = new Set(db.prepare('PRAGMA table_info(news)').all().map((column) => column.name));\nif (!newsColumns.has('title_pt_br')) db.exec('ALTER TABLE news ADD COLUMN title_pt_br TEXT');\nif (!newsColumns.has('summary_pt_br')) db.exec('ALTER TABLE news ADD COLUMN summary_pt_br TEXT');

const stmt = (sql) => db.prepare(sql);

export function upsert(table, id, fields) {
  const keys = Object.keys(fields);
  const cols = ['id', ...keys];
  const placeholders = cols.map(() => '?').join(',');
  const updates = keys.map((k) => `${k}=excluded.${k}`).join(',');
  stmt(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates}`)
    .run(id, ...keys.map((k) => normalize(fields[k])));
}
function normalize(v) { if (v == null) return null; if (typeof v === 'object') return JSON.stringify(v); if (typeof v === 'boolean') return v ? 1 : 0; return v; }

export function query(sql, params = []) { return stmt(sql).all(...params); }
export function run(sql, params = []) { return stmt(sql).run(...params); }

export function cacheGet(key) {
  const row = stmt('SELECT value, expires_at FROM cache WHERE key=?').get(key);
  if (!row) return null;
  if (row.expires_at && Date.parse(row.expires_at) < Date.now()) { run('DELETE FROM cache WHERE key=?', [key]); return null; }
  try { return JSON.parse(row.value); } catch { return row.value; }
}
export function cacheSet(key, value, ttlMs = 60000) {
  // tabela `cache` usa coluna `key`, não `id`. Upsert manual correto.
  run(
    `INSERT INTO cache (key, value, expires_at) VALUES (?,?,?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value, expires_at=excluded.expires_at`,
    [key, JSON.stringify(value), new Date(Date.now() + ttlMs).toISOString()]
  );
}

export function logRun(source, startedAt, { ok, count = 0, error = null }) {
  upsert('collection_runs', `${source}_${startedAt}`, {
    source, started_at: startedAt, finished_at: new Date().toISOString(), ok: ok ? 1 : 0, count, error,
  });
}
export function dbPath() { return DB_PATH; }
