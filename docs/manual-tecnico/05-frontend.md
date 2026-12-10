# El frontend

Una app web de una sola página, pensada primero para el celular, que también se instala como PWA ([ADR-0006](../adr/0006-stack-frontend.md)). No calcula nada del dinero ni de los turnos: muestra lo que responde la API.

## Cómo está organizado

- **Por función,** en `frontend/src/features/<función>/`: su `api.ts` con las consultas de TanStack Query, sus `components/` y sus `routes/`.
- **Las rutas se declaran en código,** en `app/router.tsx`, con TanStack Router. Cada pantalla, salvo el login y el Inicio, se carga aparte (`lazyRouteComponent`). Las guardas van en `beforeLoad` y son solo de navegación: la API revisa lo mismo en cada petición.
- **El menú son datos,** en `app/navigation.ts`: los grupos, las pestañas del celular y lo que lista «Más». Una prueba revisa que cada entrada sea una ruta.
- **Los formularios** usan react-hook-form con los contratos Zod de `packages/shared`.
- **Los componentes** son de shadcn sobre Base UI (no Radix), con íconos Phosphor y Tailwind 4, sin `tailwind.config`: los tokens del tema están en `src/index.css`.

## La sesión

- **El token de acceso y el usuario viven solo en memoria** (`lib/session.ts`); el de renovación es una cookie httpOnly que el navegador no puede leer.
- **Toda llamada pasa por `lib/http.ts`,** que pone el token y renueva una vez si la API responde 401.
- **`AppLayout`** deja de mostrar las pantallas en cuanto la sesión termina, y lleva al login.
- **Si hay términos por aceptar,** la API responde 403 `TERMS_NOT_ACCEPTED` a todo lo demás, y `AppLayout` muestra `AcceptTerms` en lugar de las pantallas.

## Los tamaños de pantalla y el tema

- **El celular es la base.** Desde la tableta (`md`) hay un menú lateral fijo en lugar de la barra de abajo, y el Inicio va en dos columnas; desde la computadora (`lg`), también el libro.
- **El tema sigue al sistema operativo,** sin interruptor. Una paleta programada (ADR-0041) cambia solo los acentos, con variables CSS.
- **El dinero que entra y sale se marca con un borde verde o rojo,** y en las gráficas las salidas van rayadas: nunca solo con el color, para quien no distingue rojo de verde.

## La seguridad del navegador

- **La CSP prohíbe `eval`,** así que `packages/shared` pone Zod en modo `jitless` antes de definir un esquema. Una dependencia nueva que necesite `eval`, scripts en línea u otro origen tiene que cambiar `infra/web/security-headers.conf`.
- **Los errores que nadie atrapó van al log de la API** (`ErrorReporter`, `POST /api/client-errors`), sin las respuestas esperadas de la API.

## La guía de usuario

- **La ayuda es pública,** fuera de la sesión, y sale de un solo archivo de datos: `features/help/guide.ts`, en cinco partes por cuenta ([ADR-0050](../adr/0050-manuales.md)).
- **`pnpm guide` toma sus capturas** recorriendo cada paso con los nombres de sus botones. Luego `pnpm manuals` imprime el manual de usuario.
