import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/domain/errors.js';
import { fetchJson } from '@/lib/http.js';

/** Respuesta mínima tipo `fetch` para las pruebas. */
function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

describe('fetchJson', () => {
  it('devuelve el JSON en una respuesta 200', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ artists: [] }));

    await expect(fetchJson('https://api.test/artist', { fetchImpl })).resolves.toEqual({
      artists: [],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reintenta tras un 503 y devuelve el JSON del siguiente intento', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    await expect(
      fetchJson('https://api.test/x', { fetchImpl, retries: 1, baseDelayMs: 1 }),
    ).resolves.toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('respeta Retry-After en un 429 antes de reintentar', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { status: 429, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    await expect(
      fetchJson('https://api.test/x', { fetchImpl, retries: 1, baseDelayMs: 10_000 }),
    ).resolves.toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('no reintenta un 404 y lanza ApiError con status y url', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, { status: 404 }));

    const error = await fetchJson('https://api.test/x', { fetchImpl, baseDelayMs: 1 }).catch(
      (caught) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error.name).toBe('ApiError');
    expect(error.status).toBe(404);
    expect(error.url).toBe('https://api.test/x');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('lanza ApiError cuando se agotan los reintentos por error de red', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      fetchJson('https://api.test/x', { fetchImpl, retries: 2, baseDelayMs: 1 }),
    ).rejects.toMatchObject({ name: 'ApiError', status: 0 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('usa globalThis.fetch en cada llamada y le pasa this = globalThis', async () => {
    let receivedThis;
    const fetchSpy = vi.fn(function fakeFetch() {
      receivedThis = this;
      return Promise.resolve(jsonResponse({ ok: true }));
    });
    vi.stubGlobal('fetch', fetchSpy);

    try {
      await expect(fetchJson('https://api.test/x')).resolves.toEqual({ ok: true });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith('https://api.test/x', expect.any(Object));
      expect(receivedThis).toBe(globalThis);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('llama con this = globalThis aunque se inyecte un fetchImpl sin bind', async () => {
    let receivedThis;
    const unboundFetch = function fakeFetch() {
      receivedThis = this;
      return Promise.resolve(jsonResponse({ ok: true }));
    };

    await expect(fetchJson('https://api.test/x', { fetchImpl: unboundFetch })).resolves.toEqual({
      ok: true,
    });
    expect(receivedThis).toBe(globalThis);
  });
});
