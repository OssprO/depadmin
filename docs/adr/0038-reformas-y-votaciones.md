# ADR-0038: Reformas y votaciones

**Estado:** Aceptado · **Fecha:** 2026-12-02

## Contexto

La fase 27 (`docs/PLAN-ETAPA-3.md`) es la segunda mitad de la gobernanza: el reglamento y la ley de acuerdos (ADR-0037) cambian por votación, «tipo Git».

Las reglas ya estaban decididas en el plan:

- 6 de los 10 deptos a favor y 15 días de plazo (pregunta 22);
- el voto es público (26);
- propone solo el administrador en turno, nunca el superadmin (27);
- un voto no se cambia (28);
- cambiar la mayoría o el plazo también se vota (30).

Se decidió con el administrador, antes de implementar:

- **Dos PR el mismo día.**
  - **27a**, este ADR: reformas de los documentos, con su votación.
  - **27b:** tarifas, mayoría y plazo por votación.
- **En las tarifas, la votación solo aprueba.** Quien propone el cambio pone la fecha de aplicación, y el administrador en turno decide cuándo se aplica. Lo resuelve la 27b.
- **Los deptos inactivos no votan, pero cuentan entre los 10.**
- **Avisos por _Pendientes_ y por correo, sin publicar un «Aviso».** Un aviso necesita autor, y este lo genera la app.
- **El acta impresa queda para cuando la asamblea la pida.** Los votos ya son públicos en la app.

## Decisión

### La reforma

- **Es una propuesta de versión nueva:**
  - el texto completo;
  - un título, de hasta 100 caracteres;
  - el motivo, de hasta 300;
  - la versión de la que parte, que es la vigente al proponerla.
- **La propone el administrador en turno** (`WriteAccessPolicy.assertGoverns`): el superadmin recibe `SHIFT_ADMIN_ONLY`; un lector, `READ_ONLY`.
- **Empieza como borrador.** Solo lo ve el depto que lo propuso, lo edita mientras tiene el turno y no va a la bitácora, porque es suyo y no decide nada. Un borrador ajeno responde `REFORM_NOT_FOUND`.
- **«Publicar» abre la votación:**
  - guarda la mayoría y el plazo vigentes ese día, para que un cambio posterior no altere una votación en curso;
  - el último día para votar es 15 días después;
  - se audita (`REFORM_PUBLISHED`, con el texto completo);
  - les llega un correo a los dueños.
- **Estados:** borrador → en votación → aprobada, rechazada, retirada o desactualizada.

### El voto

- **Lo emite el dueño de un depto activo, uno por depto:**
  - el superadmin recibe `OWNERS_VOTE`, y vota con su cuenta de dueño si la tiene;
  - un lector recibe `READ_ONLY`;
  - un depto inactivo, `VOTE_UNIT_INACTIVE`.
- **No se cambia (`ALREADY_VOTED`).** La clave de `reform_vote` (reforma y depto) lo garantiza aunque dos votos lleguen a la vez.
- **Cada voto queda en la bitácora** (`REFORM_VOTE_CAST`, bajo la reforma): es la constancia de que el depto estuvo de acuerdo o no.
- **Es público:** la reforma muestra los 10 deptos con su voto y su fecha, o «Sin votar», o «Inactivo: cuenta como no aprobado».

### Cuándo se decide

Son funciones puras del dominio (`tallyOf`, `outcomeOf`):

- **Aprobada** en cuanto los votos a favor llegan a la mayoría.
- **Rechazada** en cuanto ya no puede llegar: los votos a favor más los deptos activos que faltan no alcanzan la mayoría. Con dos deptos inactivos, tres en contra bastan.
- **Al terminar el plazo sin mayoría, rechazada.** Lo hace el job `close-reforms`, a las 0:20, bajo `SYSTEM_ACTOR`.

Al decidirse (`ReformDecision`):

- **Si se aprueba,** la reforma se vuelve la versión siguiente del documento (`GoverningDocument.adopt`):
  - de origen `REFORM`, ligada a su reforma;
  - vigente desde ese día.

  Las demás reformas abiertas del documento quedan **desactualizadas** (`REFORM_OUTDATED`, bajo el sistema).

- **En los dos casos,** el resultado llega por correo a todos los que quieren el tema «Votaciones».

### Desactualizada

- **Parte de un texto que ya no es el vigente.** Quien la propuso la **actualiza**: vuelve a borrador sobre la versión vigente, sin votos (un texto nuevo se vota de nuevo).
- **Su texto se queda como estaba.** El proponente lo compara con la versión nueva y lo corrige antes de publicarlo otra vez, con un plazo nuevo.
- **Retirar:** quien la propuso, mientras no esté decidida.

### Carreras

