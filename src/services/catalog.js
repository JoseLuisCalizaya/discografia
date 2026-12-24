import { groupByCategory } from '@/domain/release-group.js';
import { itunesClient } from '@/services/itunes/client.js';
import { mapItunesPreviews } from '@/services/itunes/mappers.js';
import { musicbrainzClient } from '@/services/musicbrainz/client.js';
import {
  mapAlbumDetail,
  mapArtist,
  mapReleaseGroup,
  selectRelease,
} from '@/services/musicbrainz/mappers.js';
import { theaudiodbClient } from '@/services/theaudiodb/client.js';
import { mapArtistImage } from '@/services/theaudiodb/mappers.js';

/** @typedef {import('@/domain/models.js').AlbumDetail} AlbumDetail */
/** @typedef {import('@/domain/models.js').Artist} Artist */
/** @typedef {import('@/domain/models.js').AlbumSection} AlbumSection */
/** @typedef {import('@/domain/models.js').TrackPreview} TrackPreview */
/**
 * @typedef {object} MusicBrainzSource
 * @property {(query: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any>[]>} searchArtists
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any>>} getArtist
 * @property {(mbid: string, options?: { signal?: AbortSignal, limit?: number, maxPages?: number }) => Promise<Record<string, any>[]>} getReleaseGroups
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any>>} getReleaseGroup
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any>>} getRelease
 */
/**
 * @typedef {object} ItunesSource
 * @property {(term: string, options?: { signal?: AbortSignal, limit?: number, country?: string }) => Promise<Record<string, any>[]>} searchSongs
 */
/**
 * @typedef {object} TheAudioDbSource
 * @property {(mbid: string, options?: { signal?: AbortSignal }) => Promise<Record<string, any> | null>} getArtistByMbid
 */

/**
 * Fachada del catálogo.
 *
 * Es la ÚNICA puerta de entrada que usan las vistas para obtener datos musicales.
 * Internamente combina MusicBrainz (discografía), Cover Art Archive (portadas),
 * iTunes (previews opcionales) y TheAudioDB (foto del artista, opcional). Si algún
 * día cambia la fuente, solo se toca esta capa.
 *
 * Implementado:
 *  - searchArtists(query, { signal })       → Promise<Artist[]>
 *  - getArtistDiscography(mbid, { signal }) → Promise<{ artist: Artist, sections: AlbumSection[] }>
 *  - getAlbumDetail(mbid, { signal })       → Promise<AlbumDetail>
 *  - findPreviews({ artistName, albumTitle }, { signal? }) → Promise<Map<string, TrackPreview>>
 *  - findArtistImage(mbid, { signal? })     → Promise<string | null>
 *
 * Los modelos de dominio viven en `@/domain/models.js`. Esta fachada siempre
 * devuelve objetos normalizados, nunca la respuesta cruda de una API.
 *
 * @param {{
 *   musicbrainz?: MusicBrainzSource,
 *   itunes?: ItunesSource,
 *   theaudiodb?: TheAudioDbSource,
 * }} [deps]
 */
