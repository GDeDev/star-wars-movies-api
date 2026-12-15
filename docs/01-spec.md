# Especificación

API backend en NestJS para gestionar películas, alimentada con la API pública de Star Wars.

Todas las rutas de negocio viven bajo `/api/v1`. `/health` y la documentación quedan fuera del versionado.

## Requisitos de la consigna

| ID | Requisito | Criterio de aceptación |
|----|-----------|------------------------|
| R1 | Registro de usuarios | `POST /api/v1/auth/sign-up` crea un usuario con rol USER. Valida email y contraseña (largo mínimo). Email duplicado devuelve 409. La contraseña nunca se guarda ni se devuelve en claro. |
| R2 | Login con JWT | `POST /api/v1/auth/login` devuelve un token de acceso con credenciales válidas; 401 con credenciales inválidas, sin revelar si el email existe. |
| R3 | Autorización por roles | Existen los roles USER y ADMIN. Las rutas protegidas devuelven 401 sin token o con token inválido, y 403 con rol insuficiente. |
| R4 | Listar películas | `GET /api/v1/movies` devuelve el listado paginado. Es público: la consigna no lo restringe. |
| R5 | Detalle de película | `GET /api/v1/movies/:id` solo para rol USER (un ADMIN recibe 403). 404 si no existe. |
| R6 | Crear película | `POST /api/v1/movies` solo ADMIN. Valida el cuerpo. |
| R7 | Actualizar película | `PATCH /api/v1/movies/:id` solo ADMIN. 404 si no existe. |
| R8 | Eliminar película | `DELETE /api/v1/movies/:id` solo ADMIN. 404 si no existe. |
| R9 | Sincronización con Star Wars | `POST /api/v1/movies/sync` (solo ADMIN) y un cron periódico sincronizan las películas de la API pública sin duplicar (idempotente). Ambos ejecutan el mismo comando. El endpoint responde 200 con las cantidades creadas y actualizadas; si ya hay un sync en curso responde 409 `SYNC_ALREADY_RUNNING`. |
| R10 | Pruebas unitarias | Cubren la lógica de negocio (handlers), la restricción de acceso (guards) y los endpoints: una matriz de permisos a nivel HTTP verifica 200/201, 401 y 403 por cada ruta y rol. La API externa se mockea. |
| R11 | Documentación | Swagger en `/docs` con todos los endpoints, esquemas, errores y Bearer auth. Se exporta a `docs/openapi.json` (importable en Postman) y el README enlaza ambos. Sin documentación el trabajo se considera incompleto, así que se actualiza en cada PR. |
| R12 | Instrucciones | El README explica cómo ejecutar y probar en local, probado desde un clon limpio. |
| R13 | Repositorio público | El repo en GitHub es público y no contiene secretos, `.env`, `dist` ni `node_modules`. |

## Plus (deseables)

