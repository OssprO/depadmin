# La API

Una API REST en JSON, bajo `/api`, que solo usa la app web. Las rutas de este capítulo se leen de los controladores al imprimir el manual; su descripción, en español, está en `packages/manuals/src/technical/descriptions.ts`, y una prueba falla si una ruta nueva no tiene la suya.

## Las convenciones

- **La autenticación va por defecto:** cada ruta pide un token de acceso `Bearer`, salvo las marcadas como públicas (`@Public()`). Quién llama sale de `@CurrentActor()`.
- **Los permisos los revisa el caso de uso,** con las políticas del dominio, no la ruta. Por eso la columna «Qué hace» dice quién puede llamarla cuando no es cualquiera con sesión.
- **Las rutas que funcionan antes de aceptar los términos** se marcan con `@BeforeTerms()`. Cualquier otra responde 403 `TERMS_NOT_ACCEPTED` mientras la cuenta tenga una versión por aceptar.
- **Los cuerpos y las consultas se validan con los contratos Zod** de `packages/shared` (`ZodValidationPipe`); uno inválido responde 400 `VALIDATION_FAILED`.
- **Los errores son RFC 9457** (Problem Details), con un `code` estable: 401 sin sesión, 403 sin permiso, 404 no existe, 409 en conflicto con el estado (un mes cerrado, una semana ya pagada), 422 contra una regla del dominio, 429 por exceder un límite.
- **El dinero viaja en centavos enteros,** las fechas como `YYYY-MM-DD` y los meses como `YYYY-MM`.
- **Los límites de peticiones** van por IP, con el guard de Throttler: el inicio de sesión cuenta IP y usuario. Cada depto tiene su propio internet, así que una IP es un hogar.
- **Los archivos** (PDF, CSV, comprobantes) se descargan con la sesión, como cualquier ruta, con `Cache-Control: private` y `nosniff`.

## Cómo leer las tablas

Cada fila dice el método y la ruta, qué hace, y en letra pequeña cómo se llega: pública o con sesión, si funciona antes de aceptar los términos, su límite de peticiones y el contrato Zod que valida lo que recibe.
