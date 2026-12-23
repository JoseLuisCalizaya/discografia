import { describe, expect, it } from 'vitest';
import { normalizeTrackTitle } from '@/lib/text.js';

describe('normalizeTrackTitle', () => {
  it('recorta espacios, pasa a minúsculas y quita puntuación', () => {
    expect(normalizeTrackTitle('  Exit Music (For a Film)  ')).toBe('exit music for a film');
    expect(normalizeTrackTitle('  ¡Hola!  ')).toBe('hola');
    expect(normalizeTrackTitle('A—B')).toBe('a b');
    expect(normalizeTrackTitle('A/B')).toBe('a b');
  });

  it('quita diacríticos latinos mediante NFKD', () => {
    expect(normalizeTrackTitle('Álbum')).toBe('album');
    expect(normalizeTrackTitle('Ñandú')).toBe('nandu');
    expect(normalizeTrackTitle('Über')).toBe('uber');
    expect(normalizeTrackTitle('Ça')).toBe('ca');
  });

  it('transforma apóstrofes y signos en espacios, sin depender del tipo de apóstrofe', () => {
    expect(normalizeTrackTitle("Don't Stop")).toBe('don t stop');
    expect(normalizeTrackTitle('Don’t Stop')).toBe('don t stop');
    expect(normalizeTrackTitle('Rock & Roll')).toBe('rock roll');
    expect(normalizeTrackTitle("Rock'n'Roll")).toBe('rock n roll');
  });

  it('conserva números y letras Unicode no latinas', () => {
    expect(normalizeTrackTitle('Track 2')).toBe('track 2');
    expect(normalizeTrackTitle('Canción 2')).toBe('cancion 2');
    expect(normalizeTrackTitle('東京')).toBe('東京');
    expect(normalizeTrackTitle('Кино')).toBe('кино');
  });

  it('descompone ligaduras de compatibilidad con NFKD', () => {
    expect(normalizeTrackTitle('ﬁnal')).toBe('final');
  });

  it.each(['', '   ', null, undefined])('devuelve cadena vacía con %o', (value) => {
    expect(normalizeTrackTitle(value)).toBe('');
  });
});
