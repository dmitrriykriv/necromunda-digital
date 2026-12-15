import { createRequire } from 'node:module';
import { isAbsolute, relative, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3') as typeof import('better-sqlite3');

export const LIBRARY_SCOPE = 'library';

const SAFE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Sqlite = InstanceType<typeof Database>;

let db: Sqlite | null = null;
let libraryDir = '';
let campaignsDir = '';

function isSafeId(id: string): boolean {
  return SAFE_ID.test(id);
}

export function openStore(options: {
  dbPath: string;
  libraryDir: string;
  campaignsDir: string;
}): void {
  libraryDir = resolve(options.libraryDir);
  campaignsDir = resolve(options.campaignsDir);
  db = new Database(options.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS rosters (
      scope TEXT NOT NULL,
      file TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (scope, file)
    );
    CREATE INDEX IF NOT EXISTS rosters_scope ON rosters(scope);
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS campaigns_status_name ON campaigns(status, name);
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status, created_at);
  `);
}

export function getDb(): Sqlite {
  if (!db) throw new Error('Хранилище не открыто');
  return db;
}

export function scopeOfDir(dir: string): string | null {
  if (!libraryDir || !campaignsDir) throw new Error('Хранилище не открыто');
  const resolved = resolve(dir);
  if (resolved === libraryDir) return LIBRARY_SCOPE;
  const rel = relative(campaignsDir, resolved);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  const parts = rel.split(/[/\\]/);
  if (parts.length === 2 && parts[1] === 'rosters' && isSafeId(parts[0])) return parts[0];
  return null;
}

export function isStoreEmpty(): boolean {
  const rosters = getDb().prepare('SELECT COUNT(*) AS n FROM rosters').get() as { n: number };
  const campaigns = getDb().prepare('SELECT COUNT(*) AS n FROM campaigns').get() as { n: number };
  return rosters.n === 0 && campaigns.n === 0;
}

export function runTransaction<T>(fn: () => T): T {
  return getDb().transaction(fn).immediate();
}

export function upsertRosterRecord(scope: string, file: string, data: unknown, updatedAt: string): void {
  getDb()
    .prepare(
      `INSERT INTO rosters (scope, file, data, updated_at)
       VALUES (@scope, @file, @data, @updated_at)
       ON CONFLICT(scope, file) DO UPDATE SET
         data = excluded.data,
         updated_at = excluded.updated_at`,
    )
    .run({ scope, file, data: JSON.stringify(data), updated_at: updatedAt });
}

export function deleteRosterRecord(scope: string, file: string): void {
  getDb().prepare('DELETE FROM rosters WHERE scope = ? AND file = ?').run(scope, file);
}

export function getRosterData(scope: string, file: string): string | null {
  const row = getDb()
    .prepare('SELECT data FROM rosters WHERE scope = ? AND file = ?')
    .get(scope, file) as { data: string } | undefined;
  return row?.data ?? null;
}

export function listRosterRows(scope: string): { file: string; data: string }[] {
  return getDb()
    .prepare('SELECT file, data FROM rosters WHERE scope = ? ORDER BY file')
    .all(scope) as { file: string; data: string }[];
}

export function rosterFileExists(scope: string, file: string): boolean {
  const row = getDb()
    .prepare('SELECT 1 AS ok FROM rosters WHERE scope = ? AND file = ?')
    .get(scope, file) as { ok: number } | undefined;
  return !!row;
}

export function upsertCampaignRecord(id: string, name: string, status: string, updatedAt: string, data: unknown): void {
  getDb()
    .prepare(
      `INSERT INTO campaigns (id, name, status, updated_at, data)
       VALUES (@id, @name, @status, @updated_at, @data)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         status = excluded.status,
         updated_at = excluded.updated_at,
         data = excluded.data`,
    )
    .run({ id, name, status, updated_at: updatedAt, data: JSON.stringify(data) });
}

export function getCampaignData(id: string): string | null {
  const row = getDb().prepare('SELECT data FROM campaigns WHERE id = ?').get(id) as { data: string } | undefined;
  return row?.data ?? null;
}

export function campaignExists(id: string): boolean {
  const row = getDb().prepare('SELECT 1 AS ok FROM campaigns WHERE id = ?').get(id) as { ok: number } | undefined;
  return !!row;
}

export function listCampaignRows(): { id: string; data: string }[] {
  return getDb().prepare('SELECT id, data FROM campaigns').all() as { id: string; data: string }[];
}

export function deleteCampaignRecord(id: string): void {
  runTransaction(() => {
    getDb().prepare('DELETE FROM rosters WHERE scope = ?').run(id);
    getDb().prepare('DELETE FROM campaigns WHERE id = ?').run(id);
  });
}

export type TaskRow = {
  id: string;
  name: string;
  comment: string;
  status: string;
  created_at: string;
  updated_at: string;
};

const TASK_ORDER = `CASE status
  WHEN 'заявлено' THEN 0
  WHEN 'Принято' THEN 1
  WHEN 'В работе' THEN 2
  WHEN 'Выполнено' THEN 3
  ELSE 4 END, created_at DESC`;

export function listTaskRows(): TaskRow[] {
  return getDb()
    .prepare(`SELECT id, name, comment, status, created_at, updated_at FROM tasks ORDER BY ${TASK_ORDER}`)
    .all() as TaskRow[];
}

export function getTaskRow(id: string): TaskRow | null {
  const row = getDb()
    .prepare('SELECT id, name, comment, status, created_at, updated_at FROM tasks WHERE id = ?')
    .get(id) as TaskRow | undefined;
  return row ?? null;
}

export function insertTaskRow(row: TaskRow): void {
  getDb()
    .prepare(
      `INSERT INTO tasks (id, name, comment, status, created_at, updated_at)
       VALUES (@id, @name, @comment, @status, @created_at, @updated_at)`,
    )
    .run(row);
}

export function updateTaskRow(id: string, fields: { name: string; comment: string; status: string; updated_at: string }): boolean {
  const result = getDb()
    .prepare(
      `UPDATE tasks SET name = @name, comment = @comment, status = @status, updated_at = @updated_at WHERE id = @id`,
    )
    .run({ id, ...fields });
  return result.changes > 0;
}

export function deleteTaskRow(id: string): boolean {
  const result = getDb().prepare('DELETE FROM tasks WHERE id = ?').run(id);
  return result.changes > 0;
}
