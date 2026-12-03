# ADR-0043: El recibo como el talonario, con marca de agua y forma de pago

**Estado:** Aceptado · **Fecha:** 2026-12-03

## Contexto

El recibo de la fase 23 (ADR-0032) era una hoja de media carta vertical, con una tabla de conceptos. El administrador entrega en papel otro recibo, de un talonario comprado en la papelería, y los vecinos lo conocen. La fase 31 (`docs/PLAN-ETAPA-4.md`) pide que el de la app se le **parezca sin copiarlo**, y que se reconozca como de DepAdmin. La muestra (`Documents/IMG/EjemploRecibo.jpg`, fuera del repo) tiene:

- un talón, que se queda el administrador;
- la fecha en casillas;
- «No.» con el depto;
- «BUENO POR $» sombreado;
- «RECIBÍ DEL SR.»;
- la cantidad con letra;
- «POR CONCEPTO DE»;
- la firma.

El papel dice además cómo se pagó («DEPÓSITO»), un dato que la app no guardaba.

## Decisión

### El recibo

Se decidió con el administrador:

- **Media carta horizontal, sin talón:** la app ya guarda la copia, así que solo va la parte que se entrega.
- **Del papel se conserva:**
  - la fecha en casillas (DÍA, MES, AÑO), con el depto en una casilla más;
  - «BUENO POR $» sombreado;
  - «RECIBÍ DE» con el nombre del dueño que está en _Deptos_ («Depto 502» si no se capturó);
  - «LA CANTIDAD DE» con letra y sombreada;
  - «POR CONCEPTO DE»;
  - una línea de firma, con quién registró el pago.
- **Etiquetas impresas en mayúsculas y lo llenado en minúsculas,** como un formulario llenado a mano.
- **El folio va grande y en rojo,** como en los talonarios impresos. En la app el depto va aparte, no en «No.».
- **«Por concepto de» se arma solo** (`conceptText`):
  - «Cuota de mantenimiento de octubre y noviembre de 2026; adelanto de $700.00. Pago por transferencia.»;
  - lo que se pagó en parte es un «abono a…» y lo que faltaba de un cargo es el «resto de…»;
  - las multas se nombran igual.
- **Lo que agrega la app:**
  - a qué se aplicó, cargo por cargo;
  - el saldo después del pago;
  - las observaciones;
  - el aviso de que el mes sigue abierto.

  Todo va en letra chica al pie, cortado a pocas líneas, para que el recibo nunca pase de una página.

- **La cantidad con letra** es una función pura (`amountInWords`, en el adaptador de PDF), en mayúsculas y con los acentos que las fuentes estándar dibujan.
  - «Uno» se corta antes de un sustantivo: «UN PESO», «VEINTIÚN MIL», «CIENTO UN PESOS».
  - Los millones exactos llevan «DE»: «UN MILLÓN DE PESOS».
  - Los centavos van como «50/100 M.N.».
- **Marca de agua:** el ícono de la app (las ventanas del edificio de `favicon.svg`, dibujadas con el `Svg` de react-pdf) y «DepAdmin» en diagonal, al 6 % de opacidad.
  - En react-pdf la opacidad de un `View` no llega a las figuras de un `Svg`, así que cada figura lleva la suya.
- **Pie:** «Generado con DepAdmin el …». Los documentos no dicen «Hecho en México».
- **Queda libre un cuadro de 64 puntos junto a la firma** para el código QR de verificación de la fase 32.
- **`RenderAccountDocuments` lee el nombre del dueño con `ListUnits`,** así que `reports` importa ahora `units` directamente.

### La forma de pago

- **`PaymentMethod`**: `CASH`, `TRANSFER` o `DEPOSIT` («Efectivo», «Transferencia», «Depósito»).
- **Es opcional, y solo para los pagos de depto:**
  - `CATEGORY_RULES.allowsPaymentMethod` lo permite; si otra categoría lo trae, la respuesta es `MOVEMENT_PAYMENT_METHOD_NOT_ALLOWED`.
  - En la base de datos, el `CHECK` `cash_movement_payment_method_only_payments` repite la regla.
- **Una columna nueva y nula, `cash_movement.payment_method`,** de un tipo enumerado. La migración solo agrega (ADR-0029), y los pagos anteriores quedan «sin indicar».
- **En la API, el campo puede omitirse.** Vale `null` por omisión (`.default(null)`), así que el archivo de la historia y los clientes viejos siguen funcionando.
- **Se captura en el formulario de pago** («Forma de pago», «Sin indicar» por omisión).
- **Se muestra:**
  - en el renglón del libro («folio 0001 · depósito»);
  - en el CSV, en una columna «Forma de pago» al final, para no mover las que una hoja de cálculo ya usa;
  - en el recibo.
- **Un cambio va a la bitácora** como cualquier campo del renglón.

## Consecuencias

- **El recibo cabe en una página** aunque cubra muchos meses o lleve 500 caracteres de observaciones. Una prueba lo revisa con un PDF real.
- **Al cambiar el nombre de un dueño en _Deptos_,** cambian también los recibos que se vuelvan a descargar. Es el nombre de hoy, no el de la fecha del pago. Como un recibo se genera de nuevo cada vez, es lo esperado: guardar el recibo tal como se emitió es parte de la fase 32 (la firma).
