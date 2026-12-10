// The repository's Markdown as a chapter of the manual: its first «#» heading is the
// chapter's title, the rest of its headings go down a level under it, and its links to
// other files of the repository lead to them on GitHub, since a PDF cannot open them.
import { Marked, type Tokens } from 'marked';
import { escape } from '../html.ts';

/** The public repository, where a printed link to a file of it leads. */
export const REPOSITORY_URL = 'https://github.com/OssprO/depadmin';

/** What fits across a code block, in points: the text width less its padding, and a margin. */
const CODE_WIDTH_PT = 440;
/** A monospace character is about 0.6 of its size wide. */
const MONO_ADVANCE = 0.6;

/**
 * A code block's font size, so its longest line fits without wrapping (an ASCII diagram
 * would break): 8 pt at most, 6 at least; longer lines than that wrap.
 */
export function codeFontSize(text: string): number {
  const longest = Math.max(...text.split('\n').map((line) => line.length), 1);
  const fits = CODE_WIDTH_PT / (MONO_ADVANCE * longest);
  return Math.max(6, Math.min(8, Math.floor(fits * 10) / 10));
}

export interface MarkdownChapter {
  readonly title: string;
  readonly html: string;
}

/** A link of a file at `path` (from the repository's root) as an address a PDF can open. */
export function resolveLink(href: string, path: string): string | null {
  if (/^(https?:|mailto:)/.test(href)) return href;
  if (href.startsWith('#')) return null;
  const base = path.split('/').slice(0, -1);
  const [target = '', anchor] = href.split('#');
  const parts = [...base];
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  return `${REPOSITORY_URL}/blob/main/${parts.join('/')}${anchor ? `#${anchor}` : ''}`;
}

/** The Markdown of the file at `path` as a chapter: its title and its body as HTML. */
export function markdownChapter(markdown: string, path: string): MarkdownChapter {
  const title = /^# (.+)$/m.exec(markdown)?.[1];
  if (!title) throw new Error(`${path} has no «#» title`);
  const body = markdown.replace(/^# .+\n/m, '');
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const level = Math.min(depth + 1, 6);
        return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
      },
      link({ href, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        const target = resolveLink(href, path);
        return target ? `<a href="${escape(target)}">${text}</a>` : text;
      },
      code({ text }: Tokens.Code) {
        return `<pre style="font-size: ${codeFontSize(text)}pt"><code>${escape(text)}</code></pre>\n`;
      },
      // Raw HTML in the docs is shown, never run.
      html({ text }: Tokens.HTML | Tokens.Tag) {
        return escape(text);
      },
    },
  });
  return { title: title.trim(), html: marked.parse(body, { async: false }) };
}
