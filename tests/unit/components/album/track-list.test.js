// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderTrackList } from '@/components/album/track-list.js';

/** Pista de dominio de ejemplo; `overrides` añade o sustituye campos. */
const makeTrack = (overrides = {}) => ({
  position: 1,
  discNumber: 1,
  title: 'Airbag',
  durationSeconds: 284,
  ...overrides,
});

/** Textos de todos los nodos que casan con el selector, en orden. */
const textsOf = (node, selector) =>
  [...node.querySelectorAll(selector)].map((element) => element.textContent);

/** Mock de `HTMLAudioElement` para probar la reproducción de previews. */
class FakeAudio {
  static instances = [];

  constructor(src) {
    this.src = src;
    this.currentTime = 0;
    this.pause = vi.fn();
    this.play = vi.fn().mockResolvedValue(undefined);
    this.listeners = {};
    FakeAudio.instances.push(this);
  }

  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeAudio.instances = [];
});

describe('renderTrackList', () => {
  it('devuelve section.track-list con h2#track-list-title y la lista de un solo disco sin encabezado', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: 'Airbag', durationSeconds: 284 }),
        makeTrack({ position: 2, title: 'Paranoid Android', durationSeconds: 387 }),
      ],
    });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('track-list')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('track-list-title');

    const heading = node.querySelector('h2');
    expect(heading).not.toBeNull();
    expect(heading.id).toBe('track-list-title');
    expect(heading.classList.contains('track-list__title')).toBe(true);
    expect(heading.textContent).toBe('Pistas');

    expect(node.querySelectorAll('.track-list__disc')).toHaveLength(1);
    expect(node.querySelector('.track-list__disc-title')).toBeNull();

    const header = node.querySelector('.track-list__header');
    expect(header).not.toBeNull();
    expect(header.getAttribute('aria-hidden')).toBe('true');
    expect([...header.children].map((child) => child.textContent)).toStrictEqual([
      '#',
      'Título',
      'Duración',
    ]);
    expect(header.nextElementSibling.matches('ol.track-list__items')).toBe(true);

    const list = node.querySelector('ol.track-list__items');
    expect(list).not.toBeNull();
    expect(list.children).toHaveLength(2);
    expect([...list.children].every((item) => item.tagName === 'LI')).toBe(true);

    const positions = [...node.querySelectorAll('.track-list__position')];
    expect(positions.map((position) => position.textContent)).toStrictEqual(['1', '2']);
    expect(positions.every((position) => position.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    expect(textsOf(node, '.track-list__name')).toStrictEqual(['Airbag', 'Paranoid Android']);
    expect(textsOf(node, '.track-list__duration')).toStrictEqual(['4:44', '6:27']);
  });

  it('agrupa varios discos con un ol por disco y encabezados «Disco N»', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, discNumber: 1, title: 'Airbag', durationSeconds: 284 }),
        makeTrack({ position: 2, discNumber: 1, title: 'Paranoid Android', durationSeconds: 387 }),
        makeTrack({
          position: 1,
          discNumber: 2,
          title: 'Exit Music (For a Film)',
          durationSeconds: 264,
        }),
        makeTrack({ position: 2, discNumber: 2, title: 'Let Down', durationSeconds: null }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(discs).toHaveLength(2);
    expect(discs.map((disc) => disc.querySelector('h3').textContent)).toStrictEqual([
      'Disco 1',
      'Disco 2',
    ]);
    expect(discs.map((disc) => disc.querySelectorAll('ol.track-list__items').length)).toStrictEqual(
      [1, 1],
    );
    expect(discs.map((disc) => disc.querySelectorAll('.track-list__item').length)).toStrictEqual([
      2, 2,
    ]);
    expect(discs.map((disc) => disc.querySelectorAll('.track-list__header').length)).toStrictEqual([
      1, 1,
    ]);
    expect(
      discs.every((disc) =>
        disc
          .querySelector('.track-list__header')
          .previousElementSibling.matches('h3.track-list__disc-title'),
      ),
    ).toBe(true);
    expect(textsOf(discs[0], '.track-list__name')).toStrictEqual(['Airbag', 'Paranoid Android']);
    expect(textsOf(discs[1], '.track-list__name')).toStrictEqual([
      'Exit Music (For a Film)',
      'Let Down',
    ]);
    expect(textsOf(discs[1], '.track-list__duration')).toStrictEqual(['4:24', '—']);
  });

  it('usa el índice dentro de cada disco como fallback de posición', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 5, discNumber: 1, title: 'D1' }),
        makeTrack({ position: undefined, discNumber: 2, title: 'D2 sin posición' }),
        makeTrack({ position: '', discNumber: 2, title: 'D2 posición vacía' }),
        makeTrack({ position: '3.9', discNumber: 2, title: 'D2 decimal' }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(textsOf(discs[0], '.track-list__position')).toStrictEqual(['5']);
    expect(textsOf(discs[1], '.track-list__position')).toStrictEqual(['1', '2', '3']);
  });

  it('normaliza discNumber inválido a 1 y trunca decimales o cadenas numéricas', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ discNumber: 0, title: 'Cero' }),
        makeTrack({ discNumber: '2.9', title: 'Dos' }),
        makeTrack({ discNumber: null, title: 'Null' }),
        makeTrack({ discNumber: 'abc', title: 'Texto' }),
        makeTrack({ discNumber: 2.9, title: 'Otro dos' }),
      ],
    });

    const discs = [...node.querySelectorAll('.track-list__disc')];
    expect(discs.map((disc) => disc.querySelector('h3').textContent)).toStrictEqual([
      'Disco 1',
      'Disco 2',
    ]);
    expect(textsOf(discs[0], '.track-list__name')).toStrictEqual(['Cero', 'Null', 'Texto']);
    expect(textsOf(discs[1], '.track-list__name')).toStrictEqual(['Dos', 'Otro dos']);
  });

  it('formatea las duraciones con formatDuration y muestra «—» si no se conocen', () => {
    const node = renderTrackList({
      tracks: [0, 284, null, undefined, -5, 'abc'].map((durationSeconds, index) =>
        makeTrack({ position: index + 1, durationSeconds }),
      ),
    });

    expect(textsOf(node, '.track-list__duration')).toStrictEqual([
      '0:00',
      '4:44',
      '—',
      '—',
      '—',
      '—',
    ]);
  });

  it('muestra el estado vacío con tracks vacío, ausente o no-array', () => {
    for (const options of [{ tracks: [] }, {}, { tracks: null }, { tracks: 'abc' }]) {
      const node = renderTrackList(options);

      expect(node.querySelector('h2#track-list-title').textContent).toBe('Pistas');
      const empty = node.querySelector('.empty-state');
      expect(empty).not.toBeNull();
      expect(empty.getAttribute('role')).toBe('status');
      expect(empty.querySelector('.empty-state__title').textContent).toBe('Sin pistas');
      expect(empty.querySelector('.empty-state__description').textContent).toBe(
        'Este álbum no tiene pistas registradas.',
      );
      expect(node.querySelector('.track-list__disc')).toBeNull();
      expect(node.querySelector('ol')).toBeNull();
    }

    expect(renderTrackList().querySelector('.empty-state')).not.toBeNull();
  });

  it('filtra entradas inválidas y completa pistas incompletas con fallbacks', () => {
    const node = renderTrackList({
      tracks: [null, 'texto', [], { title: '   ', durationSeconds: null }],
    });

    expect(node.querySelectorAll('.track-list__item')).toHaveLength(1);
    expect(textsOf(node, '.track-list__position')).toStrictEqual(['1']);
    expect(textsOf(node, '.track-list__name')).toStrictEqual(['Sin título']);
    expect(textsOf(node, '.track-list__duration')).toStrictEqual(['—']);

    const onlyInvalid = renderTrackList({ tracks: [null, 'x', 42, []] });
    expect(onlyInvalid.querySelectorAll('.track-list__item')).toHaveLength(0);
    expect(onlyInvalid.querySelector('.empty-state__title').textContent).toBe('Sin pistas');
  });

  it('inserta los títulos de pista como texto y no como HTML', () => {
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: '<b>Airbag</b>' }),
        makeTrack({ position: 2, title: '<script>alert(1)</script>' }),
      ],
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textsOf(node, '.track-list__name')).toStrictEqual([
      '<b>Airbag</b>',
      '<script>alert(1)</script>',
    ]);
  });
});

