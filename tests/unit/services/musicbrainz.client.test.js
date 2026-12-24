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

/** `count` release groups crudos con ids correlativos. */
const makeRawGroups = (count, start = 0) =>
  Array.from({ length: count }, (_, i) => ({
    id: `rg-${start + i}`,
    title: `Álbum ${start + i}`,
  }));

/** `fetch` simulado que sirve páginas de un catálogo de `total` elementos según offset/limit. */
function pagedFetch(total) {
  return vi.fn(async (url) => {
    const { searchParams } = new URL(url);
    const offset = Number(searchParams.get('offset'));
    const limit = Number(searchParams.get('limit'));
    const pageSize = Math.max(0, Math.min(limit, total - offset));
    return jsonResponse({
      'release-group-count': total,
      'release-group-offset': offset,
      'release-groups': makeRawGroups(pageSize, offset),
    });
  });
}

/** Parámetros de cada llamada al `fetch` simulado, ya parseados. */
const calledParams = (fetchImpl) =>
  fetchImpl.mock.calls.map(([url]) => Object.fromEntries(new URL(url).searchParams));

describe('getReleaseGroups › paginación', () => {
  it('una sola página: envía los parámetros del browse y devuelve los grupos crudos en orden', async () => {
    const fetchImpl = pagedFetch(2);
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(groups).toStrictEqual(makeRawGroups(2, 0));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(calledParams(fetchImpl)).toStrictEqual([
      {
        fmt: 'json',
        artist: 'mbid-1',
        'release-group-status': 'website-default',
        limit: '100',
        offset: '0',
      },
    ]);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.pathname).toBe('/ws/2/release-group');
  });

  it('recorre todas las páginas (250 grupos → 3 páginas) y conserva el orden', async () => {
    const fetchImpl = pagedFetch(250);
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(calledParams(fetchImpl).map((params) => [params.limit, params.offset])).toStrictEqual([
      ['100', '0'],
      ['100', '100'],
      ['100', '200'],
    ]);
    expect(groups).toHaveLength(250);
    expect(groups[0].id).toBe('rg-0');
    expect(groups[249].id).toBe('rg-249');
  });

  it('se detiene al alcanzar release-group-count (200 grupos → 2 páginas, sin página vacía extra)', async () => {
    const fetchImpl = pagedFetch(200);
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(calledParams(fetchImpl).map((params) => params.offset)).toStrictEqual(['0', '100']);
    expect(groups).toHaveLength(200);
  });

  it('respeta un limit personalizado y lo acota a 100', async () => {
    const custom = pagedFetch(120);
    const groups = await createTestClient({ fetchImpl: custom }).client.getReleaseGroups('mbid-1', {
      limit: 50,
    });

    expect(calledParams(custom).map((params) => [params.limit, params.offset])).toStrictEqual([
      ['50', '0'],
      ['50', '50'],
      ['50', '100'],
    ]);
    expect(groups).toHaveLength(120);

    const huge = pagedFetch(150);
    await createTestClient({ fetchImpl: huge }).client.getReleaseGroups('mbid-1', { limit: 500 });
    const hugeParams = calledParams(huge);
    expect(hugeParams.map((params) => params.limit)).toStrictEqual(['100', '100']);
    expect(hugeParams.map((params) => params.offset)).toStrictEqual(['0', '100']);
  });

  it.each([
    ['0 (inválido → 20)', 0, 20],
    ['negativo (-3 → 1)', -3, 1],
    ['decimal (3.9 → 3)', 3.9, 3],
    ['Infinity (inválido → 20)', Number.POSITIVE_INFINITY, 20],
    ["'abc' (inválido → 20)", 'abc', 20],
    ['undefined (por defecto → 20)', undefined, 20],
  ])('maxPages: %s', async (_caso, maxPages, expectedPages) => {
    // Fake «sin fin»: siempre 100 grupos y un total enorme, así manda el tope maxPages.
    const fetchImpl = vi.fn(async (url) => {
      const { searchParams } = new URL(url);
      const offset = Number(searchParams.get('offset'));
      return jsonResponse({
        'release-group-count': 9999,
        'release-groups': makeRawGroups(100, offset),
      });
    });
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1', { maxPages });

    expect(fetchImpl).toHaveBeenCalledTimes(expectedPages);
    expect(groups).toHaveLength(expectedPages * 100);
  });
});

