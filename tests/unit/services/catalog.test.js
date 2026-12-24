import { describe, expect, it, vi } from 'vitest';
import { config } from '@/config/index.js';
import { ApiError } from '@/domain/errors.js';
import { catalog, createCatalog } from '@/services/catalog.js';
import { createItunesClient } from '@/services/itunes/client.js';
import { createMusicBrainzClient } from '@/services/musicbrainz/client.js';
import { createTheAudioDbClient } from '@/services/theaudiodb/client.js';
import itunesSearchFixture from '../../fixtures/itunes-search-songs.json';
import artistsResponse from '../../fixtures/musicbrainz-artists.json';
import releaseGroupDetailResponse from '../../fixtures/musicbrainz-release-group.json';
import releaseGroupsResponse from '../../fixtures/musicbrainz-release-groups.json';
import releaseFixture from '../../fixtures/musicbrainz-release.json';

const RAW_ARTIST = {
  id: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: '',
  'life-span': { begin: '1985', ended: null },
};

const EXPECTED_ARTIST = {
  mbid: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: null,
  lifeSpan: { begin: '1985', end: null, ended: false },
  imageUrl: null,
};

/** Fuente de MusicBrainz falsa: `searchArtists` simulado que resuelve `rawArtists`. */
function createFakeMusicbrainz(rawArtists = [RAW_ARTIST]) {
  const searchArtists = vi.fn().mockResolvedValue(rawArtists);
  return { musicbrainz: { searchArtists }, searchArtists };
}

/** Respuesta mínima tipo `fetch` que devuelve el fixture de artistas. */
function fixtureResponse() {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => artistsResponse,
  };
}

/** Catálogo con el cliente real de MusicBrainz y red/limiter/caché simulados. */
function createIntegratedCatalog(fetchImpl) {
  const client = createMusicBrainzClient({
    fetchImpl,
    limiter: { schedule: (task) => task() },
    cache: { get: () => undefined, set: () => undefined },
  });
  return createCatalog({ musicbrainz: client });
}

/** MBIDs de los 4 artistas del fixture, en orden. */
const FIXTURE_MBIDS = [
  'a74b1b7f-71a5-4011-9441-d0b5e4122711',
  '5c2e5a1b-8f7c-4f43-9f7e-2f1d3c4b5a69',
  'b1f0a2c3-4d5e-4f60-8a7b-9c0d1e2f3a4b',
  'd4e5f6a7-b8c9-4d0e-9f1a-2b3c4d5e6f70',
];

describe('createCatalog › searchArtists', () => {
  it('exporta la fachada catalog con searchArtists()', () => {
    expect(typeof catalog.searchArtists).toBe('function');
  });

  it('delega la búsqueda en el cliente de MusicBrainz y mapea el resultado a Artist', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz([RAW_ARTIST]);

    const result = await createCatalog({ musicbrainz }).searchArtists('Radiohead');

    expect(result).toStrictEqual([EXPECTED_ARTIST]);
    expect(searchArtists).toHaveBeenCalledTimes(1);
    expect(searchArtists).toHaveBeenCalledWith('Radiohead', {});
  });

  it('reenvía las opciones (signal) al cliente', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz();
    const controller = new AbortController();

    await createCatalog({ musicbrainz }).searchArtists('Radiohead', {
      signal: controller.signal,
    });

    expect(searchArtists).toHaveBeenCalledWith('Radiohead', { signal: controller.signal });
  });

  it('devuelve [] cuando el cliente no encuentra artistas', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz([]);

    const result = await createCatalog({ musicbrainz }).searchArtists('zzzzzz');

    expect(result).toStrictEqual([]);
    expect(searchArtists).toHaveBeenCalledTimes(1);
  });

  it('propaga los errores del cliente sin envolverlos', async () => {
    const apiError = new ApiError('La API respondió 503', { status: 503 });
    const searchArtists = vi.fn().mockRejectedValue(apiError);

    await expect(
      createCatalog({ musicbrainz: { searchArtists } }).searchArtists('Radiohead'),
    ).rejects.toBe(apiError);
  });
});

/** Release group crudo inline para los tests de getArtistDiscography. */
const rawGroup = (overrides = {}) => ({
  id: 'rg-1',
  title: 'Lanzamiento',
  'primary-type': 'Album',
  'secondary-types': [],
  'first-release-date': '2000',
  ...overrides,
});

/** Fuente de MusicBrainz falsa con los tres métodos que usa el catálogo. */
function createFakeDiscographySource({ artist = RAW_ARTIST, groups = [] } = {}) {
  const searchArtists = vi.fn().mockResolvedValue([]);
  const getArtist = vi.fn().mockResolvedValue(artist);
  const getReleaseGroups = vi.fn().mockResolvedValue(groups);
  return {
    musicbrainz: { searchArtists, getArtist, getReleaseGroups },
    getArtist,
    getReleaseGroups,
  };
}

