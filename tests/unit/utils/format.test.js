import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  formatLifeSpan,
  formatReleaseDate,
  formatReleaseType,
  formatReleaseYear,
  formatTotalDuration,
  formatTrackCount,
} from '@/utils/format.js';

describe('formatReleaseDate', () => {
  it('formatea fechas con año, mes y día', () => {
    expect(formatReleaseDate('1997-05-21')).toBe('21 may 1997');
    expect(formatReleaseDate('1997-05')).toBe('may 1997');
    expect(formatReleaseDate('1997')).toBe('1997');
  });

  it('devuelve un texto de respaldo si no hay fecha o es inválida', () => {
    expect(formatReleaseDate('')).toBe('Fecha desconocida');
    expect(formatReleaseDate(null)).toBe('Fecha desconocida');
    expect(formatReleaseDate(undefined)).toBe('Fecha desconocida');
    expect(formatReleaseDate('1997-13')).toBe('1997');
  });
});

describe('formatDuration', () => {
  it('convierte segundos a m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(61)).toBe('1:01');
    expect(formatDuration(605)).toBe('10:05');
  });

  it('devuelve un guion para valores inválidos', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
    expect(formatDuration(-3)).toBe('—');
    expect(formatDuration(Number.NaN)).toBe('—');
  });
});

describe('formatTrackCount', () => {
  it('usa singular y plural correctamente', () => {
    expect(formatTrackCount(1)).toBe('1 pista');
    expect(formatTrackCount(12)).toBe('12 pistas');
  });
});

describe('formatTotalDuration', () => {
  it('redondea a minutos y formatea horas cuando corresponde', () => {
    expect(formatTotalDuration(59)).toBe('1 min');
    expect(formatTotalDuration(2165)).toBe('36 min');
    expect(formatTotalDuration(3600)).toBe('1 h');
    expect(formatTotalDuration(3660)).toBe('1 h 1 min');
    expect(formatTotalDuration(4320)).toBe('1 h 12 min');
    expect(formatTotalDuration(7140)).toBe('1 h 59 min');
  });

  it.each([0, -3, null, undefined, Number.NaN, Number.POSITIVE_INFINITY, '600'])(
    'devuelve cadena vacía con %o',
    (value) => {
      expect(formatTotalDuration(value)).toBe('');
    },
  );
});

describe('formatLifeSpan', () => {
  it.each([
    ['activo sin fin', { begin: '1985', end: null, ended: false }, '1985–presente'],
    ['con inicio y fin', { begin: '1970', end: '2010', ended: true }, '1970–2010'],
    ['terminado sin año de fin', { begin: '1985', end: null, ended: true }, '1985–?'],
    ['sin inicio pero con fin', { begin: null, end: '2010', ended: true }, '?–2010'],
    ['mismo año', { begin: '2020', end: '2020', ended: true }, '2020'],
    [
      'mismo año con fechas completas distintas',
      { begin: '2020-01-15', end: '2020-11-20', ended: true },
      '2020',
    ],
    ['fecha completa sin fin', { begin: '1985-06-12', end: null, ended: false }, '1985–presente'],
    [
      'fechas parciales con meses',
      { begin: '1985-06', end: '1990-03-01', ended: true },
      '1985–1990',
    ],
    ['espacios alrededor', { begin: ' 1985 ', end: null, ended: false }, '1985–presente'],
    ['sin años', { begin: null, end: null, ended: false }, ''],
    ['año vacío', { begin: '', end: '   ', ended: false }, ''],
  ])('%s → %j', (_caso, lifeSpan, expected) => {
    expect(formatLifeSpan(lifeSpan)).toBe(expected);
  });

  it('devuelve cadena vacía si lifeSpan es null o undefined', () => {
    expect(formatLifeSpan(null)).toBe('');
    expect(formatLifeSpan(undefined)).toBe('');
  });

  it('respeta el guion largo (en dash) entre años distintos', () => {
    expect(formatLifeSpan({ begin: '1970', end: '2010', ended: true })).toContain('–');
    expect(formatLifeSpan({ begin: '1970', end: '2010', ended: true })).not.toContain(' - ');
  });
});

describe('formatReleaseYear', () => {
  it.each([
    ['fecha completa', '1997-05-21', '1997'],
    ['año y mes', '1997-05', '1997'],
    ['solo año', '1997', '1997'],
    ['espacios alrededor', ' 1997 ', '1997'],
  ])('extrae el año de %s', (_caso, value, expected) => {
    expect(formatReleaseYear(value)).toBe(expected);
  });

  it.each([
    ['cinco dígitos', '19975'],
    ['guion colgante', '1997-'],
    ['mes de un dígito', '1997-5'],
    ['texto no numérico', 'ca. 1985'],
    ['cadena vacía', ''],
    ['solo espacios', '   '],
    ['null', null],
    ['undefined', undefined],
    ['número', 1997],
  ])('devuelve "Año desconocido" con %s', (_caso, value) => {
    expect(formatReleaseYear(value)).toBe('Año desconocido');
  });
});

describe('formatReleaseType', () => {
  it.each([
    ['Album', 'Álbum'],
    ['album', 'Álbum'],
    ['  album  ', 'Álbum'],
    ['EP', 'EP'],
    ['Single', 'Sencillo'],
    ['Broadcast', 'Emisión'],
    ['Other', 'Otro'],
  ])('traduce %j como tipo de lanzamiento', (value, expected) => {
    expect(formatReleaseType(value)).toBe(expected);
  });

  it('devuelve los tipos desconocidos recortados tal cual', () => {
    expect(formatReleaseType('Remix')).toBe('Remix');
    expect(formatReleaseType('  Soundtrack  ')).toBe('Soundtrack');
    expect(formatReleaseType('ribbon')).toBe('ribbon');
    expect(formatReleaseType('constructor')).toBe('constructor');
  });

  it.each(['', '   ', null, undefined])('devuelve null con %o', (value) => {
    expect(formatReleaseType(value)).toBeNull();
  });
});
