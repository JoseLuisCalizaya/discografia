import { getCoverUrl } from '@/services/coverart/client.js';

/**
 * Mappers de MusicBrainz: respuesta cruda de la API → modelos de dominio.
 *
 * Regla: el resto de la aplicación no debe conocer los nombres de campos de
 * MusicBrainz (`first-release-date`, `primary-type`, `secondary-types`,
 * `artist-credit`, `life-span`, …). Todo eso se traduce aquí.
 *
 * Implementados:
 *  - mapArtist(raw)                       → Artist (Paso 2)
 *  - mapReleaseGroup(raw)                 → ReleaseGroup (Paso 9)
 *  - selectRelease(rawGroup)              → release crudo | null (Paso 13)
 *  - mapAlbumDetail(rawGroup, rawRelease) → AlbumDetail (Paso 13)
 *
 * Pendientes (fase 5):
 *  - mappers de iTunes (previews y portadas de respaldo)
 */

/** @typedef {import('@/domain/models.js').Artist} Artist */
/** @typedef {import('@/domain/models.js').ArtistLifeSpan} ArtistLifeSpan */
/** @typedef {import('@/domain/models.js').AlbumDetail} AlbumDetail */
/** @typedef {import('@/domain/models.js').ReleaseGroup} ReleaseGroup */
/** @typedef {import('@/domain/models.js').Track} Track */
/** @typedef {import('@/domain/release-group.js').AlbumCategory} AlbumCategory */

/**
 * Devuelve el texto recortado, o `null` si falta, no es una cadena o queda vacío.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
function toNullableText(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text === '' ? null : text;
}

/**
 * Normaliza los años de actividad (`life-span`) de un artista de MusicBrainz.
 *
 * La propiedad puede faltar por completo o parcialmente, y `ended` puede venir
 * ausente o `null`; el modelo `ArtistLifeSpan` exige un booleano estricto, así
 * que se garantiza con `Boolean(...)`. Un array u otro objeto sin esos campos
 * produce el mismo fallback que la ausencia de `life-span`.
 *
 * @param {{ begin?: unknown, end?: unknown, ended?: unknown } | null | undefined} rawLifeSpan
 * @returns {ArtistLifeSpan}
 */
function toLifeSpan(rawLifeSpan) {
  if (!rawLifeSpan || typeof rawLifeSpan !== 'object') {
    return { begin: null, end: null, ended: false };
  }
  return {
    begin: toNullableText(rawLifeSpan.begin),
    end: toNullableText(rawLifeSpan.end),
    ended: Boolean(rawLifeSpan.ended),
  };
}

/**
 * Convierte un artista crudo de MusicBrainz (`/artist` o `/artist/{mbid}`) en `Artist`.
 *
 * Normalizaciones:
 *  - `id` → `mbid` (texto recortado; `''` si falta).
 *  - `name`: recortado; si falta o queda vacío → `'Artista desconocido'`.
 *  - `country`, `type`, `disambiguation`: texto recortado o `null` si faltan o están vacíos.
 *  - `lifeSpan`: `{ begin, end, ended }` con `ended` siempre booleano (ver `toLifeSpan`).
 *  - `imageUrl`: siempre `null` (MusicBrainz no suministra fotos de artistas).
 *  - El resto de campos de la API (`sort-name`, `area`, `score`, …) se descartan:
 *    no se hace *spread* de `raw`.
 *
 * @param {Record<string, any>} raw
 * @returns {Artist}
 * @throws {TypeError} si `raw` no es un objeto (o es un array).
 */
export function mapArtist(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('mapArtist: se esperaba un objeto de artista de MusicBrainz');
  }

  return {
    mbid: String(raw.id ?? '').trim(),
    name: toNullableText(raw.name) ?? 'Artista desconocido',
    country: toNullableText(raw.country),
    type: toNullableText(raw.type),
    disambiguation: toNullableText(raw.disambiguation),
    lifeSpan: toLifeSpan(raw['life-span']),
    imageUrl: null,
  };
}

/**
 * Clasifica un release group crudo de MusicBrainz en una categoría de la interfaz.
 *
 * (Movida desde `domain/release-group.js` en el Paso 9: depende del vocabulario de
 * MusicBrainz y por eso pertenece a los mappers.)
 *
 * Prioridad: los tipos secundarios `Live` y `Compilation` mandan sobre el primario
 * (un álbum en vivo va a «En vivo», no a «Álbumes de estudio»). Sin distinguir
 * mayúsculas/minúsculas ni espacios alrededor; un `secondary-types` ausente o
 * no-array se trata como `[]`.
 *
 * @param {{ 'primary-type'?: string | null, 'secondary-types'?: unknown[] | null } | null | undefined} raw
 * @returns {AlbumCategory}
 */
