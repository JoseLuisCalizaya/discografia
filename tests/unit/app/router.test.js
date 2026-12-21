import { describe, expect, it, vi } from 'vitest';
import { createRouter, parseHash } from '@/app/router.js';

describe('parseHash', () => {
  it('resuelve la ruta de inicio', () => {
    expect(parseHash('')).toMatchObject({ name: 'home', params: {} });
    expect(parseHash('#/')).toMatchObject({ name: 'home', params: {} });
    expect(parseHash('#')).toMatchObject({ name: 'home', params: {} });
  });

  it('resuelve la ruta de artista con su MBID', () => {
    const route = parseHash('#/artist/a74b1b7f-71a5-4011-9441-d0b5e4122711');
    expect(route.name).toBe('artist');
    expect(route.params).toEqual({ mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711' });
  });

  it('resuelve la ruta de álbum y la query', () => {
    const route = parseHash('#/album/abc-123?tab=singles');
    expect(route.name).toBe('album');
    expect(route.params).toEqual({ mbid: 'abc-123' });
    expect(route.query.get('tab')).toBe('singles');
  });

  it('devuelve not-found para rutas desconocidas o incompletas', () => {
    expect(parseHash('#/artist').name).toBe('not-found');
    expect(parseHash('#/album/').name).toBe('not-found');
    expect(parseHash('#/artist/abc/extra').name).toBe('not-found');
    expect(parseHash('#/otra-cosa').name).toBe('not-found');
  });

  it('tolera segmentos mal codificados sin lanzar errores', () => {
    expect(parseHash('#/artist/%E0%A4%A').name).toBe('not-found');
  });
});

/** Ventana falsa con `location.hash` y listeners de `hashchange`. */
function createFakeWindow(initialHash = '') {
  const listeners = new Map();
  return {
    location: { hash: initialHash },
    addEventListener: vi.fn((type, listener) => listeners.set(type, listener)),
    removeEventListener: vi.fn((type) => listeners.delete(type)),
    emit(type) {
      listeners.get(type)?.();
    },
  };
}

describe('createRouter', () => {
  it('notifica la ruta inicial al arrancar', () => {
    const win = createFakeWindow('#/artist/abc');
    const onRouteChange = vi.fn();
    const router = createRouter({ onRouteChange, win });

    router.start();

    expect(onRouteChange).toHaveBeenCalledTimes(1);
    expect(onRouteChange.mock.calls[0][0]).toMatchObject({
      name: 'artist',
      params: { mbid: 'abc' },
    });
  });

  it('notifica cuando cambia el hash', () => {
    const win = createFakeWindow('#/');
    const onRouteChange = vi.fn();
    const router = createRouter({ onRouteChange, win });
    router.start();

    win.location.hash = '#/album/xyz';
    win.emit('hashchange');

    expect(onRouteChange).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'album' }));
  });

  it('navigate normaliza el hash y notifica si ya estaba en esa ruta', () => {
    const win = createFakeWindow('#/');
    const onRouteChange = vi.fn();
    const router = createRouter({ onRouteChange, win });
    router.start();

    router.navigate('/album/xyz');
    expect(win.location.hash).toBe('#/album/xyz');

    win.emit('hashchange');
    expect(onRouteChange).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'album' }));

    onRouteChange.mockClear();
    router.navigate('#/album/xyz'); // misma ruta: no cambia el hash, notifica directamente
    expect(onRouteChange).toHaveBeenCalledTimes(1);
  });

  it('stop deja de escuchar cambios', () => {
    const win = createFakeWindow('#/');
    const router = createRouter({ onRouteChange: vi.fn(), win });
    router.start();
    router.stop();
    expect(win.removeEventListener).toHaveBeenCalledWith('hashchange', expect.any(Function));
  });
});
