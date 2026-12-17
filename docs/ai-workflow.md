# Proceso de desarrollo con IA

El proyecto se construyó con un asistente de IA (Claude Code) trabajando bajo dirección de una persona. Este documento explica cómo se repartió el trabajo y cómo se verificó.

## Flujo

1. **Spec** (`docs/01-spec.md`): requisitos de la consigna (R) y extras (P), con criterios verificables.
2. **Plan** (`docs/02-plan.md`): stack, arquitectura, flujo del sync, errores, modelo de datos y seguridad.
3. **Tareas** (`docs/03-tareas.md`): bloques incrementales. Cada bloque es una rama corta, un PR y un merge commit, y deja el sistema funcionando.
4. **Implementación por bloque**: tests junto al código, Swagger y README actualizados en el mismo PR, commits convencionales y PRs chicos para que se puedan revisar.

## Qué decidió la persona

- El alcance y el orden de los bloques.
- Las interpretaciones de la consigna donde era ambigua (ver `docs/adr/`): detalle solo para `USER`, listado público.
- Qué se posterga (el deploy) y qué entra como extra.
- La revisión y el merge de cada PR.

## Qué ejecutó la IA

- Redactar la spec, el plan y las tareas a partir de la consigna y de las decisiones anteriores.
- Escribir el código, los tests y la documentación de cada bloque.
- Proponer alternativas con sus costos cuando había una bifurcación real.

## Cómo se verificó

- Tests unitarios por handler y guard, y tests HTTP con una matriz de permisos por ruta y rol (`npm test`).
- Umbral de cobertura en `jest.config.js`.
- CI en cada PR: formato, lint, tests con cobertura, build y verificación de que `docs/openapi.json` está al día.
- Revisión humana de cada PR antes del merge.
- Auditoría final contra la consigna (ver `docs/03-tareas.md`).

## Límites asumidos

La IA puede equivocarse con seguridad en lo que dice: por eso las decisiones de permisos y errores tienen tests que fallan si cambian, y las limitaciones conocidas (cerrojo del sync y rate limit en memoria, una sola instancia) están documentadas en el README y en los ADR.
