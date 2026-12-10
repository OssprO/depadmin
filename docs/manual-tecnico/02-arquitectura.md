# La arquitectura

El backend es hexagonal ([ADR-0002](../adr/0002-arquitectura-hexagonal.md)): las reglas del negocio no saben de HTTP, de la base de datos ni de Nest, y lo de afuera llega por puertos. Así cada regla se prueba sola, en milisegundos, y cambiar un adaptador no toca el dominio.

## Las capas de un módulo

Cada módulo vive en `backend/src/modules/<módulo>/`, con las mismas carpetas:

| Carpeta           | Qué va ahí                                                                                            | Puede importar                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `domain/`         | Entidades, objetos de valor, reglas y los puertos que necesita (interfaces con su token de inyección) | Solo el `shared-kernel`: ningún paquete ni API de Node              |
| `application/`    | Los casos de uso, una clase cada uno, y lo que el módulo publica para otros                           | Su dominio, el `shared-kernel` y el `application/` de otros módulos |
| `infrastructure/` | Los adaptadores: repositorios de Prisma, el PDF, la firma, el correo                                  | Todo lo anterior y los paquetes                                     |
| `http/`           | Los controladores: validan la petición y llaman a un caso de uso                                      | `application/` y la plataforma                                      |
| `jobs/`           | Los trabajos programados, que llaman a un caso de uso                                                 | `application/` y la plataforma                                      |

Además, cada módulo tiene su `<módulo>.module.ts`, que une todo para Nest. `backend/src/shared-kernel/` tiene lo que comparten los dominios (`LocalDate`, `YearMonth`, `Money`, `WriteAccessPolicy`, los puertos globales), y `backend/src/platform/` lo técnico (configuración, Prisma, HTTP, reloj, trabajos).

La regla de las capas no depende de la disciplina: ESLint la revisa en cada commit y en CI (`hexagonalPolicies` en `eslint.config.js`, con eslint-plugin-boundaries).

## Un caso de uso de escritura

Todos siguen el mismo camino:

1. El controlador valida el cuerpo con su contrato Zod (`ZodValidationPipe`) y saca quién llama (`@CurrentActor()`).
2. El caso de uso abre una unidad de trabajo (`UnitOfWork.run()`), una transacción de PostgreSQL que los repositorios usan sin pasarla de mano en mano (AsyncLocalStorage).
3. Revisa los permisos con las políticas del dominio, como `WriteAccessPolicy`, nunca en un guard de HTTP.
4. Carga las entidades, apunta sus valores (`trackChanges`), las cambia y las guarda.
5. Escribe en la bitácora (`AUDIT_TRAIL`) dentro de la misma transacción: si algo falla, no queda ni el cambio ni su registro.
6. Si debe salir un correo, lo deja en la bandeja de salida (`OUTBOX`) en la misma transacción, y se envía después del commit.

Los errores del dominio son clases de `DomainError` con un código (`MONTH_CLOSED`, `NOT_RESPONSIBLE`…). Un filtro global los convierte en respuestas RFC 9457 (Problem Details) con su estado HTTP, y el frontend traduce cada código a un mensaje en español.

## Entre módulos

- **Un módulo llama a otro solo por su `application/`,** nunca por su repositorio, y su módulo de Nest importa al otro. El grafo no tiene ciclos; el capítulo siguiente lo dibuja.
- **Cuando uno de abajo necesita preguntarle algo a uno de arriba** (por ejemplo, si un mes está abierto), la pregunta es un puerto del `shared-kernel` que el de arriba responde de forma global: `MONTH_LEDGER`, `SHIFT_ROSTER`, `PAPER_RECORD`, `TERMS_GATE`, `AUDIT_TRAIL`, `OUTBOX`, `FILE_STORE`.

## El dinero, las fechas y la concurrencia

- **El dinero son centavos enteros** dentro de `Money`; nunca hay flotantes.
- **Las fechas del dominio son `LocalDate` y `YearMonth`,** nunca `Date`, y no dependen de la zona horaria del servidor. «Hoy» viene del puerto `Clock`, en la hora de la Ciudad de México; las pruebas lo fijan.
- **Dos peticiones a la vez no rompen una regla** ([ADR-0021](../adr/0021-concurrencia.md)): el dominio revisa primero, y una restricción de la base atrapa a las dos que pasan juntas; `translateViolations` la convierte en el mismo error del dominio. Lo que escribe en un mes lo bloquea antes (`holdOpen`), y una transacción que PostgreSQL aborta por un interbloqueo se reintenta.

## El frontend

El frontend no decide nada del dinero ni de los turnos: muestra lo que calcula el backend y valida los formularios con los mismos contratos Zod. Su organización está en el capítulo 1.5.
