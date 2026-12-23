// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderArtistView } from '@/views/artist-view.js';

const ARTIST_MBID = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';

/** Artista de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeArtist = (overrides = {}) => ({
  mbid: ARTIST_MBID,
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: null,
  lifeSpan: { begin: '1985', end: null, ended: false },
  imageUrl: null,
  ...overrides,
});

/** Release group de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeReleaseGroup = (overrides = {}) => ({
  mbid: 'rg-1',
  title: 'OK Computer',
  firstReleaseDate: '1997-05-21',
  category: 'studio',
  coverUrl: 'https://coverartarchive.org/release-group/rg-1/front-500',
  ...overrides,
});

/** Secciones de ejemplo en el orden de `groupByCategory`. */
const makeSections = () => [
  {
    key: 'studio',
    label: 'Álbumes de estudio',
    items: [
      makeReleaseGroup({
        mbid: 'rg-2',
        title: 'Kid A',
        firstReleaseDate: '2000-10-02',
        coverUrl: 'https://coverartarchive.org/release-group/rg-2/front-500',
      }),
      makeReleaseGroup({ mbid: 'rg-1', title: 'OK Computer', firstReleaseDate: '1997-05-21' }),
    ],
  },
  {
    key: 'ep',
    label: 'EP',
    items: [
      makeReleaseGroup({
        mbid: 'rg-3',
        title: 'Airbag / How Am I Driving?',
        firstReleaseDate: '1998-04-21',
        category: 'ep',
        coverUrl: 'https://coverartarchive.org/release-group/rg-3/front-500',
      }),
    ],
  },
];

/** Respuesta de ejemplo de `catalog.getArtistDiscography`. */
const makeDiscography = (overrides = {}) => ({
  artist: makeArtist(),
  sections: makeSections(),
  ...overrides,
});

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

/** Monta la vista en document.body (necesario para que `root.isConnected` sea true). */
function mount(view) {
  document.body.append(view);
  return view;
}

/** Deja correr las microtareas de la carga simulada. */
async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
}

/** Dispara un `keydown` como haría el usuario sobre la pestaña enfocada. */
function pressKey(target, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('renderArtistView › carga inicial y éxito', () => {
  it('muestra el estado de carga y llama al catálogo con el MBID recortado y un signal', () => {
    const pending = deferred();
    const getArtistDiscography = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderArtistView({ mbid: ' mbid-1 ', catalog: { getArtistDiscography } }));

    expect(root).toBeInstanceOf(HTMLElement);
    expect(root.tagName).toBe('SECTION');
    expect(root.classList.contains('view')).toBe(true);
    expect(root.classList.contains('view--artist')).toBe(true);
    expect(root.getAttribute('aria-labelledby')).toBe('artist-title');

    const loading = root.querySelector('.loading-state');
    expect(loading).not.toBeNull();
    expect(loading.getAttribute('role')).toBe('status');
    expect(loading.querySelector('.loading-state__message').textContent).toBe(
      'Cargando discografía…',
    );

    expect(getArtistDiscography).toHaveBeenCalledTimes(1);
    expect(getArtistDiscography).toHaveBeenCalledWith('mbid-1', {
      signal: expect.any(AbortSignal),
    });

    expect(root.querySelector('.artist-header')).toBeNull();
    expect(root.querySelector('.album-filters')).toBeNull();
    expect(root.querySelector('#album-panel')).toBeNull();
  });

  it('pinta cabecera, filtros y rejilla de la primera sección al resolver la discografía', async () => {
    const pending = deferred();
    const getArtistDiscography = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderArtistView({ mbid: ARTIST_MBID, catalog: { getArtistDiscography } }));

    pending.resolve(makeDiscography());
    await flushMicrotasks();

    expect(root.querySelector('.loading-state')).toBeNull();

    expect(root.querySelector('h1#artist-title').textContent).toBe('Radiohead');
    expect(root.querySelector('.artist-header__meta').textContent).toBe(
      'Grupo · Reino Unido · 1985–presente',
    );
    expect(root.querySelector('.artist-header__summary').textContent).toBe('2 álbumes · 1 EP');

    const tabs = [...root.querySelectorAll('.album-filters [role="tab"]')];
    expect(tabs.map((tab) => tab.querySelector('.album-filters__label').textContent)).toStrictEqual(
      ['Álbumes de estudio', 'EP'],
    );
    expect(tabs.map((tab) => tab.querySelector('.album-filters__count').textContent)).toStrictEqual(
      ['2', '1'],
    );
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-controls')).toBe('album-panel');

    const panel = root.querySelector('#album-panel');
    expect(panel).not.toBeNull();
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe('album-tab-studio');
    expect(panel.querySelector('.album-grid')).not.toBeNull();

    const cards = [...panel.querySelectorAll('.album-card')];
    expect(cards).toHaveLength(2);
    expect(cards.map((card) => card.querySelector('.album-card__title').textContent)).toStrictEqual(
      ['Kid A', 'OK Computer'],
    );
    expect(cards.map((card) => card.getAttribute('href'))).toStrictEqual([
      '#/album/rg-2',
      '#/album/rg-1',
    ]);
    expect(cards.map((card) => card.querySelector('.album-card__year').textContent)).toStrictEqual([
      '2000',
      '1997',
    ]);
    expect(cards[0].querySelector('img').getAttribute('src')).toBe(
      'https://coverartarchive.org/release-group/rg-2/front-500',
    );

    expect(getArtistDiscography).toHaveBeenCalledTimes(1);
  });
});

