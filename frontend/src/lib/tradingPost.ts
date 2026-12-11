import type { EquipmentDef, WeaponProfile } from '@shared/catalog';
import { weaponTraitTip } from '@shared/weaponTraits';

export type TradingPostEntry = {
  name: string;
  cost: number;
  tp: number | null;
  slots: number;
  category: string;
  kind: 'weapon' | 'wargear';
  description?: string;
  upgrades: { name: string; cost: number }[];
  profiles: {
    name: string;
    sr: string;
    lr: string;
    str: string;
    ap: string;
    l: string;
    traits: string[];
  }[];
};

function profileOf(profile: TradingPostEntry['profiles'][number]): WeaponProfile {
  return {
    name: profile.name,
    sr: profile.sr,
    lr: profile.lr,
    str: profile.str,
    ap: profile.ap,
    l: profile.l,
    traits: profile.traits.map((name) => ({ name, text: weaponTraitTip(name) })),
  };
}

export function tradingPostGear(entry: TradingPostEntry): EquipmentDef {
  return {
    name: entry.name,
    cost: entry.cost,
    slots: entry.slots,
    category: entry.kind === 'wargear' ? 'EQUIPMENT' : entry.category,
    list: entry.kind === 'wargear' ? entry.category : 'Trading Post',
    description: entry.description,
    upgrades: entry.upgrades,
    profiles: entry.profiles.map(profileOf),
  };
}
