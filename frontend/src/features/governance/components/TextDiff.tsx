import { diffWordsWithSpace } from 'diff';

/**
 * Two texts compared word by word, as written: what the newer one adds is underlined, what it
 * drops is struck through, and a screen reader hears which is which. Comparing the text as
 * written, a `{{cuota}}` stays a `{{cuota}}`: a new fee is not a new rule.
 */
export function TextDiff({ before, after }: { before: string; after: string }) {
  const parts = diffWordsWithSpace(before, after);
  const unchanged = parts.every((part) => !part.added && !part.removed);
  return (
    <div className="flex flex-col gap-2">
      {unchanged && <p className="text-muted-foreground">Los dos textos son iguales.</p>}
      <div className="text-sm/relaxed break-words whitespace-pre-wrap">
        {parts.map((part, index) => {
          if (part.added) {
            return (
              <ins
                key={index}
                className="bg-income/15 decoration-income decoration-2 underline-offset-2"
              >
                <span className="sr-only">[agregado: </span>
                {part.value}
                <span className="sr-only">]</span>
              </ins>
            );
          }
          if (part.removed) {
            return (
              <del key={index} className="bg-expense/15 decoration-expense decoration-2">
                <span className="sr-only">[quitado: </span>
                {part.value}
                <span className="sr-only">]</span>
              </del>
            );
          }
          return <span key={index}>{part.value}</span>;
        })}
      </div>
    </div>
  );
}
