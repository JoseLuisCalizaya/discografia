# Discografía · Todos los álbumes de tu artista

Aplicación web que busca un artista y muestra **toda su discografía**: álbumes de estudio, EP, sencillos, discos en vivo y recopilaciones, con portadas, fotos de artista, detalle de álbum, tracklist multidisco y previews opcionales de 30 s.

## Funcionalidades

- Búsqueda de artistas con debounce, búsquedas recientes persistentes y fotos progresivas.
- Discografía agrupada por categorías (estudio, EP, sencillos, en vivo, recopilaciones y otros).
- Detalle de álbum con portada, metadatos, enlace al artista y tracklist multidisco.
- Previews de 30 s desde iTunes Search y enlaces a Apple Music.
- Diseño responsive, modo claro/oscuro y accesibilidad básica.

## Stack y fuentes de datos

- **Vite 8** + JavaScript vanilla (ES modules) + CSS con design tokens.
- **Vitest** + jsdom para pruebas; **ESLint** y **Prettier** para calidad.
- **MusicBrainz** → artistas y discografía.
- **Cover Art Archive** → portadas.
- **iTunes Search API** → previews de 30 s y enlaces a Apple Music.
- **TheAudioDB** → fotos de artistas (opcional, clave pública `123`).

Detalles, límites y términos en [`docs/api-sources.md`](docs/api-sources.md).

## Inicio rápido

Requiere Node.js 22 o superior.

```bash
npm install
cp .env.example .env    # opcional: ajusta nombre de la app, país/tienda y URLs
npm run dev             # http://localhost:5173
```

| Script                                    | Qué hace                                 |
| ----------------------------------------- | ---------------------------------------- |
| `npm run dev`                             | Servidor de desarrollo                   |
| `npm run build` / `npm run preview`       | Genera `dist/` y lo sirve                |
| `npm test` / `npm run test:watch`         | Pruebas unitarias                        |
| `npm run lint` / `npm run lint:fix`       | Analiza (y corrige) con ESLint           |
| `npm run format` / `npm run format:check` | Formatea / verifica con Prettier         |
| `npm run typecheck`                       | Comprueba tipos (`checkJs` sobre `src/`) |

## Estructura

```text
src/
├── app/          # layout y router por hash
├── views/        # home, artista, álbum y no encontrado
├── components/   # UI reutilizable (layout, search, artist, album, ui)
├── services/     # clientes y mappers de APIs + fachada catalog
├── domain/       # modelos y reglas puras
├── lib/          # http, caché, rate limiter, DOM, storage…
├── utils/        # formateo
└── styles/       # tokens y estilos por dominio
tests/            # pruebas unitarias y de componentes
docs/             # arquitectura, fuentes de datos y ADRs
```

Flujo general: `views → components` y `views → services/catalog → APIs`; `lib` y `domain` son infraestructura y reglas puras reutilizables.

## Despliegue

`npm run build` genera un sitio estático en `dist/` con rutas relativas, publicable en GitHub Pages, Netlify, Vercel o Cloudflare Pages. El router por hash no necesita reescrituras del servidor.

Para GitHub Pages, el workflow manual `.github/workflows/deploy.yml` se ejecuta desde **Actions → Deploy → Run workflow** tras activar **Settings → Pages → Source: GitHub Actions**.

## Documentación

- [`docs/architecture.md`](docs/architecture.md) — capas, flujo de datos, red y errores.
- [`docs/api-sources.md`](docs/api-sources.md) — endpoints, límites, CORS y términos de cada API.
- [`docs/decisions/`](docs/decisions/) — ADRs del proyecto.
