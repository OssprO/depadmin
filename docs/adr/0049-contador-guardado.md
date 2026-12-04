# ADR-0049: El contador de efectivo guarda el estado de cada dueño, sin bitácora

**Estado:** Aceptado · **Fecha:** 2026-12-04

## Contexto

A veces el administrador en turno presta su propia cuenta bancaria para recibir las cuotas por transferencia, y el dinero se queda ahí hasta que lo saca. Para cuadrar necesita:

- sumar el efectivo y lo que hay en su cuenta;
- compararlo con la caja del libro;
- guardar lo que contó, para seguirlo después.

Hasta ahora el contador de efectivo (fase 15, _Herramientas_) solo sumaba billetes y monedas en el navegador. No llamaba a la API, no guardaba nada, y `CLAUDE.md` decía que las herramientas nunca llaman a la API ni tocan los libros.

La fase 38 (`docs/PLAN-ETAPA-4.md`) ya dejó respondidas sus preguntas:

- **Pregunta 12:** guarda cualquier dueño, cada uno lo suyo. Los lectores y el superadmin cuentan sin guardar.
- **Pregunta 13:** se guarda en el servidor, uno por usuario, privado: nadie más lo ve, ni el superadmin.
- **Pregunta 14:** la cuenta del administrador es un solo importe.

## Decisión

### La cuenta y la comparación

- **Una tercera sección, «En cuenta del administrador»,** con un importe en pesos y centavos. El total suma billetes, monedas y cuenta.
- **«Caja según el libro»** es el mismo saldo de la tarjeta «Caja» de Inicio: el saldo final del mes más reciente, en vivo mientras está abierto (`GET /api/months`).
  - No hace falta un permiso nuevo: todos lo leen ya en Inicio.
- **La diferencia se dice con palabras,** no solo con color: «Cuadra», «Sobran $120.00» o «Faltan $120.00». El borde verde o rojo de siempre la acompaña.
- **Sin conexión el contador sigue sumando.** Solo la comparación dice que no pudo cargar la caja.
- **Las denominaciones y las sumas viven en `packages/shared`** (`DENOMINATIONS`, `piecesTotal`, `cashCountTotal`), así la API valida las mismas piezas. Los textos del formulario siguen en `features/tools/cash-count.ts`.

### Lo guardado

- **El módulo `tools`** tiene la tabla `cash_count`, con una fila por usuario: las piezas (JSON, solo las que tienen algo), el importe en cuenta, la caja al guardar y cuándo. Guardar reemplaza el último; no hay historia.
- **La caja al guardar la lee la API** (`GetMonthHistory` de `reports`), no la manda el navegador: el backend es la autoridad en el dinero. Es null antes de que empiecen los libros.
- **Rutas «del usuario actual»:** `GET`, `PUT` y `DELETE /api/tools/cash-count`.
  - No llevan id: cada caso de uso trabaja con `actor.userId`.
  - Así nadie, ni el superadmin, puede pedir el conteo de otro. La privacidad sale de la forma de la ruta, sin una regla que se pueda olvidar (IDOR).
- **Guarda cualquier dueño** (`assertMaySaveCashCount`):
  - un lector recibe `READ_ONLY`;
  - el superadmin, `OWNERS_ONLY`.
  - Leer y borrar no necesitan regla: cada quien solo alcanza lo suyo.
- **En pantalla:**
  - Al volver, el contador abre con lo guardado, si no se ha escrito nada: «Guardado el 12 de enero de 2027 a las 18:40. La caja era $4,250.00; hoy es $4,400.00.».
  - «Borrar lo guardado» lo quita.
  - «Limpiar» sigue limpiando solo la pantalla.

### Sin bitácora

Guardar o borrar un conteo **no se audita**. Es una excepción a «cada escritura se audita» (ADR-0014):

- **La bitácora la leen todos los usuarios,** así que anotarlo publicaría algo privado.
- **No es un dato del edificio:** no cambia libros, cuentas ni turnos. Es una nota de trabajo de una persona.

## Consecuencias

- **La regla de las herramientas cambia:** pueden leer lo que ya lee cualquier usuario y guardar datos propios del usuario, pero nunca escriben los libros.
- **Lo guardado sigue a la persona,** entre el celular y la computadora y al cambiar de celular. Al pasar el turno, cada dueño conserva el suyo.
- **Guardar necesita conexión.** Contar, no.
- **Borrar una cuenta de usuario borra su conteo** (`ON DELETE CASCADE`). Hoy las cuentas se desactivan, no se borran.
- **El importe de una cuenta bancaria personal queda en la base y en sus respaldos,** cifrados (ADR-0030). No sale en PDF, correo ni bitácora.
