import { describe, expect, it } from 'vitest';
import {
  ALBUM_CATEGORIES,
  classifyReleaseGroup,
  groupByCategory,
  sortByReleaseDate,
} from '@/domain/release-group.js';

const group = (overrides = {}) => ({
  title: 'Sin título',
  'first-release-date': '2000-01-01',
  ...overrides,
});

describe('classifyReleaseGroup', () => {
  it('clasifica un álbum primario como álbum de estudio', () => {
    expect(classifyReleaseGroup(group({ 'primary-type': 'Album' }))).toBe('studio');
  });

  it('clasifica EP y Single por su tipo primario', () => {
    expect(classifyReleaseGroup(group({ 'primary-type': 'EP' }))).toBe('ep');
    expect(classifyReleaseGroup(group({ 'primary-type': 'Single' }))).toBe('single');
  });

  it('manda el tipo secundario Live sobre el primario', () => {
    expect(
      classifyReleaseGroup(group({ 'primary-type': 'Album', 'secondary-types': ['Live'] })),
    ).toBe('live');
  });

  it('clasifica como recopilación los álbumes con secundario Compilation', () => {
    expect(
      classifyReleaseGroup(group({ 'primary-type': 'Album', 'secondary-types': ['Compilation'] })),
    ).toBe('compilation');
  });

  it('manda Live sobre Compilation cuando están los dos', () => {
    expect(
      classifyReleaseGroup(
        group({ 'primary-type': 'Album', 'secondary-types': ['Compilation', 'Live'] }),
      ),
    ).toBe('live');
  });

  it('devuelve "other" para tipos desconocidos o ausentes', () => {
    expect(classifyReleaseGroup(group({ 'primary-type': 'Broadcast' }))).toBe('other');
    expect(classifyReleaseGroup(group())).toBe('other');
    expect(classifyReleaseGroup(null)).toBe('other');
  });
});

describe('sortByReleaseDate', () => {
  it('ordena de más reciente a más antiguo por defecto', () => {
    const sorted = sortByReleaseDate([
      group({ title: 'Viejo', 'first-release-date': '1995' }),
      group({ title: 'Nuevo', 'first-release-date': '2020' }),
      group({ title: 'Medio', 'first-release-date': '2007' }),
    ]);
    expect(sorted.map((g) => g.title)).toEqual(['Nuevo', 'Medio', 'Viejo']);
  });

  it('ordena de más antiguo a más reciente en modo asc', () => {
    const sorted = sortByReleaseDate(
      [
        group({ title: 'B', 'first-release-date': '2001' }),
        group({ title: 'A', 'first-release-date': '1999' }),
      ],
      'asc',
    );
    expect(sorted.map((g) => g.title)).toEqual(['A', 'B']);
  });

  it('deja las fechas vacías al final en cualquier dirección', () => {
    const input = [
      group({ title: 'Sin fecha', 'first-release-date': '' }),
      group({ title: 'Con fecha', 'first-release-date': '2010' }),
    ];
    expect(sortByReleaseDate(input, 'asc').map((g) => g.title)).toEqual(['Con fecha', 'Sin fecha']);
    expect(sortByReleaseDate(input, 'desc').map((g) => g.title)).toEqual([
      'Con fecha',
      'Sin fecha',
    ]);
  });

  it('no muta el array original', () => {
    const input = [
      group({ title: 'B', 'first-release-date': '2001' }),
      group({ title: 'A', 'first-release-date': '1999' }),
    ];
    sortByReleaseDate(input);
    expect(input.map((g) => g.title)).toEqual(['B', 'A']);
  });
});

describe('groupByCategory', () => {
  it('agrupa, ordena y omite categorías vacías', () => {
    const sections = groupByCategory([
      group({ title: 'Single 1', 'primary-type': 'Single', 'first-release-date': '2002' }),
      group({ title: 'Álbum 1', 'primary-type': 'Album', 'first-release-date': '2000' }),
      group({ title: 'Álbum 2', 'primary-type': 'Album', 'first-release-date': '2010' }),
      group({
        title: 'En vivo',
        'primary-type': 'Album',
        'secondary-types': ['Live'],
        'first-release-date': '2005',
      }),
    ]);

    expect(sections.map((s) => s.key)).toEqual(['studio', 'single', 'live']);
    expect(sections[0].label).toBe(ALBUM_CATEGORIES.studio.label);
    expect(sections[0].items.map((g) => g.title)).toEqual(['Álbum 2', 'Álbum 1']);
    expect(sections[1].items).toHaveLength(1);
  });

  it('devuelve un array vacío si no hay release groups', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});
