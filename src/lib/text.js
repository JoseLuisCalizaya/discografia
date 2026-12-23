/**
 * Normaliza un título de pista para compararlo entre MusicBrainz e iTunes.
 *
 * Pasos: `trim` implícito al colapsar espacios, `NFKD` para separar diacríticos
 * latinos, eliminación de marcas combinantes U+0300–U+036F, minúsculas y
 * sustitución de cualquier secuencia que no sea letra o número Unicode por un
 * único espacio.
 *
 * Notas:
 *  - Los apóstrofes y signos se convierten en espacio: `Don't` → `don t`
 *    (tanto `'` como `’`), `Rock & Roll` → `rock roll`.
 *  - NFKD descompone acentos latinos y ligaduras (`ﬁ` → `fi`), pero no letras
 *    como `ø`, `æ`, `ß` o `ł`, que se conservan; la comparación es simétrica
 *    porque ambos lados usan esta misma función.
 *  - Conserva números y letras Unicode no latinas (`東京`, `Кино`).
 *
 * @param {string | null | undefined} value
 * @returns {string} título normalizado; `''` si está vacío o no es texto útil
 */
export function normalizeTrackTitle(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
