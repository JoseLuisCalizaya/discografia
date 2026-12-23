import { describe, expect, it } from 'vitest';
import { isAbortError } from '@/lib/abort.js';

describe('isAbortError', () => {
  it('reconoce un Error con name = "AbortError"', () => {
    const error = new Error('La operación se canceló');
    error.name = 'AbortError';

    expect(isAbortError(error)).toBe(true);
  });

  it('reconoce un DOMException de tipo AbortError', () => {
    const error = new DOMException('The operation was aborted.', 'AbortError');

    expect(isAbortError(error)).toBe(true);
  });

  it('reconoce el motivo real de un AbortSignal abortado', () => {
    const { reason } = AbortSignal.abort();

    expect(isAbortError(reason)).toBe(true);
  });

  it('devuelve false para otros errores y objetos sin name = "AbortError"', () => {
    for (const error of [
      new Error('error común'),
      new TypeError('tipo'),
      new DOMException('No permitido', 'NotAllowedError'),
      {},
      Object.create(null),
    ]) {
      expect(isAbortError(error)).toBe(false);
    }
  });

  it.each([null, undefined, 'AbortError', 42, true])(
    'devuelve false para valores no-objeto: %o',
    (value) => {
      expect(isAbortError(value)).toBe(false);
    },
  );
});