describe('renderTrackList › previews', () => {
  it('pinta botón de preview y enlace a Apple Music solo en las pistas con preview', () => {
    const previews = new Map([
      [
        'airbag',
        {
          previewUrl: 'https://audio.example/airbag.m4a',
          storeUrl: 'https://music.apple.com/es/album/1?i=1',
        },
      ],
    ]);
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: 'Airbag' }),
        makeTrack({ position: 2, title: 'Sin preview' }),
      ],
      previews,
    });

    const [withPreview, withoutPreview] = [...node.querySelectorAll('.track-list__item')];

    const button = withPreview.querySelector('.track-list__preview');
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Reproducir preview de Airbag');
    expect(button.textContent).toBe('▶');

    const store = withPreview.querySelector('.track-list__store');
    expect(store).not.toBeNull();
    expect(store.tagName).toBe('A');
    expect(store.getAttribute('href')).toBe('https://music.apple.com/es/album/1?i=1');
    expect(store.getAttribute('target')).toBe('_blank');
    expect(store.getAttribute('rel')).toBe('noopener noreferrer');
    expect(store.getAttribute('aria-label')).toBe('Abrir Airbag en Apple Music');
    expect(store.textContent).toBe('Apple Music');
    expect(withPreview.querySelector('.track-list__actions')).not.toBeNull();

    expect(withoutPreview.querySelector('.track-list__actions')).toBeNull();
    expect(withoutPreview.querySelector('.track-list__preview')).toBeNull();
    expect(withoutPreview.querySelector('.track-list__store')).toBeNull();
  });

  it('busca el preview con el título normalizado y usa el título visible en los aria-label', () => {
    const previews = new Map([
      [
        'cancion demo',
        { previewUrl: 'https://audio.example/cancion.m4a', storeUrl: 'https://s/1' },
      ],
    ]);
    const node = renderTrackList({
      tracks: [makeTrack({ title: '  Canción (Demo)  ' })],
      previews,
    });

    expect(textsOf(node, '.track-list__name')).toStrictEqual(['Canción (Demo)']);
    expect(node.querySelector('.track-list__preview').getAttribute('aria-label')).toBe(
      'Reproducir preview de Canción (Demo)',
    );
    expect(node.querySelector('.track-list__store').getAttribute('aria-label')).toBe(
      'Abrir Canción (Demo) en Apple Music',
    );
  });

  it('alterna reproducir y pausar el mismo botón con un solo Audio', () => {
    vi.stubGlobal('Audio', FakeAudio);
    const previews = new Map([
      ['airbag', { previewUrl: 'https://audio.example/airbag.m4a', storeUrl: 'https://s/1' }],
    ]);
    const node = renderTrackList({ tracks: [makeTrack()], previews });
    const button = node.querySelector('.track-list__preview');

    button.click();

    expect(FakeAudio.instances).toHaveLength(1);
    const audio = FakeAudio.instances[0];
    expect(audio.src).toBe('https://audio.example/airbag.m4a');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe('⏸');
    expect(button.getAttribute('aria-label')).toBe('Pausar preview de Airbag');

    button.click();

    expect(FakeAudio.instances).toHaveLength(1);
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(0);
    expect(button.textContent).toBe('▶');
    expect(button.getAttribute('aria-label')).toBe('Reproducir preview de Airbag');
  });

  it('solo suena un preview a la vez y el evento ended restaura el estado', () => {
    vi.stubGlobal('Audio', FakeAudio);
    const previews = new Map([
      ['a', { previewUrl: 'https://audio.example/a.m4a', storeUrl: 'https://s/a' }],
      ['b', { previewUrl: 'https://audio.example/b.m4a', storeUrl: 'https://s/b' }],
    ]);
    const node = renderTrackList({
      tracks: [makeTrack({ position: 1, title: 'A' }), makeTrack({ position: 2, title: 'B' })],
      previews,
    });
    const [buttonA, buttonB] = [...node.querySelectorAll('.track-list__preview')];

    buttonA.click();
    buttonB.click();

    expect(FakeAudio.instances).toHaveLength(2);
    const [audioA, audioB] = FakeAudio.instances;
    expect(audioA.pause).toHaveBeenCalledTimes(1);
    expect(audioA.currentTime).toBe(0);
    expect(audioB.play).toHaveBeenCalledTimes(1);
    expect(buttonA.textContent).toBe('▶');
    expect(buttonA.getAttribute('aria-label')).toBe('Reproducir preview de A');
    expect(buttonB.textContent).toBe('⏸');

    audioB.listeners.ended();

    expect(audioB.pause).toHaveBeenCalledTimes(1);
    expect(audioB.currentTime).toBe(0);
    expect(buttonB.textContent).toBe('▶');
    expect(buttonB.getAttribute('aria-label')).toBe('Reproducir preview de B');
    expect(buttonA.textContent).toBe('▶');
  });

  it('tolera previews con solo previewUrl, solo storeUrl o sin datos', () => {
    const previews = new Map([
      ['solo preview', { previewUrl: 'https://p/1', storeUrl: '   ' }],
      ['solo tienda', { previewUrl: '', storeUrl: 'https://s/2' }],
      ['vacio', { previewUrl: '   ', storeUrl: '' }],
    ]);
    const node = renderTrackList({
      tracks: [
        makeTrack({ position: 1, title: 'Solo preview' }),
        makeTrack({ position: 2, title: 'Solo tienda' }),
        makeTrack({ position: 3, title: 'Vacío' }),
      ],
      previews,
    });

    const items = [...node.querySelectorAll('.track-list__item')];
    expect(items[0].querySelector('.track-list__preview')).not.toBeNull();
    expect(items[0].querySelector('.track-list__store')).toBeNull();
    expect(items[1].querySelector('.track-list__preview')).toBeNull();
    expect(items[1].querySelector('.track-list__store')).not.toBeNull();
    expect(items[2].querySelector('.track-list__actions')).toBeNull();
  });

  it('restaura el botón si play() se rechaza', async () => {
    class RejectingAudio extends FakeAudio {
      constructor(src) {
        super(src);
        this.play = vi.fn().mockRejectedValue(new Error('No se pudo reproducir'));
      }
    }
    vi.stubGlobal('Audio', RejectingAudio);
    const previews = new Map([
      ['airbag', { previewUrl: 'https://audio.example/airbag.m4a', storeUrl: 'https://s/1' }],
    ]);
    const node = renderTrackList({ tracks: [makeTrack()], previews });
    const button = node.querySelector('.track-list__preview');

    button.click();
    expect(button.textContent).toBe('⏸');

    await Promise.resolve();
    await Promise.resolve();

    expect(button.textContent).toBe('▶');
    expect(button.getAttribute('aria-label')).toBe('Reproducir preview de Airbag');
    expect(RejectingAudio.instances[0].pause).toHaveBeenCalledTimes(1);
    expect(RejectingAudio.instances[0].currentTime).toBe(0);
  });
});
