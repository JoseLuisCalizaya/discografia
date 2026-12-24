/**
 * Configuración pública de la aplicación.
 *
 * Vite solo expone al navegador las variables de entorno que empiezan por `VITE_`.
 * Aquí no hay secretos: las APIs elegidas (MusicBrainz, Cover Art Archive, iTunes
 * y TheAudioDB con su clave pública compartida) son abiertas. Los valores por
 * defecto permiten arrancar sin crear un `.env`.
 */

const env = import.meta.env;

export const config = Object.freeze({
  appName: env.VITE_APP_NAME ?? 'Discografía',
  /** Código ISO 3166-1 alpha-2 del país/tienda por defecto (p. ej. ES, MX, US). */
  defaultMarket: String(env.VITE_DEFAULT_MARKET ?? 'ES').toUpperCase(),

  apis: Object.freeze({
    musicbrainzBaseUrl: env.VITE_MUSICBRAINZ_BASE_URL ?? 'https://musicbrainz.org/ws/2',
    coverArtBaseUrl: env.VITE_COVERART_BASE_URL ?? 'https://coverartarchive.org',
    itunesBaseUrl: env.VITE_ITUNES_BASE_URL ?? 'https://itunes.apple.com',
    theaudiodbBaseUrl: env.VITE_THEAUDIODB_BASE_URL ?? 'https://www.theaudiodb.com/api/v1/json',
    /** Clave pública gratuita de TheAudioDB (no es un secreto). */
    theaudiodbKey: String(env.VITE_THEAUDIODB_KEY ?? '123').trim() || '123',
  }),

  limits: Object.freeze({
    /** MusicBrainz: máximo 1 petición por segundo por IP (se añade margen). */
    musicbrainzMinIntervalMs: 1100,
    /**
     * Reintentos de MusicBrainz ante errores de red, 429 o 5xx. Sus 503 «busy»
     * (límite global) son frecuentes y transitorios: con `Retry-After: 1` esto
     * da hasta ~4 s de margen antes de mostrar el error al usuario.
     */
    musicbrainzRetries: 4,
    /** Espera base del backoff exponencial cuando la respuesta no trae `Retry-After`. */
    musicbrainzRetryBaseDelayMs: 1000,
    /** iTunes Search: ~20 peticiones por minuto por IP. */
    itunesMinIntervalMs: 3000,
    /** TheAudioDB: 30 peticiones por minuto con la clave pública gratuita. */
    theaudiodbMinIntervalMs: 2100,
    /** Tiempo de vida de las respuestas de catálogo en la caché en memoria. */
    cacheTtlMs: 10 * 60 * 1000,
    /** Espera del buscador antes de lanzar la petición. */
    searchDebounceMs: 350,
  }),
});
