import { renderArtistResults } from '@/components/search/artist-results.js';
import { renderSearchBar } from '@/components/search/search-bar.js';
import { renderEmptyState } from '@/components/ui/empty-state.js';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { renderLoadingState } from '@/components/ui/loading-state.js';
import { el } from '@/lib/dom.js';
import { catalog as defaultCatalog } from '@/services/catalog.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */
/**
 * @typedef {object} CatalogSource
 * @property {(query: string, options?: { signal?: AbortSignal }) => Promise<Artist[]>} searchArtists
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
 * Vista de inicio (`#/`): buscador de artistas conectado a `catalog.searchArtists`.
 *
 * Estados del área de resultados: idle → loading → results | empty | error.
 * - Cada búsqueda aborta la anterior (`AbortController`) y usa un contador de
 *   petición para ignorar respuestas obsoletas aunque la fuente ignore el signal.
 * - `onReset` (input < 2 caracteres) aborta la petición en curso y vuelve a idle.
 * - Si la vista ya no está conectada al DOM (`!root.isConnected`), no se pinta nada.
 *
 * Markup:
 * ```html
 * <section class="view view--home" aria-labelledby="home-title">
 *   <h1 id="home-title" class="view__title">Encuentra todos los álbumes de tu artista</h1>
 *   <p class="view__lead">…</p>
 *   <form class="search-bar" role="search">…</form>
 *   <div class="home-view__results">…</div> <!-- estado actual -->
 * </section>
 * ```
 *
 * @param {{ catalog?: CatalogSource }} [deps]
 * @returns {HTMLElement}
 */
export function renderHomeView({ catalog = defaultCatalog } = {}) {
  const results = el('div', { class: 'home-view__results' });
  /** @type {AbortController | null} */
  let controller = null;
  let requestId = 0;

  /** @param {Node} node */
  const show = (node) => results.replaceChildren(node);

  const reset = () => {
    requestId += 1;
    controller?.abort();
    controller = null;
    results.replaceChildren();
  };

  /** @param {string} query */
  async function runSearch(query) {
    const term = String(query ?? '').trim();
    if (term.length < 2) {
      reset();
      return;
    }

    requestId += 1;
    const currentId = requestId;
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;

    show(renderLoadingState({ message: 'Buscando artistas…' }));

    try {
      const artists = await catalog.searchArtists(term, { signal });
      if (currentId !== requestId || signal.aborted || !root.isConnected) return;

      if (!Array.isArray(artists) || artists.length === 0) {
        show(
          renderEmptyState({
            title: 'Sin resultados',
            description: `No encontramos artistas para «${term}». Prueba con otro nombre o revisa la ortografía.`,
          }),
        );
        return;
      }

      show(renderArtistResults({ artists, query: term }));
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

  const root = el('section', { class: 'view view--home', 'aria-labelledby': 'home-title' }, [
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
    results,
  ]);

  return root;
}
