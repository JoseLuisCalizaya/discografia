# Fuentes de datos

Verificado el **21 de diciembre de 2026**. Las APIs cambian: si algo no coincide, revisa la documentación oficial antes de tocar el código.

## Resumen de la decisión

| Fuente                | Uso en el proyecto                                  | Key                  | Límite                 | CORS |
| --------------------- | --------------------------------------------------- | -------------------- | ---------------------- | ---- |
| **MusicBrainz**       | Artistas y discografía (fuente de verdad)           | No                   | 1 req/s por IP         | Sí   |
| **Cover Art Archive** | Portadas de cada release group                      | No                   | Sin límite publicado   | Sí   |
| **iTunes Search API** | Previews de 30 s y portadas de respaldo             | No                   | ~20 req/min por IP     | Sí   |
| Discogs               | (alternativa exhaustiva, no usada de inicio)        | Token gratuito       | 60 req/min autenticado | Sí   |
| TheAudioDB            | (descartada como fuente principal)                  | Key `123` compartida | 30 req/min             | Sí   |
| Last.fm               | Descartada: lecturas requieren Pro desde 1-dic-2026 | —                    | —                      | —    |
| Deezer                | Descartada: cierra la API pública en enero de 2027  | —                    | —                      | No   |
| Spotify               | Descartada: el tier Personal exige Premium          | —                    | —                      | —    |

## MusicBrainz

- Base: `https://musicbrainz.org/ws/2`
- Documentación: <https://musicbrainz.org/doc/MusicBrainz_API>
- Formato: añadir `fmt=json`.
- Licencia: núcleo de datos **CC0**; datos suplementarios CC BY-NC-SA.
- **Sin API key**, pero obligatorio identificar la aplicación con un `User-Agent` descriptivo. Desde el navegador no se puede cambiar el `User-Agent` (el navegador pone el suyo), por eso las peticiones salen directamente del cliente; si en el futuro se añade un proxy, configurar `User-Agent: Discografia/0.1.0 ( contacto )`.
- Límite: **1 petición por segundo por IP**. Si se supera, `503 Service Unavailable`. La API también aplica un límite global: pueden aparecer `503` puntuales aunque respetes el ritmo → reintentar con espera.

### Endpoints previstos

| Acción                       | Petición                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| Buscar artistas              | `GET /artist?query=<nombre>&limit=10&fmt=json`                                                        |
| Detalle de artista           | `GET /artist/<mbid>?fmt=json`                                                                         |
| Discografía (release groups) | `GET /release-group?artist=<mbid>&release-group-status=website-default&limit=100&offset=<n>&fmt=json` |
| Releases de un grupo         | `GET /release-group/<mbid>?inc=releases&fmt=json`                                                     |
| Tracklist de un release      | `GET /release/<mbid>?inc=recordings&fmt=json`                                                         |

Notas sobre la respuesta de `release-group`:

- Campos útiles: `id`, `title`, `first-release-date`, `primary-type` (`Album`, `Single`, `EP`, `Broadcast`, `Other`), `secondary-types` (`Live`, `Compilation`, `Remix`, `Soundtrack`, `Demo`, …), `artist-credit`, `releases`.
- `release-group-status=website-default` excluye los grupos formados solo por bootlegs/promos.
- Un artista popular puede tener cientos de release groups (en la prueba con Radiohead: **588**). Filtrar por tipo en la UI y paginar.
- MusicBrainz incluye muchos discos en vivo; clasificar con `domain/release-group.js` y no mezclarlos con los álbumes de estudio.

## Cover Art Archive

- Base: `https://coverartarchive.org`
- Documentación: <https://musicbrainz.org/doc/Cover_Art_Archive/API>
- Portada de un release group: `GET /release-group/<mbid>/front-250` (también `-500` y `-1200`).
- Se usa directamente como `src` de un `<img>`; si no hay portada responde `404` → mostrar placeholder.
- Listado JSON con todas las imágenes: `GET /release-group/<mbid>` (cabecera `Accept: application/json`).

## iTunes Search API

- Base: `https://itunes.apple.com`
- Documentación: <https://performance-partners.apple.com/search-api>
- Límite: ~20 llamadas/minuto por IP.
- Tienda/país: parámetro `country` (ISO 3166-1 alpha-2). Por defecto `US`; usar `config.defaultMarket`.
- Artwork: `artworkUrl100` devuelve 100×100; se puede pedir mayor resolución sustituyendo `100x100bb` por `600x600bb` en la URL.

