// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NotFoundError } from '@/domain/errors.js';
import { renderAlbumView } from '@/views/album-view.js';

const ALBUM_MBID = 'c0a1b2c3-4d5e-4f60-8a7b-000000000001';

/** Pista de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeTrack = (overrides = {}) => ({
  position: 1,
  discNumber: 1,
  title: 'Airbag',
  durationSeconds: 284,
  ...overrides,
});

/** Álbum de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeAlbum = (overrides = {}) => ({
  mbid: ALBUM_MBID,
  title: 'OK Computer',
  artist: { mbid: 'a74b1b7f-71a5-4011-9441-d0b5e4122711', name: 'Radiohead' },
  releaseDate: '1997-05-21',
  type: 'Album',
  label: 'Parlophone',
  coverUrl: `https://coverartarchive.org/release-group/${ALBUM_MBID}/front-1200`,
  tracks: [
    makeTrack({ position: 1, title: 'Airbag', durationSeconds: 284 }),
    makeTrack({ position: 2, title: 'Paranoid Android', durationSeconds: 387 }),
  ],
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

/** Texto de un nodo interno (o `null` si no existe). */
const textOf = (node, selector) => node.querySelector(selector)?.textContent ?? null;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('renderAlbumView › carga inicial y éxito', () => {
  it('muestra el estado de carga y llama al catálogo con el MBID recortado y un signal', () => {
    const pending = deferred();
    const getAlbumDetail = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderAlbumView({ mbid: ' mbid-1 ', catalog: { getAlbumDetail } }));

    expect(root).toBeInstanceOf(HTMLElement);
    expect(root.tagName).toBe('SECTION');
    expect(root.classList.contains('view')).toBe(true);
    expect(root.classList.contains('view--album')).toBe(true);
    expect(root.getAttribute('aria-labelledby')).toBe('album-title');

    const loading = root.querySelector('.loading-state');
    expect(loading).not.toBeNull();
    expect(loading.getAttribute('role')).toBe('status');
    expect(loading.querySelector('.loading-state__message').textContent).toBe('Cargando álbum…');

    expect(getAlbumDetail).toHaveBeenCalledTimes(1);
    expect(getAlbumDetail).toHaveBeenCalledWith('mbid-1', {
      signal: expect.any(AbortSignal),
    });

    expect(root.querySelector('.album-detail')).toBeNull();
    expect(root.querySelector('.track-list')).toBeNull();
  });

  it('pinta la cabecera del álbum y el tracklist al resolver el detalle', async () => {
    const pending = deferred();
    const getAlbumDetail = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));

    pending.resolve(makeAlbum());
    await flushMicrotasks();

    expect(root.querySelector('.loading-state')).toBeNull();

    const header = root.querySelector('header.album-detail');
    expect(header).not.toBeNull();
    expect(textOf(root, 'h1#album-title')).toBe('OK Computer');
    expect(textOf(root, '.album-detail__artist')).toBe('Radiohead');
    expect(root.querySelector('a.album-detail__artist').getAttribute('href')).toBe(
      '#/artist/a74b1b7f-71a5-4011-9441-d0b5e4122711',
    );
    expect(textOf(root, '.album-detail__meta')).toBe(
      '21 may 1997 · Álbum · 2 pistas · 11 min · Parlophone',
    );
    expect(root.querySelector('.album-detail__cover').getAttribute('src')).toBe(
      `https://coverartarchive.org/release-group/${ALBUM_MBID}/front-1200`,
    );

    const back = root.querySelector('nav.album-back');
    expect(back).not.toBeNull();
    expect(back.getAttribute('aria-label')).toBe('Volver');
    expect(back.children).toHaveLength(1);
    const backLink = back.querySelector('a.album-back__link');
    expect(backLink).not.toBeNull();
    expect(backLink.textContent).toBe('← Volver a Radiohead');
    expect(backLink.getAttribute('href')).toBe('#/artist/a74b1b7f-71a5-4011-9441-d0b5e4122711');
    expect(root.firstElementChild).toBe(back);

    const trackList = root.querySelector('section.track-list');
    expect(trackList).not.toBeNull();
    expect(textOf(trackList, 'h2#track-list-title')).toBe('Pistas');
    expect(trackList.querySelectorAll('.track-list__item')).toHaveLength(2);
    expect(
      [...trackList.querySelectorAll('.track-list__name')].map((node) => node.textContent),
    ).toStrictEqual(['Airbag', 'Paranoid Android']);
    expect(
      [...trackList.querySelectorAll('.track-list__duration')].map((node) => node.textContent),
    ).toStrictEqual(['4:44', '6:27']);
    expect(getAlbumDetail).toHaveBeenCalledTimes(1);
  });
});

