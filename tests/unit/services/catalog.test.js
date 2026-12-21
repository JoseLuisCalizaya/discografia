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
