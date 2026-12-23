import { normalizeTrackTitle } from '@/lib/text.js';

/**
 * Mappers de iTunes: respuesta cruda de la API → modelos de dominio.
 *
 * Regla: el resto de la aplicación no conoce los campos nativos de iTunes
 * (`trackName`, `previewUrl`, `trackViewUrl`, `artworkUrl100`, …); todo eso se
 * traduce aquí.
 *
 * Implementado (Fase 5):
 *  - `mapItunesPreviews(rawResults)` → `Map<string, TrackPreview>`
 *
 * Notas:
 *  - `previewUrl` es un clip AAC de ~30 s.
 *  - `trackViewUrl` → `storeUrl` (enlace a Apple Music, obligatorio por sus
 *    términos de uso).
 *  - `artworkUrl100` / portada de respaldo (sustituir `100x100bb` por
 *    `600x600bb`) queda pendiente para futuro.
 */

/** @typedef {import('@/domain/models.js').TrackPreview} TrackPreview */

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
 * Convierte los resultados crudos de iTunes Search (`results[]`) en un Map de
 * previews indexado por título normalizado.
 *
 * - `rawResults` debe ser un array; cualquier otro valor lanza `TypeError`.
 * - Ignora entradas que no sean objetos (null, strings, arrays) y resultados
 *   sin `trackName`, sin `previewUrl` o sin `trackViewUrl` (tras `trim`).
 * - `storeUrl` = `trackViewUrl` recortado; `previewUrl` = `previewUrl` recortado.
 * - Clave = `normalizeTrackTitle(trackName)`; si dos resultados producen la
 *   misma clave normalizada, gana el primero (no se sobrescribe).
 * - No muta `rawResults` ni hace *spread*: cada valor tiene solo las dos
 *   propiedades del modelo `TrackPreview`.
 *
 * @param {unknown} rawResults Resultados crudos `results` de iTunes Search.
 * @returns {Map<string, TrackPreview>}
 * @throws {TypeError} si `rawResults` no es un array.
 */
export function mapItunesPreviews(rawResults) {
  if (!Array.isArray(rawResults)) {
    throw new TypeError('mapItunesPreviews: se esperaba un array de resultados de iTunes');
  }

  /** @type {Map<string, TrackPreview>} */
  const previews = new Map();

  for (const raw of rawResults) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;

    const entry = /** @type {Record<string, unknown>} */ (raw);
    const previewUrl = toNullableText(entry.previewUrl);
    const storeUrl = toNullableText(entry.trackViewUrl);
    const key = normalizeTrackTitle(toNullableText(entry.trackName));

    if (!previewUrl || !storeUrl || key === '' || previews.has(key)) continue;
    previews.set(key, { previewUrl, storeUrl });
  }

  return previews;
}
