import { renderAlbumDetail } from '@/components/album/album-detail.js';
import { renderTrackList } from '@/components/album/track-list.js';
import { renderEmptyState } from '@/components/ui/empty-state.js';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { renderLoadingState } from '@/components/ui/loading-state.js';
import { isAbortError } from '@/lib/abort.js';
import { el } from '@/lib/dom.js';
import { catalog as defaultCatalog } from '@/services/catalog.js';

/** @typedef {import('@/domain/models.js').AlbumDetail} AlbumDetail */
/** @typedef {import('@/domain/models.js').TrackPreview} TrackPreview */
/**
 * Enlace discreto para volver a la discografía del artista (o al inicio si no
 * hay MBID de artista).
 *
 * @param {AlbumDetail | null} album
 * @returns {HTMLElement}
 */
function renderBackLink(album) {
  const artistName = String(album?.artist?.name ?? '').trim();
  const artistMbid = typeof album?.artist?.mbid === 'string' ? album.artist.mbid.trim() : '';
  const backToArtist = artistMbid !== '' && artistName !== '';
  const link = backToArtist
    ? el(
        'a',
        {
          class: 'album-back__link',
          href: `#/artist/${encodeURIComponent(artistMbid)}`,
        },
        `← Volver a ${artistName}`,
      )
    : el('a', { class: 'album-back__link', href: '#/' }, '← Volver al inicio');

  return el('nav', { class: 'album-back', 'aria-label': 'Volver' }, link);
}
/**
 * @typedef {object} CatalogSource
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<AlbumDetail>} getAlbumDetail
 * @property {(query: { artistName?: string | null, albumTitle?: string | null }, options?: { signal?: AbortSignal }) => Promise<Map<string, TrackPreview>>} [findPreviews]
 */

/**
 * Vista de detalle de álbum (`#/album/:mbid`): cabecera del álbum y tracklist
 * conectadas a `catalog.getAlbumDetail`.
 *
 * Estados del contenido:
 * - `loading`: `loading-state` «Cargando álbum…» síncrono al renderizar.
 * - `success`: enlace `nav.album-back` («← Volver a <Artista>» o «← Volver al
 *   inicio») + `album-detail` + `track-list` (el vacío de pistas lo resuelve
 *   `track-list` con su `empty-state` «Sin pistas»).
 * - `empty`: si falta el MBID no se llama al catálogo; `empty-state`
 *   «Álbum no encontrado».
 * - `error`: `error-message` con reintento; reintentar repite la carga con un
 *   `AbortController` nuevo.
 *
 * Tras mostrar el detalle, si hay pistas y `catalog.findPreviews` está disponible,
 * se cargan previews de iTunes en segundo plano; al llegar solo se sustituye
 * `track-list`. Cualquier fallo de iTunes se ignora: las previews son opcionales.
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
 *   <nav class="album-back" aria-label="Volver">
 *     <a class="album-back__link" href="#/artist/…">← Volver a Radiohead</a>
 *   </nav>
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
  /** @type {AbortController | null} */
  let previewController = null;
  let previewId = 0;

  /** @param {...Node} nodes */
  const show = (...nodes) => root.replaceChildren(...nodes);

  const cancelPreviews = () => {
    previewId += 1;
    previewController?.abort();
    previewController = null;
  };

  /**
   * @param {AlbumDetail} album
   * @param {HTMLElement} trackList
   */
  async function loadPreviews(album, trackList) {
    const findPreviews = catalog.findPreviews;
    if (typeof findPreviews !== 'function') return;

    previewId += 1;
    const currentPreviewId = previewId;
    previewController?.abort();
    previewController = new AbortController();
    const { signal } = previewController;

    try {
      const previews = await findPreviews(
        {
          artistName: album.artist?.name ?? '',
          albumTitle: album.title ?? '',
        },
        { signal },
      );

      if (
        currentPreviewId !== previewId ||
        signal.aborted ||
        !root.isConnected ||
        !trackList.isConnected
      ) {
        return;
      }

      // Un Map vacío (o un valor no-Map defensivo) no aporta botones/enlaces:
      // no se reemplaza el DOM para no perder nodos/foco sin motivo.
      if (!(previews instanceof Map) || previews.size === 0) return;

      trackList.replaceWith(renderTrackList({ tracks: album.tracks, previews }));
    } catch {
      // Previews opcionales: red, 429, ApiError, AbortError, TypeError… se ignoran.
    } finally {
      if (currentPreviewId === previewId) previewController = null;
    }
  }

  async function loadAlbum() {
    cancelPreviews();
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
      const detailNode = renderAlbumDetail({ album });
      const trackList = renderTrackList({ tracks: album?.tracks });
      show(renderBackLink(album), detailNode, trackList);

      if (
        album &&
        Array.isArray(album.tracks) &&
        album.tracks.length > 0 &&
        typeof catalog.findPreviews === 'function'
      ) {
        void loadPreviews(album, trackList);
      }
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
