// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderSearchBar } from '@/components/search/search-bar.js';
import { config } from '@/config/index.js';

/** Espera del debounce configurada por defecto (350 ms). */
const DEBOUNCE_MS = config.limits.searchDebounceMs;

/** Devuelve el input interno de la barra de búsqueda. */
const inputOf = (form) => form.querySelector('.search-bar__input');

/** Escribe en el input y dispara `input` como haría el usuario. */
function typeIn(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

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

  it('oculta visualmente la etiqueta con sr-only y envuelve el input con un icono decorativo', () => {
    const form = renderSearchBar({ onSearch: vi.fn() });
    const label = form.querySelector('.search-bar__label');
    const field = form.querySelector('.search-bar__field');
    const icon = form.querySelector('.search-bar__icon');

    expect(label.classList.contains('sr-only')).toBe(true);
    expect(field).not.toBeNull();
    expect(field.querySelector('.search-bar__input')).toBe(inputOf(form));
    expect(icon).not.toBeNull();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
  });

  it('respeta un inputId personalizado', () => {
    const form = renderSearchBar({ onSearch: vi.fn(), inputId: 'mi-buscador' });
    const label = form.querySelector('.search-bar__label');
    const input = inputOf(form);

    expect(input.id).toBe('mi-buscador');
    expect(label.getAttribute('for')).toBe('mi-buscador');
  });
});

describe('renderSearchBar › debounce, mínimo 2 caracteres, trim y onReset', () => {
  it('una ráfaga de tecleo dispara una sola búsqueda con el último término', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const input = inputOf(renderSearchBar({ onSearch }));

    typeIn(input, 'r');
    typeIn(input, 'ra');
    typeIn(input, 'rad');
    typeIn(input, 'radio');

    vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    expect(onSearch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('radio');
  });

  it('llama a onSearch con el término recortado', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const input = inputOf(renderSearchBar({ onSearch }));

    typeIn(input, '  Radiohead  ');
    vi.advanceTimersByTime(DEBOUNCE_MS);

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('Radiohead');
  });

  it('no busca con menos de 2 caracteres y cancela el debounce pendiente', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const input = inputOf(renderSearchBar({ onSearch }));

    typeIn(input, 'a');
    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).not.toHaveBeenCalled();

    typeIn(input, 'ra'); // programa el debounce
    vi.advanceTimersByTime(DEBOUNCE_MS - 100);
    typeIn(input, 'r'); // baja de 2 caracteres → cancela el pendiente
    vi.advanceTimersByTime(DEBOUNCE_MS * 2);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('llama a onReset al bajar de 2 caracteres, vuelve a buscar al recuperar el mínimo y no falla sin onReset', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const onReset = vi.fn();
    const input = inputOf(renderSearchBar({ onSearch, onReset }));

    typeIn(input, 'ra'); // debounce pendiente
    typeIn(input, ''); // borra el campo

    expect(onReset).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).not.toHaveBeenCalled();

    typeIn(input, 're');
    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('re');

    // Sin onReset el componente se comporta igual y no lanza error.
    const withoutReset = inputOf(renderSearchBar({ onSearch: vi.fn() }));
    expect(() => typeIn(withoutReset, 'a')).not.toThrow();
  });
});

describe('renderSearchBar › envío inmediato (submit)', () => {
  /** Dispara el envío del formulario como harían Enter o el botón «Buscar». */
  const submit = (form) => {
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event;
  };

  it('envía al momento sin esperar al debounce y no duplica la búsqueda', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const form = renderSearchBar({ onSearch });

    typeIn(inputOf(form), 'Portishead'); // deja un debounce pendiente
    submit(form);

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('Portishead');

    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it('con término corto o vacío no busca, evita el envío y no repite onReset', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const onReset = vi.fn();
    const form = renderSearchBar({ onSearch, onReset });
    const input = inputOf(form);

    typeIn(input, ' a '); // < 2 caracteres tras trim → onReset (1)
    const shortEvent = submit(form);
    expect(shortEvent.defaultPrevented).toBe(true);
    expect(onSearch).not.toHaveBeenCalled();

    typeIn(input, ''); // vuelve a bajar de 2 → onReset (2)
    const emptyEvent = submit(form);
    expect(emptyEvent.defaultPrevented).toBe(true);
    expect(onSearch).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).not.toHaveBeenCalled();
    expect(onReset).toHaveBeenCalledTimes(2); // solo los dos `input`, no los submit
  });

  it('reenvía el mismo término si se solicita otra vez y aplica trim en submit', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const form = renderSearchBar({ onSearch });
    const input = inputOf(form);

    typeIn(input, 'Radiohead');
    submit(form);
    submit(form);

    expect(onSearch).toHaveBeenCalledTimes(2);
    expect(onSearch).toHaveBeenNthCalledWith(1, 'Radiohead');
    expect(onSearch).toHaveBeenNthCalledWith(2, 'Radiohead');

    // trim también en submit, incluso sin evento `input` (valor cambiado y envío directo).
    input.value = '  Portishead  ';
    submit(form);
    expect(onSearch).toHaveBeenLastCalledWith('Portishead');

    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(onSearch).toHaveBeenCalledTimes(3);
  });
});
