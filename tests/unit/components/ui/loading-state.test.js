// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderLoadingState } from '@/components/ui/loading-state.js';

describe('renderLoadingState', () => {
  it('devuelve un HTMLElement accesible con role="status" y aria-live="polite"', () => {
    const node = renderLoadingState();

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.classList.contains('loading-state')).toBe(true);
    expect(node.getAttribute('role')).toBe('status');
    expect(node.getAttribute('aria-live')).toBe('polite');
  });

  it('muestra el mensaje por defecto «Cargando…»', () => {
    const node = renderLoadingState();

    expect(node.querySelector('.loading-state__message')?.textContent).toBe('Cargando…');
  });

  it('muestra el mensaje personalizado', () => {
    const node = renderLoadingState({ message: 'Buscando artistas…' });

    expect(node.querySelector('.loading-state__message')?.textContent).toBe('Buscando artistas…');
  });

  it('incluye un spinner decorativo con aria-hidden="true"', () => {
    const node = renderLoadingState();
    const spinner = node.querySelector('.loading-state__spinner');

    expect(spinner).not.toBeNull();
    expect(spinner?.getAttribute('aria-hidden')).toBe('true');
    expect(spinner?.textContent).toBe('');
  });

  it('inserta el mensaje como texto y no como HTML', () => {
    const node = renderLoadingState({ message: '<b>hola</b>' });

    expect(node.querySelector('.loading-state__message')?.textContent).toBe('<b>hola</b>');
    expect(node.querySelector('b')).toBeNull();
  });
});
