/**
 * Fachada del catálogo.
 *
 * Es la ÚNICA puerta de entrada que usan las vistas para obtener datos musicales.
 * Internamente combinará MusicBrainz (discografía), Cover Art Archive (portadas)
 * e iTunes (previews opcionales). Si algún día cambia la fuente, solo se toca esta capa.
 *
 * Contrato previsto (se implementa en las fases 2–4 del roadmap):
 *
 *   searchArtists(query, { signal })          → Promise<Artist[]>
 *   getArtistDiscography(mbid, { signal })    → Promise<{ artist: Artist, sections: AlbumSection[] }>
 *   getAlbumDetail(mbid, { signal })          → Promise<AlbumDetail>
 *   findPreviews({ artistName, albumTitle })  → Promise<Map<string, TrackPreview>>
 *
 * Modelos de dominio (se definirán junto a la primera implementación):
 *
 *   Artist        { mbid, name, country, type, disambiguation, lifeSpan, imageUrl? }
 *   ReleaseGroup  { mbid, title, firstReleaseDate, category, coverUrl }
 *   AlbumSection  { key: AlbumCategory, label: string, items: ReleaseGroup[] }
 *   AlbumDetail   { mbid, title, artist, releaseDate, coverUrl, tracks: Track[] }
 *   Track         { title, position, durationSeconds }
 *   TrackPreview  { previewUrl, storeUrl }
 *
 * Regla: exponer aquí objetos ya normalizados; nunca la respuesta cruda de una API.
 */
export {};
