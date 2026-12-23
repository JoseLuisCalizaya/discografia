import { createStorage } from './storage.js';

const DEFAULT_LIMIT = 5;
/**
 * Mínimo de caracteres (unidades UTF-16, `trim().length`) para guardar un
 * término; mismo criterio que `search-bar.js › MIN_QUERY_LENGTH`.
 */
const MIN_TERM_LENGTH = 2;

/**
 * Historial persistente y acotado de búsquedas recientes (últimos 5 términos
 * por defecto) guardado en `localStorage` a través de `createStorage`.
 *
 * - `add(term)`: recorta, ignora términos de menos de 2 caracteres, deduplica
 *   sin distinguir mayúsculas ni espacios y coloca el término al frente;
 *   devuelve la lista actualizada. La persistencia es *best-effort*: si
 *   `storage.set` falla (cuota, privacidad, sin storage) no se propaga el error.
 * - `list()`: devuelve una lista nueva con los términos válidos, únicos y
 *   limitados; tolera un valor corrupto/no-array en el storage.
 * - `clear()`: elimina la clave del storage.
 *
 * No guarda resultados de API ni catálogo, solo los términos de búsqueda.
 *
 * @param {{
 *   storage?: ReturnType<typeof createStorage>,
 *   key?: string,
 *   limit?: number,
 * }} [options]
 */
export function createRecentSearches({
  storage = createStorage(),
  key = 'recent-searches',
  limit = DEFAULT_LIMIT,
} = {}) {
  const rawLimit = Number(limit);
  const maxLimit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.trunc(rawLimit) : DEFAULT_LIMIT;

  /**
   * @param {unknown} value
   * @returns {string}
   */
  const normalize = (value) => String(value ?? '').trim();

  /**
   * @param {string} term
   * @returns {boolean}
   */
  const isValid = (term) => term.length >= MIN_TERM_LENGTH;

  /** @returns {string[]} */
  const list = () => {
    const stored = /** @type {unknown} */ (storage.get(key, []));
    if (!Array.isArray(stored)) return [];

    /** @type {Set<string>} */
    const seen = new Set();
    /** @type {string[]} */
    const terms = [];

    for (const raw of stored) {
      const term = normalize(raw);
      const lower = term.toLowerCase();
      if (!isValid(term) || seen.has(lower)) continue;
      seen.add(lower);
      terms.push(term);
      if (terms.length >= maxLimit) break;
    }

    return terms;
  };

  return {
    list,

    /**
     * @param {unknown} term
     * @returns {string[]} lista actualizada (aunque no se haya podido persistir)
     */
    add(term) {
      const clean = normalize(term);
      if (!isValid(clean)) return list();

      const lower = clean.toLowerCase();
      const next = [clean, ...list().filter((item) => item.toLowerCase() !== lower)].slice(
        0,
        maxLimit,
      );
      storage.set(key, next);
      return next;
    },

    clear() {
      storage.remove(key);
    },
  };
}
