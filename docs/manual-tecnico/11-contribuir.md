# Cómo contribuir

## Levantar el proyecto

```bash
pnpm install          # también compila packages/shared y genera el cliente de Prisma
pnpm db:up            # PostgreSQL 18 en el puerto 5433 y Mailpit (correos en http://localhost:8025)
cd backend && pnpm db:migrate && pnpm db:seed && cd ..
pnpm dev              # packages/shared en modo watch, la API en :3000 y la app en :5173
```

El seed crea los 10 deptos, sus cuentas de dueño, el superadmin (con `SUPERADMIN_USERNAME` y `SUPERADMIN_PASSWORD` del `.env`) y las tarifas.

## Cómo se trabaja

- **Una fase por PR,** siempre a `develop`. Primero se explica el diseño, luego se implementa con sus pruebas, y la siguiente fase espera a que se fusione la anterior. `develop` pasa a `main` cuando se quiere desplegar.
- **Commits convencionales** (Conventional Commits), que commitlint revisa: `feat:` sube la versión menor, `fix:` y los demás la de parche, y un `!` o `BREAKING CHANGE:` la mayor. El encabezado no pasa de 100 caracteres.
- **Husky corre lint-staged en cada commit:** ESLint y Prettier sobre lo que se agrega.
- **Una decisión que cambia una regla del dominio** se escribe como ADR en `docs/adr/`, con las secciones _Contexto_, _Decisión_ y _Consecuencias_.

## Agregar algo nuevo

- **Un caso de uso de escritura:** una clase en `application/`, dentro de `UnitOfWork.run()`. Revisa los permisos con las políticas del dominio, registra en la bitácora con `trackChanges` y lanza un `DomainError` con código. Cada código nuevo necesita su mensaje en español en `frontend/src/lib/error-messages.ts`, y cada acción, entidad o campo, su etiqueta en `features/audit/labels.ts`.
- **Una ruta:** valida con un contrato de `packages/shared` y llama a un caso de uso. Si debe funcionar sin sesión, `@Public()`; si antes de aceptar los términos, `@BeforeTerms()`. Su descripción va en `packages/manuals/src/technical/descriptions.ts`, o la prueba del manual falla.
- **Una tabla:** en `schema.prisma`, con su migración, que solo agrega. Su descripción también va en `descriptions.ts`.
- **Una variable de entorno:** en el esquema de `env.ts`, en `.env.example` y, si producción la necesita, en el compose y en `infra/env.production.example`.
- **Una pantalla:** en su `features/<función>/routes/`, declarada en `app/router.tsx` y en el menú (`app/navigation.ts`). Si la guía la muestra, agrega su tarea a `guide.ts` y vuelve a tomar las capturas.
- **Un trabajo programado:** en la carpeta `jobs/` del módulo, envuelto en `JobRunner`, con su descripción en `descriptions.ts`.

## Antes de abrir el PR

```bash
pnpm format && pnpm lint && pnpm typecheck
pnpm test && pnpm test:int && pnpm test:e2e
pnpm build && pnpm test:browser
```

- **Si una pantalla de la guía cambió:** `pnpm guide` vuelve a tomar las capturas e imprime el manual de usuario.
- **Si solo cambió el texto de la guía:** `pnpm manuals`.
- **El PDF va en el último commit del PR,** para que diga la versión con que saldrá.

## Las trampas conocidas

`CLAUDE.md`, en la sección _Gotchas_, tiene cada una. Las que más tropiezan:

- **Imports del backend:** los relativos llevan `.js`, y no se usa `import type` para una clase que se inyecta.
- **`packages/shared`:** se vuelve a compilar después de cambiarlo.
- **Base de datos:** `prisma migrate reset` lo corre una persona, no un agente de IA, y los `CHECK` y triggers se escriben a mano en la migración.
- **Laptop del administrador:** no tiene AVX2, y un binario nativo nuevo puede morir ahí con «illegal instruction» aunque CI pase.
