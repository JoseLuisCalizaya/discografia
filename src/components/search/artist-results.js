import { el } from '@/lib/dom.js';
import { formatArtistMetaLine } from '@/utils/artist-format.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */

/**
 * Monograma para el avatar: primer carácter Unicode (letra, acento o emoji) en
 * mayúscula; `'?'` si el nombre está vacío.
 *
 * @param {unknown} name
 * @returns {string}
 */
function initialOf(name) {
  return (Array.from(String(name ?? '').trim())[0] ?? '?').toUpperCase() || '?';
}

/**
 * Lista de artistas candidatos para desambiguar homónimos.
 *
 * - Avatar/monograma de respaldo (MusicBrainz no suministra fotos de artistas y
 *   `Artist.imageUrl` es `null` por ahora), nombre, línea de metadatos
 *   (`Tipo · País · años`, vía `utils/artist-format.js › formatArtistMetaLine`)
 *   y desambiguación (solo si existe).
 * - Cada resultado es un enlace `#/artist/<mbid>` (navegación nativa por hash);
 *   `onSelect(artist)` opcional se llama en el clic sin frenar la navegación.
 * - Todo el texto se inserta con `textContent` (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <section class="artist-results" aria-labelledby="artist-results-title">
 *   <h2 class="artist-results__summary" id="artist-results-title">4 artistas para «Radiohead»</h2>
 *   <ul class="artist-results__list">
 *     <li class="artist-result">
 *       <a class="artist-result__link" href="#/artist/<mbid>">
 *         <span class="artist-result__avatar" aria-hidden="true">R</span>
 *         <span class="artist-result__body">
 *           <span class="artist-result__name">Radiohead</span>
 *           <span class="artist-result__meta">Grupo · Reino Unido · 1985–presente</span>
 *           <span class="artist-result__disambiguation">tribute band</span>
 *         </span>
 *         <span class="artist-result__chevron" aria-hidden="true">›</span>
 *       </a>
 *     </li>
 *   </ul>
 * </section>
 * ```
 *
 * @param {{ artists?: Artist[], query?: string, onSelect?: (artist: Artist) => void }} [options]
 * @returns {HTMLElement}
 */
export function renderArtistResults({ artists = [], query = '', onSelect } = {}) {
  const list = Array.isArray(artists) ? artists : [];
  const term = String(query ?? '').trim();
  const count = list.length;
  const noun = count === 1 ? 'artista' : 'artistas';
  const summary = term === '' ? `${count} ${noun}` : `${count} ${noun} para «${term}»`;

  const items = list.map((artist) => {
    const metaLine = formatArtistMetaLine(artist);

    /** @type {Record<string, unknown>} */
    const linkAttributes = {
      class: 'artist-result__link',
      href: `#/artist/${encodeURIComponent(artist?.mbid ?? '')}`,
    };
    if (typeof onSelect === 'function') {
      linkAttributes.onClick = () => onSelect(artist);
    }

    return el('li', { class: 'artist-result' }, [
      el('a', linkAttributes, [
        el(
          'span',
          { class: 'artist-result__avatar', 'aria-hidden': 'true' },
          initialOf(artist?.name),
        ),
        el('span', { class: 'artist-result__body' }, [
          el('span', { class: 'artist-result__name' }, String(artist?.name ?? '')),
          metaLine === '' ? null : el('span', { class: 'artist-result__meta' }, metaLine),
          artist?.disambiguation
            ? el('span', { class: 'artist-result__disambiguation' }, artist.disambiguation)
            : null,
        ]),
        el('span', { class: 'artist-result__chevron', 'aria-hidden': 'true' }, '›'),
      ]),
    ]);
  });

  return el('section', { class: 'artist-results', 'aria-labelledby': 'artist-results-title' }, [
    el('h2', { class: 'artist-results__summary', id: 'artist-results-title' }, summary),
    el('ul', { class: 'artist-results__list' }, items),
  ]);
}
