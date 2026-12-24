# Arquitectura

## 1. Principios

1. **Separación por capas con dependencias en un solo sentido.** Las capas superiores conocen a las inferiores; nunca al contrario.
2. **Los detalles de las APIs externas no salen de `services/`.** Las vistas y componentes trabajan con modelos de dominio (`Artist`, `ReleaseGroup`, `Album`, …), no con campos como `first-release-date` o `primary-type`.
3. **Lógica de negocio pura y testeable.** `domain/` y `utils/` no tocan DOM, red ni almacenamiento.
4. **Sin backend ni secretos.** MusicBrainz, Cover Art Archive, iTunes Search y TheAudioDB (con su clave pública compartida `123`) permiten CORS, así que la app es 100 % estática.
5. **Seguridad por defecto.** Ningún dato externo se inyecta con `innerHTML`; todo el texto pasa por `textContent` mediante `lib/dom.js › el()`.
6. **Tolerancia a fallos.** Toda llamada externa pasa por caché, limitador de tasa y reintentos con backoff.

## 2. Capas y responsabilidades

```text
┌──────────────────────────────────────────────────────────────┐
│ main.js                                                      │  Punto de entrada
└───────────────┬──────────────────────────────────────────────┘
                ▼
┌──────────────────────────────────────────────────────────────┐
│ app/            app.js (layout + router) · router.js         │  Composición y navegación
└───────────────┬──────────────────────────────────────────────┘
                ▼
┌──────────────────────────────────────────────────────────────┐
│ views/          home · artist · album · not-found            │  Una vista por ruta
└───────┬───────────────────────────────────┬──────────────────┘
        ▼                                   ▼
┌───────────────────────┐       ┌──────────────────────────────┐
│ components/           │       │ services/catalog.js          │  Fachada del catálogo
│ layout · search ·     │       └───────────────┬──────────────┘
│ artist · album · ui   │                       ▼
└───────────────────────┘       ┌──────────────────────────────┐
                                │ services/musicbrainz         │
                                │ services/coverart            │  Adaptadores de APIs
                                │ services/itunes              │
                                │ services/theaudiodb          │
                                └───────────────┬──────────────┘
                                                ▼
                    ┌───────────────────────┐   ┌──────────────────────┐
                    │ lib/                  │   │ domain/ · utils/     │
                    │ http · rate-limiter · │   │ release-group ·      │
                    │ cache · debounce ·    │   │ errors · format      │
                    │ storage · dom         │   │ (funciones puras)    │
                    └───────────────────────┘   └──────────────────────┘
```

| Capa          | Puede importar de                                      | No debe importar de             |
| ------------- | ------------------------------------------------------ | ------------------------------- |
| `domain/`     | nada (JS puro)                                         | DOM, `lib/`, `services/`        |
| `utils/`      | nada (JS puro)                                         | DOM, `lib/`, `services/`        |
| `lib/`        | `domain/errors.js`, `config/`                          | `services/`, `components/`      |
| `services/`   | `lib/`, `domain/`, `config/`                           | `components/`, `views/`, `app/` |
| `components/` | `lib/`, `components/`, `utils/`, `config/`             | `services/` directamente        |
| `views/`      | `components/`, `services/catalog.js`, `utils/`, `lib/` | `services/musicbrainz` directo  |
| `app/`        | `views/`, `components/layout/`, `lib/dom.js`           | `services/`                     |

## 3. Flujo de datos

> **Convención de mappers:** los clientes de `services/musicbrainz/`, `services/itunes/` y
> `services/theaudiodb/` devuelven los datos **crudos** tal y como llegan de la API; solo
> `mappers.js` los convierte en modelos de dominio (`Artist`, `ReleaseGroup`, …). Las vistas nunca ven
> campos nativos como `first-release-date` o `primary-type`.

### Búsqueda de artista (`#/`)

