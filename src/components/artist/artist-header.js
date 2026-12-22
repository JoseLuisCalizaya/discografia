import { el } from '@/lib/dom.js';
import { formatArtistMetaLine } from '@/utils/artist-format.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */

/**
 * Cabecera de la vista de artista: nombre, desambiguación, metadatos
 * (`Tipo · País · años`) y resumen de la discografía.
 *
 * - Tolerante con datos ausentes o incompletos: nombre vacío → «Artista
 *   desconocido»; desambiguación, metadatos y resumen solo se pintan si quedan
 *   textos no vacíos.
 * - `summary` es un texto ya formado (p. ej. `summarizeSections(sections)`), lo
 *   que mantiene al componente libre de reglas de conteo.
 * - `id="artist-title"` permite que la vista use `aria-labelledby="artist-title"`.
 * - Todo el texto se inserta con `textContent` (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <header class="artist-header">
 *   <h1 class="artist-header__name" id="artist-title">Radiohead</h1>
 *   <p class="artist-header__disambiguation">tribute band</p>
 *   <p class="artist-header__meta">Grupo · Reino Unido · 1985–presente</p>
 *   <p class="artist-header__summary">2 álbumes · 1 EP · 1 sencillo</p>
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

  return el('header', { class: 'artist-header' }, [
    el('h1', { class: 'artist-header__name', id: 'artist-title' }, name),
    disambiguation === ''
      ? null
      : el('p', { class: 'artist-header__disambiguation' }, disambiguation),
    meta === '' ? null : el('p', { class: 'artist-header__meta' }, meta),
    summaryText === '' ? null : el('p', { class: 'artist-header__summary' }, summaryText),
  ]);
}
