# Plan técnico

## Stack

| Tema | Decisión | Por qué |
|------|----------|---------|
| Framework | NestJS + TypeScript estricto | Lo pide la consigna |
| Base de datos | PostgreSQL con Prisma | Tipado fuerte y migraciones versionadas |
| Auth | `@nestjs/jwt` + `@nestjs/passport` (estrategia JWT) + bcrypt | Estándar de Nest |
| CQRS | `@nestjs/cqrs` en movies y sync | Separa lecturas de escrituras y facilita testear cada handler |
| Cron | `@nestjs/schedule` | Dispara el mismo comando de sync que el endpoint |
| Cliente HTTP | `@nestjs/axios` | Se mockea fácil en tests |
| Validación | `class-validator` + `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`) | Evita campos no esperados, como un rol en el sign-up |
| Docs | `@nestjs/swagger` en `/docs` + export a `docs/openapi.json` | R11 |
| Seguridad | `helmet`, `@nestjs/throttler` | P2 |
| Health | `@nestjs/terminus` | P3 |
| Tests | Jest + Supertest | Unitarios por handler y guard; matriz de permisos HTTP |
| Config | `@nestjs/config` con validación del esquema de entorno | Falla al arrancar si falta algo |

## Origen de datos externos

API pública de Star Wars `https://swapi.dev/api/films/` (verificada: responde 200 con 6 películas y certificado válido), con la URL base configurable por variable de entorno. Cada película externa se identifica por su `url` (`externalId`), clave del upsert que hace el sync idempotente. Campos que se mapean: `title`, `episode_id`, `opening_crawl`, `director`, `producer`, `release_date`.

## Arquitectura

Capas hexagonales livianas, sin abstracciones de un solo uso:

```
src/
  auth/             controller, guards, estrategia JWT, commands (sign-up, login)
  users/            entidad, repositorio
  movies/
    domain/         entidad, puerto del repositorio
    application/    commands (create, update, delete) y queries (list, get)
    infrastructure/ controller, repositorio Prisma
  star-wars-sync/
    cliente de la API externa, comando de sync (endpoint y cron), historial de ejecuciones
  health/
  errors/           catálogo de códigos, excepciones de dominio, filtro global, endpoint /errors
  shared/           config, pipe de validación, trace id, decoradores (@Roles)
prisma/             schema, migraciones, seed
```

- Los controllers solo traducen HTTP a commands y queries.
- Los handlers contienen la lógica de negocio y dependen de un puerto de repositorio, no de Prisma.
- Los roles se aplican con `@Roles()` y un `RolesGuard` global tras el `JwtAuthGuard`; las rutas públicas se marcan con `@Public()`.

## Flujo del sync (R9)

1. `POST /movies/sync` (ADMIN) o el cron ejecutan el mismo comando `SyncMovies`.
2. Si ya hay un sync en curso (guarda en memoria, una sola instancia), responde 409 `SYNC_ALREADY_RUNNING`.
3. Crea un `SyncRun` en `RUNNING`, trae las películas, hace upsert por `externalId` y cierra en `COMPLETED` con las cantidades, o en `FAILED` con el código de error.
4. El endpoint responde 200 con las cantidades; si la API externa falla, responde 502/503/504 y el run queda `FAILED`.

## Errores (P8, P9, P11)

- Una única tabla de códigos (`ErrorCode`) con estado HTTP y descripción. Las excepciones de dominio usan esos códigos y `GET /api/v1/errors` los publica desde la misma tabla, sin duplicar.
- Un filtro global arma el cuerpo `{ statusCode, code, message, details?, traceId }`:
  - 4xx: mensaje de negocio o validación.
  - 5xx: mensaje genérico; el detalle va solo al log.
  - Errores de Prisma (`P2002` → 409, `P2025` → 404) y de la API externa (502/503/504) se traducen a códigos propios, sin filtrar mensajes internos.
  - El 429 del throttler se traduce a `RATE_LIMITED`.
- `X-Trace-Id` por middleware: se acepta el id entrante solo si pasa una validación estricta, o se genera uno.
- Logs con el `Logger` de Nest y una sola línea por error; nunca se loguean body, headers ni token.

## Modelo de datos

- `User`: id, email (único), passwordHash, role (USER | ADMIN), createdAt.
- `Movie`: id, externalId (único, nulo para las creadas a mano), title, episodeId, openingCrawl, director, producer, releaseDate, createdAt, updatedAt.
- `SyncRun`: id, trigger (MANUAL | CRON), status (RUNNING | COMPLETED | FAILED), errorCode, created, updated, startedAt, finishedAt.

## Seguridad

- Contraseñas con bcrypt.
- JWT con secreto y expiración desde el entorno.
- El rol nunca se acepta desde el request.
- `.env` nunca se commitea; se versiona `.env.example`.
- Las respuestas no incluyen `passwordHash`.
- Errores de login genéricos, para no filtrar si el email existe.

## Pruebas

- Handlers: casos felices y de error.
- Guards: 401 y 403 por rol.
- Matriz de permisos HTTP con Supertest sobre un módulo de testing con repositorios mockeados: cada ruta y cada rol.
- Filtro de errores: forma del cuerpo, 5xx genérico, traducción de Prisma y del 429.
- Sync: idempotencia, 409 por ejecución en curso y fallas de la API externa, con esta mockeada.
- La CI corre lint, test y build.
