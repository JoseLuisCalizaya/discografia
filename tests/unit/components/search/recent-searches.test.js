// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderRecentSearches } from '@/components/search/recent-searches.js';

/** Textos de todos los nodos que casan con el selector, en orden. */
const textsOf = (node, selector) =>
  [...node.querySelectorAll(selector)].map((element) => element.textContent);

describe('renderRecentSearches', () => {
  it('devuelve null si no hay términos válidos', () => {
    expect(renderRecentSearches()).toBeNull();
    expect(renderRecentSearches({ terms: [] })).toBeNull();
    expect(renderRecentSearches({ terms: null })).toBeNull();
    expect(renderRecentSearches({ terms: ['', '   ', null, 42] })).toBeNull();
  });

  it('pinta la estructura accesible con un botón por término y sin Limpiar si no hay callback', () => {
    const node = renderRecentSearches({ terms: ['Radiohead', 'Portishead'] });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('recent-searches')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('recent-searches-title');

    expect(node.querySelector('.recent-searches__header')).not.toBeNull();
    const heading = node.querySelector('h2');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('recent-searches-title');
    expect(heading.classList.contains('recent-searches__title')).toBe(true);
    expect(heading.textContent).toBe('Búsquedas recientes');

    const list = node.querySelector('ul.recent-searches__list');
    expect(list).not.toBeNull();
    const items = [...list.children];
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.matches('li.recent-searches__item'))).toBe(true);
    expect(textsOf(node, '.recent-searches__term')).toStrictEqual(['Radiohead', 'Portishead']);
    expect(
      [...node.querySelectorAll('.recent-searches__term')].every(
        (button) => button.tagName === 'BUTTON' && button.getAttribute('type') === 'button',
      ),
    ).toBe(true);

    expect(node.querySelector('.recent-searches__clear')).toBeNull();
  });

  it('recorta los términos y llama a onSelect con el término al pulsar', () => {
    const onSelect = vi.fn();
    const node = renderRecentSearches({
      terms: ['  Radiohead  ', ' Portishead '],
      onSelect,
    });

    expect(textsOf(node, '.recent-searches__term')).toStrictEqual(['Radiohead', 'Portishead']);

    const [first, second] = [...node.querySelectorAll('.recent-searches__term')];
    first.click();
    second.click();

    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenNthCalledWith(1, 'Radiohead');
    expect(onSelect).toHaveBeenNthCalledWith(2, 'Portishead');
  });

  it('muestra Limpiar solo si onClear es función y lo llama al pulsar', () => {
    const onClear = vi.fn();
    const node = renderRecentSearches({ terms: ['Radiohead'], onClear });
    const clear = node.querySelector('.recent-searches__clear');

    expect(clear).not.toBeNull();
    expect(clear.tagName).toBe('BUTTON');
    expect(clear.getAttribute('type')).toBe('button');
    expect(clear.textContent).toBe('Limpiar');

    clear.click();
    expect(onClear).toHaveBeenCalledTimes(1);

    const withoutCallback = renderRecentSearches({ terms: ['Radiohead'] });
    expect(withoutCallback.querySelector('.recent-searches__clear')).toBeNull();
  });

  it('sin onSelect los botones existen y el clic no lanza', () => {
    const node = renderRecentSearches({ terms: ['Radiohead'] });
    const button = node.querySelector('.recent-searches__term');

    expect(button.getAttribute('type')).toBe('button');
    expect(() => button.click()).not.toThrow();
  });

  it('inserta los términos como texto y no como HTML', () => {
    const onSelect = vi.fn();
    const node = renderRecentSearches({
      terms: ['<b>Radiohead</b>', '<script>alert(1)</script>'],
      onSelect,
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textsOf(node, '.recent-searches__term')).toStrictEqual([
      '<b>Radiohead</b>',
      '<script>alert(1)</script>',
    ]);

    node.querySelector('.recent-searches__term').click();
    expect(onSelect).toHaveBeenCalledWith('<b>Radiohead</b>');
  });
});
