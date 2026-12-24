import { config } from '@/config/index.js';
import { createCache } from '@/lib/cache.js';
import { fetchJson } from '@/lib/http.js';
import { createRateLimiter } from '@/lib/rate-limiter.js';

/**
 * Cliente mínimo de TheAudioDB (complemento opcional para fotos de artistas).
 *
 * Documentación: https://www.theaudiodb.com/free_music_api
 * Base URL: `config.apis.theaudiodbBaseUrl` (https://www.theaudiodb.com/api/v1/json)
 * Clave: `config.apis.theaudiodbKey` (la clave pública gratuita es `123`).
 *
 * Implementado:
 *  - `getArtistByMbid(mbid, { signal })` para resolver la ficha exacta de un
 *    artista por su MBID de MusicBrainz:
 *    `GET /<key>/artist-mb.php?i=<mbid>`.
 *
 * Reglas:
 *  - 30 peticiones por minuto → cola compartida de 2,1 s
 *    (`config.limits.theaudiodbMinIntervalMs`) y caché por URL completa.
 *  - Si no hay artista o el MBID está vacío devuelve `null` sin lanzar error.
 *  - La normalización a `imageUrl` (y la validación de URL) vive en
 *    `./mappers.js`; este módulo solo construye la URL y hace la petición.
 */

/**
 * Limitador y caché compartidos por todas las instancias del cliente: si cada
 * instancia creara los suyos, el límite por IP se incumpliría. Ninguno de los
 * dos programa temporizadores al construirse (import inerte).
 */
const defaultLimiter = createRateLimiter({
  minIntervalMs: config.limits.theaudiodbMinIntervalMs,
});
const defaultCache = createCache({ ttlMs: config.limits.cacheTtlMs });

/**
 * @typedef {object} TheAudioDbClient
 * @property {(path: string, params?: Record<string, string | number>, options?: { signal?: AbortSignal }) => Promise<any>} get
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any> | null>} getArtistByMbid
 */

/**
 * Crea un cliente de TheAudioDB.
 *
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   limiter?: { schedule: (task: () => unknown) => Promise<unknown> },
 *   cache?: { get: (key: string) => unknown, set: (key: string, value: unknown) => unknown },
 * }} [deps]
 * @returns {TheAudioDbClient}
 */
export function createTheAudioDbClient({
  fetchImpl,
  limiter = defaultLimiter,
  cache = defaultCache,
} = {}) {
  /**
   * Petición GET con caché por URL y rate limiting compartido.
   *
   * @param {string} path Ruta relativa a la clave, p. ej. `/artist-mb.php`.
   * @param {Record<string, string | number>} [params]
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<any>} cuerpo JSON de la respuesta
   */
  async function get(path, params = {}, { signal } = {}) {
    const base = String(config.apis.theaudiodbBaseUrl ?? '').replace(/\/+$/, '');
    const key = String(config.apis.theaudiodbKey ?? '').trim() || '123';
    const url = new URL(`${base}/${encodeURIComponent(key)}${path}`);

    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(name, String(value));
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
   * Ficha cruda de un artista por su MBID de MusicBrainz:
   * `GET /<key>/artist-mb.php?i=<mbid>`.
   *
   * - Recorta el MBID; si queda vacío devuelve `null` sin red ni limiter.
   * - Devuelve el primer objeto de `artists` o `null` si la API responde
   *   `artists: null`, un array vacío o algo que no es un objeto.
   * - Los errores HTTP/red (`ApiError`) y la cancelación se propagan sin
   *   envolver; `findArtistImage`/la vista deciden ignorarlos porque la foto es
   *   opcional.
   *
   * @param {string} mbid MBID del artista en MusicBrainz.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<Record<string, any> | null>}
   */
  async function getArtistByMbid(mbid, { signal } = {}) {
    const id = String(mbid ?? '').trim();
    if (id === '') return null;

    const body = await get('/artist-mb.php', { i: id }, { signal });
    const artists = Array.isArray(body?.artists) ? body.artists : [];
    const first = artists[0];
    return first && typeof first === 'object' && !Array.isArray(first) ? first : null;
  }

  return { get, getArtistByMbid };
}

/** Instancia compartida por `services/catalog.js`. */
export const theaudiodbClient = createTheAudioDbClient();
