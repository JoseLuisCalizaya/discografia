import { el } from '@/lib/dom.js';

/**
 * Indicador de carga accesible (`role="status"`, `aria-live="polite"`).
 * Se usa mientras se resuelve una petición de catálogo.
 *
 * Markup:
 * ```html
 * <div class="loading-state" role="status" aria-live="polite">
 *   <span class="loading-state__spinner" aria-hidden="true"></span>
 *   <p class="loading-state__message">Cargando…</p>
 * </div>
 * ```
 *
 * @param {{ message?: string }} [options]
 * @returns {HTMLElement}
 */
export function renderLoadingState({ message = 'Cargando…' } = {}) {
  return el('div', { class: 'loading-state', role: 'status', 'aria-live': 'polite' }, [
    el('span', { class: 'loading-state__spinner', 'aria-hidden': 'true' }),
    el('p', { class: 'loading-state__message', text: message }),
  ]);
}