describe('renderAlbumView › vacío, error y entradas límite', () => {
  it('muestra la cabecera y el estado vacío del tracklist si el álbum no tiene pistas', async () => {
    const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum({ tracks: [] }));
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));
    await flushMicrotasks();

    expect(textOf(root, 'h1#album-title')).toBe('OK Computer');
    const empty = root.querySelector('.track-list .empty-state');
    expect(empty).not.toBeNull();
    expect(empty.getAttribute('role')).toBe('status');
    expect(empty.querySelector('.empty-state__title').textContent).toBe('Sin pistas');
    expect(empty.querySelector('.empty-state__description').textContent).toBe(
      'Este álbum no tiene pistas registradas.',
    );
    expect(root.querySelector('.track-list__disc')).toBeNull();
  });

  it('muestra el error y el botón Reintentar vuelve a cargar con un signal nuevo', async () => {
    const error = new ApiError('La API respondió 503', { status: 503 });
    const pending = deferred();
    const getAlbumDetail = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockReturnValueOnce(pending.promise);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));
    await flushMicrotasks();

    const alert = root.querySelector('.error-message');
    expect(alert).not.toBeNull();
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.querySelector('.error-message__title').textContent).toBe('Servicio no disponible');
    expect(root.querySelector('.album-detail')).toBeNull();
    expect(root.querySelector('.track-list')).toBeNull();

    const firstSignal = getAlbumDetail.mock.calls[0][1].signal;
    expect(firstSignal.aborted).toBe(false);

    const retry = alert.querySelector('.error-message__retry');
    expect(retry).not.toBeNull();
    retry.click();

    expect(root.querySelector('.loading-state')).not.toBeNull();
    expect(root.querySelector('.error-message')).toBeNull();
    expect(getAlbumDetail).toHaveBeenCalledTimes(2);
    expect(getAlbumDetail).toHaveBeenLastCalledWith(ALBUM_MBID, {
      signal: expect.any(AbortSignal),
    });

    const secondSignal = getAlbumDetail.mock.calls[1][1].signal;
    expect(secondSignal).not.toBe(firstSignal);
    expect(secondSignal.aborted).toBe(false);

    pending.resolve(makeAlbum());
    await flushMicrotasks();

    expect(root.querySelector('.loading-state')).toBeNull();
    expect(root.querySelector('.error-message')).toBeNull();
    expect(root.querySelector('header.album-detail')).not.toBeNull();
    expect(root.querySelector('section.track-list')).not.toBeNull();
  });

  it.each([
    ['ApiError 404', new ApiError('No encontrado', { status: 404 })],
    ['NotFoundError', new NotFoundError('Álbum no encontrado')],
  ])('muestra el error sin botón Reintentar con %s', async (_caso, error) => {
    const getAlbumDetail = vi.fn().mockRejectedValueOnce(error);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));
    await flushMicrotasks();

    const alert = root.querySelector('.error-message');
    expect(alert).not.toBeNull();
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.querySelector('.error-message__title').textContent).toBe('No encontrado');
    expect(alert.querySelector('.error-message__retry')).toBeNull();
    expect(root.querySelector('.album-detail')).toBeNull();
  });

  it('muestra "Álbum no encontrado" sin llamar al catálogo si el MBID falta o está en blanco', () => {
    for (const params of [{}, { mbid: '' }, { mbid: '   ' }]) {
      document.body.innerHTML = '';
      const getAlbumDetail = vi.fn();
      const root = mount(renderAlbumView({ ...params, catalog: { getAlbumDetail } }));

      expect(root.classList.contains('view--album')).toBe(true);
      expect(root.querySelector('.loading-state')).toBeNull();

      const empty = root.querySelector('.empty-state');
      expect(empty).not.toBeNull();
      expect(empty.getAttribute('role')).toBe('status');
      expect(empty.querySelector('.empty-state__title').textContent).toBe('Álbum no encontrado');
      expect(empty.querySelector('.empty-state__description').textContent).toContain(
        'identificador',
      );
      expect(getAlbumDetail).not.toHaveBeenCalled();
    }
  });

  it('tolera respuestas nulas, array o primitivas sin lanzar y pinta los estados tolerantes', async () => {
    for (const data of [null, [], 'texto', 42]) {
      document.body.innerHTML = '';
      const getAlbumDetail = vi.fn().mockResolvedValueOnce(data);
      const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));
      await flushMicrotasks();

      expect(textOf(root, 'h1#album-title')).toBe('Sin título');
      expect(textOf(root, '.album-detail__artist')).toBe('Artista desconocido');
      expect(textOf(root, '.album-detail__meta')).toBe('Fecha desconocida');
      expect(textOf(root, '.track-list .empty-state__title')).toBe('Sin pistas');
      expect(root.querySelector('.album-back__link').textContent).toBe('← Volver al inicio');
      expect(root.querySelector('.album-back__link').getAttribute('href')).toBe('#/');
    }
  });
});

