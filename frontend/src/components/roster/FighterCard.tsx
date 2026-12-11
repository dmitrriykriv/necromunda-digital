import type { ReactNode } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Copy, GripVertical } from 'lucide-react';
import {
  allSkillNames,
  canonicalSpecialization,
  catalogArchetypes,
  equipmentGroups,
  findGear,
  findSkill,
  findSpecialization,
  findType,
  fighterPatchForType,
  gearCost,
  gearPreviewText,
  innateSkillsOf,
  isSpecialist,
  isWeaponItem,
  orderedSkillSets,
  skillAccessFor,
  skillAccessLevel,
  skillOptionLabel,
  skillSetGroupLabel,
  skillsWithSpecialization,
  SPECIALIZATIONS,
  specializationsFor,
  splitNamedRule,
  typeSpecialRules,
  visibleProfiles,
  type FactionCatalog,
  type SkillAccessLevel,
} from '@shared/catalog';
import { DescribedSelect } from '@/components/roster/DescribedSelect';
import { KeywordText } from '@/components/roster/KeywordText';
import { FighterStatsTable } from '@/components/roster/FighterStatsTable';
import { WeaponProfileTable } from '@/components/roster/WeaponProfileTable';
import { applyStatAdjustments, fighterCost, weaponSlotMax, weaponSlotOverMessage, weaponSlotsUsed, type Equipment, type Fighter } from '@shared/roster';
import type { EquipmentDef } from '@shared/catalog';
import { useFactionCatalog, useTradingPost } from '@/api/hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { useRosterStore } from '@/store/rosterStore';

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
    </label>
  );
}

function skillAccessClass(level: SkillAccessLevel | undefined) {
  if (level === 'primary') return 'skill-access-p';
  if (level === 'secondary') return 'skill-access-s';
  return undefined;
}

function availabilityLabel(value: string) {
  if (value === 'recovery') return 'In Recovery';
  if (value === 'critical') return 'Критическое ранение';
  if (value === 'captured') return 'Захвачен';
  return value;
}

function CampaignGearBar({
  fighterId,
  gear,
  loading,
}: {
  fighterId: string;
  gear: EquipmentDef[];
  loading: boolean;
}) {
  const hoard = useRosterStore((state) => state.roster.hoard);
  const addGearItem = useRosterStore((state) => state.addGearItem);
  const takeHoardItem = useRosterStore((state) => state.takeHoardItem);
  const stash = hoard?.items ?? [];
  const groups = new Map<string, EquipmentDef[]>();
  for (const item of gear) {
    const label = item.category === 'EQUIPMENT' ? `Снаряжение · ${item.list}` : `Оружие · ${item.category}`;
    const bucket = groups.get(label) ?? [];
    bucket.push(item);
    groups.set(label, bucket);
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <DescribedSelect
        value=""
        disabled={loading || gear.length === 0}
        placeholder={loading ? 'Загрузка Trading Post…' : 'добавить из TP'}
        onChange={(name) => {
          const item = gear.find((entry) => entry.name === name);
          if (!item) return;
          addGearItem(fighterId, { name: item.name, cost: item.cost, slots: item.slots });
        }}
        groups={[...groups.entries()].map(([label, items]) => ({
          label,
          options: items.map((item) => ({
            value: item.name,
            label: `${item.name} · ${item.cost} cr${item.slots ? ` · ${item.slots}` : ''}`,
            description: gearPreviewText(item),
          })),
        }))}
      />
      <DescribedSelect
        value=""
        disabled={stash.length === 0}
        placeholder={stash.length ? 'добавить из stash' : 'в запасе пусто'}
        onChange={(value) => {
          const index = Number(value);
          if (!Number.isInteger(index)) return;
          takeHoardItem(fighterId, index);
        }}
        groups={[
          {
            label: 'Запас',
            options: stash.map((item, index) => ({
              value: String(index),
              label: `${item.name || 'Предмет'} · ${item.cost} cr`,
            })),
          },
        ]}
      />
    </div>
  );
}

