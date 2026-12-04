# ADR-0047: Sesiones activas, cerradas al instante

**Estado:** Aceptado · **Fecha:** 2026-12-04

## Contexto

La fase 33 (`docs/PLAN-ETAPA-4.md`) pide que cada usuario vea en _Mi cuenta_ dónde tiene la sesión abierta, como los dispositivos vinculados de WhatsApp, y pueda cerrar cualquiera, una o todas las demás. Reglas:

- **Datos:** sin la dirección IP.
- **Alcance:** cada quien, solo las suyas; ni el superadmin ve las de otros.
- **Bitácora:** cada cierre queda registrado.

Hasta ahora no había una tabla de sesiones:

- Una sesión era el `session_id` que comparten sus tokens de refresco (ADR-0013, ADR-0029).
- Cerrarla revocaba esa cadena.
- El token de acceso (JWT, 15 minutos) no decía de qué sesión era, ni se revisaba contra la base, así que un dispositivo cerrado seguía entrando hasta que vencía su token de acceso. Lo mismo pasaba al desactivar a un usuario o al cambiar la contraseña.

El administrador decidió el 4 de diciembre de 2026:

- Que cerrar una sesión la deje fuera **al instante**.
- Que a la bitácora vayan **solo los cierres desde _Mi cuenta_**. «Cerrar sesión» de siempre no, como tampoco se registra entrar.

## Decisión

### Qué se guarda

- **Tabla `user_session`:** el id de la sesión (el mismo `session_id` de sus tokens), el usuario, cuándo empezó y el navegador y el sistema («Chrome», «Android»).
  - Los lee `describeDevice`, un intérprete pequeño del `User-Agent`, en el dominio y sin librería.
  - Nunca se guarda la IP ni el `User-Agent` crudo: bastan para reconocer un dispositivo y no para identificar a un vecino.
- **Lo que se deduce de los tokens no se guarda dos veces:**
  - Una sesión está **abierta** mientras tiene un token activo, la cabeza de su cadena: sin rotar, sin revocar y sin vencer.
  - Su **última actividad** es cuándo se emitió esa cabeza, en el último refresco (con la precisión del token de acceso, 15 minutos).
  - Así no hay un estado «abierta» que pueda desincronizarse de la cadena.
- **Sin llave foránea entre `refresh_token.session_id` y `user_session`:** una versión anterior a la que se regrese (ADR-0029) sigue creando sesiones sin escribir `user_session`. Esas sesiones, y las que ya estaban abiertas antes de esta versión, aparecen como «Dispositivo desconocido».
  - La migración rellena `user_session` con las sesiones abiertas, con su token más antiguo como inicio.
- **El job nocturno `purge-expired-sessions`** borra también las sesiones que ya no tienen tokens.

### El token de acceso dice su sesión y cada petición la revisa

- **El JWT lleva `sid`,** el id de su sesión.
- **`AccessTokenGuard` llama a `VerifyAccess`:** valida el JWT y pregunta si su sesión sigue abierta (`RefreshTokenRepository.isSessionOpen`, una consulta indexada por petición).
  - Una sesión cerrada, desde _Mi cuenta_, al salir, por un cambio o restablecimiento de contraseña o por desactivar al usuario, queda fuera en la siguiente petición.
- **Un token sin `sid`,** de antes de esta versión, se rechaza con 401. La app renueva sola y recibe uno con su sesión, así que el cambio no se nota.
- **`@CurrentSessionId()`** da al controlador la sesión de quien llama, para marcar «Este dispositivo».

### Casos de uso (identity)

- **`ListSessions`:** las sesiones abiertas de quien llama, la más reciente primero, con la suya marcada.
- **`CloseSessions.one`:** una sesión, incluida la propia si así se pide.
- **`CloseSessions.others`:** todas menos la de quien llama.
  - Revocan la cadena con el mecanismo de siempre (`revokeSession`).
  - Cada cierre queda en la bitácora como `SESSION_CLOSED`. La entidad es `session`, su etiqueta es el dispositivo («Chrome en Android») y se registran su navegador, su sistema y cuándo empezó.
- **Una sesión que no es de quien llama, o ya cerrada,** responde `SESSION_NOT_FOUND`, también al superadmin: nadie se entera de las sesiones de otros.
- **Rutas:**
  - `GET /api/account/sessions`;
  - `DELETE /api/account/sessions/:id`;
  - `POST /api/account/sessions/close-others`.

### Pantalla

- **_Mi cuenta → Sesiones abiertas_:** cada dispositivo con su navegador y sistema, cuándo empezó y su última actividad; el propio, marcado «Este dispositivo».
- **«Cerrar»** en cada otro, y **«Cerrar las demás sesiones»** cuando hay más de una. Ambos piden confirmación.

## Consecuencias

- **Cada petición con sesión hace una consulta más a la base.** Para un edificio de 10 deptos es despreciable; a cambio, cerrar una sesión, salir, cambiar la contraseña o desactivar a alguien surten efecto de inmediato.
- **La última actividad se mueve cada 15 minutos,** al ritmo de los refrescos, no con cada petición: no hay una escritura por petición.
- **Un dispositivo que se queda sin `User-Agent` reconocible** (un navegador raro) aparece como el que sí se reconoció, o «Dispositivo desconocido». No se intenta adivinar más.