describe('renderAlbumView › cancelación y desmontaje', () => {
  it('ignora la respuesta si la vista se desmonta antes de resolver', async () => {
    const pending = deferred();
    const getAlbumDetail = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));
    expect(root.querySelector('.loading-state')).not.toBeNull();

    root.remove();
    pending.resolve(makeAlbum());
    await flushMicrotasks();

    expect(root.isConnected).toBe(false);
    expect(root.querySelector('.album-detail')).toBeNull();
    expect(root.querySelector('.track-list')).toBeNull();
    expect(root.querySelector('.loading-state')).not.toBeNull();
  });

  it('ignora el error si la vista se desmonta antes de rechazar', async () => {
    const pending = deferred();
    const getAlbumDetail = vi.fn().mockReturnValueOnce(pending.promise);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));

    root.remove();
    pending.reject(new ApiError('La API respondió 503', { status: 503 }));
    await flushMicrotasks();

    expect(root.querySelector('.error-message')).toBeNull();
    expect(root.querySelector('.loading-state')).not.toBeNull();
  });

  it('ignora un AbortError sin mostrar el mensaje de error', async () => {
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';
    const getAlbumDetail = vi.fn().mockRejectedValueOnce(abortError);
    const root = mount(renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail } }));

    await flushMicrotasks();

    expect(getAlbumDetail).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.error-message')).toBeNull();
    expect(root.querySelector('.album-detail')).toBeNull();
    expect(root.querySelector('.loading-state')).not.toBeNull();
  });
});

