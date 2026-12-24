import { describe, expect, it } from 'vitest';
import { mapArtistImage } from '@/services/theaudiodb/mappers.js';

const ARTIST_MBID = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';
const THUMB_URL = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg';

/** Ficha cruda mínima de TheAudioDB; `overrides` añade o sustituye campos. */
const makeRaw = (overrides = {}) => ({
  strArtist: 'Radiohead',
  strMusicBrainzID: ARTIST_MBID,
  strArtistThumb: THUMB_URL,
  ...overrides,
});

describe('mapArtistImage', () => {
  it('devuelve la URL https del thumb en tamaño /small y recorta espacios', () => {
    const url = mapArtistImage(makeRaw({ strArtistThumb: `  ${THUMB_URL}  ` }), ARTIST_MBID);

    expect(url).toBe(`${THUMB_URL}/small`);
  });

  it('no duplica /small si la URL ya lo incluye', () => {
    const url = mapArtistImage(makeRaw({ strArtistThumb: `${THUMB_URL}/small` }), ARTIST_MBID);

    expect(url).toBe(`${THUMB_URL}/small`);
  });

  it('acepta la ficha sin MBID esperado o coincidencia sin distinguir mayúsculas', () => {
    expect(mapArtistImage(makeRaw())).toBe(`${THUMB_URL}/small`);
    expect(
      mapArtistImage(makeRaw({ strMusicBrainzID: ARTIST_MBID.toUpperCase() }), ARTIST_MBID),
    ).toBe(`${THUMB_URL}/small`);
    expect(mapArtistImage(makeRaw({ strMusicBrainzID: null }), ARTIST_MBID)).toBe(
      `${THUMB_URL}/small`,
    );
  });

  it('descarta la imagen si el MBID devuelto no coincide con el consultado', () => {
    const url = mapArtistImage(
      makeRaw({ strMusicBrainzID: '00000000-0000-0000-0000-000000000000' }),
      ARTIST_MBID,
    );

    expect(url).toBeNull();
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['string', 'texto'],
    ['número', 42],
    ['array', []],
    ['objeto vacío', {}],
    ['thumb null', makeRaw({ strArtistThumb: null })],
    ['thumb vacío', makeRaw({ strArtistThumb: '   ' })],
    ['thumb no string', makeRaw({ strArtistThumb: 42 })],
    ['thumb http', makeRaw({ strArtistThumb: 'http://r2.theaudiodb.com/x.jpg' })],
    ['thumb javascript', makeRaw({ strArtistThumb: 'javascript:alert(1)' })],
    ['thumb data', makeRaw({ strArtistThumb: 'data:image/png;base64,AAAA' })],
    ['thumb relativa', makeRaw({ strArtistThumb: '/images/x.jpg' })],
  ])('devuelve null con %s', (_caso, raw) => {
    expect(mapArtistImage(raw, ARTIST_MBID)).toBeNull();
  });

  it('no muta la ficha cruda', () => {
    const raw = makeRaw();
    const before = structuredClone(raw);

    mapArtistImage(raw, ARTIST_MBID);

    expect(raw).toStrictEqual(before);
  });
});
