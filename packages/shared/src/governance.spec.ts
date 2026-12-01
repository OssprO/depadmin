import { describe, expect, it } from 'vitest';
import {
  initialVersionRequestSchema,
  inlinesOf,
  parseDocument,
  unknownParameters,
} from './governance.js';

describe('parseDocument', () => {
  it('reads sections, rules and paragraphs as the paper writes them', () => {
    const text = [
      '## Ruido',
      'Los horarios para el ruido moderado son:',
      '-    Lunes a jueves -> hasta las 22:00hrs.',
      '-Viernes -> hasta las 24:00hrs.',
      '',
      'Fuera de estos horarios no se permite',
      'poner música.',
      '',
      '## Mascotas',
      '- Cada vecino cuida que su mascota',
      '  no moleste.',
      '* Quien ensucia, limpia.',
    ].join('\r\n');

    expect(parseDocument(text)).toEqual([
      { kind: 'section', id: 'apartado-1', title: 'Ruido' },
      {
        kind: 'paragraph',
        content: [{ kind: 'text', text: 'Los horarios para el ruido moderado son:' }],
      },
      {
        kind: 'list',
        items: [
          [{ kind: 'text', text: 'Lunes a jueves -> hasta las 22:00hrs.' }],
          [{ kind: 'text', text: 'Viernes -> hasta las 24:00hrs.' }],
        ],
      },
      {
        kind: 'paragraph',
        content: [{ kind: 'text', text: 'Fuera de estos horarios no se permite poner música.' }],
      },
      { kind: 'section', id: 'apartado-2', title: 'Mascotas' },
      {
        kind: 'list',
        items: [
          [{ kind: 'text', text: 'Cada vecino cuida que su mascota no moleste.' }],
          [{ kind: 'text', text: 'Quien ensucia, limpia.' }],
        ],
      },
    ]);
  });

  it('keeps a list going across a blank line, and a paragraph after it apart', () => {
    expect(parseDocument('- Uno\n\n- Dos\n\nTres').map((block) => block.kind)).toEqual([
      'list',
      'paragraph',
    ]);
  });

  it('is nothing for an empty text', () => {
    expect(parseDocument('  \n\n')).toEqual([]);
  });
});

describe('the parameters of a text', () => {
  it('are set apart from the text around them', () => {
    expect(inlinesOf('Cuota de {{cuota}} y multa de {{ multa }}.')).toEqual([
      { kind: 'text', text: 'Cuota de ' },
      { kind: 'parameter', name: 'cuota' },
      { kind: 'text', text: ' y multa de ' },
      { kind: 'parameter', name: 'multa' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('must exist: an unknown one stays as written, and the text is refused', () => {
    expect(inlinesOf('{{agua}}')).toEqual([{ kind: 'text', text: '{{agua}}' }]);
    expect(unknownParameters('{{agua}} {{cuota}} {{agua}} {{luz}}')).toEqual(['agua', 'luz']);

    const result = initialVersionRequestSchema.safeParse({
      text: 'Se paga {{agua}}.',
      effectiveFrom: '2023-01-14',
      reason: 'Minuta',
    });
    expect(result.error?.issues[0]?.message).toBe(
      'No existe {{agua}}. Usa {{cuota}}, {{limpieza}}, {{basura}}, {{multa}}.',
    );
  });
});
