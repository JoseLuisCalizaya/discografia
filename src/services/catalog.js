import { musicbrainzClient } from '@/services/musicbrainz/client.js';
import { mapArtist } from '@/services/musicbrainz/mappers.js';

/** @typedef {import('@/domain/models.js').Artist} Artist */
/**
 * @typedef {object} MusicBrainzSource
 * @property {(query: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any>[]>} searchArtists
 */

/**
 * Fachada del catálogo.
 *
 * Es la ÚNICA puerta de entrada que usan las vistas para obtener datos musicales.
 * Internamente combina MusicBrainz (discografía), Cover Art Archive (portadas)
 * e iTunes (previews opcionales). Si algún día cambia la fuente, solo se toca esta capa.
 *
 * Implementado:
 *  - searchArtists(query, { signal }) → Promise<Artist[]>
 *
 * Contrato previsto (fases siguientes del roadmap):
 *  - getArtistDiscography(mbid, { signal })   → Promise<{ artist: Artist, sections: AlbumSection[] }>
 *  - getAlbumDetail(mbid, { signal })         → Promise<AlbumDetail>
 *  - findPreviews({ artistName, albumTitle }) → Promise<Map<string, TrackPreview>>
 *
 * Los modelos de dominio viven en `@/domain/models.js`. Esta fachada siempre
 * devuelve objetos normalizados, nunca la respuesta cruda de una API.
 *
 * @param {{ musicbrainz?: MusicBrainzSource }} [deps]
 */
export function createCatalog({ musicbrainz = musicbrainzClient } = {}) {
  /**
   * Busca artistas por nombre y devuelve `Artist[]` normalizados.
   *
   * - El recorte del término, el mínimo de 2 caracteres, el `limit` (10 por
   *   defecto), la caché y el rate limiting los aplica `musicbrainz.searchArtists`;
   *   la fachada no los duplica.
   * - `options` se reenvía tal cual al cliente. El contrato público hoy es
   *   `{ signal }`; cuando una vista necesite `limit`, se documenta y se prueba
   *   aquí sin cambiar la implementación.
   * - Contrato entre capas: el cliente debe resolver a un array. Cualquier otro
   *   valor (solo posible con una implementación inyectada rota) falla rápido con
   *   `TypeError` en `.map(...)` en lugar de ocultarse devolviendo `[]`.
   * - Los errores (`ApiError`, cancelación) se propagan sin envolverlos.
   *
   * @param {string} query
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<Artist[]>}
   */
  async function searchArtists(query, options = {}) {
    const rawArtists = await musicbrainz.searchArtists(query, options);
    return rawArtists.map(mapArtist);
  }

  return { searchArtists };
}

/** Instancia compartida por las vistas. */
export const catalog = createCatalog();