describe('getReleaseGroups › casos límite', () => {
  it('catálogo vacío: una llamada y []', async () => {
    const fetchImpl = pagedFetch(0);
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(groups).toStrictEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(calledParams(fetchImpl)[0]).toMatchObject({ offset: '0', limit: '100' });
  });

  it.each([
    ['objeto vacío', {}],
    ['release-groups null', { 'release-groups': null }],
  ])('respuesta sin campos útiles (%s) → []', async (_caso, body) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(body));
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(groups).toStrictEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['null', null],
    ['cadena vacía', ''],
  ])('ignora release-group-count si no es un número (%s)', async (_caso, countValue) => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          'release-group-count': countValue,
          'release-groups': makeRawGroups(100, 0),
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          'release-group-count': countValue,
          'release-groups': makeRawGroups(50, 100),
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ 'release-group-count': countValue, 'release-groups': [] }),
      );
    const { client } = createTestClient({ fetchImpl });

    const groups = await client.getReleaseGroups('mbid-1');

    expect(groups).toHaveLength(150);
    expect(groups[149].id).toBe('rg-149');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rechaza con TypeError y mensaje propio si el MBID es %s', async (_caso, mbid) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.getReleaseGroups(mbid)).rejects.toThrow(TypeError);
    await expect(client.getReleaseGroups(mbid)).rejects.toThrow(
      'getReleaseGroups: se esperaba un MBID no vacío',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(limiter.schedule).not.toHaveBeenCalled();
  });

  it('propaga la cancelación con AbortSignal (incluso entre páginas)', async () => {
    const controller = new AbortController();
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';
    const fetchImpl = vi.fn(async (url, { signal } = {}) => {
      const offset = Number(new URL(url).searchParams.get('offset'));
      if (offset === 0) {
        controller.abort(); // la segunda página ya saldrá cancelada
        return jsonResponse({
          'release-group-count': 250,
          'release-groups': makeRawGroups(100, 0),
        });
      }
      if (signal?.aborted) throw abortError;
      return jsonResponse({
        'release-group-count': 250,
        'release-groups': makeRawGroups(100, 100),
      });
    });
    const { client } = createTestClient({ fetchImpl });

    await expect(client.getReleaseGroups('mbid-1', { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    // La página 2 llega a invocar fetchImpl (que rechaza al ver signal.aborted).
    // Si get()/limiter incorporaran un corte temprano con signal.throwIfAborted(),
    // este número pasaría a 1 y el test se actualizaría (mejor aún en producción).
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][1].signal).toBe(controller.signal);
  });

  it('propaga un error HTTP en una página intermedia; al reintentar solo repite la página fallida', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ 'release-group-count': 150, 'release-groups': makeRawGroups(100, 0) }),
      )
      .mockResolvedValueOnce(jsonResponse({}, { status: 404 }))
      .mockResolvedValueOnce(
        jsonResponse({ 'release-group-count': 150, 'release-groups': makeRawGroups(50, 100) }),
      );
    const { client } = createTestClient({ fetchImpl });

    await expect(client.getReleaseGroups('mbid-1')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(calledParams(fetchImpl).map((params) => params.offset)).toStrictEqual(['0', '100']);

    // La página 1 (offset=0) quedó en caché; la 2 (404) no.
    // El reintento solo vuelve a pedir la página 2 y completa los 150 grupos.
    const groups = await client.getReleaseGroups('mbid-1');
    expect(groups).toHaveLength(150);
    expect(groups[0].id).toBe('rg-0');
    expect(groups[149].id).toBe('rg-149');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(calledParams(fetchImpl).map((params) => params.offset)).toStrictEqual([
      '0',
      '100',
      '100',
    ]);
  });

  it('reutiliza la caché de todas las páginas en llamadas posteriores', async () => {
    const fetchImpl = pagedFetch(250);
    const { client } = createTestClient({ fetchImpl });

    const first = await client.getReleaseGroups('mbid-1');
    const second = await client.getReleaseGroups('mbid-1');

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(first).toHaveLength(250);
    expect(second).toStrictEqual(first);
  });
});

