# 0001. El detalle de una película es solo para el rol USER

Estado: aceptada

## Contexto

La consigna dice que el endpoint de detalle es para "Usuarios Regulares" y que crear, actualizar y borrar es para "Administradores". No dice qué pasa cuando un administrador pide el detalle.

## Decisión

`GET /movies/:id` exige rol `USER`. Un `ADMIN` recibe 403. Se aplica la consigna al pie de la letra.

## Consecuencias

- La matriz de permisos es literal y se verifica con tests HTTP por cada ruta y rol.
- Un administrador que quiera ver una película usa el listado. Si el producto necesitara otra cosa, el cambio es una línea en `@Roles()` y un test.
