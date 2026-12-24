import { el } from '@/lib/dom.js';
import {
  formatReleaseDate,
  formatReleaseType,
  formatTotalDuration,
  formatTrackCount,
} from '@/utils/format.js';

/** @typedef {import('@/domain/models.js').AlbumDetail} AlbumDetail */

/**
 * Monograma del placeholder: primer code point Unicode del título crudo en
 * mayúscula (no segmenta grafemas compuestos); `'?'` si no hay título.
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
    { class: 'album-detail__placeholder', 'aria-hidden': 'true' },
    initialOf(rawTitle),
  );
}

/**
 * Portada grande como `<img>` con respaldo: si la imagen falla (`error`), se
 * sustituye por el placeholder de monograma. Carga inmediata (`loading="eager"`).
 *
 * @param {string} coverUrl
 * @param {string} title
 * @param {string} rawTitle
 * @returns {HTMLElement}
 */
function createCover(coverUrl, title, rawTitle) {
  const img = el('img', {
    class: 'album-detail__cover',
    src: coverUrl,
    alt: `Portada de ${title}`,
    loading: 'eager',
    decoding: 'async',
    width: 1200,
    height: 1200,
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
 * Cabecera del detalle de un álbum.
 *
 * - Portada grande (`<img>` 1200×1200 con `loading="eager"` y
 *   `decoding="async"`) o placeholder de monograma si no hay `coverUrl` o si la
 *   imagen falla; sin `coverUrl` no se crea `<img>`.
 * - Título en `h1#album-title` (fallback `'Sin título'`), id que usa
 *   `aria-labelledby` en `album-view`.
 * - Artista: enlace `#/artist/<mbid>` si `album.artist.mbid` no está vacío;
 *   si no, `span` con el mismo nombre (fallback `'Artista desconocido'`).
 * - Meta: `formatReleaseDate(releaseDate)` + `formatReleaseType(type)` +
 *   número de pistas (`formatTrackCount`) + duración total (`formatTotalDuration`,
 *   suma de duraciones conocidas) + sello (si existe), unidos con `' · '`;
 *   fecha ausente → `'Fecha desconocida'`. Las partes sin datos se omiten.
 * - Tolera `album` ausente, `null` o `{}` sin lanzar. Los enlaces a tiendas y
 *   previews pertenecen a la Fase 5.
 * - Todo el texto se inserta con `textContent`/atributos (`el()`), nunca como HTML.
 *
 * Markup:
 * ```html
 * <header class="album-detail">
 *   <div class="album-detail__cover-wrap">
 *     <img class="album-detail__cover" src="…" alt="Portada de OK Computer"
 *          loading="eager" decoding="async" width="1200" height="1200" />
 *   </div>
 *   <div class="album-detail__info">
 *     <h1 class="album-detail__title" id="album-title">OK Computer</h1>
 *     <a class="album-detail__artist" href="#/artist/…">Radiohead</a>
 *     <p class="album-detail__meta">21 may 1997 · Álbum · 12 pistas · 53 min · Parlophone</p>
 *   </div>
 * </header>
 * ```
 *
 * @param {{ album?: AlbumDetail | null }} [options]
 * @returns {HTMLElement}
 */
export function renderAlbumDetail({ album } = {}) {
  const rawTitle = String(album?.title ?? '').trim();
  const title = rawTitle || 'Sin título';
  const coverUrl = typeof album?.coverUrl === 'string' ? album.coverUrl.trim() : '';
  const artistName = String(album?.artist?.name ?? '').trim() || 'Artista desconocido';
  const artistMbid = typeof album?.artist?.mbid === 'string' ? album.artist.mbid.trim() : '';
  const label = typeof album?.label === 'string' ? album.label.trim() : '';
  const tracks = Array.isArray(album?.tracks) ? album.tracks : [];
  const trackCount = tracks.length > 0 ? formatTrackCount(tracks.length) : '';
  const totalSeconds = tracks.reduce((total, track) => {
    const seconds = track?.durationSeconds;
    return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? total + seconds
      : total;
  }, 0);
  const totalDuration = formatTotalDuration(totalSeconds);
  const meta = [
    formatReleaseDate(album?.releaseDate),
    formatReleaseType(album?.type),
    trackCount,
    totalDuration,
    label,
  ]
    .filter(Boolean)
    .join(' · ');

  const cover =
    coverUrl === '' ? createPlaceholder(rawTitle) : createCover(coverUrl, title, rawTitle);

  const artist =
    artistMbid === ''
      ? el('span', { class: 'album-detail__artist' }, artistName)
      : el(
          'a',
          {
            class: 'album-detail__artist',
            href: `#/artist/${encodeURIComponent(artistMbid)}`,
          },
          artistName,
        );

  return el('header', { class: 'album-detail' }, [
    el('div', { class: 'album-detail__cover-wrap' }, cover),
    el('div', { class: 'album-detail__info' }, [
      el('h1', { class: 'album-detail__title', id: 'album-title' }, title),
      artist,
      el('p', { class: 'album-detail__meta' }, meta),
    ]),
  ]);
}