### Endpoints previstos

| Acción                    | Petición                                                               |
| ------------------------- | ---------------------------------------------------------------------- |
| Buscar artista            | `GET /search?term=<nombre>&entity=musicArtist&country=<cc>&limit=5`    |
| Álbumes de un artista     | `GET /lookup?id=<artistId>&entity=album&country=<cc>&limit=200`        |
| Canciones (para previews) | `GET /search?term=<artista>+<álbum>&entity=song&country=<cc>&limit=25` |

Notas:

- `previewUrl` da un clip AAC de ~30 s.
- `lookup?entity=album` devuelve las colecciones del artista en **una sola petición** (hasta 200), pero sin distinguir bien single/EP/recopilación y depende de la tienda.
- Términos de Apple: metadatos, artwork y previews se usan para promocionar el contenido de la tienda; incluir un enlace a Apple Music en el detalle del álbum.
- **Fase 5 (implementado):** el único endpoint consumido es `search?entity=song` (previews de las pistas). `country` usa `config.defaultMarket` (ES por defecto), `limit` 25 (acotado 1..200), `term` = `artista álbum`. Las previews son opcionales: si iTunes falla o no hay resultados, el detalle del álbum sigue funcionando; cada pista con preview enlaza a `trackViewUrl` como `storeUrl` (Apple Music). `buscar artista` y `lookup?entity=album`/artwork quedan como previsión futura (portada de respaldo).

## Pruebas realizadas (21-dic-2026, artista: Radiohead)

| Prueba                                               | Resultado                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| MusicBrainz `release-group?artist=…` (6 páginas)     | 588 release groups: 389 `Album`, 93 `Single`, 56 `Broadcast`, 29 `EP`, 18 `Other`; 395 con secundario `Live` |
| MusicBrainz CORS                                     | `access-control-allow-origin: *`                                                                             |
| iTunes `lookup?id=657515&entity=album&limit=200`     | 46 colecciones en 1 petición, todas `collectionType: Album`                                                  |
| iTunes CORS                                          | `access-control-allow-origin: *`                                                                             |
| TheAudioDB `discography.php?s=radiohead` (key `123`) | 1 solo álbum → no sirve como fuente principal                                                                |
| Discogs sin token                                    | `HTTP 401`                                                                                                   |
| Deezer `artist/399/albums`                           | `HTTP 200`, sin cabecera CORS; cierre de la API pública anunciado para enero de 2027                         |

## Alternativas descartadas

- **Spotify Web API:** el tier Personal (ex Development Mode) exige que el dueño de la app tenga Spotify Premium, además de límites de usuarios y un backend obligatorio para Client Credentials. Sin Premium no es viable.
- **Deezer API:** sin key para endpoints públicos, pero sin CORS y con cierre de `developers.deezer.com` y del acceso público sin autenticación anunciado para enero de 2027.
- **Last.fm:** desde el 1-dic-2026 las lecturas requieren Last.fm Pro en la cuenta dueña de la key (`error 33: Pro Required`); además su catálogo es de popularidad, no una discografía completa.
- **TheAudioDB:** la key gratuita compartida (`123`) recorta la API (la discografía devolvió 1 álbum en la prueba); la versión completa es de pago (Patreon).
- **Discogs:** buena alternativa exhaustiva (necesita token personal gratuito, 60 req/min), pero su modelo de datos (masters vs releases, ediciones) requiere más normalización. Se puede añadir en el futuro detrás de `services/catalog.js`.
- **Audius / Jamendo:** catálogos independientes o Creative Commons; no cubren artistas comerciales.
- **Apple Music API:** requiere Apple Developer Program (99 USD/año).
- **Bandcamp, SoundCloud, RateYourMusic, Metal Archives, Genius, Musixmatch, YouTube Data API:** sin API pública adecuada para discografías; no hacer scraping.

## Enlaces

- MusicBrainz API: <https://musicbrainz.org/doc/MusicBrainz_API>
- Rate limiting de MusicBrainz: <https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting>
- Licencia de datos de MusicBrainz: <https://musicbrainz.org/doc/About/Data_License>
- Cover Art Archive API: <https://musicbrainz.org/doc/Cover_Art_Archive/API>
- iTunes Search API: <https://performance-partners.apple.com/search-api>
- Discogs API: <https://www.discogs.com/developers>
- TheAudioDB (free): <https://www.theaudiodb.com/free_music_api>
