import { renderAlbumFilters } from '@/components/artist/album-filters.js';
import { renderAlbumGrid } from '@/components/artist/album-grid.js';
import { renderArtistHeader } from '@/components/artist/artist-header.js';
import { renderEmptyState } from '@/components/ui/empty-state.js';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { renderLoadingState } from '@/components/ui/loading-state.js';
import { summarizeSections } from '@/domain/release-group.js';
import { el } from '@/lib/dom.js';
import { catalog as defaultCatalog } from '@/services/catalog.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */
/** @typedef {import('@/domain/models.js').AlbumSection} AlbumSection */
/**
 * @typedef {object} CatalogSource
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<{ artist: Artist, sections: AlbumSection[] }>} getArtistDiscography
 */

/**
 * ¿El error es una cancelación (`AbortError`)?
 * @param {unknown} error
 * @returns {boolean}
 */
function isAbortError(error) {
  return (
    typeof error === 'object' &&
    error !== null &&
    /** @type {{ name?: unknown }} */ (error).name === 'AbortError'
  );
}

/**
 * Vista de artista (`#/artist/:mbid`): discografía completa conectada a
 * `catalog.getArtistDiscography`.
 *
 * Estados del contenido:
 * - `loading`: `loading-state` síncrono mientras se resuelven artista y secciones.
 * - `success`: `artist-header` (con resumen de `summarizeSections`),
 *   `album-filters` y `#album-panel` (`role="tabpanel"`) con `album-grid`.
 *   Al cambiar de pestaña solo se sustituye la rejilla del panel, sin
 *   re-renderizar los filtros (conserva el foco).
 * - `empty`: si el artista no tiene lanzamientos (`sections: []`) se muestra la
 *   cabecera y un `empty-state`; si falta el MBID no se llama al catálogo.
 * - `error`: `error-message` con reintento; reintentar repite la carga con un
 *   `AbortController` nuevo.
 *
 * Cada carga aborta la anterior y usa un contador de petición para ignorar
 * respuestas obsoletas aunque la fuente ignore el `signal`. Si la vista ya no
 * está conectada al DOM (`!root.isConnected`), no se pinta nada.
 *
 * Markup:
 * ```html
 * <section class="view view--artist" aria-labelledby="artist-title">
 *   <header class="artist-header">…</header>
 *   <div class="album-filters" role="tablist">…</div>
 *   <div id="album-panel" role="tabpanel" aria-labelledby="album-tab-studio">
 *     <ul class="album-grid">…</ul>
 *   </div>
 * </section>
 * ```
 *
 * @param {{ mbid?: string, catalog?: CatalogSource }} [deps]
 * @returns {HTMLElement}
 */
export function renderArtistView({ mbid, catalog = defaultCatalog } = {}) {
  const id = String(mbid ?? '').trim();
  const root = el('section', { class: 'view view--artist', 'aria-labelledby': 'artist-title' });

  if (id === '') {
    root.replaceChildren(
      renderEmptyState({
        title: 'Artista no encontrado',
        description: 'Falta el identificador del artista en la dirección.',
      }),
    );
    return root;
  }

  /** @type {AbortController | null} */
  let controller = null;
  let requestId = 0;

  /** @param {...Node} nodes */
  const show = (...nodes) => root.replaceChildren(...nodes);

  async function loadArtist() {
    requestId += 1;
    const currentId = requestId;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    show(renderLoadingState({ message: 'Cargando discografía…' }));

    try {
      const data = await catalog.getArtistDiscography(id, { signal });
      if (currentId !== requestId || signal.aborted || !root.isConnected) return;

      const artist = data?.artist ?? null;
      const sections = Array.isArray(data?.sections) ? data.sections : [];
      const summary = summarizeSections(sections);
      const header = renderArtistHeader({ artist, summary });

      if (sections.length === 0) {
        show(
          header,
          renderEmptyState({
            title: 'Sin lanzamientos',
            description: 'Este artista aún no tiene lanzamientos registrados en MusicBrainz.',
          }),
        );
        return;
      }

      const initialKey = sections[0].key;
      const panel = el(
        'div',
        {
          id: 'album-panel',
          role: 'tabpanel',
          'aria-labelledby': `album-tab-${initialKey}`,
        },
        renderAlbumGrid({ items: sections[0].items }),
      );

      const filters = renderAlbumFilters({
        sections,
        activeKey: initialKey,
        onSelect: (key) => {
          const selected = sections.find((section) => section.key === key);
          if (!selected) return;
          panel.setAttribute('aria-labelledby', `album-tab-${key}`);
          panel.replaceChildren(renderAlbumGrid({ items: selected.items }));
        },
      });

      show(header, filters, panel);
    } catch (error) {
      if (currentId !== requestId || signal.aborted || isAbortError(error) || !root.isConnected) {
        return;
      }
      show(
        renderErrorMessage({
          error,
          onRetry: () => {
            void loadArtist();
          },
        }),
      );
    } finally {
      if (currentId === requestId) controller = null;
    }
  }

  void loadArtist();
  return root;
}
