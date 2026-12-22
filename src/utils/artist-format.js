import { formatLifeSpan } from './format.js';

/**
 * Formateadores de presentación para artistas (tipo, país y línea de metadatos).
 * Funciones puras; trabajan con los campos del modelo `Artist` de dominio
 * (nunca con campos crudos de MusicBrainz). Compartidas por `artist-results`
 * y `artist-header`.
 */

/**
 * Traducción de los tipos de artista de MusicBrainz que se muestran en la interfaz.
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
 * conocido se devuelve tal cual (recortado). `null` si no hay tipo o está vacío.
 *
 * @param {string | null | undefined} type
 * @returns {string | null}
 */
export function formatArtistType(type) {
  if (!type) return null;
  const normalized = String(type).trim();
  if (normalized === '') return null;
  const key = normalized.toLowerCase();
  return Object.hasOwn(TYPE_LABELS, key) ? TYPE_LABELS[key] : normalized;
}

/**
 * Nombre del país en español a partir del código ISO 3166-1 alpha-2 (o de los
 * códigos especiales de MusicBrainz `XW`/`XE`). Si `Intl.DisplayNames` no está
 * disponible o el código no es válido, devuelve el código en mayúsculas.
 *
 * @param {string | null | undefined} code
 * @returns {string | null}
 */
export function formatCountryName(code) {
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
 * Línea de metadatos del artista: `Tipo · País · años`, omitiendo las partes
 * ausentes; `''` si no queda ninguna. Tolera `null`/`undefined`.
 *
 * @param {{ type?: string | null, country?: string | null, lifeSpan?: { begin?: string | null, end?: string | null, ended?: boolean } | null } | null} [artist]
 * @returns {string}
 */
export function formatArtistMetaLine(artist = {}) {
  const { type, country, lifeSpan } = artist ?? {};
  return [formatArtistType(type), formatCountryName(country), formatLifeSpan(lifeSpan)]
    .filter(Boolean)
    .join(' · ');
}
