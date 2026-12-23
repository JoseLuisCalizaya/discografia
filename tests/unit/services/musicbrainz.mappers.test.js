import { describe, expect, it, vi } from 'vitest';
import { createMusicBrainzClient } from '@/services/musicbrainz/client.js';
import {
  mapAlbumDetail,
  mapArtist,
  mapReleaseGroup,
  selectRelease,
} from '@/services/musicbrainz/mappers.js';
import artistsResponse from '../../fixtures/musicbrainz-artists.json';
import releaseGroupDetailResponse from '../../fixtures/musicbrainz-release-group.json';
import releaseGroupsResponse from '../../fixtures/musicbrainz-release-groups.json';
import releaseFixture from '../../fixtures/musicbrainz-release.json';

/**
 * Fixture: respuesta de `/artist?query=radiohead&fmt=json` adaptada y recortada
 * (21-dic-2026). Las entradas 3 y 4 son casos sintéticos de robustez (sin
 * `disambiguation`, sin `country`/`type` o sin `life-span`).
 */

/** Artista crudo mínimo; `overrides` añade o sustituye campos. Lo reutilizan 2.4 y 2.5. */
const rawArtist = (overrides = {}) => ({ id: 'mbid-1', name: 'Artista', ...overrides });

/** Claves del modelo `Artist`, en orden alfabético. */
const ARTIST_KEYS = ['country', 'disambiguation', 'imageUrl', 'lifeSpan', 'mbid', 'name', 'type'];

describe('mapArtist › fixture', () => {
  const [fullArtist, homonym, withoutOptional, minimalArtist] = artistsResponse.artists;

  it('el fixture contiene 4 artistas', () => {
    expect(artistsResponse.artists).toHaveLength(4);
  });

  it('mapea el artista completo del fixture (entrada 1)', () => {
    expect(mapArtist(fullArtist)).toStrictEqual({
      mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711',
      name: 'Radiohead',
      country: 'GB',
      type: 'Group',
      disambiguation: null,
      lifeSpan: { begin: '1985', end: null, ended: false },
      imageUrl: null,
    });
  });

  it('mapea el homónimo con desambiguación (entrada 2)', () => {
    expect(mapArtist(homonym)).toStrictEqual({
      mbid: '5c2e5a1b-8f7c-4f43-9f7e-2f1d3c4b5a69',
      name: 'Radiohead',
      country: 'US',
      type: 'Group',
      disambiguation: 'tribute band',
      lifeSpan: { begin: '2000', end: '2010', ended: true },
      imageUrl: null,
    });
  });

  it('mapea el artista sin country, type ni disambiguation (entrada 3)', () => {
    expect(mapArtist(withoutOptional)).toStrictEqual({
      mbid: 'b1f0a2c3-4d5e-4f60-8a7b-9c0d1e2f3a4b',
      name: 'Radiohead',
      country: null,
      type: null,
      disambiguation: null,
      lifeSpan: { begin: null, end: null, ended: false },
      imageUrl: null,
    });
  });

  it('mapea el artista mínimo sin life-span (entrada 4)', () => {
    expect(mapArtist(minimalArtist)).toStrictEqual({
      mbid: 'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70',
      name: 'Radiohead Tribute',
      country: null,
      type: null,
      disambiguation: null,
      lifeSpan: { begin: null, end: null, ended: false },
      imageUrl: null,
    });
  });

  it('devuelve exactamente las claves del modelo Artist y descarta los campos extra de la API', () => {
    for (const raw of artistsResponse.artists) {
      expect(Object.keys(mapArtist(raw)).sort()).toStrictEqual(ARTIST_KEYS);
    }

    const mapped = mapArtist(fullArtist);
    expect(mapped).not.toHaveProperty('sort-name');
    expect(mapped).not.toHaveProperty('type-id');
    expect(mapped).not.toHaveProperty('area');
    expect(mapped).not.toHaveProperty('score');
  });

  it('recorta el nombre e ignora el imageUrl del crudo', () => {
    const mapped = mapArtist(
      rawArtist({ name: '  Radiohead  ', imageUrl: 'https://example.test/foto.jpg' }),
    );

    expect(mapped.name).toBe('Radiohead');
    expect(mapped.imageUrl).toBeNull();
    // Si el mapper hiciera spread de raw, aparecerían claves extra (p. ej. `id`).
    expect(Object.keys(mapped).sort()).toStrictEqual(ARTIST_KEYS);
  });
});

