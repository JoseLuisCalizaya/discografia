/**
 * Barra de búsqueda de artistas.
 *
 * Responsabilidad:
 *  - Input de texto con `debounce` (`config.limits.searchDebounceMs`).
 *  - Llama a `onSearch(query)` cuando el término es válido (≥ 2 caracteres).
 *  - Accesible: `role="search"`, label asociado y mensaje de "buscando…".
 *
 * Contrato previsto: renderSearchBar({ onSearch }) → HTMLElement
 * Fase: 2 (roadmap).
 */
export {};
