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
 * Carga las fotos de las tarjetas de forma progresiva y secuencial.
 *
 * - Las tarjetas ya están pintadas con su monograma; aquí solo se sustituye la
 *   inicial cuando la imagen termina de cargar (`load`).
 * - Se pide una foto cada vez (no se encolan 10 peticiones de golpe): la cola
 *   compartida de TheAudioDB espacia las peticiones 2,1 s para respetar el
 *   límite de 30/min. Las búsquedas repetidas salen de la caché al instante.
 * - Ante un error de red/API se detiene la carga del resto para no insistir
 *   contra un 429: las tarjetas que falten se quedan con su inicial.
 * - Si se aborta la búsqueda (`signal`) o la tarjeta deja de estar en el DOM
 *   (otra búsqueda, navegación), no se pinta nada más.
 *
 * @param {Array<{ artist: Artist, avatar: HTMLElement }>} entries
 * @param {(mbid: string, options?: { signal?: AbortSignal }) => Promise<string | null>} getArtistImage
 * @param {AbortSignal | undefined} signal
 */
async function loadArtistPhotos(entries, getArtistImage, signal) {
  for (const { artist, avatar } of entries) {
    if (signal?.aborted || !avatar.isConnected) return;

    const mbid = String(artist?.mbid ?? '').trim();
    if (mbid === '') continue;

    let imageUrl;
    try {
      imageUrl = await getArtistImage(mbid, { signal });
    } catch {
      // Silencioso: red, 429, ApiError o cancelación. Se dejan las iniciales.
      return;
    }

    if (signal?.aborted || !avatar.isConnected) return;

    const cleanUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';
    if (!/^https:\/\//i.test(cleanUrl)) continue;

    const photo = el('img', {
      class: 'artist-result__photo',
      src: cleanUrl,
      alt: '',
      loading: 'lazy',
      decoding: 'async',
    });

    photo.addEventListener(
      'load',
      () => {
        if (signal?.aborted || !avatar.isConnected) return;
        photo.classList.add('artist-result__photo--loaded');
        avatar.replaceChildren(photo);
      },
      { once: true },
    );
    photo.addEventListener(
      'error',
      () => {
        // Si la imagen falla, se retira y queda visible el monograma.
        photo.remove();
      },
      { once: true },
    );

    avatar.append(photo);
  }
}

/**
 * Lista de artistas candidatos para desambiguar homónimos.
 *
 * - Avatar/monograma de respaldo (MusicBrainz no suministra fotos de artistas y
 *   `Artist.imageUrl` es `null` en los resultados), nombre, línea de metadatos
 *   (`Tipo · País · años`, vía `utils/artist-format.js › formatArtistMetaLine`)
 *   y desambiguación (solo si existe).
 * - Carga progresiva opcional de fotos: si se pasa `getArtistImage`, se piden
 *   en segundo plano (una cada vez y con el `signal` de la búsqueda) y se
 *   sustituye el monograma con un fade-in cuando la imagen carga; si falta o
 *   falla, se mantiene la inicial. El render nunca espera a las fotos.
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
 *         <span class="artist-result__avatar" aria-hidden="true">
 *           R
 *           <img class="artist-result__photo" src="https://…/small" alt="" loading="lazy" />
 *         </span>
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
 * @param {{
 *   artists?: Artist[],
 *   query?: string,
 *   onSelect?: (artist: Artist) => void,
 *   getArtistImage?: (mbid: string, options?: { signal?: AbortSignal }) => Promise<string | null>,
 *   signal?: AbortSignal,
 * }} [options]
 * @returns {HTMLElement}
 */
export function renderArtistResults({
  artists = [],
  query = '',
  onSelect,
  getArtistImage,
  signal,
} = {}) {
  const list = Array.isArray(artists) ? artists : [];
  const term = String(query ?? '').trim();
  const count = list.length;
  const noun = count === 1 ? 'artista' : 'artistas';
  const summary = term === '' ? `${count} ${noun}` : `${count} ${noun} para «${term}»`;

  /** @type {Array<{ artist: Artist, avatar: HTMLElement }>} */
  const photoEntries = [];

  const items = list.map((artist) => {
    const metaLine = formatArtistMetaLine(artist);
    const avatar = el(
      'span',
      { class: 'artist-result__avatar', 'aria-hidden': 'true' },
      initialOf(artist?.name),
    );
    photoEntries.push({ artist, avatar });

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
        avatar,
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

  const root = el(
    'section',
    { class: 'artist-results', 'aria-labelledby': 'artist-results-title' },
    [
      el('h2', { class: 'artist-results__summary', id: 'artist-results-title' }, summary),
      el('ul', { class: 'artist-results__list' }, items),
    ],
  );

  if (typeof getArtistImage === 'function' && photoEntries.length > 0) {
    // En el microtask la vista ya ha insertado `root` en el DOM: así la
    // comprobación de `avatar.isConnected` es válida y el render no espera.
    queueMicrotask(() => {
      void loadArtistPhotos(photoEntries, getArtistImage, signal);
    });
  }

  return root;
}
