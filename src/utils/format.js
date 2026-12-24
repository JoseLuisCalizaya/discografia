const MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/**
 * Formatea una fecha de lanzamiento con precisión de año, mes o día.
 * Acepta `'1997'`, `'1997-05'` o `'1997-05-21'` (formato de MusicBrainz/iTunes).
 *
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function formatReleaseDate(value) {
  if (!value) return 'Fecha desconocida';
  const [year, month, day] = String(value).split('-');
  if (!year) return 'Fecha desconocida';
  const monthName = month ? MONTHS_ES[Number(month) - 1] : undefined;
  if (!monthName) return year;
  return day ? `${Number(day)} ${monthName} ${year}` : `${monthName} ${year}`;
}

/**
 * Formatea una duración en segundos como `m:ss`.
 *
 * @param {number | null | undefined} totalSeconds
 * @returns {string}
 */
export function formatDuration(totalSeconds) {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '—';
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * @param {number} count
 * @returns {string} p. ej. `1 pista`, `12 pistas`
 */
export function formatTrackCount(count) {
  return `${count} ${count === 1 ? 'pista' : 'pistas'}`;
}

/**
 * Formatea una duración total en segundos como duración aproximada de álbum:
 * minutos redondeados (`36 min`) o, a partir de una hora, `1 h 12 min` / `1 h`.
 *
 * - Valores no numéricos, no finitos, negativos o `0` → `''`.
 * - Duraciones positivas menores a un minuto se redondean a `1 min`.
 *
 * @param {number | null | undefined} totalSeconds
 * @returns {string} p. ej. `36 min`, `1 h 12 min`; `''` si no hay duración válida
 */
export function formatTotalDuration(totalSeconds) {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '';
  }
  const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/**
 * Normaliza una fecha parcial de MusicBrainz (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) a su
 * año (`YYYY`). Textos que no empiezan por 4 dígitos se devuelven tal cual; los valores
 * que no son texto o quedan vacíos se convierten en `null`.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
function toYear(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text === '') return null;
  return /^\d{4}/.test(text) ? text.slice(0, 4) : text;
}

/**
 * Formatea los años de actividad de un artista (`lifeSpan` de `Artist`).
 *
 * - Normaliza fechas parciales a año: `'1985-06-12'` → `'1985'`.
 * - `begin` sin `end` y `ended: false` → `'1985–presente'`.
 * - `ended: true` sin `end` → `'1985–?'` (fin desconocido); sin `begin` → `'?–2010'`.
 * - Si inicio y fin coinciden en el mismo año (aunque las fechas completas difieran)
 *   → un solo año: `'2020'`.
 * - Sin `begin` ni `end` → `''`.
 *
 * @param {{ begin?: string | null, end?: string | null, ended?: boolean } | null | undefined} lifeSpan
 * @returns {string} p. ej. `1985–presente`; `''` si no hay datos
 */
export function formatLifeSpan(lifeSpan) {
  const begin = toYear(lifeSpan?.begin);
  const end = toYear(lifeSpan?.end);
  if (!begin && !end) return '';

  const from = begin ?? '?';
  const to = end ?? (lifeSpan?.ended ? '?' : 'presente');
  return from === to ? from : `${from}–${to}`;
}

/**
 * Año de una fecha ISO parcial (`YYYY`, `YYYY-MM` o `YYYY-MM-DD`) para tarjetas.
 *
 * Solo acepta esas tres formas exactas (con `trim` previo): `'19975'`, `'1997-'`
 * o `'ca. 1985'` no son fechas parciales válidas → `'Año desconocido'`.
 *
 * @param {string | null | undefined} value
 * @returns {string} p. ej. `'1997'`, o `'Año desconocido'` si falta o no es válida
 */
export function formatReleaseYear(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  const match = /^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/.exec(text);
  return match ? match[1] : 'Año desconocido';
}

/**
 * Etiquetas en español de los tipos primarios de lanzamiento de MusicBrainz.
 * @type {Readonly<Record<string, string>>}
 */
const RELEASE_TYPE_LABELS = Object.freeze({
  album: 'Álbum',
  ep: 'EP',
  single: 'Sencillo',
  broadcast: 'Emisión',
  other: 'Otro',
});

/**
 * Etiqueta en español del tipo primario de lanzamiento (`Album` → `Álbum`).
 *
 * Normaliza con `trim` y sin distinguir mayúsculas/minúsculas. Si el tipo no es
 * conocido devuelve el texto recortado tal cual; si falta o queda vacío → `null`.
 *
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export function formatReleaseType(value) {
  if (!value) return null;
  const normalized = String(value).trim();
  if (normalized === '') return null;
  const key = normalized.toLowerCase();
  return Object.hasOwn(RELEASE_TYPE_LABELS, key) ? RELEASE_TYPE_LABELS[key] : normalized;
}