describe('mapArtist › lifeSpan y campos opcionales', () => {
  it.each([
    ['sin la propiedad life-span', {}, { begin: null, end: null, ended: false }],
    ['null', { 'life-span': null }, { begin: null, end: null, ended: false }],
    ['objeto vacío', { 'life-span': {} }, { begin: null, end: null, ended: false }],
    ['un string (no-objeto)', { 'life-span': '1985' }, { begin: null, end: null, ended: false }],
    ['un array', { 'life-span': [] }, { begin: null, end: null, ended: false }],
    [
      'begin sin ended',
      { 'life-span': { begin: '1985' } },
      { begin: '1985', end: null, ended: false },
    ],
    [
      'ended null',
      { 'life-span': { begin: '1985', ended: null } },
      { begin: '1985', end: null, ended: false },
    ],
    [
      'ended false',
      { 'life-span': { begin: '1985', ended: false } },
      { begin: '1985', end: null, ended: false },
    ],
    [
      'ended true con end',
      { 'life-span': { begin: '2000', end: '2010', ended: true } },
      { begin: '2000', end: '2010', ended: true },
    ],
    [
      'begin y end vacíos',
      { 'life-span': { begin: '', end: '', ended: false } },
      { begin: null, end: null, ended: false },
    ],
    [
      'espacios alrededor',
      { 'life-span': { begin: ' 1985 ', end: ' 2010 ', ended: true } },
      { begin: '1985', end: '2010', ended: true },
    ],
    [
      'begin y end en blanco',
      { 'life-span': { begin: '   ', end: '   ', ended: false } },
      { begin: null, end: null, ended: false },
    ],
    [
      'años numéricos',
      { 'life-span': { begin: 1985, end: 2010, ended: true } },
      { begin: null, end: null, ended: true },
    ],
  ])('normaliza life-span cuando es %s', (_caso, overrides, expected) => {
    const { lifeSpan } = mapArtist(rawArtist(overrides));
    expect(lifeSpan).toStrictEqual(expected);
    expect(typeof lifeSpan.ended).toBe('boolean');
  });

  it.each([
    [
      'sin country, type ni disambiguation',
      {},
      { country: null, type: null, disambiguation: null },
    ],
    [
      'null explícito',
      { country: null, type: null, disambiguation: null },
      { country: null, type: null, disambiguation: null },
    ],
    [
      'cadenas vacías',
      { country: '', type: '', disambiguation: '' },
      { country: null, type: null, disambiguation: null },
    ],
    [
      'solo espacios',
      { country: '   ', type: ' ', disambiguation: '\t' },
      { country: null, type: null, disambiguation: null },
    ],
    [
      'valores no-string',
      { country: ['GB'], type: 42, disambiguation: { es: 'x' } },
      { country: null, type: null, disambiguation: null },
    ],
    [
      'texto con espacios',
      { country: ' GB ', type: ' Group ', disambiguation: ' tribute band ' },
      { country: 'GB', type: 'Group', disambiguation: 'tribute band' },
    ],
  ])('normaliza los campos opcionales cuando hay %s', (_caso, overrides, expected) => {
    const artist = mapArtist(rawArtist(overrides));
    expect({
      country: artist.country,
      type: artist.type,
      disambiguation: artist.disambiguation,
    }).toStrictEqual(expected);
  });
});

