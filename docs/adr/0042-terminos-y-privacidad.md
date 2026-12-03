# ADR-0042: Términos de uso y aviso de privacidad, con aceptación obligatoria en el servidor

**Estado:** Aceptado · **Fecha:** 2026-12-03

## Contexto

DepAdmin guarda datos personales de los vecinos: nombres de propietarios, usuarios, correos, y los pagos y adeudos de cada depto. La fase 42 (`docs/PLAN-ETAPA-4.md`) escribe el compromiso con esos datos y pide aceptarlo antes de usar la app. Lo acordado con el administrador (preguntas 16 a 18):

- **El superadmin solo publica**, como responsable del software. No acepta, y cada publicación queda en la bitácora. Una versión nueva hace que todos los demás acepten otra vez.
- **Claude redacta el borrador** y el administrador lo revisa con un abogado que vive en el edificio antes de publicarlo.
- **Las solicitudes ARCO van al correo del superadmin,** que se escribe en el aviso.

Es la primera regla que limita toda la API y no una acción: hasta ahora el guard de sesión solo decía _quién_ llama, y cada caso de uso decidía _qué_ puede hacer (ADR-0031).

## Decisión

### Dos documentos con versiones, fuera de `governance`

- **Un módulo nuevo, `legal`.** Los documentos se parecen al reglamento (ADR-0037): el mismo Markdown chico (`parseDocument`) y la misma comparación palabra por palabra (`TextDiff`). Pero son de la plataforma, no del edificio: no se votan, no tienen versión inicial transcrita y corregible, no citan tarifas y no se imprimen. Meterlos en `governance` habría obligado a excluirlos de las reformas en cada regla.
- **`legal_document_version`** (documento, número desde 1, texto, «qué cambia», cuándo y quién la publicó). La vigente es la última, y rige desde que se publica.
- **`legal_acceptance`** (cuenta, documento, versión, cuándo), una fila por cada versión aceptada, con llave foránea a la versión.
- **Las dos tablas solo crecen.** Un trigger rechaza `UPDATE` y `DELETE`, como en `audit_log`: una aceptación apunta a un texto que nunca cambia. `TRUNCATE` sigue permitido para reiniciar las pruebas.
- **El texto no lleva `{{parámetros}}`** (`LEGAL_TEXT_HAS_PARAMETERS`): un texto aceptado no puede cambiar sin una versión nueva.
- **Tampoco se publica un texto igual al vigente** (`LEGAL_TEXT_UNCHANGED`), que haría aceptar de nuevo sin nada nuevo.
- **Publicar pasa por un candado consultivo,** así dos publicaciones a la vez se numeran en orden.

### Quién acepta y qué

- **Toda cuenta que no sea la del superadmin acepta la versión vigente de cada documento.** `pendingVersions` lo dice; mientras no haya nada publicado, nadie tiene que aceptar nada.
- **«Acepto» manda las versiones que se leyeron.** Si mientras tanto se publicó otra, o falta un documento pendiente, la API responde `LEGAL_VERSION_OUTDATED` y no guarda nada: nunca se acepta un texto que no se vio. Aceptar dos veces (dos toques) guarda una sola fila.
- **Cada aceptación va a la bitácora** (`LEGAL_VERSION_ACCEPTED`, bajo la cuenta), igual que cada publicación (`LEGAL_VERSION_PUBLISHED`, con el texto completo).
- **«No acepto» solo cierra la sesión.** La cuenta queda, y puede aceptar la siguiente vez que entre.

### El bloqueo, en el servidor

- **Un puerto del shared kernel, `TERMS_GATE`** (`mustAccept(actor)`). Lo responde `legal` (global, como `MONTH_LEDGER`) y lo pregunta `identity` sin importarlo. `legal` sí importa `identity` (`ListUsers`) para la lista del superadmin, así que el grafo no tiene ciclos.
- **El guard de sesión (`AccessTokenGuard`)** responde 403 `TERMS_NOT_ACCEPTED` a toda ruta con sesión, salvo las marcadas `@BeforeTerms()`:
  - `GET /api/auth/me`;
  - `POST /api/auth/password`, porque la contraseña temporal se cambia primero;
  - `GET` y `POST /api/legal/acceptance`.

  Las rutas públicas (el login, la renovación de la sesión, la salida, la salud y los documentos) no pasan por él. Es la excepción a «la autorización vive en el caso de uso»: no es una regla de una acción sino la condición para usar la API, y el guard es el único lugar por donde pasan todas. Así ninguna ruta nueva se queda sin el bloqueo. Cuesta dos consultas pequeñas por petición.

- **La sesión lo dice:** `mustAcceptTerms` en el usuario del login, la renovación, el cambio de contraseña y `/me`. Lo calcula `SessionIssuer` con el mismo puerto.

### En la app

- **`AppLayout` muestra `AcceptTerms` en lugar de la pantalla pedida,** sin menú, mientras `mustAcceptTerms`. Al aceptar, aparece la pantalla que se había pedido y sus consultas se piden de nuevo.
- **Si se publica una versión con la app abierta,** el primer 403 `TERMS_NOT_ACCEPTED` lo avisa a la sesión (`lib/http.ts`) y aparece la pantalla.
- **La primera vez se muestran los textos completos.** En una versión nueva se muestra «qué cambia» y la comparación con la versión que se aceptó, y el texto completo si se pide.
- **Son públicos, como la guía** (`/legal/terms`, `/legal/privacy`, con `?version=` para las anteriores). Hay enlaces en el login y en «Acerca de DepAdmin».
- **El superadmin publica y ve quién aceptó** en _Administración → Términos y privacidad_ (`/admin/legal`).

### Rutas

- `GET /api/legal/documents/:document` y `.../versions/:number`: públicas.
- `POST /api/legal/documents/:document/versions`: el superadmin publica.
- `GET /api/legal/acceptance`: lo que falta aceptar, con la versión aceptada antes.
- `POST /api/legal/acceptance`: «Acepto».
- `GET /api/legal/acceptances`: quién aceptó qué (superadmin).

## Consecuencias

- **Nada cambia hasta que el superadmin publique:** el despliegue no bloquea a nadie. Los borradores están en `docs/legal/`, con lo que falta llenar y lo que hay que revisar con el abogado.
- **El superadmin no acepta**, y por eso su cuenta nunca queda bloqueada. Siempre puede entrar a publicar una corrección.
- **Las pruebas de navegador publican los documentos al final,** en su propio proyecto de Playwright (`legal`, que depende de los demás), porque después de publicarlos cada cuenta tiene que aceptarlos.
- **Una ruta nueva que deba funcionar sin aceptar** (pocas, de la sesión) lleva `@BeforeTerms()`. Por omisión queda bloqueada.
