// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderSearchBar } from '@/components/search/search-bar.js';

/** Devuelve el input interno de la barra de búsqueda. */
const inputOf = (form) => form.querySelector('.search-bar__input');

afterEach(() => {
  vi.useRealTimers();
});

describe('renderSearchBar › estructura y accesibilidad', () => {
  it('devuelve un <form role="search"> con label, input de búsqueda y botón Buscar', () => {
    const form = renderSearchBar({ onSearch: vi.fn() });

    expect(form).toBeInstanceOf(HTMLFormElement);
    expect(form.classList.contains('search-bar')).toBe(true);
    expect(form.getAttribute('role')).toBe('search');

    const input = inputOf(form);
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(input.getAttribute('type')).toBe('search');
    expect(input.getAttribute('name')).toBe('q');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('placeholder')).toBe('Ej.: Radiohead, Soda Stereo…');

    const button = form.querySelector('.search-bar__submit');
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(button.getAttribute('type')).toBe('submit');
    expect(button.textContent).toBe('Buscar');
  });

  it('asocia el label al input mediante for/id', () => {
    const form = renderSearchBar({ onSearch: vi.fn() });
    const label = form.querySelector('.search-bar__label');
    const input = inputOf(form);

    expect(label).toBeInstanceOf(HTMLLabelElement);
    expect(label.textContent).toBe('Busca un artista');
    expect(label.getAttribute('for')).toBe(input.id);
    expect(input.id).toBe('artist-search');
  });

  it('respeta un inputId personalizado', () => {
    const form = renderSearchBar({ onSearch: vi.fn(), inputId: 'mi-buscador' });
    const label = form.querySelector('.search-bar__label');
    const input = inputOf(form);

    expect(input.id).toBe('mi-buscador');
    expect(label.getAttribute('for')).toBe('mi-buscador');
  });
});
