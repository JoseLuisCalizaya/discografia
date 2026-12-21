import { config } from '@/config/index.js';
import { createCache } from '@/lib/cache.js';
import { fetchJson } from '@/lib/http.js';
import { createRateLimiter } from '@/lib/rate-limiter.js';

/**
 * Cliente de la Web API de MusicBrainz (https://musicbrainz.org/doc/MusicBrainz_API).
 *
 * Este módulo solo construye URLs, pagina y hace las peticiones; la
 * normalización de respuestas vive en `./mappers.js`.
 *
 * Reglas de la API que se aplican aquí:
 *  - Máximo 1 petición por segundo por IP → una única cola compartida (`defaultLimiter`).
 *  - Reintentos y `Retry-After` → los aporta `fetchJson`.
 *  - Caché por URL completa (`defaultCache`) para no repetir peticiones idénticas.
 */

/**
 * Limitador y caché compartidos por todas las instancias del cliente: si cada
 * instancia creara los suyos, el límite de 1 req/s por IP se incumpliría.
 * Ninguno de los dos programa temporizadores al construirse (import inerte).
 */
const defaultLimiter = createRateLimiter({
  minIntervalMs: config.limits.musicbrainzMinIntervalMs,
});
const defaultCache = createCache({ ttlMs: config.limits.cacheTtlMs });

/**
 * @typedef {object} MusicBrainzClient
 * @property {(path: string, params?: Record<string, string | number>, options?: { signal?: AbortSignal }) => Promise<any>} get
 */

/**
 * Crea un cliente de MusicBrainz.
 *
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   limiter?: { schedule: (task: () => unknown) => Promise<unknown> },
 *   cache?: { get: (key: string) => unknown, set: (key: string, value: unknown) => unknown },
 * }} [deps]
 * @returns {MusicBrainzClient}
 */
export function createMusicBrainzClient({
  fetchImpl,
  limiter = defaultLimiter,
  cache = defaultCache,
} = {}) {
  /**
   * Petición GET a la API con `fmt=json`, caché por URL y rate limiting.
   *
   * `fetchImpl` se reenvía sin valor por defecto: si es `undefined`, `fetchJson`
   * resuelve `globalThis.fetch` en cada llamada (los stubs de tests posteriores
   * al import funcionan también con la instancia compartida `musicbrainzClient`).
   * Los errores no se cachean.
   *
   * @param {string} path Ruta relativa a la base, p. ej. `/artist`.
   * @param {Record<string, string | number>} [params]
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} cuerpo JSON de la respuesta
   */
  async function get(path, params = {}, { signal } = {}) {
    const url = new URL(`${config.apis.musicbrainzBaseUrl}${path}`);
    url.searchParams.set('fmt', 'json');
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    const href = url.toString();
    const cached = cache.get(href);
    if (cached !== undefined) return cached;

    const body = await limiter.schedule(() => fetchJson(href, { fetchImpl, signal }));
    cache.set(href, body);
    return body;
  }

  return { get };
}

/** Instancia compartida por la aplicación (la usará `services/catalog.js`). */
export const musicbrainzClient = createMusicBrainzClient();
