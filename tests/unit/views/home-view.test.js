// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '@/config/index.js';
import { ApiError } from '@/domain/errors.js';
import { createRecentSearches } from '@/lib/recent-searches.js';
import { createStorage } from '@/lib/storage.js';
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

/** `Storage` falso en memoria para probar la persistencia de recientes. */
function createFakeStorage(initialTerms = []) {
  const data = new Map();
  if (initialTerms.length > 0) {
    data.set('test:recent-searches', JSON.stringify(initialTerms));
  }
  return {
    data,
    getItem: vi.fn((key) => (data.has(key) ? data.get(key) : null)),
    setItem: vi.fn((key, value) => {
      data.set(key, String(value));
    }),
    removeItem: vi.fn((key) => {
      data.delete(key);
    }),
  };
}

/** Crea un `createRecentSearches` real respaldado por un storage falso `test:`. */
function createFakeRecent(initialTerms = []) {
  const storage = createFakeStorage(initialTerms);
  const recentSearches = createRecentSearches({
    storage: createStorage({ storage, prefix: 'test:' }),
  });
  return { recentSearches, storage };
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  globalThis.localStorage?.clear();
});

describe('renderHomeView › estados', () => {
  it('muestra el buscador y el área de resultados vacía, sin llamar al catálogo', () => {
    const { catalog, searchArtists } = createFakeCatalog();
    const root = mount(renderHomeView({ catalog }));

    expect(root.classList.contains('view--home')).toBe(true);
    expect(root.classList.contains('view--home-idle')).toBe(true);
    expect(root.querySelector('#home-title').textContent).toBe(
      'Encuentra todos los álbumes de tu artista',
    );
    expect(root.querySelector('.view__lead')).not.toBeNull();
    expect(root.querySelector('.view__hint')).toBeNull();
    expect(root.querySelector('form.search-bar[role="search"]')).not.toBeNull();
    expect(resultsOf(root).childElementCount).toBe(0);
    expect(searchArtists).not.toHaveBeenCalled();
  });

  it('deja de estar en idle al buscar y vuelve a idle al limpiar el campo', async () => {
    vi.useFakeTimers();
    const pending = deferred();
    const searchArtists = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists } }));

    expect(root.classList.contains('view--home-idle')).toBe(true);

    typeIn(root, 'Radiohead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    expect(root.classList.contains('view--home-idle')).toBe(false);
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    pending.resolve([makeArtist()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(root.classList.contains('view--home-idle')).toBe(false);

    typeIn(root, '');
    expect(root.classList.contains('view--home-idle')).toBe(true);
    expect(resultsOf(root).childElementCount).toBe(0);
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

describe('renderHomeView › búsquedas recientes', () => {
  it('muestra las búsquedas persistidas al montar y deja el contenedor vacío si no hay', () => {
    const withTerms = createFakeRecent(['Portishead', 'Radiohead']);
    const root = mount(
      renderHomeView({
        catalog: createFakeCatalog().catalog,
        recentSearches: withTerms.recentSearches,
      }),
    );

    const recent = root.querySelector('.home-view__recent');
    expect(recent).not.toBeNull();
    expect(recent.querySelector('.recent-searches')).not.toBeNull();
    expect(
      [...recent.querySelectorAll('.recent-searches__term')].map((button) => button.textContent),
    ).toStrictEqual(['Portishead', 'Radiohead']);
    expect(recent.querySelector('.recent-searches__clear')).not.toBeNull();

    const withoutTerms = createFakeRecent();
    const emptyRoot = mount(
      renderHomeView({
        catalog: createFakeCatalog().catalog,
        recentSearches: withoutTerms.recentSearches,
      }),
    );
    const emptyRecent = emptyRoot.querySelector('.home-view__recent');
    expect(emptyRecent).not.toBeNull();
    expect(emptyRecent.children).toHaveLength(0);
    expect(emptyRecent.querySelector('.recent-searches')).toBeNull();
  });

  it('guarda el término recortado al completar búsquedas con resultados o vacías', async () => {
    vi.useFakeTimers();
    const searchArtists = vi.fn().mockResolvedValueOnce([makeArtist()]).mockResolvedValueOnce([]);
    const { recentSearches, storage } = createFakeRecent();
    const root = mount(renderHomeView({ catalog: { searchArtists }, recentSearches }));

    typeIn(root, '  Radiohead  ');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    await vi.advanceTimersByTimeAsync(0);

    expect(recentSearches.list()).toStrictEqual(['Radiohead']);
    expect(storage.data.get('test:recent-searches')).toBe(JSON.stringify(['Radiohead']));
    expect(
      [...root.querySelectorAll('.recent-searches__term')].map((button) => button.textContent),
    ).toStrictEqual(['Radiohead']);
    expect(searchArtists).toHaveBeenNthCalledWith(1, 'Radiohead', {
      signal: expect.any(AbortSignal),
    });

    typeIn(root, 'Portishead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    await vi.advanceTimersByTimeAsync(0);

    expect(recentSearches.list()).toStrictEqual(['Portishead', 'Radiohead']);
    expect(resultsOf(root).querySelector('.empty-state')).not.toBeNull();
    expect(
      [...root.querySelectorAll('.recent-searches__term')].map((button) => button.textContent),
    ).toStrictEqual(['Portishead', 'Radiohead']);
  });

  it('no guarda el término si la búsqueda falla', async () => {
    vi.useFakeTimers();
    const searchArtists = vi
      .fn()
      .mockRejectedValue(new ApiError('La API respondió 503', { status: 503 }));
    const { recentSearches, storage } = createFakeRecent();
    const root = mount(renderHomeView({ catalog: { searchArtists }, recentSearches }));

    typeIn(root, 'Radiohead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(resultsOf(root).querySelector('.error-message')).not.toBeNull();
    expect(recentSearches.list()).toStrictEqual([]);
    expect(storage.data.has('test:recent-searches')).toBe(false);
    expect(root.querySelector('.recent-searches')).toBeNull();
  });

  it('al pulsar un término reciente rellena el input y busca al momento sin debounce', async () => {
    const { recentSearches } = createFakeRecent(['Portishead']);
    const searchArtists = vi.fn().mockResolvedValue([makeArtist()]);
    const root = mount(renderHomeView({ catalog: { searchArtists }, recentSearches }));
    const input = root.querySelector('.search-bar__input');
    const termButton = root.querySelector('.recent-searches__term');

    expect(termButton.textContent).toBe('Portishead');
    termButton.click();

    expect(input.value).toBe('Portishead');
    expect(searchArtists).toHaveBeenCalledTimes(1);
    expect(searchArtists).toHaveBeenCalledWith('Portishead', {
      signal: expect.any(AbortSignal),
    });
    expect(resultsOf(root).querySelector('.loading-state')).not.toBeNull();

    await Promise.resolve();
    await Promise.resolve();
    expect(resultsOf(root).querySelector('.artist-results')).not.toBeNull();
  });

  it('Limpiar vacía el storage y deja el contenedor de recientes vacío', () => {
    const { recentSearches, storage } = createFakeRecent(['Radiohead', 'Portishead']);
    const root = mount(
      renderHomeView({
        catalog: createFakeCatalog().catalog,
        recentSearches,
      }),
    );
    const recent = root.querySelector('.home-view__recent');
    expect(recent.querySelector('.recent-searches')).not.toBeNull();

    recent.querySelector('.recent-searches__clear').click();

    expect(recentSearches.list()).toStrictEqual([]);
    expect(storage.data.has('test:recent-searches')).toBe(false);
    expect(recent.children).toHaveLength(0);
    expect(recent.querySelector('.recent-searches')).toBeNull();
  });

  it('persiste los términos entre montajes de la vista', async () => {
    const storage = createFakeStorage();
    const wrap = () =>
      createRecentSearches({ storage: createStorage({ storage, prefix: 'test:' }) });
    const searchArtists = vi.fn().mockResolvedValue([makeArtist()]);

    const first = mount(renderHomeView({ catalog: { searchArtists }, recentSearches: wrap() }));
    typeIn(first, 'Radiohead');
    submit(first);
    await Promise.resolve();
    await Promise.resolve();
    first.remove();

    expect(wrap().list()).toStrictEqual(['Radiohead']);

    const second = mount(renderHomeView({ catalog: { searchArtists }, recentSearches: wrap() }));
    expect(
      [...second.querySelectorAll('.recent-searches__term')].map((button) => button.textContent),
    ).toStrictEqual(['Radiohead']);
  });
});

describe('renderHomeView › fotos progresivas de resultados', () => {
  const IMAGE_URL = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg/small';

  it('pasa findArtistImage a las tarjetas y carga la foto en segundo plano sin frenar la búsqueda', async () => {
    vi.useFakeTimers();
    const pendingPhoto = deferred();
    const searchArtists = vi.fn().mockResolvedValueOnce([makeArtist()]);
    const findArtistImage = vi.fn().mockReturnValueOnce(pendingPhoto.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists, findArtistImage } }));

    typeIn(root, 'Radiohead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    // Las tarjetas ya están pintadas con su inicial antes de que llegue la foto.
    const avatar = resultsOf(root).querySelector('.artist-result__avatar');
    expect(avatar).not.toBeNull();
    expect(avatar.textContent).toBe('R');
    expect(findArtistImage).toHaveBeenCalledTimes(1);
    expect(findArtistImage).toHaveBeenCalledWith('mbid-1', {
      signal: expect.any(AbortSignal),
    });

    pendingPhoto.resolve(IMAGE_URL);
    await vi.advanceTimersByTimeAsync(0);

    const photo = avatar.querySelector('img.artist-result__photo');
    expect(photo).not.toBeNull();
    expect(photo.getAttribute('src')).toBe(IMAGE_URL);
    photo.dispatchEvent(new Event('load'));
    expect(photo.classList.contains('artist-result__photo--loaded')).toBe(true);
  });

  it('una nueva búsqueda aborta las fotos de los resultados anteriores', async () => {
    vi.useFakeTimers();
    const firstPhoto = deferred();
    const searchArtists = vi
      .fn()
      .mockResolvedValueOnce([makeArtist({ mbid: 'viejo', name: 'Viejo' })])
      .mockResolvedValueOnce([makeArtist({ mbid: 'nuevo', name: 'Nuevo' })]);
    const findArtistImage = vi.fn().mockReturnValueOnce(firstPhoto.promise).mockResolvedValue(null);
    const root = mount(renderHomeView({ catalog: { searchArtists, findArtistImage } }));

    typeIn(root, 'viejo');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const firstSignal = findArtistImage.mock.calls[0][1].signal;
    expect(firstSignal.aborted).toBe(false);

    typeIn(root, 'nuevo');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    expect(firstSignal.aborted).toBe(true);
    expect(resultsOf(root).querySelector('.artist-result__name').textContent).toBe('Nuevo');

    // Aunque la foto antigua resuelva tarde, no debe pintarse en ninguna tarjeta.
    firstPhoto.resolve(IMAGE_URL);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).querySelector('.artist-result__photo')).toBeNull();
  });

  it('limpiar el campo (onReset) cancela las fotos pendientes', async () => {
    vi.useFakeTimers();
    const pendingPhoto = deferred();
    const searchArtists = vi.fn().mockResolvedValueOnce([makeArtist()]);
    const findArtistImage = vi.fn().mockReturnValueOnce(pendingPhoto.promise);
    const root = mount(renderHomeView({ catalog: { searchArtists, findArtistImage } }));

    typeIn(root, 'Radiohead');
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const photoSignal = findArtistImage.mock.calls[0][1].signal;
    expect(photoSignal.aborted).toBe(false);

    typeIn(root, '');

    expect(photoSignal.aborted).toBe(true);
    expect(resultsOf(root).childElementCount).toBe(0);

    pendingPhoto.resolve(IMAGE_URL);
    await vi.advanceTimersByTimeAsync(0);
    expect(resultsOf(root).childElementCount).toBe(0);
  });
});
