# Qué es DepAdmin

DepAdmin administra un edificio de 10 departamentos, el Edificio Correspondencia 63, que se turna la administración entre sus dueños. Reemplaza el reporte en papel de cada mes, que se compartía por WhatsApp, y lo sigue imprimiendo igual, en PDF.

## Lo que hace

- **El libro de cada mes:** los ingresos (las cuotas de cada depto y otros ingresos) y los egresos (la basura cada semana, la limpieza por visita y otros gastos), con su saldo. Un mes se abre el día 1, se cierra cuando terminó, y cerrado ya no cambia.
- **Las cuentas de cada depto:** las cuotas y multas que se le cargan, los pagos que las cubren del más antiguo al más reciente, el adeudo y el adelanto. Cada pago tiene su recibo, con folio, firmado por la app y verificable con un código QR.
- **Los turnos:** cada depto administra dos meses seguidos, en un orden fijo. La app calcula de quién es cada mes y quién puede escribir en él; un depto que no toma su turno paga una multa, y otro lo cubre.
- **El gobierno del edificio:** el reglamento interno y la ley de acuerdos, con sus versiones, y las reformas que votan los dueños; también los cambios de la cuota y las tarifas.
- **La comunicación:** avisos, recordatorios por correo y una agenda de contactos.
- **La memoria:** el historial en papel desde 2022 dentro de los mismos libros, el resumen de cualquier año y una bitácora de cada cambio que nadie puede editar.

## El stack

| Capa          | Qué se usa                                                                                |
| ------------- | ----------------------------------------------------------------------------------------- |
| Monorepo      | pnpm 11 con workspaces, TypeScript 6 estricto, Node 24                                    |
| Backend       | NestJS 12 en ESM, arquitectura hexagonal                                                  |
| Base de datos | PostgreSQL 18 con Prisma 7                                                                |
| Contratos     | Zod 4 en `packages/shared`, los mismos en el servidor y en el navegador                   |
| Frontend      | React 19, Vite 8, TanStack Router y Query, Tailwind 4, shadcn sobre Base UI               |
| PDF           | @react-pdf/renderer, firmados en PAdES con `@signpdf`                                     |
| Correo        | Resend por SMTP, con una bandeja de salida transaccional                                  |
| Pruebas       | Vitest, Testcontainers, Supertest, Playwright, Stryker y fast-check                       |
| Producción    | Docker Compose en un VPS Ubuntu, detrás de su nginx; respaldos con restic en Backblaze B2 |

## El repositorio

| Carpeta             | Qué tiene                                                                         |
| ------------------- | --------------------------------------------------------------------------------- |
| `backend/`          | La API (`@depadmin/backend`)                                                      |
| `frontend/`         | La app web (`@depadmin/frontend`), una PWA                                        |
| `packages/shared/`  | Los contratos Zod y las reglas que comparten los dos lados                        |
| `packages/release/` | Calcula la versión de cada despliegue                                             |
| `packages/manuals/` | Imprime este manual y el de usuario                                               |
| `e2e/`              | Las pruebas de navegador y el guion de las capturas de la guía                    |
| `infra/`            | Docker Compose, nginx, el despliegue y los respaldos                              |
| `docs/`             | La especificación, los planes, los ADR, el despliegue, la operación y este manual |

## La historia, por etapas

- **Etapa 1:** el modelo, los libros, los turnos, los cobros, los cierres, el reporte en PDF y el despliegue.
- **Etapa 2:** el historial en papel, la captura rápida, las cuentas de solo lectura, el contador de efectivo y la guía de usuario.
- **Etapa 3:** la estabilidad (respaldos, avisos de falla, versiones), el correo, los avisos, los recordatorios, los comprobantes, el reglamento, las votaciones, el resumen del año y el calendario de turnos.
- **Etapa 4:** lo que el administrador pidió después de usarla: el menú por grupos, los términos de uso, los recibos firmados, las coberturas temporales, el Inicio con widgets, las sesiones activas, la agenda, una auditoría integral y estos manuales.

Cada etapa tiene su plan en `docs/PLAN-ETAPA-1.md` a `docs/PLAN-ETAPA-4.md`, y la especificación del negocio está en `docs/SPEC.md`.