describe('renderArtistView › filtros y panel', () => {
  it('al cambiar de pestaña actualiza solo la rejilla del panel y no vuelve a llamar al catálogo', async () => {
    const getArtistDiscography = vi.fn().mockResolvedValueOnce(makeDiscography());
    const root = mount(renderArtistView({ mbid: ARTIST_MBID, catalog: { getArtistDiscography } }));
    await flushMicrotasks();

    const filters = root.querySelector('.album-filters');
    const panel = root.querySelector('#album-panel');
    const tabs = [...filters.querySelectorAll('[role="tab"]')];
    const cardTitles = () =>
      [...panel.querySelectorAll('.album-card__title')].map((node) => node.textContent);
    const cardHrefs = () =>
      [...panel.querySelectorAll('.album-card')].map((card) => card.getAttribute('href'));

    expect(cardTitles()).toStrictEqual(['Kid A', 'OK Computer']);

    tabs[1].click();

    // Cambia la rejilla y el panel, pero los filtros son los mismos nodos.
    expect(cardTitles()).toStrictEqual(['Airbag / How Am I Driving?']);
    expect(cardHrefs()).toStrictEqual(['#/album/rg-3']);
    expect(panel.getAttribute('aria-labelledby')).toBe('album-tab-ep');
    expect(root.querySelector('.album-filters')).toBe(filters);
    expect(root.querySelectorAll('.album-filters')).toHaveLength(1);

    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toStrictEqual(['false', 'true']);
    expect(tabs.map((tab) => tab.getAttribute('tabindex'))).toStrictEqual(['-1', '0']);
    expect(tabs.map((tab) => tab.classList.contains('album-filters__tab--active'))).toStrictEqual([
      false,
      true,
    ]);

    // Volver a la primera pestaña restaura su rejilla.
    tabs[0].click();
    expect(cardTitles()).toStrictEqual(['Kid A', 'OK Computer']);
    expect(panel.getAttribute('aria-labelledby')).toBe('album-tab-studio');
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toStrictEqual(['true', 'false']);

    expect(getArtistDiscography).toHaveBeenCalledTimes(1);
  });

  it('ArrowRight mueve foco y selección y actualiza la rejilla del panel', async () => {
    const getArtistDiscography = vi.fn().mockResolvedValueOnce(makeDiscography());
    const root = mount(renderArtistView({ mbid: ARTIST_MBID, catalog: { getArtistDiscography } }));
    await flushMicrotasks();

    const panel = root.querySelector('#album-panel');
    const tabs = [...root.querySelectorAll('.album-filters [role="tab"]')];

    tabs[0].focus();
    expect(document.activeElement).toBe(tabs[0]);

    const event = pressKey(tabs[0], 'ArrowRight');

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(panel.getAttribute('aria-labelledby')).toBe('album-tab-ep');
    expect(
      [...panel.querySelectorAll('.album-card__title')].map((node) => node.textContent),
    ).toStrictEqual(['Airbag / How Am I Driving?']);
    expect(getArtistDiscography).toHaveBeenCalledTimes(1);
  });
});
