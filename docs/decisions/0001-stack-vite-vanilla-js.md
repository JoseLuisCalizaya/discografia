# ADR 0001 — Stack: Vite + JavaScript vanilla

- **Estado:** aceptada
- **Fecha:** 2026-12-21

## Contexto

Proyecto de desarrollo web cuyo objetivo es buscar todos los álbumes de un artista. No hay backend ni presupuesto: las fuentes de datos elegidas son APIs abiertas con CORS. El equipo es de una persona y el código debe ser fácil de explicar y evaluar académicamente.

## Decisión

Usar **Vite** como herramienta de build y servidor de desarrollo, **JavaScript vanilla con ES modules** para la interfaz y **CSS con design tokens** (sin framework de estilos). Vitest para pruebas, ESLint + Prettier para calidad.

## Consecuencias

- **Positivas:** sin dependencias de runtime, build estático desplegable en cualquier hosting, variables de entorno con `import.meta.env`, HMR inmediato, y el foco queda en HTML/CSS/JS y en la arquitectura por capas.
- **Negativas:** no hay reactividad de framework; las vistas deben gestionar manualmente sus estados (cargando, error, vacío, datos) y limpiar listeners al desmontar. Para el tamaño del proyecto es manejable.
- **Si el curso exige React/Next:** se conservan `services/`, `domain/`, `lib/`, `utils/`, `config/` y `styles/tokens.css`; se sustituyen `views/` y `components/` por componentes del framework. El alias `@/` se mantiene.

## Alternativas consideradas

- **React + Vite / Next.js:** más potente para apps grandes, pero añade dependencias y conceptos que no aportan al alcance actual.
- **HTML + CSS + JS sin build:** más simple, pero sin módulos resueltos por el navegador para alias, sin minificado y sin entorno de pruebas integrado.
