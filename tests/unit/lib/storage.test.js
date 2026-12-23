import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStorage } from '@/lib/storage.js';

/** `Storage` falso en memoria con las claves pedidas por `createStorage`. */
function createFakeStorage({ initial = {}, throwOn = {} } = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: vi.fn((key) => {
      if (throwOn.getItem) throw new Error('getItem falló');
      return data.has(key) ? data.get(key) : null;
    }),
    setItem: vi.fn((key, value) => {
      if (throwOn.setItem) throw new Error('setItem falló');
      data.set(key, String(value));
    }),
    removeItem: vi.fn((key) => {
      if (throwOn.removeItem) throw new Error('removeItem falló');
      data.delete(key);
    }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createStorage', () => {
  it('guarda y recupera valores JSON con el prefijo por defecto', () => {
    const storage = createFakeStorage();
    const store = createStorage({ storage });

    expect(store.set('preferencias', { market: 'ES', limit: 25 })).toBe(true);

    expect(storage.setItem).toHaveBeenCalledWith(
      'discografia:preferencias',
      JSON.stringify({ market: 'ES', limit: 25 }),
    );
    expect(store.get('preferencias')).toStrictEqual({ market: 'ES', limit: 25 });
  });

  it('respeta un prefijo personalizado', () => {
    const storage = createFakeStorage();
    const store = createStorage({ storage, prefix: 'otra-app:' });

    store.set('recientes', ['Radiohead', 'Portishead']);

    expect(storage.setItem).toHaveBeenCalledWith(
      'otra-app:recientes',
      JSON.stringify(['Radiohead', 'Portishead']),
    );
    expect(store.get('recientes')).toStrictEqual(['Radiohead', 'Portishead']);
    expect(store.get('otra-clave')).toBeNull();
  });

  it('devuelve el fallback si la clave no existe o el JSON es inválido', () => {
    const storage = createFakeStorage({ initial: { 'discografia:roto': '{no-json' } });
    const store = createStorage({ storage });

    expect(store.get('ausente')).toBeNull();
    expect(store.get('ausente', [])).toStrictEqual([]);
    expect(store.get('roto', { ok: true })).toStrictEqual({ ok: true });
  });

  it('devuelve false y no lanza si setItem falla o el valor no es serializable', () => {
    const throwing = createStorage({
      storage: createFakeStorage({ throwOn: { setItem: true } }),
    });
    expect(throwing.set('clave', 'valor')).toBe(false);

    const serializable = createFakeStorage();
    const store = createStorage({ storage: serializable });
    const circular = /** @type {any} */ ({});
    circular.self = circular;

    expect(store.set('circular', circular)).toBe(false);
    expect(serializable.setItem).not.toHaveBeenCalled();
  });

  it('remove elimina la clave con prefijo y tolera errores', () => {
    const storage = createFakeStorage({ initial: { 'discografia:clave': '"valor"' } });
    const store = createStorage({ storage });

    store.remove('clave');

    expect(storage.removeItem).toHaveBeenCalledWith('discografia:clave');
    expect(store.get('clave', 'fallback')).toBe('fallback');

    const throwing = createStorage({
      storage: createFakeStorage({ throwOn: { removeItem: true } }),
    });
    expect(() => throwing.remove('clave')).not.toThrow();
  });

  it('get devuelve el fallback si getItem lanza', () => {
    const store = createStorage({
      storage: createFakeStorage({ throwOn: { getItem: true } }),
    });

    expect(store.get('clave', 'fallback')).toBe('fallback');
  });

  it('usa globalThis.localStorage si no se inyecta storage', () => {
    const fake = createFakeStorage();
    vi.stubGlobal('localStorage', fake);
    const store = createStorage();

    expect(store.set('clave', 42)).toBe(true);
    expect(store.get('clave')).toBe(42);
    expect(fake.setItem).toHaveBeenCalledWith('discografia:clave', '42');
  });

  it('en un entorno sin localStorage devuelve fallback y false al guardar', () => {
    vi.stubGlobal('localStorage', undefined);
    const store = createStorage();

    expect(store.get('clave', 'fallback')).toBe('fallback');
    expect(store.set('clave', 1)).toBe(false);
    expect(() => store.remove('clave')).not.toThrow();
  });
});
