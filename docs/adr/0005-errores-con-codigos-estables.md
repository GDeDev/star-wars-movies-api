# 0005. Errores con códigos estables

Estado: aceptada

## Contexto

Los clientes necesitan distinguir errores sin depender del texto del mensaje, y los 5xx no deben filtrar detalles internos.

## Decisión

Una única tabla `ErrorCode` define el código, el estado HTTP y la descripción. Las excepciones de dominio la usan, un filtro global arma el cuerpo `{ statusCode, code, message, details?, traceId }` y `GET /api/v1/errors` publica la misma tabla. Los 5xx devuelven un mensaje genérico; el detalle va solo al log. Cada respuesta lleva `X-Trace-Id`.

## Consecuencias

- Los códigos son parte del contrato: se agregan, no se renombran.
- Un solo lugar para mantener códigos, estados y documentación.
- Los errores de la API externa y del throttler se traducen a códigos propios.
