import { getCoverUrl } from '@/services/coverart/client.js';

/**
 * Mappers de MusicBrainz: respuesta cruda de la API → modelos de dominio.
 *
 * Regla: el resto de la aplicación no debe conocer los nombres de campos de
 * MusicBrainz (`first-release-date`, `primary-type`, `secondary-types`,
 * `artist-credit`, `life-span`, …). Todo eso se traduce aquí.
 *
 * Implementados:
 *  - mapArtist(raw)       → Artist (Paso 2)
 *  - mapReleaseGroup(raw) → ReleaseGroup (Paso 9)
 *
 * Pendiente (fase 4):
 *  - mapRelease(raw)      → AlbumDetail + Track[]
 */

/** @typedef {import('@/domain/models.js').Artist} Artist */
/** @typedef {import('@/domain/models.js').ArtistLifeSpan} ArtistLifeSpan */
/** @typedef {import('@/domain/models.js').ReleaseGroup} ReleaseGroup */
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
