/**
 * Cliente de la Web API de MusicBrainz (fuente de verdad de la discografía).
 *
 * Documentación: https://musicbrainz.org/doc/MusicBrainz_API
 * Base URL: `config.apis.musicbrainzBaseUrl` (https://musicbrainz.org/ws/2)
 *
 * Reglas que este módulo debe hacer cumplir:
 *  - Máximo 1 petición por segundo por IP → usar `createRateLimiter` con
 *    `config.limits.musicbrainzMinIntervalMs`.
 *  - Reintentar los `503` con espera (la API tiene límite global y a veces está saturada):
 *    `fetchJson` ya lo hace con backoff.
 *  - Cachear las respuestas por URL con `createCache` (TTL de `config.limits.cacheTtlMs`).
 *  - Siempre `fmt=json` en la query.
 *
 * Endpoints previstos (Fase 2–4):
 *  - Buscar artistas:        GET /artist?query=<nombre>&limit=10&fmt=json
 *  - Detalle de artista:     GET /artist/<mbid>?fmt=json
 *  - Discografía:            GET /release-group?artist=<mbid>&release-group-status=website-default
 *                                &limit=100&offset=<n>&fmt=json
 *  - Releases de un grupo:   GET /release-group/<mbid>?inc=releases&fmt=json
 *  - Tracklist de un release:GET /release/<mbid>?inc=recordings&fmt=json
 *
 * La normalización de respuestas vive en `./mappers.js`; este archivo solo
 * construye URLs, pagina y devuelve datos.
 */
export {};
