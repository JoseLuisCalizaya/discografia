import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/domain/errors.js';
import { catalog, createCatalog } from '@/services/catalog.js';
import { createMusicBrainzClient } from '@/services/musicbrainz/client.js';
import artistsResponse from '../../fixtures/musicbrainz-artists.json';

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
