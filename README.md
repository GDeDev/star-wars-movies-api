# Star Wars Movies API

API REST en NestJS para gestionar películas, alimentada con la API pública de Star Wars. Todas las rutas de negocio viven bajo `/api/v1`.

## Contenido

- [Documentación de la API](#documentación)
- [Arquitectura](#arquitectura)
- [Endpoints](#endpoints)
- [Ejecución con Docker](#ejecución-con-docker) y [en local](#ejecución-en-local)
- [Decisiones de arquitectura](docs/adr/) y [proceso de desarrollo con IA](docs/ai-workflow.md)
- [Spec](docs/01-spec.md), [plan](docs/02-plan.md) y [tareas](docs/03-tareas.md)

## Arquitectura

Capas livianas: los controllers traducen HTTP a commands y queries (CQRS), los handlers contienen la lógica y dependen de puertos de repositorio, y Prisma solo aparece en la infraestructura.

```mermaid
flowchart LR
  Client([Cliente]) --> Http["Middleware: trace id, Helmet, rate limit"]
  Http --> Guards["JwtAuthGuard + RolesGuard"]
  Guards --> Auth[auth]
  Guards --> Movies[movies]
  Guards --> Sync[star-wars-sync]
  Http --> Health[health]
  Http --> Errors[errors]

  Auth -->|commands| UserRepo[(UserRepository)]
  Movies -->|commands y queries| MovieRepo[(MovieRepository)]
  Sync -->|SyncMovies| MovieRepo
  Sync --> RunRepo[(SyncRunRepository)]
  UserRepo --> DB[(PostgreSQL)]
  MovieRepo --> DB
  RunRepo --> DB
  Health --> DB

  Cron[Cron SYNC_CRON] -->|SyncMovies| Sync
  Sync -->|HTTP con timeout| Swapi[[swapi.dev]]
  Filter["Filtro global de errores"] -.-> Client
```

Flujo de la sincronización (el endpoint y el cron ejecutan el mismo comando):

```mermaid
sequenceDiagram
  participant T as Admin o cron
  participant S as SyncMovies
  participant X as API de Star Wars
  participant D as PostgreSQL
  T->>S: ejecutar
  S->>S: ¿hay una en curso? (si sí: 409)
  S->>D: crear SyncRun RUNNING
  S->>X: GET /films
  X-->>S: películas
  S->>D: upsert por externalId
  S->>D: SyncRun COMPLETED (created, updated)
  Note over S,D: si algo falla: SyncRun FAILED con errorCode
```

## Endpoints

| Método y ruta                     | Acceso  | Descripción                         |
| --------------------------------- | ------- | ----------------------------------- |
| `POST /api/v1/auth/sign-up`       | Público | Registro (siempre con rol `USER`)   |
| `POST /api/v1/auth/login`         | Público | Login, devuelve el JWT              |
| `GET /api/v1/movies`              | Público | Lista paginada                      |
| `GET /api/v1/movies/:id`          | `USER`  | Detalle                             |
| `POST /api/v1/movies`             | `ADMIN` | Crear                               |
| `PATCH /api/v1/movies/:id`        | `ADMIN` | Actualizar                          |
| `DELETE /api/v1/movies/:id`       | `ADMIN` | Eliminar                            |
| `POST /api/v1/movies/sync`        | `ADMIN` | Sincronizar con la API de Star Wars |
| `GET /api/v1/movies/sync/history` | `ADMIN` | Historial de sincronizaciones       |
| `GET /api/v1/errors`              | Público | Catálogo de códigos de error        |
| `GET /health`                     | Público | Estado de la app y de la base       |

El detalle completo (esquemas, errores y Bearer auth) está en Swagger.

## Requisitos

- Node.js 22
- Docker (para PostgreSQL, o para levantar todo con `docker compose`)

## Ejecución con Docker

Levanta la API y PostgreSQL. Las migraciones se aplican al arrancar y, si hay credenciales de admin, se crea el usuario `ADMIN`.

```bash
cp .env.example .env
docker compose up --build
```

La API queda en `http://localhost:3000` y Swagger en `http://localhost:3000/docs`. Docker Compose lee el `.env` de esta carpeta, así que el admin inicial es el de `ADMIN_EMAIL` y `ADMIN_PASSWORD` (en `.env.example`: `admin@example.com` y `change-me-admin-password`). Si el puerto 3000 o el 5432 están ocupados, hay que liberarlos antes.

### Primeros pasos para probarla

1. En Swagger, `POST /api/v1/auth/login` con el admin, copiar el `accessToken` y pegarlo en "Authorize".
2. `POST /api/v1/movies/sync` carga las películas de Star Wars.
3. `POST /api/v1/auth/sign-up` crea un usuario regular; con su token, `GET /api/v1/movies/:id` devuelve el detalle (el admin recibe 403, ver [ADR 0001](docs/adr/0001-detalle-de-pelicula-solo-para-user.md)).

## Ejecución en local

1. Instalar dependencias (genera el cliente de Prisma):

   ```bash
   npm install
   ```

2. Crear el archivo `.env` (nunca se commitea) a partir de `.env.example`:

   ```bash
   cp .env.example .env
   ```

   Valores de ejemplo (cambiar `JWT_SECRET` y la password del admin):

   ```dotenv
   NODE_ENV=development
   PORT=3000
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/star_wars_movies?schema=public
   JWT_SECRET=cambiar-por-un-secreto-aleatorio-de-al-menos-32-caracteres
   ADMIN_EMAIL=admin@example.com
   ADMIN_PASSWORD=cambiar-esta-password
   ```

   | Variable                   | Descripción                                                         | Por defecto             |
   | -------------------------- | ------------------------------------------------------------------- | ----------------------- |
   | `NODE_ENV`                 | `development`, `test` o `production`                                | `development`           |
   | `PORT`                     | Puerto HTTP                                                         | `3000`                  |
   | `DATABASE_URL`             | Cadena de conexión a PostgreSQL (obligatoria)                       | -                       |
   | `JWT_SECRET`               | Secreto para firmar los JWT, mínimo 32 caracteres (obligatoria)     | -                       |
   | `JWT_EXPIRES_IN_SECONDS`   | Vigencia del token de acceso                                        | `3600`                  |
   | `AUTH_RATE_LIMIT`          | Máximo de requests a `sign-up` y `login` por IP en la ventana       | `5`                     |
   | `AUTH_RATE_WINDOW_SECONDS` | Ventana del límite anterior                                         | `60`                    |
   | `RATE_LIMIT`               | Máximo de requests por IP en la ventana (todas las rutas)           | `100`                   |
   | `RATE_WINDOW_SECONDS`      | Ventana del rate limit global                                       | `60`                    |
   | `BODY_LIMIT`               | Tamaño máximo del body (`100kb`, `1mb`, ...)                        | `100kb`                 |
   | `CORS_ORIGINS`             | Orígenes permitidos por CORS, separados por coma (vacío: CORS off)  | -                       |
   | `SWAPI_BASE_URL`           | URL base de la API de Star Wars                                     | `https://swapi.dev/api` |
   | `SWAPI_TIMEOUT_MS`         | Timeout de cada request a la API externa (mínimo 100)               | `5000`                  |
   | `SYNC_CRON`                | Expresión cron de la sincronización programada (vacío la desactiva) | `0 3 * * *`             |
   | `ADMIN_EMAIL`              | Email del admin inicial (opcional, va junto con `ADMIN_PASSWORD`)   | -                       |
   | `ADMIN_PASSWORD`           | Password del admin inicial, mínimo 8 caracteres                     | -                       |

   La app valida el entorno al arrancar y falla con un mensaje claro si falta algo.

3. Levantar solo la base y aplicar las migraciones:

   ```bash
   docker compose up -d db
   npm run prisma:deploy
   ```

4. Iniciar la API:

   ```bash
   npm run start:dev
   ```

## Documentación

- Swagger UI: `http://localhost:3000/docs` (con la API levantada). Para probar las rutas protegidas, hacer login y pegar el token en "Authorize".
- Para Postman o Insomnia: importar `http://localhost:3000/docs-json` (el documento OpenAPI que genera Swagger).
- Catálogo de errores: `GET /api/v1/errors`

## Autenticación y roles

- `POST /api/v1/auth/sign-up`: crea un usuario con rol `USER`. El rol nunca se acepta desde el request (un campo `role` devuelve 400). Un email repetido devuelve 409.
- `POST /api/v1/auth/login`: devuelve un JWT (`accessToken`, `tokenType`, `expiresIn`). Las credenciales inválidas devuelven siempre el mismo 401, exista o no el email.
- Las rutas protegidas esperan `Authorization: Bearer <token>`. Sin token o con token inválido o vencido responden 401; con un rol insuficiente, 403.
- Los usuarios `ADMIN` salen únicamente del seed: si `ADMIN_EMAIL` y `ADMIN_PASSWORD` están definidos, la app crea ese admin al arrancar si todavía no existe (no modifica uno existente).
- `sign-up` y `login` tienen un límite de requests por IP más bajo que el resto (`AUTH_RATE_LIMIT` por `AUTH_RATE_WINDOW_SECONDS`). Al superarlo responden 429 `RATE_LIMITED` con el header `Retry-After`.

Con Docker, el admin y el secreto salen del `.env` o de variables de entorno (`ADMIN_EMAIL=... ADMIN_PASSWORD=... JWT_SECRET=... docker compose up --build`). Si no se define `JWT_SECRET`, compose usa un valor solo para desarrollo.

## Películas

Todas las rutas viven bajo `/api/v1/movies`. Los permisos siguen la consigna:

| Ruta                 | Quién puede                           | Sin permiso                |
| -------------------- | ------------------------------------- | -------------------------- |
| `GET /movies`        | Público (la consigna no lo restringe) | -                          |
| `GET /movies/:id`    | Solo rol `USER`                       | 401 sin token, 403 `ADMIN` |
| `POST /movies`       | Solo `ADMIN`                          | 401 sin token, 403 `USER`  |
| `PATCH /movies/:id`  | Solo `ADMIN`                          | 401 sin token, 403 `USER`  |
| `DELETE /movies/:id` | Solo `ADMIN` (responde 204)           | 401 sin token, 403 `USER`  |

- El detalle es solo para `USER`, tal como lo dice la consigna ("Usuarios Regulares"): un `ADMIN` recibe 403.
- `GET /movies` acepta `page` (por defecto 1), `limit` (por defecto 10, máximo 100), `search` (por título, sin distinguir mayúsculas), `sortBy` (`title`, `releaseDate`, `episodeId`, `createdAt`) y `order` (`asc` o `desc`). Un valor inválido devuelve 400 `VALIDATION_FAILED`. La respuesta trae `data` y `meta` (`page`, `limit`, `total`, `totalPages`).
- `PATCH` es parcial y exige al menos un campo. Un id inexistente devuelve 404 y un id que no es UUID, 400.
- `releaseDate` se envía como fecha ISO 8601 (por ejemplo `1977-05-25`).

## Sincronización con Star Wars

Las películas se cargan desde la API pública de Star Wars (`https://swapi.dev/api/films/`, configurable con `SWAPI_BASE_URL`).

- `POST /api/v1/movies/sync` (solo `ADMIN`) ejecuta la sincronización y responde 200 con `{ "created": n, "updated": n }`. Sin token responde 401 y con rol `USER`, 403.
- Un cron ejecuta el mismo comando (`SYNC_CRON`, por defecto todos los días a las 03:00; un valor vacío lo desactiva). Cada ejecución, manual o por cron, queda registrada en la tabla `SyncRun`.
- Es idempotente: cada película se identifica por su `url` en la API externa (`externalId`), así que ejecutarlo dos veces no crea duplicados. Las películas creadas a mano no se tocan.
- `GET /api/v1/movies/sync/history` (solo `ADMIN`) lista las ejecuciones, de la más nueva a la más vieja, con `page` y `limit` como en el listado de películas. Cada una muestra el origen (`MANUAL` o `CRON`), el estado (`RUNNING`, `COMPLETED` o `FAILED`), `startedAt` y `finishedAt`, las cantidades `created` y `updated` y, si falló, el `errorCode`.
- Si ya hay una sincronización en curso responde 409 `SYNC_ALREADY_RUNNING`. El control es en memoria y asume una sola instancia de la API (limitación conocida).
- El cliente externo usa un timeout (`SWAPI_TIMEOUT_MS`), no sigue redirecciones, limita el tamaño de la respuesta, valida los datos que recibe y traduce sus fallas a códigos propios, sin filtrar detalles internos:

  | Falla de la API externa                                 | Respuesta                   |
  | ------------------------------------------------------- | --------------------------- |
  | Timeout                                                 | 504 `EXTERNAL_TIMEOUT`      |
  | No responde, 5xx o 429                                  | 503 `EXTERNAL_UNAVAILABLE`  |
  | Redirección, 4xx, respuesta inválida o demasiado grande | 502 `EXTERNAL_BAD_RESPONSE` |

## Seguridad HTTP y health check

- **Rate limit global** por IP: `RATE_LIMIT` requests cada `RATE_WINDOW_SECONDS` (por defecto 100 por minuto). Al superarlo responde 429 `RATE_LIMITED` con el header `Retry-After`. Corre antes de la autenticación. `sign-up` y `login` tienen además su límite más bajo (`AUTH_RATE_LIMIT`). El contador es en memoria y por IP: detrás de un proxy hay que configurar `trust proxy`, y con varias instancias cada una cuenta por separado.
- **Helmet** agrega las cabeceras de seguridad estándar. Solo `/docs` relaja la política de contenido, porque Swagger UI necesita scripts inline.
- **Tamaño del body**: `BODY_LIMIT` (por defecto `100kb`). Si se supera responde 413 `PAYLOAD_TOO_LARGE`.
- **CORS** está desactivado. Solo se habilita si se define `CORS_ORIGINS` con una lista de orígenes separados por coma; se permiten únicamente esos.
- **`GET /health`** informa el estado de la app y de la base de datos (`SELECT 1` con timeout de 1 s). Responde 200 con la base arriba y 503 `SERVICE_UNAVAILABLE` si no responde. Vive fuera de `/api/v1`, es público y no cuenta para el rate limit.

## Errores y trazabilidad

Toda respuesta de error tiene la forma:

```json
{
  "statusCode": 400,
  "code": "VALIDATION_FAILED",
  "message": "One or more fields failed validation.",
  "details": [{ "field": "email", "messages": ["email must be an email"] }],
  "traceId": "0b7e7c3e-6a53-4f3c-9d55-2f9d7d6b0a11"
}
```

- Los errores 5xx devuelven siempre un mensaje genérico; el detalle va solo al log.
- Cada respuesta incluye el header `X-Trace-Id`. Si el cliente envía uno válido (8 a 64 caracteres alfanuméricos o guiones) se reutiliza; si no, se genera.

## Pruebas y calidad

```bash
npm test            # tests unitarios y de endpoints
npm run test:cov    # con cobertura (falla por debajo del umbral configurado en jest.config.js)
npm run lint        # ESLint
npm run format:check
npm run build
```

La CI (`.github/workflows/ci.yml`) corre formato, lint, tests con cobertura y build en cada PR.
