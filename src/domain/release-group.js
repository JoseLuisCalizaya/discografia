/**
 * Reglas de negocio para ordenar y agrupar release groups YA NORMALIZADOS
 * (`ReleaseGroup` de `@/domain/models.js`). Funciones puras: sin DOM, sin red
 * y sin dependencias, fáciles de testear.
 *
 * La clasificación a partir de los tipos crudos de MusicBrainz (`primary-type`,
 * `secondary-types`) vive en `services/musicbrainz/mappers.js › mapReleaseGroup`.
 */

/** @typedef {'studio' | 'ep' | 'single' | 'live' | 'compilation' | 'other'} AlbumCategory */

/** Categorías visibles en la interfaz, en el orden en que se muestran. */
export const ALBUM_CATEGORIES = Object.freeze({
  studio: { label: 'Álbumes de estudio', order: 1 },
  ep: { label: 'EP', order: 2 },
  single: { label: 'Sencillos', order: 3 },
  live: { label: 'En vivo', order: 4 },
  compilation: { label: 'Recopilaciones', order: 5 },
  other: { label: 'Otros', order: 6 },
});

/**
 * Compara dos fechas ISO parciales (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) de forma
 * lexicográfica: independiente del locale y más rápida que `localeCompare`.
 * Un prefijo más corto va antes que su extensión (`'1997'` < `'1997-05-21'`).
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareIsoDates(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Ordena release groups por fecha de primera edición (`firstReleaseDate`, por
 * defecto los más recientes primero). Las fechas vacías o nulas van siempre al
 * final en cualquier dirección; los empates se resuelven por título (locale `es`).
 *
 * @template {{ title: string, firstReleaseDate?: string | null }} T
 * @param {T[]} groups
 * @param {'asc' | 'desc'} [direction]
 * @returns {T[]} nuevo array (no muta la entrada)
 */
export function sortByReleaseDate(groups, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1;

  return [...groups].sort((a, b) => {
    const dateA = a.firstReleaseDate ?? '';
    const dateB = b.firstReleaseDate ?? '';
    if (!dateA && !dateB) return a.title.localeCompare(b.title, 'es');
    if (!dateA) return 1;
    if (!dateB) return -1;
    const byDate = compareIsoDates(dateA, dateB);
    return byDate === 0 ? a.title.localeCompare(b.title, 'es') : factor * byDate;
  });
}

/**
 * Agrupa release groups por su `category` (solo categorías con elementos, en
 * orden de UI). Cada sección se ordena por fecha (más recientes primero).
 * Una categoría desconocida en runtime cae en `other`.
 *
 * @template {{ category: AlbumCategory, title: string, firstReleaseDate?: string | null }} T
 * @param {T[]} groups
 * @returns {Array<{ key: AlbumCategory, label: string, items: T[] }>}
 */
export function groupByCategory(groups) {
  /** @type {Record<AlbumCategory, T[]>} */
  const buckets = { studio: [], ep: [], single: [], live: [], compilation: [], other: [] };

  for (const group of groups) {
    const bucket = Object.hasOwn(buckets, group.category) ? buckets[group.category] : buckets.other;
    bucket.push(group);
  }

  return /** @type {AlbumCategory[]} */ (Object.keys(ALBUM_CATEGORIES))
    .sort((a, b) => ALBUM_CATEGORIES[a].order - ALBUM_CATEGORIES[b].order)
    .map((key) => ({
      key,
      label: ALBUM_CATEGORIES[key].label,
      items: sortByReleaseDate(buckets[key]),
    }))
    .filter((section) => section.items.length > 0);
}

/**
 * Singular/plural por categoría para el resumen de cabecera.
 * @type {Readonly<Record<AlbumCategory, readonly [string, string]>>}
 */
const SUMMARY_NOUNS = Object.freeze({
  studio: ['álbum', 'álbumes'],
  ep: ['EP', 'EP'],
  single: ['sencillo', 'sencillos'],
  live: ['en vivo', 'en vivo'],
  compilation: ['recopilación', 'recopilaciones'],
  other: ['otro', 'otros'],
});

/**
 * Resumen textual de la discografía a partir de las secciones de `groupByCategory`.
 *
 * - Respeta el orden recibido y omite secciones vacías o con clave desconocida.
 * - Pluraliza cada categoría según su número de elementos (los `EP` no cambian).
 * - Tolera `null`/`undefined`/no-array y secciones mal formadas, y devuelve `''`
 *   si no hay nada que contar.
 *
 * @param {Array<{ key: AlbumCategory, items?: unknown[] }> | null | undefined} [sections]
 * @returns {string} p. ej. `2 álbumes · 1 EP · 3 sencillos`; `''` si no hay secciones con items
 */
export function summarizeSections(sections = []) {
  return (Array.isArray(sections) ? sections : [])
    .filter(
      (section) =>
        Object.hasOwn(SUMMARY_NOUNS, section?.key) &&
        Array.isArray(section.items) &&
        section.items.length > 0,
    )
    .map((section) => {
      const [one, many] = SUMMARY_NOUNS[section.key];
      const count = section.items?.length ?? 0;
      return `${count} ${count === 1 ? one : many}`;
    })
    .join(' · ');
}
