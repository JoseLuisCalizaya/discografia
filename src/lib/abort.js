/**
 * ¿El error es una cancelación (`AbortError`)?
 *
 * Detecta tanto `Error` con `name = 'AbortError'` como
 * `DOMException('…', 'AbortError')`, que es lo que produce `fetch`/`AbortSignal`
 * en navegadores y Node.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isAbortError(error) {
  return (
    typeof error === 'object' &&
    error !== null &&
    /** @type {{ name?: unknown }} */ (error).name === 'AbortError'
  );
}
