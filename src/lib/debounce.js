/**
 * Retrasa la ejecución de `fn` hasta que pasen `waitMs` sin nuevas llamadas.
 * Se usa en el buscador para no lanzar una petición por cada tecla.
 *
 * @template {(...args: any[]) => void} F
 * @param {F} fn
 * @param {number} [waitMs]
 * @returns {F & { cancel: () => void }}
 */
export function debounce(fn, waitMs = 350) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timeoutId;

  /**
   * @this {any}
   * @param {...any} args
   */
  const debounced = function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn.apply(this, args), waitMs);
  };

  debounced.cancel = () => clearTimeout(timeoutId);

  return /** @type {F & { cancel: () => void }} */ (debounced);
}
