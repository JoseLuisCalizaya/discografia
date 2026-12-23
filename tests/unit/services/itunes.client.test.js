import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/config/index.js';
import { createCache } from '@/lib/cache.js';
import { createItunesClient, itunesClient } from '@/services/itunes/client.js';

/** Tienda por defecto tal y como la normaliza el cliente. */
const DEFAULT_COUNTRY =
  String(config.defaultMarket ?? '')
    .trim()
    .toUpperCase() || 'ES';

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
  const client = createItunesClient({
    fetchImpl: fetchImpl ?? vi.fn().mockResolvedValue(jsonResponse({ results: [] })),
    limiter,
    cache: cache ?? createCache({ ttlMs: 60_000 }),
  });
  return { client, limiter };
}

describe('createItunesClient', () => {
  it('exporta la instancia compartida itunesClient con get() y searchSongs()', () => {
    expect(typeof itunesClient.get).toBe('function');
    expect(typeof itunesClient.searchSongs).toBe('function');
  });

  it('busca en /search con term, entity=song, country y limit por defecto y devuelve results', async () => {
    const results = [{ trackName: 'Airbag', previewUrl: 'https://audio.example/airbag.m4a' }];
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ resultCount: 1, results }));
    const { client } = createTestClient({ fetchImpl });

    const songs = await client.searchSongs('Radiohead OK Computer');

    expect(songs).toStrictEqual(results);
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
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('recorta el término de búsqueda antes de enviarlo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ results: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.searchSongs('  Radiohead OK Computer  ');

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('term')).toBe('Radiohead OK Computer');
  });

  it.each(['', '   ', null, undefined])('no consulta la red con el término %o', async (term) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.searchSongs(term)).resolves.toStrictEqual([]);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(limiter.schedule).not.toHaveBeenCalled();
  });

  it.each([
    [0, '1'],
    ['0', '1'],
    [1, '1'],
    [3.9, '3'],
    ['25', '25'],
    [200, '200'],
    [500, '200'],
    [-5, '1'],
    ['', '25'],
    ['abc', '25'],
    [Number.NaN, '25'],
    [Number.POSITIVE_INFINITY, '25'],
    [Number.NEGATIVE_INFINITY, '25'],
    [null, '25'],
    [undefined, '25'],
  ])('normaliza el límite %o a limit=%s', async (limit, expected) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ results: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.searchSongs('Radiohead OK Computer', { limit });

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('limit')).toBe(expected);
  });

  it.each([
    ['mx', 'MX'],
    ['  us  ', 'US'],
    ['es', 'ES'],
    ['', DEFAULT_COUNTRY],
    ['   ', DEFAULT_COUNTRY],
    [null, DEFAULT_COUNTRY],
    [undefined, DEFAULT_COUNTRY],
  ])('normaliza el país %o a country=%s', async (country, expected) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ results: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.searchSongs('Radiohead OK Computer', { country });

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.searchParams.get('country')).toBe(expected);
  });

  it('reutiliza la caché en llamadas idénticas sin llamar al fetch ni al limitador', async () => {
    const results = [{ trackName: 'Airbag' }];
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ resultCount: 1, results }));
    const { client, limiter } = createTestClient({ fetchImpl });

    const first = await client.searchSongs('Radiohead OK Computer');
    const second = await client.searchSongs('Radiohead OK Computer');

    expect(first).toStrictEqual(results);
    expect(second).toStrictEqual(results);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(limiter.schedule).toHaveBeenCalledTimes(1);
  });

  it('pide de nuevo cuando cambia el término y cada petición pasa por el limitador', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ results: [] }));
    const { client, limiter } = createTestClient({ fetchImpl });

    await client.searchSongs('Radiohead OK Computer');
    await client.searchSongs('Portishead Dummy');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(limiter.schedule).toHaveBeenCalledTimes(2);
  });

  it('propaga errores HTTP como ApiError y no los cachea', async () => {
    const results = [{ trackName: 'Airbag' }];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 404 }))
      .mockResolvedValueOnce(jsonResponse({ resultCount: 1, results }));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.searchSongs('Radiohead OK Computer')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    await expect(client.searchSongs('Radiohead OK Computer')).resolves.toStrictEqual(results);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('pasa el AbortSignal al fetch y propaga la cancelación', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    const fetchImpl = vi.fn(async (_url, { signal } = {}) => {
      if (signal?.aborted) throw abortError;
      return jsonResponse({ results: [] });
    });
    const { client } = createTestClient({ fetchImpl });

    controller.abort();

    await expect(
      client.searchSongs('Radiohead OK Computer', { signal: controller.signal }),
    ).rejects.toBe(abortError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it('devuelve [] si la respuesta no trae un array results', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ resultCount: 0 }))
      .mockResolvedValueOnce(jsonResponse({ results: null }))
      .mockResolvedValueOnce(jsonResponse(null));
    const { client } = createTestClient({ fetchImpl });

    await expect(client.searchSongs('Radiohead')).resolves.toStrictEqual([]);
    await expect(client.searchSongs('Portishead')).resolves.toStrictEqual([]);
    await expect(client.searchSongs('Massive Attack')).resolves.toStrictEqual([]);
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

    await import('@/services/itunes/client.js');

    expect(vi.getTimerCount()).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
