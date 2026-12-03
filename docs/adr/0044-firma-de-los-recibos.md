# ADR-0044: Recibos firmados por la app, emitidos por el administrador en turno y verificables por QR

**Estado:** Aceptado · **Fecha:** 2026-12-03

## Contexto

Un recibo de la app (ADR-0032, ADR-0043) se genera de nuevo en cada descarga. Cualquiera puede editar el PDF, y nada dice si la administración del mes reconoce el pago. La fase 32 (`docs/PLAN-ETAPA-4.md`) pide tres cosas:

- **Integridad:** que se pueda comprobar que el recibo no cambió.
- **Autoría:** que se sepa que lo emitió el administrador en turno.
- **Verificación sin cuenta:** que un inquilino, o quien tenga el papel, lo compruebe sin entrar a la app y sin ver datos de nadie.

El plan descartó la e.firma del SAT, por el trámite que exige a cada administrador. También aclara que esta firma prueba integridad y autoría dentro de la app, no equivale a una firma autógrafa. `@react-pdf/renderer` no firma PDF, así que hacía falta elegir una librería.

## Decisión

### Dos piezas: la firma del servidor y la emisión

- **La firma del servidor (PAdES) prueba la integridad del PDF.** La app firma cada recibo que se descarga, emitido o no, con su llave. Cualquier lector de PDF revisa la firma, y si se cambia un solo byte la marca como inválida.
- **La emisión prueba quién lo reconoce.** El administrador en turno toca «Emitir recibo» con su sesión, y queda guardada la huella de lo que el recibo dice, quién lo emitió y cuándo. Queda también en la bitácora (`RECEIPT_ISSUED`).

### La huella

- **SHA-256, en base64url (43 caracteres),** de lo que el propio pago registra, en un orden fijo (`receiptStatement`): versión, folio, depto, fecha, importe en centavos, forma de pago y observaciones.
- **No incluye lo que el pago cubrió ni el saldo después.** Son lecturas de la cuenta, y corregir un pago anterior las cambia sin que este pago cambie. Esas partes quedan cubiertas por la firma PAdES del PDF.
- **No incluye el nombre del dueño:** viene de _Deptos_ y cambia cuando el depto se vende.

### La emisión

Se decidió con el administrador:

- **Solo la emite el administrador en turno del mes del pago, o su delegado, dentro de su ventana:** el mes y los 5 días de entrega, como para escribirlo (`WriteAccessPolicy.assertCanIssueReceipt`).
  - **El superadmin no la emite,** aunque escriba cualquier mes (`SHIFT_ADMIN_ONLY`). La emisión dice que la administración del mes recibió el dinero, y el auxiliar no administró ese mes.
  - Los pagos de antes de esta fase que ya salieron de toda ventana se quedan sin emitir.
- **Vale también con el mes cerrado,** mientras dure la ventana. En un mes cerrado el pago se abre desde el libro en solo lectura, con su recibo y el botón.
- **Antes de emitirlo, el recibo se descarga igual,** firmado por el servidor, con «SIN EMITIR» en el lugar del QR. Emitido, lleva el QR, «ESCANEA PARA VERIFICAR» y «EMITIÓ: DEPTO 502», con la fecha y la hora.
- **Tabla `receipt_issue`:**
  - guarda el pago, una copia del folio, la huella, quién lo emitió, su depto y cuándo;
  - es de solo agregar: un trigger rechaza `UPDATE` y `DELETE`, como en la bitácora;
  - otro trigger exige que el folio sea el del pago;
  - la restricción única (`movement_id`, `fingerprint`) hace que emitir dos veces lo mismo sea `RECEIPT_ALREADY_ISSUED`, también entre dos peticiones simultáneas.
- **Si el pago se corrige después de emitirlo, su huella cambia.** El recibo vuelve a decir «SIN EMITIR», el libro lo marca como «CHANGED» y el administrador lo emite de nuevo. La emisión anterior se queda. Si el pago vuelve a decir lo mismo que antes, la emisión anterior lo cubre otra vez.
- **En el libro,** para el administrador del mes, los pagos pendientes dicen «recibo sin emitir». El formulario del pago muestra el estado y «Emitir recibo», que pide confirmar antes.

### La verificación

