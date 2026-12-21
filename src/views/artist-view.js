import { el } from '@/lib/dom.js';

/**
 * Vista de artista (`#/artist/:mbid`): cabecera, filtros por categoría y rejilla de álbumes.
 * @param {{ mbid?: string }} [params]
 * @returns {HTMLElement}
 */
export function renderArtistView({ mbid } = {}) {
  return el('section', { class: 'view view--artist', 'aria-labelledby': 'artist-title' }, [
    el('h1', { id: 'artist-title', class: 'view__title', text: 'Artista' }),
    el('p', {
      class: 'view__hint',
      text: `Fase 3 del roadmap: cabecera del artista, filtros por tipo y rejilla de álbumes para el MBID ${mbid ?? '(desconocido)'}.`,
    }),
  ]);
}
