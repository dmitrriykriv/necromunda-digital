import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  canAddFighters,
  canChangeFaction,
  cloneFighter,
  emptyFighter,
  emptyGear,
  emptyRoster,
  factionName,
  moveFighterInList,
  normalizeRoster,
  rosterFingerprint,
  snapshotRoster,
  type Equipment,
  type Fighter,
  type Roster,
} from '@shared/roster';

type RosterState = {
  roster: Roster;
  savedRoster: Roster;
  currentFile: string;
  campaignId: string;
  lastAuthor: string;
  cleanFingerprint: string;
  isDirty: () => boolean;
  setRoster: (roster: Partial<Roster>, file?: string, campaignId?: string) => void;
  setMeta: (patch: Partial<Roster>) => void;
  reset: () => void;
  revertDraft: () => void;
  addFighter: () => string;
  copyFighter: (id: string) => string;
  moveFighter: (id: string, insertAt: number) => void;
  updateFighter: (id: string, patch: Partial<Fighter>) => void;
  removeFighter: (id: string) => void;
  addGear: (fighterId: string, kind?: 'weapon' | 'wargear') => void;
  addGearItem: (fighterId: string, item: Equipment) => void;
  takeHoardItem: (fighterId: string, index: number) => void;
  stashGear: (fighterId: string, index: number) => void;
  updateGear: (fighterId: string, index: number, patch: Partial<Equipment>) => void;
  removeGear: (fighterId: string, index: number) => void;
};

function patchRoster(roster: Roster, patch: Partial<Roster>): Roster {
  const next = { ...roster, ...patch };
  if (patch.faction !== undefined) {
    next.factionName = factionName(patch.faction);
  }
  return next;
}

const empty = emptyRoster();

