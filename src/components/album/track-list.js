import { renderEmptyState } from '@/components/ui/empty-state.js';
import { el } from '@/lib/dom.js';
import { formatDuration } from '@/utils/format.js';

/** @typedef {import('@/domain/models.js').Track} Track */

/**
 * Número de disco positivo truncado; inválido, ausente o ≤ 0 → 1.
 *
 * @param {unknown} value
 * @returns {number}
 */
function toDiscNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : 1;
}

/**
 * Posición positiva truncada; inválida o ausente → `fallback`.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function toPosition(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : fallback;
}

/**
 * Lista de pistas de un álbum, agrupada por `discNumber`.
 *
 * - Filtra pistas que no sean objetos y agrupa por disco (fallback 1) en orden
 *   de aparición, conservando dentro de cada disco el orden recibido (el mapper
 *   ya ordena por disco y posición).
 * - Pinta un `div.track-list__disc` con un `<ol class="track-list__items">` por
 *   disco; añade `h3.track-list__disc-title` («Disco 1», «Disco 2», …) solo si
 *   hay más de un disco.
 * - Cada `<li class="track-list__item">` contiene posición (fallback índice + 1
 *   dentro de su disco), nombre (fallback `'Sin título'`) y duración con
 *   `formatDuration` (`null`/inválido → `'—'`). La posición visible es
 *   decorativa (`aria-hidden="true"`) porque el `<ol>` ya aporta numeración.
 * - `tracks` vacío, ausente, no-array o solo entradas mal formadas → sección con
 *   el `h2` y `empty-state` «Sin pistas».
 * - Sin previews en la Fase 4 (llegan en la Fase 5 cuando `Track` tenga
 *   `previewUrl`); sin `innerHTML` ni campos crudos de MusicBrainz.
 *
 * Markup:
 * ```html
 * <section class="track-list" aria-labelledby="track-list-title">
 *   <h2 class="track-list__title" id="track-list-title">Pistas</h2>
 *   <div class="track-list__disc">
 *     <h3 class="track-list__disc-title">Disco 2</h3> <!-- solo si hay varios -->
 *     <ol class="track-list__items">
 *       <li class="track-list__item">
 *         <span class="track-list__position" aria-hidden="true">1</span>
 *         <span class="track-list__name">Airbag</span>
 *         <span class="track-list__duration">4:44</span>
 *       </li>
 *     </ol>
 *   </div>
 * </section>
 * ```
 *
 * @param {{ tracks?: Track[] | null }} [options]
 * @returns {HTMLElement}
 */
export function renderTrackList({ tracks } = {}) {
  const list = (Array.isArray(tracks) ? tracks : []).filter(
    (track) => track && typeof track === 'object' && !Array.isArray(track),
  );

  /** @type {Map<number, Track[]>} */
  const groups = new Map();
  for (const track of list) {
    const discNumber = toDiscNumber(track.discNumber);
    const bucket = groups.get(discNumber);
    if (bucket) {
      bucket.push(track);
    } else {
      groups.set(discNumber, [track]);
    }
  }

  const discNodes = [...groups.entries()].map(([discNumber, discTracks]) => {
    const items = discTracks.map((track, index) =>
      el('li', { class: 'track-list__item' }, [
        el(
          'span',
          { class: 'track-list__position', 'aria-hidden': 'true' },
          String(toPosition(track.position, index + 1)),
        ),
        el('span', { class: 'track-list__name' }, String(track.title ?? '').trim() || 'Sin título'),
        el('span', { class: 'track-list__duration' }, formatDuration(track.durationSeconds)),
      ]),
    );

    return el('div', { class: 'track-list__disc' }, [
      groups.size > 1 ? el('h3', { class: 'track-list__disc-title' }, `Disco ${discNumber}`) : null,
      el('ol', { class: 'track-list__items' }, items),
    ]);
  });

  const content =
    groups.size === 0
      ? [
          renderEmptyState({
            title: 'Sin pistas',
            description: 'Este álbum no tiene pistas registradas.',
          }),
        ]
      : discNodes;

  return el('section', { class: 'track-list', 'aria-labelledby': 'track-list-title' }, [
    el('h2', { class: 'track-list__title', id: 'track-list-title' }, 'Pistas'),
    ...content,
  ]);
}