describe('renderAlbumView › previews', () => {
  it('muestra el detalle y luego sustituye solo el track-list al llegar las previews', async () => {
    const previewsDeferred = deferred();
    const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum());
    const findPreviews = vi.fn().mockReturnValueOnce(previewsDeferred.promise);
    const root = mount(
      renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail, findPreviews } }),
    );
    await flushMicrotasks();

    const header = root.querySelector('header.album-detail');
    const initialTrackList = root.querySelector('section.track-list');
    expect(header).not.toBeNull();
    expect(initialTrackList).not.toBeNull();
    expect(initialTrackList.querySelector('.track-list__preview')).toBeNull();
    expect(findPreviews).toHaveBeenCalledTimes(1);
    expect(findPreviews).toHaveBeenCalledWith(
      { artistName: 'Radiohead', albumTitle: 'OK Computer' },
      { signal: expect.any(AbortSignal) },
    );

    previewsDeferred.resolve(
      new Map([
        [
          'airbag',
          {
            previewUrl: 'https://audio.example/airbag.m4a',
            storeUrl: 'https://music.apple.com/es/album/1?i=1',
          },
        ],
      ]),
    );
    await flushMicrotasks();

    expect(root.querySelector('header.album-detail')).toBe(header);
    const updatedTrackList = root.querySelector('section.track-list');
    expect(updatedTrackList).not.toBe(initialTrackList);
    const buttons = updatedTrackList.querySelectorAll('.track-list__preview');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Reproducir preview de Airbag');
    expect(updatedTrackList.querySelector('.track-list__store').getAttribute('href')).toBe(
      'https://music.apple.com/es/album/1?i=1',
    );
    expect(findPreviews).toHaveBeenCalledTimes(1);
  });

  it('ignora los fallos de findPreviews sin mostrar error ni tocar el track-list', async () => {
    const failures = [
      new ApiError('La API respondió 429', { status: 429 }),
      new DOMException('The operation was aborted.', 'AbortError'),
    ];

    for (const error of failures) {
      document.body.innerHTML = '';
      const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum());
      const findPreviews = vi.fn().mockRejectedValueOnce(error);
      const root = mount(
        renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail, findPreviews } }),
      );
      await flushMicrotasks();

      expect(findPreviews).toHaveBeenCalledTimes(1);
      expect(root.querySelector('.error-message')).toBeNull();
      expect(root.querySelector('header.album-detail')).not.toBeNull();
      expect(root.querySelector('section.track-list')).not.toBeNull();
      expect(root.querySelector('.track-list__preview')).toBeNull();
      expect(root.querySelectorAll('.track-list__name')).toHaveLength(2);
    }
  });

  it('no pide previews si el álbum no tiene pistas', async () => {
    const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum({ tracks: [] }));
    const findPreviews = vi.fn();
    const root = mount(
      renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail, findPreviews } }),
    );
    await flushMicrotasks();

    expect(findPreviews).not.toHaveBeenCalled();
    expect(root.querySelector('header.album-detail')).not.toBeNull();
    expect(textOf(root, '.track-list .empty-state__title')).toBe('Sin pistas');
  });

  it('no reemplaza el track-list si findPreviews devuelve un Map vacío', async () => {
    const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum());
    const findPreviews = vi.fn().mockResolvedValueOnce(new Map());
    const root = mount(
      renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail, findPreviews } }),
    );
    await flushMicrotasks();

    const trackList = root.querySelector('section.track-list');
    expect(findPreviews).toHaveBeenCalledTimes(1);
    expect(root.querySelector('section.track-list')).toBe(trackList);
    expect(root.querySelector('.track-list__preview')).toBeNull();
    expect(root.querySelector('.error-message')).toBeNull();
  });

  it('ignora las previews que llegan después de desmontar la vista', async () => {
    const previewsDeferred = deferred();
    const getAlbumDetail = vi.fn().mockResolvedValueOnce(makeAlbum());
    const findPreviews = vi.fn().mockReturnValueOnce(previewsDeferred.promise);
    const root = mount(
      renderAlbumView({ mbid: ALBUM_MBID, catalog: { getAlbumDetail, findPreviews } }),
    );
    await flushMicrotasks();

    const trackList = root.querySelector('section.track-list');
    root.remove();
    previewsDeferred.resolve(
      new Map([
        ['airbag', { previewUrl: 'https://audio.example/airbag.m4a', storeUrl: 'https://s/1' }],
      ]),
    );
    await flushMicrotasks();

    expect(root.isConnected).toBe(false);
    expect(root.querySelector('section.track-list')).toBe(trackList);
    expect(root.querySelector('.track-list__preview')).toBeNull();
  });
});
