// A manual as the press lays it out: a cover, the contents, an unnumbered opening, numbered
// parts of numbered chapters, a glossary and a closing note. Text already comes as HTML,
// made safe by html.ts.

/** A screenshot, at the size of the screen it was taken on (CSS pixels, not the file's). */
export interface Figure {
  /** Absolute path of the PNG. */
  readonly path: string;
  readonly width: number;
  readonly height: number;
  /** What it shows: the image's text alternative and its caption. */
  readonly caption: string;
}

export interface Step {
  readonly html: string;
  readonly figure?: Figure;
}

/** A table of short cells; the first column names each row. */
export interface Table {
  readonly caption: string;
  readonly head: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export type Block =
  | { readonly kind: 'paragraph'; readonly html: string }
  | { readonly kind: 'steps'; readonly heading?: string; readonly steps: readonly Step[] }
  | { readonly kind: 'tips'; readonly items: readonly string[] }
  | { readonly kind: 'table'; readonly table: Table }
  /** HTML written for the manual, such as a technical chapter's. */
  | { readonly kind: 'html'; readonly html: string };

export interface Chapter {
  /** Its anchor in the document, for the contents' links. */
  readonly id: string;
  /** «2.3»; none for the opening chapters. */
  readonly number?: string;
  readonly title: string;
  /** One line under the title. */
  readonly summary?: string;
  readonly blocks: readonly Block[];
}

export interface Part {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  /** Who it is for. */
  readonly audience?: string;
  readonly intro: string;
  readonly chapters: readonly Chapter[];
}

export interface Edition {
  /** The app's version the manual describes, as «1.13.0». */
  readonly version: string;
  /** The day it was printed, in words: «9 de diciembre de 2026». */
  readonly date: string;
}

export interface Book {
  /** «Manual de usuario». */
  readonly title: string;
  /** Under the title, on the cover. */
  readonly subtitle: string;
  /** Atop every page, beside the part. */
  readonly runningTitle: string;
  readonly edition: Edition;
  /** Unnumbered chapters before the parts. */
  readonly opening: readonly Chapter[];
  readonly parts: readonly Part[];
  readonly glossary: readonly { readonly term: string; readonly meaning: string }[];
  /** The last chapter, unnumbered: where the manual comes from. */
  readonly closing: Chapter;
}

/** The page where each chapter, part or section starts, by its anchor. */
export type PageMap = ReadonlyMap<string, number>;
