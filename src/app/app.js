import { createRouter } from '@/app/router.js';
import { renderAppFooter } from '@/components/layout/app-footer.js';
import { renderAppHeader } from '@/components/layout/app-header.js';
import { el } from '@/lib/dom.js';
import { renderAlbumView } from '@/views/album-view.js';
import { renderArtistView } from '@/views/artist-view.js';
import { renderHomeView } from '@/views/home-view.js';
import { renderNotFoundView } from '@/views/not-found-view.js';

/** Mapa: nombre de ruta → vista. Cada vista devuelve un nodo DOM para `<main>`. */
const VIEWS = {
  home: renderHomeView,
  artist: renderArtistView,
  album: renderAlbumView,
  'not-found': renderNotFoundView,
};

/**
 * Monta el layout global (cabecera, main, pie) y conecta el router con las vistas.
 * @param {HTMLElement} root
 */
export function startApp(root) {
  const main = el('main', { id: 'main', class: 'container app-main' });
  root.replaceChildren(renderAppHeader(), main, renderAppFooter());

  const router = createRouter({
    onRouteChange(route) {
      const render = VIEWS[route.name] ?? renderNotFoundView;
      main.replaceChildren(render(route.params, route));
      window.scrollTo({ top: 0 });
    },
  });

  router.start();
  return router;
}
