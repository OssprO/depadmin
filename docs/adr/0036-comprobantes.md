# ADR-0036: Archivos de la app y comprobantes del libro

**Estado:** Aceptado · **Fecha:** 2026-11-30

## Contexto

La fase 16 (`docs/PLAN-ETAPA-3.md`) trae los archivos: los comprobantes de los movimientos del libro y un archivo de documentos. Esperaba los respaldos fuera del VPS (fase 20, ADR-0030), porque agrega archivos que el `pg_dump` no guarda.

Se planeó en dos PR:

- **16a,** este ADR: guardar, revisar, servir y respaldar archivos, y los comprobantes del libro.
- **16b:** la sección _Documentos_, con las hojas de papel del historial, el reglamento escaneado y el rol de administración. **Se descartó después** (1 de diciembre de 2026). El PDF de cada mes del historial ya reproduce su hoja (ADR-0023), la fase 26 publica el reglamento y _Turnos_ calcula el rol.

Se decidió con el administrador, antes de implementar:

- **La API envía el archivo, sin `X-Accel-Redirect`.** El plan proponía que la API autorizara y el nginx de `web` enviara el archivo. Pero los archivos pesan cientos de KB y son 11 usuarios. Así el camino es el mismo en desarrollo, en pruebas y en producción (en desarrollo no hay nginx), y las cabeceras se ponen en un solo lugar. Si algún día el tráfico lo pide, se agrega sin cambiar la app.
- **Los usuarios de solo lectura también ven los comprobantes,** como el resto del libro.
- **Los límites:** 10 MB por archivo, 5 por movimiento y 2 GB en total.

## Decisión

### Qué se acepta

- **Solo JPG, PNG, WebP y PDF,** y el tipo se reconoce por los primeros bytes (`mediaTypeOf`), nunca por la extensión ni por lo que dice el navegador. SVG y HTML, que pueden traer scripts, no entran.
- **Las fotos se vuelven a codificar en el servidor con `sharp`** (libvips):
  - se enderezan según su EXIF y se reducen a 2,000 px como máximo;
  - se escriben de nuevo en su formato. `sharp` no conserva metadatos si no se le pide, así que se quedan atrás la ubicación GPS, la cámara y cualquier cosa escondida después de la imagen;
  - una foto que no se puede leer se rechaza (`FILE_UNREADABLE`).
- **En el celular, la app reduce la foto antes de subirla** (canvas, JPEG). Ahorra datos, pero no se confía en eso: el servidor revisa todo otra vez.
- **Un PDF se guarda tal cual,** después de revisar su encabezado `%PDF-`. Se sirve en una caja de arena (`Content-Security-Policy: sandbox`), y la app lo dibuja con pdf.js.
- **El nombre se limpia** (`cleanFileName`): sin carpetas, sin caracteres de control ni comillas, de hasta 100 caracteres y con la extensión de lo que el archivo realmente es.
- **Los errores:** `FILE_EMPTY`, `FILE_TOO_LARGE`, `FILE_TYPE_UNSUPPORTED`, `FILE_UNREADABLE`, `FILE_STORAGE_FULL` (pasaría de `FILES_MAX_TOTAL_MB`) y `ATTACHMENTS_FULL` (más de 5 en un movimiento).

### Dónde viven

- **Un módulo nuevo, `files`, global como `mail`.** Responde el puerto `FILE_STORE` del núcleo compartido, así que cualquier módulo guarda archivos sin importarlo.
- **Los bytes van en `FILES_DIR`:** un volumen de Docker propio (`files-data`, en `/data/files`), fuera de la base y fuera de lo que publica nginx.
  - Solo la API escribe en él; el respaldo lo lee.
  - Cada archivo se llama por un UUID al azar y se escribe completo con un nombre temporal antes de renombrarlo.
  - Los archivos tienen permisos 0644 para que el respaldo, que corre con otro usuario, los pueda leer.
- **La base guarda lo que se sabe de cada archivo** en `stored_file`: el nombre original limpio, el tipo, el tamaño, el SHA-256, cuándo se registró y, si aplica, cuándo se quitó y cuándo se borró del disco. Hay CHECK para cada campo.
- **Guardar es lento y toca el disco,** así que pasa en dos tiempos:
  1. `keep` revisa el archivo, lo vuelve a codificar y lo escribe, fuera de toda transacción.
  2. `record` lo registra dentro de la unidad de trabajo del movimiento.

  Si esa unidad de trabajo falla, el archivo queda en el disco sin registro, y el job lo borra al día siguiente.

