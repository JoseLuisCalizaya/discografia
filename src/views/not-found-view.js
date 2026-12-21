import { el } from '@/lib/dom.js';

/**
 * Vista para rutas desconocidas.
 * @returns {HTMLElement}
 */
export function renderNotFoundView() {
  return el('section', { class: 'view view--not-found', 'aria-labelledby': 'not-found-title' }, [
    el('h1', { id: 'not-found-title', class: 'view__title', text: 'Página no encontrada' }),
    el('p', {
      class: 'view__lead',
      text: 'La dirección que abriste no corresponde a ninguna vista de la aplicación.',
    }),
    el('p', {}, [el('a', { href: '#/', text: 'Volver al inicio' })]),
  ]);
}
