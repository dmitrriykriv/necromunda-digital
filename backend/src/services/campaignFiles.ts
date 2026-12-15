import { join } from 'node:path';
import type {
  CampaignCustomType,
  CampaignEventMode,
  CampaignBattle,
  CampaignCycle,
  CampaignCycleAction,
  CampaignCycleEvent,
  CampaignDocument,
  CampaignMission,
  CampaignMissionReinforce,
  CampaignMissionSide,
  CampaignIndex,
  CampaignIndexItem,
  CampaignMeta,
  CampaignNames,
  CampaignPlayer,
  CampaignStatus,
  CampaignTerritory,
  CampaignTypes,
} from '../../../shared/campaign.ts';
import { normalizeRoster, slugify, type Roster } from '../../../shared/roster.ts';
import {
  campaignExists,
  deleteCampaignRecord,
  getCampaignData,
  listCampaignRows,
  runTransaction,
  upsertCampaignRecord,
} from '../db.ts';
import { hasRosterFile, readRoster, saveRoster } from './rosterFiles.ts';

const SAFE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isSafeId(id: string): boolean {
  return SAFE_ID.test(id);
}

function assertId(id: string): void {
  if (!isSafeId(id)) throw new Error('Некорректный id');
}

function campaignDir(root: string, id: string): string {
  assertId(id);
  return join(root, id);
}

function rosterDir(root: string, id: string): string {
  return join(campaignDir(root, id), 'rosters');
}

function text(value: unknown, max = 200): string {
  return String(value ?? '').trim().slice(0, max);
}

function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function statusOf(value: unknown): CampaignStatus {
  return value === 'finished' ? 'finished' : 'active';
}

export function emptyMeta(id: string, name: string): CampaignMeta {
  return {
    id,
    name: name || 'Кампания',
    occupation: 3,
    downtime: 1,
    takeover: 3,
    liveCycle: 1,
    eventMode: 'full',
    status: 'active',
    updatedAt: today(),
  };
}

export function emptyDocument(id: string, name: string): CampaignDocument {
  return {
    campaign: emptyMeta(id, name),
    players: [],
    territories: [],
    types: { disabled: [], custom: [] },
    names: {},
    cycles: [],
  };
}

function normalizePlayer(raw: Partial<CampaignPlayer>): CampaignPlayer | null {
  const id = text(raw.id, 40);
  if (!isSafeId(id)) return null;
  return {
    id,
    name: text(raw.name, 80),
    gangName: text(raw.gangName, 80),
    rosterFile: text(raw.rosterFile, 80),
    sourceRosterFile: text(raw.sourceRosterFile, 80),
    reputation: whole(raw.reputation, 1, 99, 1),
    rating: whole(raw.rating, 0, 1_000_000, 0),
    wealth: whole(raw.wealth, 0, 1_000_000, 0),
    battles: whole(raw.battles, 0, 10_000, 0),
    ooa: whole(raw.ooa, 0, 10_000, 0),
  };
}

function normalizeTerritory(raw: Partial<CampaignTerritory>): CampaignTerritory | null {
  const id = text(raw.id, 40);
  if (!isSafeId(id)) return null;
  const status = text(raw.status, 20);
  return {
    id,
    name: text(raw.name, 80),
    kind: text(raw.kind, 80),
    status: status === 'owned' || status === 'staked' ? status : 'uncontrolled',
    ownerId: text(raw.ownerId, 40),
  };
}

function normalizeCustom(raw: Partial<CampaignCustomType>): CampaignCustomType | null {
  const id = text(raw.id, 40);
  if (!isSafeId(id)) return null;
  const income = raw.income === '' || raw.income == null ? '' : whole(raw.income, 0, 10_000, 0);
  return {
    id,
    name: text(raw.name, 80),
    income,
    extras: text(raw.extras, 500),
  };
}

function normalizeTypes(raw: Partial<CampaignTypes> | undefined): CampaignTypes {
  const disabled = Array.isArray(raw?.disabled)
    ? raw.disabled.map((id) => text(id, 80)).filter((id) => isSafeId(id))
    : [];
  const custom = Array.isArray(raw?.custom)
    ? raw.custom.map((item) => normalizeCustom(item)).filter((item): item is CampaignCustomType => !!item)
    : [];
  return { disabled, custom };
}

