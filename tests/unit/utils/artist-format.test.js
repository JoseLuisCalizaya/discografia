import { describe, expect, it } from 'vitest';
import {
  formatArtistMetaLine,
  formatArtistType,
  formatCountryName,
} from '@/utils/artist-format.js';

describe('formatArtistType', () => {
  it.each([
    ['Group', 'Grupo'],
    ['person', 'Persona'],
    ['Orchestra', 'Orquesta'],
    ['Choir', 'Coro'],
    ['Character', 'Personaje'],
    ['Other', 'Other'],
    ['  group  ', 'Grupo'],
    ['constructor', 'constructor'],
  ])('traduce %j como tipo de artista', (type, expected) => {
    expect(formatArtistType(type)).toBe(expected);
  });

  it.each(['', '   ', null, undefined])('devuelve null con %o', (type) => {
    expect(formatArtistType(type)).toBeNull();
  });
});

describe('formatCountryName', () => {
  it.each([
    ['GB', 'Reino Unido'],
    ['ES', 'España'],
    ['gb', 'Reino Unido'],
    ['  gb  ', 'Reino Unido'],
    ['XW', 'Mundial'],
    ['xe', 'Europa'],
    ['EU', 'Unión Europea'],
    ['GBR', 'GBR'],
    ['  constructor  ', 'CONSTRUCTOR'],
  ])('formatea el código de país %j', (code, expected) => {
    expect(formatCountryName(code)).toBe(expected);
  });

  it.each(['', '   ', null, undefined])('devuelve null con %o', (code) => {
    expect(formatCountryName(code)).toBeNull();
  });
});

describe('formatArtistMetaLine', () => {
  it('compone Tipo · País · años omitiendo lo ausente', () => {
    expect(
      formatArtistMetaLine({
        type: 'Group',
        country: 'GB',
        lifeSpan: { begin: '1985', end: null, ended: false },
      }),
    ).toBe('Grupo · Reino Unido · 1985–presente');
  });

  it('omite las partes ausentes', () => {
    expect(formatArtistMetaLine({ type: null, country: 'US', lifeSpan: null })).toBe(
      'Estados Unidos',
    );
    expect(formatArtistMetaLine({ type: 'Other', country: 'ES' })).toBe('Other · España');
    expect(formatArtistMetaLine({ lifeSpan: { begin: '1970', end: '2010', ended: true } })).toBe(
      '1970–2010',
    );
  });

  it('tolera un lifeSpan parcial o vacío', () => {
    expect(formatArtistMetaLine({ type: null, country: null, lifeSpan: { begin: '1985' } })).toBe(
      '1985–presente',
    );
    expect(formatArtistMetaLine({ lifeSpan: {} })).toBe('');
  });

  it('devuelve cadena vacía si no hay ninguna parte', () => {
    expect(formatArtistMetaLine({})).toBe('');
    expect(formatArtistMetaLine({ type: null, country: null, lifeSpan: null })).toBe('');
    expect(formatArtistMetaLine()).toBe('');
    expect(formatArtistMetaLine(null)).toBe('');
    expect(formatArtistMetaLine(undefined)).toBe('');
  });
});