describe('mapArtist › robustez de entrada', () => {
  const ERROR_MESSAGE = 'mapArtist: se esperaba un objeto de artista de MusicBrainz';

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['un string', 'Radiohead'],
    ['un número', 42],
    ['un booleano', true],
    ['un array', []],
    ['una función', () => {}],
  ])('lanza TypeError con %s', (_caso, input) => {
    expect(() => mapArtist(input)).toThrow(TypeError);
    expect(() => mapArtist(input)).toThrow(ERROR_MESSAGE);
  });

  it('un objeto vacío produce el Artist de fallback', () => {
    expect(mapArtist({})).toStrictEqual({
      mbid: '',
      name: 'Artista desconocido',
      country: null,
      type: null,
      disambiguation: null,
      lifeSpan: { begin: null, end: null, ended: false },
      imageUrl: null,
    });
  });

  it.each([
    ['sin name', { id: 'x' }],
    ['name vacío', { id: 'x', name: '' }],
    ['name solo con espacios', { id: 'x', name: '   ' }],
  ])('usa "Artista desconocido" cuando %s', (_caso, raw) => {
    const mapped = mapArtist(raw);
    expect(mapped.name).toBe('Artista desconocido');
    expect(mapped.mbid).toBe('x');
  });

  it('no muta el objeto raw ni comparte referencias con él', () => {
    const raw = {
      id: 'mbid-1',
      name: 'Radiohead',
      country: 'GB',
      'life-span': { begin: '1985', ended: null },
    };
    const before = structuredClone(raw);

    const mapped = mapArtist(raw);

    expect(raw).toStrictEqual(before);
    expect(mapped).not.toBe(raw);
    expect(mapped.lifeSpan).not.toBe(raw['life-span']);
  });
});

describe('mapArtist › integración con searchArtists', () => {
  it('convierte los artistas crudos del cliente en Artist de dominio', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => artistsResponse,
    }));
    const client = createMusicBrainzClient({
      fetchImpl,
      limiter: { schedule: (task) => task() },
      cache: { get: () => undefined, set: () => undefined },
    });

    const rawArtists = await client.searchArtists('Radiohead');
    const artists = rawArtists.map(mapArtist);

    expect(artists).toHaveLength(4);
    expect(artists.map((artist) => artist.mbid)).toStrictEqual([
      'a74b1b7f-71a5-4011-9441-d0b5e4122711',
      '5c2e5a1b-8f7c-4f43-9f7e-2f1d3c4b5a69',
      'b1f0a2c3-4d5e-4f60-8a7b-9c0d1e2f3a4b',
      'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70',
    ]);
    for (const artist of artists) {
      expect(artist.imageUrl).toBeNull();
      expect(typeof artist.lifeSpan.ended).toBe('boolean');
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toContain('/artist?');
  });
});

describe('mapReleaseGroup › clasificación', () => {
  it.each([
    ['un álbum primario', { 'primary-type': 'Album' }, 'studio'],
    ['un EP primario', { 'primary-type': 'EP' }, 'ep'],
    ['un single primario', { 'primary-type': 'Single' }, 'single'],
    [
      'un álbum con secundario Live',
      { 'primary-type': 'Album', 'secondary-types': ['Live'] },
      'live',
    ],
    [
      'un álbum con secundario Compilation',
      { 'primary-type': 'Album', 'secondary-types': ['Compilation'] },
      'compilation',
    ],
    [
      'Live y Compilation a la vez (gana Live)',
      { 'primary-type': 'Album', 'secondary-types': ['Compilation', 'Live'] },
      'live',
    ],
    [
      'secundarios distintos de Live/Compilation (se ignoran)',
      { 'primary-type': 'Album', 'secondary-types': ['Remix', 'Soundtrack'] },
      'studio',
    ],
    ['un tipo primario desconocido (Broadcast)', { 'primary-type': 'Broadcast' }, 'other'],
    ['sin primary-type', {}, 'other'],
    [
      'mayúsculas y minúsculas indiferentes',
      { 'primary-type': 'album', 'secondary-types': ['LIVE'] },
      'live',
    ],
    ['secondary-types null', { 'primary-type': 'Album', 'secondary-types': null }, 'studio'],
    [
      'espacios alrededor de los tipos',
      { 'primary-type': ' Album ', 'secondary-types': [' Live '] },
      'live',
    ],
    ['espacios alrededor de EP', { 'primary-type': '  EP  ' }, 'ep'],
    ['primary-type solo con espacios', { 'primary-type': '   ' }, 'other'],
  ])('clasifica %s → %s', (_caso, overrides, expected) => {
    expect(mapReleaseGroup(overrides).category).toBe(expected);
  });
});

