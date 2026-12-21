import { describe, expect, it } from 'vitest';
import { formatDuration, formatReleaseDate, formatTrackCount } from '@/utils/format.js';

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