- **Un voto toma primero el candado del documento** (`pg_advisory_xact_lock`) y después la fila de la reforma (`FOR UPDATE`). La aprobación, la publicación, la actualización y la corrección de la versión inicial toman el mismo candado del documento.
  - Los votos de un documento se cuentan de uno en uno.
  - Dos reformas que llegan a la mayoría a la vez no se aprueban las dos: la segunda ya está desactualizada y su voto recibe `REFORM_NOT_OPEN`.
  - El orden fijo (documento, luego reforma) evita los interbloqueos.
- **Lo prueba `test/reforms.int-spec.ts`.**

### Avisos

- **En _Pendientes_, en Inicio:** «Votar la reforma «…», hasta el …» para cada dueño de un depto activo que no ha votado (`GET /api/reforms/pending`).
- **Por correo, con el tema nuevo `VOTES` («Votaciones»),** que se apaga en _Mi cuenta_ o con el enlace del correo:
  - a los dueños, cuando se publica;
  - a todos, cuando se decide.

### Pantallas

- **Cada documento tiene una tarjeta «Reformas»:** sus reformas con su estado y su conteo, y «Proponer reforma» para el administrador en turno.
- **El formulario** parte del texto vigente, con «Comparar» (`TextDiff` de la 26) y «Vista previa».
- **La página de la reforma** (`/rules/:doc/reforms/:id`) tiene:
  - el estado y hasta cuándo se vota;
  - los cambios contra la versión de la que parte, o el texto completo;
  - los votos;
  - «A favor» y «En contra», cada uno con su confirmación («Votar es firmar»);
  - las acciones del proponente.

### Rutas

- `GET` y `POST /api/documents/:kind/reforms`
- `GET /api/reforms/pending`
- `GET` y `PUT /api/reforms/:id`
- `POST /api/reforms/:id/publish`
- `POST /api/reforms/:id/votes`
- `POST /api/reforms/:id/withdraw`
- `POST /api/reforms/:id/update`

### 27b: los parámetros por votación

- **Una reforma también puede cambiar un parámetro:** una tarifa (cuota, limpieza, basura, multa) o una regla de las votaciones (mayoría, plazo), con su valor nuevo y **el mes desde el que aplicaría**. Se vota igual que las demás. `reform.target` distingue los dos tipos, y hay CHECK para los campos de cada uno.
- **La votación solo aprueba** (decisión del administrador). Aprobada, la reforma queda «por aplicar»:
  - Al administrador en turno le aparece en _Pendientes_ («Aplicar «…»»).
  - «Aplicar» registra el cambio en `settings` (`ApplyVotedChange`), desde el mes votado o uno posterior, nunca antes (`REFORM_APPLY_TOO_EARLY`). Una tarifa aplica desde un mes que no se ha abierto, con el candado de la fase 21; una regla, desde el mes en curso.
  - El acuerdo que queda en el cambio es la votación: su fecha (`decided_on`), «Votación «…»: N de los 10 deptos a favor» y el enlace a la reforma (`reform_id`).
- **«Deshacer la aplicación»,** mientras su mes no se abra: la reforma vuelve a estar por aplicar, por ejemplo si se eligió el mes equivocado.
- **Ya no hay registro por asamblea.** `POST /api/rates/changes` se quitó: una tarifa solo cambia aplicando una votación aprobada. «Quitar» sigue sirviendo para un cambio programado antes, por asamblea; uno votado se deshace desde su reforma (`RATE_CHANGE_VOTED`).
- **La mayoría y el plazo tienen historia** (`voting_rule_change`): son 6 y 15 hasta el primer cambio. El puerto `VOTING_RULES` los lee de `settings` (`GetVotingRules`), y una reforma guarda los del día en que se publica.
- **_Parámetros_** muestra:
  - las tarifas, cada cambio con su votación;
  - la mayoría y el plazo;
  - «Cambios por votación», con «Proponer cambio».

  La página de la reforma muestra el valor vigente contra el propuesto.

## Consecuencias

- **La mayoría y el plazo fueron fijos en la 27a** y en la 27b se volvieron parámetros votados, sin tocar las reformas, que ya guardaban los suyos.
- **ADR-0031 queda completo:** las tarifas ya no se registran «por asamblea», se votan en la app.
- **El grafo de módulos suma `governance` → `units` e `identity`:** los deptos activos y los destinatarios de los correos. `governance` → `settings` ya existía (los importes), y ahora también aplica los cambios votados.
- **El tema «Votaciones» llega a todas las cuentas,** incluidos los lectores y el superadmin, porque el resultado le interesa a todo el edificio. Solo los dueños reciben el aviso de que hay algo por votar.
- **Un depto que se vuelve inactivo a media votación** cuenta desde ese momento como no aprobado. Si eso deja la reforma sin posibilidad de llegar a la mayoría, se rechaza con el siguiente voto o al cerrar el plazo.
