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
 * Normaliza y valida un MBID para usarlo en una ruta.
 *
 * Solo se comprueba que no esté vacío: no se valida formato UUID a propósito.
 * Un ID con formato raro o inexistente lo rechaza la propia API con 404
 * (`ApiError`), y los tests pueden seguir usando ids cortos y legibles.
 *
 * @param {unknown} mbid
 * @param {string} method Nombre del método, para el mensaje de error.
 * @returns {string}
 * @throws {TypeError} si el MBID está vacío o solo tiene espacios.
 */
function requireMbid(mbid, method) {
  const id = String(mbid ?? '').trim();
  if (id === '') throw new TypeError(`${method}: se esperaba un MBID no vacío`);
  return id;
}

/**
 * @typedef {object} MusicBrainzClient
 * @property {(path: string, params?: Record<string, string | number>, options?: { signal?: AbortSignal }) => Promise<any>} get
 * @property {(query: string, options?: { limit?: number, signal?: AbortSignal }) => Promise<any[]>} searchArtists
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<any>} getArtist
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

  /**
   * Detalle de un artista: `GET /artist/<mbid>?fmt=json`.
   *
   * - Recorta el MBID y lo codifica en la ruta; si queda vacío rechaza con
   *   `TypeError` sin tocar la red (ver `requireMbid`).
   * - Devuelve el artista crudo de MusicBrainz; la normalización a `Artist` es
   *   responsabilidad de `./mappers.js` (`mapArtist`).
   * - Pasa por `get()`: caché por URL, rate limiting y reintentos. Un `404` llega
   *   como `ApiError` con `status: 404` (no se reintenta ni se cachea).
   *
   * @param {string} mbid MBID del artista.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} artista crudo de MusicBrainz
   */
  async function getArtist(mbid, { signal } = {}) {
    const id = requireMbid(mbid, 'getArtist');
    return get(`/artist/${encodeURIComponent(id)}`, {}, { signal });
  }

  return { get, searchArtists, getArtist };
}

/** Instancia compartida por la aplicación (la usará `services/catalog.js`). */
export const musicbrainzClient = createMusicBrainzClient();
