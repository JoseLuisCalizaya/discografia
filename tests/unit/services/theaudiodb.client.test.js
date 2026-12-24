import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCache } from '@/lib/cache.js';
import { createTheAudioDbClient, theaudiodbClient } from '@/services/theaudiodb/client.js';

const ARTIST_MBID = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';

/** Respuesta mínima tipo `fetch` para las pruebas. */
function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

/** Cliente con dependencias falsas: limiter inmediato, caché real y fetch simulado. */
function createTestClient({ fetchImpl, cache } = {}) {
  const limiter = { schedule: vi.fn((task) => task()) };
  const client = createTheAudioDbClient({
    fetchImpl: fetchImpl ?? vi.fn().mockResolvedValue(jsonResponse({ artists: null })),
    limiter,
    cache: cache ?? createCache({ ttlMs: 60_000 }),
  });
  return { client, limiter };
}

const RAW_ARTIST = {
  idArtist: '111418',
  strArtist: 'Radiohead',
  strMusicBrainzID: ARTIST_MBID,
  strArtistThumb: 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg',
};

describe('createTheAudioDbClient', () => {
  it('exporta la instancia compartida theaudiodbClient con get() y getArtistByMbid()', () => {
    expect(typeof theaudiodbClient.get).toBe('function');
    expect(typeof theaudiodbClient.getArtistByMbid).toBe('function');
  });

  it('consulta artist-mb.php con la clave pública y el MBID, y devuelve el primer artista', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [RAW_ARTIST] }));
    const { client, limiter } = createTestClient({ fetchImpl });

    const artist = await client.getArtistByMbid(ARTIST_MBID);

    expect(artist).toBe(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(limiter.schedule).toHaveBeenCalledTimes(1);

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://www.theaudiodb.com/api/v1/json/123/artist-mb.php',
    );
    expect([...calledUrl.searchParams.keys()]).toStrictEqual(['i']);
    expect(calledUrl.searchParams.get('i')).toBe(ARTIST_MBID);
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('recorta el MBID y codifica caracteres especiales en la query', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [RAW_ARTIST] }));
    const { client } = createTestClient({ fetchImpl });

    await client.getArtistByMbid('  mbid/con espacio  ');

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('i')).toBe('mbid/con espacio');
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('devuelve null sin red ni limiter si el MBID es %s', async (_caso, mbid) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.getArtistByMbid(mbid)).resolves.toBeNull();

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(limiter.schedule).not.toHaveBeenCalled();
  });

  it.each([
    ['artists null', { artists: null }],
    ['artists ausente', {}],
    ['artists vacío', { artists: [] }],
    ['primer elemento null', { artists: [null] }],
    ['primer elemento array', { artists: [[]] }],
    ['respuesta null', null],
  ])('devuelve null con %s', async (_caso, body) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(body));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.getArtistByMbid(ARTIST_MBID)).resolves.toBeNull();
  });

  it('reutiliza la caché en llamadas idénticas sin repetir fetch ni limiter', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [RAW_ARTIST] }));
    const { client, limiter } = createTestClient({ fetchImpl });

    const first = await client.getArtistByMbid(ARTIST_MBID);
    const second = await client.getArtistByMbid(ARTIST_MBID);

    expect(first).toBe(RAW_ARTIST);
    expect(second).toBe(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(limiter.schedule).toHaveBeenCalledTimes(1);
  });

  it('pide de nuevo cuando cambia el MBID y cada petición pasa por el limitador', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [RAW_ARTIST] }));
    const { client, limiter } = createTestClient({ fetchImpl });

    await client.getArtistByMbid(ARTIST_MBID);
    await client.getArtistByMbid('otro-mbid');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(limiter.schedule).toHaveBeenCalledTimes(2);
  });

  it('propaga errores HTTP como ApiError y no los cachea', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 404 }))
      .mockResolvedValueOnce(jsonResponse({ artists: [RAW_ARTIST] }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.getArtistByMbid(ARTIST_MBID)).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    await expect(client.getArtistByMbid(ARTIST_MBID)).resolves.toBe(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('pasa el AbortSignal al fetch y propaga la cancelación', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    const fetchImpl = vi.fn(async (_url, { signal } = {}) => {
      if (signal?.aborted) throw abortError;
      return jsonResponse({ artists: [RAW_ARTIST] });
    });
    const { client } = createTestClient({ fetchImpl });

    controller.abort();

    await expect(client.getArtistByMbid(ARTIST_MBID, { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });
});

describe('importación del módulo', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.resetModules();
  });

  it('no programa temporizadores ni llama a fetch al importarse', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.resetModules();

    await import('@/services/theaudiodb/client.js');

    expect(vi.getTimerCount()).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
