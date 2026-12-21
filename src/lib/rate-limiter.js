/**
 * Limitador de velocidad secuencial.
 *
 * Encola las tareas para que sus inicios nunca estén más cerca que `minIntervalMs`.
 * Pensado para MusicBrainz (1 req/s por IP) e iTunes (~20 req/min).
 *
 * @param {{
 *   minIntervalMs: number,
 *   now?: () => number,
 *   sleep?: (ms: number) => Promise<void>,
 * }} options
 */
export function createRateLimiter({
  minIntervalMs,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  /** @type {Promise<void>} */
  let queue = Promise.resolve();
  let lastStartedAt = -Infinity;

  /**
   * Ejecuta `task` cuando el limitador lo permita.
   * @template T
   * @param {() => T | Promise<T>} task
   * @returns {Promise<T>}
   */
  function schedule(task) {
    const run = queue.then(async () => {
      const waitMs = lastStartedAt + minIntervalMs - now();
      if (waitMs > 0) await sleep(waitMs);
      lastStartedAt = now();
      return task();
    });

    // Si una tarea falla, la cola no debe quedarse rechazada para siempre.
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return { schedule };
}
