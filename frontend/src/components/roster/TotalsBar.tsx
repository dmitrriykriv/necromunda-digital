import { ChevronsUpDown, Plus } from 'lucide-react';
import { canAddFighters, creditLimit, creditsRemaining, gangRating, hoardCredits } from '@shared/roster';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useRosterStore } from '@/store/rosterStore';

export function TotalsBar({
  onCollapseAll,
  canCollapse = false,
  collapseLabel = 'Свернуть все',
}: {
  onCollapseAll?: () => void;
  canCollapse?: boolean;
  collapseLabel?: string;
}) {
  const roster = useRosterStore((state) => state.roster);
  const campaignId = useRosterStore((state) => state.campaignId);
  const addFighter = useRosterStore((state) => state.addFighter);
  const rating = gangRating(roster);
  const campaign = Boolean(campaignId);
  const limit = creditLimit(roster);
  const remaining = campaign ? hoardCredits(roster) : creditsRemaining(roster);
  const allowAdd = canAddFighters(roster);

  function onAdd() {
    const id = addFighter();
    if (!id) return;
    window.setTimeout(() => {
      document.getElementById(`fighter-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 0);
  }

  return (
    <div className="sticky top-0 z-10 mb-4 flex flex-col gap-3 rounded-lg border border-border bg-card p-3 md:flex-row md:items-center">
      <div className={cn('grid flex-1 grid-cols-2 gap-3', campaign ? 'md:grid-cols-3' : 'md:grid-cols-4')}>
        <Stat label="Модели" value={roster.fighters.length} />
        {campaign ? null : <Stat label="Лимит" value={limit > 0 ? limit : '—'} />}
        <Stat label="Рейтинг" value={rating} />
        <Stat
          label="Остаток"
          value={remaining === null ? '—' : remaining}
          warn={remaining !== null && remaining < 0}
        />
      </div>
      <div className="flex w-full shrink-0 flex-col gap-2 sm:flex-row md:w-auto">
        {onCollapseAll ? (
          <Button
            type="button"
            variant="outline"
            className="w-full md:w-auto"
            disabled={!canCollapse}
            onClick={onCollapseAll}
          >
            <ChevronsUpDown />
            {collapseLabel}
          </Button>
        ) : null}
        <Button
          type="button"
          className="w-full md:w-auto"
          disabled={!allowAdd}
          title={allowAdd ? undefined : 'Сначала выберите банду'}
          onClick={onAdd}
        >
          <Plus />
          Добавить бойца
        </Button>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: number | string;
  warn?: boolean;
}) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          'text-xl font-semibold tabular-nums',
          warn ? 'text-red-300' : 'text-amber-200',
        )}
      >
        {value}
      </div>
    </div>
  );
}
