import { describe, expect, it } from 'vitest';
import {
  ALBUM_CATEGORIES,
  groupByCategory,
  sortByReleaseDate,
  summarizeSections,
} from '@/domain/release-group.js';

/** Release group ya normalizado (forma de dominio); `overrides` añade o sustituye campos. */
const group = (overrides = {}) => ({
  title: 'Sin título',
  firstReleaseDate: '2000-01-01',
  category: 'studio',
  ...overrides,
});

describe('sortByReleaseDate', () => {
  it('ordena de más reciente a más antiguo por defecto', () => {
    const sorted = sortByReleaseDate([
      group({ title: 'Viejo', firstReleaseDate: '1995' }),
      group({ title: 'Nuevo', firstReleaseDate: '2020' }),
      group({ title: 'Medio', firstReleaseDate: '2007' }),
    ]);
    expect(sorted.map((g) => g.title)).toStrictEqual(['Nuevo', 'Medio', 'Viejo']);
  });

  it('ordena de más antiguo a más reciente en modo asc', () => {
    const sorted = sortByReleaseDate(
      [
        group({ title: 'B', firstReleaseDate: '2001' }),
        group({ title: 'A', firstReleaseDate: '1999' }),
      ],
      'asc',
    );
    expect(sorted.map((g) => g.title)).toStrictEqual(['A', 'B']);
  });

  it('ordena fechas ISO parciales de forma cronológica (YYYY < YYYY-MM < YYYY-MM-DD)', () => {
    const input = [
      group({ title: 'Día', firstReleaseDate: '1997-05-21' }),
      group({ title: 'Año', firstReleaseDate: '1997' }),
      group({ title: 'Mes', firstReleaseDate: '1997-05' }),
    ];
    expect(sortByReleaseDate(input, 'asc').map((g) => g.title)).toStrictEqual([
      'Año',
      'Mes',
      'Día',
    ]);
    expect(sortByReleaseDate(input, 'desc').map((g) => g.title)).toStrictEqual([
      'Día',
      'Mes',
      'Año',
    ]);
  });

  it('resuelve los empates de fecha por título en español', () => {
    const sorted = sortByReleaseDate([
      group({ title: 'Zeta', firstReleaseDate: '2010' }),
      group({ title: 'Álbum', firstReleaseDate: '2010' }),
    ]);
    expect(sorted.map((g) => g.title)).toStrictEqual(['Álbum', 'Zeta']);
  });

  it('deja las fechas vacías, nulas o ausentes al final en cualquier dirección', () => {
    const input = [
      group({ title: 'Sin fecha (null)', firstReleaseDate: null }),
      group({ title: 'Con fecha', firstReleaseDate: '2010' }),
      group({ title: 'Sin fecha (vacía)', firstReleaseDate: '' }),
      group({ title: 'Sin fecha (ausente)', firstReleaseDate: undefined }),
    ];
    expect(sortByReleaseDate(input, 'asc').map((g) => g.title)).toStrictEqual([
      'Con fecha',
      'Sin fecha (ausente)',
      'Sin fecha (null)',
      'Sin fecha (vacía)',
    ]);
    expect(sortByReleaseDate(input, 'desc').map((g) => g.title)).toStrictEqual([
      'Con fecha',
      'Sin fecha (ausente)',
      'Sin fecha (null)',
      'Sin fecha (vacía)',
    ]);
  });

  it('no muta el array original', () => {
    const input = [
      group({ title: 'B', firstReleaseDate: '2001' }),
      group({ title: 'A', firstReleaseDate: '1999' }),
    ];
    sortByReleaseDate(input);
    expect(input.map((g) => g.title)).toStrictEqual(['B', 'A']);
  });
});

