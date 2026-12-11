import {
  canonicalSpecialization,
  findGear,
  findType,
  isSpecialist,
  isWeaponItem,
  skillsWithSpecialization,
  type FactionCatalog,
  type FighterStats,
} from './catalog';

export type Equipment = {
  name: string;
  cost: number;
  slots: number;
  extras?: string[];
};

export type FighterAvailability = '' | 'recovery' | 'critical' | 'captured';

export type FighterInjury = {
  id: string;
  roll: string;
  name: string;
  note: string;
  stat?: string;
  delta?: number;
};

export type FighterLogEntry = {
  id: string;
  kind: string;
  text: string;
};

/** Шаги характеристики: +1 значит лучше (у WS/BS/Sv число на кубике меньше). */
export type FighterAdjustments = Record<string, number>;

export type Fighter = {
  id: string;
  name: string;
  type: string;
  subtypes: string[];
  xp: number;
  baseCost: number;
  specialization: string;
  skills: string[];
  equipment: Equipment[];
  adjustments?: FighterAdjustments;
  injuries?: FighterInjury[];
  availability?: FighterAvailability;
  log?: FighterLogEntry[];
};

export type GangHoard = {
  credits: number;
  items: Equipment[];
};

export type GangTactic = {
  id: string;
  roll: string;
  name: string;
  en: string;
};

export type Roster = {
  id: string;
  name: string;
  author: string;
  faction: string;
  factionName: string;
  notes: string;
  reputation: number;
  stash: number;
  fighters: Fighter[];
  /** Склад кампании. Лимит сборки остаётся в stash. */
  hoard?: GangHoard;
  /** Тактики банды, добытые в кампании. */
  tactics?: GangTactic[];
  updatedAt: string;
};

export type RosterIndexItem = {
  file: string;
  id: string;
  name: string;
  author: string;
  faction: string;
  factionName: string;
  rating: number;
};

export type RosterIndex = {
  rosters: RosterIndexItem[];
};

export type Faction = {
  id: string;
  name: string;
};

export const FACTIONS: Faction[] = [
  { id: '', name: '— выберите банду —' },
  { id: 'house-cawdor', name: 'Дом Каудор' },
  { id: 'house-delaque', name: 'Дом Делак' },
  { id: 'house-escher', name: 'Дом Эшер' },
  { id: 'house-goliath', name: 'Дом Голиаф' },
  { id: 'house-orlock', name: 'Дом Орлок' },
  { id: 'house-van-saar', name: 'Дом Ван Саар' },
  { id: 'blades-of-the-matriarch', name: 'Клинки Матриарха' },
  { id: 'forge-smelters', name: 'Плавильщики кузниц' },
  { id: 'chaos-helot-cult', name: 'Культ хаоситских илотов' },
  { id: 'corpse-grinder-cult', name: 'Культ Трупорезов' },
  { id: 'genestealer-cult', name: 'Культ генокрадов' },
  { id: 'malstrain', name: 'Мальстрейн' },
  { id: 'ash-waste-nomad', name: 'Кочевники Пепельных пустошей' },
  { id: 'free-ogryn', name: 'Свободные огрины' },
  { id: 'ironhead-squat', name: 'Сквоты Айронхед' },
  { id: 'outcast', name: 'Изгои' },
  { id: 'palanite-enforcer', name: 'Паланитские энфорсеры' },
  { id: 'spyre-hunting', name: 'Охотники Шпиля' },
  { id: 'venator', name: 'Венаторы' },
];

const RESTRICTED = /Champion|Brute|Hanger-on/i;
const LEADER = /Leader/i;
const PET = /\bPet\b/i;
const FOUNDING_BUDGET = 1000;
export const WEAPON_SLOT_MAX = 3;
const EXTRA_WEAPON_RULE = /четыре единиц(?:ы|у) оружия/i;
const EXTRA_WEAPON_GEAR = /extra arm|extra appendage|early generation|лишняя конечность/i;
const SUSPENSOR = /suspensor/i;

/** Gang lists that replace the core Champion/Brute/Hanger-on ratio. */
const SKIP_RATIO = new Set([
  'blades-of-the-matriarch',
  'forge-smelters',
  'spyre-hunting',
]);