| ID | Plus | Criterio de aceptación |
|----|------|------------------------|
| P1 | Deploy gratuito | Pendiente: se decide al final, fuera del alcance mínimo. |
| P2 | Rate limiting y endurecimiento HTTP | Límite de requests por IP con 429 y cabecera `Retry-After`. Helmet, límite de tamaño de body (413) y CORS solo si se configura. |
| P3 | Health check | `GET /health` informa el estado de la app y la base. Exento del rate limit. |
| P4 | Historial de sincronizaciones | `GET /api/v1/movies/sync/history` (ADMIN) lista cada ejecución: origen (manual/cron), estado, fechas y cantidades. |
| P5 | Seed del admin | Se crea un admin inicial desde variables de entorno, de forma idempotente. |
| P6 | CI | Lint, tests y build en cada PR. |
| P7 | Docker | `docker compose up` levanta API y Postgres. |
| P8 | Manejo de errores uniforme | Toda respuesta de error tiene la forma `{ statusCode, code, message, details?, traceId }`. Los 5xx devuelven un mensaje genérico: nunca se filtran detalles internos, SQL ni errores de la API externa. |
| P9 | Catálogo de códigos de error | `GET /api/v1/errors` lista cada `code` con su estado HTTP y descripción. Los códigos son estables y salen de una única fuente que también usan las excepciones. |
| P10 | Versionado de API | Versionado por URI (`/api/v1`). |
| P11 | Trazabilidad | Cada respuesta lleva `X-Trace-Id`, que también aparece en el cuerpo de error y en los logs. Se acepta un id entrante solo si es válido. |
| P13 | Proceso de desarrollo con IA | `docs/ai-workflow.md` explica el flujo (spec, plan, tareas, PRs chicos), qué decidió la persona, qué ejecutó la IA y cómo se verificó. El README lo enlaza. |
| P14 | Decisiones de arquitectura (ADR) | `docs/adr/` con un archivo corto por decisión relevante: R5 literal, R4 público, Prisma, sync síncrono sin cola, errores con códigos estables. |
| P15 | Diagrama de arquitectura | Diagrama Mermaid en el README con módulos, capas y flujo del sync. |
| P16 | Límite estricto en autenticación | `POST /auth/login` y `POST /auth/sign-up` tienen un límite de requests más bajo que el global, contra fuerza bruta. |
| P17 | Búsqueda y orden de películas | `GET /api/v1/movies` acepta `search` (por título), `sortBy` y `order`, además de la paginación. Valores inválidos devuelven 400 `VALIDATION_FAILED`. |
| P18 | Umbral de cobertura | La CI falla si la cobertura de tests baja del mínimo configurado. |
| P12 | Cliente externo robusto | Las llamadas a la API de Star Wars tienen timeout, no siguen redirects, limitan el tamaño de la respuesta y traducen sus fallas a códigos propios (502/503/504). |

## Fuera de alcance

Cola de trabajos para el sync (se evaluó BullMQ sobre Redis y se descartó: suma una dependencia y no es necesaria para cumplir la consigna), refresh tokens, recuperación de contraseña, verificación de email, series (la consigna menciona "películas y series", pero los endpoints pedidos son solo de películas) y frontend.

## Decisiones tomadas

1. **R5 literal**: la consigna dice que solo los "Usuarios Regulares" acceden al detalle, así que un ADMIN recibe 403. Se documenta en Swagger y en el README.
2. **R4 público**: la consigna restringe el detalle y las escrituras, pero no el listado. Son datos públicos de solo lectura y el rate limiting cubre el abuso.
3. **Registro**: siempre crea USER. Los ADMIN salen únicamente del seed (P5), nunca de un parámetro del request.
4. **Sync síncrono**: sin cola ni Redis. El cliente externo tiene timeout y las fallas de la API externa devuelven 502/503/504, así que el endpoint nunca queda colgado. El control de "un solo sync a la vez" es en memoria y asume una sola instancia (limitación documentada).

## Trazabilidad con la consigna

| Punto de la consigna | Cubierto por |
|----------------------|--------------|
| Nest.js | Todo |
| Repositorio público de Git (obligatorio) | R13 |
| Deploy en server gratuito (nice to have) | P1 (pendiente) |
| Testing (nice to have y criterio de evaluación) | R10 |
| JWT, registro y login | R1, R2, R3 |
| Almacenar usuarios en base con validaciones | R1 |
| Lista de películas | R4 |
| Detalle solo Usuarios Regulares | R5 |
| Crear, actualizar y eliminar solo Administradores | R6, R7, R8 |
| Endpoint o cron de sincronización (endpoint solo Admin) | R9 |
| Pruebas unitarias (endpoints, lógica, restricción de acceso) | R10 |
| Documentación Swagger con link | R11 |
| Instrucciones claras de ejecución local | R12 |
| Componentizado y ordenado | Plan: arquitectura por feature |
| Creatividad / todo componente extra es un plus | P2 a P18 |
| Criterios: arquitectura, auth, testing, documentación | Plan, R1 a R3, R10, R11 |
