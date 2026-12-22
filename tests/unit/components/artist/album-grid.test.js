// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderAlbumGrid } from '@/components/artist/album-grid.js';

/** Release group de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeReleaseGroup = (overrides = {}) => ({
  mbid: 'mbid-1',
  title: 'OK Computer',
  firstReleaseDate: '1997-05-21',
  category: 'studio',
  coverUrl: 'https://coverartarchive.org/release-group/mbid-1/front-500',
  ...overrides,
});

describe('renderAlbumGrid', () => {
  it('devuelve ul.album-grid con un li.album-grid__item y una tarjeta por lanzamiento', () => {
    const node = renderAlbumGrid({
      items: [
        makeReleaseGroup({ mbid: 'mbid-1', title: 'OK Computer' }),
        makeReleaseGroup({ mbid: 'mbid-2', title: 'Kid A' }),
        makeReleaseGroup({ mbid: 'mbid-3', title: 'In Rainbows' }),
      ],
    });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('UL');
    expect(node.classList.contains('album-grid')).toBe(true);

    const items = [...node.children];
    expect(items).toHaveLength(3);
    expect(items.every((item) => item.tagName === 'LI')).toBe(true);
    expect(items.every((item) => item.classList.contains('album-grid__item'))).toBe(true);
    expect(
      items.map((item) => item.querySelector('a.album-card')?.getAttribute('href')),
    ).toStrictEqual(['#/album/mbid-1', '#/album/mbid-2', '#/album/mbid-3']);
  });

  it('devuelve una rejilla vacía si items está vacío o no es un array', () => {
    for (const options of [{ items: [] }, {}, { items: null }, { items: 'abc' }]) {
      const node = renderAlbumGrid(options);

      expect(node.tagName).toBe('UL');
      expect(node.classList.contains('album-grid')).toBe(true);
      expect(node.children).toHaveLength(0);
    }
  });

  it('conserva la portada, el título y el año de cada tarjeta', () => {
    const items = [
      makeReleaseGroup({
        mbid: 'mbid-1',
        title: 'OK Computer',
        firstReleaseDate: '1997-05-21',
        coverUrl: 'https://coverartarchive.org/release-group/mbid-1/front-500',
      }),
      makeReleaseGroup({
        mbid: 'mbid-2',
        title: 'Kid A',
        firstReleaseDate: '2000',
        coverUrl: 'https://coverartarchive.org/release-group/mbid-2/front-500',
      }),
    ];
    const node = renderAlbumGrid({ items });

    expect(
      [...node.querySelectorAll('.album-card__title')].map((title) => title.textContent),
    ).toStrictEqual(['OK Computer', 'Kid A']);
    expect(
      [...node.querySelectorAll('.album-card__year')].map((year) => year.textContent),
    ).toStrictEqual(['1997', '2000']);
    expect(
      [...node.querySelectorAll('.album-card__cover')].map((img) => img.getAttribute('src')),
    ).toStrictEqual([items[0].coverUrl, items[1].coverUrl]);
  });
});