function classifyReleaseGroup(raw) {
  const secondary = new Set(
    (Array.isArray(raw?.['secondary-types']) ? raw['secondary-types'] : []).map((type) =>
      String(type).trim().toLowerCase(),
    ),
  );

  if (secondary.has('live')) return 'live';
  if (secondary.has('compilation')) return 'compilation';

  switch (
    String(raw?.['primary-type'] ?? '')
      .trim()
      .toLowerCase()
  ) {
    case 'album':
      return 'studio';
    case 'ep':
      return 'ep';
    case 'single':
      return 'single';
    default:
      return 'other';
  }
}

/**
 * Convierte un release group crudo de MusicBrainz en `ReleaseGroup`.
 *
 * Normalizaciones:
 *  - `id` → `mbid` (texto recortado; `''` si falta).
 *  - `title`: recortado; si falta o queda vacío → `'Sin título'`.
 *  - `first-release-date` → `firstReleaseDate` (fecha ISO parcial o `null` si falta/está vacía).
 *  - `category` vía `classifyReleaseGroup`.
 *  - `coverUrl`: `getCoverUrl(mbid, 500)`; `''` si el crudo no trae `id` (no se construye
 *    una URL inválida; la tarjeta mostrará el placeholder).
 *  - El resto de campos de la API (`score`, `tags`, `artist-credit`, `primary-type-id`,
 *    `disambiguation`, …) se descartan: no se hace *spread* de `raw`.
 *
 * @param {Record<string, any>} raw
 * @returns {ReleaseGroup}
 * @throws {TypeError} si `raw` no es un objeto (o es un array).
 */
export function mapReleaseGroup(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('mapReleaseGroup: se esperaba un objeto de release group de MusicBrainz');
  }

  const mbid = String(raw.id ?? '').trim();
  return {
    mbid,
    title: toNullableText(raw.title) ?? 'Sin título',
    firstReleaseDate: toNullableText(raw['first-release-date']),
    category: classifyReleaseGroup(raw),
    coverUrl: mbid === '' ? '' : getCoverUrl(mbid, 500),
  };
}

/**
 * Elige el release más adecuado de un release group crudo de MusicBrainz.
 *
 * - Solo considera entradas de `releases` que sean objetos con `id` no vacío.
 * - Prioriza `status: "Official"` (sin distinguir mayúsculas ni espacios); si no
 *   hay ninguno, usa todos los releases válidos.
 * - Entre el pool elegido, toma el de `date` no vacía más antigua (comparación
 *   lexicográfica ISO: `'1997' < '1997-05' < '1997-05-21'`). Los empates
 *   conservan el orden de la API y las fechas vacías quedan descartadas.
 * - Si ningún candidato tiene fecha, devuelve el primero del pool.
 * - Tolerante: `releases` ausente/no-array o grupo inválido → `null`.
 *
 * @param {Record<string, any> | null | undefined} rawGroup Release group crudo.
 * @returns {Record<string, any> | null} Release crudo elegido (mismo objeto) o `null`.
 */
export function selectRelease(rawGroup) {
  if (!rawGroup || typeof rawGroup !== 'object' || Array.isArray(rawGroup)) return null;

  const releases = Array.isArray(rawGroup.releases) ? rawGroup.releases : [];
  const candidates = releases.filter(
    (release) =>
      release &&
      typeof release === 'object' &&
      !Array.isArray(release) &&
      toNullableText(release.id) !== null,
  );
  if (candidates.length === 0) return null;

  const official = candidates.filter(
    (release) => toNullableText(release.status)?.toLowerCase() === 'official',
  );
  const pool = official.length > 0 ? official : candidates;

  /** @type {Record<string, any> | null} */
  let best = null;
  let bestDate = '';

  for (const release of pool) {
    const date = toNullableText(release.date);
    if (date === null) continue;
    if (best === null || date < bestDate) {
      best = release;
      bestDate = date;
    }
  }

  return best ?? pool[0];
}

/**
 * Entero positivo truncado o `fallback` si el valor no es un número finito ≥ 1.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function toPositiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : fallback;
}

/**
 * Convierte `length` de MusicBrainz (milisegundos) a segundos redondeados.
 * Valores ausentes, no numéricos o ≤ 0 → `null` (duración desconocida).
 *
 * @param {unknown} length
 * @returns {number | null}
 */
function toDurationSeconds(length) {
  if (length === null || length === undefined || length === '') return null;
  const ms = Number(length);
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms / 1000) : null;
}

/**
 * Primera entrada válida de `artist-credit` de un crudo (o `null`).
 *
 * @param {Record<string, any> | null | undefined} raw
 * @returns {{ name?: unknown, artist?: { id?: unknown, name?: unknown } } | null}
 */
function firstArtistCredit(raw) {
  const credits = Array.isArray(raw?.['artist-credit']) ? raw['artist-credit'] : [];
  for (const credit of credits) {
    if (credit && typeof credit === 'object' && !Array.isArray(credit)) {
      return /** @type {{ name?: unknown, artist?: { id?: unknown, name?: unknown } }} */ (credit);
    }
  }
  return null;
}

/**
 * Normaliza el artista principal de un `artist-credit` al modelo de `AlbumDetail`.
 *
 * @param {{ name?: unknown, artist?: { id?: unknown, name?: unknown } } | null} credit
 * @returns {{ mbid: string | null, name: string }}
 */
