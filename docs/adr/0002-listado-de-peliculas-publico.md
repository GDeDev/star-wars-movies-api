# 0002. El listado de películas es público

Estado: aceptada

## Contexto

La consigna restringe el detalle y las escrituras, pero no dice nada sobre el listado.

## Decisión

`GET /movies` es público (`@Public()`). Lo que la consigna no restringe, no se restringe.

## Consecuencias

- Cualquiera puede explorar el catálogo sin registrarse.
- El listado queda cubierto por el rate limit global y por la paginación con máximo de 100 por página.
- Si se quisiera protegerlo, basta quitar `@Public()`.
