import { describe, expect, it } from 'vitest';
import { createCache } from '@/lib/cache.js';

describe('createCache', () => {
  it('guarda y devuelve valores mientras no expiran', () => {
    let current = 0;
    const cache = createCache({ ttlMs: 1000, now: () => current });
    cache.set('a', { ok: true });
    current = 999;
    expect(cache.get('a')).toEqual({ ok: true });
    expect(cache.size).toBe(1);
  });

  it('devuelve undefined y elimina la entrada cuando expira', () => {
    let current = 0;
    const cache = createCache({ ttlMs: 1000, now: () => current });
    cache.set('a', 1);
    current = 1000;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('clear() vacía la caché', () => {
    const cache = createCache({ ttlMs: 1000 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
