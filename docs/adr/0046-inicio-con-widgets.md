# ADR-0046: Inicio con widgets, en una sola lectura y en el orden de cada cuenta

**Estado:** Aceptado · **Fecha:** 2026-12-04

## Contexto

Inicio mostraba los avisos, los pendientes, lo que debe tu depto, la caja, el turno y quién debe. La fase 41 (`docs/PLAN-ETAPA-4.md`) pide que muestre también cómo va el dinero del edificio:

- los gastos por tipo;
- la cobranza del mes;
- la caja en el tiempo y para cuántos meses alcanza;
- lo que viene esta semana;
- los mayores gastos;
- las tarifas;
- tu depto ampliado;
- para el superadmin, el estado del sistema.

Todo en el orden de quien entra.

El plan proponía un caso de uso `GetDashboard` en `reports`. Pero el estado del sistema necesita a `identity` (las cuentas por vencer) y a `mail` (la cola de correos), y lo que la plataforma sabe de sí misma: los trabajos programados y los respaldos. `reports` no depende de ninguno de ellos.

La app tampoco sabía cuándo fue el último respaldo: lo hace `infra/backup.sh` desde cron, fuera de la API. Y de los trabajos programados solo healthchecks.io sabía si corrieron.

El administrador decidió el 4 de diciembre de 2026 dos cosas:

- `backup.sh` anota cada respaldo en la base.
- «Al corriente» es no deber nada de meses anteriores.

## Decisión

### Un módulo `dashboard`, arriba del grafo

- **`GetDashboard` vive en un módulo propio, `dashboard`,** que solo lee, como `reminders`:
  - de `reports`: el resumen, las cuentas, el calendario de actividades y el inicio del libro;
  - de `cashbook`, `settings`, `shifts` e `identity`;
  - de `mail` (global): `GetOutboxStatus`.
- **No calcula nada por su cuenta:** cada cifra viene del caso de uso que ya la calcula en otra pantalla, así que Inicio y esas pantallas siempre cuadran.
  - **Gastos del mes y del año, caja en el tiempo y cobranza del mes:** `GetYearlySummary`, de 12 meses atrás al actual. Una sola llamada cubre el año en curso.
  - **Mayores gastos:** la misma función del resumen (`biggestExpenses`), con 3 en lugar de 10, sobre las filas del año.
  - **Esta semana:** `GetActivityCalendar` de los próximos 7 días, sin las visitas de limpieza (son lo ya anotado, no lo que viene) y con la entrega una sola vez.
  - **Tus pagos de los últimos 12 meses:** el resumen suma a cada depto y mes el estado de su cuota hoy (`FeeStatus`):
    - `ON_TIME`: pagada al cierre de su mes, o antes;
    - `LATE`: pagada después;
    - `OWED`: no pagada completa todavía;
    - `NONE`: sin cuota, porque el depto estaba inactivo.
- **«Al corriente»:** no deber nada de meses anteriores. Así, el día 2 nadie aparece atrasado solo porque todavía no paga el mes. La barra muestra cuánto de las cuotas del mes ya se cobró.
- **¿Para cuántos meses alcanza?:** el saldo entre el gasto promedio de los meses ya terminados entre los últimos 12, a un decimal.

### Una sola petición; cada widget por su cuenta

- **`GET /api/dashboard`** trae todo. Cada widget se carga aparte y llega como `{ ok: true, data }` o `{ ok: false }`. Uno que falla no tumba a los demás: la pantalla dice «No se pudo cargar» con «Reintentar» solo en ese.
- **`null` quiere decir que no aplica:**
  - el depto, para una cuenta sin depto;
  - el sistema, para quien no es el superadmin;
  - las cifras del libro, antes de que empiece.
- **Lo que se lee varias veces se lee una sola:** el resumen, las cuentas y el calendario de turnos.
- **Los avisos, los pendientes y el turno conservan su propia petición:** ya existían y tienen acciones.

### El orden, por quién entra

- **`audience`:**
  - `SUPERADMIN`;
  - `ADMINISTRATOR`, el dueño que gobierna hoy, por derecho propio o porque cubre (`WriteAccessPolicy.governs`);
  - `OWNER`;
  - `READER`.
- **El frontend tiene el orden de cada uno (`features/dashboard/order.ts`):**
  - el dueño ve primero su depto y la cobranza;
  - el administrador, los pendientes y esta semana;
  - el superadmin, el sistema.
- **En el celular** es una sola columna en ese orden.
- **Desde tableta,** dos columnas, cada una apilada por su cuenta, para que una tarjeta alta no deje huecos en la otra.

### Lo que la plataforma sabe de sí misma

- **Trabajos programados:** `JobRunner` guarda la última corrida de cada trabajo en `job_run` (`JobRunLog`): cuándo, si falló, una nota corta y la última vez que salió bien.
  - Es lo mejor que puede: si no puede escribir, avisa en el log y el trabajo sigue.
  - Inicio marca un trabajo **atrasado** si no ha corrido en lo que su horario permite: 30 minutos el de los correos, 26 horas los diarios (`SCHEDULED_JOBS`).
- **Respaldos:** `backup.sh` anota cada respaldo terminado en `backup_run` con `psql` (modo `nightly` o `local`, y el id corto de restic).
  - Los valores van como variables de psql, entre comillas.
  - Si no puede escribir, solo avisa: el respaldo ya está hecho, y en el primer deploy de esta versión el respaldo local corre antes de las migraciones, cuando la tabla todavía no existe.
  - Inicio marca el respaldo como un problema si el nocturno tiene más de 26 horas.
- **Correos:**
  - `GetOutboxStatus` (`mail`) cuenta los que esperan y desde cuándo, los fallidos y los vencidos de los últimos 7 días, y dice si hay proveedor de correo;
  - solo da cuentas: ninguna dirección ni asunto.
- **Cuentas por vencer:** `ListExpiringAccounts` (`identity`) da las que no están desactivadas y vencen en los próximos 14 días, empezando por hoy.

### Gráficas

- **Son las de la fase 28** (`BalanceChart`, `ShareBar`): SVG hecho a mano, cada una con sus cifras escritas.
- **Los pagos del depto** se marcan con un ícono distinto por estado y su nombre en palabras («a tiempo», «tarde», «pendiente»), nunca solo con color.

## Consecuencias

- **Un trabajo programado nuevo** debe entrar en `SCHEDULED_JOBS` (backend) y en `scheduledJobSchema` (shared), con su nombre en `SystemCard`; si no, Inicio no lo vigila.
- **«Deptos con adeudo» ya no es una tarjeta aparte:** quién debe está dentro de «Cobranza», con lo que debe de meses anteriores.
- **`job_run` y `backup_run` no son de ningún módulo:** son de la plataforma. Los escriben `JobRunner` y `backup.sh`, y solo los lee `PrismaSystemFacts`. No pasan por la bitácora: no son decisiones de nadie.
- **Inicio hace una petición más,** pero reemplaza la de `GET /api/accounts`, que hacía «Deptos con adeudo», y la de `GET /api/accounts/:unit`, que hacía «Tu depto».
- **El resumen calcula las cuentas al cierre de cada mes,** y la petición tarda lo que tarda un resumen de 13 meses. Si un día pesa, el primer lugar para medir es `GetAccounts.all(month)`.
