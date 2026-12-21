/**
 * Mappers de MusicBrainz: respuesta cruda de la API → modelos de dominio.
 *
 * Regla: el resto de la aplicación no debe conocer los nombres de campos de
 * MusicBrainz (`first-release-date`, `primary-type`, `secondary-types`,
 * `artist-credit`, `life-span`, …). Todo eso se traduce aquí.
 *
 * Mappers previstos (Fase 2–4):
 *  - mapArtist(raw)        → Artist
 *  - mapReleaseGroup(raw)  → ReleaseGroup (usando `classifyReleaseGroup` de dominio)
 *  - mapRelease(raw)       → AlbumDetail + Track[]
 */
export {};
