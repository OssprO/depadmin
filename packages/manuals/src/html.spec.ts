import { describe, expect, it } from 'vitest';
import { escape, prose } from './html.ts';

describe('escape', () => {
  it('leaves no character that could open a tag or close an attribute', () => {
    expect(escape(`<script>alert("x" & 'y')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;',
    );
  });
});

describe('prose', () => {
  it('puts the names a sentence quotes in bold, as the help screens do', () => {
    expect(prose('Toca «Más» → «Ayuda».')).toBe(
      'Toca <strong>«Más»</strong> → <strong>«Ayuda»</strong>.',
    );
  });

  it('escapes before it marks, so a quoted name cannot smuggle markup', () => {
    expect(prose('«<b>»')).toBe('<strong>«&lt;b&gt;»</strong>');
  });
});