- **El QR lleva `https://depadmin.osspro.site/verificar/<folio>/<huella>`.** Se dibuja como un solo trazo vectorial (`qrcode-generator`, sin dependencias), con corrección de errores M y 72 puntos de lado, unos 0.6 mm por módulo impreso.
- **La página es pública** (`/verificar/$folio/$code`). Pregunta a `GET /api/receipts/verify?folio=&code=`, que es pública y tiene un límite de 10 por minuto por IP. Responde:
  - **`VALID`:** una emisión tiene esa huella y el pago todavía la tiene. Da el folio, la fecha, el importe y cuándo se emitió. No da nombres ni depto.
  - **`CHANGED`:** se emitió, pero el pago se corrigió después.
  - **`CANCELLED`:** se emitió, pero el pago se quitó del libro.
  - **`NOT_VALID`:** para un folio que no existe y para una huella alterada, igual. Así la página no sirve para averiguar folios. La comparación de huellas es de tiempo constante.

### La librería de firma

Se probó en un prototipo antes de decidir:

- **`@signpdf/signpdf` 4.1 con `@signpdf/placeholder-pdf-lib`** (MIT): reservan el espacio de la firma y lo llenan. `pdf-lib` reescribe el PDF de react-pdf con un campo de firma invisible; el recibo se ve igual, píxel por píxel.
- **`pkijs` y `asn1js`** (BSD-3) arman el CMS. `@signpdf/signer-p12` no sirve para PAdES: firma con `node-forge` como `adbe.pkcs7.detached`, sin `signing-certificate-v2` y sin sello de tiempo.
- **Se descartó `@signpdf/placeholder-plain`:** depende de `pdfkit` 0.10, que trae un `crypto-js` con avisos críticos, y la auditoría de CI fallaría.
- **La firma es PAdES B-T:**
  - `SubFilter` `ETSI.CAdES.detached`;
  - atributos firmados `content-type`, `message-digest` y `signing-certificate-v2`, sin `signing-time`, que en PAdES va en el diccionario de la firma;
  - el sello de tiempo RFC 3161, como atributo no firmado.
- **`pdfsig` (poppler) la da por válida,** y por inválida con un byte cambiado. Firmar tarda unos 300 ms, casi todo en la respuesta del sello de tiempo.

### La llave, el certificado y el sello de tiempo

- **`RECEIPT_SIGNING_KEY` y `RECEIPT_SIGNING_CERT`,** en el `.env` del VPS como los demás secretos: la llave PKCS#8 RSA y su certificado X.509 autofirmado, cada uno en PEM o en base64 en una línea.
  - Sin llave, el recibo sale sin firma, como el correo sin `SMTP_HOST`.
  - Si la llave no corresponde a su certificado, la API no arranca, así que `deploy.sh` regresa a la versión anterior.
  - La API avisa en el log cuando faltan menos de 60 días para que el certificado venza.
  - Cómo hacerlos y renovarlos está en `docs/OPERACION.md` §8.
- **`RECEIPT_TSA_URL`, por omisión `http://timestamp.digicert.com`:** gratuito, y su certificado está en las listas de confianza de los lectores. Solo recibe una huella de la firma, ningún dato del recibo.
  - Si no responde en 5 segundos, el recibo sale firmado sin sello y se registra en el log, en lugar de fallar la descarga.

## Consecuencias

- **Acrobat dirá «la identidad del firmante es desconocida»:** el certificado es de la app, no de una autoridad certificadora. La firma sigue probando que el PDF no cambió. Para que Acrobat la dé por buena, hay que confiar a mano en el certificado o comprar uno de una autoridad; se decidirá si hace falta.
- **El QR es la prueba para quien no usa Acrobat,** y no depende del PDF: la página compara con lo que guarda el servidor.
- **La validez legal** es la del plan: integridad y autoría dentro de la app. Si el reglamento exige firma autógrafa, lo decide la asamblea.
- **El recibo crece de unos 5 KB a unos 25 KB** por el certificado y la cadena del sello de tiempo.
- **Las pruebas** generan llaves y certificados al vuelo con `pkijs` (`test/support/pdf-signature.ts`) y revisan la firma como lo hace un lector: el `ByteRange`, la huella y la firma CMS. Ninguna prueba sale a la red.
