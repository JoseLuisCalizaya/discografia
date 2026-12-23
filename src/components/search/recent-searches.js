import { el } from '@/lib/dom.js';

/**
 * Lista de búsquedas recientes con botones para repetir cada término y un botón
 * opcional «Limpiar».
 *
 * - Normaliza `terms`: ignora valores no-array, no-string y vacíos/solo espacios,
 *   y recorta cada término. Si no queda ninguno devuelve `null` (la vista no
 *   pinta nada).
 * - Cada término es un `<button type="button">` que llama a `onSelect(term)` si
 *   es función; «Limpiar» solo se crea si `onClear` es función y llama a
 *   `onClear()` en el clic.
 * - Todo el texto se inserta con `textContent` (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <section class="recent-searches" aria-labelledby="recent-searches-title">
 *   <div class="recent-searches__header">
 *     <h2 class="recent-searches__title" id="recent-searches-title">Búsquedas recientes</h2>
 *     <button type="button" class="recent-searches__clear">Limpiar</button>
 *   </div>
 *   <ul class="recent-searches__list">
 *     <li class="recent-searches__item">
 *       <button type="button" class="recent-searches__term">Radiohead</button>
 *     </li>
 *   </ul>
 * </section>
 * ```
 *
 * @param {{
 *   terms?: string[] | null,
 *   onSelect?: (term: string) => void,
 *   onClear?: () => void,
 * }} [options]
 * @returns {HTMLElement | null} `null` si no hay términos válidos
 */
export function renderRecentSearches({ terms = [], onSelect, onClear } = {}) {
  const items = (Array.isArray(terms) ? terms : [])
    .filter((term) => typeof term === 'string')
    .map((term) => term.trim())
    .filter((term) => term !== '');

  if (items.length === 0) return null;

  const clearButton =
    typeof onClear === 'function'
      ? el(
          'button',
          {
            type: 'button',
            class: 'recent-searches__clear',
            onClick: () => onClear(),
          },
          'Limpiar',
        )
      : null;

  const termItems = items.map((term) => {
    const button = el('button', { type: 'button', class: 'recent-searches__term' }, term);
    if (typeof onSelect === 'function') {
      button.addEventListener('click', () => onSelect(term));
    }
    return el('li', { class: 'recent-searches__item' }, button);
  });

  return el('section', { class: 'recent-searches', 'aria-labelledby': 'recent-searches-title' }, [
    el('div', { class: 'recent-searches__header' }, [
      el(
        'h2',
        { class: 'recent-searches__title', id: 'recent-searches-title' },
        'Búsquedas recientes',
      ),
      clearButton,
    ]),
    el('ul', { class: 'recent-searches__list' }, termItems),
  ]);
}
