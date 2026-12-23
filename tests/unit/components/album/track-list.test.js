// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderTrackList } from '@/components/album/track-list.js';

/** Pista de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeTrack = (overrides = {}) => ({
  position: 1,
  discNumber: 1,
  title: 'Airbag',
  durationSeconds: 284,
  ...overrides,
});

/** Textos de todos los nodos que casan con el selector, en orden. */
const textsOf = (node, selector) =>
  [...node.querySelectorAll(selector)].map((element) => element.textContent);

describe('renderTrackList', () => {
  it('devuelve section.track-list con h2#track-list-title y la lista de un solo disco sin encabezado', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: 'Airbag', durationSeconds: 284 }),
        makeTrack({ position: 2, title: 'Paranoid Android', durationSeconds: 387 }),
      ],
    });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('track-list')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('track-list-title');

    const heading = node.querySelector('h2');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('track-list-title');
    expect(heading.classList.contains('track-list__title')).toBe(true);
    expect(heading.textContent).toBe('Pistas');

    expect(node.querySelectorAll('.track-list__disc')).toHaveLength(1);
    expect(node.querySelector('.track-list__disc-title')).toBeNull();

    const list = node.querySelector('ol.track-list__items');
    expect(list).not.toBeNull();
    expect(list.children).toHaveLength(2);
    expect([...list.children].every((item) => item.tagName === 'LI')).toBe(true);

    const positions = [...node.querySelectorAll('.track-list__position')];
    expect(positions.map((position) => position.textContent)).toStrictEqual(['1', '2']);
    expect(positions.every((position) => position.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    expect(textsOf(node, '.track-list__name')).toStrictEqual(['Airbag', 'Paranoid Android']);
    expect(textsOf(node, '.track-list__duration')).toStrictEqual(['4:44', '6:27']);
  });

  it('agrupa varios discos con un ol por disco y encabezados «Disco N»', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, discNumber: 1, title: 'Airbag', durationSeconds: 284 }),
        makeTrack({ position: 2, discNumber: 1, title: 'Paranoid Android', durationSeconds: 387 }),
        makeTrack({
          position: 1,
          discNumber: 2,
          title: 'Exit Music (For a Film)',
          durationSeconds: 264,
        }),
        makeTrack({ position: 2, discNumber: 2, title: 'Let Down', durationSeconds: null }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(discs).toHaveLength(2);
    expect(discs.map((disc) => disc.querySelector('h3').textContent)).toStrictEqual([
      'Disco 1',
      'Disco 2',
    ]);
    expect(discs.map((disc) => disc.querySelectorAll('ol.track-list__items').length)).toStrictEqual(
      [1, 1],
    );
    expect(discs.map((disc) => disc.querySelectorAll('.track-list__item').length)).toStrictEqual([
      2, 2,
    ]);
    expect(textsOf(discs[0], '.track-list__name')).toStrictEqual(['Airbag', 'Paranoid Android']);
    expect(textsOf(discs[1], '.track-list__name')).toStrictEqual([
      'Exit Music (For a Film)',
      'Let Down',
    ]);
    expect(textsOf(discs[1], '.track-list__duration')).toStrictEqual(['4:24', '—']);
  });

  it('usa el índice dentro de cada disco como fallback de posición', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 5, discNumber: 1, title: 'D1' }),
        makeTrack({ position: undefined, discNumber: 2, title: 'D2 sin posición' }),
        makeTrack({ position: '', discNumber: 2, title: 'D2 posición vacía' }),
        makeTrack({ position: '3.9', discNumber: 2, title: 'D2 decimal' }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(textsOf(discs[0], '.track-list__position')).toStrictEqual(['5']);
    expect(textsOf(discs[1], '.track-list__position')).toStrictEqual(['1', '2', '3']);
  });

  it('normaliza discNumber inválido a 1 y trunca decimales o cadenas numéricas', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ discNumber: 0, title: 'Cero' }),
        makeTrack({ discNumber: '2.9', title: 'Dos' }),
        makeTrack({ discNumber: null, title: 'Null' }),
        makeTrack({ discNumber: 'abc', title: 'Texto' }),
        makeTrack({ discNumber: 2.9, title: 'Otro dos' }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(discs.map((disc) => disc.querySelector('h3').textContent)).toStrictEqual([
      'Disco 1',
      'Disco 2',
    ]);
    expect(textsOf(discs[0], '.track-list__name')).toStrictEqual(['Cero', 'Null', 'Texto']);
    expect(textsOf(discs[1], '.track-list__name')).toStrictEqual(['Dos', 'Otro dos']);
  });

  it('formatea las duraciones con formatDuration y muestra «—» si no se conocen', () => {
    const node = renderTrackList({
      tracks: [0, 284, null, undefined, -5, 'abc'].map((durationSeconds, index) =>
        makeTrack({ position: index + 1, durationSeconds }),
      ),
    });

    expect(textsOf(node, '.track-list__duration')).toStrictEqual([
      '0:00',
      '4:44',
      '—',
      '—',
      '—',
      '—',
    ]);
  });

  it('muestra el estado vacío con tracks vacío, ausente o no-array', () => {
    for (const options of [{ tracks: [] }, {}, { tracks: null }, { tracks: 'abc' }]) {
      const node = renderTrackList(options);

      expect(node.querySelector('h2#track-list-title').textContent).toBe('Pistas');
      const empty = node.querySelector('.empty-state');
      expect(empty).not.toBeNull();
      expect(empty.getAttribute('role')).toBe('status');
      expect(empty.querySelector('.empty-state__title').textContent).toBe('Sin pistas');
      expect(empty.querySelector('.empty-state__description').textContent).toBe(
        'Este álbum no tiene pistas registradas.',
      );
      expect(node.querySelector('.track-list__disc')).toBeNull();
      expect(node.querySelector('ol')).toBeNull();
    }

    expect(renderTrackList().querySelector('.empty-state')).not.toBeNull();
  });

  it('filtra entradas inválidas y completa pistas incompletas con fallbacks', () => {
    const node = renderTrackList({
      tracks: [null, 'texto', [], { title: '   ', durationSeconds: null }],
    });

    expect(node.querySelectorAll('.track-list__item')).toHaveLength(1);
    expect(textsOf(node, '.track-list__position')).toStrictEqual(['1']);
    expect(textsOf(node, '.track-list__name')).toStrictEqual(['Sin título']);
    expect(textsOf(node, '.track-list__duration')).toStrictEqual(['—']);

    const onlyInvalid = renderTrackList({ tracks: [null, 'x', 42, []] });
    expect(onlyInvalid.querySelectorAll('.track-list__item')).toHaveLength(0);
    expect(onlyInvalid.querySelector('.empty-state__title').textContent).toBe('Sin pistas');
  });

  it('inserta los títulos de pista como texto y no como HTML', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: '<b>Airbag</b>' }),
        makeTrack({ position: 2, title: '<script>alert(1)</script>' }),
      ],
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textsOf(node, '.track-list__name')).toStrictEqual([
      '<b>Airbag</b>',
      '<script>alert(1)</script>',
    ]);
  });
});
