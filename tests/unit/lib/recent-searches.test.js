import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRecentSearches } from '@/lib/recent-searches.js';
import { createStorage } from '@/lib/storage.js';

/** `Storage` falso en memoria; opcionalmente lanza en `setItem`. */
function createFakeStorage({ throwOnSet = false } = {}) {
  const data = new Map();
  return {
    data,
    getItem: vi.fn((key) => (data.has(key) ? data.get(key) : null)),
    setItem: vi.fn((key, value) => {
      if (throwOnSet) throw new Error('Cuota llena');
      data.set(key, String(value));
    }),
    removeItem: vi.fn((key) => {
      data.delete(key);
    }),
  };
}

/** Crea el store con storage prefijado `test:` y un límite opcional. */
function makeRecent({ storage = createFakeStorage(), limit } = {}) {
  const wrapped = createStorage({ storage, prefix: 'test:' });
  const store = createRecentSearches({ storage: wrapped, limit });
  return { store, storage };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createRecentSearches', () => {
  it('devuelve una lista vacía si no hay nada guardado', () => {
    const { store } = makeRecent();

    expect(store.list()).toStrictEqual([]);
  });

  it('guarda los términos más recientes primero y persiste entre instancias', () => {
    const { store, storage } = makeRecent();

    expect(store.add('Radiohead')).toStrictEqual(['Radiohead']);
    expect(store.add('  Portishead  ')).toStrictEqual(['Portishead', 'Radiohead']);
    expect(storage.data.get('test:recent-searches')).toBe(
      JSON.stringify(['Portishead', 'Radiohead']),
    );

    const second = createRecentSearches({
      storage: createStorage({ storage, prefix: 'test:' }),
    });
    expect(second.list()).toStrictEqual(['Portishead', 'Radiohead']);
  });

  it('recorta espacios e ignora términos vacíos o de menos de 2 caracteres', () => {
    const { store, storage } = makeRecent();

    expect(store.add('  Radiohead  ')).toStrictEqual(['Radiohead']);
    storage.setItem.mockClear();

    for (const term of ['', '   ', 'a', ' a ', null, undefined]) {
      expect(store.add(term)).toStrictEqual(['Radiohead']);
    }
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(store.list()).toStrictEqual(['Radiohead']);
  });

  it('deduplica sin distinguir mayúsculas y mueve el término al frente', () => {
    const { store } = makeRecent();

    store.add('Radiohead');
    store.add('Portishead');

    expect(store.add('  radiohead ')).toStrictEqual(['radiohead', 'Portishead']);
    expect(store.list()).toStrictEqual(['radiohead', 'Portishead']);
  });

  it('respeta el límite por defecto, personalizado y decimal truncado', () => {
    const { store } = makeRecent();
    for (let i = 1; i <= 6; i += 1) store.add(`Tema ${i}`);
    expect(store.list()).toStrictEqual(['Tema 6', 'Tema 5', 'Tema 4', 'Tema 3', 'Tema 2']);

    const custom = makeRecent({ limit: 2 });
    for (const term of ['Uno', 'Dos', 'Tres']) custom.store.add(term);
    expect(custom.store.list()).toStrictEqual(['Tres', 'Dos']);

    const decimal = makeRecent({ limit: 2.9 });
    for (const term of ['Uno', 'Dos', 'Tres']) decimal.store.add(term);
    expect(decimal.store.list()).toStrictEqual(['Tres', 'Dos']);
  });

  it('usa el límite por defecto (5) con límites inválidos o no positivos', () => {
    for (const limit of [
      0,
      -3,
      'abc',
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const { store } = makeRecent({ limit });
      for (let i = 1; i <= 6; i += 1) store.add(`Tema ${i}`);
      expect(store.list()).toHaveLength(5);
      expect(store.list()[0]).toBe('Tema 6');
    }
  });

  it('tolera valores corruptos o entradas raras en el storage', () => {
    for (const raw of [
      '{roto',
      JSON.stringify('texto'),
      JSON.stringify({}),
      JSON.stringify(null),
    ]) {
      const storage = createFakeStorage();
      storage.data.set('test:recent-searches', raw);
      const { store } = makeRecent({ storage });
      expect(store.list()).toStrictEqual([]);
    }

    const storage = createFakeStorage();
    storage.data.set(
      'test:recent-searches',
      JSON.stringify([null, 3, '  a ', 'Radiohead', 'radiohead', 'Portishead', '', 'Otro']),
    );
    const { store } = makeRecent({ storage });

    expect(store.list()).toStrictEqual(['Radiohead', 'Portishead', 'Otro']);
    expect(store.add('Nuevo')).toStrictEqual(['Nuevo', 'Radiohead', 'Portishead', 'Otro']);
    expect(storage.data.get('test:recent-searches')).toBe(
      JSON.stringify(['Nuevo', 'Radiohead', 'Portishead', 'Otro']),
    );
  });

  it('clear elimina la clave y deja la lista vacía sin lanzar', () => {
    const { store, storage } = makeRecent();
    store.add('Radiohead');
    store.add('Portishead');

    store.clear();

    expect(storage.data.has('test:recent-searches')).toBe(false);
    expect(store.list()).toStrictEqual([]);
    expect(() => store.clear()).not.toThrow();
  });

  it('respeta una clave personalizada', () => {
    const storage = createFakeStorage();
    const store = createRecentSearches({
      storage: createStorage({ storage, prefix: 'test:' }),
      key: 'historial',
    });

    store.add('Radiohead');

    expect(storage.data.has('test:historial')).toBe(true);
    expect(storage.data.has('test:recent-searches')).toBe(false);
    expect(store.list()).toStrictEqual(['Radiohead']);
  });

  it('add es best-effort si el storage falla o no hay localStorage', () => {
    const failing = makeRecent({ storage: createFakeStorage({ throwOnSet: true }) });

    expect(failing.store.add('Radiohead')).toStrictEqual(['Radiohead']);
    expect(failing.store.list()).toStrictEqual([]);

    vi.stubGlobal('localStorage', undefined);
    const noStorage = createRecentSearches();
    expect(noStorage.add('Portishead')).toStrictEqual(['Portishead']);
    expect(noStorage.list()).toStrictEqual([]);
    expect(() => noStorage.clear()).not.toThrow();
  });
});
