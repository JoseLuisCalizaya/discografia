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
 *  - Reintentos y `Retry-After` → los aporta `fetchJson`; se le pasan
 *    `config.limits.musicbrainzRetries` (4) y `musicbrainzRetryBaseDelayMs` (1 s)
 *    para absorber los 503 «busy» transitorios del límite global de MusicBrainz.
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
 * Normaliza el parámetro `limit` de búsqueda: entero acotado a [min, max].
 * `undefined`, `null`, `''`, valores no numéricos e infinitos usan `fallback`.
 *
 * @param {unknown} limit
 * @param {number} [fallback]
 * @param {number} [min]
 * @param {number} [max]
 * @returns {number}
 */
function clampLimit(limit, fallback = 10, min = 1, max = 100) {
  if (limit === null || limit === undefined || limit === '') return fallback;
  const n = Number(limit);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * @typedef {object} MusicBrainzClient
 * @property {(path: string, params?: Record<string, string | number>, options?: { signal?: AbortSignal }) => Promise<any>} get
 * @property {(query: string, options?: { limit?: number, signal?: AbortSignal }) => Promise<any[]>} searchArtists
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

    const body = await limiter.schedule(() =>
      fetchJson(href, {
        fetchImpl,
        signal,
        retries: config.limits.musicbrainzRetries,
        baseDelayMs: config.limits.musicbrainzRetryBaseDelayMs,
      }),
    );
    cache.set(href, body);
    return body;
  }

  /**
   * Busca artistas por nombre: `GET /artist?fmt=json&query=<term>&limit=<n>`.
   *
   * - Recorta el término y no consulta la red con menos de 2 caracteres.
   *   Decisión de producto: el autocompletado no busca con una sola letra, así
   *   que artistas como «X» quedan fuera de esta versión. Si se necesitan, la UI
   *   debería disparar la búsqueda con Enter y aquí añadir una opción
   *   (p. ej. `allowSingleChar`) en lugar de bajar el umbral global.
   * - `limit`: 10 por defecto, entero acotado a 1..100 (ver `clampLimit`).
   * - Devuelve el array crudo `artists` de MusicBrainz (vacío si no viene);
   *   la normalización a `Artist` es responsabilidad de `./mappers.js`.
   *
   * @param {string} query Término de búsqueda (nombre del artista).
   * @param {{ limit?: number, signal?: AbortSignal }} [options]
   * @returns {Promise<any[]>} artistas crudos de MusicBrainz
   */
  async function searchArtists(query, { limit = 10, signal } = {}) {
    const term = String(query ?? '').trim();
    if (term.length < 2) return [];

    const body = await get('/artist', { query: term, limit: clampLimit(limit) }, { signal });
    return Array.isArray(body?.artists) ? body.artists : [];
  }

  return { get, searchArtists };
}

/** Instancia compartida por la aplicación (la usará `services/catalog.js`). */
export const musicbrainzClient = createMusicBrainzClient();
