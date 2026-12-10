# Las reglas que mandan en el diseño

La especificación completa está en `docs/SPEC.md`. Este capítulo junta las reglas que deciden cómo está hecho el código: dónde vive cada una y por qué es así.

## El turno se calcula, no se guarda

- **El ancla es agosto de 2026 con el depto 501.** De ahí, cada depto administra dos meses en un orden fijo: 501, 502, 401, 402, 301, 302, 201, 202, 101 y 102. El ciclo dura 20 meses ([ADR-0015](../adr/0015-turnos-y-delegaciones.md)).
- **Lo calcula `ShiftCalendar`;** lo único que se guarda son las excepciones: las delegaciones de la entrega (`ShiftDelegation`) y las coberturas temporales (`TemporaryDelegation`).
- **Un depto inactivo no recorre el calendario:** su periodo se queda sin responsable hasta que alguien lo cubra.

## Quién puede escribir depende del día

- **`WriteAccessPolicy`, en el `shared-kernel`,** decide si alguien escribe en un mes. Los casos de uso la llaman; no es un guard de HTTP.
- **El superadmin escribe siempre.** Un dueño escribe un mes si su depto es responsable de él, desde el día 1 hasta 5 días después de que termina su responsabilidad (`WRITE_GRACE_DAYS`): esos días son la entrega.
- **Las cuentas de solo lectura nunca escriben** (`READ_ONLY`). Leer no necesita permiso.
- **Quién gobierna** ([ADR-0031](../adr/0031-gobierno-y-tarifas.md)): las decisiones del edificio son del administrador en turno (`SHIFT_ADMIN_ONLY`) y de las votaciones. El superadmin es un auxiliar para el soporte y los casos especiales, y no las toma.

## El libro del mes

- **Un solo libro** (`CashMovement`) tiene todos los renglones: `UNIT_PAYMENT`, `OTHER_INCOME`, `GARBAGE`, `CLEANING` y `OTHER_EXPENSE`. Se agregan, corrigen y borran por los mismos tres casos de uso, con una estrategia de validación por categoría.
- **Es a base de efectivo:** la fecha del renglón dice su mes.
- **La basura es un renglón por semana,** al importe vigente. Guarda el lunes de la semana que paga, para que una semana pagada tarde siga contando; una restricción de exclusión impide pagarla dos veces. Las semanas pendientes se calculan, nunca se guardan.
- **Un mes se abre** el día 1 (o lo abre el trabajo de las 0:05), y abrirlo carga las cuotas. **Se cierra** cuando ya terminó y después del anterior, y guarda la foto de sus saldos; cerrado ya no cambia. Solo el superadmin lo reabre, y al volver a cerrarlo se recalculan los meses cerrados que le siguen.

## Las cuentas de cada depto

- **Los cargos** (`Charge`) son la cuota de cada mes y las multas por no tomar el turno, por depto, mes y tipo.
- **Los pagos cubren del más antiguo al más reciente,** con `allocatePayments`, una función pura que se recalcula desde cero después de cualquier corrección. El adeudo, el adelanto y los pagos parciales se derivan; nunca se guardan.
- **El folio de un pago lo pone un trigger** de la base, de una secuencia, y nunca se reutiliza ([ADR-0032](../adr/0032-recibos-y-folios.md)).

## Las tarifas cambian hacia adelante

- **Cada tarifa tiene fechas de vigencia** (`RateChange`): un cambio solo se agrega después del último, así que nunca reescribe meses pasados.
- **Un cambio se vota** como una reforma, y lo aplica el administrador en turno desde un mes que todavía no se abre ([ADR-0038](../adr/0038-reformas-y-votaciones.md)).

## El historial en papel, dentro de los libros

- **Los libros empiezan en mayo de 2022,** con la transcripción de las hojas de papel, y la app entró en vivo en agosto de 2026 ([ADR-0023](../adr/0023-historial-en-los-libros.md)).
- **Los meses del historial son meses normales** con cuatro diferencias: abrirlos no carga cuotas; las cuentas cuentan pagos solo desde el corte; antes del ancla nadie es responsable, así que solo escribe el superadmin; y escribir sus renglones no va a la bitácora (cerrarlos sí).

## La bitácora no se edita

- **Cada caso de uso de escritura registra quién, cuándo y qué valores cambió** ([ADR-0014](../adr/0014-bitacora.md)).
- **La base de datos lo garantiza:** un trigger y los permisos retirados impiden actualizar o borrar `audit_log`, ni siquiera desde la app.