function normalizeNames(raw: CampaignNames | undefined): CampaignNames {
  const names: CampaignNames = {};
  if (!raw || typeof raw !== 'object') return names;
  for (const [kind, list] of Object.entries(raw)) {
    const key = text(kind, 80);
    if (!isSafeId(key) || !Array.isArray(list)) continue;
    const seen = new Set<string>();
    names[key] = [];
    for (const item of list) {
      const name = text(item, 80);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      names[key].push(name);
    }
  }
  return names;
}

function idList(value: unknown, max = 40): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const id = text(item, 80);
    if (!id || out.length >= max) continue;
    out.push(id);
  }
  return out;
}

function normalizeDealt(value: unknown): CampaignMissionSide | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CampaignMissionSide>;
  const dealt = {
    custom: idList(raw.custom),
    random: idList(raw.random),
    randomCount: whole(raw.randomCount, 0, 30, 0),
    customNeed: whole(raw.customNeed, 0, 30, 0),
  };
  return dealt.custom.length || dealt.random.length ? dealt : null;
}

function normalizeReinforce(value: unknown): CampaignMissionReinforce | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CampaignMissionReinforce>;
  const waves = Array.isArray(raw.waves) ? raw.waves.slice(0, 12) : [];
  const deck = idList(raw.deck);
  if (!deck.length && !waves.length) return null;
  return {
    size: whole(raw.size, 0, 30, deck.length),
    deck,
    left: idList(raw.left),
    waves: waves.map((wave) => ({
      roll: whole(wave?.roll, 1, 3, 1),
      ids: idList(wave?.ids, 12),
    })),
  };
}

function normalizeMission(value: unknown): CampaignMission | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CampaignMission>;
  const summary = text(raw.summary, 200);
  const nameA = text(raw.nameA, 80);
  const nameB = text(raw.nameB, 80);
  if (!summary && !nameA && !nameB && !whole(raw.deployment, 0, 6, 0)) return null;
  const challenger = raw.challenger === 'B' ? 'B' : 'A';
  const attacker = raw.attacker === 'A' || raw.attacker === 'B' ? raw.attacker : '';
  const allowedVisibility = ['none', 'pending', '1', '2', '3', '4'] as const;
  const visibilityName = String(raw.visibility);
  const visibility = (allowedVisibility as readonly string[]).includes(visibilityName)
    ? visibilityName as typeof allowedVisibility[number]
    : 'none';
  const genMode = raw.genMode === 'guide' || raw.genMode === 'all' ? raw.genMode : 'tables';
  return {
    summary,
    mode: raw.mode === 'skirmish' ? 'skirmish' : 'campaign',
    nameA,
    nameB,
    rosterFileA: text(raw.rosterFileA, 160),
    rosterFileB: text(raw.rosterFileB, 160),
    challenger,
    attacker,
    attackerNote: text(raw.attackerNote, 400),
    deployment: whole(raw.deployment, 0, 6, 0),
    objective: whole(raw.objective, 0, 6, 0),
    crew: whole(raw.crew, 0, 6, 0),
    d3A: whole(raw.d3A, 0, 3, 0),
    d3B: whole(raw.d3B, 0, 3, 0),
    sideA: whole(raw.sideA, 0, 6, 0),
    sideB: whole(raw.sideB, 0, 6, 0),
    extraJobs: Boolean(raw.extraJobs),
    sideA2: whole(raw.sideA2, 0, 6, 0),
    sideB2: whole(raw.sideB2, 0, 6, 0),
    visibility,
    tunnel: Boolean(raw.tunnel),
    genMode,
    crewCustomA: idList(raw.crewCustomA),
    crewCustomB: idList(raw.crewCustomB),
    dealtA: normalizeDealt(raw.dealtA),
    dealtB: normalizeDealt(raw.dealtB),
    reinforceA: normalizeReinforce(raw.reinforceA),
    reinforceB: normalizeReinforce(raw.reinforceB),
  };
}

