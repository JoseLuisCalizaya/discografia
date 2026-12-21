/**
 * Configuración pública de la aplicación.
 *
 * Vite solo expone al navegador las variables de entorno que empiezan por `VITE_`.
 * Aquí no hay secretos: las APIs elegidas (MusicBrainz, Cover Art Archive e iTunes)
 * son abiertas. Los valores por defecto permiten arrancar sin crear un `.env`.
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
  }),

  limits: Object.freeze({
    /** MusicBrainz: máximo 1 petición por segundo por IP (se añade margen). */
    musicbrainzMinIntervalMs: 1100,
    /** iTunes Search: ~20 peticiones por minuto por IP. */
    itunesMinIntervalMs: 3000,
    /** Tiempo de vida de las respuestas de catálogo en la caché en memoria. */
    cacheTtlMs: 10 * 60 * 1000,
    /** Espera del buscador antes de lanzar la petición. */
    searchDebounceMs: 350,
  }),
});
