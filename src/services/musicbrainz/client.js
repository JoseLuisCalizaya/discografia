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
 * @property {(mbid: string, options?: { signal?: AbortSignal, limit?: number, maxPages?: number }) => Promise<any[]>} getReleaseGroups
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<any>} getReleaseGroup
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<any>} getRelease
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

  /**
   * Discografía de un artista como release groups crudos de MusicBrainz.
   *
   * Recorre `GET /release-group?artist=<mbid>&release-group-status=website-default
   * &limit=<n>&offset=<m>`, acumulando páginas hasta completar `release-group-count`
   * o alcanzar `maxPages` (tope de seguridad; por defecto 20 → hasta 2000 grupos).
   * Cada página pasa por `get()` (caché + rate limit + reintentos) y recibe `signal`.
   *
   * - `offset` es el número de grupos ya acumulados (no `page × limit`): si una
   *   página intermedia viniera más corta, la siguiente continúa donde terminó.
   * - `release-group-count` solo se acepta si es un número finito ≥ 0; si falta
   *   (o es `null`, `''`, etc.) el bucle sigue hasta una página vacía o `maxPages`.
   * - `maxPages`: cualquier valor no válido (`undefined`, `null`, `''`, `'abc'`,
   *   `NaN`, `±Infinity` o `0`) usa 20; los negativos se acotan a 1 y los
   *   decimales se truncan (3.9 → 3).
   * - Un error o cancelación en cualquier página se propaga y aborta el bucle.
   *
   * @param {string} mbid MBID del artista.
   * @param {{ signal?: AbortSignal, limit?: number, maxPages?: number }} [options]
   * @returns {Promise<any[]>} release groups crudos (sin normalizar), en orden de la API
   */
  async function getReleaseGroups(mbid, { signal, limit = 100, maxPages = 20 } = {}) {
    const id = requireMbid(mbid, 'getReleaseGroups');
    const pageSize = clampLimit(limit, 100, 1, 100);

    // maxPages: inválido (undefined, null, '', 'abc', NaN, ±Infinity o 0) → 20;
    // negativos → 1; decimales → truncados.
    const rawMaxPages = Number(maxPages);
    const pageLimit =
      Number.isFinite(rawMaxPages) && rawMaxPages !== 0 ? Math.max(1, Math.trunc(rawMaxPages)) : 20;

    /** @type {any[]} */
    const groups = [];
    let total = Number.POSITIVE_INFINITY;

    for (let page = 0; page < pageLimit; page += 1) {
      const body = await get(
        '/release-group',
        {
          artist: id,
          'release-group-status': 'website-default',
          limit: pageSize,
          offset: groups.length,
        },
        { signal },
      );

      const batch = Array.isArray(body?.['release-groups']) ? body['release-groups'] : [];
      const rawCount = body?.['release-group-count'];
      if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0) {
        total = rawCount;
      }

      groups.push(...batch);
      if (batch.length === 0 || groups.length >= total) break;
    }

    return groups;
  }

  /**
   * Detalle de un release group: `GET /release-group/<mbid>?inc=releases+artist-credits&fmt=json`.
   *
   * - Recorta el MBID y lo codifica en la ruta; si queda vacío rechaza con
   *   `TypeError` sin tocar la red (ver `requireMbid`).
   * - Pide `inc=releases+artist-credits` para que el crudo incluya el array
   *   `releases` del grupo (del que `mappers › selectRelease` elegirá después el
   *   release oficial) y `artist-credit` (sin él, MusicBrainz no lo devuelve y
   *   la cabecera caería en «Artista desconocido»).
   * - Devuelve la respuesta cruda de MusicBrainz sin normalizar; la conversión a
   *   `AlbumDetail` es responsabilidad de `./mappers.js`.
   * - Pasa por `get()`: caché por URL, rate limiting y reintentos. Un `404` llega
   *   como `ApiError` con `status: 404` (no se reintenta ni se cachea).
   *
   * @param {string} mbid MBID del release group.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} release group crudo con `releases` y `artist-credit`
   */
  async function getReleaseGroup(mbid, { signal } = {}) {
    const id = requireMbid(mbid, 'getReleaseGroup');
    return get(
      `/release-group/${encodeURIComponent(id)}`,
      { inc: 'releases+artist-credits' },
      { signal },
    );
  }

  /**
   * Detalle de un release: `GET /release/<mbid>?inc=recordings+artist-credits+labels&fmt=json`.
   *
   * - Recorta el MBID y lo codifica en la ruta; si queda vacío rechaza con
   *   `TypeError` sin tocar la red (ver `requireMbid`).
   * - Pide `inc=recordings+artist-credits+labels` para que el crudo incluya
   *   `media` con sus `tracks`, `artist-credit` como respaldo del grupo y
   *   `label-info`, datos que `mappers › mapAlbumDetail` normalizará a
   *   `AlbumDetail` + `Track[]`.
   * - Devuelve el JSON crudo sin normalizar.
   * - Pasa por `get()`: caché por URL, rate limiting y reintentos. Un `404` llega
   *   como `ApiError` con `status: 404` (no se reintenta ni se cachea).
   *
   * @param {string} mbid MBID del release.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} release crudo con `media`/`tracks`, `artist-credit` y `label-info`
   */
  async function getRelease(mbid, { signal } = {}) {
    const id = requireMbid(mbid, 'getRelease');
    return get(
      `/release/${encodeURIComponent(id)}`,
      { inc: 'recordings+artist-credits+labels' },
      { signal },
    );
  }

  return { get, searchArtists, getArtist, getReleaseGroups, getReleaseGroup, getRelease };
}

/** Instancia compartida por la aplicación (la usará `services/catalog.js`). */
export const musicbrainzClient = createMusicBrainzClient();
