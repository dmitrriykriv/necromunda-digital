/** Подсказки свойств оружия — те же формулировки, что в таблицах справочника. */

const TRAIT_ALIASES: Record<string, string> = {
  'additional attack': 'additional attacks',
  toxic: 'toxin',
};

export const WEAPON_TRAIT_TIPS: Record<string, string> = {
  'additional attacks':
    'Оружие даёт X атак в ближнем бою сверх обычных. Только во время активации модели и только если оружие не назначено Primary или Secondary.',
  ammo: 'После выстрела бросьте D6. Если результат не меньше X, патроны ещё есть. Иначе оружие сразу Out of Ammo, даже без кубика огневой мощи. Если Out of Ammo также выпал на кубике огневой мощи, оружие заклинивает до конца боя.',
  arc: 'Ограниченные сектора обстрела, обозначенные X. Целиться можно только в модели в этом секторе.',
  assault: 'После Dash носитель может выполнить Shoot этим оружием как свободное действие.',
  auxiliary: 'Только как насадка на другое оружие, отдельно не берётся. Не занимает слот оружия.',
  backstab: '+1 Strength, если цель Engaged более чем с одной моделью.',
  blast:
    'Поставьте маркер Blast 3" или 5" на цель. Попадание — маркер остаётся. Промах — рассейте на D6" по кубику рассеивания. Hit и 1 на рассеивании: осечка, маркер на стреляющем. Модели под маркером получают автоматическое попадание. С Rapid Fire (X) первый Blast как обычно, остальные рассеиваются от него.',
  blaze:
    'Если бросок на ранение не меньше X, цель получает ещё одно попадание тем же профилем. Оно бросается на ранение отдельно и не вызывает новых дополнительных попаданий.',
  breaching: 'Если атака ранит и бросок на ранение не меньше X, спасброски брони делать нельзя.',
  combi:
    'При Shoot или Aimed Shot выберите профиль до броска. Можно стрелять обоими по одной цели с −1 к попаданию каждого; атаки одновременны.',
  concussive:
    'Если атака ранит и бросок на ранение не меньше X, цель снижает Initiative на 1 до конца следующей активации.',
  cursed:
    'Попавшая модель проходит Willpower или получает Insanity. Натуральная 1 на попадании: то же для носителя.',
  damage:
    'Раненая модель теряет X Wounds вместо одного. Число кубиков ранений всё равно равно Lethality оружия.',
  drag: 'Если цель попала, но не выведена из боя, бросьте D6: при результате не ниже Strength цели её волокут на D3" к атакующему. Может вызвать падение или сцепление.',
  flash:
    'Броска на ранение нет: цель делает проверку Initiative, при провале Blind. Слепая модель теряет Ready; её атаки ближнего боя попадают только на натуральную 6 до следующей активации.',
  gas: 'Спасброски брони нельзя. Респиратор даёт непробиваемый спасбросок 5+ против Wounds от этого оружия.',
  'graviton pulse':
    'Вместо ранения модели в Blast делают проверку Strength; провал ранит без брони. Маркер остаётся как трудная местность до конца раунда; в End phase на 5+ остаётся ещё на раунд.',
  heavy:
    'Дальнобойное: только Braced Shot. Ближний бой: нельзя как Secondary и нельзя использовать Secondary вместе с ним.',
  independent:
    'Стреляет само, в дополнение к другой дальней атаке, и может в другую цель. Попадания с BS 4+, который нельзя модифицировать.',
  knockback:
    'Если попадание по бойцу и бросок попадания не меньше X, его сдвигают на 1" от атакующего (может упасть или перестать быть Engaged). С Blast: D6 за каждого под маркером, на X+ — 1" от центра.',
  lance: 'У бойца с подтипом Mounted: +1 Strength на атаках как часть Charge.',
  'lance bomb': 'Первое успешное попадание за бой — профиль Primed, все следующие — Spent.',
  light:
    'Можно как Primary или Secondary в ближнем бою, но только одна атака. С Template в ближнем бою одна вражеская модель получает автоматическое попадание, шаблон не ставят.',
  limited: 'Если оружие село, его нельзя перезарядить до конца боя.',
  melee: 'Оружие для атак, пока модель Engaged.',
  paired: 'Нельзя как Secondary и нельзя Secondary вместе с ним. Как Primary: носитель увеличивает Attacks на X.',
  parry: 'Как Primary или Secondary в схватке: +1 Save. Несколько таких оружий не складываются.',
  'power pack': 'Не считается в лимите оружия бойца, но больше двух таких единиц носить нельзя.',
  'rad phage': 'Неспасённый Wound даёт Rad Poisoned: Toughness −1 (минимум 1).',
  ram: 'Можно использовать только в активации, когда носитель выполнил Charge.',
  'rapid fire':
    'Можно бросить до X кубиков огневой мощи. При попадании число попаданий равно числу пуль на кубиках. Любой символ боеприпасов — оружие садится; несколько символов — заклинивает до конца боя. Ammo (X+) считается ещё одним символом. С Light в ближнем бою кубик огневой мощи не бросают.',
  reckless:
    'Дальняя атака: цель случайна среди моделей (друг и враг) в линии видимости, в 6" от намеченной цели и в дистанции. В ближнем бою попадания случайно распределяются между всеми Engaged моделями.',
  reliable: 'Игнорирует первый символ Out of Ammo за раунд на кубике огневой мощи.',
  rending: 'Если натуральный бросок на ранение не меньше X, AP этой атаки увеличивается на 1.',
  scarce:
    'При Reload бросьте D6: не меньше X — перезаряжено, иначе всё ещё Out of Ammo (можно пробовать снова).',
  shield: 'Хотя бы одно такое оружие: +1 Save против стрельбы. Несколько штук не складываются.',
  shock:
    'Если атака попадает и бросок попадания не меньше X, она автоматически ранит и считается натуральной 6 на ранении для других свойств.',
  shred: 'Если оружие ранит и бросок на ранение не меньше X, Lethality этой атаки +1.',
  'single shot': 'Один выстрел за бой, затем сразу Out of Ammo; перезарядить нельзя.',
  smoke:
    'Можно целиться в точку на поле. Маркер Blast остаётся: столб дыма блокирует линию видимости. В End phase на 5+ остаётся, иначе снимается. Попавшая модель не ранится и не становится Suppressed.',
  template:
    'Каплевидный шаблон от стреляющего через цель: все под ним получают автоматическое попадание. С Light в ближнем бою — одно автоматическое попадание без шаблона. С Rapid Fire (X) ближайшая модель получает попадания по кубику огневой мощи, остальные — по одному.',
  toxin:
    'Против бойца ранит на X+ вместо сравнения Strength и Toughness. Против машины — только на натуральную 6.',
  'twin linked': 'При дальней атаке кубики огневой мощи можно перебросить (все сразу).',
  unstable:
    'Натуральная 1 на попадании: носитель получает автоматическое попадание этим профилем, другие модели не поражаются. Если броска попадания нет (Template) — сначала D6, как выше.',
  unwieldy: 'В ближнем бою Initiative модели ставится в 1 до любых модификаторов.',
  web: 'Спасброски брони нельзя (непробиваемые можно). Раненый боец не теряет Wound, а получает Webbed.',
};

