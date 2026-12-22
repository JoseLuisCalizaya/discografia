// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/config/index.js';
import { ApiError } from '@/domain/errors.js';
import { renderHomeView } from '@/views/home-view.js';

/** Espera del debounce configurada por defecto (350 ms). */
const DEBOUNCE_MS = config.limits.searchDebounceMs;

/** Monta la vista en document.body (necesario para que `root.isConnected` sea true). */
function mount(view) {
  document.body.append(view);
  return view;
}

/** Catálogo falso: `searchArtists` simulado con la implementación indicada. */
function createFakeCatalog(impl) {
  const searchArtists = vi.fn(impl ?? (async () => []));
  return { catalog: { searchArtists }, searchArtists };
}

/** Promesa que se resuelve o rechaza manualmente desde el test. */
function deferred() {
  /** @type {(value: unknown) => void} */
  let resolve = () => {};
  /** @type {(reason?: unknown) => void} */
  let reject = () => {};
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Escribe en el input de la barra y dispara `input` como haría el usuario. */
function typeIn(root, value) {
  const input = root.querySelector('.search-bar__input');
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Dispara el envío del formulario (Enter o botón «Buscar»). */
function submit(root) {
  root
    .querySelector('.search-bar')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

/** Contenedor dinámico de resultados. */
const resultsOf = (root) => root.querySelector('.home-view__results');

/** Artista de dominio de ejemplo. */
const makeArtist = (overrides = {}) => ({
  mbid: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: null,
  lifeSpan: { begin: '1985', end: null, ended: false },
  imageUrl: null,
  ...overrides,
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('renderHomeView › estados', () => {
  it('muestra el buscador y el área de resultados vacía, sin llamar al catálogo', () => {
    const { catalog, searchArtists } = createFakeCatalog();
    const root = mount(renderHomeView({ catalog }));

    expect(root.classList.contains('view--home')).toBe(true);
    expect(root.querySelector('#home-title').textContent).toBe(
      'Encuentra todos los álbumes de tu artista',
    );
    expect(root.querySelector('.view__lead')).not.toBeNull();
    expect(root.querySelector('.view__hint')).toBeNull();
    expect(root.querySelector('form.search-bar[role="search"]')).not.toBeNull();
    expect(resultsOf(root).childElementCount).toBe(0);
    expect(searchArtists).not.toHaveBeenCalled();
  });

  it('muestra el estado de carga y después las tarjetas de artistas', async () => {
    vi.useFakeTimers();
    const pending = deferred();
    const artists = [makeArtist(), makeArtist({ mbid: 'mbid-2', name: 'Portishead' })];
    const { catalog, searchArtists } = createFakeCatalog(() => pending.promise);
    const root = mount(renderHomeView({ catalog }));

    typeIn(root, 'Radiohead');
    expect(resultsOf(root).childElementCount).toBe(0);
    expect(searchArtists).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(searchArtists).toHaveBeenCalledTimes(1);
    expect(searchArtists).toHaveBeenCalledWith('Radiohead', { signal: expect.any(AbortSignal) });

    const loading = resultsOf(root).querySelector('.loading-state');
    expect(loading).not.toBeNull();
    expect(loading.textContent).toContain('Buscando artistas…');

    pending.resolve(artists);
    await vi.advanceTimersByTimeAsync(0);

    expect(resultsOf(root).querySelector('.loading-state')).toBeNull();
    expect(resultsOf(root).querySelector('.artist-results')).not.toBeNull();
    expect(resultsOf(root).querySelectorAll('.artist-result')).toHaveLength(2);
    expect(resultsOf(root).querySelector('.artist-result__name').textContent).toBe('Radiohead');
  });

  it('muestra el estado vacío con el término buscado cuando no hay artistas', async () => {
    vi.useFakeTimers();
    const { catalog } = createFakeCatalog(async () => []);
    const root = mount(renderHomeView({ catalog }));

    typeIn(root, 'zzzz');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    const empty = resultsOf(root).querySelector('.empty-state');
    expect(empty).not.toBeNull();
    expect(empty.getAttribute('role')).toBe('status');
    expect(empty.querySelector('.empty-state__title').textContent).toBe('Sin resultados');
    expect(empty.querySelector('.empty-state__description').textContent).toContain('«zzzz»');
    expect(resultsOf(root).querySelector('.artist-results')).toBeNull();
  });

  it('muestra el error y el botón Reintentar vuelve a lanzar la búsqueda', async () => {
    vi.useFakeTimers();
    const error = new ApiError('La API respondió 503', { status: 503 });
    const searchArtists = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce([makeArtist()]);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    typeIn(root, 'Radiohead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    const alert = resultsOf(root).querySelector('.error-message');
    expect(alert).not.toBeNull();
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.querySelector('.error-message__title').textContent).toBe('Servicio no disponible');

    const retry = alert.querySelector('.error-message__retry');
    expect(retry).not.toBeNull();
    retry.click();

    // El reintento es inmediato: primero loading y luego resultados.
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(0);

    expect(searchArtists).toHaveBeenCalledTimes(2);
    expect(searchArtists).toHaveBeenLastCalledWith('Radiohead', {
      signal: expect.any(AbortSignal),
    });
    expect(resultsOf(root).querySelector('.artist-results')).not.toBeNull();
    expect(resultsOf(root).querySelector('.error-message')).toBeNull();
  });

  it('el envío con Enter/botón llama al catálogo sin esperar al debounce', async () => {
    vi.useFakeTimers();
    const { catalog, searchArtists } = createFakeCatalog(async () => [makeArtist()]);
    const root = mount(renderHomeView({ catalog }));

    typeIn(root, 'Portishead');
    submit(root);

    expect(searchArtists).toHaveBeenCalledTimes(1);
    expect(searchArtists).toHaveBeenCalledWith('Portishead', { signal: expect.any(AbortSignal) });

    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelector('.artist-results')).not.toBeNull();

    // El debounce pendiente quedó cancelado: avanzar el tiempo no duplica la llamada.
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2);
    expect(searchArtists).toHaveBeenCalledTimes(1);
  });
});

describe('renderHomeView › carreras y cancelación', () => {
  it('una nueva búsqueda aborta la anterior e ignora su respuesta', async () => {
    vi.useFakeTimers();
    const first = deferred();
    const second = deferred();
    const searchArtists = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    typeIn(root, 'radio');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const firstSignal = searchArtists.mock.calls[0][1].signal;
    expect(firstSignal.aborted).toBe(false);

    typeIn(root, 'portishead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(searchArtists).toHaveBeenCalledTimes(2);
    expect(firstSignal.aborted).toBe(true);
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    // Llega la respuesta vieja: se ignora y sigue el estado de carga.
    first.resolve([makeArtist({ mbid: 'viejo', name: 'Viejo' })]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelector('.artist-results')).toBeNull();
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    // Llega la respuesta vigente: se pinta.
    second.resolve([makeArtist({ mbid: 'nuevo', name: 'Portishead' })]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelectorAll('.artist-result')).toHaveLength(1);
    expect(resultsOf(root).querySelector('.artist-result__name').textContent).toBe('Portishead');
  });

  it('ignora una respuesta obsoleta aunque la fuente ignore el AbortSignal', async () => {
    vi.useFakeTimers();
    const first = deferred();
    const second = deferred();
    // La fuente ignora el signal: resuelve cuando el test quiere, sin rechazar al abortar.
    const searchArtists = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    typeIn(root, 'radio');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    typeIn(root, 'portishead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    // La segunda responde primero.
    second.resolve([makeArtist({ mbid: 'nuevo', name: 'Portishead' })]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelector('.artist-result__name').textContent).toBe('Portishead');

    // La primera responde tarde: no debe pisar los resultados vigentes.
    first.resolve([makeArtist({ mbid: 'viejo', name: 'Viejo' })]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelectorAll('.artist-result')).toHaveLength(1);
    expect(resultsOf(root).querySelector('.artist-result__name').textContent).toBe('Portishead');
  });

  it('onReset (input < 2) cancela la petición en curso y limpia los resultados', async () => {
    vi.useFakeTimers();
    const pending = deferred();
    const searchArtists = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    typeIn(root, 'radio');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const { signal } = searchArtists.mock.calls[0][1];
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    typeIn(root, ''); // borra el campo → onReset

    expect(signal.aborted).toBe(true);
    expect(resultsOf(root).childElementCount).toBe(0);

    // Aunque la promesa antigua resuelva después, no se pinta nada.
    pending.resolve([makeArtist()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).childElementCount).toBe(0);
    expect(searchArtists).toHaveBeenCalledTimes(1);
  });

  it('no pinta nada si la vista se desmonta antes de que llegue la respuesta', async () => {
    vi.useFakeTimers();
    const pending = deferred();
    const searchArtists = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    typeIn(root, 'radio');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    root.remove(); // simula la navegación a otra ruta

    pending.resolve([makeArtist()]);
    await vi.advanceTimersByTimeAsync(0);

    // La respuesta se ignoró: la vista desmontada se queda con el loading.
    expect(resultsOf(root).querySelector('.artist-results')).toBeNull();
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();
  });
});
