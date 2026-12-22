import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/config/index.js';
import { createCache } from '@/lib/cache.js';
import { createRateLimiter } from '@/lib/rate-limiter.js';
import { createMusicBrainzClient, musicbrainzClient } from '@/services/musicbrainz/client.js';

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
  const client = createMusicBrainzClient({
    fetchImpl: fetchImpl ?? vi.fn().mockResolvedValue(jsonResponse({ artists: [] })),
    limiter,
    cache: cache ?? createCache({ ttlMs: 60_000 }),
  });
  return { client, limiter };
}

describe('createMusicBrainzClient', () => {
  it('exporta la instancia compartida musicbrainzClient con get() y searchArtists()', () => {
    expect(typeof musicbrainzClient.get).toBe('function');
    expect(typeof musicbrainzClient.searchArtists).toBe('function');
  });

  it('construye la URL con fmt=json y codifica los parámetros', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.get('/artist', { query: 'Soda Stereo & Niños', limit: 10 });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe('https://musicbrainz.org/ws/2/artist');
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(calledUrl.searchParams.get('query')).toBe('Soda Stereo & Niños');
    expect(calledUrl.searchParams.get('limit')).toBe('10');
    expect(calledUrl.search).toContain('%26');
    expect(calledUrl.search).toContain('%C3%B1');
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('omite los parámetros undefined o null', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}));
    const { client } = createTestClient({ fetchImpl });

    await client.get('/artist', { query: 'Radiohead', offset: undefined, limit: 10 });

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('query')).toBe('Radiohead');
    expect(calledUrl.searchParams.get('limit')).toBe('10');
    expect(calledUrl.searchParams.has('offset')).toBe(false);
  });

  it('reutiliza la caché en peticiones idénticas sin llamar al fetch ni al limitador', async () => {
    const body = { artists: [{ id: 'mbid-1', name: 'Radiohead' }] };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(body));
    const { client, limiter } = createTestClient({ fetchImpl });

    const first = await client.get('/artist', { query: 'Radiohead' });
    const second = await client.get('/artist', { query: 'Radiohead' });

    expect(first).toEqual(body);
    expect(second).toEqual(body);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(limiter.schedule).toHaveBeenCalledTimes(1);
  });

  it('pide de nuevo cuando cambian los parámetros y cada petición pasa por el limitador', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const { client, limiter } = createTestClient({ fetchImpl });

    await client.get('/artist', { query: 'Radiohead' });
    await client.get('/artist', { query: 'Portishead' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(limiter.schedule).toHaveBeenCalledTimes(2);
  });

  it('comparte la caché por defecto entre instancias del factory', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const limiter = { schedule: (task) => task() };
    const first = createMusicBrainzClient({ fetchImpl, limiter });
    const second = createMusicBrainzClient({ fetchImpl, limiter });

    await first.get('/artist', { query: 'Radiohead (caché compartida)' });
    await second.get('/artist', { query: 'Radiohead (caché compartida)' });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('no cachea errores: una petición fallida se repite en la siguiente llamada', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 404 }))
      .mockResolvedValueOnce(jsonResponse({ artists: ['ok'] }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.get('/artist', { query: 'x' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    await expect(client.get('/artist', { query: 'x' })).resolves.toEqual({ artists: ['ok'] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('no cachea una petición abortada y propaga el error de cancelación', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';

    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(abortError)
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.get('/artist', { query: 'x' }, { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    await expect(client.get('/artist', { query: 'x' })).resolves.toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('reintentos ante 503 de MusicBrainz', () => {
  it('se recupera de un 503 transitorio tras reintentar', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(jsonResponse({}, { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(jsonResponse({ artists: [{ id: 'mbid-1', name: 'Radiohead' }] }));
    const { client } = createTestClient({ fetchImpl });

    const artists = await client.searchArtists('Radiohead');

    expect(artists).toEqual([{ id: 'mbid-1', name: 'Radiohead' }]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('agota los reintentos configurados ante un 503 persistente y lanza ApiError sin cachear', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({}, { status: 503, headers: { 'retry-after': '0' } }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.searchArtists('Radiohead')).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1 + config.limits.musicbrainzRetries);
  });
});

describe('searchArtists', () => {
  /** URL de la primera llamada al fetch simulado. */
  const firstCalledUrl = (fetchImpl) => new URL(fetchImpl.mock.calls[0][0]);

  it('busca en /artist con query, limit por defecto y fmt=json, y devuelve los artistas', async () => {
    const artists = [{ id: 'mbid-1', name: 'Radiohead', country: 'GB' }];
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists }));
    const { client } = createTestClient({ fetchImpl });

    const result = await client.searchArtists('Radiohead');

    expect(result).toEqual(artists);
    const calledUrl = firstCalledUrl(fetchImpl);
    expect(calledUrl.origin + calledUrl.pathname).toBe('https://musicbrainz.org/ws/2/artist');
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(calledUrl.searchParams.get('query')).toBe('Radiohead');
    expect(calledUrl.searchParams.get('limit')).toBe('10');
  });

  it('recorta el término de búsqueda antes de enviarlo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.searchArtists('  Radiohead  ');

    expect(firstCalledUrl(fetchImpl).searchParams.get('query')).toBe('Radiohead');
  });

  it.each([
    [5, '5'],
    [500, '100'],
    [0, '1'],
    [-5, '1'],
    [3.9, '3'],
    ['25', '25'],
    ['abc', '10'],
    [Number.NaN, '10'],
    [Number.POSITIVE_INFINITY, '10'],
    [Number.NEGATIVE_INFINITY, '10'],
    [null, '10'],
  ])('normaliza el límite %o a limit=%s', async (limit, expected) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.searchArtists('Radiohead', { limit });

    expect(firstCalledUrl(fetchImpl).searchParams.get('limit')).toBe(expected);
  });

  it.each(['', 'a', '   ', ' a ', null, undefined])(
    'no consulta la red con el término %o',
    async (query) => {
      const fetchImpl = vi.fn();
      const { client, limiter } = createTestClient({ fetchImpl });

      await expect(client.searchArtists(query)).resolves.toEqual([]);

      expect(fetchImpl).not.toHaveBeenCalled();
      expect(limiter.schedule).not.toHaveBeenCalled();
    },
  );

  it('devuelve [] si la respuesta no trae un array artists', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ count: 0 }))
      .mockResolvedValueOnce(jsonResponse({ artists: null }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.searchArtists('Radiohead')).resolves.toEqual([]);
    await expect(client.searchArtists('Portishead')).resolves.toEqual([]);
  });

  it('propaga los errores HTTP como ApiError', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, { status: 404 }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.searchArtists('Radiohead')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
  });

  it('pasa el AbortSignal al fetch y propaga la cancelación', async () => {
    const controller = new AbortController();
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';
    const fetchImpl = vi.fn().mockRejectedValue(abortError);
    const { client } = createTestClient({ fetchImpl });

    controller.abort();

    await expect(client.searchArtists('Radiohead', { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it('espacia las peticiones consecutivas con el rate limiter real (tiempo simulado)', async () => {
    let current = 0;
    const waits = [];
    const starts = [];
    const limiter = createRateLimiter({
      minIntervalMs: 1100,
      now: () => current,
      sleep: async (ms) => {
        waits.push(ms);
        current += ms;
      },
    });
    const fetchImpl = vi.fn(async (url) => {
      starts.push(current);
      return jsonResponse({ artists: [{ id: url }] });
    });
    const client = createMusicBrainzClient({
      fetchImpl,
      limiter,
      cache: createCache({ ttlMs: 60_000 }),
    });

    await Promise.all([client.searchArtists('Radiohead'), client.searchArtists('Portishead')]);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(starts).toEqual([0, 1100]);
    expect(waits).toEqual([1100]);
  });
});

describe('getArtist', () => {
  const RAW_ARTIST = {
    id: 'mbid-1',
    name: 'Radiohead',
    type: 'Group',
    country: 'GB',
    disambiguation: '',
    'life-span': { begin: '1985', ended: null },
  };

  it('llama a /artist/<mbid>?fmt=json y devuelve el artista crudo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_ARTIST));
    const { client } = createTestClient({ fetchImpl });

    const artist = await client.getArtist('mbid-1');

    expect(artist).toStrictEqual(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://musicbrainz.org/ws/2/artist/mbid-1',
    );
    expect([...calledUrl.searchParams.keys()]).toStrictEqual(['fmt']);
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('recorta el MBID y lo codifica en la ruta', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_ARTIST));
    const { client } = createTestClient({ fetchImpl });

    await client.getArtist('  mbid/con espacio  ');

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.pathname).toBe('/ws/2/artist/mbid%2Fcon%20espacio');
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
  });

  it('reutiliza la caché en llamadas repetidas al mismo artista', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_ARTIST));
    const { client } = createTestClient({ fetchImpl });

    const first = await client.getArtist('mbid-1');
    const second = await client.getArtist('mbid-1');

    expect(first).toStrictEqual(RAW_ARTIST);
    expect(second).toStrictEqual(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('propaga un 404 como ApiError sin reintentar y sin cachearlo', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 404 }))
      .mockResolvedValueOnce(jsonResponse(RAW_ARTIST));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.getArtist('mbid-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    await expect(client.getArtist('mbid-1')).resolves.toStrictEqual(RAW_ARTIST);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rechaza con TypeError y mensaje propio si el MBID es %s', async (_caso, mbid) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.getArtist(mbid)).rejects.toThrow(TypeError);
    await expect(client.getArtist(mbid)).rejects.toThrow('getArtist: se esperaba un MBID no vacío');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(limiter.schedule).not.toHaveBeenCalled();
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

    await import('@/services/musicbrainz/client.js');

    expect(vi.getTimerCount()).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
