# ADR-0048: La agenda de contactos, solo para los dueños

**Estado:** Aceptado · **Fecha:** 2026-12-04

## Contexto

La fase 34 (`docs/PLAN-ETAPA-4.md`) pide una sección _Agenda_ con dos partes:

- **Los contactos de cada depto:** nombre, teléfono y, si lo quiere, correo. Son un dato del depto, no de un usuario.
- **Los servicios del edificio:** la limpieza, la recolección de basura, las cámaras de seguridad, la pintura, el mantenimiento de los portones, y los que se agreguen.

Reglas del plan:

- **La leen los dueños y el superadmin,** que da soporte. Los usuarios de solo lectura (inquilinos, familiares, un contador) no.
- **La edita solo el administrador en turno,** y cada cambio queda en la bitácora. El superadmin es auxiliar y no la edita (ADR-0031).
- **Cada teléfono abre la llamada o WhatsApp.**
- **Los teléfonos y correos de los vecinos no salen de la app:** ni en PDF ni en correos.

Hasta ahora un lector leía todo lo que lee un dueño. Las únicas lecturas cerradas eran del superadmin, como la lista de usuarios.

El administrador decidió el 4 de diciembre de 2026:

- **Cada depto puede dar varios contactos**, como el dueño y el inquilino. Con un límite de 5.
- **La bitácora oculta los teléfonos y correos.** La bitácora la leen todos, también los lectores, que no ven la agenda.

## Decisión

### Módulo `contacts`

- **No importa ningún otro módulo.** Quién lleva el turno se pregunta al puerto global `SHIFT_ROSTER`, y los deptos son los diez del shared kernel (`UnitNumber.all()`).
- **`unit_contact`:** id, depto (FK a `unit`), nombre, teléfono, correo opcional y una nota opcional («Dueña», «Inquilino»). Hasta `MAX_CONTACTS_PER_UNIT` (5) por depto (`UNIT_CONTACTS_FULL`).
- **`building_service`:** id, nombre del servicio y, opcionales, el contacto, el teléfono y unas notas. Solo el nombre es obligatorio, así la agenda puede listar un servicio antes de tener su teléfono.
  - La migración trae los cinco servicios del plan, sin datos, para que el administrador en turno los llene.
- **El teléfono es `PhoneNumber`,** los 10 dígitos de un número de México (todos tienen diez desde 2019, celulares o fijos).
  - Se acepta como se escribe: con espacios, guiones, puntos o paréntesis, y con +52 (o el antiguo +521 de los celulares). Fuera de eso, `PHONE_INVALID`.
  - La base lo comprueba con un `CHECK`.
  - La pantalla lo muestra como «55 1234 5678» y marca con `tel:+52…` y `https://wa.me/52…`.
- **La agenda no lleva números de otros países ni extensiones.** Si hacen falta, van en las notas de un servicio.

### Quién lee y quién edita (`directory-access.ts`, en el dominio)

- **`mayReadDirectory` / `assertMayReadDirectory`:** todos menos un lector, que recibe 403 `OWNERS_ONLY`.
  - Es el primer permiso de lectura que distingue al dueño del lector. Vive en el dominio de `contacts` y no en `WriteAccessPolicy`, porque no es de escritura ni de meses.
- **`editsDirectory` / `assertEditsDirectory`:** el administrador en turno (`WriteAccessPolicy.governs`), también quien lo cubre por una delegación temporal (ADR-0045).
  - El superadmin y un dueño sin el turno reciben `SHIFT_ADMIN_ONLY`; un lector, `READ_ONLY`.

### Casos de uso y rutas

- **`GetDirectory`:**
  - Los diez deptos, del 101 al 502, cada uno con sus contactos en el orden en que se agregaron.
  - Los servicios por nombre.
  - `canEdit`, para que la pantalla ofrezca solo lo que el caso de uso acepta.
- **Para editar:** `AddUnitContact`, `ReviseUnitContact` y `RemoveUnitContact`, y `AddBuildingService`, `ReviseBuildingService` y `RemoveBuildingService`. Quitar borra la fila; la bitácora la recuerda.
- **Rutas:**
  - `GET /api/contacts`;
  - `POST /api/contacts/units`, `PUT` y `DELETE /api/contacts/units/:id`;
  - `POST /api/contacts/services`, `PUT` y `DELETE /api/contacts/services/:id`.

### La bitácora sin los datos

- **Cada alta, cambio y baja se registra** (`UNIT_CONTACT_ADDED`/`REVISED`/`REMOVED`, `SERVICE_ADDED`/`REVISED`/`REMOVED`).
- **Lo que se ve:**
  - El contacto de un depto se etiqueta «302 · Ana Pérez», y su nombre, su depto y su nota se ven.
  - Un servicio se etiqueta por su nombre.
- **Lo que se oculta:** el teléfono y el correo van como `Redacted`, igual que las contraseñas. Lo mismo las notas de un servicio, un texto libre donde es fácil escribir otro número o una dirección.
  - La bitácora solo dice que cambiaron, y en pantalla aparecen como «(oculto)».

### Pantalla

- **_Más → El edificio → Agenda_** (`/contacts`).
  - Cada depto es una tarjeta con sus contactos.
  - Abajo, los servicios.
  - Cada teléfono tiene «Llamar» y «WhatsApp», y un correo abre el programa de correo.
- **El administrador en turno ve además** «Agregar contacto» (mientras el depto tenga menos de 5), «Agregar servicio», «Editar» y «Quitar». Quitar pide confirmación.
- **El menú admite un rol por entrada** (`NavEntry.roles`), no solo por grupo.
  - La agenda se ofrece al superadmin y a los dueños.
  - A un lector no le aparece, y la ruta lo manda a Inicio (`beforeLoad`).

## Consecuencias

- **Los datos personales de terceros quedan en un solo lugar,** detrás de una lectura cerrada, y en ningún PDF, correo, CSV ni registro de la bitácora.
  - Sí están en los respaldos, que van cifrados (ADR-0030).
  - El aviso de privacidad (`docs/legal/`) tendría que mencionarlos cuando el abogado lo revise.
- **Un depto que no da contacto aparece «Sin contacto todavía».** La app no los pide ni los recuerda.
- **El aviso de una delegación temporal por WhatsApp** (ADR-0045) sigue abriendo WhatsApp sin un número.
  - Con varios contactos por depto no hay uno obvio al cual escribir.
  - Quien la pide puede abrir la agenda y tocar «WhatsApp» en el contacto que quiera.
- **Dos altas a la vez en el mismo depto** pueden pasar del límite de 5 por uno: no hay un candado para eso. Es un tope de orden, no una regla del negocio.
