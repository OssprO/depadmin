# ADR-0040: El ciclo de turnos, el calendario de actividades y el PDF de turnos

**Estado:** Aceptado · **Fecha:** 2026-12-01

## Contexto

La fase 29 (`docs/PLAN-ETAPA-3.md`, ampliada con la sección 3 de `docs/PLAN-ETAPA-4.md`) pide tres cosas sobre los turnos: ver el ciclo completo, un calendario de lo que pasa en el edificio cada día, y un PDF del calendario para compartir.

Antes, _Turnos_ mostraba 12 meses desde el turno actual, y «Ver turnos anteriores» agregaba 12 hacia atrás en una sola petición, hasta lo que la API acepta (`MAX_CALENDAR_MONTHS`, 36; la fase 36 lo topó ahí). Las multas de un turno saltado existían como cargos del depto, pero la pantalla no las mostraba. Y la fecha límite para cerrar un mes estaba repartida: `WriteAccessPolicy.windowFor` la calculaba para cada depto, y nadie la mostraba.

## Decisión

Se decidió con el administrador:

- **Todo se calcula, nada se guarda.** Ni tablas ni migraciones.
- **La fecha límite de cierre es el fin de la ventana más tardía** entre los deptos que responden por el mes (`ShiftCalendar.closeBy`, sobre `windowFor`). Así ya sigue las delegaciones: si 501 cubre octubre y noviembre de 502, agosto a noviembre se cierran a más tardar el 5 de diciembre. Un mes sin responsable no tiene fecha: queda al superadmin.
- **La entrega de un mes** son sus primeros `WRITE_GRACE_DAYS` días, para los deptos que respondían por el mes anterior y ya no responden por este (`ShiftCalendar.handoverInto`). Si el mismo depto sigue, no hay entrega.
- **Quién administra un mes** es el depto que nombra la delegación, si está activo, o si no los responsables (`ShiftCalendar.administratorsOf`), como ya lo veían los recordatorios (ADR-0035).
- **Las multas se leen de los cargos** (`GetShiftSkipPenalties` en `billing`), no de la tarifa: son lo que se cobró, a la tarifa de cuando se registró la delegación. `GET /api/shifts/calendar` las trae en `skipPenalty`, solo para los meses con un turno saltado.
- **El ciclo completo en pantalla:** _Turnos_ muestra 20 meses (`CYCLE_MONTHS`, los 10 turnos) desde el actual, cada uno con el edificio en miniatura (`MiniBlueprint`) que marca a quién le toca; al dueño le dice «tu próximo turno». «Ver turnos anteriores» pide un ciclo más por toque, cada uno en su petición, hasta el primer mes de la rotación (`rotationStart` en `GET /api/shifts/current`). Ninguna petición pasa de 20 meses, así que nunca choca con el límite de la API.
- **El calendario de actividades** es un caso de uso de lectura en `reports` (`GetActivityCalendar`), que ya lee los turnos y el libro: `GET /api/activity-calendar?month=`. Cada día lleva sus eventos: el inicio de un turno, los días de entrega, la fecha límite de cierre (con los meses ya cerrados marcados), los sábados de pago de la basura (pagada, por confirmar o por pagar) y las visitas de limpieza registradas. La basura y la limpieza solo desde que empiezan los libros; en un mes del historial, solo las semanas pagadas, como su hoja; las fechas límite, solo desde el corte. Lo ven todos, también los lectores, y no tiene acciones.
- **Lo que la app no sabe, no lo muestra** (pregunta 32): qué días pasa la recolección, qué días viene la limpieza y quién limpia no están en los datos.
- **La pantalla `/shifts/calendar`** se abre desde _Turnos_, con el mes en la dirección (`?month=2026-12`): una tabla de 7 columnas con marcas por día, su leyenda y «Día por día» en palabras, que es la alternativa de texto de las marcas. Lo pendiente (una semana por confirmar, un mes abierto en su último día) va en rojo y además en palabras.
- **El PDF es el rol de turnos** (`GET /api/shifts.pdf?from&to`, de 1 a 36 meses): una fila por turno con sus meses, el depto, quién administra, las notas (delegación, multa, depto inactivo, sin responsable, antes de la rotación) y el último día para cerrar. Solo números de depto, sin nombres, porque puede circular fuera del edificio. Se arma en `shifts` (`GetShiftSchedule`) y lo dibuja el `REPORT_RENDERER` de `reports` (`RenderShiftSchedule`), con la tabla del resumen del año.
- **No es el calendario del libro** (fase 30), que marcará los días con movimientos y abrirá sus renglones.

## Consecuencias

- **Ninguna dependencia ni migración nueva**, y la CSP no cambia.
- **Abrir el calendario cuesta poco:** el calendario de turnos de 13 meses, el libro (una lectura) y las semanas de basura del mes. La fecha límite mira hasta 12 meses atrás; una racha de responsabilidad más larga no existe en la rotación.
- **Si cambian las reglas del plazo** (`WRITE_GRACE_DAYS`) o de quién responde por un mes, el calendario y el PDF las siguen solos, porque usan la misma política que autoriza escribir.
- **La guía tiene un tema nuevo, «Ver los turnos y el calendario»,** con dos capturas.
