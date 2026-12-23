/**
 * Modelos de dominio de la aplicación.
 *
 * Este archivo solo contiene typedefs de JSDoc (sin código en runtime): es el
 * contrato común entre `services/` (mappers), `domain/` y las vistas.
 * Los campos anulables usan `| null`: los mappers normalizan `undefined`,
 * cadenas vacías y valores ausentes a `null`, y `lifeSpan.ended` a booleano
 * estricto con `Boolean(...)`.
 *
 * @module domain/models
 */

/**
 * Artista musical.
 *
 * @typedef {object} Artist
 * @property {string} mbid Identificador MusicBrainz (MBID).
 * @property {string} name Nombre artístico.
 * @property {string | null} country Código ISO 3166-1 alpha-2 (p. ej. "GB"), si se conoce.
 * @property {string | null} type Tipo de artista ("Person", "Group", …), si se conoce.
 * @property {string | null} disambiguation Texto que distingue homónimos; `null` si está vacío.
 * @property {ArtistLifeSpan} lifeSpan Años de actividad normalizados.
 * @property {string | null} imageUrl Foto del artista. MusicBrainz no la suministra y
 *   Cover Art Archive solo contiene portadas de lanzamientos: por ahora siempre es `null`.
 *   Reservado para una fuente futura (Wikimedia Commons, TheAudioDB…). Mientras sea `null`,
 *   la interfaz muestra un avatar/monograma de respaldo.
 */

/**
 * Años de actividad de un artista.
 *
 * @typedef {object} ArtistLifeSpan
 * @property {string | null} begin Año o fecha de inicio ("1985", "1985-03-01").
 * @property {string | null} end Año o fecha de fin, si existe.
 * @property {boolean} ended `true` si la actividad terminó. Estricto: el mapper lo
 *   garantiza con `Boolean(raw['life-span']?.ended)`.
 */

/**
 * Lanzamiento tal y como lo agrupa la interfaz (un "release group" de MusicBrainz).
 *
 * @typedef {object} ReleaseGroup
 * @property {string} mbid Identificador MusicBrainz del release group.
 * @property {string} title Título del lanzamiento.
 * @property {string | null} firstReleaseDate Fecha de primera edición ("1997", "1997-05", "1997-05-21").
 * @property {import('./release-group.js').AlbumCategory} category Categoría de la interfaz.
 * @property {string} coverUrl URL candidata de portada en Cover Art Archive. Puede responder
 *   404 si el lanzamiento no tiene portada: la tarjeta debe mostrar un placeholder.
 */

/**
 * Sección de discografía agrupada por categoría (resultado de `groupByCategory`).
 *
 * @typedef {object} AlbumSection
 * @property {import('./release-group.js').AlbumCategory} key
 * @property {string} label Etiqueta visible ("Álbumes de estudio", "Sencillos", …).
 * @property {ReleaseGroup[]} items Lanzamientos ordenados por fecha.
 */

/**
 * Pista de un álbum.
 *
 * @typedef {object} Track
 * @property {number} position Número de pista dentro de su disco.
 * @property {number} discNumber Número de disco (1 si es un solo disco).
 * @property {string} title Título de la pista.
 * @property {number | null} durationSeconds Duración en segundos; `null` si no se conoce.
 */

/**
 * Detalle completo de un álbum (release group + release elegido + tracklist).
 *
 * @typedef {object} AlbumDetail
 * @property {string} mbid MBID del release group.
 * @property {string} title Título del álbum.
 * @property {{ mbid: string | null, name: string }} artist Artista principal.
 * @property {string | null} releaseDate Fecha de edición del release elegido; si falta, la fecha de primera edición del grupo.
 * @property {string | null} type Tipo de lanzamiento ("Album", "EP", "Single", …).
 * @property {string | null} label Sello discográfico, si se conoce.
 * @property {string} coverUrl URL candidata de portada (puede ser 404 → placeholder).
 * @property {Track[]} tracks Pistas ordenadas por disco y número.
 */

/**
 * Preview de 30 s de una pista (iTunes Search API).
 *
 * @typedef {object} TrackPreview
 * @property {string} previewUrl URL del clip AAC (~30 s).
 * @property {string} storeUrl URL de la pista/álbum en Apple Music (requisito de atribución).
 */

export {};
