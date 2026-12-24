// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderArtistResults } from '@/components/search/artist-results.js';

/** Promesa que se resuelve manualmente desde el test. */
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

/** Deja correr suficientes microtareas para el carga secuencial de fotos. */
async function flush(times = 8) {
  for (let i = 0; i < times; i += 1) await Promise.resolve();
}

/** Monta el componente en document.body para que los avatares estén conectados. */
function mount(node) {
  document.body.append(node);
  return node;
}

afterEach(() => {
  document.body.innerHTML = '';
});

/** Artista de dominio de ejemplo; `overrides` añade o sustituye campos. */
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

const NO_LIFESPAN = { begin: null, end: null, ended: false };

/** Todas las tarjetas de artista del componente. */
const cardsOf = (node) => [...node.querySelectorAll('.artist-result')];

/** Texto de un nodo interno (o `null` si no existe). */
const textOf = (node, selector) => node.querySelector(selector)?.textContent ?? null;

describe('renderArtistResults › estructura', () => {
  it('devuelve una sección con resumen (h2) y lista de artistas', () => {
    const node = renderArtistResults({
      artists: [makeArtist(), makeArtist({ mbid: 'mbid-2', name: 'Portishead' })],
      query: 'Radiohead',
    });

    expect(node).toBeInstanceOf(HTMLElement);
    expect(node.tagName).toBe('SECTION');
    expect(node.classList.contains('artist-results')).toBe(true);
    expect(node.getAttribute('aria-labelledby')).toBe('artist-results-title');

    const heading = node.querySelector('.artist-results__summary');
    expect(heading).toBeInstanceOf(HTMLHeadingElement);
    expect(heading.tagName).toBe('H2');
    expect(heading.id).toBe('artist-results-title');

    const list = node.querySelector('.artist-results__list');
    expect(list).toBeInstanceOf(HTMLUListElement);
    expect(cardsOf(node)).toHaveLength(2);
    expect(cardsOf(node).every((card) => card.tagName === 'LI')).toBe(true);
  });

  it('el resumen usa singular/plural y añade la consulta cuando existe', () => {
    const one = renderArtistResults({ artists: [makeArtist()], query: 'Radiohead' });
    expect(textOf(one, '.artist-results__summary')).toBe('1 artista para «Radiohead»');

    const three = renderArtistResults({
      artists: [makeArtist(), makeArtist(), makeArtist()],
      query: 'Radiohead',
    });
    expect(textOf(three, '.artist-results__summary')).toBe('3 artistas para «Radiohead»');

    const noQuery = renderArtistResults({ artists: [makeArtist(), makeArtist()] });
    expect(textOf(noQuery, '.artist-results__summary')).toBe('2 artistas');
  });

  it('añade un chevron decorativo al final de cada enlace', () => {
    const node = renderArtistResults({
      artists: [makeArtist(), makeArtist({ mbid: 'mbid-2', name: 'Portishead' })],
      query: 'x',
    });
    const links = [...node.querySelectorAll('.artist-result__link')];
    const chevrons = [...node.querySelectorAll('.artist-result__chevron')];

    expect(chevrons).toHaveLength(2);
    expect(
      chevrons.every(
        (chevron) => chevron.textContent === '›' && chevron.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
    expect(
      links.every((link) => link.lastElementChild.classList.contains('artist-result__chevron')),
    ).toBe(true);
  });

  it('pinta el nombre de cada artista en su tarjeta', () => {
    const node = renderArtistResults({
      artists: [makeArtist(), makeArtist({ mbid: 'mbid-2', name: 'Portishead' })],
      query: 'a',
    });

    expect(cardsOf(node).map((card) => textOf(card, '.artist-result__name'))).toStrictEqual([
      'Radiohead',
      'Portishead',
    ]);
  });
});

describe('renderArtistResults › enlaces, avatar y metadatos', () => {
  it('cada tarjeta enlaza a #/artist/<mbid> con el MBID codificado', () => {
    const node = renderArtistResults({
      artists: [makeArtist(), makeArtist({ mbid: 'mbid/con espacio', name: 'Raro' })],
      query: 'x',
    });

    const links = [...node.querySelectorAll('.artist-result__link')];
    expect(links).toHaveLength(2);
    expect(links[0].tagName).toBe('A');
    expect(links[0].getAttribute('href')).toBe('#/artist/mbid-1');
    expect(links[1].getAttribute('href')).toBe('#/artist/mbid%2Fcon%20espacio');
  });

  it('el avatar muestra el primer carácter Unicode en mayúscula y es decorativo', () => {
    const cases = [
      ['radiohead', 'R'],
      ['Ángela', 'Á'],
      ['🎸 The Band', '🎸'],
      ['', '?'],
      ['   ', '?'],
    ];

    for (const [name, expected] of cases) {
      const node = renderArtistResults({ artists: [makeArtist({ name })] });
      const avatar = node.querySelector('.artist-result__avatar');

      expect(avatar.textContent).toBe(expected);
      expect(avatar.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('la línea de metadatos traduce tipo, país y años de actividad', () => {
    const node = renderArtistResults({
      artists: [
        makeArtist(),
        makeArtist({
          mbid: 'mbid-2',
          name: 'Rosalía',
          type: 'Person',
          country: 'ES',
          lifeSpan: { begin: '1970', end: '2010', ended: true },
        }),
      ],
      query: 'x',
    });

    const metas = [...node.querySelectorAll('.artist-result__meta')].map(
      (meta) => meta.textContent,
    );
    expect(metas).toStrictEqual([
      'Grupo · Reino Unido · 1985–presente',
      'Persona · España · 1970–2010',
    ]);
  });

  it('omite las partes ausentes de los metadatos y no crea la línea si no queda ninguna', () => {
    const node = renderArtistResults({
      artists: [
        makeArtist({
          mbid: 'a',
          name: 'Solo país',
          type: null,
          country: 'US',
          lifeSpan: NO_LIFESPAN,
        }),
        makeArtist({ mbid: 'b', name: 'Mínimo', type: null, country: null, lifeSpan: NO_LIFESPAN }),
        makeArtist({
          mbid: 'c',
          name: 'Tipo raro',
          type: 'Other',
          country: null,
          lifeSpan: NO_LIFESPAN,
        }),
      ],
      query: 'x',
    });

    const [countryOnly, minimal, unknownType] = cardsOf(node);
    expect(textOf(countryOnly, '.artist-result__meta')).toBe('Estados Unidos');
    expect(minimal.querySelector('.artist-result__meta')).toBeNull();
    expect(textOf(minimal, '.artist-result__name')).toBe('Mínimo');
    expect(textOf(unknownType, '.artist-result__meta')).toBe('Other');
  });

  it('traduce los códigos especiales de MusicBrainz y cae al código si el país no es válido', () => {
    const node = renderArtistResults({
      artists: [
        makeArtist({
          mbid: 'a',
          name: 'Mundial',
          type: null,
          country: 'XW',
          lifeSpan: NO_LIFESPAN,
        }),
        makeArtist({ mbid: 'b', name: 'Europa', type: null, country: 'xe', lifeSpan: NO_LIFESPAN }),
        makeArtist({
          mbid: 'c',
          name: 'Inválido',
          type: null,
          country: 'GBR',
          lifeSpan: NO_LIFESPAN,
        }),
      ],
      query: 'x',
    });

    const metas = [...node.querySelectorAll('.artist-result__meta')].map(
      (meta) => meta.textContent,
    );
    expect(metas).toStrictEqual(['Mundial', 'Europa', 'GBR']);
  });

  it('muestra la desambiguación solo cuando existe', () => {
    const node = renderArtistResults({
      artists: [
        makeArtist(),
        makeArtist({ mbid: 'mbid-2', name: 'Radiohead', disambiguation: 'tribute band' }),
      ],
      query: 'x',
    });

    const [withoutDisambiguation, withDisambiguation] = cardsOf(node);
    expect(withoutDisambiguation.querySelector('.artist-result__disambiguation')).toBeNull();

    const note = withDisambiguation.querySelector('.artist-result__disambiguation');
    expect(note).not.toBeNull();
    expect(note.textContent).toBe('tribute band');
    expect(textOf(withDisambiguation, '.artist-result__meta')).toBe(
      'Grupo · Reino Unido · 1985–presente',
    );
  });
});

describe('renderArtistResults › interacción y seguridad', () => {
  it('llama a onSelect con el artista al pulsar el enlace sin frenar la navegación', () => {
    const artist = makeArtist();
    const onSelect = vi.fn();
    const node = renderArtistResults({ artists: [artist], query: 'Radiohead', onSelect });
    const link = node.querySelector('.artist-result__link');

    let preventedByComponent = null;
    const guard = (event) => {
      // El listener del enlace ya se ejecutó; el evento burbujea hasta la raíz.
      preventedByComponent = event.defaultPrevented;
      event.preventDefault(); // evita la navegación de jsdom
    };
    node.addEventListener('click', guard);
    try {
      link.click();
    } finally {
      node.removeEventListener('click', guard);
    }

    expect(preventedByComponent).toBe(false);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(artist);
    expect(link.getAttribute('href')).toBe('#/artist/mbid-1');
  });

  it('sin onSelect el enlace se pulsa sin errores', () => {
    const node = renderArtistResults({ artists: [makeArtist()], query: 'Radiohead' });
    const link = node.querySelector('.artist-result__link');

    const guard = (event) => event.preventDefault();
    node.addEventListener('click', guard);
    try {
      expect(() => link.click()).not.toThrow();
    } finally {
      node.removeEventListener('click', guard);
    }
  });

  it('inserta todos los textos como texto y no como HTML', () => {
    const node = renderArtistResults({
      artists: [
        makeArtist({
          name: '<b>Radiohead</b>',
          disambiguation: '<img src="x" onerror="alert(1)">',
        }),
      ],
      query: '<script>alert(1)</script>',
    });

    expect(node.querySelector('b')).toBeNull();
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(textOf(node, '.artist-result__name')).toBe('<b>Radiohead</b>');
    expect(textOf(node, '.artist-result__disambiguation')).toBe('<img src="x" onerror="alert(1)">');
    expect(textOf(node, '.artist-results__summary')).toBe(
      '1 artista para «<script>alert(1)</script>»',
    );
  });
});

describe('renderArtistResults › fotos progresivas', () => {
  const IMAGE_URL = 'https://r2.theaudiodb.com/images/media/artist/thumb/x.jpg/small';

  it('pinta primero los monogramas y carga las fotos en segundo plano y en orden', async () => {
    const first = deferred();
    const second = deferred();
    const getArtistImage = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const node = mount(
      renderArtistResults({
        artists: [makeArtist(), makeArtist({ mbid: 'mbid-2', name: 'Portishead' })],
        query: 'x',
        getArtistImage,
      }),
    );
    const avatars = [...node.querySelectorAll('.artist-result__avatar')];

    expect(avatars.map((avatar) => avatar.textContent)).toStrictEqual(['R', 'P']);
    expect(getArtistImage).not.toHaveBeenCalled();

    await flush();

    // Secuencial: solo se pide la primera foto hasta que responde.
    expect(getArtistImage).toHaveBeenCalledTimes(1);
    expect(getArtistImage).toHaveBeenCalledWith('mbid-1', { signal: undefined });

    first.resolve(`  ${IMAGE_URL}  `);
    await flush();

    expect(getArtistImage).toHaveBeenCalledTimes(2);
    expect(getArtistImage).toHaveBeenLastCalledWith('mbid-2', { signal: undefined });

    const photo = avatars[0].querySelector('img.artist-result__photo');
    expect(photo).not.toBeNull();
    expect(photo.getAttribute('src')).toBe(IMAGE_URL);
    expect(photo.getAttribute('alt')).toBe('');
    expect(photo.getAttribute('loading')).toBe('lazy');
    expect(photo.getAttribute('decoding')).toBe('async');
    expect(photo.classList.contains('artist-result__photo--loaded')).toBe(false);

    photo.dispatchEvent(new Event('load'));

    expect(photo.classList.contains('artist-result__photo--loaded')).toBe(true);
    expect(avatars[0].textContent).toBe('');
    expect(avatars[0].children).toHaveLength(1);
    expect(avatars[0].firstElementChild).toBe(photo);

    second.resolve(null);
    await flush();

    expect(avatars[1].querySelector('img')).toBeNull();
    expect(avatars[1].textContent).toBe('P');
  });

  it('deja el monograma si la imagen falla al cargar o la URL no es https', async () => {
    const getArtistImage = vi
      .fn()
      .mockResolvedValueOnce(IMAGE_URL)
      .mockResolvedValueOnce('javascript:alert(1)')
      .mockResolvedValueOnce('http://example.test/foto.jpg');
    const node = mount(
      renderArtistResults({
        artists: [
          makeArtist({ mbid: 'a', name: 'Radiohead' }),
          makeArtist({ mbid: 'b', name: 'Portishead' }),
          makeArtist({ mbid: 'c', name: 'Björk' }),
        ],
        query: 'x',
        getArtistImage,
      }),
    );
    await flush();

    const avatars = [...node.querySelectorAll('.artist-result__avatar')];
    const photo = avatars[0].querySelector('img.artist-result__photo');
    photo.dispatchEvent(new Event('error'));

    expect(photo.isConnected).toBe(false);
    expect(avatars[0].textContent).toBe('R');
    expect(avatars[1].querySelector('img')).toBeNull();
    expect(avatars[1].textContent).toBe('P');
    expect(avatars[2].querySelector('img')).toBeNull();
    expect(avatars[2].textContent).toBe('B');
    expect(getArtistImage).toHaveBeenCalledTimes(3);
  });

  it('no pide fotos si no hay getArtistImage ni MBID válido', async () => {
    const withoutCallback = mount(renderArtistResults({ artists: [makeArtist()], query: 'x' }));
    await flush();
    expect(withoutCallback.querySelector('.artist-result__photo')).toBeNull();

    const getArtistImage = vi.fn().mockResolvedValueOnce(IMAGE_URL);
    mount(
      renderArtistResults({
        artists: [
          makeArtist({ mbid: '', name: 'Sin MBID' }),
          makeArtist({ mbid: 'mbid-2', name: 'Con MBID' }),
        ],
        query: 'x',
        getArtistImage,
      }),
    );
    await flush();

    expect(getArtistImage).toHaveBeenCalledTimes(1);
    expect(getArtistImage).toHaveBeenCalledWith('mbid-2', { signal: undefined });
  });

  it('si una petición falla se detiene en silencio y conserva las iniciales', async () => {
    const getArtistImage = vi
      .fn()
      .mockRejectedValueOnce(new Error('La API respondió 429'))
      .mockResolvedValue(IMAGE_URL);
    const node = mount(
      renderArtistResults({
        artists: [
          makeArtist({ mbid: 'a', name: 'Radiohead' }),
          makeArtist({ mbid: 'b', name: 'Portishead' }),
        ],
        query: 'x',
        getArtistImage,
      }),
    );
    await flush();

    expect(getArtistImage).toHaveBeenCalledTimes(1);
    expect(
      [...node.querySelectorAll('.artist-result__avatar')].map((avatar) => avatar.textContent),
    ).toStrictEqual(['R', 'P']);
  });

  it('al abortar el signal deja de pedir fotos y no pinta las pendientes', async () => {
    const pending = deferred();
    const controller = new AbortController();
    const getArtistImage = vi
      .fn()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(IMAGE_URL);
    const node = mount(
      renderArtistResults({
        artists: [
          makeArtist({ mbid: 'a', name: 'Radiohead' }),
          makeArtist({ mbid: 'b', name: 'Portishead' }),
        ],
        query: 'x',
        getArtistImage,
        signal: controller.signal,
      }),
    );
    await flush();

    expect(getArtistImage).toHaveBeenCalledWith('a', { signal: controller.signal });

    controller.abort();
    pending.resolve(IMAGE_URL);
    await flush();

    expect(getArtistImage).toHaveBeenCalledTimes(1);
    expect(node.querySelector('.artist-result__photo')).toBeNull();
  });

  it('si la tarjeta se quita del DOM antes de responder no pinta la foto', async () => {
    const pending = deferred();
    const getArtistImage = vi.fn().mockReturnValueOnce(pending.promise);
    const node = mount(
      renderArtistResults({
        artists: [makeArtist()],
        query: 'x',
        getArtistImage,
      }),
    );
    await flush();

    node.remove();
    pending.resolve(IMAGE_URL);
    await flush();

    expect(node.querySelector('.artist-result__photo')).toBeNull();
  });
});
