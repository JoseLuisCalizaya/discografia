import { config } from '@/config/index.js';
import { el } from '@/lib/dom.js';

/**
 * Cabecera global: marca de la aplicación (enlaza al inicio) y tagline.
 * @returns {HTMLElement}
 */
export function renderAppHeader() {
  return el('header', { class: 'app-header' }, [
    el('div', { class: 'container app-header__inner' }, [
      el('a', { class: 'app-header__brand', href: '#/' }, [
        el('span', { class: 'app-header__logo', 'aria-hidden': 'true' }),
        config.appName,
      ]),
      el('span', { class: 'app-header__tagline' }, 'Todos los álbumes de tu artista'),
    ]),
  ]);
}
