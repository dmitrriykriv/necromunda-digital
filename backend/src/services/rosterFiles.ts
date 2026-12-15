import type { Roster, RosterIndex } from '../../../shared/roster.ts';
import { normalizeRoster, slugify, toIndexItem } from '../../../shared/roster.ts';
import {
  deleteRosterRecord,
  getRosterData,
  listRosterRows,
  rosterFileExists,
  scopeOfDir,
  upsertRosterRecord,
} from '../db.ts';

const INDEX = 'index.json';

export function isRosterFile(name: string): boolean {
  return name.endsWith('.json') && name !== INDEX && !name.includes('..');
}

function parseRoster(raw: string): Roster | null {
  try {
    return normalizeRoster(JSON.parse(raw) as Partial<Roster>);
  } catch {
    return null;
  }
}

export async function rebuildIndex(dir: string): Promise<RosterIndex> {
  const scope = scopeOfDir(dir);
  if (!scope) return { rosters: [] };
  const rosters = [];
  for (const row of listRosterRows(scope)) {
    const roster = parseRoster(row.data);
    if (roster) rosters.push(toIndexItem(roster, row.file));
  }
  return { rosters };
}

export async function readRoster(dir: string, file: string): Promise<Roster | null> {
  const scope = scopeOfDir(dir);
  if (!scope || !isRosterFile(file)) return null;
  const data = getRosterData(scope, file);
  return data ? parseRoster(data) : null;
}

export async function saveRoster(
  dir: string,
  incoming: Partial<Roster>,
): Promise<{ roster: Roster; file: string; index: RosterIndex }> {
  const scope = scopeOfDir(dir);
  if (!scope) throw new Error('Некорректный каталог ростера');
  const roster = normalizeRoster(incoming);
  roster.id = slugify(roster.id || roster.name || 'roster');
  roster.updatedAt = new Date().toISOString().slice(0, 10);
  roster.factionName = roster.factionName || roster.faction;
  const file = `${roster.id}.json`;
  upsertRosterRecord(scope, file, roster, roster.updatedAt);
  const index = await rebuildIndex(dir);
  return { roster, file, index };
}

export async function deleteRoster(dir: string, file: string): Promise<RosterIndex | null> {
  const scope = scopeOfDir(dir);
  if (!scope || !isRosterFile(file)) return null;
  deleteRosterRecord(scope, file);
  return rebuildIndex(dir);
}

export function hasRosterFile(dir: string, file: string): boolean {
  const scope = scopeOfDir(dir);
  return !!scope && isRosterFile(file) && rosterFileExists(scope, file);
}