function normalizeEvent(raw: Partial<CampaignCycleEvent>): CampaignCycleEvent | null {
  const playerId = text(raw.playerId, 40);
  if (!isSafeId(playerId)) return null;
  return {
    playerId,
    targetId: text(raw.targetId, 40),
    stakeId: text(raw.stakeId, 40),
    challenge: text(raw.challenge, 20),
    opponentId: text(raw.opponentId, 40),
    result: text(raw.result, 20),
    ooa: whole(raw.ooa, 0, 100, 0),
    sideJob: Boolean(raw.sideJob),
    notes: text(raw.notes, 400),
    stakePriorId: text(raw.stakePriorId, 40),
    stakePriorStatus: text(raw.stakePriorStatus, 20),
    stakePriorOwnerId: text(raw.stakePriorOwnerId, 40),
    mission: normalizeMission(raw.mission),
  };
}

function idOrEmpty(value: unknown): string {
  const id = text(value, 40);
  return isSafeId(id) ? id : '';
}

function normalizeBattle(raw: Partial<CampaignBattle>): CampaignBattle | null {
  const id = text(raw.id, 40);
  if (!isSafeId(id)) return null;
  return {
    id,
    challengerId: idOrEmpty(raw.challengerId),
    responderId: idOrEmpty(raw.responderId),
    stakeId: idOrEmpty(raw.stakeId),
    challenge: text(raw.challenge, 20),
    result: text(raw.result, 20),
    challengerOoa: whole(raw.challengerOoa, 0, 100, 0),
    responderOoa: whole(raw.responderOoa, 0, 100, 0),
    challengerSideJob: Boolean(raw.challengerSideJob),
    responderSideJob: Boolean(raw.responderSideJob),
    challengerNotes: text(raw.challengerNotes, 400),
    responderNotes: text(raw.responderNotes, 400),
    stakePriorId: text(raw.stakePriorId, 40),
    stakePriorStatus: text(raw.stakePriorStatus, 20),
    stakePriorOwnerId: text(raw.stakePriorOwnerId, 40),
    mission: normalizeMission(raw.mission),
  };
}

function normalizeAction(raw: Partial<CampaignCycleAction>): CampaignCycleAction | null {
  const id = text(raw.id, 40);
  const playerId = text(raw.playerId, 40);
  if (!isSafeId(id) || !isSafeId(playerId)) return null;
  return {
    id,
    playerId,
    fighter: text(raw.fighter, 80),
    action: text(raw.action, 40),
    stash: whole(raw.stash, 0, 100, 0),
    tactic: text(raw.tactic, 8),
  };
}

function normalizeCycle(raw: Partial<CampaignCycle>): CampaignCycle | null {
  const cycle = whole(raw.cycle, 1, 99, 0);
  if (!cycle) return null;
  const events = Array.isArray(raw.events)
    ? raw.events.map((item) => normalizeEvent(item)).filter((item): item is CampaignCycleEvent => !!item)
    : [];
  const actions = Array.isArray(raw.actions)
    ? raw.actions.map((item) => normalizeAction(item)).filter((item): item is CampaignCycleAction => !!item)
    : [];
  const battles = Array.isArray(raw.battles)
    ? raw.battles.map((item) => normalizeBattle(item)).filter((item): item is CampaignBattle => !!item)
    : [];
  if (!events.length && !actions.length && !battles.length) return null;
  return { cycle, events, actions, battles };
}

function eventModeOf(meta: Partial<CampaignMeta>, cycles: unknown): CampaignEventMode {
  if (meta.eventMode === 'short' || meta.eventMode === 'full') return meta.eventMode;
  const list = Array.isArray(cycles) ? cycles : [];
  const legacyShort = list.some((cycle) => !!cycle && (cycle as { mode?: string }).mode === 'short');
  return legacyShort ? 'short' : 'full';
}

