import { config } from '@/config/index.js';
import { createCache } from '@/lib/cache.js';
import { fetchJson } from '@/lib/http.js';
import { createRateLimiter } from '@/lib/rate-limiter.js';

/**
 * Cliente de la iTunes Search API (complemento opcional).
 *
 * Documentación: https://performance-partners.apple.com/search-api
 * Base URL: `config.apis.itunesBaseUrl` (https://itunes.apple.com)
 *
 * Implementado (Fase 5):
 *  - `searchSongs(term, { limit, country, signal })` para previews de 30 s
 *    (`GET /search?term=…&entity=song&country=…&limit=…`).
 *
 * Pendiente/futuro:
 *  - Portada de respaldo con `lookup?entity=album` y artwork.
 *
 * Reglas:
 *  - ~20 peticiones por minuto por IP → una única cola compartida de 3 s
 *    (`config.limits.itunesMinIntervalMs`) y caché por URL completa.
 *  - `country` usa `config.defaultMarket` (los resultados dependen de la tienda).
 *  - Términos de Apple: metadatos, artwork y previews se usan para promocionar el
 *    contenido de la tienda; mostrar siempre un enlace a Apple Music.
 */

/**
 * Limitador y caché compartidos por todas las instancias del cliente: si cada
 * instancia creara los suyos, el límite de peticiones por IP se incumpliría.
 * Ninguno de los dos programa temporizadores al construirse (import inerte).
 */
const defaultLimiter = createRateLimiter({
  minIntervalMs: config.limits.itunesMinIntervalMs,
});
const defaultCache = createCache({ ttlMs: config.limits.cacheTtlMs });

/** Tienda por defecto normalizada (mayúsculas y sin espacios). */
const defaultCountry =
  String(config.defaultMarket ?? '')
    .trim()
    .toUpperCase() || 'ES';

/**
 * Entero acotado a [min, max]. `undefined`, `null`, `''`, valores no numéricos
 * e infinitos usan `fallback`; los negativos se acotan a `min` y los decimales
 * se truncan. Igual que `clampLimit` del cliente MusicBrainz (`0 → min`).
 *
 * @param {unknown} limit
 * @param {number} [fallback]
 * @param {number} [min]
 * @param {number} [max]
 * @returns {number}
 */
function clampLimit(limit, fallback = 25, min = 1, max = 200) {
  if (limit === null || limit === undefined || limit === '') return fallback;
  const n = Number(limit);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * @typedef {object} ItunesClient
 * @property {(path: string, params?: Record<string, string | number>, options?: { signal?: AbortSignal }) => Promise<any>} get
 * @property {(term: string, options?: { limit?: number, country?: string, signal?: AbortSignal }) => Promise<any[]>} searchSongs
 */

/**
 * Crea un cliente de la iTunes Search API.
 *
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   limiter?: { schedule: (task: () => unknown) => Promise<unknown> },
 *   cache?: { get: (key: string) => unknown, set: (key: string, value: unknown) => unknown },
 * }} [deps]
 * @returns {ItunesClient}
 */
export function createItunesClient({
  fetchImpl,
  limiter = defaultLimiter,
  cache = defaultCache,
} = {}) {
  /**
   * Petición GET con caché por URL y rate limiting compartido.
   *
   * @param {string} path Ruta relativa a la base, p. ej. `/search`.
   * @param {Record<string, string | number>} [params]
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} cuerpo JSON de la respuesta
   */
  async function get(path, params = {}, { signal } = {}) {
    const url = new URL(`${config.apis.itunesBaseUrl}${path}`);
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

  /**
   * Busca canciones en iTunes Search: `GET /search?term=…&entity=song&country=…&limit=…`.
   *
   * - `term` se recorta; si queda vacío devuelve `[]` sin red ni limiter.
   * - `country` se normaliza a mayúsculas con `trim`; vacío/null/undefined →
   *   tienda por defecto normalizada.
   * - `limit`: 25 por defecto, acotado a 1..200 (`0` → `1`, negativos → `1`).
   * - Devuelve el array crudo `results` (o `[]` si falta o no es array); la
   *   normalización a `Map<string, TrackPreview>` es responsabilidad de
   *   `./mappers.js`.
   *
   * @param {string} term Término de búsqueda (p. ej. `"Radiohead OK Computer"`).
   * @param {{ limit?: number, country?: string, signal?: AbortSignal }} [options]
   * @returns {Promise<any[]>} canciones crudas de iTunes
   */
  async function searchSongs(term, { limit = 25, country = defaultCountry, signal } = {}) {
    const cleanTerm = String(term ?? '').trim();
    if (cleanTerm === '') return [];

    const market =
      String(country ?? defaultCountry)
        .trim()
        .toUpperCase() || defaultCountry;

    const body = await get(
      '/search',
      {
        term: cleanTerm,
        entity: 'song',
        country: market,
        limit: clampLimit(limit),
      },
      { signal },
    );

    return Array.isArray(body?.results) ? body.results : [];
  }

  return { get, searchSongs };
}

/** Instancia compartida por `services/catalog.js`. */
export const itunesClient = createItunesClient();
