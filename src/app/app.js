import { createRouter } from '@/app/router.js';
import { renderAppFooter } from '@/components/layout/app-footer.js';
import { renderAppHeader } from '@/components/layout/app-header.js';
import { el } from '@/lib/dom.js';
import { renderAlbumView } from '@/views/album-view.js';
import { renderArtistView } from '@/views/artist-view.js';
import { renderHomeView } from '@/views/home-view.js';
import { renderNotFoundView } from '@/views/not-found-view.js';

/**
 * Mapa: nombre de ruta → vista. Todas las entradas aceptan `params` y devuelven
 * el nodo DOM de la vista para `<main>`.
 * @type {Record<string, (params: Record<string, string>) => HTMLElement>}
 */
const VIEWS = {
  home: () => renderHomeView(),
  artist: ({ mbid }) => renderArtistView({ mbid }),
  album: ({ mbid }) => renderAlbumView({ mbid }),
  'not-found': () => renderNotFoundView(),
};

/**
 * Monta el layout global (cabecera, main, pie) y conecta el router con las vistas.
 * @param {HTMLElement} root
 */
export function startApp(root) {
  const main = el('main', { id: 'main', class: 'container app-main', tabindex: '-1' });
  const skipLink = el('a', { class: 'skip-link', href: '#main' }, 'Saltar al contenido');
  skipLink.addEventListener('click', (event) => {
    // El router usa hash: sin preventDefault, #main se interpretaría como ruta.
    event.preventDefault();
    main.focus();
  });

  root.replaceChildren(skipLink, renderAppHeader(), main, renderAppFooter());

  const router = createRouter({
    onRouteChange(route) {
      const render = VIEWS[route.name] ?? VIEWS['not-found'];
      main.replaceChildren(render(route.params));
      window.scrollTo({ top: 0 });
    },
  });

  router.start();
  return router;
}
