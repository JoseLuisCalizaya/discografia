import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCache } from '@/lib/cache.js';
import { createMusicBrainzClient, musicbrainzClient } from '@/services/musicbrainz/client.js';

/** Respuesta mínima tipo `fetch` para las pruebas. */
function jsonResponse(body, { status = 200 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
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
  it('exporta la instancia compartida musicbrainzClient con get()', () => {
    expect(typeof musicbrainzClient.get).toBe('function');
  });

  it('construye la URL con fmt=json y codifica los parámetros', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));
    const { client } = createTestClient({ fetchImpl });

    await client.get('/artist', { query: 'Soda Stereo & Niños', limit: 10 });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://musicbrainz.org/ws/2/artist?fmt=json&query=Soda+Stereo+%26+Ni%C3%B1os&limit=10',
    );
    expect(fetchImpl.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
      signal: undefined,
    });
  });

  it('omite los parámetros undefined o null', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}));
    const { client } = createTestClient({ fetchImpl });

    await client.get('/artist', { query: 'Radiohead', offset: undefined, limit: 10 });

    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://musicbrainz.org/ws/2/artist?fmt=json&query=Radiohead&limit=10',
    );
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
