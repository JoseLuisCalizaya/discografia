import { el } from '@/lib/dom.js';

/** @typedef {import('@/domain/models.js').AlbumSection} AlbumSection */
/** @typedef {import('@/domain/release-group.js').AlbumCategory} AlbumCategory */

/**
 * Pestañas para filtrar la discografía por categoría (Álbumes de estudio, EP,
 * Sencillos, En vivo, Recopilaciones, Otros).
 *
 * - Una pestaña por sección recibida (en el mismo orden de `groupByCategory`),
 *   con etiqueta y contador de lanzamientos.
 * - Patrón ARIA de tablist con roving tabindex: la pestaña activa tiene
 *   `tabindex="0"` y el resto `tabindex="-1"`; `aria-controls="album-panel"`
 *   apunta al contenedor de la rejilla en la vista.
 * - Al seleccionar otra pestaña (clic o teclado), actualiza el estado y las
 *   clases de todos los botones **sin re-renderizar** (conserva el foco) y
 *   llama a `onSelect(key)` si es función. Clic en la pestaña ya activa no
 *   repite la llamada.
 * - Teclado en el tablist: `ArrowRight`/`ArrowLeft` cíclicos, `Home` → primera
 *   y `End` → última; hacen `preventDefault()`, mueven el foco y activan.
 *   Enter/Espacio los resuelve el `click` nativo del `<button>`.
 * - `activeKey` ausente o inexistente → primera sección; `sections` vacío →
 *   tablist sin pestañas, sin errores.
 *
 * Markup:
 * ```html
 * <div class="album-filters" role="tablist" aria-label="Categorías de la discografía">
 *   <button type="button" class="album-filters__tab album-filters__tab--active" role="tab"
 *           id="album-tab-studio" aria-selected="true" aria-controls="album-panel"
 *           data-category="studio" tabindex="0">
 *     <span class="album-filters__label">Álbumes de estudio</span>
 *     <span class="album-filters__count">2</span>
 *   </button>
 * </div>
 * ```
 *
 * @param {{
 *   sections?: AlbumSection[] | null,
 *   activeKey?: AlbumCategory | null,
 *   onSelect?: (key: AlbumCategory) => void,
 * }} [options]
 * @returns {HTMLElement}
 */
export function renderAlbumFilters({ sections = [], activeKey, onSelect } = {}) {
  const list = (Array.isArray(sections) ? sections : []).filter(
    (section) => section && typeof section.key === 'string' && section.key.length > 0,
  );

  /** @type {AlbumCategory | undefined} */
  let currentKey = list.some((section) => section.key === activeKey)
    ? (activeKey ?? undefined)
    : list[0]?.key;

  /** @type {Array<{ key: AlbumCategory, button: HTMLElement }>} */
  const tabs = [];

  /** @param {AlbumCategory} key */
  const syncActive = (key) => {
    currentKey = key;
    for (const tab of tabs) {
      const isActive = tab.key === key;
      tab.button.setAttribute('aria-selected', String(isActive));
      tab.button.setAttribute('tabindex', isActive ? '0' : '-1');
      tab.button.classList.toggle('album-filters__tab--active', isActive);
    }
  };

  /** @param {AlbumCategory} key */
  const select = (key) => {
    if (key === currentKey) return;
    syncActive(key);
    if (typeof onSelect === 'function') onSelect(key);
  };

  const container = el(
    'div',
    {
      class: 'album-filters',
      role: 'tablist',
      'aria-label': 'Categorías de la discografía',
    },
    [],
  );

  for (const section of list) {
    const isActive = section.key === currentKey;
    const count = Array.isArray(section.items) ? section.items.length : 0;
    const button = el(
      'button',
      {
        type: 'button',
        class: isActive ? 'album-filters__tab album-filters__tab--active' : 'album-filters__tab',
        role: 'tab',
        id: `album-tab-${section.key}`,
        'aria-selected': String(isActive),
        'aria-controls': 'album-panel',
        'data-category': section.key,
        tabindex: isActive ? '0' : '-1',
      },
      [
        el('span', { class: 'album-filters__label' }, String(section.label ?? section.key)),
        el('span', { class: 'album-filters__count' }, String(count)),
      ],
    );

    button.addEventListener('click', () => select(section.key));
    tabs.push({ key: section.key, button });
    container.append(button);
  }

  /**
   * Navegación por teclado entre pestañas.
   * @param {KeyboardEvent} event
   */
  const handleKeyDown = (event) => {
    if (tabs.length === 0) return;

    let currentIndex = tabs.findIndex((tab) => tab.button === event.target);
    if (currentIndex === -1) {
      currentIndex = tabs.findIndex((tab) => tab.key === currentKey);
    }
    if (currentIndex === -1) return;

    let nextIndex;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const target = tabs[nextIndex];
    const changed = target.key !== currentKey;
    if (changed) syncActive(target.key);
    target.button.focus();
    if (changed && typeof onSelect === 'function') onSelect(target.key);
  };

  container.addEventListener('keydown', handleKeyDown);

  return container;
}