export function normalizeDocument(raw: Partial<CampaignDocument>, id: string): CampaignDocument {
  const meta: Partial<CampaignMeta> = raw.campaign ?? {};
  const base = emptyDocument(id, text(meta.name, 80) || 'Кампания');
  base.campaign = {
    id,
    name: text(meta.name, 80) || 'Кампания',
    occupation: whole(meta.occupation, 0, 12, 3),
    downtime: whole(meta.downtime, 0, 6, 1),
    takeover: whole(meta.takeover, 0, 12, 3),
    liveCycle: whole(meta.liveCycle, 1, 99, 1),
    eventMode: eventModeOf(meta, raw.cycles),
    status: statusOf(meta.status),
    updatedAt: today(),
  };
  if (base.campaign.occupation + base.campaign.downtime + base.campaign.takeover < 1) {
    base.campaign.occupation = 1;
  }
  base.players = Array.isArray(raw.players)
    ? raw.players.map((item) => normalizePlayer(item)).filter((item): item is CampaignPlayer => !!item)
    : [];
  base.territories = Array.isArray(raw.territories)
    ? raw.territories.map((item) => normalizeTerritory(item)).filter((item): item is CampaignTerritory => !!item)
    : [];
  base.types = normalizeTypes(raw.types);
  base.names = normalizeNames(raw.names);
  const cycles = Array.isArray(raw.cycles)
    ? raw.cycles.map((item) => normalizeCycle(item)).filter((item): item is CampaignCycle => !!item)
    : [];
  const seen = new Set<number>();
  base.cycles = cycles.filter((cycle) => {
    if (seen.has(cycle.cycle)) return false;
    seen.add(cycle.cycle);
    return true;
  });
  return base;
}

function toIndexItem(doc: CampaignDocument): CampaignIndexItem {
  return {
    id: doc.campaign.id,
    name: doc.campaign.name,
    status: doc.campaign.status,
    liveCycle: doc.campaign.liveCycle,
    players: doc.players.length,
    updatedAt: doc.campaign.updatedAt,
  };
}

const campaignWrite = new Map<string, Promise<void>>();

function enqueueCampaign<T>(id: string, job: () => Promise<T>): Promise<T> {
  const previous = campaignWrite.get(id) ?? Promise.resolve();
  const run = previous.then(job, job);
  campaignWrite.set(id, run.then(() => undefined, () => undefined));
  return run;
}

function parseDocument(id: string, raw: string): CampaignDocument | null {
  try {
    return normalizeDocument(JSON.parse(raw) as Partial<CampaignDocument>, id);
  } catch {
    return null;
  }
}

function parseStored(id: string): CampaignDocument | null {
  if (!isSafeId(id)) return null;
  const data = getCampaignData(id);
  return data ? parseDocument(id, data) : null;
}

export async function writeDocument(_root: string, doc: CampaignDocument): Promise<void> {
  upsertCampaignRecord(doc.campaign.id, doc.campaign.name, doc.campaign.status, doc.campaign.updatedAt, doc);
}

export async function readDocument(_root: string, id: string): Promise<CampaignDocument | null> {
  if (!isSafeId(id)) return null;
  const data = getCampaignData(id);
  return data ? parseDocument(id, data) : null;
}

export async function listCampaigns(_root: string): Promise<CampaignIndex> {
  const campaigns: CampaignIndexItem[] = [];
  for (const row of listCampaignRows()) {
    const doc = parseDocument(row.id, row.data);
    if (doc) campaigns.push(toIndexItem(doc));
  }
  campaigns.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return { campaigns };
}

