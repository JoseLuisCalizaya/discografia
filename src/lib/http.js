import { ApiError } from '@/domain/errors.js';

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

/**
 * Envuelve el fetch global para llamarlo siempre como método de `globalThis`.
 *
 * En los navegadores, invocar el `fetch` nativo como función suelta (en módulos
 * ES `this` es `undefined`) lanza "Illegal invocation". Al leer `globalThis.fetch`
 * en cada llamada se conserva el contexto y además se recogen los stubs de tests
 * definidos después de importar este módulo.
 *
 * @param {Parameters<typeof fetch>} args Argumentos de `fetch` (url, opciones).
 * @returns {Promise<Response>}
 */
const defaultFetch = (...args) => globalThis.fetch(...args);

/**
 * Petición GET que devuelve JSON con reintentos y backoff.
 *
 * - Reintenta errores de red, `429` y `5xx` hasta `retries` veces.
 * - Respeta la cabecera `Retry-After` (en segundos) cuando la API la envía.
 * - Lanza `ApiError` (con `status`, `url` y `retryAfterSeconds`) si no hay éxito.
 * - Si se aborta con `signal`, relanza el error original de cancelación.
 * - `fetchImpl` se invoca con `this = globalThis` para que el `fetch` nativo del
 *   navegador funcione aunque se inyecte sin `bind`.
 *
 * @param {string} url
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   retries?: number,
 *   baseDelayMs?: number,
 *   signal?: AbortSignal,
 * }} [options]
 * @returns {Promise<unknown>}
 */
export async function fetchJson(
  url,
  { fetchImpl = defaultFetch, retries = 2, baseDelayMs = 800, signal } = {},
) {
  for (let attempt = 0; ; attempt += 1) {
    let response;

    try {
      response = await fetchImpl.call(globalThis, url, {
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (cause) {
      if (signal?.aborted) throw cause;
      if (attempt >= retries) {
        throw new ApiError('No se pudo conectar con el servicio', { url, cause });
      }
      await sleep(backoffDelay(baseDelayMs, attempt));
      continue;
    }

    if (response.ok) return response.json();

    const retryAfterSeconds = readRetryAfter(response.headers?.get?.('Retry-After'));
    const error = new ApiError(`La API respondió ${response.status}`, {
      status: response.status,
      url,
      retryAfterSeconds,
    });

    if (!RETRYABLE_STATUS.has(response.status) || attempt >= retries) throw error;

    const delayMs =
      retryAfterSeconds !== null ? retryAfterSeconds * 1000 : backoffDelay(baseDelayMs, attempt);
    await sleep(delayMs);
  }
}

/**
 * @param {number} baseDelayMs
 * @param {number} attempt
 */
function backoffDelay(baseDelayMs, attempt) {
  return baseDelayMs * 2 ** attempt;
}

/**
 * @param {string | null | undefined} headerValue
 * @returns {number | null} segundos, o `null` si no es un valor válido
 */
function readRetryAfter(headerValue) {
  if (headerValue === null || headerValue === undefined || headerValue === '') return null;
  const seconds = Number(headerValue);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

/** @param {number} ms */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