1. `search-bar` aplica `debounce` (350 ms) y llama a `onSearch(term)` con el término recortado (mínimo 2 caracteres); si el término baja de 2 caracteres cancela el debounce y llama a `onReset()`. Enter o el botón «Buscar» lanzan la búsqueda al momento. La etiqueta del campo queda solo para lectores de pantalla (`.sr-only`) y el input lleva un icono de lupa decorativo.
2. `home-view` muestra `loading-state` y llama a `catalog.searchArtists(term, { signal })`; cada búsqueda aborta la anterior con `AbortController` y un contador de petición descarta respuestas obsoletas (también si la vista ya no está conectada al DOM).
3. `catalog` delega en `musicbrainz.client.searchArtists`, que pasa por `fetchJson` + rate limiter + caché.
4. `musicbrainz.mappers › mapArtist` normaliza la respuesta a `Artist[]`.
5. `home-view` pinta el resultado en `.home-view__results`:
   - `artist-results` con los candidatos (avatar/monograma, nombre, tipo, país, años y desambiguación) si hay artistas. Si el catálogo expone `findArtistImage`, las tarjetas se pintan al instante con su inicial y luego cargan las fotos en segundo plano, de una en una y con un `AbortController` propio que se cancela al buscar de nuevo, limpiar el campo o desmontar la vista. Cada foto sustituye al monograma con un fade-in solo cuando termina de cargar; si falta, falla o la API devuelve error, se queda la inicial y se detiene el resto de peticiones de esa búsqueda,
   - `empty-state` si la lista viene vacía,
   - `error-message` con botón «Reintentar» si falla (red, 429, 5xx; 404 no ofrece reintento).
6. Una búsqueda con éxito (resultados o vacío) guarda el término recortado en `createRecentSearches` (`localStorage`, máximo 5, sin duplicados case-insensitive); `home-view` pinta `recent-searches` bajo el buscador si hay términos. Pulsar un término rellena el input y relanza `runSearch` al momento (sin debounce); «Limpiar» vacía el historial. Si la búsqueda falla, se aborta o la vista se desmonta, el término no se guarda.
7. Al elegir un candidato se navega a `#/artist/<mbid>`.

### Discografía (`#/artist/:mbid`)

1. `artist-view` muestra `loading-state` y pide `catalog.getArtistDiscography(mbid, { signal })`; cada carga aborta la anterior y descarta respuestas obsoletas (también si la vista ya no está conectada al DOM).
2. El cliente pagina `release-group?artist=<mbid>&release-group-status=website-default` con `limit=100` y `offset`, respetando 1 req/s.
3. `musicbrainz.mappers › mapReleaseGroup` clasifica cada grupo crudo (`studio`, `ep`, `single`, `live`, `compilation`, `other`), calcula su `coverUrl` (con `coverart/client.js › getCoverUrl(mbid, 500)`) y lo normaliza a `ReleaseGroup`. La clasificación vive aquí porque depende de los campos nativos de MusicBrainz (`primary-type`, `secondary-types`).
4. `domain/release-group.js` solo agrupa, ordena y resume los grupos **ya normalizados** (`groupByCategory`, `sortByReleaseDate`, `summarizeSections`).
5. Con los datos, `artist-view` compone `artist-header` (avatar con monograma, nombre, metadatos y resumen de `summarizeSections`), `album-filters` (categorías con datos) y el panel `#album-panel` (`role="tabpanel"`) con `album-grid` / `album-card`. Cambiar de pestaña solo sustituye la rejilla del panel, sin re-renderizar filtros ni repetir la petición. El `coverUrl` de cada `ReleaseGroup` se usa como `src` de la imagen y, si falla (404), se muestra un placeholder.
6. Tras pintar la cabecera, `artist-view` lanza en segundo plano `catalog.findArtistImage(mbid, { signal })` (solo si existe el artista y el catálogo expone el método). El cliente TheAudioDB consulta `GET /api/v1/json/123/artist-mb.php?i=<mbid>` con su propia cola de 30 req/min y caché; `theaudiodb.mappers › mapArtistImage` valida la coincidencia de MBID, exige URL `https:` y añade `/small` (250 px). Si llega una URL, se sustituye solo `artist-header` por una cabecera con foto circular; si falta, falla o la imagen no carga, se mantiene el monograma sin mostrar errores.
7. Si el artista no tiene lanzamientos se muestra la cabecera junto a un `empty-state`; si la petición falla, `error-message` con reintento (salvo 404/`NotFoundError`). Un MBID ausente o en blanco muestra `empty-state` sin llamar al catálogo.

