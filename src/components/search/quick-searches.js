import { el } from '@/lib/dom.js';

/** Artistas de ejemplo para probar la aplicación con un solo clic. */
export const SUGGESTED_ARTISTS = Object.freeze([
  'Radiohead',
  'Soda Stereo',
  'Pink Floyd',
  'Charly García',
]);

/**
 * Chips de sugerencia («Prueba con»): botones pequeños para lanzar búsquedas de
 * ejemplo con un solo clic.
 *
 * - Normaliza `suggestions`: ignora valores no-array, no-string y vacíos/solo
 *   espacios, y recorta cada término. Si no queda ninguno devuelve `null`.
 * - Cada término es un `<button type="button">` que llama a `onSelect(term)` si
 *   es función.
 * - Todo el texto se inserta con `textContent` (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <section class="quick-searches" aria-labelledby="quick-searches-title">
 *   <h2 class="quick-searches__title" id="quick-searches-title">Prueba con</h2>
 *   <ul class="quick-searches__list">
 *     <li class="quick-searches__item">
 *       <button type="button" class="quick-searches__term">Radiohead</button>
 *     </li>
 *   </ul>
 * </section>
 * ```
 *
 * @param {{
 *   suggestions?: ReadonlyArray<string> | null,
 *   onSelect?: (term: string) => void,
 * }} [options]
 * @returns {HTMLElement | null} `null` si no hay sugerencias válidas
 */
export function renderQuickSearches({ suggestions = SUGGESTED_ARTISTS, onSelect } = {}) {
  const items = (Array.isArray(suggestions) ? suggestions : [])
    .filter((term) => typeof term === 'string')
    .map((term) => term.trim())
    .filter((term) => term !== '');

  if (items.length === 0) return null;

  const termItems = items.map((term) => {
    const button = el('button', { type: 'button', class: 'quick-searches__term' }, term);
    if (typeof onSelect === 'function') {
      button.addEventListener('click', () => onSelect(term));
    }
    return el('li', { class: 'quick-searches__item' }, button);
  });

  return el('section', { class: 'quick-searches', 'aria-labelledby': 'quick-searches-title' }, [
    el('h2', { class: 'quick-searches__title', id: 'quick-searches-title' }, 'Prueba con'),
    el('ul', { class: 'quick-searches__list' }, termItems),
  ]);
}
