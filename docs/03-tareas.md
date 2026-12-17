# Tareas

Cada bloque es una rama corta desde `main`, un PR y un merge commit. Cada commit compila e incluye sus tests. Swagger y los tests se completan en cada PR.

| # | Rama | Contenido | Requisitos | Estado |
|---|------|-----------|------------|--------|
| 1 | `docs/spec` | Spec, plan y tareas | Todos | Mergeado |
| 2 | `chore/project-setup` | Proyecto Nest, config validada, `.env.example`, Prisma, Docker (API y Postgres), ESLint y Prettier, CI, bootstrap con versionado `/api/v1`, trace id, filtro global de errores y catálogo de códigos con `GET /api/v1/errors` | P6, P7, P8, P9, P10, P11, P18, R12 (parcial) | En revisión (falta `.env.example`, ver PR) |
| 3 | `feat/auth` | Usuarios, sign-up, login, JWT, roles, seed del admin, Swagger de auth | R1, R2, R3, P5, P16 | Pendiente |
| 4 | `feat/movies` | CRUD con CQRS, permisos por rol, paginación, matriz de permisos HTTP, Swagger de movies | R4, R5, R6, R7, R8, P17 | Pendiente |
| 5 | `feat/star-wars-sync` | Cliente SWAPI robusto, comando de sync, endpoint (ADMIN), cron, idempotencia | R9, P12 | Pendiente |
| 6 | `feat/api-hardening` | Rate limiting con 429, Helmet, límite de body, health check con la base | P2, P3 | Pendiente |
| 7 | `feat/sync-history` | Historial de sincronizaciones | P4 | Pendiente |
| 8 | `docs/final-readme` | README con diagrama, `docs/ai-workflow.md`, ADRs en `docs/adr/`, export de `docs/openapi.json`, link a Swagger, auditoría final contra la consigna | R11, R12, R13, P1, P13, P14, P15 | Pendiente |

## Cobertura de la consigna

| Punto de la consigna | Requisito | Bloque | Evidencia |
|----------------------|-----------|--------|-----------|
| Repositorio público (obligatorio) | R13 | 1 y 8 | Pendiente |
| Auth JWT, registro y login | R1, R2, R3 | 3 | Pendiente |
| Lista y detalle de películas | R4, R5 | 4 | Pendiente |
| CRUD solo Admin | R6, R7, R8 | 4 | Pendiente |
| Sync por endpoint o cron | R9 | 5 | Pendiente |
| Pruebas unitarias | R10 | 3 a 7 | Pendiente |
| Documentación Swagger con link | R11 | 3 a 8 | Pendiente |
| Instrucciones de ejecución local | R12 | 2 y 8 | Pendiente |
| Deploy gratuito (nice to have) | P1 | 8 | Pendiente, se decide al final |
| Plus: errores, versionado, rate limiting, health, trazabilidad | P2 a P18 | 2, 5, 6, 7 | Pendiente |

## Auditoría final (última tarea del bloque 8)

Revisar cada punto de la consigna (requisitos, deseables, entregables y criterios de evaluación) con su evidencia (archivo, test o endpoint), y probar los comandos del README desde un clon limpio. Verificar además que el repo sea público y que no haya secretos ni nombres de terceros. Todo lo que quede postergado, como el deploy, se marca como pendiente.
