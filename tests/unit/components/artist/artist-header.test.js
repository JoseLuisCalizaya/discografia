// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderArtistHeader } from '@/components/artist/artist-header.js';

/** Artista de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeArtist = (overrides = {}) => ({
  mbid: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: null,
  lifeSpan: { begin: '1985', end: null, ended: false },
  imageUrl: null,
  ...overrides,
});

/** Texto de un nodo interno (o `null` si no existe). */
const textOf = (node, selector) => node.querySelector(selector)?.textContent ?? null;

describe('renderArtistHeader', () => {
  it('devuelve header.artist-header con h1#artist-title y el nombre del artista', () => {
    const node = renderArtistHeader({ artist: makeArtist() });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('HEADER');
    expect(node.classList.contains('artist-header')).toBe(true);

    const heading = node.querySelector('h1');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('artist-title');
    expect(heading.classList.contains('artist-header__name')).toBe(true);
    expect(heading.textContent).toBe('Radiohead');
  });

  it('muestra la desambiguación solo cuando existe', () => {
    const withoutNote = renderArtistHeader({ artist: makeArtist() });
    expect(withoutNote.querySelector('.artist-header__disambiguation')).toBeNull();

    const withNote = renderArtistHeader({ artist: makeArtist({ disambiguation: 'tribute band' }) });
    const note = withNote.querySelector('.artist-header__disambiguation');
    expect(note).not.toBeNull();
    expect(note.tagName).toBe('P');
    expect(note.textContent).toBe('tribute band');
  });

  it('pinta la línea de metadatos y la omite si no queda ninguna parte', () => {
    const full = renderArtistHeader({ artist: makeArtist() });
    expect(textOf(full, '.artist-header__meta')).toBe('Grupo · Reino Unido · 1985–presente');

    const minimal = renderArtistHeader({
      artist: makeArtist({
        name: 'Mínimo',
        type: null,
        country: null,
        disambiguation: null,
        lifeSpan: { begin: null, end: null, ended: false },
      }),
    });
    expect(minimal.querySelector('.artist-header__meta')).toBeNull();
    expect(textOf(minimal, '#artist-title')).toBe('Mínimo');
  });

  it('muestra el resumen solo si tiene texto', () => {
    const withSummary = renderArtistHeader({
      artist: makeArtist(),
      summary: '2 álbumes · 1 EP',
    });
    expect(textOf(withSummary, '.artist-header__summary')).toBe('2 álbumes · 1 EP');

    for (const summary of ['', '   ', undefined]) {
      const node = renderArtistHeader({ artist: makeArtist(), summary });
      expect(node.querySelector('.artist-header__summary')).toBeNull();
    }
  });

  it('tolera un artista vacío, ausente o con nombre en blanco', () => {
    for (const options of [{ artist: {} }, {}, { artist: null }, { artist: { name: '   ' } }]) {
      const node = renderArtistHeader(options);
      expect(textOf(node, '#artist-title')).toBe('Artista desconocido');
      expect(node.querySelector('.artist-header__disambiguation')).toBeNull();
      expect(node.querySelector('.artist-header__meta')).toBeNull();
    }
  });

  it('muestra un avatar con monograma decorativo cuando no hay foto', () => {
    const node = renderArtistHeader({ artist: makeArtist() });
    const avatar = node.querySelector('.artist-header__avatar');
    const monogram = avatar.querySelector('.artist-header__monogram');

    expect(avatar).not.toBeNull();
    expect(monogram).not.toBeNull();
    expect(monogram.textContent).toBe('R');
    expect(monogram.getAttribute('aria-hidden')).toBe('true');
    expect(avatar.querySelector('img')).toBeNull();
  });

  it('muestra la foto https del artista y cae al monograma si falla la carga', () => {
    const url = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg/small';
    const node = renderArtistHeader({
      artist: makeArtist({ name: '  Ángeles  ', imageUrl: `  ${url}  ` }),
    });
    const avatar = node.querySelector('.artist-header__avatar');
    const image = avatar.querySelector('img.artist-header__image');

    expect(image).not.toBeNull();
    expect(image.getAttribute('src')).toBe(url);
    expect(image.getAttribute('alt')).toBe('Foto de Ángeles');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('decoding')).toBe('async');

    image.dispatchEvent(new Event('error'));

    expect(avatar.querySelector('img')).toBeNull();
    expect(avatar.querySelector('.artist-header__monogram').textContent).toBe('Á');
  });

  it.each([
    ['vacía', ''],
    ['solo espacios', '   '],
    ['http', 'http://example.test/foto.jpg'],
    ['javascript', 'javascript:alert(1)'],
    ['data', 'data:image/png;base64,AAAA'],
  ])('ignora una imageUrl no válida (%s) y mantiene el monograma', (_caso, imageUrl) => {
    const node = renderArtistHeader({ artist: makeArtist({ imageUrl }) });

    expect(node.querySelector('.artist-header__image')).toBeNull();
    expect(node.querySelector('.artist-header__monogram').textContent).toBe('R');
  });

  it('usa la inicial del nombre de respaldo como monograma si el nombre queda vacío', () => {
    const node = renderArtistHeader({ artist: makeArtist({ name: '   ' }) });

    expect(node.querySelector('#artist-title').textContent).toBe('Artista desconocido');
    expect(node.querySelector('.artist-header__monogram').textContent).toBe('A');
  });

  it('inserta nombre, desambiguación y resumen como texto y no como HTML', () => {
    const node = renderArtistHeader({
      artist: makeArtist({
        name: '<b>Radiohead</b>',
        disambiguation: '<img src="x" onerror="alert(1)">',
      }),
      summary: '<script>alert(1)</script>',
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textOf(node, '#artist-title')).toBe('<b>Radiohead</b>');
    expect(textOf(node, '.artist-header__disambiguation')).toBe('<img src="x" onerror="alert(1)">');
    expect(textOf(node, '.artist-header__summary')).toBe('<script>alert(1)</script>');
  });
});
