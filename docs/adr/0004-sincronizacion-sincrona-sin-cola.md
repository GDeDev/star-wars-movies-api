# 0004. Sincronización síncrona, sin cola

Estado: aceptada

## Contexto

La sincronización trae seis películas de una API externa. Podría ir a una cola de trabajos, pero el volumen no lo justifica.

## Decisión

El endpoint y el cron ejecutan el mismo comando `SyncMovies` de forma síncrona. Un cerrojo en memoria evita ejecuciones simultáneas (409 `SYNC_ALREADY_RUNNING`) y cada ejecución queda registrada en `SyncRun`. El upsert por `externalId` la hace idempotente.

## Consecuencias

- Menos piezas móviles: sin Redis ni worker aparte.
- Limitación conocida: el cerrojo es por proceso, así que asume una sola instancia de la API. Con varias instancias haría falta un lock en la base (por ejemplo un advisory lock de PostgreSQL).
- Si la API externa tarda, la request del admin espera hasta el timeout (`SWAPI_TIMEOUT_MS`).