/** Gang lists that also skip the single-Leader requirement. */
const SKIP_LEADER = new Set(['blades-of-the-matriarch', 'forge-smelters']);

const CYRILLIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'j',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

export function emptyRoster(): Roster {
  return {
    id: '',
    name: '',
    author: '',
    faction: '',
    factionName: '',
    notes: '',
    reputation: 1,
    stash: FOUNDING_BUDGET,
    fighters: [],
    updatedAt: '',
  };
}

export function emptyFighter(isLeader: boolean): Fighter {
  return {
    id: uid('f'),
    name: '',
    type: '',
    subtypes: isLeader ? ['Leader'] : ['Ganger'],
    xp: 0,
    baseCost: 0,
    specialization: '',
    skills: [],
    equipment: [],
  };
}

export function emptyGear(kind: 'weapon' | 'wargear' = 'weapon'): Equipment {
  return { name: '', cost: 0, slots: kind === 'weapon' ? 1 : 0, extras: [] };
}

export function moveFighterInList<T extends { id: string }>(
  list: T[],
  id: string,
  insertAt: number,
): T[] {
  const from = list.findIndex((item) => item.id === id);
  if (from < 0) return list;
  let to = Math.max(0, Math.min(list.length, insertAt));
  if (to === from || to === from + 1) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (from < to) to -= 1;
  next.splice(to, 0, item);
  return next;
}

export function snapshotFighter(fighter: Fighter): Fighter {
  return {
    ...fighter,
    subtypes: [...(fighter.subtypes ?? [])],
    skills: [...(fighter.skills ?? [])],
    equipment: (fighter.equipment ?? []).map((item) => ({
      ...item,
      extras: item.extras ? [...item.extras] : [],
    })),
    adjustments: fighter.adjustments ? { ...fighter.adjustments } : undefined,
    injuries: fighter.injuries?.map((injury) => ({ ...injury })),
    log: fighter.log?.map((entry) => ({ ...entry })),
  };
}

export function cloneFighter(fighter: Fighter): Fighter {
  return { ...snapshotFighter(fighter), id: uid('f') };
}

export function copyRosterName(name: string): string {
  const base = (name || '').trim() || 'Ростер';
  const match = /^(.*) \(копия(?: (\d+))?\)$/.exec(base);
  if (!match) return `${base} (копия)`;
  const n = match[2] ? Number(match[2]) + 1 : 2;
  return `${match[1]} (копия ${n})`;
}

export function snapshotRoster(roster: Roster): Roster {
  return {
    ...roster,
    hoard: roster.hoard
      ? {
          credits: roster.hoard.credits,
          items: roster.hoard.items.map((item) => ({
            ...item,
            extras: item.extras ? [...item.extras] : [],
          })),
        }
      : undefined,
    tactics: roster.tactics?.map((tactic) => ({ ...tactic })),
    fighters: (roster.fighters ?? []).map(snapshotFighter),
  };
}

export function cloneRoster(roster: Roster): Roster {
  const name = copyRosterName(roster.name);
  const stem = slugify(roster.id || roster.name || 'roster').slice(0, 48);
  return {
    ...roster,
    id: `${stem}-${uid('c')}`,
    name,
    fighters: (roster.fighters ?? []).map(cloneFighter),
    updatedAt: '',
  };
}

