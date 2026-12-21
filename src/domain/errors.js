/**
 * Errores de dominio de la aplicación.
 * Las vistas distinguen el tipo de error para mostrar el mensaje adecuado.
 */

/** Error base de la aplicación. */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {ErrorOptions} [options]
   */
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** La API externa respondió con un error HTTP o no se pudo conectar. */
export class ApiError extends AppError {
  /**
   * @param {string} message
   * @param {{ status?: number, url?: string, retryAfterSeconds?: number | null, cause?: unknown }} [details]
   */
  constructor(message, { status = 0, url = '', retryAfterSeconds = null, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.status = status;
    this.url = url;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** El recurso solicitado (artista, álbum…) no existe. */
export class NotFoundError extends AppError {}