### Detalle de álbum (`#/album/:mbid`)

1. `album-view` muestra `loading-state` y pide `catalog.getAlbumDetail(mbid, { signal })`; cada carga aborta la anterior y descarta respuestas obsoletas (también si la vista ya no está conectada al DOM).
2. El cliente consulta el release group con `GET /release-group/<mbid>?inc=releases+artist-credits` (sin `artist-credits` MusicBrainz omite el artista y la cabecera caería en «Artista desconocido»); `musicbrainz.mappers › selectRelease` elige el release `Official` con fecha más antigua (orden lexicográfico ISO; fallback a los no oficiales y, sin fechas, al primero).
3. Si hay release elegido, el cliente pide `GET /release/<id>?inc=recordings+artist-credits+labels` (secuencial porque depende del id; ambas pasan por la cola de 1 req/s y reciben el mismo `signal`). Si el grupo no trae `releases`, no se hace la segunda petición.
4. `musicbrainz.mappers › mapAlbumDetail` normaliza `AlbumDetail` + `Track[]`: portada 1200, artista/sello/fecha/tipo, `length` de milisegundos a `durationSeconds`, pistas ordenadas por disco y posición; `label-info` es opcional.
5. `album-view` (ancho máximo 60rem centrado, con halo ambiental superior) compone `nav.album-back` («← Volver a <Artista>» o «← Volver al inicio»), `album-detail` (portada con placeholder, sombra y borde; título `h1#album-title`; artista enlazado a `#/artist/<mbid>`; meta fecha · tipo traducido · número de pistas · duración total conocida · sello) y `track-list` (cabecera decorativa `# · Título · Duración` por disco, pistas agrupadas por disco con duración formateada, hover sutil y `empty-state` «Sin pistas»).
6. Si la petición falla se muestra `error-message` con reintento (salvo 404/`NotFoundError`); un MBID ausente o en blanco muestra `empty-state` «Álbum no encontrado» sin llamar al catálogo.
7. Tras pintar el detalle, `album-view` lanza en segundo plano `catalog.findPreviews({ artistName, albumTitle }, { signal })` (solo si hay pistas y el catálogo expone el método). El cliente iTunes consulta `GET /search?term=<artista>+<álbum>&entity=song&country=<cc>&limit=25` con su propia cola de 1 req/3 s y caché; `itunes.mappers › mapItunesPreviews` devuelve un `Map<string, TrackPreview>` indexado por `lib/text.js › normalizeTrackTitle(trackName)`. Si llega un `Map` no vacío, `album-view` sustituye solo `track-list`; `track-list` pinta botón ▶/⏸ (`new Audio`, un clip a la vez, `ended`/error → ▶) y enlace a Apple Music (`storeUrl`, `target="_blank"` + `rel="noopener noreferrer"`). Cualquier fallo de iTunes se ignora: las previews son opcionales.

## 4. Navegación

Router por hash en `app/router.js` (funciona en hosting estático sin configuración):

| Ruta             | Vista            | Parámetros |
| ---------------- | ---------------- | ---------- |
| `#/`             | `home-view`      | —          |
| `#/artist/:mbid` | `artist-view`    | `{ mbid }` |
| `#/album/:mbid`  | `album-view`     | `{ mbid }` |
| cualquier otra   | `not-found-view` | —          |

`parseHash()` tolera URLs mal codificadas y parámetros de consulta (`#/artist/:mbid?tab=singles`).

El shell incluye un enlace «Saltar al contenido» (`a.skip-link[href="#main"]`) antes de la cabecera y un `main#main[tabindex="-1"]`. Como el router usa el hash, el clic del enlace intercepta la navegación (`preventDefault()`) y mueve el foco a `main` sin cambiar `location.hash` ni disparar `not-found`.

## 5. Estrategia de red

