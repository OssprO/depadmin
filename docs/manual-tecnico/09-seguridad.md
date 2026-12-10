# Cómo se protege

Un resumen de las defensas, por capa. El capítulo siguiente es la revisión contra OWASP ASVS, con lo que se corrigió en cada fase, y la auditoría de la etapa 4 está en `docs/AUDITORIA-ETAPA-4.md`.

## Las cuentas y las sesiones

- **Las contraseñas se guardan con argon2id,** con los parámetros mínimos de OWASP; una temporal se cambia al entrar ([ADR-0013](../adr/0013-identidad-y-sesion.md)).
- **El token de acceso dura 15 minutos** y vive solo en la memoria del navegador. Lo firma la API con HS256 y `JWT_SECRET`.
- **El de renovación dura 30 días,** viaja en una cookie httpOnly, `Secure` y `SameSite=Strict`, y rota en cada uso. Si un token ya usado vuelve, la sesión se revoca entera, salvo en los 30 segundos de gracia que cubren una respuesta perdida.
- **Solo se guarda el SHA-256 de cada token** y de cada enlace de un solo uso, nunca el valor.
- **El inicio de sesión tiene un límite** por IP y usuario, y la recuperación de contraseña responde igual exista o no la cuenta, con su propio límite silencioso por usuario.
- **Cada quien ve y cierra sus sesiones** ([ADR-0047](../adr/0047-sesiones-activas.md)); de cada dispositivo solo se guardan el navegador y el sistema, nunca la IP.
- **Desactivar una cuenta o restablecer su contraseña** cierra sus sesiones al instante.

## Los permisos

- **Se deciden en el dominio,** no en las rutas: `WriteAccessPolicy` para escribir en un mes, y las políticas de cada módulo para lo demás. Así una ruta nueva no puede saltárselos por olvido.
- **Las cuentas de solo lectura nunca escriben,** y no ven la agenda de los vecinos.
- **El superadmin no toma las decisiones del edificio** ni emite recibos; cada cosa que hace queda en la bitácora con su cuenta.

## Los datos

- **La bitácora no se puede editar** ni desde la app: lo impide la base de datos.
- **Los datos personales se reducen al mínimo:** los correos no llevan importes ni nombres, la bitácora guarda los teléfonos y las contraseñas como «cambiado», y los PDF y el CSV no llevan teléfonos.
- **Los archivos subidos se revisan por sus bytes,** no por su nombre, y las fotos se recodifican sin metadatos. Se descargan en un sandbox, sin que el navegador adivine su tipo.
- **Los recibos van firmados por la app** (PAdES con sello de tiempo) y llevan un código QR para comprobarlos; la página de verificación no dice de quién son ([ADR-0044](../adr/0044-firma-de-los-recibos.md)).

## La red y el navegador

- **Solo HTTPS:** el nginx del VPS termina TLS con Let's Encrypt, con HSTS, y responde 444 a cualquier nombre que no sea el de la app.
- **Una CSP estricta,** sin `eval` ni scripts en línea, y las cabeceras de seguridad de `infra/web/security-headers.conf`.
- **La API confía solo en los proxies de `TRUST_PROXY`** para saber la IP del cliente.

## La operación

- **Los respaldos se cifran con restic,** cada noche, en el VPS y en Backblaze B2. Se prueba restaurarlos cada tres meses.
- **CI audita las dependencias de producción** (`pnpm audit --prod`), y Dependabot propone las actualizaciones.
- **Un despliegue que no arranca sano** regresa solo a la versión anterior.
