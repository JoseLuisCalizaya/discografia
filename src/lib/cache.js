/**
 * Caché en memoria con tiempo de vida (TTL).
 *
 * Evita repetir peticiones idénticas a las APIs durante la sesión.
 * La clave recomendada es la URL completa de la petición.
 *
 * @param {{ ttlMs: number, now?: () => number }} options
 */
export function createCache({ ttlMs, now = () => Date.now() }) {
  /** @type {Map<string, { value: unknown, expiresAt: number }>} */
  const entries = new Map();

  return {
    /**
     * @param {string} key
     * @returns {unknown | undefined} `undefined` si no existe o ha expirado
     */
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },

    /**
     * @param {string} key
     * @param {unknown} value
     */
    set(key, value) {
      entries.set(key, { value, expiresAt: now() + ttlMs });
      return value;
    },

    /** @param {string} key */
    delete(key) {
      entries.delete(key);
    },

    clear() {
      entries.clear();
    },

    get size() {
      return entries.size;
    },
  };
}
