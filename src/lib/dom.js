/** @typedef {Node | string | number | null | undefined | false} DomChild */

/**
 * Crea un elemento del DOM de forma segura.
 *
 * - `attrs.text` asigna el contenido con `textContent` (nunca `innerHTML`).
 * - Las claves `on...` registran listeners (`onClick` → evento `click`).
 * - `true` establece el atributo vacío; `false`, `null` y `undefined` se omiten.
 *
 * @param {string} tag
 * @param {Record<string, unknown>} [attrs]
 * @param {DomChild | DomChild[]} [children] Un hijo o un array de hijos (puede anidarse).
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') {
      node.textContent = String(value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), /** @type {EventListener} */ (value));
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }

  for (const child of /** @type {DomChild[]} */ ([children].flat(Infinity))) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }

  return node;
}
