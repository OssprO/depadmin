import {
  type DocumentBlock,
  type DocumentInline,
  type DocumentVersion,
  parseDocument,
} from '@depadmin/shared';
import { formatMoney } from '@/lib/format';
import { PARAMETER_TITLES } from '../labels';

type Values = DocumentVersion['parameters'];

/**
 * A parameter shows its amount, and what it is in its tooltip; «(sin definir)» before the
 * rates. Without values (a draft) it shows what it stands for.
 */
function Inlines({
  content,
  values,
}: {
  content: readonly DocumentInline[];
  values?: Values | undefined;
}) {
  return content.map((part, index) => {
    if (part.kind === 'text') return part.text;
    const title = PARAMETER_TITLES[part.name];
    const value = values?.[part.name];
    return (
      <span key={index} className="font-medium" title={title}>
        {values === undefined
          ? `[${title}]`
          : value === null || value === undefined
            ? '(sin definir)'
            : formatMoney(value)}
      </span>
    );
  });
}

function Block({ block, values }: { block: DocumentBlock; values?: Values | undefined }) {
  if (block.kind === 'section') {
    return (
      <h2 id={block.id} className="mt-4 scroll-mt-4 font-heading text-sm font-bold first:mt-0">
        {block.title}
      </h2>
    );
  }
  if (block.kind === 'paragraph') {
    return (
      <p>
        <Inlines content={block.content} values={values} />
      </p>
    );
  }
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5">
      {block.items.map((item, index) => (
        <li key={index}>
          <Inlines content={item} values={values} />
        </li>
      ))}
    </ul>
  );
}

/**
 * A version's text, from the small Markdown it is written in: plain elements, never HTML
 * from the text, so nothing in it can run.
 */
export function DocumentText({ text, values }: { text: string; values?: Values | undefined }) {
  return (
    <div className="flex flex-col gap-2 text-sm/relaxed">
      {parseDocument(text).map((block, index) => (
        <Block key={index} block={block} values={values} />
      ))}
    </div>
  );
}
