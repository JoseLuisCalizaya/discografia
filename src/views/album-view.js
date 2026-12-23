import { renderAlbumDetail } from '@/components/album/album-detail.js';
import { renderTrackList } from '@/components/album/track-list.js';
import { renderEmptyState } from '@/components/ui/empty-state.js';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { renderLoadingState } from '@/components/ui/loading-state.js';
import { isAbortError } from '@/lib/abort.js';
import { el } from '@/lib/dom.js';
import { catalog as defaultCatalog } from '@/services/catalog.js';

/** @typedef {import('@/domain/models.js').AlbumDetail} AlbumDetail */
/**
 * @typedef {object} CatalogSource
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<AlbumDetail>} getAlbumDetail
 */

/**
 * Vista de detalle de álbum (`#/album/:mbid`): cabecera del álbum y tracklist
 * conectadas a `catalog.getAlbumDetail`.
 *
 * Estados del contenido:
 * - `loading`: `loading-state` «Cargando álbum…» síncrono al renderizar.
 * - `success`: `album-detail` + `track-list` (el vacío de pistas lo resuelve
 *   `track-list` con su `empty-state` «Sin pistas»).
 * - `empty`: si falta el MBID no se llama al catálogo; `empty-state`
 *   «Álbum no encontrado».
 * - `error`: `error-message` con reintento; reintentar repite la carga con un
 *   `AbortController` nuevo.
 *
 * Cada carga aborta la anterior y usa un contador de petición para ignorar
 * respuestas obsoletas aunque la fuente ignore el `signal`. Si la vista ya no
 * está conectada al DOM (`!root.isConnected`), no se pinta nada. Un `AbortError`
 * se ignora sin mostrar error.
 *
 * `aria-labelledby="album-title"` apunta al `h1#album-title` que crea
 * `album-detail` al pintar el éxito; en loading/error/empty es transitorio,
 * igual que en `artist-view`.
 *
 * Markup:
 * ```html
 * <section class="view view--album" aria-labelledby="album-title">
 *   <header class="album-detail">…</header>
 *   <section class="track-list">…</section>
 * </section>
 * ```
 *
 * @param {{ mbid?: string, catalog?: CatalogSource }} [deps]
 * @returns {HTMLElement}
 */
export function renderAlbumView({ mbid, catalog = defaultCatalog } = {}) {
  const id = String(mbid ?? '').trim();
  const root = el('section', { class: 'view view--album', 'aria-labelledby': 'album-title' });

  if (id === '') {
    root.replaceChildren(
      renderEmptyState({
        title: 'Álbum no encontrado',
        description: 'Falta el identificador del álbum en la dirección.',
      }),
    );
    return root;
  }

  /** @type {AbortController | null} */
  let controller = null;
  let requestId = 0;

  /** @param {...Node} nodes */
  const show = (...nodes) => root.replaceChildren(...nodes);

  async function loadAlbum() {
    requestId += 1;
    const currentId = requestId;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    show(renderLoadingState({ message: 'Cargando álbum…' }));

    try {
      const data = await catalog.getAlbumDetail(id, { signal });
      if (currentId !== requestId || signal.aborted || !root.isConnected) return;

      const album = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
      show(renderAlbumDetail({ album }), renderTrackList({ tracks: album?.tracks }));
    } catch (error) {
      if (currentId !== requestId || signal.aborted || isAbortError(error) || !root.isConnected) {
        return;
      }
      show(
        renderErrorMessage({
          error,
          onRetry: () => {
            void loadAlbum();
          },
        }),
      );
    } finally {
      if (currentId === requestId) controller = null;
    }
  }

  void loadAlbum();
  return root;
}
