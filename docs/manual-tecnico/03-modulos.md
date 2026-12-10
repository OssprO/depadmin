# Los módulos

El backend tiene un módulo por cada parte del negocio, bajo `backend/src/modules/`. El diagrama y la tabla de este capítulo se leen de sus `*.module.ts` al imprimir el manual: si un módulo empieza a importar otro, aquí aparece.

## Cómo leer el diagrama

- **Cada módulo está arriba de los que importa.** Los de la fila de abajo no dependen de ningún otro módulo; el Inicio (`dashboard`), que lee de casi todos, queda en la cima.
- **Las líneas van de quien importa a lo que importa.** Un módulo llama a otro solo por lo que exporta su `application/`.
- **Los globales** (`@Global()`) además responden un puerto del `shared-kernel` que otros usan sin importarlos. Así `reports` contesta si un mes está abierto (`MONTH_LEDGER`) a `cashbook`, que está debajo de él.

## Los que ven todo

- **`audit`, `mail` y `files`** no dependen de nadie y todos los usan por su puerto: la bitácora, la bandeja de salida y el almacén de archivos.
- **`identity`** tiene las cuentas, y responde quién recibe cada correo (`EmailRecipients`).
- **`reports`** es el corazón de los libros: abre y cierra los meses, calcula los saldos y produce los PDF. Lee de `cashbook`, `billing`, `shifts`, `settings` y `units`.

## Los módulos
