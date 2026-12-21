import { el } from '@/lib/dom.js';

/**
 * Estado vacío: explica por qué no hay resultados y sugiere una acción
 * (p. ej. «No encontramos artistas para "xyz". Prueba con otro nombre.»).
 *
 * Markup:
 * ```html
 * <div class="empty-state" role="status">
 *   <p class="empty-state__title">Sin resultados</p>
 *   <p class="empty-state__description">…</p> <!-- solo si description no está vacía -->
 * </div>
 * ```
 *
 * `role="status"` hace que el cambio a «vacío» se anuncie en lectores de pantalla.
 * Si `description` está vacía o solo tiene espacios, no se crea el párrafo.
 *
 * @param {{ title?: string, description?: string }} [options]
 * @returns {HTMLElement}
 */
export function renderEmptyState({ title = 'Sin resultados', description = '' } = {}) {
  const descriptionText = String(description ?? '').trim();

  return el('div', { class: 'empty-state', role: 'status' }, [
    el('p', { class: 'empty-state__title', text: title }),
    descriptionText === ''
      ? null
      : el('p', { class: 'empty-state__description', text: descriptionText }),
  ]);
}