/** URL de portada esperada para un release group (tamaño 500 de Cover Art Archive). */
const coverUrlFor = (mbid) => `https://coverartarchive.org/release-group/${mbid}/front-500`;

describe('mapReleaseGroup › fixture', () => {
  it('el fixture contiene 8 release groups', () => {
    expect(releaseGroupsResponse['release-groups']).toHaveLength(8);
  });

  it.each([
    [
      0,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000001',
        title: 'OK Computer',
        firstReleaseDate: '1997-05-21',
        category: 'studio',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000001'),
      },
    ],
    [
      1,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000002',
        title: 'Airbag / How Am I Driving?',
        firstReleaseDate: '1998-04-21',
        category: 'ep',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000002'),
      },
    ],
    [
      2,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000003',
        title: 'Creep',
        firstReleaseDate: '1992-09-21',
        category: 'single',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000003'),
      },
    ],
    [
      3,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000004',
        title: 'I Might Be Wrong: Live Recordings',
        firstReleaseDate: '2001-11-12',
        category: 'live',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000004'),
      },
    ],
    [
      4,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000005',
        title: 'Radiohead Box Set',
        firstReleaseDate: '2007-12-10',
        category: 'compilation',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000005'),
      },
    ],
    [
      5,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000006',
        title: 'Live Compilation',
        firstReleaseDate: '2000',
        category: 'live',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000006'),
      },
    ],
    [
      6,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000007',
        title: 'TKOL RMX 1234567',
        firstReleaseDate: '2011-09-21',
        category: 'studio',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000007'),
      },
    ],
    [
      7,
      {
        mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000008',
        title: 'From the Basement',
        firstReleaseDate: null,
        category: 'other',
        coverUrl: coverUrlFor('c0a1b2c3-4d5e-4f60-8a7b-000000000008'),
      },
    ],
  ])('mapea la entrada %i del fixture al ReleaseGroup exacto', (index, expected) => {
    expect(mapReleaseGroup(releaseGroupsResponse['release-groups'][index])).toStrictEqual(expected);
  });

  it('devuelve exactamente las claves del modelo ReleaseGroup y descarta los campos extra de la API', () => {
    const RELEASE_GROUP_KEYS = ['category', 'coverUrl', 'firstReleaseDate', 'mbid', 'title'];

    for (const raw of releaseGroupsResponse['release-groups']) {
      expect(Object.keys(mapReleaseGroup(raw)).sort()).toStrictEqual(RELEASE_GROUP_KEYS);
    }

    const mapped = mapReleaseGroup(releaseGroupsResponse['release-groups'][0]);
    expect(mapped).not.toHaveProperty('score');
    expect(mapped).not.toHaveProperty('primary-type-id');
    expect(mapped).not.toHaveProperty('disambiguation');
    expect(mapped).not.toHaveProperty('artist-credit');
    expect(mapped).not.toHaveProperty('tags');
    expect(mapped).not.toHaveProperty('primary-type');
    expect(mapped).not.toHaveProperty('secondary-types');
    expect(mapped).not.toHaveProperty('first-release-date');
  });

  it('construye coverUrl con getCoverUrl(mbid, 500) y codifica el MBID', () => {
    const mapped = mapReleaseGroup({ id: 'abc/def', title: 'Raro', 'primary-type': 'Album' });

    expect(mapped.coverUrl).toBe('https://coverartarchive.org/release-group/abc%2Fdef/front-500');
  });
});

