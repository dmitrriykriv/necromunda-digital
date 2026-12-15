import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CampaignCycle, CampaignDocument, CampaignMeta } from '../../../shared/campaign.ts';
import { normalizeRoster, type Roster } from '../../../shared/roster.ts';
import {
  campaignExists,
  isStoreEmpty,
  LIBRARY_SCOPE,
  runTransaction,
  upsertCampaignRecord,
  upsertRosterRecord,
} from '../db.ts';
import { emptyMeta, isSafeId, normalizeDocument } from './campaignFiles.ts';

const INDEX = 'index.json';

function isRosterFile(name: string): boolean {
  return name.endsWith('.json') && name !== INDEX && !name.includes('..');
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

async function loadLibraryRosters(dir: string): Promise<{ file: string; roster: Roster }[]> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter(isRosterFile).sort();
  const out: { file: string; roster: Roster }[] = [];
  for (const file of names) {
    try {
      const raw = JSON.parse(await readFile(join(dir, file), 'utf8')) as Partial<Roster>;
      out.push({ file, roster: normalizeRoster(raw) });
    } catch {
      continue;
    }
  }
  return out;
}

async function readCycles(dir: string): Promise<Partial<CampaignCycle>[]> {
  const cycleDir = join(dir, 'cycles');
  const names = (await readdir(cycleDir).catch(() => [] as string[])).filter((name) => /^\d+\.json$/.test(name));
  const cycles: Partial<CampaignCycle>[] = [];
  for (const name of names) {
    cycles.push(await readJson<Partial<CampaignCycle>>(join(cycleDir, name), {}));
  }
  return cycles;
}

async function loadCampaignFromDir(root: string, id: string): Promise<{
  doc: CampaignDocument;
  rosters: { file: string; roster: Roster }[];
} | null> {
  if (!isSafeId(id)) return null;
  const dir = join(root, id);
  const meta = await readJson<Partial<CampaignMeta> | null>(join(dir, 'campaign.json'), null);
  if (!meta || !meta.id) return null;
  const doc = normalizeDocument(
    {
      campaign: { ...emptyMeta(id, ''), ...meta, id },
      players: await readJson(join(dir, 'players.json'), []),
      territories: await readJson(join(dir, 'territories.json'), []),
      types: await readJson(join(dir, 'types.json'), { disabled: [], custom: [] }),
      names: await readJson(join(dir, 'names.json'), {}),
      cycles: await readCycles(dir),
    } as Partial<CampaignDocument>,
    id,
  );
  const rosterDir = join(dir, 'rosters');
  const names = (await readdir(rosterDir).catch(() => [] as string[])).filter(isRosterFile).sort();
  const rosters: { file: string; roster: Roster }[] = [];
  for (const file of names) {
    try {
      const raw = JSON.parse(await readFile(join(rosterDir, file), 'utf8')) as Partial<Roster>;
      rosters.push({ file, roster: normalizeRoster(raw) });
    } catch {
      continue;
    }
  }
  return { doc, rosters };
}

async function loadCampaigns(root: string): Promise<{ doc: CampaignDocument; rosters: { file: string; roster: Roster }[] }[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const out: { doc: CampaignDocument; rosters: { file: string; roster: Roster }[] }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isSafeId(entry.name)) continue;
    const loaded = await loadCampaignFromDir(root, entry.name);
    if (loaded) out.push(loaded);
  }
  return out;
}

export async function importJsonIfEmpty(libraryDir: string, campaignsDir: string): Promise<void> {
  if (!isStoreEmpty()) return;
  const libraryRosters = await loadLibraryRosters(libraryDir);
  const campaigns = await loadCampaigns(campaignsDir);
  if (!libraryRosters.length && !campaigns.length) return;
  runTransaction(() => {
    for (const item of libraryRosters) {
      upsertRosterRecord(LIBRARY_SCOPE, item.file, item.roster, item.roster.updatedAt);
    }
    for (const item of campaigns) {
      if (campaignExists(item.doc.campaign.id)) continue;
      upsertCampaignRecord(
        item.doc.campaign.id,
        item.doc.campaign.name,
        item.doc.campaign.status,
        item.doc.campaign.updatedAt,
        item.doc,
      );
      for (const roster of item.rosters) {
        upsertRosterRecord(item.doc.campaign.id, roster.file, roster.roster, roster.roster.updatedAt);
      }
    }
  });
  console.log(`Импорт JSON: ${libraryRosters.length} ростеров, ${campaigns.length} кампаний`);
}
