/**
 * Cliente de la iTunes Search API (complemento opcional).
 *
 * Documentación: https://performance-partners.apple.com/search-api
 * Base URL: `config.apis.itunesBaseUrl` (https://itunes.apple.com)
 *
 * Uso previsto:
 *  - Previews de 30 s de las canciones de un álbum.
 *  - Portada de respaldo si Cover Art Archive no tiene imagen.
 *
 * Reglas:
 *  - ~20 peticiones por minuto por IP → `createRateLimiter` con
 *    `config.limits.itunesMinIntervalMs` y debounce en el buscador.
 *  - Usar `config.defaultMarket` como `country` (los resultados dependen de la tienda).
 *  - Términos de Apple: metadatos, artwork y previews se usan para promocionar el
 *    contenido de la tienda; mostrar siempre un enlace a Apple Music.
 *
 * Endpoints previstos (Fase 5):
 *  - Canciones de un artista/álbum (previews):
 *      GET /search?term=<artista>+<álbum>&entity=song&country=<cc>&limit=25
 *  - Álbumes de un artista (respaldo):
 *      GET /lookup?id=<artistId>&entity=album&country=<cc>&limit=200
 */
export {};