/** Promesa que se resuelve manualmente desde el test. */
function deferred() {
  /** @type {(value: unknown) => void} */
  let resolve = () => {};
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('createCatalog › getArtistDiscography', () => {
  it('normaliza el artista y los release groups y devuelve las secciones ordenadas', async () => {
    const { musicbrainz, getArtist, getReleaseGroups } = createFakeDiscographySource({
      groups: [
        rawGroup({
          id: 'rg-6',
          title: 'Recopilación',
          'secondary-types': ['Compilation'],
          'first-release-date': '2004',
        }),
        rawGroup({ id: 'rg-1', title: 'Album 1', 'first-release-date': '2000' }),
        rawGroup({
          id: 'rg-4',
          title: 'Single',
          'primary-type': 'Single',
          'first-release-date': '2002',
        }),
        rawGroup({ id: 'rg-2', title: 'Album 2', 'first-release-date': '2010' }),
        rawGroup({
          id: 'rg-5',
          title: 'En vivo',
          'secondary-types': ['Live'],
          'first-release-date': '2005',
        }),
        rawGroup({
          id: 'rg-3',
          title: 'EP',
          'primary-type': 'EP',
          'first-release-date': '1998',
        }),
      ],
    });

    const result = await createCatalog({ musicbrainz }).getArtistDiscography('mbid-1');

    expect(result.artist).toStrictEqual(EXPECTED_ARTIST);
    expect(result.sections.map((section) => section.key)).toStrictEqual([
      'studio',
      'ep',
      'single',
      'live',
      'compilation',
    ]);
    expect(result.sections.map((section) => section.label)).toStrictEqual([
      'Álbumes de estudio',
      'EP',
      'Sencillos',
      'En vivo',
      'Recopilaciones',
    ]);
    expect(result.sections[0].items.map((item) => item.title)).toStrictEqual([
      'Album 2',
      'Album 1',
    ]);
    expect(result.sections[0].items[0]).toStrictEqual({
      mbid: 'rg-2',
      title: 'Album 2',
      firstReleaseDate: '2010',
      category: 'studio',
      coverUrl: 'https://coverartarchive.org/release-group/rg-2/front-500',
    });
    expect(result.sections.reduce((total, section) => total + section.items.length, 0)).toBe(6);
    expect(getArtist).toHaveBeenCalledWith('mbid-1', {});
    expect(getReleaseGroups).toHaveBeenCalledWith('mbid-1', {});
  });

  it('lanza getArtist y getReleaseGroups en paralelo y reenvía las opciones', async () => {
    const artistDeferred = deferred();
    const groupsDeferred = deferred();
    const searchArtists = vi.fn();
    const getArtist = vi.fn().mockReturnValueOnce(artistDeferred.promise);
    const getReleaseGroups = vi.fn().mockReturnValueOnce(groupsDeferred.promise);
    const musicbrainz = { searchArtists, getArtist, getReleaseGroups };
    const controller = new AbortController();

    const promise = createCatalog({ musicbrainz }).getArtistDiscography('mbid-1', {
      signal: controller.signal,
    });

    // Sin resolver todavía nada: ambos métodos ya fueron invocados (en paralelo).
    expect(getArtist).toHaveBeenCalledTimes(1);
    expect(getReleaseGroups).toHaveBeenCalledTimes(1);
    expect(getArtist).toHaveBeenCalledWith('mbid-1', { signal: controller.signal });
    expect(getReleaseGroups).toHaveBeenCalledWith('mbid-1', { signal: controller.signal });

    artistDeferred.resolve(RAW_ARTIST);
    groupsDeferred.resolve([rawGroup({ id: 'rg-1', title: 'Album 1' })]);

    await expect(promise).resolves.toStrictEqual({
      artist: EXPECTED_ARTIST,
      sections: [
        {
          key: 'studio',
          label: 'Álbumes de estudio',
          items: [
            {
              mbid: 'rg-1',
              title: 'Album 1',
              firstReleaseDate: '2000',
              category: 'studio',
              coverUrl: 'https://coverartarchive.org/release-group/rg-1/front-500',
            },
          ],
        },
      ],
    });
  });

  it('devuelve { artist, sections: [] } si el artista no tiene lanzamientos', async () => {
    const { musicbrainz } = createFakeDiscographySource({ groups: [] });

    const result = await createCatalog({ musicbrainz }).getArtistDiscography('mbid-1');

    expect(result).toStrictEqual({ artist: EXPECTED_ARTIST, sections: [] });
  });

  it.each([
    ['getArtist', 'getReleaseGroups'],
    ['getReleaseGroups', 'getArtist'],
  ])('propaga el error de %s aunque %s resuelva', async (failing, other) => {
    const error = new ApiError('La API respondió 503', { status: 503 });
    const getArtist = vi.fn();
    const getReleaseGroups = vi.fn();
    const spies = { getArtist, getReleaseGroups };
    spies[failing].mockRejectedValue(error);
    spies[other].mockResolvedValue(failing === 'getArtist' ? [rawGroup()] : RAW_ARTIST);
    const musicbrainz = { searchArtists: vi.fn(), getArtist, getReleaseGroups };

    await expect(createCatalog({ musicbrainz }).getArtistDiscography('mbid-1')).rejects.toBe(error);
  });
});

describe('catalog › integración con cliente y mapper reales', () => {
  it('convierte la respuesta del fixture en Artist de dominio a través del cliente real', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(fixtureResponse());

    const artists = await createIntegratedCatalog(fetchImpl).searchArtists('Radiohead');

    expect(artists).toHaveLength(4);
    expect(artists.map((artist) => artist.mbid)).toStrictEqual(FIXTURE_MBIDS);
    for (const artist of artists) {
      expect(artist.imageUrl).toBeNull();
      expect(typeof artist.lifeSpan.ended).toBe('boolean');
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe('https://musicbrainz.org/ws/2/artist');
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(calledUrl.searchParams.get('query')).toBe('Radiohead');
    expect(calledUrl.searchParams.get('limit')).toBe('10');
  });

  it('recorta el término de extremo a extremo antes de consultar la API', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(fixtureResponse());

    await createIntegratedCatalog(fetchImpl).searchArtists('  Radiohead  ');

    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get('query')).toBe('Radiohead');
  });

  it('una consulta demasiado corta devuelve [] sin tocar la red', async () => {
    const fetchImpl = vi.fn();

    const artists = await createIntegratedCatalog(fetchImpl).searchArtists(' a ');

    expect(artists).toStrictEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('propaga la cancelación de extremo a extremo con el AbortSignal', async () => {
    const controller = new AbortController();
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';
    const fetchImpl = vi.fn(async (_url, { signal } = {}) => {
      if (signal?.aborted) throw abortError;
      return fixtureResponse();
    });

    controller.abort();

    await expect(
      createIntegratedCatalog(fetchImpl).searchArtists('Radiohead', { signal: controller.signal }),
    ).rejects.toBe(abortError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });
});

describe('catalog › integración de getArtistDiscography', () => {
  const ARTIST_MBID = artistsResponse.artists[0].id;
  const RAW_FIXTURE_ARTIST = artistsResponse.artists[0];
  const EXPECTED_FIXTURE_ARTIST = {
    mbid: ARTIST_MBID,
    name: 'Radiohead',
    country: 'GB',
    type: 'Group',
    disambiguation: null,
    lifeSpan: { begin: '1985', end: null, ended: false },
    imageUrl: null,
  };

  /** Respuesta mínima tipo `fetch` con el body indicado. */
  function bodyResponse(body) {
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => body,
    };
  }

  /** `fetch` simulado que enruta el detalle del artista y la página de release groups. */
  function discographyFetch() {
    return vi.fn(async (url) => {
      const { pathname } = new URL(url);
      if (pathname.endsWith(`/artist/${ARTIST_MBID}`)) return bodyResponse(RAW_FIXTURE_ARTIST);
      if (pathname.endsWith('/release-group')) return bodyResponse(releaseGroupsResponse);
      throw new Error(`URL inesperada en el test: ${url}`);
    });
  }

  it('devuelve el artista y las 6 secciones del fixture con orden desc, etiquetas y portadas', async () => {
    const fetchImpl = discographyFetch();

    const { artist, sections } =
      await createIntegratedCatalog(fetchImpl).getArtistDiscography(ARTIST_MBID);

    expect(artist).toStrictEqual(EXPECTED_FIXTURE_ARTIST);
    expect(sections.map((section) => section.key)).toStrictEqual([
      'studio',
      'ep',
      'single',
      'live',
      'compilation',
      'other',
    ]);
    expect(sections.map((section) => section.label)).toStrictEqual([
      'Álbumes de estudio',
      'EP',
      'Sencillos',
      'En vivo',
      'Recopilaciones',
      'Otros',
    ]);
    expect(
      Object.fromEntries(
        sections.map((section) => [section.key, section.items.map((item) => item.title)]),
      ),
    ).toStrictEqual({
      studio: ['TKOL RMX 1234567', 'OK Computer'],
      ep: ['Airbag / How Am I Driving?'],
      single: ['Creep'],
      live: ['I Might Be Wrong: Live Recordings', 'Live Compilation'],
      compilation: ['Radiohead Box Set'],
      other: ['From the Basement'],
    });

    const allItems = sections.flatMap((section) => section.items);
    expect(allItems).toHaveLength(8);
    for (const item of allItems) {
      expect(item.coverUrl).toBe(
        `https://coverartarchive.org/release-group/${item.mbid}/front-500`,
      );
    }
    expect(sections[5].items[0]).toMatchObject({
      mbid: 'c0a1b2c3-4d5e-4f60-8a7b-000000000008',
      firstReleaseDate: null,
      category: 'other',
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const calledUrls = fetchImpl.mock.calls.map(([url]) => new URL(url));

    const artistUrl = calledUrls.find((url) => url.pathname.includes('/artist/'));
    expect(artistUrl.origin + artistUrl.pathname).toBe(
      `https://musicbrainz.org/ws/2/artist/${ARTIST_MBID}`,
    );
    expect([...artistUrl.searchParams.keys()]).toStrictEqual(['fmt']);

    const groupsUrl = calledUrls.find((url) => url.pathname.endsWith('/release-group'));
    expect(groupsUrl.searchParams.get('artist')).toBe(ARTIST_MBID);
    expect(groupsUrl.searchParams.get('release-group-status')).toBe('website-default');
    expect(groupsUrl.searchParams.get('limit')).toBe('100');
    expect(groupsUrl.searchParams.get('offset')).toBe('0');
    expect(groupsUrl.searchParams.get('fmt')).toBe('json');
  });

  it('rechaza con TypeError y sin tocar la red si el MBID está vacío', async () => {
    const fetchImpl = vi.fn();

    await expect(createIntegratedCatalog(fetchImpl).getArtistDiscography('   ')).rejects.toThrow(
      TypeError,
    );
    await expect(createIntegratedCatalog(fetchImpl).getArtistDiscography('   ')).rejects.toThrow(
      'getArtist: se esperaba un MBID no vacío',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('createCatalog › getAlbumDetail', () => {
  const RAW_ALBUM_GROUP = {
    id: 'rg-1',
    title: 'OK Computer',
    'primary-type': 'Album',
    'first-release-date': '1997-05-21',
    'artist-credit': [{ name: 'Radiohead', artist: { id: 'a-1', name: 'Radiohead' } }],
    releases: [
      { id: 'rel-bootleg', status: 'Bootleg', date: '1996' },
      { id: '  rel-1  ', status: 'Official', date: '1997-05-21' },
      { id: 'rel-2', status: 'Official', date: '2017-06-23' },
    ],
  };

  const RAW_ALBUM_RELEASE = {
    id: 'rel-1',
    date: '1997-05-21',
    'label-info': [{ label: { name: 'Parlophone' } }],
    media: [
      { position: 2, tracks: [{ position: 1, title: 'Exit Music (For a Film)', length: 264000 }] },
      { position: 1, tracks: [{ position: 1, title: 'Airbag', length: 284000 }] },
    ],
  };

  const EXPECTED_ALBUM_DETAIL = {
    mbid: 'rg-1',
    title: 'OK Computer',
    artist: { mbid: 'a-1', name: 'Radiohead' },
    releaseDate: '1997-05-21',
    type: 'Album',
    label: 'Parlophone',
    coverUrl: 'https://coverartarchive.org/release-group/rg-1/front-1200',
    tracks: [
      { position: 1, discNumber: 1, title: 'Airbag', durationSeconds: 284 },
      { position: 1, discNumber: 2, title: 'Exit Music (For a Film)', durationSeconds: 264 },
    ],
  };

  /** Fuente de MusicBrainz falsa con los dos métodos que usa getAlbumDetail. */
  function createFakeAlbumSource({ group = RAW_ALBUM_GROUP, release = RAW_ALBUM_RELEASE } = {}) {
    const getReleaseGroup = vi.fn().mockResolvedValue(group);
    const getRelease = vi.fn().mockResolvedValue(release);
    return {
      musicbrainz: { getReleaseGroup, getRelease },
      getReleaseGroup,
      getRelease,
    };
  }

  it('normaliza el álbum, elige el release oficial y pide su detalle', async () => {
    const { musicbrainz, getReleaseGroup, getRelease } = createFakeAlbumSource();

    const result = await createCatalog({ musicbrainz }).getAlbumDetail('rg-1');

    expect(result).toStrictEqual(EXPECTED_ALBUM_DETAIL);
    expect(getReleaseGroup).toHaveBeenCalledTimes(1);
    expect(getReleaseGroup).toHaveBeenCalledWith('rg-1', {});
    expect(getRelease).toHaveBeenCalledTimes(1);
    expect(getRelease).toHaveBeenCalledWith('rel-1', {});
  });

  it('lanza getReleaseGroup antes de getRelease y reenvía las opciones a ambos', async () => {
    const groupDeferred = deferred();
    const releaseDeferred = deferred();
    const getReleaseGroup = vi.fn().mockReturnValueOnce(groupDeferred.promise);
    const getRelease = vi.fn().mockReturnValueOnce(releaseDeferred.promise);
    const musicbrainz = { getReleaseGroup, getRelease };
    const controller = new AbortController();

    const promise = createCatalog({ musicbrainz }).getAlbumDetail('rg-1', {
      signal: controller.signal,
    });

    // La segunda petición depende del id elegido: aún no puede lanzarse.
    expect(getReleaseGroup).toHaveBeenCalledTimes(1);
    expect(getReleaseGroup).toHaveBeenCalledWith('rg-1', { signal: controller.signal });
    expect(getRelease).not.toHaveBeenCalled();

    groupDeferred.resolve(RAW_ALBUM_GROUP);
    await Promise.resolve();
    await Promise.resolve();

    expect(getRelease).toHaveBeenCalledTimes(1);
    expect(getRelease).toHaveBeenCalledWith('rel-1', { signal: controller.signal });

    releaseDeferred.resolve(RAW_ALBUM_RELEASE);

    await expect(promise).resolves.toStrictEqual(EXPECTED_ALBUM_DETAIL);
  });

  it('sin releases no llama a getRelease y devuelve el detalle con tracks vacías', async () => {
    const group = {
      id: 'rg-vacio',
      title: 'Sin lanzamientos',
      'primary-type': 'EP',
      'first-release-date': '2000',
      releases: [],
    };
    const { musicbrainz, getReleaseGroup, getRelease } = createFakeAlbumSource({ group });

    const result = await createCatalog({ musicbrainz }).getAlbumDetail('rg-vacio');

    expect(result).toStrictEqual({
      mbid: 'rg-vacio',
      title: 'Sin lanzamientos',
      artist: { mbid: null, name: 'Artista desconocido' },
      releaseDate: '2000',
      type: 'EP',
      label: null,
      coverUrl: 'https://coverartarchive.org/release-group/rg-vacio/front-1200',
      tracks: [],
    });
    expect(getReleaseGroup).toHaveBeenCalledWith('rg-vacio', {});
    expect(getRelease).not.toHaveBeenCalled();
  });

  it.each([
    ['getReleaseGroup', 'getRelease'],
    ['getRelease', 'getReleaseGroup'],
  ])('propaga el error de %s aunque %s resuelva', async (failing, other) => {
    const error = new ApiError('La API respondió 503', { status: 503 });
    const getReleaseGroup = vi.fn();
    const getRelease = vi.fn();
    const spies = { getReleaseGroup, getRelease };
    spies[failing].mockRejectedValue(error);
    spies[other].mockResolvedValue(
      failing === 'getReleaseGroup' ? RAW_ALBUM_RELEASE : RAW_ALBUM_GROUP,
    );
    const musicbrainz = { getReleaseGroup, getRelease };

    await expect(createCatalog({ musicbrainz }).getAlbumDetail('rg-1')).rejects.toBe(error);
    if (failing === 'getReleaseGroup') {
      expect(getRelease).not.toHaveBeenCalled();
    } else {
      expect(getRelease).toHaveBeenCalledTimes(1);
    }
  });

  it('rechaza con TypeError si el crudo del release group no es un objeto y no pide release', async () => {
    const getReleaseGroup = vi.fn().mockResolvedValue(null);
    const getRelease = vi.fn();
    const musicbrainz = { getReleaseGroup, getRelease };

    await expect(createCatalog({ musicbrainz }).getAlbumDetail('rg-1')).rejects.toThrow(TypeError);
    await expect(createCatalog({ musicbrainz }).getAlbumDetail('rg-1')).rejects.toThrow(
      'mapAlbumDetail: se esperaba un objeto de release group de MusicBrainz',
    );
    expect(getRelease).not.toHaveBeenCalled();
  });
});

describe('catalog › integración de getAlbumDetail', () => {
  const GROUP_MBID = releaseGroupDetailResponse.id;
  const RELEASE_MBID = releaseFixture.id;

  const EXPECTED_FIXTURE_DETAIL = {
    mbid: GROUP_MBID,
    title: 'OK Computer',
    artist: {
      mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711',
      name: 'Radiohead',
    },
    releaseDate: '1997-05-21',
    type: 'Album',
    label: 'Parlophone',
    coverUrl: `https://coverartarchive.org/release-group/${GROUP_MBID}/front-1200`,
    tracks: [
      { position: 1, discNumber: 1, title: 'Airbag', durationSeconds: 284 },
      { position: 2, discNumber: 1, title: 'Paranoid Android', durationSeconds: 387 },
      { position: 1, discNumber: 2, title: 'Exit Music (For a Film)', durationSeconds: 264 },
      { position: 2, discNumber: 2, title: 'Let Down', durationSeconds: null },
    ],
  };

  /** Respuesta mínima tipo `fetch` con el body indicado. */
  function albumBodyResponse(body) {
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => body,
    };
  }

  /** `fetch` simulado que enruta el release group y el release de los fixtures. */
  function albumFetch({ group = releaseGroupDetailResponse } = {}) {
    return vi.fn(async (url) => {
      const { pathname } = new URL(url);
      if (pathname.endsWith(`/release-group/${GROUP_MBID}`)) return albumBodyResponse(group);
      if (pathname.endsWith(`/release/${RELEASE_MBID}`)) {
        return albumBodyResponse(releaseFixture);
      }
      throw new Error(`URL inesperada en el test: ${url}`);
    });
  }

  it('hace las 2 peticiones con el release oficial elegido y devuelve el AlbumDetail completo', async () => {
    const fetchImpl = albumFetch();

    const detail = await createIntegratedCatalog(fetchImpl).getAlbumDetail(GROUP_MBID);

    expect(detail).toStrictEqual(EXPECTED_FIXTURE_DETAIL);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    const [groupUrl, releaseUrl] = fetchImpl.mock.calls.map(([url]) => new URL(url));

    expect(groupUrl.origin + groupUrl.pathname).toBe(
      `https://musicbrainz.org/ws/2/release-group/${GROUP_MBID}`,
    );
    expect([...groupUrl.searchParams.keys()]).toStrictEqual(['fmt', 'inc']);
    expect(groupUrl.searchParams.get('fmt')).toBe('json');
    expect(groupUrl.searchParams.get('inc')).toBe('releases+artist-credits');

    expect(releaseUrl.origin + releaseUrl.pathname).toBe(
      `https://musicbrainz.org/ws/2/release/${RELEASE_MBID}`,
    );
    expect([...releaseUrl.searchParams.keys()]).toStrictEqual(['fmt', 'inc']);
    expect(releaseUrl.searchParams.get('fmt')).toBe('json');
    expect(releaseUrl.searchParams.get('inc')).toBe('recordings+artist-credits+labels');
  });

  it('rechaza con TypeError y sin tocar la red si el MBID está vacío', async () => {
    const fetchImpl = vi.fn();

    await expect(createIntegratedCatalog(fetchImpl).getAlbumDetail('   ')).rejects.toThrow(
      TypeError,
    );
    await expect(createIntegratedCatalog(fetchImpl).getAlbumDetail('   ')).rejects.toThrow(
      'getReleaseGroup: se esperaba un MBID no vacío',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('con un grupo sin releases solo pide el grupo y devuelve pistas vacías', async () => {
    const groupWithoutReleases = { ...releaseGroupDetailResponse, releases: [] };
    const fetchImpl = albumFetch({ group: groupWithoutReleases });

    const detail = await createIntegratedCatalog(fetchImpl).getAlbumDetail(GROUP_MBID);

    expect(detail).toStrictEqual({
      ...EXPECTED_FIXTURE_DETAIL,
      label: null,
      tracks: [],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('createCatalog › findPreviews', () => {
  const RAW_ITUNES_RESULTS = [
    {
      trackName: 'Airbag',
      previewUrl: 'https://audio.example/airbag.m4a',
      trackViewUrl: 'https://music.apple.com/es/album/1?i=1',
    },
    {
      trackName: '  Canción (Demo)  ',
      previewUrl: 'https://audio.example/cancion.m4a',
      trackViewUrl: 'https://music.apple.com/es/album/1?i=2',
    },
  ];

  /** Fuente de iTunes falsa con `searchSongs` simulado. */
  function createFakeItunes(rawResults = []) {
    const searchSongs = vi.fn().mockResolvedValue(rawResults);
    return { itunes: { searchSongs }, searchSongs };
  }

  it('construye el término con artista y álbum recortados y devuelve el Map normalizado', async () => {
    const { itunes, searchSongs } = createFakeItunes(RAW_ITUNES_RESULTS);

    const result = await createCatalog({ itunes }).findPreviews({
      artistName: '  Radiohead ',
      albumTitle: '  OK Computer  ',
    });

    expect(typeof catalog.findPreviews).toBe('function');
    expect(result).toBeInstanceOf(Map);
    expect([...result.keys()]).toStrictEqual(['airbag', 'cancion demo']);
    expect(result.get('airbag')).toStrictEqual({
      previewUrl: 'https://audio.example/airbag.m4a',
      storeUrl: 'https://music.apple.com/es/album/1?i=1',
    });
    expect(result.get('cancion demo')).toStrictEqual({
      previewUrl: 'https://audio.example/cancion.m4a',
      storeUrl: 'https://music.apple.com/es/album/1?i=2',
    });
    expect(searchSongs).toHaveBeenCalledTimes(1);
    expect(searchSongs).toHaveBeenCalledWith('Radiohead OK Computer', {});
  });

  it('usa solo la parte disponible si falta artista o álbum', async () => {
    const { itunes, searchSongs } = createFakeItunes(RAW_ITUNES_RESULTS);
    const catalogInstance = createCatalog({ itunes });

    await catalogInstance.findPreviews({ artistName: '  Radiohead ', albumTitle: '   ' });
    await catalogInstance.findPreviews({ artistName: '', albumTitle: ' OK Computer ' });

    expect(searchSongs.mock.calls.map((call) => call[0])).toStrictEqual([
      'Radiohead',
      'OK Computer',
    ]);
  });

  it.each([
    ['ambos vacíos', { artistName: '', albumTitle: '   ' }, false],
    ['partes null/undefined', { artistName: null, albumTitle: undefined }, false],
    ['objeto vacío', {}, false],
    ['sin argumento', undefined, true],
    ['null', null, false],
  ])('sin término (%s) devuelve un Map vacío sin llamar a iTunes', async (_caso, query, noArgs) => {
    const { itunes, searchSongs } = createFakeItunes(RAW_ITUNES_RESULTS);
    const catalogInstance = createCatalog({ itunes });

    const result = noArgs
      ? await catalogInstance.findPreviews()
      : await catalogInstance.findPreviews(query);

    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBe(0);
    expect(searchSongs).not.toHaveBeenCalled();
  });

  it('reenvía el mismo objeto options a searchSongs', async () => {
    const { itunes, searchSongs } = createFakeItunes(RAW_ITUNES_RESULTS);
    const controller = new AbortController();
    const options = { signal: controller.signal, limit: 10, country: 'MX' };

    await createCatalog({ itunes }).findPreviews(
      { artistName: 'Radiohead', albumTitle: 'OK Computer' },
      options,
    );

    expect(searchSongs).toHaveBeenCalledTimes(1);
    expect(searchSongs.mock.calls[0][0]).toBe('Radiohead OK Computer');
    expect(searchSongs.mock.calls[0][1]).toBe(options);
  });

  it('propaga errores de iTunes y el TypeError si los resultados no son array', async () => {
    const error = new ApiError('La API respondió 503', { status: 503 });
    const searchSongs = vi.fn().mockRejectedValueOnce(error);
    await expect(
      createCatalog({ itunes: { searchSongs } }).findPreviews({
        artistName: 'Radiohead',
        albumTitle: 'OK Computer',
      }),
    ).rejects.toBe(error);

    const invalidItunes = createFakeItunes({});
    await expect(
      createCatalog({ itunes: invalidItunes.itunes }).findPreviews({
        artistName: 'Radiohead',
        albumTitle: 'OK Computer',
      }),
    ).rejects.toThrow(TypeError);
    await expect(
      createCatalog({ itunes: invalidItunes.itunes }).findPreviews({
        artistName: 'Radiohead',
        albumTitle: 'OK Computer',
      }),
    ).rejects.toThrow('mapItunesPreviews: se esperaba un array de resultados de iTunes');
  });
});

describe('catalog › integración de findPreviews', () => {
  const DEFAULT_COUNTRY =
    String(config.defaultMarket ?? '')
      .trim()
      .toUpperCase() || 'ES';

  /** Respuesta mínima tipo `fetch` con el status indicado. */
  function itunesBodyResponse(body, { status = 200 } = {}) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => null },
      json: async () => body,
    };
  }

  /** Catálogo con el cliente iTunes real y red/limiter/caché simulados. */
  function createIntegratedItunesCatalog(fetchImpl) {
    const itunes = createItunesClient({
      fetchImpl,
      limiter: { schedule: (task) => task() },
      cache: { get: () => undefined, set: () => undefined },
    });
    return createCatalog({ itunes });
  }

  it('consulta /search con el término del álbum y devuelve el Map normalizado del fixture', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(itunesBodyResponse(itunesSearchFixture));

    const previews = await createIntegratedItunesCatalog(fetchImpl).findPreviews({
      artistName: 'Radiohead',
      albumTitle: 'OK Computer',
    });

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

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe('https://itunes.apple.com/search');
    expect([...calledUrl.searchParams.keys()]).toStrictEqual([
      'term',
      'entity',
      'country',
      'limit',
    ]);
    expect(calledUrl.searchParams.get('term')).toBe('Radiohead OK Computer');
    expect(calledUrl.searchParams.get('entity')).toBe('song');
    expect(calledUrl.searchParams.get('country')).toBe(DEFAULT_COUNTRY);
    expect(calledUrl.searchParams.get('limit')).toBe('25');
  });

  it('con artista y álbum vacíos devuelve un Map vacío sin tocar la red', async () => {
    const fetchImpl = vi.fn();

    const previews = await createIntegratedItunesCatalog(fetchImpl).findPreviews({
      artistName: '  ',
      albumTitle: '',
    });

    expect(previews).toBeInstanceOf(Map);
    expect(previews.size).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('propaga un error HTTP de iTunes como ApiError sin reintentar un 404', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(itunesBodyResponse({}, { status: 404 }));

    await expect(
      createIntegratedItunesCatalog(fetchImpl).findPreviews({
        artistName: 'Radiohead',
        albumTitle: 'OK Computer',
      }),
    ).rejects.toMatchObject({ name: 'ApiError', status: 404 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('createCatalog › findArtistImage', () => {
  const ARTIST_MBID = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';
  const THUMB_URL = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg';

  /** Fuente de TheAudioDB falsa con `getArtistByMbid` simulado. */
  function createFakeTheAudioDb(rawArtist = null) {
    const getArtistByMbid = vi.fn().mockResolvedValue(rawArtist);
    return { theaudiodb: { getArtistByMbid }, getArtistByMbid };
  }

  it('delega en TheAudioDB con el MBID y reenvía las opciones; devuelve la URL /small', async () => {
    const raw = {
      strMusicBrainzID: ARTIST_MBID,
      strArtistThumb: THUMB_URL,
    };
    const { theaudiodb, getArtistByMbid } = createFakeTheAudioDb(raw);
    const controller = new AbortController();

    const url = await createCatalog({ theaudiodb }).findArtistImage(ARTIST_MBID, {
      signal: controller.signal,
    });

    expect(typeof catalog.findArtistImage).toBe('function');
    expect(url).toBe(`${THUMB_URL}/small`);
    expect(getArtistByMbid).toHaveBeenCalledTimes(1);
    expect(getArtistByMbid).toHaveBeenCalledWith(ARTIST_MBID, { signal: controller.signal });
  });

  it('devuelve null si TheAudioDB no encuentra al artista, no hay foto o el MBID no coincide', async () => {
    for (const raw of [
      null,
      {},
      { strMusicBrainzID: ARTIST_MBID, strArtistThumb: '' },
      { strMusicBrainzID: 'otro', strArtistThumb: THUMB_URL },
    ]) {
      const { theaudiodb } = createFakeTheAudioDb(raw);
      await expect(createCatalog({ theaudiodb }).findArtistImage(ARTIST_MBID)).resolves.toBeNull();
    }
  });

  it('propaga los errores de TheAudioDB sin envolverlos', async () => {
    const apiError = new ApiError('La API respondió 503', { status: 503 });
    const getArtistByMbid = vi.fn().mockRejectedValue(apiError);

    await expect(
      createCatalog({ theaudiodb: { getArtistByMbid } }).findArtistImage(ARTIST_MBID),
    ).rejects.toBe(apiError);
  });
});

describe('catalog › integración de findArtistImage', () => {
  const ARTIST_MBID = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';
  const THUMB_URL = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg';

  /** Catálogo con el cliente TheAudioDB real y red/limiter/caché simulados. */
  function createIntegratedTheAudioDbCatalog(fetchImpl) {
    const theaudiodb = createTheAudioDbClient({
      fetchImpl,
      limiter: { schedule: (task) => task() },
      cache: { get: () => undefined, set: () => undefined },
    });
    return createCatalog({ theaudiodb });
  }

  it('consulta artist-mb.php con el MBID y devuelve la foto en tamaño /small', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        artists: [{ strMusicBrainzID: ARTIST_MBID, strArtistThumb: THUMB_URL }],
      }),
    });

    const url = await createIntegratedTheAudioDbCatalog(fetchImpl).findArtistImage(ARTIST_MBID);

    expect(url).toBe(`${THUMB_URL}/small`);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://www.theaudiodb.com/api/v1/json/123/artist-mb.php',
    );
    expect(calledUrl.searchParams.get('i')).toBe(ARTIST_MBID);
  });

  it('con artists null devuelve null y propaga un error HTTP como ApiError', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ artists: null }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: { get: () => null },
        json: async () => ({}),
      });
    const catalogInstance = createIntegratedTheAudioDbCatalog(fetchImpl);

    await expect(catalogInstance.findArtistImage(ARTIST_MBID)).resolves.toBeNull();
    await expect(catalogInstance.findArtistImage(ARTIST_MBID)).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('con MBID vacío devuelve null sin tocar la red', async () => {
    const fetchImpl = vi.fn();

    await expect(
      createIntegratedTheAudioDbCatalog(fetchImpl).findArtistImage('   '),
    ).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
