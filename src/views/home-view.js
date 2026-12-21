import { el } from '@/lib/dom.js';

/**
 * Vista de inicio (`#/`): presenta la aplicación y alojará el buscador de artistas.
 * @returns {HTMLElement}
 */
export function renderHomeView() {
  return el('section', { class: 'view view--home', 'aria-labelledby': 'home-title' }, [
    el('h1', {
      id: 'home-title',
      class: 'view__title',
      text: 'Encuentra todos los álbumes de tu artista',
    }),
    el('p', {
      class: 'view__lead',
      text: 'Busca un artista y explora su discografía completa: álbumes de estudio, EP, sencillos, discos en vivo y recopilaciones.',
    }),
    el('p', {
      class: 'view__hint',
      text: 'Fase 2 del roadmap: aquí irán la barra de búsqueda (components/search/search-bar.js) y la lista de artistas candidatos (components/search/artist-results.js).',
    }),
  ]);
}
