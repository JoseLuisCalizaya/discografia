import { el } from '@/lib/dom.js';

/**
 * Vista de detalle de álbum (`#/album/:mbid`): datos del álbum y tracklist.
 * @param {{ mbid?: string }} [params]
 * @returns {HTMLElement}
 */
export function renderAlbumView({ mbid } = {}) {
  return el('section', { class: 'view view--album', 'aria-labelledby': 'album-title' }, [
    el('h1', { id: 'album-title', class: 'view__title', text: 'Álbum' }),
    el('p', {
      class: 'view__hint',
      text: `Fase 4 del roadmap: detalle del álbum y tracklist para el MBID ${mbid ?? '(desconocido)'}.`,
    }),
  ]);
}
