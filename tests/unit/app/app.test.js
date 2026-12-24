// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp } from '@/app/app.js';

/** Router activo de la prueba, para detenerlo en `afterEach`. */
let router = null;

/** Crea el contenedor `#app` conectado al documento. */
function mountRoot() {
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  return root;
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.location.hash = '#/';
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  globalThis.localStorage?.clear();
});

afterEach(() => {
  router?.stop();
  router = null;
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  globalThis.localStorage?.clear();
  window.location.hash = '#/';
});

describe('startApp', () => {
  it('monta el enlace de salto como primer hijo, cabecera, main enfocable y pie', () => {
    const root = mountRoot();

    router = startApp(root);

    expect(root.children).toHaveLength(4);
    const [skip, header, main, footer] = [...root.children];

    expect(skip.matches('a.skip-link')).toBe(true);
    expect(skip.getAttribute('href')).toBe('#main');
    expect(skip.textContent).toBe('Saltar al contenido');

    expect(header.matches('header.app-header')).toBe(true);
    expect(header.querySelector('.app-header__brand')).not.toBeNull();
    expect(header.querySelector('.app-header__tagline')).toBeNull();
    expect(main.matches('main#main.app-main')).toBe(true);
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(main.querySelector('.view--home')).not.toBeNull();

    expect(footer.matches('footer.app-footer')).toBe(true);
    expect(footer.textContent).toContain('MusicBrainz');
    expect(footer.textContent).toContain('iTunes Search API');
    expect(footer.textContent).toContain('TheAudioDB');

    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('el enlace de salto enfoca main sin cambiar el hash ni navegar a not-found', () => {
    const root = mountRoot();
    router = startApp(root);
    window.scrollTo.mockClear();

    const skip = root.querySelector('a.skip-link');
    const main = root.querySelector('main#main');

    skip.click();

    expect(document.activeElement).toBe(main);
    expect(window.location.hash).toBe('#/');
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(root.querySelector('.view--home')).not.toBeNull();
    expect(root.querySelector('.view--not-found')).toBeNull();
    expect(root.querySelector('main')).toBe(main);
  });

  it('al cambiar a una ruta desconocida muestra not-found y hace scroll arriba', () => {
    const root = mountRoot();
    router = startApp(root);
    window.scrollTo.mockClear();

    window.location.hash = '#/ruta-desconocida';
    window.dispatchEvent(new Event('hashchange'));

    const main = root.querySelector('main#main');
    expect(main.querySelector('.view--not-found')).not.toBeNull();
    expect(main.querySelector('#not-found-title').textContent).toBe('Página no encontrada');
    expect(main.querySelector('a[href="#/"]').textContent).toBe('Volver al inicio');
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});
