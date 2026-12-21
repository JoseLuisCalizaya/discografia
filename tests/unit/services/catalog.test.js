import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/domain/errors.js';
import { catalog, createCatalog } from '@/services/catalog.js';

const RAW_ARTIST = {
  id: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: '',
  'life-span': { begin: '1985', ended: null },
};

const EXPECTED_ARTIST = {
  mbid: 'mbid-1',
  name: 'Radiohead',
  country: 'GB',
  type: 'Group',
  disambiguation: null,
  lifeSpan: { begin: '1985', end: null, ended: false },
  imageUrl: null,
};

/** Fuente de MusicBrainz falsa: `searchArtists` simulado que resuelve `rawArtists`. */
function createFakeMusicbrainz(rawArtists = [RAW_ARTIST]) {
  const searchArtists = vi.fn().mockResolvedValue(rawArtists);
  return { musicbrainz: { searchArtists }, searchArtists };
}

describe('createCatalog › searchArtists', () => {
  it('exporta la fachada catalog con searchArtists()', () => {
    expect(typeof catalog.searchArtists).toBe('function');
  });

  it('delega la búsqueda en el cliente de MusicBrainz y mapea el resultado a Artist', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz([RAW_ARTIST]);

    const result = await createCatalog({ musicbrainz }).searchArtists('Radiohead');

    expect(result).toStrictEqual([EXPECTED_ARTIST]);
    expect(searchArtists).toHaveBeenCalledTimes(1);
    expect(searchArtists).toHaveBeenCalledWith('Radiohead', {});
  });

  it('reenvía las opciones (signal) al cliente', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz();
    const controller = new AbortController();

    await createCatalog({ musicbrainz }).searchArtists('Radiohead', {
      signal: controller.signal,
    });

    expect(searchArtists).toHaveBeenCalledWith('Radiohead', { signal: controller.signal });
  });

  it('devuelve [] cuando el cliente no encuentra artistas', async () => {
    const { musicbrainz, searchArtists } = createFakeMusicbrainz([]);

    const result = await createCatalog({ musicbrainz }).searchArtists('zzzzzz');

    expect(result).toStrictEqual([]);
    expect(searchArtists).toHaveBeenCalledTimes(1);
  });

  it('propaga los errores del cliente sin envolverlos', async () => {
    const apiError = new ApiError('La API respondió 503', { status: 503 });
    const searchArtists = vi.fn().mockRejectedValue(apiError);

    await expect(
      createCatalog({ musicbrainz: { searchArtists } }).searchArtists('Radiohead'),
    ).rejects.toBe(apiError);
  });
});
