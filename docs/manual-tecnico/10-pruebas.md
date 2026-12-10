# Las pruebas

Cada capa se prueba donde es más barato hacerlo ([ADR-0008](../adr/0008-pruebas.md)): las reglas en milisegundos, los adaptadores contra un PostgreSQL de verdad, y la app completa en un navegador.

## Los niveles

| Nivel       | Qué prueba                                                                            | Archivos                                  | Comando                                         |
| ----------- | ------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------- |
| Unitarias   | Dominio, casos de uso con dobles en memoria, componentes de React                     | `*.spec.ts`, `*.spec.tsx` junto al código | `pnpm test`                                     |
| Integración | Los repositorios de Prisma y la API completa contra PostgreSQL 18 en Testcontainers   | `backend/test/*.int-spec.ts`              | `pnpm test:int`                                 |
| HTTP        | La configuración de HTTP de la API, sin base                                          | `backend/test/*.e2e-spec.ts`              | `pnpm test:e2e`                                 |
| Navegador   | La app compilada, con su API y su base, en Playwright: celular, tableta y computadora | `e2e/tests/`                              | `pnpm test:browser`                             |
| Mutación    | Si las pruebas del dominio atrapan un cambio en el código                             | Stryker sobre el dominio                  | `pnpm --filter @depadmin/backend test:mutation` |

Las pruebas de integración y de navegador necesitan Docker. Las de navegador corren sobre la compilación: primero `pnpm build`.

## Los mínimos

- **El dominio y la aplicación del backend,** 90 % de cobertura (`pnpm --filter @depadmin/backend test:cov`).
- **El frontend,** los mínimos de su `vitest.config.ts`.
- **Las mutaciones del dominio,** un puntaje de 92 o más; si baja, Stryker falla.

Los tres corren en CI menos las mutaciones, que se corren a mano: tardan.

## Las herramientas de cada nivel

- **Errores del dominio:** se comprueban por código, con `toThrow(withCode('MONTH_CLOSED'))`.
- **Fechas:** `FixedClock.on('2026-10-02')` fija «hoy». Nunca dependen del día en que corren.
- **Dobles en memoria:** cada módulo tiene los suyos en `application/testing.ts`, y la bitácora, el correo y los archivos en `backend/test/support/` (`RecordingAuditTrail`, `RecordingOutbox`, `FakeFileStore`).
- **Base de datos:** `useTestDatabase()` vacía las tablas antes de cada prueba, menos la bitácora, que no se puede borrar; por eso una prueba que la lee filtra por su propia entidad.
- **API completa:** `useTestApp()` levanta el `AppModule` real sobre esa base, con el reloj y los proveedores que la prueba pida.
- **Carreras entre peticiones:** `backend/test/concurrency.int-spec.ts`.
- **Propiedades:** la asignación de pagos se prueba con fast-check sobre miles de casos generados.
- **Frontend:** `renderApp(path)` monta la app entera y `fakeApi()` responde por la API.
- **Accesibilidad:** `screens-accessibility.spec` pasa axe por cada pantalla, en los tres tamaños y en tema claro y oscuro.

## La integración continua

`.github/workflows/ci.yml` corre en cada PR:

1. el formato, el lint (con la regla de las capas) y los tipos;
2. las pruebas unitarias, con los mínimos de cobertura;
3. la integración y HTTP;
4. la compilación;
5. la impresión de los dos manuales;
6. las pruebas de navegador;
7. la auditoría de dependencias y las imágenes de producción, en trabajos aparte.

Cuando CI pasa en `main`, `.github/workflows/deploy.yml` publica las imágenes en GHCR y despliega en el VPS ([ADR-0027](../adr/0027-versiones.md)).
