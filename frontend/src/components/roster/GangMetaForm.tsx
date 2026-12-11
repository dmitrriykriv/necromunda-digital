import { canChangeFaction, campaignWealth, FACTIONS, hoardCredits } from '@shared/roster';
import type { GangTactic } from '@shared/roster';
import { coreGangTactic } from '@shared/tactics';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRosterStore } from '@/store/rosterStore';

function TacticLine({ tactic }: { tactic: GangTactic }) {
  const card = coreGangTactic(tactic.roll);
  const label = `${tactic.roll} · ${tactic.name}${tactic.en ? ` (${tactic.en})` : ''}`;
  if (!card) return <li>{label}</li>;
  return (
    <li className="group relative w-fit">
      <span
        tabIndex={0}
        className="cursor-help border-b border-dotted border-muted-foreground"
      >
        {label}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-80 rounded-md border border-border border-l-primary bg-[#161922] p-2 text-left text-xs font-normal leading-snug text-foreground shadow-lg group-hover:block group-focus-within:block"
      >
        <span className="text-muted-foreground">Момент. </span>
        {card.when} <span className="text-muted-foreground">Эффект. </span>
        {card.effect}
      </span>
    </li>
  );
}

export function GangMetaForm() {
  const roster = useRosterStore((state) => state.roster);
  const campaignId = useRosterStore((state) => state.campaignId);
  const setMeta = useRosterStore((state) => state.setMeta);
  const factionLocked = !canChangeFaction(roster);
  const campaign = Boolean(campaignId);

  return (
    <section className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col gap-1.5">
        <Label htmlFor="gang-name">Название банды</Label>
        <Input
          id="gang-name"
          value={roster.name}
          placeholder="Гимн Пепельной часовни"
          onChange={(event) => setMeta({ name: event.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <Label htmlFor="gang-author">Автор</Label>
        <Input
          id="gang-author"
          value={roster.author}
          placeholder="Ваше имя"
          onChange={(event) => setMeta({ author: event.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <Label htmlFor="gang-faction">Банда</Label>
        <select
          id="gang-faction"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          value={roster.faction}
          disabled={factionLocked}
          onChange={(event) => setMeta({ faction: event.target.value })}
        >
          {FACTIONS.map((faction) => (
            <option key={faction.id || 'none'} value={faction.id}>
              {faction.name}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">
          {factionLocked
            ? 'Чтобы сменить банду, сначала удалите всех бойцов.'
            : 'От выбранной банды зависят типы и снаряжение.'}
        </span>
      </label>
      <label className="flex flex-col gap-1.5">
        <Label htmlFor="gang-rep">Репутация</Label>
        <Input
          id="gang-rep"
          type="number"
          min={1}
          value={roster.reputation}
          onChange={(event) =>
            setMeta({ reputation: Math.max(1, Number(event.target.value) || 1) })
          }
        />
      </label>
      {campaign ? null : (
        <label className="flex flex-col gap-1.5">
          <Label htmlFor="gang-stash">Лимит кредитов</Label>
          <Input
            id="gang-stash"
            type="number"
            min={0}
            step={5}
            value={roster.stash}
            onChange={(event) => setMeta({ stash: Number(event.target.value) || 0 })}
          />
          <span className="text-xs text-muted-foreground">
            Мягкий потолок сборки (обычно 1000). 0 — без ограничения.
          </span>
        </label>
      )}
      {roster.hoard ? (
        <div className="sm:col-span-2 lg:col-span-4 text-sm">
          <p className="font-medium">Склад кампании</p>
          <p className="text-muted-foreground">
            Остаток {hoardCredits(roster)} кр. · богатство {campaignWealth(roster)} кр.
          </p>
          {roster.hoard.items.length === 0 ? (
            <p className="text-muted-foreground">Предметов на складе нет.</p>
          ) : (
            <ul className="mt-1 text-muted-foreground">
              {roster.hoard.items.map((item, index) => (
                <li key={`${item.name}-${index}`}>
                  {item.name || 'Предмет'}
                  {item.cost ? ` · ${item.cost} кр.` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {roster.tactics?.length ? (
        <div className="sm:col-span-2 lg:col-span-4 text-sm">
          <p className="font-medium">Тактики кампании</p>
          <ul className="mt-1 text-muted-foreground">
            {roster.tactics.map((tactic) => (
              <TacticLine key={tactic.id} tactic={tactic} />
            ))}
          </ul>
        </div>
      ) : null}
      <label className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4">
        <Label htmlFor="gang-notes">Заметки</Label>
        <Textarea
          id="gang-notes"
          rows={2}
          placeholder="Путь дома, кампания, договорённости арбитра…"
          value={roster.notes}
          onChange={(event) => setMeta({ notes: event.target.value })}
        />
      </label>
    </section>
  );
}