export function uid(prefix = 'f'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function factionName(id: string): string {
  return FACTIONS.find((item) => item.id === id)?.name ?? '';
}

export const ADVANCEMENT_RANKS = [13, 37, 85, 133, 229];

const TARGET_STATS = new Set(['WS', 'BS', 'Sv', 'Ld', 'Cl', 'Wil', 'Int']);

export function advancementRanksReached(xp: number): number {
  const total = Math.max(0, Number(xp) || 0);
  return ADVANCEMENT_RANKS.filter((rank) => total >= rank).length;
}

export function hoardCredits(roster: Pick<Roster, 'hoard'>): number {
  return Math.max(0, Math.round(Number(roster.hoard?.credits) || 0));
}

/** Богатство кампании: рейтинг моделей плюс свободные кредиты склада. */
export function campaignWealth(roster: Pick<Roster, 'fighters' | 'hoard'>): number {
  return gangRating(roster) + hoardCredits(roster);
}

export function applyStatAdjustments(
  stats: FighterStats,
  adjustments?: FighterAdjustments,
): FighterStats {
  if (!adjustments) return stats;
  return {
    keys: stats.keys,
    values: stats.values.map((value, index) =>
      shiftStat(stats.keys[index], value, Number(adjustments[stats.keys[index]]) || 0),
    ),
  };
}

function shiftStat(key: string, value: string, delta: number): string {
  if (!delta) return value;
  const match = /^(\d+)/.exec(value);
  if (!match) return value;
  const current = Number(match[1]);
  const next = TARGET_STATS.has(key) ? current - delta : current + delta;
  return `${Math.max(1, next)}${value.slice(match[1].length)}`;
}

export function fighterCost(fighter: Fighter): number {
  const gear = (fighter.equipment ?? []).reduce(
    (sum, item) => sum + (Number(item.cost) || 0),
    0,
  );
  return (Number(fighter.baseCost) || 0) + gear;
}

export function gangRating(roster: Pick<Roster, 'fighters'>): number {
  return (roster.fighters ?? []).reduce((sum, fighter) => sum + fighterCost(fighter), 0);
}

export function gangWealth(roster: Pick<Roster, 'fighters' | 'stash'>): number {
  return gangRating(roster) + (Number(roster.stash) || 0);
}

/** Soft credit cap for list-building. 0 means no cap. */
export function creditLimit(roster: Pick<Roster, 'stash'>): number {
  return Math.max(0, Number(roster.stash) || 0);
}

/** Remaining credits against the cap, or null if no cap is set. */
export function creditsRemaining(roster: Pick<Roster, 'fighters' | 'stash'>): number | null {
  const limit = creditLimit(roster);
  if (limit <= 0) return null;
  return limit - gangRating(roster);
}

/** Types and gear come from the house list — nothing to pick without a faction. */
export function canAddFighters(roster: Pick<Roster, 'faction'>): boolean {
  return Boolean(roster.faction);
}

/** Changing house would leave illegal types and gear. Empty roster can still switch. */
export function canChangeFaction(roster: Pick<Roster, 'fighters'>): boolean {
  return (roster.fighters ?? []).length === 0;
}

export function slugify(text: string): string {
  const mapped = (text || '')
    .toLowerCase()
    .split('')
    .map((ch) => (CYRILLIC[ch] !== undefined ? CYRILLIC[ch] : ch))
    .join('');
  return (
    mapped
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'roster'
  );
}

export function splitList(text: string): string[] {
  return String(text || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function hasSubtype(fighter: Fighter, pattern: RegExp): boolean {
  return (fighter.subtypes || []).some((item) => pattern.test(item));
}

export function rosterWarnings(
  roster: Pick<Roster, 'fighters'> & Partial<Pick<Roster, 'faction' | 'reputation' | 'stash'>>,
  catalog?: FactionCatalog,
  options?: { campaign?: boolean },
): string[] {
  const fighters = roster.fighters ?? [];
  const counted = fighters.filter((fighter) => !hasSubtype(fighter, PET));
  const faction = roster.faction ?? '';
  const messages: string[] = [];

  if (counted.length && !SKIP_LEADER.has(faction)) {
    const leaders = counted.filter((fighter) => hasSubtype(fighter, LEADER));
    if (leaders.length !== 1) {
      messages.push(`Нужен ровно один Leader (сейчас ${leaders.length}).`);
    }
  }

  if (counted.length && !SKIP_RATIO.has(faction)) {
    const restricted = counted.filter((fighter) => hasSubtype(fighter, RESTRICTED));
    const rest = counted.length - restricted.length;
    if (restricted.length > rest) {
      messages.push(
        'Моделей с Champion, Brute или Hanger-on не должно быть больше остальных (Leader считается в остальных; питомцы не считаются).',
      );
    }
  }

  if (roster.reputation !== undefined && roster.reputation < 1) {
    messages.push('Reputation не может быть ниже 1.');
  }

  if (!options?.campaign) {
    const rating = gangRating({ fighters });
    const limit = creditLimit({ stash: roster.stash ?? 0 });
    if (limit > 0 && fighters.length && rating > limit) {
      messages.push(
        `Рейтинг ${rating} превышает лимит ${limit} кредитов (остаток ${limit - rating}).`,
      );
    }
  }

  for (const fighter of fighters) {
    const warning = weaponSlotWarning(fighter, catalog);
    if (warning) messages.push(warning);
    if (isSpecialist(fighter.subtypes) && !fighter.specialization) {
      const label = fighter.name || fighter.type || 'Боец';
      messages.push(`${label}: выберите специализацию.`);
    }
  }

  return messages;
}

function weaponSlotCost(item: Equipment): number {
  const slots = Number(item.slots) || 0;
  if (slots <= 0 || !item.name) return 0;
  if (slots >= 2 && (item.extras ?? []).some((name) => SUSPENSOR.test(name))) return 1;
  return slots;
}

export function weaponSlotsUsed(
  fighter: Pick<Fighter, 'equipment'>,
  catalog?: FactionCatalog,
): number {
  return (fighter.equipment ?? []).reduce((sum, item) => {
    if (catalog && !isWeaponItem(findGear(catalog, item.name), item)) return sum;
    return sum + weaponSlotCost(item);
  }, 0);
}

export function hasExtraWeaponCapacity(
  fighter: Pick<Fighter, 'type' | 'equipment'>,
  catalog?: FactionCatalog,
): boolean {
  const rules = findType(catalog, fighter.type)?.rules ?? [];
  if (rules.some((rule) => EXTRA_WEAPON_RULE.test(rule))) return true;
  return (fighter.equipment ?? []).some((item) => EXTRA_WEAPON_GEAR.test(item.name));
}

export function weaponSlotMax(
  fighter: Pick<Fighter, 'type' | 'equipment'>,
  catalog?: FactionCatalog,
): number {
  if (findType(catalog, fighter.type)?.category === 'Vehicle') return 0;
  return hasExtraWeaponCapacity(fighter, catalog) ? 4 : WEAPON_SLOT_MAX;
}

export function weaponSlotWarning(
  fighter: Pick<Fighter, 'name' | 'type' | 'equipment'>,
  catalog?: FactionCatalog,
): string | undefined {
  const max = weaponSlotMax(fighter, catalog);
  if (max <= 0) return undefined;
  const used = weaponSlotsUsed(fighter, catalog);
  if (used <= max) return undefined;
  const label = fighter.name || fighter.type || 'Боец';
  return `${label}: ${weaponSlotOverMessage(used, max)}`;
}

export function weaponSlotOverMessage(used: number, max: number) {
  return `${used} ${weaponUnitsWord(used)} оружия при максимуме ${max}.`;
}

function weaponUnitsWord(count: number) {
  const ten = count % 10;
  const hundred = count % 100;
  if (ten === 1 && hundred !== 11) return 'единица';
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return 'единицы';
  return 'единиц';
}

const STAT_KEYS = ['M', 'WS', 'BS', 'S', 'T', 'W', 'I', 'A', 'Sv', 'Ld', 'Cl', 'Wil', 'Int'];
const AVAILABILITY = new Set<FighterAvailability>(['', 'recovery', 'critical', 'captured']);

function normalizeAdjustments(raw: FighterAdjustments | undefined): FighterAdjustments {
  const adjustments: FighterAdjustments = {};
  if (!raw || typeof raw !== 'object') return adjustments;
  for (const key of STAT_KEYS) {
    const delta = Math.round(Number(raw[key]));
    if (delta) adjustments[key] = delta;
  }
  return adjustments;
}

function normalizeInjuries(raw: FighterInjury[] | undefined): FighterInjury[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((injury) => ({
      id: String(injury?.id || uid('j')),
      roll: String(injury?.roll || ''),
      name: String(injury?.name || ''),
      note: String(injury?.note || ''),
      stat: injury?.stat && STAT_KEYS.includes(injury.stat) ? injury.stat : undefined,
      delta: injury?.delta ? Math.round(Number(injury.delta)) : undefined,
    }))
    .filter((injury) => injury.name);
}

function normalizeLog(raw: FighterLogEntry[] | undefined): FighterLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => ({
      id: String(entry?.id || uid('j')),
      kind: String(entry?.kind || ''),
      text: String(entry?.text || ''),
    }))
    .filter((entry) => entry.text);
}

function normalizeGearList(raw: Equipment[] | undefined): Equipment[] {
  return (raw ?? []).map((item) => ({
    name: item.name || '',
    cost: Number(item.cost) || 0,
    slots: Number(item.slots) || 0,
    extras: item.extras ?? [],
  }));
}

function normalizeTactics(raw: GangTactic[] | undefined): GangTactic[] {
  const seen = new Set<string>();
  const list: GangTactic[] = [];
  for (const tactic of raw ?? []) {
    const roll = String(tactic?.roll ?? '').trim();
    const name = String(tactic?.name ?? '').trim();
    if (!roll || !name || seen.has(roll)) continue;
    seen.add(roll);
    list.push({
      id: tactic.id || uid('t'),
      roll,
      name,
      en: String(tactic.en ?? '').trim(),
    });
  }
  return list;
}

function normalizeHoard(raw: GangHoard | undefined): GangHoard | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    credits: Math.max(0, Math.round(Number(raw.credits) || 0)),
    items: normalizeGearList(raw.items),
  };
}

