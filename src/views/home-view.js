import { renderArtistResults } from '@/components/search/artist-results.js';
import { renderRecentSearches } from '@/components/search/recent-searches.js';
import { renderSearchBar } from '@/components/search/search-bar.js';
import { renderEmptyState } from '@/components/ui/empty-state.js';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { renderLoadingState } from '@/components/ui/loading-state.js';
import { isAbortError } from '@/lib/abort.js';
import { el } from '@/lib/dom.js';
import { createRecentSearches } from '@/lib/recent-searches.js';
import { catalog as defaultCatalog } from '@/services/catalog.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */
/**
 * @typedef {object} CatalogSource
 * @property {(query: string, options?: { signal?: AbortSignal }) => Promise<Artist[]>} searchArtists
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<string | null>} [findArtistImage]
 */
/**
 * @typedef {object} RecentSearchesStore
 * @property {() => string[]} list
 * @property {(term: string) => string[]} add
 * @property {() => void} clear
 */

/**
 * Vista de inicio (`#/`): buscador de artistas conectado a `catalog.searchArtists`
 * y búsquedas recientes persistentes.
 *
 * Estados del área de resultados: idle → loading → results | empty | error.
 * - Cada búsqueda aborta la anterior (`AbortController`) y usa un contador de
 *   petición para ignorar respuestas obsoletas aunque la fuente ignore el signal.
 * - `onReset` (input < 2 caracteres) aborta la petición en curso y vuelve a idle.
 * - Si la vista ya no está conectada al DOM (`!root.isConnected`), no se pinta nada.
 * - Búsquedas recientes: se pintan bajo el buscador si hay términos guardados;
 *   una búsqueda con éxito (resultados o vacío) guarda el término; pulsar un
 *   término rellena el input y relanza `runSearch` al momento; «Limpiar» vacía
 *   el historial (`recentSearches` es inyectable para tests).
 * - Fotos de los resultados: si el catálogo expone `findArtistImage`, se pasan
 *   a `artist-results` para cargarlas de forma progresiva en segundo plano con
 *   un `AbortController` propio; una nueva búsqueda o `reset` las cancela.
 *
 * Markup:
 * ```html
 * <section class="view view--home view--home-idle" aria-labelledby="home-title">
 *   <h1 id="home-title" class="view__title">Encuentra todos los álbumes de tu artista</h1>
 *   <p class="view__lead">…</p>
 *   <form class="search-bar" role="search">…</form>
 *   <div class="home-view__recent">…</div> <!-- búsquedas recientes -->
 *   <div class="home-view__results">…</div> <!-- estado actual -->
 * </section>
 * ```
 *
 * @param {{
 *   catalog?: CatalogSource,
 *   recentSearches?: RecentSearchesStore,
 * }} [deps]
 * @returns {HTMLElement}
 */
export function renderHomeView({
  catalog = defaultCatalog,
  recentSearches = createRecentSearches(),
} = {}) {
  const results = el('div', { class: 'home-view__results' });
  const recent = el('div', { class: 'home-view__recent' });
  /** @type {AbortController | null} */
  let controller = null;
  /** @type {AbortController | null} */
  let photosController = null;
  let requestId = 0;

  /** @param {Node} node */
  const show = (node) => results.replaceChildren(node);

  const cancelPhotos = () => {
    photosController?.abort();
    photosController = null;
  };

  const reset = () => {
    requestId += 1;
    controller?.abort();
    controller = null;
    cancelPhotos();
    results.replaceChildren();
    root.classList.add('view--home-idle');
  };

  /** @param {string} query */
  async function runSearch(query) {
    const term = String(query ?? '').trim();
    if (term.length < 2) {
      reset();
      return;
    }

    root.classList.remove('view--home-idle');
    requestId += 1;
    const currentId = requestId;
    controller?.abort();
    controller = new AbortController();
    cancelPhotos();
    const { signal } = controller;

    show(renderLoadingState({ message: 'Buscando artistas…' }));

    try {
      const artists = await catalog.searchArtists(term, { signal });
      if (currentId !== requestId || signal.aborted || !root.isConnected) return;

      recentSearches.add(term);
      renderRecent();

      if (!Array.isArray(artists) || artists.length === 0) {
        show(
          renderEmptyState({
            title: 'Sin resultados',
            description: `No encontramos artistas para «${term}». Prueba con otro nombre o revisa la ortografía.`,
          }),
        );
        return;
      }

      photosController = new AbortController();
      show(
        renderArtistResults({
          artists,
          query: term,
          getArtistImage:
            typeof catalog.findArtistImage === 'function' ? catalog.findArtistImage : undefined,
          signal: photosController.signal,
        }),
      );
    } catch (error) {
      if (currentId !== requestId || signal.aborted || isAbortError(error) || !root.isConnected) {
        return;
      }
      show(renderErrorMessage({ error, onRetry: () => runSearch(term) }));
    } finally {
      // La petición vigente ya terminó (éxito o error): soltar su AbortController.
      // Si otra búsqueda lo reemplazó (currentId !== requestId), no se toca el nuevo.
      if (currentId === requestId) controller = null;
    }
  }

  const searchBar = renderSearchBar({ onSearch: runSearch, onReset: reset });

  /** @param {string} term */
  const selectTerm = (term) => {
    const input = /** @type {HTMLInputElement | null} */ (
      searchBar.querySelector('.search-bar__input')
    );
    if (input) input.value = term;
    void runSearch(term);
  };

  const renderRecent = () => {
    const node = renderRecentSearches({
      terms: recentSearches.list(),
      onSelect: selectTerm,
      onClear: () => {
        recentSearches.clear();
        renderRecent();
      },
    });
    recent.replaceChildren(...(node ? [node] : []));
  };

  const root = el(
    'section',
    { class: 'view view--home view--home-idle', 'aria-labelledby': 'home-title' },
    [
      el('h1', {
        id: 'home-title',
        class: 'view__title',
        text: 'Encuentra todos los álbumes de tu artista',
      }),
      el('p', {
        class: 'view__lead',
        text: 'Busca un artista y explora su discografía completa: álbumes de estudio, EP, sencillos, discos en vivo y recopilaciones.',
      }),
      searchBar,
      recent,
      results,
    ],
  );

  renderRecent();
  return root;
}