### Los comprobantes del libro

- **`movement_attachment` liga cada archivo a su movimiento.** Un archivo pertenece a un solo movimiento.
- **Agrega y quita comprobantes quien puede cambiar el movimiento** (`CashbookAccess.forWriting`). Un mes cerrado congela también sus comprobantes, y uno de la historia del edificio no va a la bitácora, como sus movimientos.
- **Los permisos se revisan antes de guardar el archivo,** así que nadie sin permiso pone un archivo en el disco. Se vuelven a revisar al registrarlo, por si el mes se cerró mientras tanto.
- **Quitar un comprobante solo marca el archivo** (`removed_at`). Desaparece del movimiento al instante, pero sigue en el disco 30 días.
- **La bitácora registra `ATTACHMENT_ADDED` y `ATTACHMENT_REMOVED`,** con el movimiento, el nombre, el tipo, el tamaño y la huella; nunca el archivo.
- **El reporte del mes trae los comprobantes de cada movimiento** (`movement.attachments`), y la lista del libro marca con un clip los movimientos que tienen.

### Servirlos

- **`POST /api/movements/:id/attachments`** (multipart, la parte `file`), **`DELETE …/:fileId`** y **`GET …/:fileId`**.
- **La descarga pide sesión, como cualquier otra ruta.** La sesión vive en la memoria de la app, así que un enlace normal no la llevaría. Por eso la app descarga el archivo con su sesión y lo muestra desde la memoria. No hay direcciones públicas ni contraseñas en la dirección.
- **Las cabeceras de la descarga:**
  - `Content-Type` el guardado;
  - `X-Content-Type-Options: nosniff`;
  - `Content-Security-Policy: sandbox`;
  - `Cache-Control: private, max-age=3600`;
  - `Content-Disposition: inline`, con el nombre en ASCII y en UTF-8.
- **Busboy lee el nombre de la parte como Latin-1,** mientras que los navegadores lo mandan en UTF-8. La API lo vuelve a leer como UTF-8 cuando es válido.
- **Los dos nginx aceptan hasta 12 MB** (`client_max_body_size`). La API sigue limitando cada ruta: 1 MB el JSON y 10 MB un archivo.

### Borrar del disco

- **Un job a las 4:15 (`purge-files`), después del respaldo de las 3:30, borra del disco:**
  - los archivos quitados hace más de 30 días, marcándolos como purgados;
  - los que nunca se registraron, después de un día.
- **Así una base restaurada de días atrás no nombra archivos que ya no existen,** aunque no se restauren los archivos.

### Respaldos

- **`backup.sh` respalda la carpeta de archivos en la misma corrida, después de la base:** una instantánea de `/files` (el volumen, montado solo para lectura en el servicio `restic`), en el VPS y en B2, con la misma retención. Como la base va primero, la copia de archivos tiene todos los que el respaldo de la base nombra.
- **Cada corrida deja dos instantáneas.** Los comandos que sacan la base piden `--path /depadmin.dump`, y el resumen del respaldo también.
- **`restore-test.sh` comprueba los archivos:** restaura la última copia de archivos junto a la base de prueba y compara el SHA-256 de cada archivo que la base nombra.
- **`OPERACION.md` explica cómo restaurar los archivos.**

## Consecuencias

- **Un cambio a mano en producción, una vez:** `client_max_body_size 12m` en el virtual host del VPS (`DESPLIEGUE.md` §5). Sin él, el nginx del VPS rechaza cualquier foto de más de 2 MB.
- **El disco del VPS carga los archivos:** hasta 2 GB con el límite de hoy (`FILES_MAX_TOTAL_MB`), más su copia de respaldo en el VPS. B2 cobra a partir de 10 GB.
- **`sharp` es una dependencia nativa.** Corre en la laptop del administrador (sin AVX2) y en la imagen `bookworm-slim`. Si una actualización la rompe en una CPU vieja, se verá como «illegal instruction».
- **Los usuarios de solo lectura ven los comprobantes.** Una factura con datos de otra persona se ve tanto como el movimiento al que respalda.
- **Borrar un movimiento no quita sus comprobantes:** el borrado es lógico, y sus archivos se quedan con él, como su registro en la bitácora. Ocupan disco mientras tanto.
- **Otro módulo que necesite archivos usa el mismo `FILE_STORE`.** Por ejemplo, la fase 26 podría ligar el reglamento escaneado a su versión inicial.
