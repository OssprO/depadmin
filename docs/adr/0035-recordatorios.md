# ADR-0035: Recordatorios automáticos

**Estado:** Aceptado · **Fecha:** 2026-11-30

## Contexto

La fase 25b (`docs/PLAN-ETAPA-3.md`) trae los recordatorios automáticos. Usa la bandeja de salida de la fase 24 (ADR-0033) y los temas de correo de la 25a (ADR-0034).

Se decidió con el administrador, antes de implementar:

- **El correo de pago lleva los importes.** Solo le llega a ese depto, y sin el monto sirve poco. No lleva nombres.
- **Lo reciben también los usuarios de solo lectura de ese depto,** como un inquilino. Muchas veces el inquilino es quien paga, y ya ve esa cuenta en la app. Lo puede apagar.
- **Un solo recordatorio de pago al mes,** el día 1. Uno más tarde le llegaría también a quien ya pagó y todavía no está registrado.
- **El depto que recibe el turno también recibe un recordatorio,** «Tu turno empieza», aunque el plan no lo traía.

Resend todavía no está configurado en producción. Por eso cada recordatorio tiene también su lugar en la app: la 25b sirve desde el día que se despliega, y el correo se suma al configurar Resend.

## Decisión

### Qué recordatorios, a quién y cuándo

| Recordatorio                                    | A quién                                                      | Cuándo                                                         | Vale hasta           |
| ----------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- | -------------------- |
| **Pago** (`PAYMENT`)                            | Cada depto que debe algo: su dueño y sus usuarios de lectura | Del día 1 al 10, ya abierto el mes                             | El día 10            |
| **Tu turno empieza** (`SHIFT_STARTS`)           | El depto que empieza a administrar                           | Del día 25 del mes anterior al 5                               | El día 5             |
| **La entrega** (`HANDOVER`)                     | El depto que deja de administrar                             | Del día 25 de su último mes al 5 del siguiente                 | El fin de su entrega |
| **Nadie cubre el turno** (`HANDOVER_UNCOVERED`) | El depto saliente                                            | Del 1 al 5, si el turno empezó sin responsable                 | El fin de su entrega |
| **Cierra el mes** (`CLOSE_MONTHS`)              | Quien puede cerrar un mes terminado y abierto                | Del día 3 al 5                                                 | El fin de su plazo   |
| **Último día para cerrar** (`CLOSE_LAST_DAY`)   | El mismo                                                     | El último día de su plazo                                      | Ese día              |
| **Un mes quedó abierto** (`MONTH_LEFT_OPEN`)    | El superadmin                                                | Cuando ningún depto puede cerrar ya un mes terminado y abierto | 3 días               |

- **El correo de pago** dice lo del mes (la cuota, y la multa si la hay), lo que queda de meses anteriores y el total. Agrega «Si ya pagaste, quizá falta que el administrador lo registre». Si no debe nada, no sale.
- **Quién administra un turno, para los recordatorios:** el depto que nombra una delegación o, si no hay, el del calendario, mientras esté activo. El depto que saltó su turno todavía puede escribir en él (ADR-0031), pero no recibe los recordatorios del administrador. Por ejemplo, si 502 le delega octubre y noviembre a 501, la entrega a 401 se le recuerda a 501.
- **Nunca se recuerdan los meses de la historia del edificio** (ADR-0023).

### Cómo se calcula y cómo se manda

