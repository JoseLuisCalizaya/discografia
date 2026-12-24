/**
 * Mappers de TheAudioDB: respuesta cruda de la API → datos de dominio.
 *
 * Regla: el resto de la aplicación no conoce los campos nativos de TheAudioDB
 * (`strArtistThumb`, `strMusicBrainzID`, …); todo eso se traduce aquí.
 *
 * Implementado:
 *  - `mapArtistImage(rawArtist, expectedMbid)` → `string | null`
 */

/**
 * Texto recortado o `null` si falta, no es cadena o queda vacío.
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
 * Valida una URL de imagen y pide la variante pequeña (250 px) que documenta
 * TheAudioDB añadiendo `/small` a la URL original.
 *
 * - Solo acepta URLs absolutas `https:` (evita `javascript:`, `data:` o
 *   contenido mixto).
 * - Si la URL ya termina en `/small`, no la duplica.
 *
 * @param {string | null} rawUrl
 * @returns {string | null}
 */
function toSmallHttpsUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return null;
    const path = url.pathname.replace(/\/+$/, '');
    if (!path.endsWith('/small')) url.pathname = `${path}/small`;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Convierte la ficha cruda de un artista de TheAudioDB en la URL de su foto.
 *
 * - Tolera entradas ausentes, no-objeto o arrays → `null`.
 * - Verifica la coincidencia de MBID cuando `expectedMbid` y
 *   `strMusicBrainzID` están presentes: si difieren (sin distinguir
 *   mayúsculas), descarta la imagen para no enseñar otro artista.
 * - Toma `strArtistThumb`, valida que sea una URL `https:` y devuelve su
 *   variante `/small` (250 px) lista para el `<img>`.
 * - No muta el objeto crudo.
 *
 * @param {unknown} rawArtist Ficha cruda de `artist-mb.php` (o `null`).
 * @param {string} [expectedMbid] MBID que se consultó.
 * @returns {string | null} URL https de la foto en tamaño pequeño, o `null`.
 */
export function mapArtistImage(rawArtist, expectedMbid) {
  if (!rawArtist || typeof rawArtist !== 'object' || Array.isArray(rawArtist)) return null;

  const entry = /** @type {Record<string, unknown>} */ (rawArtist);
  const expected = toNullableText(expectedMbid)?.toLowerCase() ?? '';
  const actual = toNullableText(entry.strMusicBrainzID)?.toLowerCase() ?? '';
  if (expected !== '' && actual !== '' && actual !== expected) return null;

  return toSmallHttpsUrl(toNullableText(entry.strArtistThumb));
}
