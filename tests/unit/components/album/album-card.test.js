// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderAlbumCard } from '@/components/album/album-card.js';

/** Release group de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeReleaseGroup = (overrides = {}) => ({
  mbid: 'mbid-1',
  title: 'OK Computer',
  firstReleaseDate: '1997-05-21',
  category: 'studio',
  coverUrl: 'https://coverartarchive.org/release-group/mbid-1/front-500',
  ...overrides,
});

/** Texto de un nodo interno (o `null` si no existe). */
const textOf = (node, selector) => node.querySelector(selector)?.textContent ?? null;

describe('renderAlbumCard', () => {
  it('enlaza a #/album/<mbid> y pinta portada, título y año', () => {
    const releaseGroup = makeReleaseGroup();
    const node = renderAlbumCard({ releaseGroup });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('A');
    expect(node.classList.contains('album-card')).toBe(true);
    expect(node.getAttribute('href')).toBe('#/album/mbid-1');

    const img = node.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.classList.contains('album-card__cover')).toBe(true);
    expect(img.getAttribute('src')).toBe(releaseGroup.coverUrl);
    expect(img.getAttribute('alt')).toBe('Portada de OK Computer');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('500');
    expect(img.getAttribute('height')).toBe('500');

    expect(textOf(node, '.album-card__title')).toBe('OK Computer');
    expect(textOf(node, '.album-card__year')).toBe('1997');

    const encoded = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ mbid: 'mbid/con espacio' }),
    });
    expect(encoded.getAttribute('href')).toBe('#/album/mbid%2Fcon%20espacio');
  });

  it('extrae el año de fechas parciales y muestra "Año desconocido" si falta', () => {
    const month = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ firstReleaseDate: '1997-05' }),
    });
    expect(textOf(month, '.album-card__year')).toBe('1997');

    const withoutDate = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ firstReleaseDate: null }),
    });
    expect(textOf(withoutDate, '.album-card__year')).toBe('Año desconocido');
  });

  it('sustituye la imagen por el placeholder si falla la carga', () => {
    const node = renderAlbumCard({ releaseGroup: makeReleaseGroup({ title: 'OK Computer' }) });
    const img = node.querySelector('img');
    expect(img).not.toBeNull();

    img.dispatchEvent(new Event('error'));

    expect(node.querySelector('img')).toBeNull();
    const placeholder = node.querySelector('.album-card__placeholder');
    expect(placeholder).not.toBeNull();
    expect(placeholder.tagName).toBe('SPAN');
    expect(placeholder.getAttribute('aria-hidden')).toBe('true');
    expect(placeholder.textContent).toBe('O');
    expect(textOf(node, '.album-card__title')).toBe('OK Computer');
  });

  it('muestra el placeholder directamente si no hay coverUrl', () => {
    for (const coverUrl of ['', '   ', null, undefined]) {
      const node = renderAlbumCard({ releaseGroup: makeReleaseGroup({ coverUrl }) });

      expect(node.querySelector('img')).toBeNull();
      const placeholder = node.querySelector('.album-card__placeholder');
      expect(placeholder).not.toBeNull();
      expect(placeholder.getAttribute('aria-hidden')).toBe('true');
      expect(placeholder.textContent).toBe('O');
    }
  });

  it('usa el primer carácter Unicode del título como monograma y "?" si no hay título', () => {
    const emoji = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ title: '🎸 Álbum', coverUrl: '' }),
    });
    expect(emoji.querySelector('.album-card__placeholder').textContent).toBe('🎸');
    expect(textOf(emoji, '.album-card__title')).toBe('🎸 Álbum');

    const empty = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ title: '', coverUrl: '' }),
    });
    expect(empty.querySelector('.album-card__placeholder').textContent).toBe('?');
    expect(textOf(empty, '.album-card__title')).toBe('Sin título');
  });

  it('inserta el título como texto y lo escapa también en el alt de la portada', () => {
    const withCover = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ title: '<b>X</b>' }),
    });
    expect(withCover.querySelector('b')).toBeNull();
    expect(textOf(withCover, '.album-card__title')).toBe('<b>X</b>');
    expect(withCover.querySelector('img').getAttribute('alt')).toBe('Portada de <b>X</b>');

    const withoutCover = renderAlbumCard({
      releaseGroup: makeReleaseGroup({ title: '<b>X</b>', coverUrl: '' }),
    });
    expect(withoutCover.querySelector('b')).toBeNull();
    expect(withoutCover.querySelector('.album-card__placeholder').textContent).toBe('<');
  });

  it('tolera un release group vacío o ausente sin lanzar errores', () => {
    for (const node of [
      renderAlbumCard(),
      renderAlbumCard({}),
      renderAlbumCard({ releaseGroup: null }),
    ]) {
      expect(node.getAttribute('href')).toBe('#/album/');
      expect(textOf(node, '.album-card__title')).toBe('Sin título');
      expect(textOf(node, '.album-card__year')).toBe('Año desconocido');
      expect(node.querySelector('img')).toBeNull();
      expect(node.querySelector('.album-card__placeholder').textContent).toBe('?');
    }
  });
});
