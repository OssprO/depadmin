# Auditoría integral (fase 43)

**Fecha:** 2026-12-04 · **Versión revisada:** v1.10.0 en producción y `develop` en `d189af1` (fase 38 incluida) · **Alcance:** la API, la SPA, la base de datos, el despliegue en https://depadmin.osspro.site y el VPS que lo aloja.

La fase 43 (`docs/PLAN-ETAPA-4.md`) revisa todo otra vez, con la app terminada, y arregla lo que encuentre. Este documento es el entregable: cada hallazgo con su gravedad, su arreglo y dónde se arregla. Va en el PR **43a**, junto con las herramientas nuevas de pruebas. Los arreglos van en PRs propios:

| PR      | Qué arregla                                                                       |
| ------- | --------------------------------------------------------------------------------- |
| **43b** | Seguridad del código: caché de la API, contraseñas comunes, límites, dependencias |
| **43c** | Pruebas de punta a punta por rol y las brechas que dejó la mutación               |
| **43d** | Operación: `backup.sh`, el simulacro de restauración y los documentos             |
| **43e** | Buenas prácticas: reglas de lint, código muerto, cobertura del frontend           |
| **VPS** | Lo que solo el administrador puede hacer en el VPS o en el DNS, paso a paso       |

**Gravedad:**

- **Alta:** se puede explotar hoy, o deja al edificio sin algo que necesita.
- **Media:** debilita una defensa que ASVS nivel 2 pide.
- **Baja:** mejora menor o defensa en profundidad.
- **Informativa:** se revisó y no hace falta cambiar nada, con la razón.

## 1. Resumen

| Gravedad    | Hallazgos |
| ----------- | --------- |
| Alta        | 2         |
| Media       | 8         |
| Baja        | 8         |
| Informativa | 4         |

**Lo más importante:**

- **El VPS expone un Strapi en el puerto 1337 por HTTP sin cifrar.** Es de BrewerMap, otro proyecto del administrador que comparte la máquina (S-01); su arreglo se sigue allá, con el cambio de despliegue de ese proyecto.
- **El correo sigue sin configurarse,** así que no hay recuperación de contraseña ni avisos por correo (O-01).

El código de DepAdmin no tiene hallazgos altos. Los medios son defensas que ASVS nivel 2 pide y que el nivel 1 (`docs/SEGURIDAD.md`) no exigía.

## 2. Cómo se revisó

- **Seguridad, contra OWASP ASVS 4.0 nivel 2,** leyendo el código:
  - autenticación y sesiones (`identity`);
  - autorización: un script listó cada caso de uso que escribe y si revisa permisos;
  - límites de peticiones, CSP y encabezados, subida de archivos;
  - cada consulta SQL escrita a mano;
  - secretos: `gitleaks` sobre los 175 commits del historial;
  - dependencias (`pnpm audit`).
- **Producción, desde fuera, con autorización del administrador:**
  - `curl` a los encabezados;
  - `testssl.sh` 3.2 al TLS;
  - `nmap` a los 65 535 puertos TCP del VPS, despacio, porque el firewall del proveedor corta los escaneos rápidos;
  - `dig` al DNS.
- **Funcionamiento:**
  - pruebas de propiedades con `fast-check` para el reparto de pagos y el dinero;
  - pruebas de mutación del dominio con Stryker.
- **Buenas prácticas:**
  - cobertura del frontend;
  - `knip` para el código muerto;
  - una corrida de prueba con las reglas estrictas de `typescript-eslint`.

## 3. Seguridad

### Lo que se revisó y cumple

