# Discografía · Todos los álbumes de tu artista

Aplicación web que busca un artista y muestra **toda su discografía**: álbumes de estudio, EP, sencillos, discos en vivo y recopilaciones, con portadas, fecha de lanzamiento y tracklist.

> **Estado:** Fase 6 (pulido) completada: búsqueda de artistas con fotos progresivas en resultados y ficha (TheAudioDB por MBID, opcionales), discografía completa, detalle con tracklist multidisco y previews opcionales de 30 s con iTunes Search, búsquedas recientes persistentes, accesibilidad (enlace «Saltar al contenido», foco AA, `theme-color` claro/oscuro), `checkJs`/typecheck en CI y despliegue manual a GitHub Pages. Proyecto completo; ver [roadmap](#roadmap).

## Stack

| Pieza                | Tecnología                                        | Motivo                                                                |
| -------------------- | ------------------------------------------------- | --------------------------------------------------------------------- |
| Build y dev server   | [Vite 8](https://vite.dev)                        | Arranque instantáneo, HMR, build estático y variables `VITE_*`        |
| Interfaz             | JavaScript vanilla (ES modules) + CSS con tokens  | Sin dependencias de runtime; ideal para una materia de desarrollo web |
| Pruebas              | [Vitest 5](https://vitest.dev) + jsdom            | Mismo pipeline que Vite; tests unitarios y de componentes (jsdom)     |
| Calidad              | ESLint 10 (flat config) + Prettier + EditorConfig | Estilo consistente y errores detectados antes del commit              |
| Integración continua | GitHub Actions                                    | `format:check`, `lint`, `test` y `build` en cada push/PR              |

**Fuentes de datos (gratuitas, sin backend ni secretos):**

- **MusicBrainz** → artistas y discografía (release groups tipados: álbum, EP, sencillo, en vivo…).
- **Cover Art Archive** → portadas.
- **iTunes Search API** → previews de 30 s y portadas de respaldo (opcional).
- **TheAudioDB** → foto del artista en resultados y ficha, por MBID exacto, carga progresiva y respaldo a monograma (opcional; clave pública `123`).

Detalles, límites y alternativas descartadas en [`docs/api-sources.md`](docs/api-sources.md).

## Inicio rápido

Requisitos: Node.js 22 o superior.

```bash
npm install
cp .env.example .env    # opcional: ajusta país/tienda y nombre de la app
npm run dev             # http://localhost:5173
```

| Script                              | Qué hace                                       |
| ----------------------------------- | ---------------------------------------------- |
| `npm run dev`                       | Servidor de desarrollo con recarga en caliente |
| `npm run build`                     | Genera el sitio estático en `dist/`            |
| `npm run preview`                   | Sirve `dist/` para probar el build             |
| `npm test` / `npm run test:watch`   | Pruebas unitarias (Vitest)                     |
| `npm run lint` / `npm run lint:fix` | Analiza (y corrige) con ESLint                 |
| `npm run format` / `format:check`   | Formatea / verifica con Prettier               |
| `npm run typecheck`                 | Comprueba tipos (`checkJs` sobre `src/`)       |

## Estructura del proyecto

```text
proyect/
├── .github/workflows/
│   ├── ci.yml                    # CI: formato, lint, typecheck, tests y build
│   └── deploy.yml                # Deploy manual a GitHub Pages (workflow_dispatch)
├── .vscode/extensions.json       # Extensiones recomendadas del editor
├── docs/
│   ├── architecture.md           # Capas, reglas de dependencia y flujo de datos
│   ├── api-sources.md            # Endpoints, límites y decisiones sobre las APIs
│   └── decisions/                # ADRs (registro de decisiones de arquitectura)
├── public/
│   ├── .nojekyll                 # Evita que GitHub Pages procese el sitio con Jekyll
│   └── favicon.svg               # Recursos que se copian tal cual a dist/
├── src/
│   ├── main.js                   # Punto de entrada: importa estilos y arranca la app
│   ├── app/
│   │   ├── app.js                # Composición del layout + router → vistas
│   │   └── router.js             # Router por hash (#/artist/:mbid, #/album/:mbid)
│   ├── config/
│   │   └── index.js              # Configuración pública: entorno, URLs base y límites
│   ├── views/                    # Pantallas completas (una por ruta)
│   │   ├── home-view.js          #   #/            → buscador conectado a catalog.searchArtists
│   │   ├── artist-view.js        #   #/artist/:id  → discografía del artista
│   │   ├── album-view.js         #   #/album/:id   → detalle + tracklist
│   │   └── not-found-view.js     #   cualquier otra ruta
│   ├── components/               # UI reutilizable, agrupada por dominio
│   │   ├── layout/               #   app-header, app-footer
│   │   ├── search/               #   search-bar, artist-results, recent-searches
│   │   ├── artist/               #   artist-header, album-filters, album-grid
│   │   ├── album/                #   album-card, album-detail, track-list
│   │   └── ui/                   #   loading-state, empty-state, error-message
│   ├── services/                 # Única capa que habla con APIs externas
│   │   ├── catalog.js            #   Fachada para las vistas (searchArtists, getArtistDiscography, getAlbumDetail, findPreviews, findArtistImage)
│   │   ├── musicbrainz/          #   client (peticiones + caché + rate limit) + mappers (respuesta → dominio)
│   │   ├── itunes/               #   client + mappers (previews de 30 s; artwork de respaldo futuro)
│   │   ├── theaudiodb/           #   client + mappers (foto del artista por MBID, opcional)
│   │   └── coverart/             #   URLs de portadas del Cover Art Archive
│   ├── domain/                   # Lógica de negocio pura y testeable (sin DOM ni fetch)
│   │   ├── models.js             #   Typedefs de dominio (Artist, ReleaseGroup, …)
│   │   ├── release-group.js      #   Agrupar, ordenar y resumir la discografía (modelos ya normalizados)
│   │   └── errors.js             #   AppError, ApiError, NotFoundError
│   ├── lib/                      # Infraestructura reutilizable y agnóstica del dominio
│   │   ├── abort.js              #   isAbortError compartido entre vistas
│   │   ├── text.js               #   normalizeTrackTitle para cruzar títulos MusicBrainz/iTunes
│   │   ├── http.js               #   fetch con reintentos, Retry-After y cancelación (AbortSignal)
│   │   ├── rate-limiter.js       #   Cola secuencial (MusicBrainz 1 req/s, iTunes 1/3 s, TheAudioDB 1/2,1 s)
│   │   ├── cache.js              #   Caché en memoria con TTL
│   │   ├── debounce.js           #   Debounce para el buscador
│   │   ├── recent-searches.js    #   Historial persistente acotado (últimas 5 búsquedas)
│   │   ├── storage.js            #   localStorage seguro (JSON + try/catch)
│   │   └── dom.js                #   Helper `el()` para crear DOM sin innerHTML
│   ├── utils/
│   │   ├── artist-format.js      # Formateo de tipo, país y metadatos de artista
│   │   └── format.js             # Formateo de fechas, duraciones y contadores
│   └── styles/
│       ├── main.css              # Importa el resto de hojas de estilo
│       ├── tokens.css            # Design tokens (color, espacio, tipografía)
│       ├── base.css              # Reset y estilos base
│       ├── layout.css            # Estructura global y layout
│       └── components/           # Estilos por dominio: search, artist, album, ui
├── tests/
│   ├── fixtures/                 # Respuestas de API adaptadas (artistas, discografía, detalle de álbum y previews de iTunes)
│   └── unit/                     # Tests espejo de src/
│       ├── app/ · domain/ · lib/ · utils/ # shell, dominio, infraestructura (storage, recientes) y utils
│       ├── services/             #   client, mappers y fachada catalog (unitarios + integración)
│       ├── components/ui/        #   loading-state, empty-state, error-message (jsdom)
│       ├── components/search/    #   search-bar, artist-results, recent-searches (jsdom)
│       ├── components/artist/    #   artist-header, album-filters, album-grid (jsdom)
│       ├── components/album/     #   album-card, album-detail, track-list con previews (jsdom)
│       └── views/                #   home/artist/album/not-found: estados, carreras y cancelación (jsdom)
├── .editorconfig
├── .env.example                  # Variables VITE_* documentadas
├── .gitignore
├── .prettierignore
├── .prettierrc.json
├── eslint.config.js
├── index.html                    # Documento único; solo contiene #app y el script de entrada
├── package.json
├── tsconfig.json                 # checkJs + alias @/* → src/* (npm run typecheck)
└── vite.config.js                # Alias @, base relativa y configuración de Vitest
```

## Arquitectura en 30 segundos

```text
main.js → app/ → views/ → components/
                     ↓
              services/catalog.js
                     ↓
      services/musicbrainz | itunes | theaudiodb | coverart
                     ↓
              lib/ (http, caché, rate limit)   domain/ (reglas puras)
```

Reglas de dependencia (detalle en [`docs/architecture.md`](docs/architecture.md)):

1. **`domain/` y `utils/`** son funciones puras: no tocan DOM, red ni almacenamiento.
2. **`lib/`** es infraestructura genérica (HTTP, caché, rate limit, DOM). No conoce MusicBrainz ni álbumes.
3. **`services/`** es la **única** capa que hace `fetch` y la única que conoce los nombres de campos de las APIs externas.
4. **`components/`** recibe datos ya normalizados y callbacks; no construye URLs de APIs.
5. **`views/`** orquesta: pide datos a `services/catalog.js`, gestiona estados (carga, error, vacío) y compone componentes.
6. **`app/`** monta el layout y conecta el router con las vistas.

## Convenciones

- Archivos en `kebab-case`; un módulo = una responsabilidad.
- Identificadores en inglés; textos de interfaz, comentarios y documentación en español.
- Exportaciones nombradas (sin `export default`), salvo archivos de configuración.
- Nada de `innerHTML` con datos de la API: el helper `el()` asigna texto con `textContent` (previene XSS).
- Las peticiones externas siempre pasan por `fetchJson` + caché + rate limiter.
- Sin secretos en el repositorio: las APIs elegidas son abiertas y `.env` solo contiene configuración pública.
- Cada vista debe cubrir sus cuatro estados: cargando, con datos, vacío y error.
- Tests de componentes y vistas: primera línea `// @vitest-environment jsdom`; viven en `tests/unit/components/` o `tests/unit/views/`; el resto de la suite corre en entorno `node`.

## Roadmap

- [x] **Fase 1 — Base del proyecto:** estructura, Vite, ESLint, Prettier, Vitest, CI, configuración, utilidades (`http`, `rate-limiter`, `cache`, `dom`, `storage`, `format`), dominio de release groups, router y layout.
- [x] **Fase 2a — Capa de datos y estados de UI:** modelos de dominio (`domain/models.js`), cliente MusicBrainz (`get`, `searchArtists` con caché y rate limit), `mapArtist`, fachada `catalog.searchArtists`, y componentes `loading-state`, `empty-state` y `error-message` con estilos y tests.
- [x] **Fase 2b — Buscador (UI):** `search-bar` con debounce y envío inmediato, `artist-results`, `home-view` conectada a `catalog.searchArtists` (carga, resultados, vacío, error con reintento, cancelación y carreras) y `formatLifeSpan`, con estilos y tests jsdom.
- [x] **Fase 3 — Vista de artista:** `artist-view` conectada a `catalog.getArtistDiscography` con cabecera, pestañas por categoría (estudio / EP / sencillos / en vivo / recopilaciones / otros), rejilla de álbumes con portadas de Cover Art Archive y placeholders, estados de carga/vacío/error con reintento y tests jsdom.
- [x] **Fase 4 — Detalle de álbum:** `album-view` conectada a `catalog.getAlbumDetail`, selección del release oficial más antiguo, cabecera `album-detail` (portada 1200 con placeholder, artista enlazado, fecha/tipo/pistas/duración/sello), enlace para volver al artista, `track-list` multidisco con cabecera `# · Título · Duración`, duraciones formateadas, estados de carga/vacío/error con reintento y tests jsdom.
- [x] **Fase 5 — Previews (opcional):** `catalog.findPreviews` con cliente/mapper de iTunes (cola propia de 1 req/3 s y caché), `normalizeTrackTitle` para cruzar títulos, carga no bloqueante y silenciosa en `album-view`, botón play/pausa con audio de 30 s y enlace a Apple Music en `track-list`, estilos y tests jsdom.
- [x] **Fase 6 — Pulido:** accesibilidad (enlace «Saltar al contenido», `main` enfocable, contraste de foco AA en claro/oscuro, `theme-color` claro/oscuro, tamaño táctil de previews), búsquedas recientes persistentes en `localStorage` (`createRecentSearches`, componente `recent-searches` y estilos), `checkJs` con TypeScript en CI (`tsconfig.json`, `npm run typecheck`), workflow manual de despliegue a GitHub Pages y tests de shell/app/storage/recientes.
- [x] **Ampliación — Fotos de artistas:** `catalog.findArtistImage` con cliente/mapper de TheAudioDB por MBID (cola propia de 30 req/min, caché compartida y validación `https`), carga progresiva secuencial y abortable en `artist-results` (una petición cada vez, fade-in al cargar), carga no bloqueante en `artist-view`, avatar circular en `artist-header` con fallback a monograma y atribución en el pie.

## Despliegue

`npm run build` genera `dist/` con rutas relativas (`base: './'`), así que puedes publicarlo en GitHub Pages, Netlify, Vercel o Cloudflare Pages sin configurar un servidor. Al usar router por hash no hace falta reescribir URLs.

### GitHub Pages (workflow manual)

El repositorio incluye `.github/workflows/deploy.yml`, que publica `dist/` en GitHub Pages:

1. En GitHub: **Settings → Pages → Source: GitHub Actions**.
2. Ve a **Actions → Deploy → Run workflow** (rama `main`) o ejecuta `gh workflow run deploy.yml`.
3. Al terminar, la URL del sitio aparece en el entorno `github-pages` del job de despliegue.

El workflow es manual (`workflow_dispatch`) para no fallar en cada push mientras Pages no esté activado. `public/.nojekyll` evita que Pages procese el sitio con Jekyll.

## Documentación

- [`docs/architecture.md`](docs/architecture.md) — capas, flujo de datos, red, errores y pruebas.
- [`docs/api-sources.md`](docs/api-sources.md) — endpoints, límites, CORS y términos de cada API.
- [`docs/decisions/`](docs/decisions/) — ADRs: stack y fuentes de datos.

> Si tu curso exige React o Next.js, conserva `services/`, `domain/`, `lib/`, `utils/`, `config/` y `styles/tokens.css`; sustituye `views/` y `components/` por los componentes del framework. La separación por capas se mantiene igual.