export function createCatalog({
  musicbrainz = musicbrainzClient,
  itunes = itunesClient,
  theaudiodb = theaudiodbClient,
} = {}) {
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

  /**
   * Discografía completa de un artista: detalle + release groups agrupados.
   *
   * - Lanza `getArtist` y `getReleaseGroups` **en paralelo** (`Promise.all`):
   *   comparten la cola de 1 req/s del cliente, así que se ejecutan escalonadas
   *   pero sin esperas mutuas.
   * - Normaliza con `mapArtist` y `mapReleaseGroup` y agrupa/ordena con
   *   `groupByCategory` (orden de UI, sin secciones vacías, más recientes primero).
   * - Un artista sin lanzamientos devuelve `{ artist, sections: [] }`.
   * - `options` (`{ signal }`) se reenvía tal cual a ambos métodos del cliente.
   * - MBID vacío: ambos métodos del cliente rechazan con `TypeError`; `Promise.all`
   *   adjunta manejadores en el mismo tick (sin `unhandledRejection`) y propaga la
   *   primera razón (`getArtist: se esperaba un MBID no vacío`).
   * - Si una de las dos peticiones falla, la hermana no se cancela (puede terminar
   *   y quedar cacheada si triunfa); es una mejora futura opcional con un
   *   `AbortController` interno. Los errores (`ApiError`, cancelación) se propagan.
   *
   * @param {string} mbid MBID del artista.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<{ artist: Artist, sections: AlbumSection[] }>}
   */
  async function getArtistDiscography(mbid, options = {}) {
    const [rawArtist, rawGroups] = await Promise.all([
      musicbrainz.getArtist(mbid, options),
      musicbrainz.getReleaseGroups(mbid, options),
    ]);

    return {
      artist: mapArtist(rawArtist),
      sections: groupByCategory(rawGroups.map(mapReleaseGroup)),
    };
  }

  /**
   * Detalle de un álbum: release group + release oficial elegido + tracklist.
   *
   * - Pide al cliente el release group crudo (`getReleaseGroup(mbid, options)`) y
   *   elige el release con `selectRelease(rawGroup)` (oficial más antiguo).
   * - Si no hay ningún release válido, no se hace la segunda petición y se devuelve
   *   `mapAlbumDetail(rawGroup, null)` (`tracks: []`, `label: null`).
   * - Si hay release, pide su detalle con `getRelease(idElegido, options)` usando el
   *   `id` recortado y devuelve `mapAlbumDetail(rawGroup, rawRelease)`.
   * - Las peticiones son secuenciales porque la segunda depende del id elegido;
   *   ambas reciben el mismo `options` (`{ signal }`).
   * - Errores (incluido el `TypeError` de MBID vacío que lanza `getReleaseGroup` o el
   *   `TypeError` de `mapAlbumDetail` si el crudo del grupo no es objeto) se propagan
   *   sin envolver.
   *
   * Los parámetros `inc=releases` / `inc=recordings` son responsabilidad del cliente
   * (`services/musicbrainz/client.js`), no de esta fachada.
   *
   * @param {string} mbid MBID del release group.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<AlbumDetail>}
   */
  async function getAlbumDetail(mbid, options = {}) {
    const rawGroup = await musicbrainz.getReleaseGroup(mbid, options);
    const release = selectRelease(rawGroup);
    if (!release) return mapAlbumDetail(rawGroup, null);

    const rawRelease = await musicbrainz.getRelease(String(release.id).trim(), options);
    return mapAlbumDetail(rawGroup, rawRelease);
  }

  /**
   * Busca previews de 30 s de las canciones de un álbum en iTunes Search.
   *
   * - Construye el término uniendo `artistName` y `albumTitle` recortados y no
   *   vacíos con un espacio; si falta una parte usa solo la otra.
   * - Si el término queda vacío devuelve un `Map` vacío sin llamar a iTunes.
   * - Llama a `itunes.searchSongs(term, options)` (reenvía `{ signal, limit?, country? }`)
   *   y normaliza con `mapItunesPreviews` (claves por `normalizeTrackTitle(trackName)`).
   * - Los errores (`ApiError`, cancelación, `TypeError` si iTunes devuelve algo que
   *   no es array) se propagan sin envolver. La vista decide ignorarlos: las
   *   previews son opcionales.
   *
   * @param {{ artistName?: string | null, albumTitle?: string | null } | null} [query]
   * @param {{ signal?: AbortSignal, limit?: number, country?: string }} [options]
   * @returns {Promise<Map<string, TrackPreview>>}
   */
  async function findPreviews(query = {}, options = {}) {
    const { artistName, albumTitle } = query ?? {};
    const term = [artistName, albumTitle]
      .map((part) => String(part ?? '').trim())
      .filter(Boolean)
      .join(' ');

    if (term === '') return new Map();

    const rawResults = await itunes.searchSongs(term, options);
    return mapItunesPreviews(rawResults);
  }

  /**
   * Busca la foto de un artista en TheAudioDB por su MBID exacto de MusicBrainz.
   *
   * - Consulta `theaudiodb.getArtistByMbid(mbid, options)` y normaliza la
   *   respuesta con `mapArtistImage` (URL `https:` en tamaño `/small` o `null`).
   * - Un MBID vacío o un artista sin foto devuelven `null`; la UI mantiene su
   *   monograma de respaldo.
   * - Los errores (`ApiError`, cancelación) se propagan sin envolver: la foto
   *   es opcional y la vista decide ignorarlos.
   *
   * @param {string} mbid MBID del artista en MusicBrainz.
   * @param {{ signal?: AbortSignal }} [options]
   * @returns {Promise<string | null>}
   */
  async function findArtistImage(mbid, options = {}) {
    const rawArtist = await theaudiodb.getArtistByMbid(mbid, options);
    return mapArtistImage(rawArtist, mbid);
  }

  return { searchArtists, getArtistDiscography, getAlbumDetail, findPreviews, findArtistImage };
}

/** Instancia compartida por las vistas. */
export const catalog = createCatalog();
