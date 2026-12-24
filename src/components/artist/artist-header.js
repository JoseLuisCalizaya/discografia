import { el } from '@/lib/dom.js';
import { formatArtistMetaLine } from '@/utils/artist-format.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */

/**
 * Monograma para el avatar de respaldo: primer carácter Unicode (letra, acento
 * o emoji) en mayúscula; `'?'` si el nombre está vacío.
 *
 * @param {unknown} name
 * @returns {string}
 */
function initialOf(name) {
  return (Array.from(String(name ?? '').trim())[0] ?? '?').toUpperCase() || '?';
}

/**
 * Avatar circular: foto del artista si hay una URL `https:` válida; si falta o
 * falla la carga (`error`), monograma con la inicial. La imagen es decorativa
 * respecto al `h1` (que ya anuncia el nombre), pero lleva `alt` descriptivo.
 *
 * @param {string} name
 * @param {string} imageUrl
 * @returns {HTMLElement}
 */
function createAvatar(name, imageUrl) {
  const createMonogram = () =>
    el('span', { class: 'artist-header__monogram', 'aria-hidden': 'true' }, initialOf(name));

  if (imageUrl === '') {
    return el('div', { class: 'artist-header__avatar' }, createMonogram());
  }

  const image = el('img', {
    class: 'artist-header__image',
    src: imageUrl,
    alt: `Foto de ${name}`,
    width: 96,
    height: 96,
    loading: 'lazy',
    decoding: 'async',
  });
  image.addEventListener(
    'error',
    () => {
      image.replaceWith(createMonogram());
    },
    { once: true },
  );

  return el('div', { class: 'artist-header__avatar' }, image);
}

/**
 * Cabecera de la vista de artista: avatar (foto o monograma), nombre,
 * desambiguación, metadatos (`Tipo · País · años`) y resumen de la discografía.
 *
 * - Tolerante con datos ausentes o incompletos: nombre vacío → «Artista
 *   desconocido»; desambiguación, metadatos y resumen solo se pintan si quedan
 *   textos no vacíos.
 * - `artist.imageUrl` solo se usa si es una URL `https:`; si falta, no es
 *   válida o la imagen falla al cargar, se mantiene el monograma de respaldo.
 * - `summary` es un texto ya formado (p. ej. `summarizeSections(sections)`), lo
 *   que mantiene al componente libre de reglas de conteo.
 * - `id="artist-title"` permite que la vista use `aria-labelledby="artist-title"`.
 * - Todo el texto se inserta con `textContent` (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <header class="artist-header">
 *   <div class="artist-header__avatar">
 *     <img class="artist-header__image" src="https://…/small" alt="Foto de Radiohead"
 *          width="96" height="96" loading="lazy" decoding="async" />
 *     <!-- o <span class="artist-header__monogram" aria-hidden="true">R</span> -->
 *   </div>
 *   <div class="artist-header__body">
 *     <h1 class="artist-header__name" id="artist-title">Radiohead</h1>
 *     <p class="artist-header__disambiguation">tribute band</p>
 *     <p class="artist-header__meta">Grupo · Reino Unido · 1985–presente</p>
 *     <p class="artist-header__summary">2 álbumes · 1 EP · 1 sencillo</p>
 *   </div>
 * </header>
 * ```
 *
 * @param {{ artist?: Artist | null, summary?: string }} [options]
 * @returns {HTMLElement}
 */
export function renderArtistHeader({ artist, summary = '' } = {}) {
  const name = String(artist?.name ?? '').trim() || 'Artista desconocido';
  const disambiguation =
    typeof artist?.disambiguation === 'string' ? artist.disambiguation.trim() : '';
  const meta = formatArtistMetaLine(artist ?? {});
  const summaryText = String(summary ?? '').trim();
  const rawImageUrl = typeof artist?.imageUrl === 'string' ? artist.imageUrl.trim() : '';
  const imageUrl = /^https:\/\//i.test(rawImageUrl) ? rawImageUrl : '';

  return el('header', { class: 'artist-header' }, [
    createAvatar(name, imageUrl),
    el('div', { class: 'artist-header__body' }, [
      el('h1', { class: 'artist-header__name', id: 'artist-title' }, name),
      disambiguation === ''
        ? null
        : el('p', { class: 'artist-header__disambiguation' }, disambiguation),
      meta === '' ? null : el('p', { class: 'artist-header__meta' }, meta),
      summaryText === '' ? null : el('p', { class: 'artist-header__summary' }, summaryText),
    ]),
  ]);
}