| Área (ASVS 4.0)      | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V2 Autenticación     | Argon2id con los parámetros de OWASP (19 MiB, 2 iteraciones). Un usuario que no existe tarda lo mismo que una contraseña equivocada (se verifica contra un hash de relleno) y recibe el mismo error. 5 intentos por minuto por IP y usuario.                                                                                                                                                                               |
| V3 Sesiones          | JWT HS256 de 15 minutos, con algoritmo, emisor y audiencia fijos al verificar, y la sesión (`sid`) revisada en cada petición (fase 33). Refresco rotado, con detección de reutilización. Cookie `httpOnly`, `Secure`, `SameSite=Strict`, limitada a `/api/auth`.                                                                                                                                                           |
| V4 Control de acceso | Todas las rutas piden sesión salvo las públicas: login, refresco, salida, recuperación, la paleta, los términos, la baja de correos, la verificación de recibos, la salud y los errores del navegador. Cada caso de uso que escribe revisa permisos; los tres de `billing` que no lo hacen solo los llaman casos de uso que ya revisaron. Las rutas privadas «del usuario actual» no llevan id (sesiones, conteo de caja). |
| V5 Validación y SQL  | Esquemas Zod en cada entrada. Las 12 consultas SQL escritas a mano usan plantillas parametrizadas de Prisma; la única pieza sin parámetro (`FOR UPDATE`/`FOR SHARE`) sale de dos literales fijos.                                                                                                                                                                                                                          |
| V7 Errores y logs    | Un 500 responde `INTERNAL_ERROR` sin detalle. Los logs ocultan `Authorization`, `Cookie` y `Set-Cookie`.                                                                                                                                                                                                                                                                                                                   |
| V9 Comunicaciones    | TLS **A+** en `testssl.sh`: solo TLS 1.2 y 1.3, todas las suites con secreto hacia adelante (AEAD), certificado ECDSA P-256 de Let's Encrypt con Certificate Transparency, HSTS de un año. Ninguna vulnerabilidad conocida (Heartbleed, ROBOT, POODLE, SWEET32…).                                                                                                                                                          |
| V12 Archivos         | Hasta 10 MB, un archivo por petición, tipo revisado por sus bytes, fotos recodificadas sin metadatos, servidos con `nosniff`, `CSP: sandbox` y `Cache-Control: private`.                                                                                                                                                                                                                                                   |
| V14 Configuración    | CSP de la SPA sin `unsafe-inline` ni `eval`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`. El HTML de los correos escapa todo lo que escribe un usuario. El frontend no usa `innerHTML` ni `eval`.                                                                                                                                                              |
| Secretos             | `gitleaks` encontró 7 coincidencias en el historial; las 7 son falsos positivos: secretos de prueba (`test/support/app.ts`, specs) y un token de ejemplo de la plantilla de Nest en un README antiguo. `.env` nunca se subió.                                                                                                                                                                                              |
| Dependencias         | `pnpm audit --prod`: ninguna vulnerabilidad en lo que corre en producción.                                                                                                                                                                                                                                                                                                                                                 |
| Puertos              | DepAdmin solo necesita 22, 80 y 443. La API (3000) y PostgreSQL (5432) no se alcanzan desde fuera.                                                                                                                                                                                                                                                                                                                         |

### Hallazgos

| Id   | Gravedad    | Hallazgo                                                                                                                                                                                                                                                                                                          | Arreglo                                                                                                                                                                                                  | Dónde |
| ---- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| S-01 | Alta        | **El puerto 1337 del VPS está abierto a internet** con un Strapi (otro proyecto) que responde por **HTTP sin cifrar** y lleva a su `/admin`. Sus contraseñas viajan en claro, y quien lo comprometa tiene la máquina donde viven la base y los respaldos de DepAdmin. Docker publica puertos por encima de `ufw`. | Publicar el contenedor solo en `127.0.0.1` (`127.0.0.1:1337:1337`) y servirlo por el nginx del VPS con HTTPS, o cerrar el puerto en el firewall del proveedor. Comprobar con `nmap -p 1337` desde fuera. | VPS   |
| S-02 | Media       | **Las respuestas JSON de la API no dicen `Cache-Control: no-store`**, salvo el login, el refresco, las descargas y la creación de usuarios. La agenda (teléfonos), las sesiones, el conteo de caja y los estados de cuenta pueden quedar en la caché de un navegador compartido (ASVS 8.2.1).                     | Un middleware en `configureApp` que ponga `no-store` en todo `/api` salvo donde la ruta fije el suyo.                                                                                                    | 43b   |
| S-03 | Media       | **No se rechazan las contraseñas comunes o filtradas** (ASVS 2.1.7): «1234567890» o «contraseña1» pasan, porque solo se pide el largo.                                                                                                                                                                            | Una lista local de las contraseñas más usadas en `packages/shared`, revisada al elegir y al cambiar la contraseña, sin llamar a un servicio externo.                                                     | 43b   |
| S-04 | Baja        | **El refresco y la salida, públicos, no tienen límite de peticiones.** El token es de 256 bits, así que no se adivina, pero nada frena a quien los llame en bucle.                                                                                                                                                | Un límite generoso por IP (por ejemplo 60 por minuto).                                                                                                                                                   | 43b   |
| S-05 | Baja        | **9 avisos en dependencias de desarrollo** (2 altos): `minimatch` (ESLint), `glob` (Testcontainers), `systeminformation` (CLI de shadcn), `terser` (Vite). Ninguna llega a producción.                                                                                                                            | Actualizar, o fijar versiones corregidas con `pnpm.overrides`.                                                                                                                                           | 43b   |
| S-06 | Baja        | **El nginx del VPS anuncia su versión** (`Server: nginx/1.24.0 (Ubuntu)`). El nginx del contenedor ya la oculta.                                                                                                                                                                                                  | `server_tokens off;` en el `http {}` del nginx del VPS (`docs/DESPLIEGUE.md` §5).                                                                                                                        | VPS   |
| S-07 | Baja        | **El dominio no tiene registro CAA,** así que cualquier autoridad puede emitir un certificado para él.                                                                                                                                                                                                            | `osspro.site. CAA 0 issue "letsencrypt.org"` en Namecheap.                                                                                                                                               | VPS   |
| S-08 | Baja        | **Por IP, o sin SNI, el VPS responde con otro sitio** (el certificado de `app.brewermap.com` y su página). No afecta a DepAdmin, pero muestra qué más vive en la máquina.                                                                                                                                         | Un `default_server` en el nginx del VPS que cierre la conexión (`return 444;` y `ssl_reject_handshake on;`).                                                                                             | VPS   |
| S-09 | Informativa | `testssl.sh` marca **BREACH** porque `/` va comprimido con gzip. Es HTML estático sin secretos, y ninguna respuesta de la API mezcla un token con algo que mande el atacante.                                                                                                                                     | Ninguno.                                                                                                                                                                                                 | —     |
| S-10 | Informativa | `/api/health` es público y dice la versión y cuánto lleva arriba. La versión ya se ve en la app («Estado del sistema»), y UptimeRobot necesita la ruta.                                                                                                                                                           | Ninguno.                                                                                                                                                                                                 | —     |
| S-11 | Informativa | El texto `detail` de un 403 menciona el id interno de quien llama («User … can only read»). Es su propio id; la app muestra el mensaje por su código.                                                                                                                                                             | Ninguno.                                                                                                                                                                                                 | —     |
| S-12 | Informativa | Sin grapado OCSP: el certificado de Let's Encrypt ya no trae dirección OCSP (dejaron OCSP en 2025).                                                                                                                                                                                                               | Ninguno.                                                                                                                                                                                                 | —     |

## 4. Funcionamiento

### Pruebas de propiedades

`fast-check` genera cientos de casos al azar (hasta 30 cargos de meses y tipos distintos y hasta 30 pagos, algunos el mismo día) y comprueba en `backend/src/modules/billing/domain/payment-allocation.property.spec.ts`:

- **No se pierde ni se inventa un centavo:** lo repartido más el adelanto es lo pagado.
- **Se cubre exactamente lo menor** entre lo que se debe y lo que se pagó.
- **Ningún límite se pasa:** ningún cargo recibe más que su importe y ningún pago reparte más que el suyo.
- **Primero lo más viejo:** ningún cargo recibe dinero mientras uno anterior sigue pendiente, y mientras algo se deba no queda adelanto.
- **No importa el orden** en que lleguen las filas.
- **`Money`:** suma y resta exactas en cualquier orden, y cualquier importe escrito con dos decimales se lee como sus centavos exactos.

**Resultado:** las 7 propiedades pasan. No apareció ningún caso que rompiera el reparto.

### Pruebas de mutación

Stryker (`pnpm --filter @depadmin/backend test:mutation`, `backend/stryker.config.mjs`) muta el dominio y el shared kernel y corre las pruebas unitarias contra cada mutante. No corre en CI porque tarda cerca de una hora.

**Resultado: 88.56%** (3 028 de 3 419 mutantes muertos, 11 de ellos por tiempo; 371 sobreviven y 20 no los alcanza ninguna prueba). El umbral `break` queda en 85: una corrida por debajo falla.

| Módulo (dominio) | Puntaje | Módulo (dominio) | Puntaje |
| ---------------- | ------- | ---------------- | ------- |
| `settings`       | 77.0%   | `reminders`      | 89.0%   |
| `shifts`         | 82.7%   | `tools`          | 89.6%   |
| `contacts`       | 83.1%   | `legal`          | 90.2%   |
| `units`          | 83.6%   | `cashbook`       | 90.8%   |
| `history`        | 84.7%   | `mail`           | 91.3%   |
| `governance`     | 85.3%   | `identity`       | 92.2%   |
| `files`          | 87.1%   | `appearance`     | 92.3%   |
| `reports`        | 87.1%   | shared kernel    | 92.7%   |
|                  |         | `notices`        | 93.6%   |
|                  |         | `billing`        | 95.6%   |

| Id   | Gravedad | Hallazgo                                                                                                                                                                                                                                                                                                                                                                                                 | Arreglo                                                                                                                          | Dónde |
| ---- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----- |
| F-02 | Media    | **Las pruebas no atrapan 391 cambios del dominio.** Los archivos con más mutantes vivos son `governance/domain/reform.ts` (42), `shifts/domain/temporary-delegation.ts` (30), `history/domain/paper-sheet.ts` (27), `settings/domain/voting-rules.ts` (24) y `identity/domain/user.ts` (19). Muchos son mensajes de error y límites de validación (un `>` por `>=`) que ninguna prueba toca en su borde. | Pruebas en el borde de cada límite y reglas de esos cinco archivos, empezando por `settings`, hasta pasar de 90% en cada módulo. | 43c   |

### Pruebas de punta a punta por rol

| Id   | Gravedad | Hallazgo                                                                                                                                                                                                                                          | Arreglo                                                                                                                                   | Dónde |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| F-01 | Media    | **No hay un recorrido de navegador por rol.** Los permisos tienen pruebas unitarias y de API, pero ninguna prueba recorre con el navegador lo que cada rol ve y lo que se le niega: lector, dueño sin turno, administrador en turno y superadmin. | `e2e/tests/roles.spec.ts`: por cada rol, el menú que ve, una escritura que se le permite y una que se le niega, en pantalla y por la API. | 43c   |

## 5. Buenas prácticas

| Id   | Gravedad | Hallazgo                                                                                                                                                                                                                                                                                                                                                                  | Arreglo                                                                                                                                                                | Dónde    |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| B-01 | Media    | **El frontend no tenía un mínimo de cobertura.** Medida: 91% de sentencias, 84% de ramas, 89% de funciones y 93% de líneas. Lo menos cubierto: `ReformList.tsx` (0%: se usa en Reglamento y Parámetros pero ninguna prueba la dibuja), `prepare-upload.ts` (37%), `audit/labels.ts` (42%).                                                                                | **Ya en 43a:** piso de 90/82/87/90 en `frontend/vitest.config.ts`, y CI corre la cobertura de backend y frontend. **En 43e:** pruebas para esos tres, y subir el piso. | 43a, 43e |
| B-02 | Baja     | **Las reglas estrictas de `typescript-eslint` (`strictTypeChecked`) darían 973 avisos.** 340 son `!` (casi todos en pruebas), 309 `no-confusing-void-expression` y 233 `restrict-template-expressions`, que son de estilo. Las que sí atrapan errores son pocas: `no-unnecessary-condition` (37), `no-deprecated` (10), `no-misused-spread` (4), `no-dynamic-delete` (3). | Activar esas cuatro reglas y corregir lo que marquen; dejar las de estilo fuera.                                                                                       | 43e      |
| B-03 | Baja     | **`knip` no encontró archivos sin usar,** pero sí dependencias sin uso (`cn` en el frontend, que ni siquiera se importa; `testcontainers` y `@types/pg` en el backend) y unas 60 constantes y 57 tipos exportados que solo usa su archivo o sus pruebas.                                                                                                                  | Quitar las dependencias. Dejar de exportar lo que no sea contrato de un módulo, salvo lo que las pruebas necesitan.                                                    | 43e      |
| B-04 | Baja     | **La carpeta temporal de Stryker y sus reportes** se colaban en ESLint y en git.                                                                                                                                                                                                                                                                                          | **Ya en 43a:** fuera de ESLint (`eslint.config.js`) y de git (`.gitignore`).                                                                                           | 43a      |

## 6. Operación

| Id   | Gravedad | Hallazgo                                                                                                                                                                                                                                                                          | Arreglo                                                                                                                                                                                    | Dónde     |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| O-01 | Alta     | **El correo sigue sin configurarse.** `GET /api/auth/password-recovery` responde `available: false` y el dominio no tiene SPF, DKIM ni DMARC. Sin correo no hay «¿Olvidaste tu contraseña?», ni avisos, recordatorios o votaciones por correo, y los mensajes esperan en la cola. | La cuenta de Resend y los registros DNS (`docs/DESPLIEGUE.md` §10), con DMARC al menos en `p=none` y un buzón para sus reportes.                                                           | VPS       |
| O-02 | Media    | **`backup.sh` no revisa a quién pertenecen los archivos** antes de llamar a restic. Una línea vieja en el crontab de root dejó archivos de root en el repositorio y tumbó el despliegue de v1.4.0 (30 de noviembre de 2026).                                                      | Revisar con `find ! -user` antes de restic, terminar con el `chown` exacto que hace falta, y una nota de «siempre como `deploy`, nunca con `sudo`» en `DESPLIEGUE.md` §9 y `OPERACION.md`. | 43d       |
| O-03 | Media    | **No hay registro de un simulacro de restauración reciente desde B2.** El único se hizo al configurar los respaldos (24 de noviembre de 2026), antes de los archivos adjuntos y las tablas nuevas.                                                                                | El administrador corre en el VPS la restauración de prueba de `docs/OPERACION.md` §4 (`./restore-test.sh`), paso a paso, y se anota aquí la fecha, el snapshot y el tiempo.                | 43d + VPS |
| O-04 | Media    | **Todavía no hay suplente del superadmin** (`docs/OPERACION.md` §6). Si el administrador no está, nadie puede reabrir un mes, restablecer una contraseña ni desplegar.                                                                                                            | Que el administrador elija a alguien; luego se crea su acceso y se escribe en `OPERACION.md`. No es código.                                                                                | VPS       |

## 7. Seguimiento

Cada PR de arreglo marca aquí sus hallazgos como resueltos, con su número.

| Id   | Estado                                                                                                                                                                                                                                                                                                                                                 | PR  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| F-01 | Resuelto: `e2e/tests/roles.spec.ts` recorre al lector, a un dueño sin turno, al administrador en turno y al superadmin (menú, botones de escritura y negativas de la API)                                                                                                                                                                              | 43c |
| F-02 | Resuelto: 95.53% (de 88.56%), umbral `break` en 92. Se excluyeron las mutaciones de textos (`StringLiteral`): un mensaje de error va a los logs y su código ya se prueba con `withCode`. Nuevas pruebas en los bordes de `settings` (77% → 99%), `Reform` (sus estados), las hojas de papel y los recordatorios. Solo `reminders` queda bajo 90% (89%) | 43c |
| S-01 | Fuera del alcance: es de BrewerMap, que lo arregla con su nuevo despliegue                                                                                                                                                                                                                                                                             | —   |
| S-02 | Resuelto: `no-store` en toda respuesta de la API (`configureApp`); los adjuntos conservan el suyo                                                                                                                                                                                                                                                      | 43b |
| S-03 | Resuelto: `PASSWORD_TOO_COMMON` al cambiar o recuperar la contraseña, contra 9 155 contraseñas de 10 o más caracteres (NCSC vía SecLists, más algunas en español) y el propio usuario                                                                                                                                                                  | 43b |
| S-04 | Resuelto: 300 por minuto por IP en el refresco y la salida                                                                                                                                                                                                                                                                                             | 43b |
| S-05 | En parte: sin avisos altos. Quedan 4 moderados (`minimatch` < 11 dentro de Stryker, `glob` dentro del archivador de Testcontainers) que sus paquetes fijan; solo corren al desarrollar                                                                                                                                                                 | 43b |
| B-01 | En parte                                                                                                                                                                                                                                                                                                                                               | 43a |
| B-04 | Resuelto                                                                                                                                                                                                                                                                                                                                               | 43a |
