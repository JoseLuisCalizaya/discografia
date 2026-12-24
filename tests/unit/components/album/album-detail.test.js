// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderAlbumDetail } from '@/components/album/album-detail.js';

/** Álbum de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeAlbum = (overrides = {}) => ({
  mbid: 'rg-1',
  title: 'OK Computer',
  artist: { mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711', name: 'Radiohead' },
  releaseDate: '1997-05-21',
  type: 'Album',
  label: 'Parlophone',
  coverUrl: 'https://coverartarchive.org/release-group/rg-1/front-1200',
  tracks: [],
  ...overrides,
});

/** Texto de un nodo interno (o `null` si no existe). */
const textOf = (node, selector) => node.querySelector(selector)?.textContent ?? null;

describe('renderAlbumDetail', () => {
  it('devuelve header.album-detail con portada 1200, h1#album-title, artista y meta', () => {
    const node = renderAlbumDetail({ album: makeAlbum() });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('HEADER');
    expect(node.classList.contains('album-detail')).toBe(true);

    const img = node.querySelector('.album-detail__cover-wrap img.album-detail__cover');
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe(
      'https://coverartarchive.org/release-group/rg-1/front-1200',
    );
    expect(img.getAttribute('alt')).toBe('Portada de OK Computer');
    expect(img.getAttribute('loading')).toBe('eager');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('1200');
    expect(img.getAttribute('height')).toBe('1200');

    const heading = node.querySelector('.album-detail__info h1');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('album-title');
    expect(heading.classList.contains('album-detail__title')).toBe(true);
    expect(heading.textContent).toBe('OK Computer');

    const artist = node.querySelector('.album-detail__artist');
    expect(artist.tagName).toBe('A');
    expect(artist.textContent).toBe('Radiohead');
    expect(artist.getAttribute('href')).toBe('#/artist/a74b1b7f-71a5-4011-9441-d0b5e4122711');

    expect(textOf(node, '.album-detail__meta')).toBe('21 may 1997 · Álbum · Parlophone');
  });

  it('enlaza al artista con el MBID codificado y usa span si no hay MBID', () => {
    const encoded = renderAlbumDetail({
      album: makeAlbum({ artist: { mbid: 'a/b con espacio', name: 'Radiohead' } }),
    });
    expect(encoded.querySelector('a.album-detail__artist').getAttribute('href')).toBe(
      '#/artist/a%2Fb%20con%20espacio',
    );

    for (const mbid of [null, '', '   ']) {
      const node = renderAlbumDetail({
        album: makeAlbum({ artist: { mbid, name: 'Anónimo' } }),
      });
      const artist = node.querySelector('.album-detail__artist');
      expect(artist.tagName).toBe('SPAN');
      expect(artist.hasAttribute('href')).toBe(false);
      expect(artist.textContent).toBe('Anónimo');
    }
  });

  it('compone la meta con fecha, tipo traducido y sello, omitiendo las partes ausentes', () => {
    const yearOnly = renderAlbumDetail({
      album: makeAlbum({ releaseDate: '1997', type: null, label: '  ' }),
    });
    expect(textOf(yearOnly, '.album-detail__meta')).toBe('1997');

    const single = renderAlbumDetail({
      album: makeAlbum({ type: 'Single', label: null }),
    });
    expect(textOf(single, '.album-detail__meta')).toBe('21 may 1997 · Sencillo');

    const noDate = renderAlbumDetail({
      album: makeAlbum({ releaseDate: null }),
    });
    expect(textOf(noDate, '.album-detail__meta')).toBe('Fecha desconocida · Álbum · Parlophone');

    const unknownType = renderAlbumDetail({
      album: makeAlbum({ releaseDate: null, type: 'Remix', label: null }),
    });
    expect(textOf(unknownType, '.album-detail__meta')).toBe('Fecha desconocida · Remix');
  });

  it('añade el número de pistas y la duración total conocida a la meta', () => {
    const node = renderAlbumDetail({
      album: makeAlbum({
        tracks: [
          { position: 1, discNumber: 1, title: 'A', durationSeconds: 200 },
          { position: 2, discNumber: 1, title: 'B', durationSeconds: 180 },
          { position: 3, discNumber: 1, title: 'C', durationSeconds: null },
        ],
      }),
    });

    expect(textOf(node, '.album-detail__meta')).toBe(
      '21 may 1997 · Álbum · 3 pistas · 6 min · Parlophone',
    );

    const noKnownDurations = renderAlbumDetail({
      album: makeAlbum({
        label: null,
        tracks: [
          { position: 1, discNumber: 1, title: 'A', durationSeconds: null },
          { position: 2, discNumber: 1, title: 'B', durationSeconds: '200' },
        ],
      }),
    });
    expect(textOf(noKnownDurations, '.album-detail__meta')).toBe('21 may 1997 · Álbum · 2 pistas');

    const noTracks = renderAlbumDetail({ album: makeAlbum({ tracks: [] }) });
    expect(textOf(noTracks, '.album-detail__meta')).toBe('21 may 1997 · Álbum · Parlophone');
  });

  it('sustituye la portada por el placeholder si falla la carga', () => {
    const node = renderAlbumDetail({ album: makeAlbum() });
    const img = node.querySelector('img');
    expect(img).not.toBeNull();

    img.dispatchEvent(new Event('error'));

    expect(node.querySelector('img')).toBeNull();
    const placeholder = node.querySelector('.album-detail__placeholder');
    expect(placeholder).not.toBeNull();
    expect(placeholder.getAttribute('aria-hidden')).toBe('true');
    expect(placeholder.textContent).toBe('O');
    expect(textOf(node, '#album-title')).toBe('OK Computer');
    expect(textOf(node, '.album-detail__meta')).toBe('21 may 1997 · Álbum · Parlophone');
  });

  it('muestra el placeholder directamente si no hay coverUrl', () => {
    for (const coverUrl of ['', '   ', null, undefined]) {
      const node = renderAlbumDetail({ album: makeAlbum({ coverUrl }) });

      expect(node.querySelector('img')).toBeNull();
      const placeholder = node.querySelector('.album-detail__placeholder');
      expect(placeholder).not.toBeNull();
      expect(placeholder.getAttribute('aria-hidden')).toBe('true');
      expect(placeholder.textContent).toBe('O');
    }
  });

  it('mantiene coherentes el alt y el monograma cuando el título está vacío', () => {
    const withCover = renderAlbumDetail({ album: makeAlbum({ title: '' }) });
    expect(textOf(withCover, '#album-title')).toBe('Sin título');
    expect(withCover.querySelector('img').getAttribute('alt')).toBe('Portada de Sin título');

    const spacedTitle = renderAlbumDetail({ album: makeAlbum({ title: '   ', coverUrl: '' }) });
    expect(textOf(spacedTitle, '#album-title')).toBe('Sin título');
    expect(textOf(spacedTitle, '.album-detail__placeholder')).toBe('?');

    const emoji = renderAlbumDetail({
      album: makeAlbum({ title: '🎸 Álbum', coverUrl: '' }),
    });
    expect(textOf(emoji, '#album-title')).toBe('🎸 Álbum');
    expect(textOf(emoji, '.album-detail__placeholder')).toBe('🎸');
  });

  it('inserta los textos como texto y no como HTML', () => {
    const node = renderAlbumDetail({
      album: makeAlbum({
        title: '<b>X</b>',
        artist: { mbid: 'a-1', name: '<i>Y</i>' },
        label: '<script>alert(1)</script>',
      }),
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('i')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textOf(node, '#album-title')).toBe('<b>X</b>');
    expect(textOf(node, '.album-detail__artist')).toBe('<i>Y</i>');
    expect(textOf(node, '.album-detail__meta')).toBe(
      '21 may 1997 · Álbum · <script>alert(1)</script>',
    );
    expect(node.querySelector('img').getAttribute('alt')).toBe('Portada de <b>X</b>');
  });

  it('tolera un álbum vacío, null o ausente sin lanzar', () => {
    for (const options of [{}, { album: null }, { album: {} }, { album: { artist: {} } }]) {
      const node = renderAlbumDetail(options);

      expect(node.tagName).toBe('HEADER');
      expect(textOf(node, 'h1#album-title')).toBe('Sin título');
      const artist = node.querySelector('.album-detail__artist');
      expect(artist.tagName).toBe('SPAN');
      expect(artist.textContent).toBe('Artista desconocido');
      expect(textOf(node, '.album-detail__meta')).toBe('Fecha desconocida');
      expect(node.querySelector('img')).toBeNull();
      expect(textOf(node, '.album-detail__placeholder')).toBe('?');
    }

    expect(renderAlbumDetail().tagName).toBe('HEADER');
  });
});
