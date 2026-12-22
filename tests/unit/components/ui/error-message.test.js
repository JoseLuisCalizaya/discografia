// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderErrorMessage } from '@/components/ui/error-message.js';
import { ApiError, NotFoundError } from '@/domain/errors.js';

/** Texto de un nodo interno del componente. */
const textOf = (node, selector) => node.querySelector(selector)?.textContent;

describe('renderErrorMessage', () => {
  it('devuelve un HTMLElement con role="alert", clase error-message, título y detalle', () => {
    const node = renderErrorMessage({ error: new Error('x') });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.classList.contains('error-message')).toBe(true);
    expect(node.getAttribute('role')).toBe('alert');
    expect(node.querySelector('.error-message__title')).not.toBeNull();
    expect(node.querySelector('.error-message__detail')).not.toBeNull();
  });

  it('ApiError de red (status 0): título Sin conexión, detalle y botón que llama a onRetry', () => {
    const onRetry = vi.fn();
    const node = renderErrorMessage({
      error: new ApiError('No se pudo conectar', { status: 0 }),
      onRetry,
    });

    expect(textOf(node, '.error-message__title')).toBe('Sin conexión');
    expect(textOf(node, '.error-message__detail')).toBe(
      'No se pudo conectar con el servicio. Revisa tu conexión a internet e inténtalo de nuevo.',
    );

    const button = node.querySelector('.error-message__retry');
    expect(button).not.toBeNull();
    expect(button.getAttribute('type')).toBe('button');
    expect(button.textContent).toBe('Reintentar');

    button.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('ApiError 429: título Demasiadas peticiones y segundos de espera si vienen en retryAfterSeconds', () => {
    const sinEspera = renderErrorMessage({
      error: new ApiError('Too many requests', { status: 429 }),
    });
    expect(textOf(sinEspera, '.error-message__title')).toBe('Demasiadas peticiones');
    expect(textOf(sinEspera, '.error-message__detail')).toBe(
      'El servicio ha limitado las peticiones temporalmente. Espera unos segundos e inténtalo de nuevo.',
    );

    const conEspera = renderErrorMessage({
      error: new ApiError('Too many requests', { status: 429, retryAfterSeconds: 5 }),
    });
    expect(textOf(conEspera, '.error-message__title')).toBe('Demasiadas peticiones');
    expect(textOf(conEspera, '.error-message__detail')).toBe(
      'El servicio ha limitado las peticiones temporalmente. Espera unos segundos e inténtalo de nuevo. (5 s)',
    );
  });

  it('ApiError 5xx: título Servicio no disponible y botón presente con onRetry', () => {
    const node = renderErrorMessage({
      error: new ApiError('La API respondió 503', { status: 503 }),
      onRetry: vi.fn(),
    });

    expect(textOf(node, '.error-message__title')).toBe('Servicio no disponible');
    expect(textOf(node, '.error-message__detail')).toBe(
      'El servicio de música no responde en este momento. Inténtalo de nuevo en unos segundos.',
    );
    expect(node.querySelector('.error-message__retry')).not.toBeNull();
  });

  it('NotFoundError y ApiError 404: título No encontrado y sin botón aunque se pase onRetry', () => {
    const errors = [
      new NotFoundError('Artista no encontrado'),
      new ApiError('La API respondió 404', { status: 404 }),
    ];

    for (const error of errors) {
      const node = renderErrorMessage({ error, onRetry: vi.fn() });

      expect(textOf(node, '.error-message__title')).toBe('No encontrado');
      expect(textOf(node, '.error-message__detail')).toBe(
        'No encontramos lo que buscabas. Comprueba la dirección o prueba con otra búsqueda.',
      );
      expect(node.querySelector('.error-message__retry')).toBeNull();
    }
  });

  it('Error genérico o ausente: título Algo salió mal y botón si hay onRetry', () => {
    for (const error of [new Error('boom'), undefined, 'texto']) {
      const node = renderErrorMessage({ error, onRetry: vi.fn() });

      expect(textOf(node, '.error-message__title')).toBe('Algo salió mal');
      expect(textOf(node, '.error-message__detail')).toBe(
        'Ha ocurrido un error inesperado. Inténtalo de nuevo.',
      );
      expect(node.querySelector('.error-message__retry')).not.toBeNull();
    }
  });

  it('no crea el botón si onRetry no es una función', () => {
    const retryableError = new ApiError('La API respondió 503', { status: 503 });

    expect(
      renderErrorMessage({ error: retryableError }).querySelector('.error-message__retry'),
    ).toBeNull();
    expect(
      renderErrorMessage({ error: retryableError, onRetry: 'no-es-funcion' }).querySelector(
        '.error-message__retry',
      ),
    ).toBeNull();
    expect(renderErrorMessage().querySelector('.error-message__retry')).toBeNull();
  });

  it('no muestra el mensaje crudo del error (solo textos fijos de UI)', () => {
    const node = renderErrorMessage({
      error: new ApiError('<script>alert(1)</script> mensaje interno', { status: 500 }),
      onRetry: vi.fn(),
    });

    expect(node.textContent).not.toContain('<script>');
    expect(node.textContent).not.toContain('mensaje interno');
    expect(node.querySelector('script')).toBeNull();
  });
});
