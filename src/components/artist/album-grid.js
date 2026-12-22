import { renderAlbumCard } from '@/components/album/album-card.js';
import { el } from '@/lib/dom.js';

/** @typedef {import('@/domain/models.js').ReleaseGroup} ReleaseGroup */

/**
 * Rejilla responsive de tarjetas de álbum para la categoría activa.
 *
 * - Lista semántica `ul.album-grid` con un `li.album-grid__item` por lanzamiento;
 *   cada tarjeta la construye `renderAlbumCard` (portada con respaldo, título,
 *   año y enlace a `#/album/<mbid>`).
 * - Tolera `items` ausente o no-array: devuelve la rejilla vacía sin errores.
 *
 * Markup:
 * ```html
 * <ul class="album-grid">
 *   <li class="album-grid__item"><a class="album-card" href="#/album/…">…</a></li>
 * </ul>
 * ```
 *
 * @param {{ items?: ReleaseGroup[] | null }} [options]
 * @returns {HTMLElement}
 */
export function renderAlbumGrid({ items = [] } = {}) {
  const list = Array.isArray(items) ? items : [];

  return el(
    'ul',
    { class: 'album-grid' },
    list.map((item) =>
      el('li', { class: 'album-grid__item' }, renderAlbumCard({ releaseGroup: item })),
    ),
  );
}
