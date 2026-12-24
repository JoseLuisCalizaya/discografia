# ADR 0002 — Fuentes de datos: MusicBrainz + Cover Art Archive + iTunes

- **Estado:** aceptada
- **Fecha:** 2026-12-21

## Contexto

El requisito central es encontrar **todos los álbumes** de un artista. El desarrollador no tiene Spotify Premium, y el proyecto debe ser gratuito, sin backend y estable a lo largo del curso. El panorama de APIs musicales cambió en diciembre de 2026: Deezer anunció el cierre de su API pública para enero de 2027 y Last.fm exige Pro para lecturas desde el 1 de diciembre de 2026.

## Decisión

1. **MusicBrainz** como fuente de verdad para artistas y discografía (release groups con tipo y fecha).
2. **Cover Art Archive** para portadas.
3. **iTunes Search API** como complemento opcional para previews de 30 s y portadas de respaldo.
4. **TheAudioDB** (ampliación posterior) como complemento opcional para las fotos de artistas en resultados y ficha, consultadas por MBID exacto con la clave pública `123`, carga progresiva en segundo plano y fallback a monograma local.
5. Toda integración externa queda detrás de `services/catalog.js` para poder cambiar de proveedor sin tocar la UI.

## Consecuencias

- **Positivas:** coste cero, sin registro ni API keys, sin backend (las tres APIs envían CORS `*`), datos abiertos (núcleo de MusicBrainz CC0) y discografía estructurada y completa.
- **Negativas:** MusicBrainz limita a 1 req/s por IP y devuelve `503` puntuales por saturación global → obligatorio rate limiter, reintentos y caché. No hay previews en MusicBrainz; para escuchar se enlaza a tiendas o se usa iTunes (con sus términos promocionales y ~20 req/min).
- **Riesgo asumido:** MusicBrainz incluye muchos discos en vivo/recopilaciones; la UI debe filtrar por categoría para que "todos los álbumes" sea legible.

## Alternativas consideradas

- **Spotify Web API:** descartada sin Premium (tier Personal).
- **Deezer API:** descartada por cierre anunciado de la API pública (enero 2027).
- **Last.fm:** descartada (lecturas con Pro desde diciembre 2026; discografía por popularidad).
- **Discogs:** buena alternativa exhaustiva, pero requiere token y un modelo de datos más complejo; pospuesta.
- **TheAudioDB:** versión gratuita demasiado recortada para discografía o biografías; aceptada solo como fuente opcional de fotos de artista por MBID.

Detalle completo en [`../api-sources.md`](../api-sources.md).
