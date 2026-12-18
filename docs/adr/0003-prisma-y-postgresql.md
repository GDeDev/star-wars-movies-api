# 0003. PostgreSQL con Prisma

Estado: aceptada

## Contexto

Hace falta persistir usuarios, películas e historial de sincronizaciones, con migraciones versionadas y tipos fuertes.

## Decisión

PostgreSQL con Prisma. Los handlers dependen de puertos de repositorio (`MovieRepository`, `UserRepository`, `SyncRunRepository`) y Prisma solo aparece en las implementaciones de infraestructura.

## Consecuencias

- El esquema y las migraciones viven en `prisma/` y se aplican con `prisma migrate deploy`.
- Los tests de handlers y de HTTP usan repositorios en memoria, sin base de datos.
- Los errores de Prisma (`P2002`, `P2025`) se traducen a códigos propios en el filtro global.
