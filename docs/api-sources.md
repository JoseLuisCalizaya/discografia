# Fuentes de datos

Verificado el **21 de diciembre de 2026** (TheAudioDB `artist-mb.php` ampliado el **23 de diciembre de 2026**). Las APIs cambian: si algo no coincide, revisa la documentación oficial antes de tocar el código.

## Resumen de la decisión

| Fuente                | Uso en el proyecto                                  | Key               | Límite                 | CORS |
| --------------------- | --------------------------------------------------- | ----------------- | ---------------------- | ---- |
| **MusicBrainz**       | Artistas y discografía (fuente de verdad)           | No                | 1 req/s por IP         | Sí   |
| **Cover Art Archive** | Portadas de cada release group                      | No                | Sin límite publicado   | Sí   |
| **iTunes Search API** | Previews de 30 s y portadas de respaldo             | No                | ~20 req/min por IP     | Sí   |
| **TheAudioDB**        | Foto del artista en su ficha (opcional, por MBID)   | Key pública `123` | 30 req/min             | Sí   |
| Discogs               | (alternativa exhaustiva, no usada de inicio)        | Token gratuito    | 60 req/min autenticado | Sí   |
| Last.fm               | Descartada: lecturas requieren Pro desde 1-dic-2026 | —                 | —                      | —    |
| Deezer                | Descartada: cierra la API pública en enero de 2027  | —                 | —                      | No   |
| Spotify               | Descartada: el tier Personal exige Premium          | —                 | —                      | —    |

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
| Releases de un grupo         | `GET /release-group/<mbid>?inc=releases+artist-credits&fmt=json`                                      |
| Tracklist de un release      | `GET /release/<mbid>?inc=recordings+artist-credits+labels&fmt=json`                                   |

Notas sobre la respuesta de `release-group`:

- Campos útiles: `id`, `title`, `first-release-date`, `primary-type` (`Album`, `Single`, `EP`, `Broadcast`, `Other`), `secondary-types` (`Live`, `Compilation`, `Remix`, `Soundtrack`, `Demo`, …), `artist-credit`, `releases`.
- `release-group-status=website-default` excluye los grupos formados solo por bootlegs/promos.
- **Importante:** `artist-credit` solo llega si se pide `inc=artist-credits` (tanto en `release-group` como en `release`); sin él, `mapAlbumDetail` cae en «Artista desconocido». El cliente pide `releases+artist-credits` en el grupo y `recordings+artist-credits+labels` en el release (para tracklist, respaldo de artista y sello).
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

## TheAudioDB (solo foto de artista)

- Base: `https://www.theaudiodb.com/api/v1/json`
- Documentación: <https://www.theaudiodb.com/free_music_api> · Términos: <https://www.theaudiodb.com/docs_terms_of_use.php>
- Autenticación: clave pública gratuita `123` en la ruta (`/123/artist-mb.php`). No es un secreto; se puede cambiar con `VITE_THEAUDIODB_KEY`.
- Endpoint usado: `GET /123/artist-mb.php?i=<mbid>` (coincidencia exacta por MBID de MusicBrainz; evita homónimos). Respuesta `{ "artists": [ … ] }` o `{ "artists": null }` si no existe.
- CORS: `access-control-allow-origin: *`; se puede llamar directamente desde el navegador.
- Límite: **30 peticiones por minuto** con la clave gratuita (`429` al superarlo). La app usa una cola de 2,1 s y caché compartida de 10 min por URL/MBID:
  - en resultados de búsqueda, las tarjetas se pintan al instante con su inicial y las fotos se piden **en segundo plano, de una en una** (hasta 10; una búsqueda completa tarda ~21 s en recorrerlas si no están en caché). Una nueva búsqueda o limpiar el campo aborta las pendientes; si una petición falla se detiene el resto y se conservan las iniciales. Repetir búsquedas o abrir la ficha después sale de caché al instante.
  - en la ficha del artista se hace una sola petición (`artist-header`), que suele reutilizar la caché de los resultados. Los avatares de los resultados y de la ficha caen al monograma si no hay foto.
- Uso: `strArtistThumb` como foto circular en `artist-results` (fade-in al cargar) y `artist-header`. Se pide la variante `/small` (250 px) añadiendo `/small` a la URL; si no hay foto, falla la petición o la imagen no carga, se muestra el monograma. `mapArtistImage` exige `https:` y comprueba que `strMusicBrainzID` coincida con el MBID consultado.
- Términos: contenido utilizable desde los endpoints oficiales; enlazar a TheAudioDB como fuente (figura en el pie de la app). La versión gratuita es para proyectos de desarrollo; no se publica en tiendas de apps.
- **Fase 6 (ampliación, implementado):** cliente `services/theaudiodb/client.js`, mapper `services/theaudiodb/mappers.js`, `catalog.findArtistImage`, carga no bloqueante en `artist-view`, avatar en `artist-header` y atribución en `app-footer`.

## Pruebas realizadas (21-dic-2026, artista: Radiohead)

| Prueba                                               | Resultado                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| MusicBrainz `release-group?artist=…` (6 páginas)     | 588 release groups: 389 `Album`, 93 `Single`, 56 `Broadcast`, 29 `EP`, 18 `Other`; 395 con secundario `Live`                                      |
| MusicBrainz CORS                                     | `access-control-allow-origin: *`                                                                                                                  |
| iTunes `lookup?id=657515&entity=album&limit=200`     | 46 colecciones en 1 petición, todas `collectionType: Album`                                                                                       |
| iTunes CORS                                          | `access-control-allow-origin: *`                                                                                                                  |
| TheAudioDB `discography.php?s=radiohead` (key `123`) | 1 solo álbum → no sirve como fuente de discografía                                                                                                |
| TheAudioDB `artist-mb.php?i=<mbid>` (23-dic-2026)    | `200` y `strMusicBrainzID` exacto para Radiohead, Pink Floyd, Soda Stereo, Carla Morrison y James Morrison; MBID inexistente → `{"artists":null}` |
| TheAudioDB CORS                                      | `access-control-allow-origin: *`                                                                                                                  |
| TheAudioDB imagen `strArtistThumb` (+ `/small`)      | `200 image/jpeg`; 250 px ≈ 15–35 kB (original ≈ 56–105 kB)                                                                                        |
| Discogs sin token                                    | `HTTP 401`                                                                                                                                        |
| Deezer `artist/399/albums`                           | `HTTP 200`, sin cabecera CORS; cierre de la API pública anunciado para enero de 2027                                                              |

## Alternativas descartadas

- **Spotify Web API:** el tier Personal (ex Development Mode) exige que el dueño de la app tenga Spotify Premium, además de límites de usuarios y un backend obligatorio para Client Credentials. Sin Premium no es viable.
- **Deezer API:** sin key para endpoints públicos, pero sin CORS y con cierre de `developers.deezer.com` y del acceso público sin autenticación anunciado para enero de 2027.
- **Last.fm:** desde el 1-dic-2026 las lecturas requieren Last.fm Pro en la cuenta dueña de la key (`error 33: Pro Required`); además su catálogo es de popularidad, no una discografía completa.
- **TheAudioDB:** descartada como fuente de discografía (la key gratuita `123` devolvió 1 solo álbum); se usa únicamente para la foto del artista por MBID, con fallback a monograma. La versión completa es de pago (Patreon).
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
