# ADR-0039: Resumen del año, con gráficas hechas a mano en SVG

**Estado:** Aceptado · **Fecha:** 2026-12-01

## Contexto

La fase 28 (`docs/PLAN-ETAPA-3.md`) junta un año del libro en una pantalla y un PDF: lo que entró y salió cada mes, en qué se gastó, cómo se pagaron las cuotas y quién se atrasó. El plan pedía una librería de gráficas compatible con la CSP y, para agrupar los gastos, una etiqueta opcional en los otros egresos (pregunta 29).

Dos hechos pesaron al diseñarla:

- **La CSP de producción (`infra/web/security-headers.conf`) no permite estilos inyectados** ni `eval`. Las librerías de gráficas comunes inyectan estilos o calculan con funciones generadas, y las gráficas que hacen falta son pocas: barras y una línea.
- **El libro empieza en mayo de 2022 (ADR-0023), pero las cuentas por depto empiezan en el corte** (agosto de 2026). Antes no hay cuotas ni pagos asignados: solo los movimientos de las hojas de papel.

## Decisión

Se decidió con el administrador:

- **Un caso de uso de lectura, `GetYearlySummary`, en `reports`.** Cubre los meses abiertos de un periodo de 1 a 24 meses (`MAX_SUMMARY_MONTHS`; caben los 20 de un ciclo de turnos). No guarda nada y reutiliza el cálculo del libro:
  - **Por mes:** los meses cerrados responden con su foto y los abiertos en vivo (`ledger.balancesOf`, `liveTotalsOf`); los tipos salen de `totalsOf` sobre los movimientos del mes. Un mes abierto se marca: sus cifras pueden cambiar.
  - **Del periodo:** el saldo al inicio es el del primer mes, el final es el del último, y los ingresos, egresos y tipos son la suma de los meses.
  - **Los 10 otros egresos más grandes** (`BIGGEST_EXPENSES`), con fecha y descripción.
  - **Cuotas, solo desde el corte.** De las cuotas de cada mes: lo pagado al cierre del mes (`GetAccounts.all(mes)`) es «a tiempo», y cuenta los adelantos; lo que se pagó después es «tarde»; lo que se debe hoy es «pendiente». Como los pagos cubren lo más antiguo primero (`allocatePayments`), un pago que llega en septiembre y cubre agosto cuenta tarde para agosto, y septiembre queda pendiente.
  - **Atrasos por depto, solo desde el corte:** al cierre de cada mes, cuántas cuotas debía y cuánto debía en total (con multas).
  - **Los meses del historial cuentan** en los ingresos, los egresos y el saldo. En las cuotas y los atrasos, la pantalla dice desde cuándo hay cuentas en lugar de mostrar ceros.
- **Gráficas hechas a mano en SVG, sin librería.** En pantalla, `MonthChart` dibuja barras de ingresos y egresos por mes con la línea del saldo al cierre, y `ShareBar` dibuja partes de un todo. Los colores son las clases del tema (`fill-income`, `fill-expense`), así que siguen el modo oscuro. Cada gráfica es una imagen con su título para lectores de pantalla, y sus cifras están escritas al lado o en una tabla («Ver las cifras»): el color nunca es el único dato. En el PDF, las mismas barras se dibujan con las primitivas `Svg` y `Rect` de react-pdf, junto a sus tablas.
- **Rutas:** `GET /api/summary?from&to` (JSON, contrato `summarySchema`) y `GET /api/summary.pdf?from&to`, con el límite de peticiones del balance de varios meses. Las lee cualquiera con sesión, como el libro.
- **Pantalla `/history/summary`,** en su propio _chunk_ y con el periodo en la dirección (`?from=2026-01&to=2026-12`): un año, los últimos 12 meses, o «Desde» y «Hasta». Se llega desde el _Histórico_.
- **La etiqueta de los otros egresos (pregunta 29) queda para después.** Cambia el modelo del libro (una columna, una lista que alguien administra y su captura), y los 10 egresos más grandes ya dicen en qué se gastó. Si hace falta, es una fase chica.

## Consecuencias

- **Ninguna dependencia nueva** en el navegador ni en el servidor, y la CSP no cambia.
- **Leer un resumen cuesta una consulta de cuentas por mes desde el corte** (hasta 24 más la de hoy), cada una recalculada desde cero, como los estados de cuenta. Con 10 deptos es poco; si creciera, se guardarían las cuentas al cierre en la foto del mes.
- **Una gráfica nueva se hace a mano.** Si un día hacen falta muchas o más interactivas, se reconsidera una librería que respete la CSP.
- **La guía tiene un tema nuevo, «Ver el resumen del año»,** con tres capturas.
