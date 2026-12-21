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
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '—';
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
