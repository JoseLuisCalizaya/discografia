import { el } from '@/lib/dom.js';
import { formatReleaseYear } from '@/utils/format.js';

/** @typedef {import('@/domain/models.js').ReleaseGroup} ReleaseGroup */

/**
 * Monograma de la portada de respaldo: primer carácter Unicode del título en
 * mayúscula; `'?'` si no hay título.
 *
 * @param {string} rawTitle
 * @returns {string}
 */
function initialOf(rawTitle) {
  return (Array.from(rawTitle)[0] ?? '?').toUpperCase() || '?';
}

/**
 * Placeholder de portada (monograma decorativo, sin imagen).
 *
 * @param {string} rawTitle
 * @returns {HTMLElement}
 */
function createPlaceholder(rawTitle) {
  return el(
    'span',
    { class: 'album-card__placeholder', 'aria-hidden': 'true' },
    initialOf(rawTitle),
  );
}

/**
 * Portada como `<img>` con carga diferida y respaldo: si la imagen falla
 * (`error`), se sustituye por el placeholder de monograma.
 *
 * @param {string} coverUrl
 * @param {string} title
 * @param {string} rawTitle
 * @returns {HTMLElement}
 */
function createCover(coverUrl, title, rawTitle) {
  const img = el('img', {
    class: 'album-card__cover',
    src: coverUrl,
    alt: `Portada de ${title}`,
    loading: 'lazy',
    decoding: 'async',
    width: 500,
    height: 500,
  });

  img.addEventListener(
    'error',
    () => {
      img.replaceWith(createPlaceholder(rawTitle));
    },
    { once: true },
  );

  return img;
}

/**
 * Tarjeta de un lanzamiento: portada (o placeholder si no hay URL o falla la
 * carga), título y año; enlaza a `#/album/<mbid>`.
 *
 * - Tolera un release group ausente o incompleto: título → «Sin título»,
 *   año → «Año desconocido» y portada → placeholder con `'?'`.
 * - La portada se carga con `loading="lazy"` y `decoding="async"`; si no hay
 *   `coverUrl` no se crea `<img>`.
 * - Todos los textos se insertan con `textContent`/atributos (`el()`), nunca
 *   como HTML.
 *
 * Markup:
 * ```html
 * <a class="album-card" href="#/album/<mbid>">
 *   <span class="album-card__cover-wrap">
 *     <img class="album-card__cover" src="…" alt="Portada de OK Computer"
 *          loading="lazy" decoding="async" width="500" height="500" />
 *   </span>
 *   <span class="album-card__body">
 *     <span class="album-card__title">OK Computer</span>
 *     <span class="album-card__year">1997</span>
 *   </span>
 * </a>
 * ```
 *
 * @param {{ releaseGroup?: ReleaseGroup | null }} [options]
 * @returns {HTMLElement}
 */
export function renderAlbumCard({ releaseGroup } = {}) {
  const rawTitle = String(releaseGroup?.title ?? '').trim();
  const title = rawTitle || 'Sin título';
  const year = formatReleaseYear(releaseGroup?.firstReleaseDate);
  const mbid = releaseGroup?.mbid ?? '';
  const coverUrl = typeof releaseGroup?.coverUrl === 'string' ? releaseGroup.coverUrl.trim() : '';

  const cover =
    coverUrl === '' ? createPlaceholder(rawTitle) : createCover(coverUrl, title, rawTitle);

  return el('a', { class: 'album-card', href: `#/album/${encodeURIComponent(mbid)}` }, [
    el('span', { class: 'album-card__cover-wrap' }, cover),
    el('span', { class: 'album-card__body' }, [
      el('span', { class: 'album-card__title' }, title),
      el('span', { class: 'album-card__year' }, year),
    ]),
  ]);
}
