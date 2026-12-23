import { describe, expect, it } from 'vitest';
import { mapItunesPreviews } from '@/services/itunes/mappers.js';
import itunesSearchFixture from '../../fixtures/itunes-search-songs.json';

describe('mapItunesPreviews', () => {
  it('mapea el fixture completo y descarta las entradas sin preview, sin tienda o nulas', () => {
    const previews = mapItunesPreviews(itunesSearchFixture.results);

    expect(previews).toBeInstanceOf(Map);
    expect([...previews.keys()]).toStrictEqual(['airbag', 'paranoid android', 'cancion demo']);
    expect(previews.get('airbag')).toStrictEqual({
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview/airbag.m4a',
      storeUrl: 'https://music.apple.com/es/album/ok-computer/123456789?i=1',
    });
    expect(previews.get('paranoid android')).toStrictEqual({
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview/paranoid-android.m4a',
      storeUrl: 'https://music.apple.com/es/album/ok-computer/123456789?i=2',
    });
    expect(previews.get('cancion demo')).toStrictEqual({
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview/cancion.m4a',
      storeUrl: 'https://music.apple.com/es/album/ok-computer/123456789?i=3',
    });
    expect(previews.has('sin preview')).toBe(false);
    expect(previews.has('sin tienda')).toBe(false);
  });

  it('normaliza la clave y recorta las URLs', () => {
    const previews = mapItunesPreviews([
      {
        trackName: '  ÁLBUM—Uno  ',
        previewUrl: '  https://p/1.m4a  ',
        trackViewUrl: '  https://s/1  ',
      },
    ]);

    expect([...previews.keys()]).toStrictEqual(['album uno']);
    expect(previews.get('album uno')).toStrictEqual({
      previewUrl: 'https://p/1.m4a',
      storeUrl: 'https://s/1',
    });
  });

  it('descarta entradas no-objeto, sin preview, sin tienda o sin título válido', () => {
    const previews = mapItunesPreviews([
      null,
      'texto',
      [],
      { previewUrl: '', trackViewUrl: 'https://s/1' },
      { previewUrl: '   ', trackViewUrl: 'https://s/1' },
      { previewUrl: 'https://p/1', trackViewUrl: '   ' },
      { previewUrl: 'https://p/1', trackViewUrl: '' },
      { trackName: '   ', previewUrl: 'https://p/1', trackViewUrl: 'https://s/1' },
      { trackName: 42, previewUrl: 'https://p/1', trackViewUrl: 'https://s/1' },
      {},
      { trackName: 'Válida', previewUrl: 'https://p/ok', trackViewUrl: 'https://s/ok' },
    ]);

    expect(previews.size).toBe(1);
    expect(previews.get('valida')).toStrictEqual({
      previewUrl: 'https://p/ok',
      storeUrl: 'https://s/ok',
    });
  });

  it('si dos resultados normalizan a la misma clave, gana el primero', () => {
    const previews = mapItunesPreviews([
      { trackName: 'Airbag', previewUrl: 'https://p/1', trackViewUrl: 'https://s/1' },
      { trackName: '  airbag  ', previewUrl: 'https://p/2', trackViewUrl: 'https://s/2' },
    ]);

    expect(previews.size).toBe(1);
    expect(previews.get('airbag')).toStrictEqual({
      previewUrl: 'https://p/1',
      storeUrl: 'https://s/1',
    });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['un objeto', {}],
    ['un string', 'texto'],
    ['un número', 42],
  ])('lanza TypeError si rawResults es %s', (_caso, rawResults) => {
    expect(() => mapItunesPreviews(rawResults)).toThrow(TypeError);
    expect(() => mapItunesPreviews(rawResults)).toThrow(
      'mapItunesPreviews: se esperaba un array de resultados de iTunes',
    );
  });

  it('devuelve un Map vacío con un array vacío', () => {
    const previews = mapItunesPreviews([]);

    expect(previews).toBeInstanceOf(Map);
    expect(previews.size).toBe(0);
  });

  it('no muta los resultados crudos y cada valor solo tiene previewUrl y storeUrl', () => {
    const raw = structuredClone(itunesSearchFixture.results);
    const before = structuredClone(raw);

    const previews = mapItunesPreviews(raw);

    expect(raw).toStrictEqual(before);
    for (const value of previews.values()) {
      expect(Object.keys(value).sort()).toStrictEqual(['previewUrl', 'storeUrl']);
    }
  });
});
