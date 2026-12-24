import { renderEmptyState } from '@/components/ui/empty-state.js';
import { el } from '@/lib/dom.js';
import { normalizeTrackTitle } from '@/lib/text.js';
import { formatDuration } from '@/utils/format.js';

/** @typedef {import('@/domain/models.js').Track} Track */
/** @typedef {import('@/domain/models.js').TrackPreview} TrackPreview */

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
 * Lista de pistas de un álbum, agrupada por `discNumber`, con previews opcionales.
 *
 * - Igual que en Fase 4: agrupa por disco (fallback 1) en orden de aparición,
 *   un `div.track-list__disc` con cabecera decorativa `# · Título · Duración`
 *   (`aria-hidden`, una por disco) y `<ol>` por disco, `h3` «Disco N» solo con
 *   varios discos, posición (fallback índice + 1 dentro del disco), título
 *   (fallback `'Sin título'`) y duración con `formatDuration` (`null`/inválido
 *   → `'—'`).
 * - `tracks` vacío/ausente/no-array/solo inválidas → sección con `h2` y
 *   `empty-state` «Sin pistas».
 * - `previews` es un `Map<string, TrackPreview>` opcional indexado por
 *   `normalizeTrackTitle(trackName)` (el que devuelve `catalog.findPreviews`).
 *   Si no es un Map se ignora. Sin previews el DOM es idéntico al de Fase 4.
 * - Para cada pista con preview se añade `<span class="track-list__actions">`:
 *   - botón `.track-list__preview` (`type="button"`, texto `▶`/`⏸`,
 *     `aria-label` «Reproducir/Pausar preview de <título>») si tiene `previewUrl`;
 *   - enlace `.track-list__store` (`href=storeUrl`, `target="_blank"`,
 *     `rel="noopener noreferrer"`, texto «Apple Music», `aria-label`
 *     «Abrir <título> en Apple Music») si tiene `storeUrl`.
 * - Un solo audio suena a la vez por lista: reproducir otra pista pausa la
 *   anterior; al terminar (`ended`), al pulsar de nuevo o si `play()` falla, el
 *   botón vuelve a `▶`. El audio se crea con `new Audio(previewUrl)` solo al
 *   hacer clic.
 * - Sin `innerHTML`; textos y atributos se insertan con `el()`.
 *
 * Markup con preview:
 * ```html
 * <div class="track-list__header" aria-hidden="true">
 *   <span>#</span><span>Título</span><span>Duración</span>
 * </div>
 * <li class="track-list__item">
 *   <span class="track-list__position" aria-hidden="true">1</span>
 *   <span class="track-list__name">Airbag</span>
 *   <span class="track-list__duration">4:44</span>
 *   <span class="track-list__actions">
 *     <button type="button" class="track-list__preview"
 *             aria-label="Reproducir preview de Airbag">▶</button>
 *     <a class="track-list__store" href="https://music.apple.com/…"
 *        target="_blank" rel="noopener noreferrer"
 *        aria-label="Abrir Airbag en Apple Music">Apple Music</a>
 *   </span>
 * </li>
 * ```
 *
 * @param {{ tracks?: Track[] | null, previews?: Map<string, TrackPreview> | null }} [options]
 * @returns {HTMLElement}
 */
export function renderTrackList({ tracks, previews } = {}) {
  const list = (Array.isArray(tracks) ? tracks : []).filter(
    (track) => track && typeof track === 'object' && !Array.isArray(track),
  );

  /** @type {Map<string, TrackPreview>} */
  const previewMap = previews instanceof Map ? previews : new Map();

  /** @type {HTMLAudioElement | null} */
  let currentAudio = null;
  /** @type {HTMLElement | null} */
  let currentButton = null;
  let currentLabel = '';

  function stopCurrent() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }
    if (currentButton) {
      currentButton.textContent = '▶';
      currentButton.setAttribute('aria-label', currentLabel);
    }
    currentAudio = null;
    currentButton = null;
    currentLabel = '';
  }

  /**
   * @param {HTMLElement} button
   * @param {string} title
   * @param {string} previewUrl
   */
  function togglePreview(button, title, previewUrl) {
    if (currentButton === button) {
      stopCurrent();
      return;
    }

    stopCurrent();
    const audio = new Audio(previewUrl);
    currentAudio = audio;
    currentButton = button;
    currentLabel = `Reproducir preview de ${title}`;
    button.textContent = '⏸';
    button.setAttribute('aria-label', `Pausar preview de ${title}`);

    audio.addEventListener(
      'ended',
      () => {
        if (currentAudio === audio) stopCurrent();
      },
      { once: true },
    );

    const playback = audio.play();
    if (playback && typeof playback.catch === 'function') {
      playback.catch(() => {
        if (currentAudio === audio) stopCurrent();
      });
    }
  }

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
    const items = discTracks.map((track, index) => {
      const rawTitle = String(track.title ?? '').trim();
      const title = rawTitle || 'Sin título';
      const preview = previewMap.get(normalizeTrackTitle(track.title));
      const previewUrl = typeof preview?.previewUrl === 'string' ? preview.previewUrl.trim() : '';
      const storeUrl = typeof preview?.storeUrl === 'string' ? preview.storeUrl.trim() : '';

      /** @type {HTMLElement[]} */
      const actions = [];
      if (previewUrl !== '') {
        const button = el(
          'button',
          {
            type: 'button',
            class: 'track-list__preview',
            'aria-label': `Reproducir preview de ${title}`,
          },
          '▶',
        );
        button.addEventListener('click', () => togglePreview(button, title, previewUrl));
        actions.push(button);
      }
      if (storeUrl !== '') {
        actions.push(
          el(
            'a',
            {
              class: 'track-list__store',
              href: storeUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              'aria-label': `Abrir ${title} en Apple Music`,
            },
            'Apple Music',
          ),
        );
      }

      const actionsNode =
        actions.length > 0 ? el('span', { class: 'track-list__actions' }, actions) : null;

      return el('li', { class: 'track-list__item' }, [
        el(
          'span',
          { class: 'track-list__position', 'aria-hidden': 'true' },
          String(toPosition(track.position, index + 1)),
        ),
        el('span', { class: 'track-list__name' }, title),
        el('span', { class: 'track-list__duration' }, formatDuration(track.durationSeconds)),
        actionsNode,
      ]);
    });

    return el('div', { class: 'track-list__disc' }, [
      groups.size > 1 ? el('h3', { class: 'track-list__disc-title' }, `Disco ${discNumber}`) : null,
      el('div', { class: 'track-list__header', 'aria-hidden': 'true' }, [
        el('span', { class: 'track-list__header-position' }, '#'),
        el('span', { class: 'track-list__header-name' }, 'Título'),
        el('span', { class: 'track-list__header-duration' }, 'Duración'),
      ]),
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