- **Un job diario a las 9:00** (`send-reminders`), que reporta a healthchecks.io como los demás. No corre a las 00:05: a esa hora se abre el mes, y nadie quiere un correo a medianoche.
- **Cada recordatorio se calcula del libro como está hoy** (`remindersDue`, una función pura del dominio). Uno que dejó de ser cierto, como un mes que ya se cerró, simplemente ya no toca.
- **Cada recordatorio vale varios días.** Si el servidor estuvo caído el día 3, sale el día 4.
- **No se repite.** La tabla `reminder_sent` guarda cada recordatorio enviado, con la llave tipo, mes y destinatario (un depto, o `superadmin`). El job la escribe en la misma transacción que sus correos (`ON CONFLICT DO NOTHING`), así que dos corridas a la vez nunca mandan uno dos veces.
- **Si nadie lo puede recibir todavía,** porque no hay correo confirmado o el tema está apagado, no se marca como enviado. Si alguien confirma su correo dentro del plazo, le llega entonces.
- **Sin proveedor de correo, el job no hace nada** (`Outbox.delivers`). Un aviso se publica una vez y por eso su correo espera en la bandeja; un recordatorio se calcula cada día, así que no hace falta guardarlo para que venza. Al configurar Resend salen los que todavía sirven.
- **No va a la bitácora:** mandar un recordatorio no cambia nada del libro. `reminder_sent` es su registro.
- **Ningún recordatorio es urgente:** entran en los 80 correos diarios para los no urgentes (ADR-0034). El día 1 son unos 10 de pago más los del turno.

### Preferencias

- **Dos temas nuevos:** `PAYMENT_REMINDERS` («Recordatorios de pago») y `SHIFT_REMINDERS` («Recordatorios del turno»). Cada correo trae su «Dejar de recibir estos correos» y los encabezados `List-Unsubscribe`, como los avisos. La página para dejar de recibirlos dice cuáles detiene.
- **_Mi cuenta_ muestra solo los temas que le pueden llegar a la cuenta** (`emailTopicsFor`, en `@depadmin/shared`):
  - un dueño ve los tres;
  - un usuario de lectura de un depto ve avisos y pagos;
  - uno de lectura sin depto (el contador) ve avisos;
  - el superadmin ve avisos y turno.

### En la app

- **«Tu depto», en Inicio:** lo que el depto de la cuenta tiene por pagar, lo del mes y lo de antes. Aparece solo si debe algo.
- **«Tu turno empieza el 1 de …»,** en la tarjeta del turno, para el depto que recibe el siguiente.
- **«Elegir quién cubre …», en _Pendientes_,** cuando el turno que sigue no tiene responsable y quien ve la pantalla puede asignarlo. La tarjeta del turno también lo explica.
- **Cerrar el mes** ya estaba en _Pendientes_ desde antes.

### Módulo

- **Un módulo nuevo, `reminders`,** arriba en el grafo: `reminders` → `reports`, `shifts`, `identity`.
  - `reports` exporta `GetAccounts`, para lo que debe cada depto.
  - `shifts` da el calendario (`LoadShiftCalendar`).
  - `identity` da a quién escribir: `EmailRecipients.among(tema, audiencia)` filtra por rol y depto.
  - El estado de cada mes llega por el puerto global `MONTH_LEDGER`, y los correos por `OUTBOX`.
- **Las fechas y montos en español** de los correos viven en `shared-kernel/spanish.ts`, que también usa el correo de los avisos.
- **La migración solo agrega:** dos valores a `email_topic`, el tipo `reminder_kind` y la tabla `reminder_sent`, con CHECK para el mes (su día 1) y el destinatario.

## Consecuencias

- **Mientras Resend no esté configurado, los recordatorios solo se ven en la app.** El job registra «No reminders: emails are not set up» cada mañana.
- **Un correo de pago con importes pasa por Resend.** Es lo mismo que un estado de cuenta por correo, y solo lo recibe ese depto.
- **Un pago que el administrador no ha registrado** aparece como pendiente en el recordatorio del día 1. El correo lo advierte, y por eso no hay un segundo recordatorio en el mes.
- **Los días están fijos en el código** (1 al 10, 25, 3 al 5). Si el edificio quiere otros, se cambian ahí; no son parámetros de la asamblea.
- **Las reformas abiertas (fase 27)** serán otro tipo de recordatorio, con el mismo job y la misma tabla.