export type TraitPiece =
  | { kind: 'text'; value: string }
  | { kind: 'trait'; label: string; tip: string };

export function traitKey(name: string): string {
  const key = name
    .normalize('NFKD')
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return TRAIT_ALIASES[key] ?? key;
}

export function weaponTraitTip(name: string): string | undefined {
  return WEAPON_TRAIT_TIPS[traitKey(name)];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TRAIT_PATTERN = new RegExp(
  `\\b(?:${[...Object.keys(WEAPON_TRAIT_TIPS), ...Object.keys(TRAIT_ALIASES)]
    .sort((a, b) => b.length - a.length)
    .map((key) => key.split(' ').map(escapeRegExp).join('[\\s\\-]+'))
    .join('|')})(?:\\s*\\([^)]+\\))?`,
  'gi',
);

export function splitTraitMentions(text: string): TraitPiece[] {
  if (!text) return [];
  const parts: TraitPiece[] = [];
  let pos = 0;
  for (const match of text.matchAll(TRAIT_PATTERN)) {
    const start = match.index ?? 0;
    if (start > pos) parts.push({ kind: 'text', value: text.slice(pos, start) });
    const label = match[0];
    const tip = weaponTraitTip(label);
    parts.push(tip ? { kind: 'trait', label, tip } : { kind: 'text', value: label });
    pos = start + label.length;
  }
  if (pos < text.length) parts.push({ kind: 'text', value: text.slice(pos) });
  return parts.length ? parts : [{ kind: 'text', value: text }];
}

export function traitsMentioned(text: string): { name: string; text: string }[] {
  const seen = new Set<string>();
  const list: { name: string; text: string }[] = [];
  for (const part of splitTraitMentions(text)) {
    if (part.kind !== 'trait') continue;
    const key = traitKey(part.label);
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ name: part.label, text: part.tip });
  }
  return list;
}
