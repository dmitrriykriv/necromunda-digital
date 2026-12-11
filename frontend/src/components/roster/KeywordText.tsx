import { TraitTip } from '@/components/roster/TraitTip';
import { splitTraitMentions } from '@shared/weaponTraits';
import { cn } from '@/lib/utils';

export function KeywordText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = splitTraitMentions(text);
  return (
    <>
      {parts.map((part, index) =>
        part.kind === 'text' ? (
          <span key={index}>{part.value}</span>
        ) : (
          <TraitTip
            key={index}
            name={part.label}
            text={part.tip}
            className={cn('print:border-current print:text-inherit', className)}
          />
        ),
      )}
    </>
  );
}
