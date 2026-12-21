import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/rate-limiter.js';

describe('createRateLimiter', () => {
  it('ejecuta las tareas en orden y espera el intervalo mínimo (tiempo simulado)', async () => {
    let current = 0;
    const waits = [];
    const starts = [];

    const limiter = createRateLimiter({
      minIntervalMs: 1000,
      now: () => current,
      sleep: async (ms) => {
        waits.push(ms);
        current += ms;
      },
    });

    const makeTask = (id) => () => {
      starts.push({ id, at: current });
      current += 50; // simula que la tarea tarda 50 ms
      return id;
    };

    const results = await Promise.all([
      limiter.schedule(makeTask('a')),
      limiter.schedule(makeTask('b')),
      limiter.schedule(makeTask('c')),
    ]);

    expect(results).toEqual(['a', 'b', 'c']);
    expect(starts).toEqual([
      { id: 'a', at: 0 },
      { id: 'b', at: 1000 },
      { id: 'c', at: 2000 },
    ]);
    expect(waits).toEqual([950, 950]);
  });

  it('la primera tarea se ejecuta sin esperar', async () => {
    const waits = [];
    const limiter = createRateLimiter({
      minIntervalMs: 1000,
      now: () => 0,
      sleep: async (ms) => waits.push(ms),
    });
    await expect(limiter.schedule(() => 'ok')).resolves.toBe('ok');
    expect(waits).toEqual([]);
  });

  it('la cola sigue funcionando si una tarea falla', async () => {
    const limiter = createRateLimiter({ minIntervalMs: 0 });
    const results = await Promise.allSettled([
      limiter.schedule(() => {
        throw new Error('boom');
      }),
      limiter.schedule(() => 'ok'),
    ]);
    expect(results[0].status).toBe('rejected');
    expect(results[1]).toEqual({ status: 'fulfilled', value: 'ok' });
  });
});