describe('mapReleaseGroup › robustez', () => {
  const ERROR_MESSAGE = 'mapReleaseGroup: se esperaba un objeto de release group de MusicBrainz';

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['un string', 'texto'],
    ['un número', 42],
    ['un array', []],
  ])('lanza TypeError con %s', (_caso, input) => {
    expect(() => mapReleaseGroup(input)).toThrow(TypeError);
    expect(() => mapReleaseGroup(input)).toThrow(ERROR_MESSAGE);
  });

  it('un objeto vacío produce el ReleaseGroup de fallback con 5 claves', () => {
    const mapped = mapReleaseGroup({});

    expect(mapped).toStrictEqual({
      mbid: '',
      title: 'Sin título',
      firstReleaseDate: null,
      category: 'other',
      coverUrl: '',
    });
    expect(Object.keys(mapped).sort()).toStrictEqual([
      'category',
      'coverUrl',
      'firstReleaseDate',
      'mbid',
      'title',
    ]);
  });

  it.each([
    ['con espacios', '  OK Computer  ', 'OK Computer'],
    ['vacío', '', 'Sin título'],
    ['solo con espacios', '   ', 'Sin título'],
    ['ausente', undefined, 'Sin título'],
  ])('normaliza el título (%s)', (_caso, title, expected) => {
    const raw = { id: 'mbid-1', 'primary-type': 'Album' };
    if (title !== undefined) raw.title = title;

    expect(mapReleaseGroup(raw).title).toBe(expected);
  });

  it('recorta el id y construye coverUrl con el mbid limpio', () => {
    const mapped = mapReleaseGroup({
      id: '  c0a1b2c3-4d5e-4f60-8a7b-000000000001  ',
      title: 'OK Computer',
      'primary-type': 'Album',
    });

    expect(mapped.mbid).toBe('c0a1b2c3-4d5e-4f60-8a7b-000000000001');
    expect(mapped.coverUrl).toBe(
      'https://coverartarchive.org/release-group/c0a1b2c3-4d5e-4f60-8a7b-000000000001/front-500',
    );
  });

  it('ignora secondary-types si no es un array', () => {
    const mapped = mapReleaseGroup({ 'primary-type': 'Album', 'secondary-types': 'Live' });

    expect(mapped.category).toBe('studio');
  });

  it('convierte first-release-date vacío, con espacios o null en null', () => {
    expect(mapReleaseGroup({ 'first-release-date': '' }).firstReleaseDate).toBeNull();
    expect(mapReleaseGroup({ 'first-release-date': '   ' }).firstReleaseDate).toBeNull();
    expect(mapReleaseGroup({ 'first-release-date': null }).firstReleaseDate).toBeNull();
  });

  it('no muta el objeto raw y devuelve un objeto nuevo en cada llamada', () => {
    const raw = {
      id: 'mbid-1',
      title: 'OK Computer',
      'primary-type': 'Album',
      'secondary-types': [],
      'first-release-date': '1997-05-21',
      score: 100,
    };
    const before = structuredClone(raw);

    const first = mapReleaseGroup(raw);
    const second = mapReleaseGroup(raw);

    expect(raw).toStrictEqual(before);
    expect(first).not.toBe(raw);
    expect(second).not.toBe(first);
  });
});

/** Release group crudo mínimo con la lista de releases indicada. */
const rawGroupWithReleases = (releases) => ({ id: 'rg-1', title: 'Álbum', releases });

