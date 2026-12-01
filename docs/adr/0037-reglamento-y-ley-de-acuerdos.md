# ADR-0037: Reglamento y ley de acuerdos, con sus versiones

**Estado:** Aceptado · **Fecha:** 2026-12-01

## Contexto

La fase 26 (`docs/PLAN-ETAPA-3.md`) publica el texto vigente de los dos documentos del edificio. Es la base de las reformas por votación de la fase 27, que se hace el mismo día. Lo que había en papel:

- **El reglamento interno** es la minuta de la reunión del 14 de enero de 2023. Tiene siete apartados (áreas comunes, fachada, ruido, seguridad, estacionamiento, mascotas y comunicación) con reglas en viñetas, sin artículos numerados. Trae también los nombres de los asistentes y sus firmas.
- **La ley de acuerdos no estaba escrita.** Solo existía el rol 2026–2028, con la rotación y la multa. Las demás reglas vivían en la app y en el SPEC.

Se decidió con el administrador, antes de implementar:

- **Solo se descarga la versión vigente,** para evitar confusiones. Las anteriores se leen y se comparan en pantalla.
- **Nada que la fase 27 tenga que deshacer.** Por eso aquí no se registran reformas aprobadas en asamblea: las versiones nuevas saldrán de las votaciones.

## Decisión

### Los documentos y sus versiones

- **Un módulo nuevo, `governance`,** con dos documentos: `HOUSE_RULES` (reglamento interno) y `AGREEMENTS` (ley de acuerdos).
- **Cada documento es una serie de versiones numeradas desde 1** (`document_version`, clave: documento y número). La vigente es la última.
- **Cada versión guarda:**
  - su texto;
  - desde cuándo rige, que nunca es una fecha futura;
  - de dónde sale, hasta 300 caracteres;
  - su origen;
  - quién la registró y cuándo.

  Hay un CHECK por campo. Además, la versión 1 y solo ella es `INITIAL`; la fase 27 agregará el origen de las reformas.

- **Cada versión rige hasta el día antes de que empiece la siguiente** (`validUntil`).

### La versión inicial

- **La captura el superadmin** (`SetInitialVersion`, `SUPERADMIN_ONLY` para los demás). Transcribir un papel es trabajo de auxiliar y no decide nada (ADR-0031).
- **Se puede corregir mientras sea la única versión,** por si la transcripción tiene un error.
  - La corrección reemplaza la versión, y la bitácora guarda el texto anterior completo (`DOCUMENT_VERSION_CORRECTED`).
  - Con una segunda versión, la inicial queda fija (`INITIAL_VERSION_LOCKED`).
- **La bitácora registra `DOCUMENT_VERSION_ADDED` y `DOCUMENT_VERSION_CORRECTED`** con el texto completo. La pantalla de la bitácora muestra su principio y su largo.
- **Los textos iniciales se preparan fuera del repositorio,** en `Documents/importacion/`, como el historial: el reglamento transcrito sin nombres y un borrador de la ley de acuerdos para que el administrador lo revise.

### El texto

- **Markdown sencillo:**
  - `## Apartado` empieza un apartado;
  - `- ` empieza una regla (también `-regla`, como lo deja Word);
  - lo demás es un párrafo;
  - una línea justo después de una regla la continúa.
- **El analizador está en `packages/shared` (`parseDocument`)** y lo usan la pantalla y el PDF.
  - Produce bloques simples, nunca HTML, así que nada del texto se ejecuta.
  - Los apartados forman el índice.
- **Los importes no se escriben a mano.** El texto cita `{{cuota}}`, `{{limpieza}}`, `{{basura}}` y `{{multa}}`, y la app pone la tarifa de _Parámetros_.
  - Cada versión usa las tarifas de su época: la vigente, las de hoy; una anterior, las de su último día.
  - Antes de que existan tarifas, el texto dice «(sin definir)».
  - Un parámetro desconocido se rechaza al guardar.

### Leer, comparar e imprimir

- **Una sección _Reglamento_** en «Más» y en el menú lateral, con los dos documentos (`/rules/house-rules`, `/rules/agreements`). La lee cualquiera con sesión (pregunta 31).
- **Cada documento muestra su versión vigente** con el índice de apartados y el PDF. En «Versiones» está cada versión, para leerla tal cual fue o compararla con la vigente.
- **La comparación es palabra por palabra, con `diff` (jsdiff),** que no usa `eval`.
  - Lo agregado va subrayado y lo quitado tachado, y un lector de pantalla oye cuál es cuál.
  - Se compara el texto como se escribió, así que un cambio de cuota no aparece como un cambio del reglamento.
  - `TextDiff` es el componente que la fase 27 usará para mostrar una reforma contra el texto vigente.
- **El PDF es solo de la versión vigente** (`GET /api/documents/:kind/document.pdf`), con react-pdf y las fuentes estándar.
  - El adaptador cambia lo que esas fuentes no dibujan por algo equivalente: «→» por «->», «−» por «-». Lo demás se vuelve «?».

### Rutas

- `GET /api/documents/:kind`: la vigente con sus importes, la lista de versiones y si quien pregunta puede capturar.
- `GET /api/documents/:kind/versions/:number`: cualquier versión.
- `PUT /api/documents/:kind/initial`: la transcripción o su corrección.
- `GET /api/documents/:kind/document.pdf`: el PDF de la vigente.

## Consecuencias

- **Hasta la fase 27 cada documento tiene una sola versión,** así que «Versiones» no tiene con qué comparar. La comparación se prueba con versiones de prueba.
- **El grafo de módulos suma `governance` → `settings`,** para los importes (`GetRates`).
- **La fase 27 agrega, sin cambiar nada de esto:**
  - el origen de las reformas, un valor nuevo del enum;
  - el enlace de cada versión a su votación;
  - los parámetros de la mayoría y el plazo.

  Además, una reforma y una corrección de la versión inicial que coinciden tendrán que ordenarse con un candado.

- **El texto de la ley de acuerdos es del edificio.** El borrador describe lo que la app ya aplica; si el administrador lo cambia, la app no cambia con él.
