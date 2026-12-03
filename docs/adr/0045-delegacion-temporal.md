# ADR-0045: Delegación temporal de la administración, por días

**Estado:** Aceptado · **Fecha:** 2026-12-03

## Contexto

Una emergencia puede obligar al administrador en turno a dejar su puesto unos días. La delegación que ya existe (`ShiftDelegation`, ADR-0021 y ADR-0031) no sirve para eso:

- **Es por meses completos,** y una emergencia dura días.
- **Cambia el calendario:** quién responde por el mes, en el PDF y en _Turnos_. Una emergencia no cambia de quién es el turno, y además puede caer en un mes que ya tiene una delegación.
- **La registra una sola persona** (el saliente en su entrega, o el superadmin). Aquí el otro dueño tiene que aceptar.

La fase 35 (`docs/PLAN-ETAPA-4.md`) pide una delegación temporal con consentimiento de las dos partes. El administrador respondió las preguntas 7 a 11 el 25 de noviembre de 2026.

## Decisión

### Quién escribe y quién gobierna también se decide por día

- **El puerto `ShiftResponsibility` suma una pregunta opcional:** `coveredBy(unit, date)`, a qué depto cubre un depto en una fecha.
  - `ShiftCalendar` la responde con las delegaciones temporales aceptadas, que `LoadShiftCalendar` carga junto con las de meses.
  - Una cuenta solo si su administrador todavía responde por el mes y el depto que cubre sigue activo, como el calendario ya trata a un delegado inactivo.
- **`WriteAccessPolicy.decide`:** quien cubre puede, ese día, lo mismo que el administrador podría: escribir sus meses, abrirlos y cerrarlos, emitir recibos (fase 32).
- **`WriteAccessPolicy.governs`:** quien cubre cuenta como administrador en turno: tarifas, avisos y reformas.
- **Los casos de uso no cambian:** libro, cierre, recibos, tarifas, avisos y reformas ya preguntan a la política. `settings`, `notices` y `governance` lo reciben por `SHIFT_ROSTER`.
- **La opción `countCover: false`** deja fuera la cobertura donde quien cubre no debe actuar (pregunta 8):
  - registrar o cancelar la entrega del turno siguiente (`assertCanHandOver`, y lo que ofrece `GetShiftCalendar`), que puede cobrarle multas a otro depto;
  - pedir otra delegación temporal.

### La delegación temporal

- **Entidad `TemporaryDelegation` en `shifts`,** tabla `temporary_delegation`, con fechas (`LocalDate`) en lugar de meses.
- **La pide el administrador en turno por derecho propio** (`governs` sin cobertura).
  - No la piden el saliente en su entrega, un lector, ni el superadmin (`SHIFT_ADMIN_ONLY`).
  - No lleva motivo: es una emergencia y la bitácora la leen todos.
- **Va al dueño de otro depto,** activo todos los días que cubriría y con una cuenta que puede entrar hoy (`OwnersWhoCanSignIn`, de `identity`). Si no, la respuesta es `TEMPORARY_DELEGATE_UNAVAILABLE`. La pantalla solo ofrece esos deptos.
- **Días:**
  - desde hoy o después;
  - hasta un día que se elige o «hasta que la retome»;
  - nunca después del último día que el administrador responde por su periodo (`lastDayAdministered`; pregunta 9).
- **Estados guardados:**
  - `PENDING`, que lleva a `ACCEPTED`, `REJECTED`, `WITHDRAWN` o `EXPIRED`;
  - `ACCEPTED`, que lleva a `ENDED`, con quién la terminó: `ADMINISTRATOR`, `DELEGATE`, `SUPERADMIN` o `DATE`.
- **Vencer a las 48 horas (pregunta 11) y terminar en su último día se calculan con la hora y el día del edificio** (`stateAt`), como las semanas de basura pendientes. No hace falta un job.
  - Una pendiente vencida o una aceptada que ya terminó se guardan así (`settle`) cuando se pide otra en el periodo.
- **Rige desde el día en que se acepta o desde su primer día,** lo que pase después; nunca hacia atrás.
  - Al aceptar se revisa de nuevo que quien la pidió siga administrando (`TEMPORARY_DELEGATION_STALE`) y que el depto que cubre siga activo.
- **La termina:**
  - el administrador, con «Retomar la administración»;
  - quien cubre, con «Devolver la administración»;
  - el superadmin, solo en un caso especial (pregunta 10). No la pide ni la acepta.
- **El administrador sigue escribiendo mientras rige** (pregunta 7).
- **No hay multa:** no toca `billing`.
- **El turno no cambia de dueño:** el calendario, el PDF, la tarjeta «Resumen» y `administratorsOf` siguen nombrando al administrador. Inicio y _Turnos_ dicen «Lo cubre Depto 302 hasta el…».
- **Una abierta por periodo:**
  - el dominio lo revisa;
  - un índice único parcial (`temporary_delegation_one_open_per_period`, sobre `period_start` con `status` en `PENDING` o `ACCEPTED`) gana entre dos solicitudes simultáneas.
  - Aceptar, rechazar, retirar y terminar bloquean la fila primero (`FOR UPDATE`, ADR-0021), así que aceptar y retirar al mismo tiempo no ganan los dos.
- **Bitácora:** pedir, aceptar, rechazar, retirar y terminar (`TEMPORARY_DELEGATION_*`), con quién lo hizo.

### Cómo se entera el otro dueño

- **En la app:** la solicitud aparece en _Pendientes_, en Inicio, con «Aceptar» y «Rechazar». La tarjeta del turno y _Turnos_ dicen dónde está.
- **Por correo,** bajo la preferencia de los recordatorios del turno (`SHIFT_REMINDERS`):
  - la solicitud le llega a quien debe cubrir, como urgente y con vigencia hasta que vence;
  - la respuesta, aceptada o rechazada, le llega a quien la pidió.
  - Como todos los correos, dice lo mínimo: deptos por número y días.
- **Por WhatsApp, a mano:** al enviarla, la app ofrece «Avisar por WhatsApp», un enlace `wa.me` con un texto corto y la dirección de la app. Las notificaciones push (25c) siguen en pausa.

## Consecuencias

- **La regla de quién escribe ya no es solo por mes.** Cualquier caso de uso que pregunte a la política con la `ShiftResponsibility` de `ShiftCalendar` cuenta la cobertura del día sin cambios. Una acción nueva que no deba contarla pasa `{ countCover: false }`.
- **Lo que escribe quien cubre queda a nombre de su depto** en la bitácora, como siempre. Por eso no hizo falta otro registro de autoría.
- **Una delegación aceptada cuyo depto quedó inactivo** sigue «abierta» hasta su fin o hasta que alguien la termine, pero no cuenta para escribir. El administrador puede retomarla para pedir otra.
- **La lista de candidatos pide que el depto esté activo todos los meses** de hoy al fin del periodo. Es más estricta que la validación, que revisa solo los días pedidos, pero el estado activo cambia por mes y los periodos son de dos.