describe('getReleaseGroup', () => {
  const RAW_GROUP = {
    id: 'rg-1',
    title: 'OK Computer',
    'primary-type': 'Album',
    releases: [{ id: 'rel-1', status: 'Official', date: '1997-05-21' }],
  };

  it('llama a /release-group/<mbid> con inc=releases+artist-credits y devuelve el crudo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_GROUP));
    const { client } = createTestClient({ fetchImpl });

    const group = await client.getReleaseGroup('rg-1');

    expect(group).toStrictEqual(RAW_GROUP);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://musicbrainz.org/ws/2/release-group/rg-1',
    );
    expect([...calledUrl.searchParams.keys()]).toStrictEqual(['fmt', 'inc']);
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(calledUrl.searchParams.get('inc')).toBe('releases+artist-credits');
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('recorta el MBID y lo codifica en la ruta', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_GROUP));
    const { client } = createTestClient({ fetchImpl });

    await client.getReleaseGroup('  rg/con espacio  ');

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.pathname).toBe('/ws/2/release-group/rg%2Fcon%20espacio');
    expect(calledUrl.searchParams.get('inc')).toBe('releases+artist-credits');
  });

  it('pasa el AbortSignal al fetch y propaga la cancelación', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    const fetchImpl = vi.fn(async (_url, { signal } = {}) => {
      if (signal?.aborted) throw abortError;
      return jsonResponse(RAW_GROUP);
    });
    const { client } = createTestClient({ fetchImpl });

    controller.abort();

    await expect(client.getReleaseGroup('rg-1', { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rechaza con TypeError y mensaje propio si el MBID es %s', async (_caso, mbid) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.getReleaseGroup(mbid)).rejects.toThrow(TypeError);
    await expect(client.getReleaseGroup(mbid)).rejects.toThrow(
      'getReleaseGroup: se esperaba un MBID no vacío',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(limiter.schedule).not.toHaveBeenCalled();
  });
});

describe('getRelease', () => {
  const RAW_RELEASE = {
    id: 'rel-1',
    title: 'OK Computer',
    date: '1997-05-21',
    media: [
      {
        position: 1,
        tracks: [{ position: 1, title: 'Airbag', length: 284000 }],
      },
    ],
  };

  it('llama a /release/<mbid> con inc=recordings+artist-credits+labels y devuelve el crudo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_RELEASE));
    const { client } = createTestClient({ fetchImpl });

    const release = await client.getRelease('rel-1');

    expect(release).toStrictEqual(RAW_RELEASE);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://musicbrainz.org/ws/2/release/rel-1',
    );
    expect([...calledUrl.searchParams.keys()]).toStrictEqual(['fmt', 'inc']);
    expect(calledUrl.searchParams.get('fmt')).toBe('json');
    expect(calledUrl.searchParams.get('inc')).toBe('recordings+artist-credits+labels');
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('recorta el MBID y lo codifica en la ruta', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(RAW_RELEASE));
    const { client } = createTestClient({ fetchImpl });

    await client.getRelease('  rel/con espacio  ');

    const calledUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(calledUrl.pathname).toBe('/ws/2/release/rel%2Fcon%20espacio');
    expect(calledUrl.searchParams.get('inc')).toBe('recordings+artist-credits+labels');
  });

  it('pasa el AbortSignal al fetch y propaga la cancelación', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    const fetchImpl = vi.fn(async (_url, { signal } = {}) => {
      if (signal?.aborted) throw abortError;
      return jsonResponse(RAW_RELEASE);
    });
    const { client } = createTestClient({ fetchImpl });

    controller.abort();

    await expect(client.getRelease('rel-1', { signal: controller.signal })).rejects.toBe(
      abortError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
  ])('rechaza con TypeError y mensaje propio si el MBID es %s', async (_caso, mbid) => {
    const fetchImpl = vi.fn();
    const { client, limiter } = createTestClient({ fetchImpl });

    await expect(client.getRelease(mbid)).rejects.toThrow(TypeError);
    await expect(client.getRelease(mbid)).rejects.toThrow(
      'getRelease: se esperaba un MBID no vacío',
    );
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
