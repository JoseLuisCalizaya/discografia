import { el } from '@/lib/dom.js';

/**
 * @param {string} href
 * @param {string} text
 */
function externalLink(href, text) {
  return el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
}

/**
 * Pie global con la atribución de las fuentes de datos.
 * @returns {HTMLElement}
 */
export function renderAppFooter() {
  return el('footer', { class: 'app-footer' }, [
    el('div', { class: 'container app-footer__inner' }, [
      el('p', {}, [
        'Datos de discografía por ',
        externalLink('https://musicbrainz.org', 'MusicBrainz'),
        ' · Portadas de ',
        externalLink('https://coverartarchive.org', 'Cover Art Archive'),
        ' · Previews de ',
        externalLink('https://performance-partners.apple.com/search-api', 'iTunes Search API'),
        ' · Fotos de artistas de ',
        externalLink('https://www.theaudiodb.com', 'TheAudioDB'),
      ]),
    ]),
  ]);
}
