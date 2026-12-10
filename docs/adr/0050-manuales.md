# ADR-0050: Los manuales se imprimen desde el repositorio, con la guía de la app como fuente

**Estado:** Aceptado · **Fecha:** 2026-12-09

## Contexto

La fase 44 (`docs/PLAN-ETAPA-4.md`) pide dos manuales completos, con diseño editorial:

- portada, índice, secciones numeradas, encabezados y pies de página;
- capturas uniformes, glosario, y la versión y la fecha de la app;
- en PDF con la marca de agua de DepAdmin, como los recibos, y sin «Hecho en México»;
- generados desde el repositorio, para volver a generarlos en cada versión.

El de usuario cubre todas las capacidades por rol (lector, dueño, administrador en turno, superadmin). La guía de la app se reorganiza igual, y sus capturas automáticas lo alimentan (pregunta 19: «el de usuario también como la guía dentro de la app»).

La guía de la fase 18 ([ADR-0028](0028-guia-de-usuario.md)) era para los dueños: 16 tareas, sin la cuenta de solo lectura ni el superadmin, y la administración del turno en dos temas. Su PDF salía de `/help/print`, una página de la app impresa por Chromium, sin portada, índice ni números de página.

## Decisión

### Dos PR

- **44a:** el manual de usuario, la guía por rol y la imprenta que los arma.
- **44b:** el manual técnico, con la misma imprenta.

### Una sola fuente: la guía de la app

- **`frontend/src/features/help/guide.ts` se divide en cinco partes,** cada una con su público:
  1. Primeros pasos: todos.
  2. Consultar las cuentas del edificio: todos, también las cuentas de solo lectura.
  3. Tu depto: cada dueño.
  4. La administración del turno: el dueño que administra.
  5. El superadmin.
- **Pasa de 16 a 47 tareas.** Cada afirmación se revisó contra el código: el nombre de cada botón, quién ve qué y en qué orden.
- **_Ayuda_ muestra las mismas partes,** con un glosario de 30 palabras (`/help/glossary`).
  - Los nombres entre «» van en negritas, para encontrar de un vistazo qué tocar.
  - `/help/print` desaparece: el manual reemplaza el PDF de la guía (`/manual-de-usuario-depadmin.pdf`).
- **El manual agrega lo que en el celular sobra:**
  - «Antes de empezar», con una tabla de qué puede hacer cada cuenta;
  - «Sobre este manual», que dice de qué versión es y que las capturas son datos de ejemplo.

### La imprenta: `packages/manuals`

- **Arma un HTML con el contenido** (`layout.ts` y `manual.css`) y lo imprime el Chromium de Playwright, el mismo que ya instala CI. Chromium 131 y posteriores ya cubren lo que hace falta:
  - **páginas con nombre:** cada parte la suya, con su nombre en el encabezado;
  - **cajas de margen:** «página 12 / 86» y la versión al pie;
  - **la marca de agua:** un elemento fijo, que se repite en cada hoja.
- **Imprime dos veces, por lo menos.** Así el índice dice la página de cada tema:
  - la primera impresión dice dónde cayó cada tema;
  - la segunda escribe esas páginas en el índice;
  - para en cuanto una impresión coincide con la anterior.

  La página de cada tema sale de los destinos con nombre a los que apunta su enlace en el índice. Se leen con `pdf-lib`, que el backend ya usa para firmar.

- **`pdf-lib` escribe además los marcadores y las propiedades del documento:**
  - los marcadores de Chromium pierden el espacio cuando un título se parte en dos líneas;
  - las propiedades son el título, el autor, el idioma y la versión.

  El PDF abre con los marcadores a un lado.

- **Se descartaron:**
  - **react-pdf**, el de los recibos: la maquetación fina (texto junto a la captura, columnas, índice con puntos guía) cuesta mucho más ahí que en CSS.
  - **Paged.js:** Chromium ya hace lo que añadía.
  - **pandoc o LaTeX:** una cadena de herramientas fuera de Node.

### El diseño

- **Tamaño carta,** como se imprime en México.
- **Atkinson Hyperlegible Next para leer,** en 11 a 11.5 puntos.
  - El Braille Institute la diseñó para baja visión, y varios dueños tienen más de 60 años.
  - Alineada a la izquierda, nunca justificada.
- **JetBrains Mono en los títulos,** como la app, y el azul marino de los recibos como acento.
- **Fuentes estáticas, no variables:** Chromium incrusta una variable como Type 3, que algunos lectores de PDF dibujan borrosa.
- **Cada tema empieza en hoja nueva,** para imprimir solo uno. Cada parte abre con su número grande, su público y la lista de sus temas.
- **Una sola escala para todas las capturas:** un celular de 412 píxeles mide 6 cm.
  - Un recorte de tarjeta sale tan grande como en la pantalla completa.
  - Cada captura va junto a su paso, con su texto alternativo como pie.
- **La marca de agua es la de los recibos:** el ícono y «DepAdmin» al 6 %.

### Versión, capturas y CI

- **La versión es la del próximo despliegue,** calculada como el workflow Deploy: la etiqueta más reciente más lo que piden los commits desde ella.
  - Las versiones se etiquetan en `main`, que nunca vuelve a `develop`. Por eso cuenta la etiqueta más reciente aunque no sea ancestro.
  - El PDF se genera en el último commit del PR, después del `feat`, para que diga el número con que saldrá.
- **`pnpm guide` recorre los cinco papeles:**
  - el superadmin antes y después de empezar los libros;
  - el mes pasado;
  - el dueño de 401;
  - quien tenga el turno el día que corre: 401 u otro dueño;
  - una cuenta de solo lectura, y la recuperación de contraseña.

  Pasa de 32 a 61 capturas, y luego imprime el manual (`pnpm manuals`).

- **CI corre `pnpm manuals --check`.** Imprime el manual en una carpeta temporal, así que falla si falta una captura o si las páginas del índice no se asientan. Las pruebas del paquete corren con las demás.

## Consecuencias

- **Cuando cambia una pantalla que la guía muestra:** `pnpm build`, luego `pnpm guide`, revisar las imágenes y subirlas con el PDF.
- **Cuando cambia solo el texto:** `pnpm manuals`.
- **El PDF pesa unos 4.4 MB.** Como el de la guía, va en el repositorio en `frontend/public/` y se descarga desde _Ayuda_.
- **El PDF dice la versión calculada el día que se imprimió.** Si entran más commits antes del despliegue, se imprime otra vez.
- **El manual técnico (44b) es otro `Book`:** sus capítulos salen de Markdown en el repositorio y de lo que se puede leer del código.