export const useRosterStore = create<RosterState>()(
  persist(
    (set, get) => ({
      roster: empty,
      savedRoster: snapshotRoster(empty),
      currentFile: '',
      campaignId: '',
      lastAuthor: '',
      cleanFingerprint: rosterFingerprint(empty),
      isDirty: () => rosterFingerprint(get().roster) !== get().cleanFingerprint,
      setRoster: (roster, file, campaignId) => {
        const next = normalizeRoster(roster);
        set({
          roster: next,
          savedRoster: snapshotRoster(next),
          currentFile: file ?? (roster.id ? `${roster.id}.json` : ''),
          campaignId: campaignId ?? get().campaignId,
          cleanFingerprint: rosterFingerprint(next),
        });
      },
      setMeta: (patch) =>
        set((state) => {
          let nextPatch = patch;
          if (
            patch.faction !== undefined &&
            patch.faction !== state.roster.faction &&
            !canChangeFaction(state.roster)
          ) {
            const { faction: _ignored, ...rest } = patch;
            nextPatch = rest;
          }
          if (Object.keys(nextPatch).length === 0) return state;
          const roster = patchRoster(state.roster, nextPatch);
          if (nextPatch.author === undefined) return { roster };
          return { roster, lastAuthor: nextPatch.author.trim() };
        }),
      reset: () => {
        const roster = emptyRoster();
        roster.author = get().lastAuthor;
        set({
          roster,
          savedRoster: snapshotRoster(roster),
          currentFile: '',
          cleanFingerprint: rosterFingerprint(roster),
        });
      },
      revertDraft: () => {
        const saved = get().savedRoster;
        set({ roster: snapshotRoster(saved) });
      },
      addFighter: () => {
        if (!canAddFighters(get().roster)) return '';
        const fighter = emptyFighter(get().roster.fighters.length === 0);
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: [...state.roster.fighters, fighter],
          },
        }));
        return fighter.id;
      },
      copyFighter: (id) => {
        const source = get().roster.fighters.find((fighter) => fighter.id === id);
        if (!source) return '';
        const copy = cloneFighter(source);
        set((state) => {
          const fighters = [...state.roster.fighters];
          const index = fighters.findIndex((fighter) => fighter.id === id);
          fighters.splice(index < 0 ? fighters.length : index + 1, 0, copy);
          return { roster: { ...state.roster, fighters } };
        });
        return copy.id;
      },
      moveFighter: (id, insertAt) =>
        set((state) => {
          const fighters = moveFighterInList(state.roster.fighters, id, insertAt);
          if (fighters === state.roster.fighters) return state;
          return { roster: { ...state.roster, fighters } };
        }),
      updateFighter: (id, patch) =>
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: state.roster.fighters.map((fighter) =>
              fighter.id === id ? { ...fighter, ...patch } : fighter,
            ),
          },
        })),
      removeFighter: (id) =>
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: state.roster.fighters.filter((fighter) => fighter.id !== id),
          },
        })),
      addGear: (fighterId, kind = 'weapon') =>
        set((state) => {
          if (!canAddFighters(state.roster)) return state;
          return {
            roster: {
              ...state.roster,
              fighters: state.roster.fighters.map((fighter) =>
                fighter.id === fighterId
                  ? { ...fighter, equipment: [...fighter.equipment, emptyGear(kind)] }
                  : fighter,
              ),
            },
          };
        }),
      addGearItem: (fighterId, item) =>
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: state.roster.fighters.map((fighter) =>
              fighter.id === fighterId
                ? { ...fighter, equipment: [...fighter.equipment, { ...item, extras: item.extras ?? [] }] }
                : fighter,
            ),
          },
        })),
      takeHoardItem: (fighterId, index) =>
        set((state) => {
          const hoard = state.roster.hoard;
          const item = hoard?.items[index];
          if (!item) return state;
          return {
            roster: {
              ...state.roster,
              hoard: {
                credits: hoard.credits,
                items: hoard.items.filter((_, i) => i !== index),
              },
              fighters: state.roster.fighters.map((fighter) =>
                fighter.id === fighterId
                  ? {
                      ...fighter,
                      equipment: [
                        ...fighter.equipment,
                        { name: item.name, cost: item.cost, slots: item.slots, extras: item.extras ?? [] },
                      ],
                    }
                  : fighter,
              ),
            },
          };
        }),
      stashGear: (fighterId, index) =>
        set((state) => {
          const fighter = state.roster.fighters.find((entry) => entry.id === fighterId);
          const item = fighter?.equipment[index];
          if (!item?.name.trim()) return state;
          const hoard = state.roster.hoard ?? { credits: 0, items: [] };
          return {
            roster: {
              ...state.roster,
              hoard: {
                credits: hoard.credits,
                items: [
                  ...hoard.items,
                  { name: item.name, cost: item.cost, slots: item.slots, extras: item.extras ?? [] },
                ],
              },
              fighters: state.roster.fighters.map((entry) =>
                entry.id !== fighterId
                  ? entry
                  : { ...entry, equipment: entry.equipment.filter((_, i) => i !== index) },
              ),
            },
          };
        }),
      updateGear: (fighterId, index, patch) =>
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: state.roster.fighters.map((fighter) =>
              fighter.id !== fighterId
                ? fighter
                : {
                    ...fighter,
                    equipment: fighter.equipment.map((item, i) =>
                      i === index ? { ...item, ...patch } : item,
                    ),
                  },
            ),
          },
        })),
      removeGear: (fighterId, index) =>
        set((state) => ({
          roster: {
            ...state.roster,
            fighters: state.roster.fighters.map((fighter) =>
              fighter.id !== fighterId
                ? fighter
                : {
                    ...fighter,
                    equipment: fighter.equipment.filter((_, i) => i !== index),
                  },
            ),
          },
        })),
    }),
    {
      name: 'necromunda-roster-draft-v2',
      partialize: (state) => ({
        roster: state.roster,
        savedRoster: state.savedRoster,
        currentFile: state.currentFile,
        campaignId: state.campaignId,
        lastAuthor: state.lastAuthor,
        cleanFingerprint: state.cleanFingerprint,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state?.roster) return;
        state.roster = normalizeRoster(state.roster);
        if (!state.savedRoster) {
          state.savedRoster = snapshotRoster(state.roster);
        } else {
          state.savedRoster = normalizeRoster(state.savedRoster);
        }
        state.lastAuthor = state.lastAuthor ?? state.roster.author ?? '';
        state.campaignId = state.campaignId ?? '';
        if (!state.cleanFingerprint) {
          state.cleanFingerprint = rosterFingerprint(state.roster);
        }
      },
    },
  ),
);
