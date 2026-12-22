import { ApiError, NotFoundError } from '@/domain/errors.js';
import { el } from '@/lib/dom.js';

/**
 * @typedef {object} ErrorDescription
 * @property {string} title Título visible del error.
 * @property {string} detail Explicación para el usuario.
 * @property {boolean} retryable Si tiene sentido ofrecer el botón de reintentar.
 */

/** @type {ErrorDescription} */
const NOT_FOUND = Object.freeze({
  title: 'No encontrado',
  detail: 'No encontramos lo que buscabas. Comprueba la dirección o prueba con otra búsqueda.',
  retryable: false,
});

/** @type {ErrorDescription} */
const OFFLINE = Object.freeze({
  title: 'Sin conexión',
  detail:
    'No se pudo conectar con el servicio. Revisa tu conexión a internet e inténtalo de nuevo.',
  retryable: true,
});

/** @type {ErrorDescription} */
const SERVICE_UNAVAILABLE = Object.freeze({
  title: 'Servicio no disponible',
  detail: 'El servicio de música no responde en este momento. Inténtalo de nuevo en unos segundos.',
  retryable: true,
});

/** @type {ErrorDescription} */
const UNEXPECTED = Object.freeze({
  title: 'Algo salió mal',
  detail: 'Ha ocurrido un error inesperado. Inténtalo de nuevo.',
  retryable: true,
});

/**
 * Traduce un error a textos de UI y decide si procede reintentar.
 *
 * `ApiError` con `status === 0` representa un fallo de red (ver `fetchJson`);
 * `status === 404` y `NotFoundError` no son reintentables; `429` y `5xx` sí.
 * El mensaje crudo de `error` nunca se muestra al usuario.
 *
 * @param {unknown} error
 * @returns {ErrorDescription}
 */
function describeError(error) {
  if (error instanceof NotFoundError) return NOT_FOUND;

  if (error instanceof ApiError) {
    if (error.status === 404) return NOT_FOUND;
    if (error.status === 429) {
      const retryAfter = error.retryAfterSeconds;
      const seconds =
        typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0
          ? ` (${retryAfter} s)`
          : '';
      return {
        title: 'Demasiadas peticiones',
        detail: `El servicio ha limitado las peticiones temporalmente. Espera unos segundos e inténtalo de nuevo.${seconds}`,
        retryable: true,
      };
    }
    if (error.status >= 500) return SERVICE_UNAVAILABLE;
    if (error.status === 0) return OFFLINE;
  }

  return UNEXPECTED;
}

/**
 * Mensaje de error accesible (`role="alert"`) con opción de reintentar.
 * Distingue errores de red, límite de peticiones (429), servicio no disponible
 * (5xx), recurso no encontrado (404 / `NotFoundError`) y errores inesperados.
 *
 * Markup:
 * ```html
 * <div class="error-message" role="alert">
 *   <p class="error-message__title">Sin conexión</p>
 *   <p class="error-message__detail">No se pudo conectar…</p>
 *   <button type="button" class="error-message__retry">Reintentar</button> <!-- solo si aplica -->
 * </div>
 * ```
 *
 * El botón solo se crea si el error es reintentable y `onRetry` es una función.
 *
 * @param {{ error?: unknown, onRetry?: () => void }} [options]
 * @returns {HTMLElement}
 */
export function renderErrorMessage({ error, onRetry } = {}) {
  const { title, detail, retryable } = describeError(error);
  const showRetry = retryable && typeof onRetry === 'function';

  return el('div', { class: 'error-message', role: 'alert' }, [
    el('p', { class: 'error-message__title', text: title }),
    el('p', { class: 'error-message__detail', text: detail }),
    showRetry
      ? el(
          'button',
          { type: 'button', class: 'error-message__retry', onClick: onRetry },
          'Reintentar',
        )
      : null,
  ]);
}
