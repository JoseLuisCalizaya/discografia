import { config } from '@/config/index.js';
import { debounce } from '@/lib/debounce.js';
import { el } from '@/lib/dom.js';

/** Longitud mínima del término para lanzar una búsqueda (decisión de producto). */
const MIN_QUERY_LENGTH = 2;

/**
 * Recorta el valor del input; `''` si no es texto.
 * @param {unknown} value
 * @returns {string}
 */
const normalizeQuery = (value) => String(value ?? '').trim();

/**
 * Barra de búsqueda de artistas.
 *
 * - La etiqueta es accesible para lectores de pantalla pero se oculta visualmente
 *   con `.sr-only`; el campo lleva un icono de lupa decorativo (`aria-hidden`).
 * - Comportamiento:
 * - `input` con `debounce` (`debounceMs`, por defecto `config.limits.searchDebounceMs`):
 *   al dejar de teclear llama a `onSearch(term)` si el término recortado tiene ≥ 2 caracteres.
 *   El debounce lee `input.value` al dispararse, así que siempre envía el último término.
 * - Si el término baja de 2 caracteres: cancela el debounce pendiente y llama a `onReset()`
 *   (opcional) para que la vista vuelva al estado inicial.
 * - Envío inmediato (Enter o botón «Buscar»): cancela el debounce pendiente y llama a
 *   `onSearch(term)` al momento, aunque repita el término anterior.
 * - Envío con menos de 2 caracteres: cancela el debounce y no busca. No llama a `onReset()`
 *   porque `handleInput` ya lo hizo al bajar de 2 caracteres (evita resets duplicados).
 * - Con menos de 2 caracteres nunca llama a `onSearch` (decisión de producto compartida con
 *   `musicbrainz/client.js`: artistas de una sola letra como «X» quedan fuera de esta versión).
 *
 * Ciclo de vida: solo registra listeners sobre sus propios nodos y deja como máximo un timer
 * de `debounceMs`; al quitar el formulario del DOM, el closure queda libre cuando el timer se
 * dispara o se cancela. La vista es responsable de ignorar resultados si ya no está montada
 * (p. ej. con `AbortController` o comprobando `isConnected`).
 *
 * El estado de carga («Buscando…») no lo pinta este componente: lo muestra la vista con
 * `loading-state`.
 *
 * Markup:
 * ```html
 * <form class="search-bar" role="search">
 *   <label class="search-bar__label sr-only" for="artist-search">Busca un artista</label>
 *   <div class="search-bar__row">
 *     <div class="search-bar__field">
 *       <span class="search-bar__icon" aria-hidden="true"></span>
 *       <input class="search-bar__input" id="artist-search" name="q" type="search"
 *              placeholder="Ej.: Radiohead, Soda Stereo…" autocomplete="off" />
 *     </div>
 *     <button class="search-bar__submit" type="submit">Buscar</button>
 *   </div>
 * </form>
 * ```
 *
 * @param {{
 *   onSearch?: (query: string) => void,
 *   onReset?: () => void,
 *   debounceMs?: number,
 *   inputId?: string,
 * }} [options]
 * @returns {HTMLFormElement} el `<form>` (el input es `form.querySelector('.search-bar__input')`)
 */
export function renderSearchBar({
  onSearch,
  onReset,
  debounceMs = config.limits.searchDebounceMs,
  inputId = 'artist-search',
} = {}) {
  const search = typeof onSearch === 'function' ? onSearch : () => {};
  const reset = typeof onReset === 'function' ? onReset : () => {};

  const input = /** @type {HTMLInputElement} */ (
    el('input', {
      class: 'search-bar__input',
      id: inputId,
      name: 'q',
      type: 'search',
      placeholder: 'Ej.: Radiohead, Soda Stereo…',
      autocomplete: 'off',
      spellcheck: 'false',
    })
  );

  const debouncedSearch = debounce(() => {
    const term = normalizeQuery(input.value);
    if (term.length >= MIN_QUERY_LENGTH) search(term);
  }, debounceMs);

  const handleInput = () => {
    const term = normalizeQuery(input.value);
    if (term.length < MIN_QUERY_LENGTH) {
      debouncedSearch.cancel();
      reset();
      return;
    }
    debouncedSearch();
  };

  /** @param {Event} event */
  const handleSubmit = (event) => {
    event.preventDefault();
    debouncedSearch.cancel();
    const term = normalizeQuery(input.value);
    if (term.length >= MIN_QUERY_LENGTH) search(term);
  };

  const form = /** @type {HTMLFormElement} */ (
    el('form', { class: 'search-bar', role: 'search' }, [
      el('label', { class: 'search-bar__label sr-only', for: inputId }, 'Busca un artista'),
      el('div', { class: 'search-bar__row' }, [
        el('div', { class: 'search-bar__field' }, [
          el('span', { class: 'search-bar__icon', 'aria-hidden': 'true' }),
          input,
        ]),
        el('button', { class: 'search-bar__submit', type: 'submit' }, 'Buscar'),
      ]),
    ])
  );

  input.addEventListener('input', handleInput);
  form.addEventListener('submit', handleSubmit);

  return form;
}
