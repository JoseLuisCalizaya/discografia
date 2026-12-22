// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAlbumFilters } from '@/components/artist/album-filters.js';

/** Secciones de ejemplo en el orden de `groupByCategory`. */
const makeSections = () => [
  { key: 'studio', label: 'Álbumes de estudio', items: [{ title: 'A' }, { title: 'B' }] },
  { key: 'ep', label: 'EP', items: [{ title: 'C' }] },
  { key: 'single', label: 'Sencillos', items: [{ title: 'D' }, { title: 'E' }, { title: 'F' }] },
  { key: 'live', label: 'En vivo', items: [{ title: 'G' }] },
];

/** Todas las pestañas del componente. */
const tabsOf = (node) => [...node.querySelectorAll('[role="tab"]')];

/** Monta el componente en document.body para que el foco y los eventos funcionen. */
function mount(node) {
  document.body.append(node);
  return node;
}

/** Dispara un `keydown` como haría el usuario sobre la pestaña enfocada. */
function pressKey(target, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('renderAlbumFilters › estructura y contenido', () => {
  it('crea un tablist con una pestaña accesible por sección en el orden recibido', () => {
    const sections = makeSections();
    const node = renderAlbumFilters({ sections });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('DIV');
    expect(node.classList.contains('album-filters')).toBe(true);
    expect(node.getAttribute('role')).toBe('tablist');
    expect(node.getAttribute('aria-label')).toBe('Categorías de la discografía');

    const tabs = tabsOf(node);
    expect(tabs).toHaveLength(sections.length);
    expect(
      tabs.map((tab) => ({
        tag: tab.tagName,
        type: tab.getAttribute('type'),
        role: tab.getAttribute('role'),
        id: tab.id,
        controls: tab.getAttribute('aria-controls'),
        category: tab.getAttribute('data-category'),
      })),
    ).toStrictEqual(
      sections.map((section) => ({
        tag: 'BUTTON',
        type: 'button',
        role: 'tab',
        id: `album-tab-${section.key}`,
        controls: 'album-panel',
        category: section.key,
      })),
    );
  });

  it('muestra la etiqueta y el contador de lanzamientos de cada sección', () => {
    const sections = makeSections();
    const node = renderAlbumFilters({ sections });
    const tabs = tabsOf(node);

    expect(tabs.map((tab) => tab.querySelector('.album-filters__label').textContent)).toStrictEqual(
      ['Álbumes de estudio', 'EP', 'Sencillos', 'En vivo'],
    );
    expect(tabs.map((tab) => tab.querySelector('.album-filters__count').textContent)).toStrictEqual(
      ['2', '1', '3', '1'],
    );
  });
});

describe('renderAlbumFilters › selección inicial y clic', () => {
  it('marca activeKey como única pestaña activa con roving tabindex', () => {
    const node = renderAlbumFilters({ sections: makeSections(), activeKey: 'live' });
    const tabs = tabsOf(node);

    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toStrictEqual([
      'false',
      'false',
      'false',
      'true',
    ]);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toStrictEqual(['-1', '-1', '-1', '0']);
    expect(tabs.map((tab) => tab.classList.contains('album-filters__tab--active'))).toStrictEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('activa la primera sección si activeKey falta o no existe', () => {
    for (const activeKey of [undefined, null, 'inventada']) {
      const node = renderAlbumFilters({ sections: makeSections(), activeKey });
      const tabs = tabsOf(node);

      expect(tabs[0].getAttribute('aria-selected')).toBe('true');
      expect(tabs[0].getAttribute('tabindex')).toBe('0');
      expect(tabs[0].classList.contains('album-filters__tab--active')).toBe(true);
      expect(tabs.slice(1).every((tab) => tab.getAttribute('aria-selected') === 'false')).toBe(
        true,
      );
      expect(tabs.slice(1).every((tab) => tab.getAttribute('tabindex') === '-1')).toBe(true);
    }
  });

  it('al hacer clic en otra pestaña actualiza todas y llama a onSelect una sola vez', () => {
    const onSelect = vi.fn();
    const node = renderAlbumFilters({ sections: makeSections(), onSelect });
    const tabs = tabsOf(node);

    tabs[0].click(); // ya está activa
    expect(onSelect).not.toHaveBeenCalled();

    tabs[2].click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('single');

    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toStrictEqual([
      'false',
      'false',
      'true',
      'false',
    ]);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toStrictEqual(['-1', '-1', '0', '-1']);
    expect(tabs.map((tab) => tab.classList.contains('album-filters__tab--active'))).toStrictEqual([
      false,
      false,
      true,
      false,
    ]);

    tabs[2].click(); // volver a pulsar la activa no repite la llamada
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe('renderAlbumFilters › teclado', () => {
  it('ArrowRight y ArrowLeft mueven foco y selección de forma cíclica', () => {
    const onSelect = vi.fn();
    const node = mount(renderAlbumFilters({ sections: makeSections(), onSelect }));
    const tabs = tabsOf(node);

    tabs[0].focus();
    const right = pressKey(tabs[0], 'ArrowRight');
    expect(right.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(onSelect).toHaveBeenLastCalledWith('ep');

    const left = pressKey(tabs[1], 'ArrowLeft');
    expect(left.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(onSelect).toHaveBeenLastCalledWith('studio');

    pressKey(tabs[0], 'ArrowLeft'); // primera → última
    expect(document.activeElement).toBe(tabs[3]);
    expect(tabs[3].getAttribute('aria-selected')).toBe('true');
    expect(onSelect).toHaveBeenLastCalledWith('live');

    pressKey(tabs[3], 'ArrowRight'); // última → primera
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(onSelect).toHaveBeenLastCalledWith('studio');
    expect(onSelect).toHaveBeenCalledTimes(4);
  });

  it('Home y End llevan a la primera y a la última pestaña', () => {
    const onSelect = vi.fn();
    const node = mount(renderAlbumFilters({ sections: makeSections(), activeKey: 'ep', onSelect }));
    const tabs = tabsOf(node);

    tabs[1].focus();
    const end = pressKey(tabs[1], 'End');
    expect(end.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[3]);
    expect(tabs[3].getAttribute('aria-selected')).toBe('true');
    expect(onSelect).toHaveBeenLastCalledWith('live');

    const home = pressKey(tabs[3], 'Home');
    expect(home.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(tabs[3].getAttribute('tabindex')).toBe('-1');
    expect(onSelect).toHaveBeenLastCalledWith('studio');
  });

  it('ignora otras teclas sin cambiar foco ni selección', () => {
    const onSelect = vi.fn();
    const node = mount(renderAlbumFilters({ sections: makeSections(), onSelect }));
    const tabs = tabsOf(node);

    tabs[0].focus();
    const event = pressKey(tabs[0], 'a');

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(tabs[0]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('renderAlbumFilters › casos límite', () => {
  it('con sections vacío devuelve un tablist sin pestañas y sin errores', () => {
    const node = mount(renderAlbumFilters({ sections: [] }));

    expect(node.getAttribute('role')).toBe('tablist');
    expect(tabsOf(node)).toHaveLength(0);

    const event = pressKey(node, 'ArrowRight');
    expect(event.defaultPrevented).toBe(false);
  });

  it('sin onSelect actualiza la selección con clic y teclado sin lanzar errores', () => {
    const node = mount(renderAlbumFilters({ sections: makeSections() }));
    const tabs = tabsOf(node);

    expect(() => tabs[1].click()).not.toThrow();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');

    tabs[1].focus();
    expect(() => pressKey(tabs[1], 'ArrowRight')).not.toThrow();
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[2]);
  });
});
