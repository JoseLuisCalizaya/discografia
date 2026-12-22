import { el } from '@/lib/dom.js';
import { formatLifeSpan } from '@/utils/format.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */

/**
 * Traducción de los tipos de artista de MusicBrainz que se muestran en la tarjeta.
 * @type {Readonly<Record<string, string>>}
 */
const TYPE_LABELS = Object.freeze({
  person: 'Persona',
  group: 'Grupo',
  orchestra: 'Orquesta',
  choir: 'Coro',
  character: 'Personaje',
});

/**
 * Códigos especiales de MusicBrainz que `Intl.DisplayNames` no traduce.
 * @type {Readonly<Record<string, string>>}
 */
const SPECIAL_COUNTRY_NAMES = Object.freeze({ XW: 'Mundial', XE: 'Europa' });

/** @type {Intl.DisplayNames | null} */
let regionNames = null;

/**
 * Etiqueta en español del tipo de artista (`Group` → `Grupo`); si no es un tipo
 * conocido se devuelve tal cual. `null` si no hay tipo.
 *
 * @param {string | null | undefined} type
 * @returns {string | null}
 */
function typeLabel(type) {
  if (!type) return null;
  const normalized = String(type).trim();
  if (normalized === '') return null;
  const key = normalized.toLowerCase();
  return Object.hasOwn(TYPE_LABELS, key) ? TYPE_LABELS[key] : normalized;
}

/**
 * Nombre del país en español a partir del código ISO 3166-1 alpha-2 (o de los
 * códigos especiales de MusicBrainz `XW`/`XE`). Si `Intl.DisplayNames` no está
 * disponible o el código no es válido, devuelve el código tal cual.
 *
 * @param {string | null | undefined} code
 * @returns {string | null}
 */
function countryName(code) {
  if (!code) return null;
  const normalized = String(code).trim().toUpperCase();
  if (normalized === '') return null;
  if (Object.hasOwn(SPECIAL_COUNTRY_NAMES, normalized)) return SPECIAL_COUNTRY_NAMES[normalized];
  try {
    regionNames ??= new Intl.DisplayNames(['es'], { type: 'region' });
    return regionNames.of(normalized) ?? normalized;
  } catch {
    return normalized;
  }
}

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
 *   (`Tipo · País · años`, omitiendo las partes ausentes) y desambiguación
 *   (solo si existe).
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
    const metaParts = [
      typeLabel(artist?.type),
      countryName(artist?.country),
      formatLifeSpan(artist?.lifeSpan),
    ].filter(Boolean);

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
          metaParts.length > 0
            ? el('span', { class: 'artist-result__meta' }, metaParts.join(' · '))
            : null,
          artist?.disambiguation
            ? el('span', { class: 'artist-result__disambiguation' }, artist.disambiguation)
            : null,
        ]),
      ]),
    ]);
  });

  return el('section', { class: 'artist-results', 'aria-labelledby': 'artist-results-title' }, [
    el('h2', { class: 'artist-results__summary', id: 'artist-results-title' }, summary),
    el('ul', { class: 'artist-results__list' }, items),
  ]);
}
