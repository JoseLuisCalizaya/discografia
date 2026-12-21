/**
 * Router mínimo basado en hash (`#/ruta`).
 *
 * No necesita configuración del servidor y funciona en cualquier hosting estático,
 * incluidas las subcarpetas de GitHub Pages.
 *
 * Rutas:
 *   #/               → inicio (buscador)
 *   #/artist/:mbid   → discografía del artista
 *   #/album/:mbid    → detalle del álbum
 */

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

/**
 * @typedef {object} Route
 * @property {string} path Ruta limpia, p. ej. `/artist/abc`.
 * @property {'home' | 'artist' | 'album' | 'not-found'} name
 * @property {Record<string, string>} params
 * @property {URLSearchParams} query
 */

/** @param {string} value */
function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Convierte un hash de la URL en una ruta normalizada.
 * @param {string} hash
 * @returns {Route}
 */
export function parseHash(hash) {
  const clean = String(hash ?? '').replace(/^#/, '') || '/';
  const [rawPath, rawQuery = ''] = clean.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const segments = path.split('/').filter(Boolean).map(safeDecode);
  const query = new URLSearchParams(rawQuery);

  const [section, id, ...rest] = segments;
  if (segments.length === 0) {
    return { path: '/', name: 'home', params: {}, query };
  }

  if (rest.length === 0 && id && SAFE_ID.test(id)) {
    if (section === 'artist') {
      return { path, name: 'artist', params: { mbid: id }, query };
    }
    if (section === 'album') {
      return { path, name: 'album', params: { mbid: id }, query };
    }
  }

  return { path, name: 'not-found', params: {}, query };
}

/**
 * Crea el router y llama a `onRouteChange` cada vez que cambia el hash.
 * @param {{ onRouteChange: (route: Route) => void, win?: Window }} options
 */
export function createRouter({ onRouteChange, win = window }) {
  const notify = () => onRouteChange(parseHash(win.location.hash));

  return {
    /** Empieza a escuchar cambios y notifica la ruta actual. */
    start() {
      win.addEventListener('hashchange', notify);
      notify();
    },
    /**
     * Navega a un hash (`'/artist/abc'` o `'#/artist/abc'`).
     * @param {string} hash
     */
    navigate(hash) {
      const next = hash.startsWith('#') ? hash : `#${hash}`;
      if (win.location.hash === next) {
        notify();
      } else {
        win.location.hash = next;
      }
    },
    /** Deja de escuchar cambios (útil en tests y desmontajes). */
    stop() {
      win.removeEventListener('hashchange', notify);
    },
  };
}