function mapArtistSummary(credit) {
  return {
    mbid: toNullableText(credit?.artist?.id),
    name:
      toNullableText(credit?.name) ?? toNullableText(credit?.artist?.name) ?? 'Artista desconocido',
  };
}

/**
 * Primer nombre de sello no vacío de `label-info` (o `null`).
 *
 * @param {Record<string, any> | null | undefined} rawRelease
 * @returns {string | null}
 */
function firstLabelName(rawRelease) {
  const labelInfo = Array.isArray(rawRelease?.['label-info']) ? rawRelease['label-info'] : [];
  for (const info of labelInfo) {
    const name = toNullableText(info?.label?.name);
    if (name !== null) return name;
  }
  return null;
}

/**
 * Convierte `media[].tracks[]` de un release crudo en `Track[]`, ordenado por
 * `discNumber` y `position`. Ignora discos/pistas mal formados.
 *
 * @param {Record<string, any> | null | undefined} rawRelease
 * @returns {Track[]}
 */
function mapTracks(rawRelease) {
  const media = Array.isArray(rawRelease?.media) ? rawRelease.media : [];
  /** @type {Track[]} */
  const tracks = [];

  media.forEach((disc, discIndex) => {
    if (!disc || typeof disc !== 'object' || Array.isArray(disc)) return;
    const discNumber = toPositiveInt(disc.position, discIndex + 1);
    /** @type {any[]} */
    const rawTracks = Array.isArray(disc.tracks) ? disc.tracks : [];

    rawTracks.forEach((rawTrack, trackIndex) => {
      if (!rawTrack || typeof rawTrack !== 'object' || Array.isArray(rawTrack)) return;
      tracks.push({
        position: toPositiveInt(rawTrack.position, trackIndex + 1),
        discNumber,
        title:
          toNullableText(rawTrack.title) ??
          toNullableText(rawTrack.recording?.title) ??
          'Sin título',
        durationSeconds: toDurationSeconds(rawTrack.length),
      });
    });
  });

  return tracks.sort((a, b) => a.discNumber - b.discNumber || a.position - b.position);
}

/**
 * Convierte un release group crudo y su release crudo en `AlbumDetail`.
 *
 * Normalizaciones:
 *  - `mbid`: `rawGroup.id` recortado (`''` si falta).
 *  - `title`: `rawGroup.title` → fallback `rawRelease.title` → `'Sin título'`.
 *  - `artist`: primera entrada válida de `artist-credit` del grupo (fallback
 *    release): `{ mbid: artist.id | null, name: credit.name | artist.name | 'Artista desconocido' }`.
 *  - `releaseDate`: `rawRelease.date` → fallback `rawGroup['first-release-date']` → `null`.
 *  - `type`: `rawGroup['primary-type']` recortado o `null`.
 *  - `label`: primer `label-info[].label.name` no vacío del release, recortado o `null`.
 *  - `coverUrl`: `getCoverUrl(mbid, 1200)`; `''` si el mbid está vacío.
 *  - `tracks`: `media[].tracks[]` aplanados, con `discNumber` de `media.position`
 *    (fallback índice + 1), `position` de `track.position` (fallback índice + 1),
 *    título de `track.title` → `recording.title` → `'Sin título'` y
 *    `durationSeconds` = `length` (ms) > 0 ? `Math.round(ms / 1000)` : `null`;
 *    ordenados por `discNumber` y `position` ascendentes.
 *
 * - `rawRelease` ausente, `null` o no-objeto se trata como ausencia de release
 *   (`tracks: []`, `label: null`, fecha del grupo si existe).
 * - Lanza `TypeError` si `rawGroup` no es un objeto (o es un array).
 * - No hace *spread* de los crudos ni los muta.
 *
 * @param {Record<string, any>} rawGroup
 * @param {Record<string, any> | null} [rawRelease]
 * @returns {AlbumDetail}
 * @throws {TypeError} si `rawGroup` no es un objeto válido
 */
export function mapAlbumDetail(rawGroup, rawRelease = null) {
  if (!rawGroup || typeof rawGroup !== 'object' || Array.isArray(rawGroup)) {
    throw new TypeError('mapAlbumDetail: se esperaba un objeto de release group de MusicBrainz');
  }

  /** @type {Record<string, any> | null} */
  const release =
    rawRelease && typeof rawRelease === 'object' && !Array.isArray(rawRelease) ? rawRelease : null;
  const mbid = String(rawGroup.id ?? '').trim();

  return {
    mbid,
    title: toNullableText(rawGroup.title) ?? toNullableText(release?.title) ?? 'Sin título',
    artist: mapArtistSummary(firstArtistCredit(rawGroup) ?? firstArtistCredit(release)),
    releaseDate: toNullableText(release?.date) ?? toNullableText(rawGroup['first-release-date']),
    type: toNullableText(rawGroup['primary-type']),
    label: firstLabelName(release),
    coverUrl: mbid === '' ? '' : getCoverUrl(mbid, 1200),
    tracks: mapTracks(release),
  };
}
