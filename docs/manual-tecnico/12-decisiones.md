# Las decisiones

Cada decisión que cambió una regla o la forma de la app está escrita como un ADR (Architecture Decision Record) en `docs/adr/`. Tiene su contexto, lo que se decidió con sus alternativas y sus consecuencias. La tabla de este capítulo se lee de esos archivos al imprimir el manual.

## Cómo se usan

- **Antes de cambiar algo que un ADR decidió,** léelo: casi siempre explica por qué la alternativa obvia no se tomó.
- **Una decisión nueva** se escribe como el siguiente número, copiando la forma de cualquiera.
- **Un ADR no se borra.** Si otra decisión lo reemplaza, su estado lo dice y apunta a la nueva, como el 0028 (la guía) con el 0050 (los manuales).

## Las que más pesan

- **0002, la arquitectura hexagonal:** el dominio no depende de nada.
- **0014, la bitácora:** solo se agrega, y la base lo garantiza.
- **0015, los turnos:** se calculan, y solo se guardan las excepciones.
- **0021, la concurrencia:** el dominio revisa, la base atrapa la carrera.
- **0023, el historial en papel:** los meses de antes de la app son meses normales.
- **0026, el despliegue:** Docker Compose detrás del nginx del VPS.
- **0031, quién gobierna:** el administrador en turno y las votaciones, no el superadmin.
- **0044, los recibos firmados:** firma de la app, emisión del administrador y verificación por QR.
