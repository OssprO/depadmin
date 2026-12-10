// Writing HTML by hand, safely: every text that goes into the manual passes through here.

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text as HTML: no character of it can open a tag or close an attribute. */
export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/**
 * A sentence of the guide as HTML: escaped, with the names it quotes («Agregar», «Más») in
 * bold, as the help screens show them, so a step can be skimmed for what to tap.
 */
export function prose(text: string): string {
  return escape(text).replace(/«([^«»]+)»/g, '<strong>«$1»</strong>');
}

/** Text as HTML with its `code` spans in the code font, as the descriptions write them. */
export function inline(text: string): string {
  return escape(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}