export function FighterCard({
  fighter,
  open,
  onToggle,
  index = 0,
  count = 1,
  dragging = false,
  dropEdge = null,
  onMoveBy,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDropOnCard,
}: {
  fighter: Fighter;
  open: boolean;
  onToggle: () => void;
  index?: number;
  count?: number;
  dragging?: boolean;
  dropEdge?: 'before' | 'after' | null;
  onMoveBy?: (delta: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOverCard?: (edge: 'before' | 'after') => void;
  onDropOnCard?: (edge: 'before' | 'after') => void;
}) {
  const faction = useRosterStore((state) => state.roster.faction);
  const catalogQuery = useFactionCatalog(faction);
  const catalog = catalogQuery.data;
  const campaignId = useRosterStore((state) => state.campaignId);
  const tradingPost = useTradingPost();
  const extraGear = campaignId ? tradingPost.data : undefined;
  const updateFighter = useRosterStore((state) => state.updateFighter);
  const removeFighter = useRosterStore((state) => state.removeFighter);
  const addGear = useRosterStore((state) => state.addGear);
  const copyFighter = useRosterStore((state) => state.copyFighter);
  const updateGear = useRosterStore((state) => state.updateGear);
  const removeGear = useRosterStore((state) => state.removeGear);
  const stashGear = useRosterStore((state) => state.stashGear);

  const typeNames = catalog?.types.map((item) => item.name) ?? [];
  const typeOptions =
    fighter.type && !typeNames.includes(fighter.type)
      ? [fighter.type, ...typeNames]
      : typeNames;
  const archetypeNames = catalogArchetypes(catalog);

  const subtypeOptions = Array.from(
    new Set([...(catalog?.subtypes ?? []), ...archetypeNames, ...fighter.subtypes]),
  );

  function applyType(name: string) {
    updateFighter(fighter.id, fighterPatchForType(catalog, name, fighter));
  }

  function toggleSubtype(subtype: string, on: boolean) {
    let next = on
      ? [...fighter.subtypes, subtype]
      : fighter.subtypes.filter((item) => item !== subtype);
    if (on && archetypeNames.includes(subtype)) {
      next = next.filter((item) => item === subtype || !archetypeNames.includes(item));
    }
    if (subtype === 'Specialist' && !on) {
      const innate = innateSkillsOf(findType(catalog, fighter.type));
      updateFighter(fighter.id, {
        subtypes: next,
        specialization: '',
        skills: skillsWithSpecialization(fighter.skills, fighter.specialization, '', innate),
      });
      return;
    }
    updateFighter(fighter.id, { subtypes: next });
  }

  function setSpecialization(id: string) {
    const innate = innateSkillsOf(findType(catalog, fighter.type));
    const specialization = canonicalSpecialization(fighter.type, fighter.subtypes, id);
    updateFighter(fighter.id, {
      specialization,
      skills: skillsWithSpecialization(fighter.skills, fighter.specialization, specialization, innate),
    });
  }

  function setSkill(index: number, name: string) {
    const next = [...fighter.skills];
    next[index] = name;
    updateFighter(fighter.id, { skills: next });
  }

  function addSkill() {
    updateFighter(fighter.id, { skills: [...fighter.skills, ''] });
  }

  function removeSkill(index: number) {
    updateFighter(fighter.id, {
      skills: fighter.skills.filter((_, i) => i !== index),
    });
  }

  const catalogSkillNames = allSkillNames();
  const typeDef = findType(catalog, fighter.type);
  const grantedSkill = findSpecialization(fighter.specialization)?.skill ?? '';
  const stats = typeDef?.stats
    ? applyStatAdjustments(typeDef.stats, fighter.adjustments)
    : undefined;
  const innateWeapons = typeDef?.weapons ?? [];
  const innateRules = typeSpecialRules(typeDef);
  const skillAccess = skillAccessFor(typeDef, fighter.subtypes);
  const skillGroups = orderedSkillSets(skillAccess);
  const weaponUsed = weaponSlotsUsed(fighter, catalog);
  const weaponMax = weaponSlotMax(fighter, catalog);
  const overWeapons = weaponMax > 0 && weaponUsed > weaponMax;
  const canReorder = count > 1 && Boolean(onMoveBy);

  return (
    <Card
      id={`fighter-${fighter.id}`}
      className={cn(
        'mb-3 scroll-mt-36 border-l-[3px] border-l-primary',
        dragging && 'opacity-50',
        dropEdge === 'before' && 'border-t-2 border-t-primary',
        dropEdge === 'after' && 'border-b-2 border-b-primary',
      )}
      onDragOver={
        canReorder
          ? (event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              const rect = event.currentTarget.getBoundingClientRect();
              onDragOverCard?.(event.clientY < rect.top + rect.height / 2 ? 'before' : 'after');
            }
          : undefined
      }
      onDrop={
        canReorder
          ? (event) => {
              event.preventDefault();
              const rect = event.currentTarget.getBoundingClientRect();
              onDropOnCard?.(event.clientY < rect.top + rect.height / 2 ? 'before' : 'after');
            }
          : undefined
      }
    >
      <CardHeader className="p-0">
        <div className="flex items-stretch">
          {canReorder ? (
            <div className="flex shrink-0 items-center border-r border-border px-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 [&_svg]:size-3.5"
                disabled={index === 0}
                title="Выше"
                aria-label="Переместить выше"
                onClick={() => onMoveBy?.(-1)}
              >
                <ChevronUp />
              </Button>
              <button
                type="button"
                draggable
                title="Перетащить"
                aria-label="Перетащить бойца"
                className="flex h-6 w-5 cursor-grab items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground active:cursor-grabbing"
                onClick={(event) => event.preventDefault()}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', fighter.id);
                  onDragStart?.();
                }}
                onDragEnd={() => onDragEnd?.()}
              >
                <GripVertical className="size-3.5" />
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 [&_svg]:size-3.5"
                disabled={index === count - 1}
                title="Ниже"
                aria-label="Переместить ниже"
                onClick={() => onMoveBy?.(1)}
              >
                <ChevronDown />
              </Button>
            </div>
          ) : null}
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
            aria-expanded={open}
            onClick={onToggle}
          >
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              !open && '-rotate-90',
            )}
          />
          <span className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold uppercase tracking-wide text-accent-foreground">
              {fighter.name || 'Боец'}
            </h4>
            {!open ? (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {[fighter.type, fighter.subtypes.join(', '), fighter.specialization]
                  .filter(Boolean)
                  .join(' · ') || 'Тип не выбран'}
              </p>
            ) : null}
          </span>
          <Badge variant="gold">{fighterCost(fighter)} кредитов</Badge>
          </button>
        </div>
      </CardHeader>
      {open ? (
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Имя">
            <Input
              value={fighter.name}
              onChange={(event) => updateFighter(fighter.id, { name: event.target.value })}
            />
          </Field>
          <Field label="Тип из списка банды">
            <NativeSelect
              value={fighter.type}
              disabled={!faction || catalogQuery.isLoading}
              onChange={(event) => applyType(event.target.value)}
            >
              <option value="">
                {!faction
                  ? 'Сначала выберите банду'
                  : catalogQuery.isLoading
                    ? 'Загрузка списка…'
                    : '— выберите тип —'}
              </option>
              {typeOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Стартовый XP">
            <Input
              type="number"
              min={0}
              value={fighter.xp}
              onChange={(event) =>
                updateFighter(fighter.id, { xp: Number(event.target.value) || 0 })
              }
            />
          </Field>
          <Field label="Базовая стоимость">
            <Input
              type="number"
              min={0}
              value={fighter.baseCost}
              onChange={(event) =>
                updateFighter(fighter.id, { baseCost: Number(event.target.value) || 0 })
              }
            />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Подтипы</Label>
          {subtypeOptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {!faction ? 'Сначала выберите банду' : 'Список подтипов пуст'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {subtypeOptions.map((subtype) => {
                const checked = fighter.subtypes.includes(subtype);
                return (
                  <label
                    key={subtype}
                    className={cn(
                      'cursor-pointer rounded-md border px-2 py-1 text-xs font-medium',
                      checked
                        ? 'border-primary bg-primary/15 text-accent-foreground'
                        : 'border-input bg-background text-muted-foreground hover:border-primary',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={(event) => toggleSubtype(subtype, event.target.checked)}
                    />
                    {subtype}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {isSpecialist(fighter.subtypes) ? (
          <div className="flex flex-col gap-1.5">
            <Label>Специализация</Label>
            <NativeSelect
              value={fighter.specialization}
              onChange={(event) => setSpecialization(event.target.value)}
            >
              <option value="">— выберите специализацию —</option>
              {specializationsFor(fighter.type).map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.label} ({spec.id}) — {spec.skill}
                </option>
              ))}
            </NativeSelect>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {specializationsFor(fighter.type).length < SPECIALIZATIONS.length
                ? 'Assault Specialist: только Gunner, Brawler или Medic.'
                : 'При добавлении в ростер специалист выбирает одну специализацию. Она даёт бесплатный навык.'}
            </p>
          </div>
        ) : null}

        {stats ? (
          <div>
            <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Характеристики
            </h5>
            <FighterStatsTable stats={stats} />
          </div>
        ) : fighter.type ? (
          <p className="text-sm italic text-muted-foreground">
            Профиль характеристик для этого типа не найден в каталоге.
          </p>
        ) : null}

        {fighter.availability || (fighter.injuries && fighter.injuries.length > 0) ? (
          <div className="text-sm text-muted-foreground">
            {fighter.availability ? <p>Статус: {availabilityLabel(fighter.availability)}</p> : null}
            {fighter.injuries?.map((injury) => (
              <p key={injury.id}>
                Ранение {injury.roll}: {injury.name}
                {injury.note ? ` — ${injury.note}` : ''}
              </p>
            ))}
          </div>
        ) : null}

        {innateWeapons.length > 0 ? (
          <div>
            <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Встроенное оружие
            </h5>
            <WeaponProfileTable profiles={innateWeapons} />
          </div>
        ) : null}

        {innateRules.length > 0 ? (
          <div>
            <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Особые правила
            </h5>
            <dl className="space-y-2">
              {innateRules.map((rule) => {
                const { title, text } = splitNamedRule(rule);
                return (
                  <div key={rule}>
                    <dt className="text-sm font-medium">{title}</dt>
                    {text ? (
                      <dd className="text-xs leading-relaxed text-muted-foreground">
                        <KeywordText text={text} />
                      </dd>
                    ) : null}
                  </div>
                );
              })}
            </dl>
          </div>
        ) : null}

        <div>
          <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Навыки
          </h5>
          <div className="space-y-2">
            {fighter.skills.map((skill, index) => {
              const taken = new Set(
                fighter.skills.filter((name, i) => i !== index && name),
              );
              const extra = skill && !catalogSkillNames.includes(skill) ? skill : '';
              const def = findSkill(skill);
              const granted = Boolean(grantedSkill) && skill === grantedSkill;
              return (
                <div key={`${fighter.id}-skill-${index}`} className="space-y-1.5">
                  <div className="flex gap-2">
                    <DescribedSelect
                      value={skill}
                      className="skill-picker"
                      placeholder="— выберите навык —"
                      extra={extra ? { value: extra, label: extra } : null}
                      disabled={granted}
                      onChange={(next) => setSkill(index, next)}
                      groups={skillGroups.map((group) => {
                        const level = skillAccessLevel(skillAccess, group.id);
                        return {
                          label: skillSetGroupLabel(group, level),
                          className: skillAccessClass(level),
                          options: group.skills
                            .filter((item) => item.name === skill || !taken.has(item.name))
                            .map((item) => ({
                              value: item.name,
                              label: skillOptionLabel(item, level),
                              description: item.text,
                              className: skillAccessClass(level),
                            })),
                        };
                      })}
                    />
                    {granted ? null : (
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => removeSkill(index)}
                      >
                        ×
                      </Button>
                    )}
                  </div>
                  {granted ? (
                    <p className="text-xs text-muted-foreground">Бесплатный навык специализации.</p>
                  ) : null}
                  {def?.text ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      <KeywordText text={def.text} />
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={addSkill}>
            + навык
          </Button>
        </div>

        <div>
          <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Оружие
          </h5>
          <div className="space-y-2">
            {fighter.equipment.map((item, index) =>
              isWeaponItem(findGear(catalog, item.name), item) ? (
                <GearRow
                  key={`${fighter.id}-weapon-${index}`}
                  kind="weapon"
                  fighterId={fighter.id}
                  index={index}
                  item={item}
                  catalog={catalog}
                  extraGear={extraGear}
                  hasFaction={Boolean(faction)}
                  loading={catalogQuery.isLoading}
                  onChange={updateGear}
                  onRemove={removeGear}
                  onStash={campaignId ? stashGear : undefined}
                />
              ) : null,
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={!faction}
            title={faction ? undefined : 'Сначала выберите банду'}
            onClick={() => addGear(fighter.id, 'weapon')}
          >
            + оружие
          </Button>
          {overWeapons ? (
            <p className="mt-3 rounded-r-lg border-l-[3px] border-destructive bg-destructive/15 px-3 py-2 text-sm text-red-200">
              {weaponSlotOverMessage(weaponUsed, weaponMax)}
            </p>
          ) : null}
        </div>

        <div>
          <h5 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Снаряжение
          </h5>
          <div className="space-y-2">
            {fighter.equipment.map((item, index) =>
              isWeaponItem(findGear(catalog, item.name), item) ? null : (
                <GearRow
                  key={`${fighter.id}-wargear-${index}`}
                  kind="wargear"
                  fighterId={fighter.id}
                  index={index}
                  item={item}
                  catalog={catalog}
                  extraGear={extraGear}
                  hasFaction={Boolean(faction)}
                  loading={catalogQuery.isLoading}
                  onChange={updateGear}
                  onRemove={removeGear}
                  onStash={campaignId ? stashGear : undefined}
                />
              ),
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={!faction}
            title={faction ? undefined : 'Сначала выберите банду'}
            onClick={() => addGear(fighter.id, 'wargear')}
          >
            + предмет
          </Button>
        </div>

        {campaignId ? <CampaignGearBar fighterId={fighter.id} gear={extraGear ?? []} loading={tradingPost.isLoading} /> : null}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const id = copyFighter(fighter.id);
              if (!id) return;
              window.setTimeout(() => {
                document.getElementById(`fighter-${id}`)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                });
              }, 0);
            }}
          >
            <Copy />
            Скопировать бойца
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => removeFighter(fighter.id)}
          >
            Удалить бойца
          </Button>
        </div>
      </CardContent>
      ) : null}
    </Card>
  );
}

function GearRow({
  kind,
  fighterId,
  index,
  item,
  catalog,
  extraGear,
  hasFaction,
  loading,
  onChange,
  onRemove,
  onStash,
}: {
  kind: 'weapon' | 'wargear';
  fighterId: string;
  index: number;
  item: Equipment;
  catalog: FactionCatalog | undefined;
  extraGear?: EquipmentDef[];
  hasFaction: boolean;
  loading: boolean;
  onChange: (fighterId: string, index: number, patch: Partial<Equipment>) => void;
  onRemove: (fighterId: string, index: number) => void;
  onStash?: (fighterId: string, index: number) => void;
}) {
  const groups = equipmentGroups(catalog, kind);
  const names = catalog?.equipment.map((entry) => entry.name) ?? [];
  const hasList = names.length > 0;
  const extra = item.name && !names.includes(item.name) ? item.name : '';
  const def = findGear(catalog, item.name) ?? extraGear?.find((entry) => entry.name === item.name);
  const extras = item.extras ?? [];
  const profiles = visibleProfiles(def, extras);
  const weapon = kind === 'weapon';

  function applyName(name: string) {
    const next = findGear(catalog, name);
    onChange(fighterId, index, {
      name,
      cost: next?.cost ?? item.cost,
      slots: next?.slots ?? item.slots,
      extras: [],
    });
  }

  function toggleExtra(upgradeName: string, on: boolean) {
    const next = on
      ? [...extras, upgradeName]
      : extras.filter((entry) => entry !== upgradeName);
    onChange(fighterId, index, {
      extras: next,
      cost: def ? gearCost(def, next) : item.cost,
    });
  }

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          'grid gap-2',
          weapon ? 'grid-cols-[1fr_88px_72px_auto]' : 'grid-cols-[1fr_88px_auto]',
        )}
      >
        {hasList ? (
          <DescribedSelect
            value={item.name}
            disabled={!hasFaction || loading}
            placeholder={
              !hasFaction
                ? 'Сначала выберите банду'
                : loading
                  ? 'Загрузка списка…'
                  : weapon
                    ? '— выберите оружие —'
                    : '— выберите предмет —'
            }
            extra={extra ? { value: extra, label: extra } : null}
            onChange={applyName}
            groups={groups.map((group) => ({
              label: group.label,
              options: group.items.map((entry) => ({
                value: entry.name,
                label: `${entry.name} · ${entry.cost} cr`,
                description: gearPreviewText(entry),
              })),
            }))}
          />
        ) : (
          <Input
            placeholder={
              hasFaction
                ? weapon
                  ? 'Оружие'
                  : 'Снаряжение'
                : 'Сначала выберите банду'
            }
            value={item.name}
            onChange={(event) => onChange(fighterId, index, { name: event.target.value })}
          />
        )}
        <Input
          type="number"
          min={0}
          step={5}
          title="Стоимость"
          value={item.cost}
          onChange={(event) =>
            onChange(fighterId, index, { cost: Number(event.target.value) || 0 })
          }
        />
        {weapon ? (
          <Input
            type="number"
            min={0}
            max={2}
            title="Слоты оружия"
            value={item.slots}
            onChange={(event) =>
              onChange(fighterId, index, { slots: Number(event.target.value) || 0 })
            }
          />
        ) : null}
        <div className="flex gap-1">
          {onStash ? (
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="border-amber-700/80 bg-amber-800/25 text-amber-500 hover:bg-amber-800/40 hover:text-amber-400"
              title="Убрать в стэш"
              aria-label="Убрать в стэш"
              disabled={!item.name.trim()}
              onClick={() => onStash(fighterId, index)}
            >
              <ArrowLeft />
            </Button>
          ) : null}
          <Button type="button" variant="destructive" size="icon" onClick={() => onRemove(fighterId, index)}>
            ×
          </Button>
        </div>
      </div>
      {def?.upgrades?.length ? (
        <div className="flex flex-wrap gap-1.5 pl-0.5">
          {def.upgrades.map((upgrade) => {
            const checked = extras.includes(upgrade.name);
            return (
              <label
                key={upgrade.name}
                className={cn(
                  'cursor-pointer rounded-md border px-2 py-1 text-xs font-medium',
                  checked
                    ? 'border-primary bg-primary/15 text-accent-foreground'
                    : 'border-input bg-background text-muted-foreground hover:border-primary',
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={(event) => toggleExtra(upgrade.name, event.target.checked)}
                />
                {upgrade.name} +{upgrade.cost} cr
              </label>
            );
          })}
        </div>
      ) : null}
      {profiles.length > 0 ? <WeaponProfileTable profiles={profiles} /> : null}
      {!weapon && def?.description ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          <KeywordText text={def.description} />
        </p>
      ) : null}
    </div>
  );
}