describe('selectRelease', () => {
  it('en el fixture elige el Official con fecha más antigua e ignora el resto', () => {
    const selected = selectRelease(releaseGroupDetailResponse);

    expect(selected).toBe(releaseGroupDetailResponse.releases[1]);
    expect(selected).toStrictEqual({
      id: 'd0b2c3d4-5e6f-4071-9b8c-000000000002',
      title: 'OK Computer',
      status: 'Official',
      date: '1997-05-21',
      country: 'GB',
    });
  });

  it('prioriza Official (sin distinguir mayúsculas/espacios) y cae a los no oficiales si no hay', () => {
    const raw = rawGroupWithReleases([
      { id: 'bootleg', status: 'Bootleg', date: '1990' },
      { id: 'promo', status: 'Promotion', date: '1991' },
      { id: 'official', status: ' official ', date: '2000' },
    ]);
    expect(selectRelease(raw).id).toBe('official');

    const noOfficial = rawGroupWithReleases([
      { id: 'promo-tarde', status: 'Promotion', date: '2005' },
      { id: 'bootleg-pronto', status: 'Bootleg', date: '1995' },
    ]);
    expect(selectRelease(noOfficial).id).toBe('bootleg-pronto');
  });

  it('ordena fechas parciales lexicográficamente y conserva el orden de la API en empates', () => {
    const raw = rawGroupWithReleases([
      { id: 'dia', status: 'Official', date: '1997-05-21' },
      { id: 'anio', status: 'Official', date: '1997' },
      { id: 'mes', status: 'Official', date: '1997-05' },
    ]);
    expect(selectRelease(raw).id).toBe('anio');

    const tied = rawGroupWithReleases([
      { id: 'primero', status: 'Official', date: '2000-01-01' },
      { id: 'segundo', status: 'Official', date: '2000-01-01' },
    ]);
    expect(selectRelease(tied).id).toBe('primero');
  });

  it('ignora fechas vacías o ausentes y usa el primer candidato si ninguno tiene fecha', () => {
    const mixed = rawGroupWithReleases([
      { id: 'sin-fecha', status: 'Official', date: '   ' },
      { id: 'con-fecha', status: 'Official', date: '1999' },
      { id: 'otra-sin-fecha', status: 'Official', date: null },
    ]);
    expect(selectRelease(mixed).id).toBe('con-fecha');

    const undated = rawGroupWithReleases([
      { id: 'primero', status: 'Official' },
      { id: 'segundo', status: 'Official', date: '' },
    ]);
    expect(selectRelease(undated).id).toBe('primero');
  });

  it('ignora entradas mal formadas y no muta el array original', () => {
    const releases = [
      null,
      'no-es-un-release',
      [],
      { id: '   ', status: 'Official', date: '1990' },
      { status: 'Official', date: '1991' },
      { id: 'valido', status: 'Official', date: '2000' },
    ];
    const raw = rawGroupWithReleases(releases);
    const before = structuredClone(raw);

    const selected = selectRelease(raw);

    expect(selected).toBe(releases[5]);
    expect(raw).toStrictEqual(before);
  });

  it('devuelve null si releases falta o no es un array', () => {
    expect(selectRelease({ id: 'rg-1' })).toBeNull();
    expect(selectRelease({ id: 'rg-1', releases: null })).toBeNull();
    expect(selectRelease({ id: 'rg-1', releases: 'texto' })).toBeNull();
    expect(selectRelease(rawGroupWithReleases([]))).toBeNull();
  });

  it('devuelve null si el release group no es un objeto válido', () => {
    for (const invalid of [null, undefined, [], 'texto', 42]) {
      expect(selectRelease(invalid)).toBeNull();
    }
  });
});

/** Release group crudo mínimo para los tests de `mapAlbumDetail`. */
const rawDetailGroup = (overrides = {}) => ({
  id: 'rg-1',
  title: 'Álbum',
  'primary-type': 'Album',
  'first-release-date': '1990',
  ...overrides,
});