export function normalizeRoster(data: Partial<Roster>): Roster {
  const roster = { ...emptyRoster(), ...data };
  roster.author = String(roster.author ?? '').trim();
  roster.fighters = (roster.fighters ?? []).map((fighter) => {
    const subtypes = fighter.subtypes ?? [];
    const previousSpec = fighter.specialization ?? '';
    const specialization = canonicalSpecialization(fighter.type, subtypes, previousSpec);
    const adjustments = normalizeAdjustments(fighter.adjustments);
    const injuries = normalizeInjuries(fighter.injuries);
    const log = normalizeLog(fighter.log);
    const availability = AVAILABILITY.has(fighter.availability as FighterAvailability)
      ? fighter.availability
      : '';
    const next: Fighter = {
      ...emptyFighter(false),
      ...fighter,
      id: fighter.id || uid(),
      subtypes,
      specialization,
      skills: skillsWithSpecialization(fighter.skills ?? [], previousSpec, specialization),
      equipment: normalizeGearList(fighter.equipment),
    };
    if (Object.keys(adjustments).length) next.adjustments = adjustments;
    else delete next.adjustments;
    if (injuries.length) next.injuries = injuries;
    else delete next.injuries;
    if (log.length) next.log = log;
    else delete next.log;
    if (availability) next.availability = availability;
    else delete next.availability;
    return next;
  });
  const hoard = normalizeHoard(data.hoard);
  if (hoard) roster.hoard = hoard;
  else delete roster.hoard;
  const tactics = normalizeTactics(data.tactics);
  if (tactics.length) roster.tactics = tactics;
  else delete roster.tactics;
  return roster;
}

export function toIndexItem(roster: Roster, file: string): RosterIndexItem {
  return {
    file,
    id: roster.id || file.replace(/\.json$/, ''),
    name: roster.name || file,
    author: roster.author || '',
    faction: roster.faction || '',
    factionName: roster.factionName || '',
    rating: gangRating(roster),
  };
}

export function rosterIndexMeta(
  item: Pick<RosterIndexItem, 'factionName' | 'faction' | 'rating'>,
) {
  return [
    item.factionName || item.faction,
    item.rating ? `${item.rating} cr` : '',
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' · ');
}

/** Stable snapshot for unsaved-change checks. Ignores updatedAt. */
export function rosterFingerprint(roster: Roster): string {
  return JSON.stringify({
    id: roster.id,
    name: roster.name,
    author: roster.author,
    faction: roster.faction,
    factionName: roster.factionName,
    notes: roster.notes,
    reputation: roster.reputation,
    stash: roster.stash,
    hoard: roster.hoard,
    tactics: roster.tactics,
    fighters: roster.fighters,
  });
}
