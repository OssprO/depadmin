# ADR-0041: Paletas de acento por fecha, de un catálogo incluido en la app

**Estado:** Aceptado · **Fecha:** 2026-12-02

## Contexto

La fase 30 (`docs/PLAN-ETAPA-3.md`) pide paletas por fecha: el superadmin elige una y un rango de días (la navideña en diciembre, por ejemplo). Solo cambian los acentos, nunca los colores del dinero que entra y sale ni el fondo; cada paleta tiene versión clara y oscura, y se rechaza si no pasa el contraste WCAG AA, calculado en `packages/shared`.

Dos hechos pesaron:

- **La CSP de producción** (`infra/web/security-headers.conf`, `style-src 'self'`) prohíbe los estilos escritos en el HTML: atributos `style` y elementos `<style>`. No prohíbe cambiar estilos desde un script por el CSSOM (`style.setProperty`).
- **El tema sigue al sistema operativo** (ADR-0024): no hay un interruptor, y una paleta no debe cambiar eso.

## Decisión

Se decidió con el administrador:

- **Dos PRs para la fase 30:** la 30a (calendario del libro, solo frontend) y la 30b (este ADR).
- **Un catálogo incluido en la app, no colores libres.** `PALETTES` en `packages/shared` (Navidad, Fiestas patrias, Día de muertos y Primavera), cada una con su acento y el texto sobre él, en claro y en oscuro. `paletteProblems` calcula el contraste WCAG (luminancia relativa de sRGB) del texto sobre el acento y del acento sobre cada superficie del tema (`THEME_SURFACES`, que copia el fondo y las tarjetas de `index.css`), y exige 4.5:1 en ambos, porque el acento también es texto (enlaces) y contorno. Las pruebas de `shared` recorren el catálogo, y `SchedulePalette` vuelve a revisarlo (`PALETTE_CONTRAST_TOO_LOW`), así que una paleta que algún día no pase nunca llega a una pantalla.
- **La programa el superadmin.** Es la apariencia de la app, no una decisión del edificio ni toca dinero, así que es tarea del auxiliar (ADR-0031). Programar y quitar quedan en la bitácora.
- **Módulo `appearance`,** que no depende de ningún otro. La tabla `palette_schedule` (paleta, primer y último día) solo agrega (ADR-0029); un `CHECK` pide el orden y una restricción de exclusión (`daterange … WITH &&`) impide que dos programaciones compartan un día, aun si dos peticiones pasan la revisión del dominio a la vez (`translateViolations` la vuelve `PALETTES_OVERLAP`). No se programa un periodo ya terminado.
- **Rutas:** `GET /api/appearance/palette` es pública (la paleta de hoy, para que el login también la lleve); `GET /api/appearance/palettes` lista la de hoy y las que vienen; `POST` y `DELETE /api/appearance/palettes[/:id]` son del superadmin.
- **Cómo se aplica:** `SeasonalPalette`, al pie de la app, pide la paleta de hoy (cada hora, porque una empieza a medianoche) y `applyPalette` pone sus cuatro colores como variables CSS en `<html>` por el CSSOM, con `data-palette`. `index.css` los usa solo bajo `:root[data-palette]`, para `--primary`, su texto, `--ring` y los del menú lateral, y elige los claros u oscuros con `prefers-color-scheme`. Se comprobó en Chromium con la CSP de producción que el CSSOM no se bloquea.
- **Pantalla `/admin/palettes`** en _Administración_: el catálogo con una muestra de cada tema, las fechas, y las programadas con «Quitar».

## Consecuencias

- **Una paleta nueva es un cambio de código:** se agrega al catálogo, sus pruebas revisan el contraste, y `palettes.spec` (navegador) la pasa por axe en claro y oscuro sobre Inicio y Turnos. No hay colores libres que revisar a mano.
- **Si cambian el fondo o las tarjetas en `index.css`,** hay que cambiar `THEME_SURFACES`, o el cálculo de contraste revisa contra colores viejos.
- **Cada pantalla hace una petición más,** pública y pequeña, cacheada una hora. Las pruebas que cuentan las llamadas a la API la excluyen.
- **Un periodo pasado no se puede programar ni editar;** para cambiar uno vigente, se quita y se programa de nuevo.
