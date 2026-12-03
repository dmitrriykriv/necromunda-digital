import { useState } from 'react';
import { Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrintBlankNameCards } from '@/components/roster/PrintNameCards';
import { Button } from '@/components/ui/button';

const DEFAULT_COUNT = 9;
const MAX_COUNT = 36;

export function PrintBlankCardsPage() {
  const [count, setCount] = useState(DEFAULT_COUNT);
  const cards = Math.max(1, Math.min(MAX_COUNT, count || DEFAULT_COUNT));

  return (
    <div className="min-h-screen bg-background">
      <header className="print-toolbar border-b border-border bg-gradient-to-b from-[#1d2029] to-[#16181f] px-6 py-6">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3">
          <div>
            <Link to="/" className="text-sm text-accent-foreground hover:underline">
              ← К построителю
            </Link>
            <h1 className="mt-2 text-2xl font-semibold uppercase tracking-[0.28em] text-primary">
              Пустые карточки
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Бирки 63×88 мм со строками под имя и тип. Их подписывают от руки,
              когда в банду входит новый боец. На страницу помещается 9 карточек.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-muted-foreground">
              Сколько
              <input
                className="mt-1 block h-9 w-20 rounded-md border border-input bg-secondary/40 px-3 text-foreground"
                type="number"
                min={1}
                max={MAX_COUNT}
                value={count}
                aria-label="Сколько пустых карточек"
                onChange={(event) => setCount(Number(event.target.value))}
              />
            </label>
            <Button type="button" variant="outline" asChild>
              <Link to="/print/small">Маленькие карточки</Link>
            </Button>
            <Button type="button" onClick={() => window.print()}>
              <Printer />
              Печать
            </Button>
          </div>
        </div>
      </header>

      <main className="print-sheet mx-auto max-w-[1100px] p-6 pb-16">
        <PrintBlankNameCards count={cards} />
      </main>
    </div>
  );
}