describe('mapAlbumDetail', () => {
  it('mapea el fixture completo: cabecera, sello, portada 1200 y pistas multidisco', () => {
    const mapped = mapAlbumDetail(releaseGroupDetailResponse, releaseFixture);

    expect(mapped).toStrictEqual({
      mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000001',
      title: 'OK Computer',
      artist: {
        mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711',
        name: 'Radiohead',
      },
      releaseDate: '1997-05-21',
      type: 'Album',
      label: 'Parlophone',
      coverUrl:
        'https://coverartarchive.org/release-group/c0a1b2c3-4d5e-4f60-8a7b-000000000001/front-1200',
      tracks: [
        { position: 1, discNumber: 1, title: 'Airbag', durationSeconds: 284 },
        { position: 2, discNumber: 1, title: 'Paranoid Android', durationSeconds: 387 },
        { position: 1, discNumber: 2, title: 'Exit Music (For a Film)', durationSeconds: 264 },
        { position: 2, discNumber: 2, title: 'Let Down', durationSeconds: null },
      ],
    });
  });

  it('con release ausente o null usa los datos del grupo y deja tracks vacías y label null', () => {
    const expected = {
      mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000001',
      title: 'OK Computer',
      artist: {
        mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711',
        name: 'Radiohead',
      },
      releaseDate: '1997-05-21',
      type: 'Album',
      label: null,
      coverUrl:
        'https://coverartarchive.org/release-group/c0a1b2c3-4d5e-4f60-8a7b-000000000001/front-1200',
      tracks: [],
    };

    expect(mapAlbumDetail(releaseGroupDetailResponse)).toStrictEqual(expected);
    expect(mapAlbumDetail(releaseGroupDetailResponse, null)).toStrictEqual(expected);
  });

  it('prioriza release.date y cae a first-release-date del grupo cuando falta', () => {
    expect(
      mapAlbumDetail(rawDetailGroup({ 'first-release-date': '1990' }), { date: '2001-02-03' })
        .releaseDate,
    ).toBe('2001-02-03');
    expect(
      mapAlbumDetail(rawDetailGroup({ 'first-release-date': '1990' }), { date: '   ' }).releaseDate,
    ).toBe('1990');
    expect(
      mapAlbumDetail(rawDetailGroup({ 'first-release-date': '   ' }), {}).releaseDate,
    ).toBeNull();
  });

  it('aplica fallbacks de título, artista y tipo, y tolera artist-credit con entradas inválidas', () => {
    const mapped = mapAlbumDetail(
      rawDetailGroup({
        title: '   ',
        'primary-type': '   ',
        'first-release-date': '1990',
        'artist-credit': [],
      }),
      {
        title: '  Del release  ',
        date: '   ',
        'artist-credit': [{ name: 'Desde release', artist: { id: 'a2', name: 'Ignorado' } }],
      },
    );

    expect(mapped.title).toBe('Del release');
    expect(mapped.artist).toStrictEqual({ mbid: 'a2', name: 'Desde release' });
    expect(mapped.releaseDate).toBe('1990');
    expect(mapped.type).toBeNull();

    const fallbackArtist = mapAlbumDetail(
      rawDetailGroup({
        title: '',
        'primary-type': null,
        'artist-credit': [null, 'texto', { artist: { name: 'Solo artist' } }],
      }),
      { title: '   ' },
    );
    expect(fallbackArtist.title).toBe('Sin título');
    expect(fallbackArtist.artist).toStrictEqual({ mbid: null, name: 'Solo artist' });
    expect(fallbackArtist.type).toBeNull();

    expect(mapAlbumDetail({ id: 'rg-1' }, {}).artist).toStrictEqual({
      mbid: null,
      name: 'Artista desconocido',
    });
  });

  it('toma el primer label-info con nombre no vacío y devuelve null si no hay', () => {
    expect(
      mapAlbumDetail(rawDetailGroup(), {
        'label-info': [null, { label: { name: '   ' } }, { label: { name: '  Parlophone  ' } }],
      }).label,
    ).toBe('Parlophone');
    expect(mapAlbumDetail(rawDetailGroup(), { 'label-info': [] }).label).toBeNull();
    expect(mapAlbumDetail(rawDetailGroup(), {}).label).toBeNull();
  });

  it('convierte length de milisegundos a durationSeconds redondeados', () => {
    const lengths = [284000, 4300, '60000', 400, 500, null, '', 0, -5, 'abc'];
    const release = {
      media: [
        {
          position: 1,
          tracks: lengths.map((length, index) => ({
            position: index + 1,
            title: `Pista ${index + 1}`,
            length,
          })),
        },
      ],
    };

    const mapped = mapAlbumDetail(rawDetailGroup(), release);

    expect(mapped.tracks.map((track) => track.durationSeconds)).toStrictEqual([
      284,
      4,
      60,
      0,
      1,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('ordena las pistas por disco y posición con fallbacks de índice', () => {
    const release = {
      media: [
        {
          tracks: [
            { position: 0, title: 'D1-T1' },
            { position: 2, title: 'D1-T2' },
          ],
        },
        {
          position: 2,
          tracks: [
            { position: 2, title: 'D2-T2' },
            { position: 1, title: 'D2-T1' },
          ],
        },
      ],
    };

    const mapped = mapAlbumDetail(rawDetailGroup(), release);

    expect(
      mapped.tracks.map((track) => [track.discNumber, track.position, track.title]),
    ).toStrictEqual([
      [1, 1, 'D1-T1'],
      [1, 2, 'D1-T2'],
      [2, 1, 'D2-T1'],
      [2, 2, 'D2-T2'],
    ]);
  });

  it('tolera media/tracks mal formados y rawRelease no-objeto', () => {
    const release = {
      media: [
        null,
        'texto',
        [],
        { position: 1, tracks: 'no-array' },
        {
          position: 1,
          tracks: [
            null,
            'texto',
            [],
            { position: 1, title: '', recording: { title: 'Recuperada' }, length: 1000 },
          ],
        },
      ],
    };
    const mapped = mapAlbumDetail(rawDetailGroup(), release);
    expect(mapped.tracks).toStrictEqual([
      { position: 1, discNumber: 1, title: 'Recuperada', durationSeconds: 1 },
    ]);

    for (const invalidRelease of ['texto', 42, true, []]) {
      const detail = mapAlbumDetail(releaseGroupDetailResponse, invalidRelease);
      expect(detail.tracks).toStrictEqual([]);
      expect(detail.label).toBeNull();
      expect(detail.releaseDate).toBe('1997-05-21');
    }
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['un array', []],
    ['un string', 'texto'],
    ['un número', 42],
  ])('lanza TypeError si rawGroup es %s', (_caso, rawGroup) => {
    expect(() => mapAlbumDetail(rawGroup)).toThrow(TypeError);
    expect(() => mapAlbumDetail(rawGroup)).toThrow(
      'mapAlbumDetail: se esperaba un objeto de release group de MusicBrainz',
    );
  });

  it('no muta los crudos y produce un AlbumDetail mínimo con {}', () => {
    const rawGroup = structuredClone(releaseGroupDetailResponse);
    const rawRelease = structuredClone(releaseFixture);
    const before = structuredClone({ rawGroup, rawRelease });

    mapAlbumDetail(rawGroup, rawRelease);

    expect(rawGroup).toStrictEqual(before.rawGroup);
    expect(rawRelease).toStrictEqual(before.rawRelease);
    expect(mapAlbumDetail({})).toStrictEqual({
      mbid: '',
      title: 'Sin título',
      artist: { mbid: null, name: 'Artista desconocido' },
      releaseDate: null,
      type: null,
      label: null,
      coverUrl: '',
      tracks: [],
    });
  });
});