async function uniqueId(_root: string, base: string): Promise<string> {
  let id = base || 'campaign';
  let n = 2;
  while (campaignExists(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return id;
}

export async function createCampaign(root: string, raw: Partial<CampaignDocument>): Promise<CampaignDocument> {
  const name = text(raw.campaign?.name, 80) || 'Кампания';
  const id = await uniqueId(root, slugify(name));
  const doc = normalizeDocument(
    {
      ...raw,
      campaign: {
        ...emptyMeta(id, name),
        ...raw.campaign,
        name,
        id,
        status: 'active',
      },
    },
    id,
  );
  doc.campaign.status = 'active';
  await writeDocument(root, doc);
  return doc;
}

export async function saveCampaign(_root: string, id: string, raw: Partial<CampaignDocument>): Promise<CampaignDocument | null> {
  return enqueueCampaign(id, async () => {
    return runTransaction(() => {
      const existing = parseStored(id);
      if (!existing) return null;
      const doc = normalizeDocument(raw, id);
      if (existing.campaign.status === 'finished') doc.campaign.status = 'finished';
      upsertCampaignRecord(doc.campaign.id, doc.campaign.name, doc.campaign.status, doc.campaign.updatedAt, doc);
      return doc;
    });
  });
}

/** Записывает рейтинг и заявки одного игрока, не трогая остальных. */
export async function savePlayerSlice(
  _root: string,
  campaignId: string,
  playerId: string,
  raw: { rating?: number; wealth?: number; cycles?: { cycle?: number; actions?: Partial<CampaignCycleAction>[] }[] },
): Promise<CampaignDocument | null> {
  if (!isSafeId(playerId)) return null;
  return enqueueCampaign(campaignId, async () => {
    return runTransaction(() => {
      const doc = parseStored(campaignId);
      if (!doc) return null;
      const player = doc.players.find((item) => item.id === playerId);
      if (!player) return null;
      if (raw.rating != null) player.rating = whole(raw.rating, 0, 1_000_000, player.rating);
      if (raw.wealth != null) player.wealth = whole(raw.wealth, 0, 1_000_000, player.wealth);
      for (const entry of raw.cycles ?? []) {
        const cycleNo = whole(entry?.cycle, 1, 99, 0);
        if (!cycleNo) continue;
        let cycle = doc.cycles.find((item) => item.cycle === cycleNo);
        if (!cycle) {
          cycle = { cycle: cycleNo, events: [], actions: [], battles: [] };
          doc.cycles.push(cycle);
        }
        const actions = (entry.actions ?? [])
          .map((item) => normalizeAction({ ...item, playerId }))
          .filter((item): item is CampaignCycleAction => !!item);
        cycle.actions = cycle.actions.filter((item) => item.playerId !== playerId).concat(actions);
      }
      doc.cycles.sort((a, b) => a.cycle - b.cycle);
      doc.campaign.updatedAt = today();
      upsertCampaignRecord(doc.campaign.id, doc.campaign.name, doc.campaign.status, doc.campaign.updatedAt, doc);
      return doc;
    });
  });
}

export async function finishCampaign(root: string, id: string): Promise<CampaignDocument | null> {
  const doc = await readDocument(root, id);
  if (!doc) return null;
  doc.campaign.status = 'finished';
  doc.campaign.updatedAt = today();
  await writeDocument(root, doc);
  return doc;
}

export async function deleteCampaign(_root: string, id: string): Promise<CampaignIndex | null> {
  if (!isSafeId(id)) return null;
  deleteCampaignRecord(id);
  return listCampaigns(_root);
}

export async function copyLibraryRoster(
  libraryDir: string,
  sourceFile: string,
  root: string,
  campaignId: string,
  playerId: string,
): Promise<{ file: string; roster: Roster } | null> {
  if (!isSafeId(campaignId) || !isSafeId(playerId)) return null;
  const campaign = await readDocument(root, campaignId);
  if (!campaign || campaign.campaign.status === 'finished') return null;
  const source = await readRoster(libraryDir, sourceFile);
  if (!source) return null;
  const roster = normalizeRoster(source);
  roster.id = playerId;
  roster.updatedAt = today();
  const saved = await saveRoster(rosterDir(root, campaignId), roster);
  return { file: saved.file, roster: saved.roster };
}

export async function publishRoster(
  libraryDir: string,
  root: string,
  campaignId: string,
  file: string,
): Promise<{ file: string; roster: Roster } | null> {
  const campaign = await readDocument(root, campaignId);
  if (!campaign || campaign.campaign.status !== 'finished') return null;
  const source = await readRoster(rosterDir(root, campaignId), file);
  if (!source) return null;
  const base = slugify(source.name || source.id || 'roster');
  let id = base;
  let n = 2;
  while (hasRosterFile(libraryDir, `${id}.json`)) {
    id = slugify(`${base}-${n}`);
    n += 1;
  }
  const roster = normalizeRoster(source);
  roster.id = id;
  roster.fighters = roster.fighters.map((fighter) => {
    const next = { ...fighter };
    delete next.availability;
    return next;
  });
  const saved = await saveRoster(libraryDir, roster);
  return { file: saved.file, roster: saved.roster };
}

export function campaignRosterDir(root: string, id: string): string | null {
  if (!isSafeId(id)) return null;
  return rosterDir(root, id);
}
