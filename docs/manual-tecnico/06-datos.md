# El modelo de datos

La base es PostgreSQL 18, con Prisma 7 ([ADR-0003](../adr/0003-prisma.md) y [ADR-0012](../adr/0012-persistencia.md)). El esquema está en `backend/prisma/schema.prisma`, y las tablas de este capítulo se leen de él al imprimir el manual, agrupadas por el módulo dueño de cada una.

## Lo que el esquema no dice

Prisma no ve todo lo que hay en la base. Estas reglas están escritas a mano en el SQL de las migraciones (`backend/prisma/migrations/`):

- **Los triggers de la bitácora,** que impiden actualizar o borrar `audit_log`, y los permisos que se le retiraron a la app.
- **Las restricciones de exclusión,** como la que impide pagar dos veces la misma semana de basura o programar dos paletas el mismo día.
- **Los `CHECK`,** como que un importe sea positivo o que un mes cerrado tenga su foto de saldos.
- **El trigger del folio,** que numera cada pago de depto al insertarlo, de una secuencia que nunca reutiliza un número.

Una migración nueva que necesite algo así se crea con `prisma migrate dev --create-only` y se edita a mano.

## Las migraciones solo agregan

- **`deploy.sh` regresa a las imágenes anteriores** si una versión nueva no arranca sana, pero no regresa la base ([ADR-0029](../adr/0029-estabilidad.md)).
- **Por eso una migración solo agrega** columnas y tablas. Borrar o renombrar espera a una versión posterior, cuando ya ningún código usa lo viejo.

## Cómo leer las tablas

- **El nombre en `código`** es el de la tabla en la base; a su lado, el del modelo en el código.
- **«Columna»** es el nombre en la base; **«Tipo»,** el de Prisma, con `?` si admite nulos y en cursivas si es un enum de la lista del final.
- **Las fechas del negocio** (`Date`) no tienen hora; los instantes (`Timestamptz`) se guardan en UTC.
- **Los importes son centavos enteros** (`Int`), nunca flotantes.
- **Las notas** vienen del propio esquema, en inglés como el código.
