/**
 * Reglas de negocio para clasificar y ordenar los release groups de MusicBrainz.
 * Funciones puras: sin DOM, sin red y sin dependencias, fáciles de testear.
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
 * Clasifica un release group de MusicBrainz en una categoría de la interfaz.
 *
 * Prioridad: los tipos secundarios `Live` y `Compilation` mandan sobre el primario
 * (un álbum en vivo va a "En vivo", no a "Álbumes de estudio").
 *
 * @param {{ 'primary-type'?: string | null, 'secondary-types'?: string[] | null } | null | undefined} group
 * @returns {AlbumCategory}
 */
export function classifyReleaseGroup(group) {
  const secondary = new Set((group?.['secondary-types'] ?? []).map((type) => type.toLowerCase()));

  if (secondary.has('live')) return 'live';
  if (secondary.has('compilation')) return 'compilation';

  switch ((group?.['primary-type'] ?? '').toLowerCase()) {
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
 * Ordena release groups por fecha de primera edición.
 * Las fechas vacías van siempre al final; los empates se resuelven por título.
 *
 * @template {{ 'first-release-date'?: string, title: string }} T
 * @param {T[]} groups
 * @param {'asc' | 'desc'} [direction]
 * @returns {T[]} nuevo array (no muta la entrada)
 */
export function sortByReleaseDate(groups, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1;

  return [...groups].sort((a, b) => {
    const dateA = a['first-release-date'] ?? '';
    const dateB = b['first-release-date'] ?? '';
    if (!dateA && !dateB) return a.title.localeCompare(b.title, 'es');
    if (!dateA) return 1;
    if (!dateB) return -1;
    return dateA === dateB
      ? a.title.localeCompare(b.title, 'es')
      : factor * dateA.localeCompare(dateB);
  });
}

/**
 * Agrupa release groups por categoría (solo categorías con elementos, en orden de UI).
 *
 * @template {{ 'primary-type'?: string | null, 'secondary-types'?: string[] | null, 'first-release-date'?: string, title: string }} T
 * @param {T[]} groups
 * @returns {Array<{ key: AlbumCategory, label: string, items: T[] }>}
 */
export function groupByCategory(groups) {
  /** @type {Map<AlbumCategory, T[]>} */
  const buckets = new Map(
    /** @type {AlbumCategory[]} */ (Object.keys(ALBUM_CATEGORIES)).map((key) => [key, []]),
  );

  for (const group of groups) {
    buckets.get(classifyReleaseGroup(group)).push(group);
  }

  return /** @type {AlbumCategory[]} */ (Object.keys(ALBUM_CATEGORIES))
    .sort((a, b) => ALBUM_CATEGORIES[a].order - ALBUM_CATEGORIES[b].order)
    .map((key) => ({
      key,
      label: ALBUM_CATEGORIES[key].label,
      items: sortByReleaseDate(buckets.get(key)),
    }))
    .filter((section) => section.items.length > 0);
}
