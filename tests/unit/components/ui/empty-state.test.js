// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderEmptyState } from '@/components/ui/empty-state.js';

describe('renderEmptyState', () => {
  it('devuelve un HTMLElement con role="status", clase empty-state y título por defecto', () => {
    const node = renderEmptyState();

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.classList.contains('empty-state')).toBe(true);
    expect(node.getAttribute('role')).toBe('status');
    expect(node.querySelector('.empty-state__title')?.textContent).toBe('Sin resultados');
  });

  it('pinta el título y la descripción en sus nodos', () => {
    const node = renderEmptyState({
      title: 'Sin artistas',
      description: 'No encontramos artistas para «zzzz». Prueba con otro nombre.',
    });

    expect(node.querySelector('.empty-state__title')?.textContent).toBe('Sin artistas');
    expect(node.querySelector('.empty-state__description')?.textContent).toBe(
      'No encontramos artistas para «zzzz». Prueba con otro nombre.',
    );
  });

  it('omite la descripción cuando falta, está vacía o solo tiene espacios', () => {
    expect(renderEmptyState().querySelector('.empty-state__description')).toBeNull();
    expect(
      renderEmptyState({ description: '' }).querySelector('.empty-state__description'),
    ).toBeNull();
    expect(
      renderEmptyState({ description: '   ' }).querySelector('.empty-state__description'),
    ).toBeNull();
  });

  it('inserta título y descripción como texto y no como HTML', () => {
    const node = renderEmptyState({
      title: '<img src="x" onerror="alert(1)">',
      description: '<script>alert(1)</script>',
    });

    expect(node.querySelector('.empty-state__title')?.textContent).toBe(
      '<img src="x" onerror="alert(1)">',
    );
    expect(node.querySelector('.empty-state__description')?.textContent).toBe(
      '<script>alert(1)</script>',
    );
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
  });
});
