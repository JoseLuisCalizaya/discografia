// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderQuickSearches, SUGGESTED_ARTISTS } from '@/components/search/quick-searches.js';

/** Textos de todos los nodos que casan con el selector, en orden. */
const textsOf = (node, selector) =>
  [...node.querySelectorAll(selector)].map((element) => element.textContent);

describe('renderQuickSearches', () => {
  it('pinta las sugerencias por defecto con estructura accesible y botones de tipo button', () => {
    const node = renderQuickSearches();

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('quick-searches')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('quick-searches-title');

    const heading = node.querySelector('h2');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('quick-searches-title');
    expect(heading.classList.contains('quick-searches__title')).toBe(true);
    expect(heading.textContent).toBe('Prueba con');

    expect(SUGGESTED_ARTISTS).toStrictEqual([
      'Radiohead',
      'Soda Stereo',
      'Pink Floyd',
      'Charly García',
    ]);
    expect(textsOf(node, '.quick-searches__term')).toStrictEqual([
      'Radiohead',
      'Soda Stereo',
      'Pink Floyd',
      'Charly García',
    ]);
    const buttons = [...node.querySelectorAll('.quick-searches__term')];
    expect(buttons).toHaveLength(4);
    expect(
      buttons.every(
        (button) => button.tagName === 'BUTTON' && button.getAttribute('type') === 'button',
      ),
    ).toBe(true);
    expect(buttons.every((button) => button.closest('li.quick-searches__item') !== null)).toBe(
      true,
    );
  });

  it('acepta sugerencias personalizadas, las recorta y devuelve null si no quedan válidas', () => {
    const node = renderQuickSearches({ suggestions: ['  Björk  ', '', '  ', 'Portishead'] });

    expect(textsOf(node, '.quick-searches__term')).toStrictEqual(['Björk', 'Portishead']);
    expect(renderQuickSearches({ suggestions: [] })).toBeNull();
    expect(renderQuickSearches({ suggestions: null })).toBeNull();
    expect(renderQuickSearches({ suggestions: ['', '   ', null, 42] })).toBeNull();
  });

  it('llama a onSelect con el término al pulsar cada chip y no falla sin callback', () => {
    const onSelect = vi.fn();
    const node = renderQuickSearches({
      suggestions: ['Radiohead', 'Soda Stereo'],
      onSelect,
    });
    const [first, second] = [...node.querySelectorAll('.quick-searches__term')];

    first.click();
    second.click();

    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenNthCalledWith(1, 'Radiohead');
    expect(onSelect).toHaveBeenNthCalledWith(2, 'Soda Stereo');

    const withoutCallback = renderQuickSearches({ suggestions: ['Radiohead'] });
    expect(() => withoutCallback.querySelector('.quick-searches__term').click()).not.toThrow();
  });

  it('inserta las sugerencias como texto y no como HTML', () => {
    const onSelect = vi.fn();
    const node = renderQuickSearches({
      suggestions: ['<b>Radiohead</b>', '<script>alert(1)</script>'],
      onSelect,
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textsOf(node, '.quick-searches__term')).toStrictEqual([
      '<b>Radiohead</b>',
      '<script>alert(1)</script>',
    ]);

    node.querySelector('.quick-searches__term').click();
    expect(onSelect).toHaveBeenCalledWith('<b>Radiohead</b>');
  });
});
