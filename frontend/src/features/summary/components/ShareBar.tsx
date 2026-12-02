import { cn } from '@/lib/utils';

/**
 * Parts of a whole in one bar (on time, late, owed), or one part of a total (a type of
 * expense), each part a background class (`bg-income`, `bg-hatch-expense`), with a 2 px gap
 * between parts. The figures are always written beside it: the bar never says them alone.
 */
export function ShareBar({
  parts,
  total,
  label,
}: {
  parts: readonly { readonly value: number; readonly className: string }[];
  total: number;
  label: string;
}) {
  const shown = parts.filter((part) => part.value > 0);
  const rest = Math.max(0, total - shown.reduce((sum, part) => sum + part.value, 0));
  return (
    <div role="img" aria-label={label} className="flex h-2.5 w-full gap-0.5 rounded-sm bg-muted">
      {shown.map((part, index) => (
        <div
          key={index}
          className={cn('h-full basis-0 rounded-sm', part.className)}
          style={{ flexGrow: part.value }}
        />
      ))}
      {rest > 0 && <div className="h-full basis-0" style={{ flexGrow: rest }} />}
    </div>
  );
}
