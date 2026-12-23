/**
 * Acceso seguro a `localStorage`.
 *
 * Puede fallar en modo privado, con la cuota llena o en entornos sin DOM.
 * Serializa/deserializa JSON y devuelve `fallback` si algo falla.
 * Solo para preferencias y búsquedas recientes: nunca para almacenar catálogo completo.
 *
 * @param {{ storage?: Storage, prefix?: string }} [options]
 */
export function createStorage({ storage, prefix = 'discografia:' } = {}) {
  const resolve = () => storage ?? globalThis.localStorage;

  return {
    /**
     * @template T
     * @param {string} key
     * @param {T} [fallback]
     * @returns {T}
     */
    get(key, fallback = /** @type {T} */ (null)) {
      try {
        const raw = resolve()?.getItem(prefix + key);
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },

    /**
     * @param {string} key
     * @param {unknown} value
     * @returns {boolean} `true` si se guardó correctamente; `false` si falla o no hay storage
     */
    set(key, value) {
      try {
        const target = resolve();
        if (!target) return false;
        target.setItem(prefix + key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },

    /** @param {string} key */
    remove(key) {
      try {
        resolve()?.removeItem(prefix + key);
      } catch {
        // Sin almacenamiento disponible: se ignora.
      }
    },
  };
}