describe('groupByCategory', () => {
  it('agrupa por category, ordena cada sección por fecha desc y omite categorías vacías', () => {
    const sections = groupByCategory([
      group({ title: 'Single 1', category: 'single', firstReleaseDate: '2002' }),
      group({ title: 'Álbum 1', category: 'studio', firstReleaseDate: '2000' }),
      group({ title: 'Álbum 2', category: 'studio', firstReleaseDate: '2010' }),
      group({ title: 'En vivo', category: 'live', firstReleaseDate: '2005' }),
    ]);

    expect(sections.map((section) => section.key)).toStrictEqual(['studio', 'single', 'live']);
    expect(sections.map((section) => section.label)).toStrictEqual([
      ALBUM_CATEGORIES.studio.label,
      ALBUM_CATEGORIES.single.label,
      ALBUM_CATEGORIES.live.label,
    ]);
    expect(sections[0].items.map((g) => g.title)).toStrictEqual(['Álbum 2', 'Álbum 1']);
    expect(sections[1].items.map((g) => g.title)).toStrictEqual(['Single 1']);
  });

  it('respeta el orden de UI de todas las categorías', () => {
    const sections = groupByCategory([
      group({ title: 'Otro', category: 'other' }),
      group({ title: 'Recopilación', category: 'compilation' }),
      group({ title: 'Directo', category: 'live' }),
      group({ title: 'Sencillo', category: 'single' }),
      group({ title: 'EP', category: 'ep' }),
      group({ title: 'Álbum', category: 'studio' }),
    ]);

    expect(sections.map((section) => section.key)).toStrictEqual([
      'studio',
      'ep',
      'single',
      'live',
      'compilation',
      'other',
    ]);
  });

  it('manda una categoría desconocida a "other"', () => {
    const sections = groupByCategory([group({ title: 'Raro', category: 'inventada' })]);

    expect(sections).toHaveLength(1);
    expect(sections[0].key).toBe('other');
    expect(sections[0].items.map((g) => g.title)).toStrictEqual(['Raro']);
  });

  it('devuelve un array vacío si no hay release groups', () => {
    expect(groupByCategory([])).toStrictEqual([]);
  });
});

/** Sección mínima para `summarizeSections`: solo `key` e `items` con la longitud indicada. */
const section = (key, count) => ({
  key,
  items: Array.from({ length: count }, (_, index) => ({ title: `${key} ${index + 1}` })),
});

describe('summarizeSections', () => {
  it('resume todas las categorías en el orden recibido', () => {
    const sections = [
      section('studio', 2),
      section('ep', 1),
      section('single', 3),
      section('live', 2),
      section('compilation', 1),
      section('other', 1),
    ];

    expect(summarizeSections(sections)).toBe(
      '2 álbumes · 1 EP · 3 sencillos · 2 en vivo · 1 recopilación · 1 otro',
    );
  });

  it.each([
    ['1 álbum', 'studio', 1],
    ['2 álbumes', 'studio', 2],
    ['1 EP', 'ep', 1],
    ['2 EP', 'ep', 2],
    ['1 sencillo', 'single', 1],
    ['2 sencillos', 'single', 2],
    ['1 en vivo', 'live', 1],
    ['2 en vivo', 'live', 2],
    ['1 recopilación', 'compilation', 1],
    ['2 recopilaciones', 'compilation', 2],
    ['1 otro', 'other', 1],
    ['3 otros', 'other', 3],
  ])('pluraliza %s', (expected, key, count) => {
    expect(summarizeSections([section(key, count)])).toBe(expected);
  });

  it('omite secciones vacías y claves desconocidas', () => {
    const sections = [
      section('studio', 1),
      section('ep', 0),
      section('inventada', 2),
      section('single', 2),
    ];

    expect(summarizeSections(sections)).toBe('1 álbum · 2 sencillos');
  });

  it.each([
    ['array vacío', []],
    ['sin argumento', undefined],
    ['null', null],
    ['no-array', 'no-array'],
  ])('devuelve cadena vacía con %s', (_caso, sections) => {
    expect(summarizeSections(sections)).toBe('');
  });

  it('tolera secciones mal formadas o con items que no son array', () => {
    const sections = [
      null,
      {},
      { key: 'studio' },
      { key: 'studio', items: null },
      { key: 'studio', items: 'abc' },
      section('single', 1),
    ];

    expect(summarizeSections(sections)).toBe('1 sencillo');
  });
});
