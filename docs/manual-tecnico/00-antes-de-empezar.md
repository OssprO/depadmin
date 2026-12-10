# Antes de empezar

Este manual es para quien mantenga DepAdmin: quien corrija un error, agregue una función o tenga que levantar la app en otro servidor. Para usarla, está el manual de usuario, que la app ofrece en _Ayuda_.

## Cómo está armado

- **La parte 1, «El sistema»,** explica cómo está hecha la app y por qué: el stack, la arquitectura hexagonal, los módulos, las reglas del dominio que mandan en el diseño y el frontend.
- **La parte 2, «Los datos y la API»,** se lee del código cada vez que se imprime el manual: las tablas de la base, las rutas de la API, las variables de entorno y los trabajos programados. No se puede quedar atrás del código.
- **La parte 3, «La seguridad»,** dice cómo se protegen las cuentas y los datos, y qué se revisó contra OWASP ASVS.
- **La parte 4, «El despliegue y la operación»,** son los mismos documentos con que se instaló la app en el VPS y con que se atiende cuando algo pasa.
- **La parte 5, «El desarrollo»,** dice cómo se prueba, cómo se contribuye y cuáles fueron las decisiones de arquitectura.
- **Al final,** el glosario del negocio al código: depto es `Unit`, turno es `Shift`, y así cada término.

## Convenciones

- **El código está en inglés y la app en español.** Los identificadores, las tablas y los comentarios del código usan inglés; lo que ve un vecino, español. El glosario traduce de uno a otro.
- **Las rutas de archivos son desde la raíz del repositorio,** como `backend/src/modules/`. Un enlace a un archivo lleva a GitHub.
- **Las decisiones se citan por su ADR,** como ADR-0031, que está en `docs/adr/`.
- **`CLAUDE.md`, en la raíz, es la referencia rápida para quien programa:** cada convención y cada trampa conocida, en una línea. Este manual explica; `CLAUDE.md` recuerda.