| Mecanismo     | Dónde                                       | Detalle                                                                                                                   |
| ------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Rate limiting | `lib/rate-limiter.js`                       | Cola secuencial: MusicBrainz 1 req/s (1100 ms), iTunes 1 req/3 s, TheAudioDB 1 req/2,1 s (30/min)                         |
| Reintentos    | `lib/http.js`                               | Backoff exponencial en red, 429 y 5xx; respeta `Retry-After`. MusicBrainz: 4 reintentos, base 1 s (503 «busy»)            |
| Caché         | `lib/cache.js`                              | En memoria con TTL de 10 min, clave = URL completa                                                                        |
| Cancelación   | `fetchJson({ signal })`                     | `AbortController` en las vistas para descartar peticiones obsoletas                                                       |
| Persistencia  | `lib/storage.js` · `lib/recent-searches.js` | Últimas 5 búsquedas en `localStorage` (dedupe case-insensitive, fallback silencioso; nunca catálogo ni respuestas de API) |

Reglas de la API que hay que respetar siempre:

- **MusicBrainz:** máximo 1 petición por segundo por IP; ante `503` reintentar con espera (la API tiene límite global y a veces está saturada).
- **iTunes:** ~20 peticiones por minuto por IP; cachear y no pedir por cada tecla. En la Fase 5 solo se usa `search?entity=song` para previews opcionales; un fallo de iTunes no rompe el detalle del álbum.
- **Cover Art Archive:** las portadas se usan por URL; si responde 404 se muestra un placeholder local.
- **TheAudioDB:** 30 peticiones por minuto con la clave pública `123`; se piden fotos en los resultados de búsqueda (progresivas, secuenciales y cancelables) y en la ficha del artista, con caché compartida por MBID de 10 min y fallo silencioso. El pie enlaza a TheAudioDB como atribución.

## 6. Manejo de errores

`domain/errors.js` define la jerarquía:

- `AppError` — base con `name` correcto.
- `ApiError` — error HTTP o de red con `status`, `url` y `retryAfterSeconds`.
- `NotFoundError` — recurso inexistente (para mostrar un estado vacío claro).

Cada vista debe cubrir: **cargando** (`loading-state`), **vacío** (`empty-state`), **error** (`error-message` con reintento) y **con datos**.

## 7. Pruebas

- Vitest en entorno `node` por defecto; los tests viven en `tests/unit/` replicando la ruta de `src/`.
- Se prueban primero las piezas puras y la infraestructura: `domain/release-group`, `lib/http` (con `fetch` simulado), `lib/rate-limiter`, `lib/cache`, `lib/abort`, `lib/text`, `lib/storage`, `lib/recent-searches`, `utils/format`, `utils/artist-format`, `services/itunes`, `services/theaudiodb` y `app/router`.
- El alias `@/` funciona también en los tests (configurado en `vite.config.js`).
- **Shell y accesibilidad:** `tests/unit/app/app.test.js` cubre el skip link (enfoca `main` sin cambiar el hash ni navegar a `not-found`), la estructura header/main/footer y el cambio a ruta desconocida; `not-found-view.test.js` cubre la vista.
- **Tests de componentes y vistas (DOM):** el archivo empieza con `// @vitest-environment jsdom` (jsdom es devDependency) y vive en `tests/unit/components/` o `tests/unit/views/` (p. ej. `home-view.test.js`, `artist-view.test.js`, `album-view.test.js`). ESLint expone globals de Node y de navegador para todos los tests.
- **Typecheck:** `npm run typecheck` ejecuta `tsc -p tsconfig.json` (`allowJs` + `checkJs` + `noEmit` sobre `src/**/*.js`, `types: ["vite/client"]` y alias `@/*`); los tests JS no se typechequean. CI lo ejecuta entre `lint` y `test`.

## 8. Decisiones registradas

- [ADR 0001 — Stack: Vite + JavaScript vanilla](decisions/0001-stack-vite-vanilla-js.md)
- [ADR 0002 — Fuentes de datos: MusicBrainz + Cover Art Archive + iTunes](decisions/0002-fuentes-de-datos.md)
