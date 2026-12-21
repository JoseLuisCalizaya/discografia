import { config } from '@/config/index.js';

/** Tamaños de portada que ofrece el Cover Art Archive. */
export const COVER_SIZES = Object.freeze([250, 500, 1200]);

/**
 * URL de la portada frontal de un release group de MusicBrainz.
 *
 * Se usa directamente como `src` de un `<img>` (no hace falta `fetch`).
 * Si el release group no tiene portada, la URL responde 404: el componente
 * debe escuchar el evento `error` de la imagen y mostrar un placeholder.
 *
 * @param {string} releaseGroupMbid
 * @param {250 | 500 | 1200} [size]
 * @returns {string}
 */
export function getCoverUrl(releaseGroupMbid, size = 500) {
  if (!COVER_SIZES.includes(size)) {
    throw new RangeError(`Tamaño de portada no soportado: ${size}`);
  }
  return `${config.apis.coverArtBaseUrl}/release-group/${encodeURIComponent(releaseGroupMbid)}/front-${size}`;
}
