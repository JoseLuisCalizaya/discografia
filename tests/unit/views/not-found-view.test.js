// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderNotFoundView } from '@/views/not-found-view.js';

describe('renderNotFoundView', () => {
  it('devuelve una sección view--not-found con título y descripción', () => {
    const node = renderNotFoundView();

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('view')).toBe(true);
    expect(node.classList.contains('view--not-found')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('not-found-title');

    const heading = node.querySelector('h1');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('not-found-title');
    expect(heading.textContent).toBe('Página no encontrada');

    expect(node.querySelector('.view__lead').textContent).toBe(
      'La dirección que abriste no corresponde a ninguna vista de la aplicación.',
    );
  });

  it('ofrece un enlace para volver al inicio', () => {
    const node = renderNotFoundView();
    const links = [...node.querySelectorAll('a')];

    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('#/');
    expect(links[0].textContent).toBe('Volver al inicio');
  });
});
