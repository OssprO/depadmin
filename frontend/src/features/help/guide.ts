// The user guide for the owners (phase 18): one task per topic, numbered steps and a
// screenshot per step where the app can show it. The help screens and the PDF both render
// this. The screenshots live in public/help/ and are taken by e2e/guide/, which walks the
// same steps with the button names quoted here (between «»), so a renamed button breaks it.
import { PASSWORD_MIN_LENGTH } from '@depadmin/shared';

export interface GuideStep {
  readonly text: string;
  /** File in public/help/, without the extension. */
  readonly shot?: string;
  /** What the screenshot shows, for screen readers. */
  readonly alt?: string;
}

export interface GuideSection {
  /** Only when a topic splits its steps (Android and iPhone). */
  readonly heading?: string;
  readonly steps: readonly GuideStep[];
}

export interface GuideTopic {
  /** The URL: /help/<slug>. */
  readonly slug: string;
  readonly title: string;
  /** One line, for the list of topics. */
  readonly summary: string;
  readonly intro?: string;
  readonly sections: readonly GuideSection[];
  /** Advice after the steps. */
  readonly tips?: readonly string[];
}

export const APP_ADDRESS = 'depadmin.osspro.site';

/** The guide as a PDF, to share by WhatsApp. Generated with the screenshots. */
export const GUIDE_PDF = '/guia-depadmin.pdf';

export const GUIDE: readonly GuideTopic[] = [
  {
    slug: 'sign-in',
    title: 'Entrar por primera vez',
    summary: 'Tu usuario, la contraseña que te dio el administrador y la tuya',
    sections: [
      {
        steps: [
          {
            text: `Abre ${APP_ADDRESS} en el navegador de tu celular.`,
            shot: 'sign-in',
            alt: 'La pantalla para iniciar sesión, con los campos Usuario y Contraseña.',
          },
          {
            text: 'En «Usuario» escribe el número de tu depto, por ejemplo 401. En «Contraseña», la que te dio el administrador. Luego toca «Entrar».',
          },
          {
            text: 'La primera vez la app te pide elegir tu propia contraseña. Escribe la que te dio el administrador y después tu contraseña nueva dos veces. Toca «Guardar contraseña».',
            shot: 'choose-password',
            alt: 'La pantalla «Elige tu contraseña», con la contraseña temporal y la nueva dos veces.',
          },
          {
            text: 'Listo: llegas a «Inicio». Lo primero depende de ti: si te toca administrar, lo que hay que hacer y lo que viene esta semana en el edificio; si no, «Tu depto» (lo que debes, tu próximo turno y cómo pagaste cada mes) y la cobranza del mes. Más abajo están la caja, con su saldo mes por mes y para cuántos meses alcanza, de quién es el turno, los gastos por tipo, los mayores gastos del año y las tarifas.',
            shot: 'home',
            alt: 'La pantalla de inicio del depto que administra: esta semana en el edificio y el turno actual.',
          },
        ],
      },
    ],
    tips: [
      'Arriba a la derecha, el círculo con el número de tu depto dice con qué cuenta entraste (en la tableta y la computadora está en el menú de la izquierda). Tócalo para ir a «Mi cuenta».',
      `Usa una contraseña de al menos ${PASSWORD_MIN_LENGTH} letras o números que puedas recordar, como una frase corta.`,
      '¿Olvidaste tu contraseña? Si tienes un correo confirmado, recupérala tú: ve «Si olvidaste tu contraseña». Si no, pídele al administrador una temporal. Con ella entras y eliges una nueva, igual que la primera vez.',
    ],
  },
  {
    slug: 'change-password',
    title: 'Cambiar tu contraseña',
    summary: 'Cuando quieras una nueva',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Mi cuenta», en la barra de abajo (en la tableta y la computadora, en el menú de la izquierda).',
            shot: 'my-account',
            alt: 'La pantalla «Mi cuenta», con tu correo, tus sesiones abiertas y los botones Cambiar contraseña y Cerrar sesión.',
          },
          {
            text: 'Toca «Cambiar contraseña». Escribe tu contraseña actual y la nueva dos veces, y toca «Guardar contraseña».',
            shot: 'change-password',
            alt: 'La pantalla «Cambiar contraseña».',
          },
        ],
      },
    ],
    tips: [
      'Al cambiarla se cierra tu sesión en tus otros dispositivos.',
      'En «Mi cuenta» → «Sesiones abiertas» ves dónde entraste con tu cuenta: el navegador y el sistema de cada dispositivo, cuándo empezó y su última actividad. Si no reconoces uno, toca «Cerrar» y cambia tu contraseña. «Cerrar las demás sesiones» deja abierta solo la de este dispositivo; los otros vuelven a pedir tu contraseña de inmediato.',
      'Si tienes un correo confirmado, te llega un aviso cada vez que tu contraseña cambia.',
    ],
  },
  {
    slug: 'email',
    title: 'Agregar tu correo',
    summary: 'Para recuperar tu contraseña tú solo, si la olvidas',
    intro:
      'La app solo te escribe lo necesario: el enlace para confirmar tu correo, el de recuperar tu contraseña y un aviso cuando tu contraseña cambia. También, si no los apagas en «Mi cuenta» → «Correos que recibo»: los avisos del edificio, el día 1 lo que tu depto tiene por pagar y, si llevas la administración, cuándo empieza o termina tu turno y cuándo falta cerrar un mes.',
    sections: [
      {
        steps: [
          {
            text: 'En «Mi cuenta», toca «Agregar correo». Escribe tu correo y toca «Guardar y enviar el enlace».',
            shot: 'email-add',
            alt: 'El formulario para agregar tu correo.',
          },
          {
            text: 'Te llega un correo, «Confirma tu correo en DepAdmin». Ábrelo en tu celular y toca «Confirmar mi correo». Si la app te pide entrar, entra con tu cuenta.',
          },
          {
            text: 'Listo: en «Mi cuenta» tu correo aparece como «Confirmado».',
            shot: 'email-confirmed',
            alt: 'Tu correo en «Mi cuenta», marcado como confirmado.',
          },
        ],
      },
    ],
    tips: [
      'Si no ves el correo, revisa la carpeta de spam. El enlace vence en 60 días; si venció, toca «Reenviar el enlace».',
      'Para cambiarlo, toca «Cambiar correo». El anterior sigue sirviendo hasta que confirmes el nuevo.',
    ],
  },
  {
    slug: 'forgot-password',
    title: 'Si olvidaste tu contraseña',
    summary: 'Un enlace a tu correo para elegir una nueva',
    sections: [
      {
        steps: [
          {
            text: 'En la pantalla para iniciar sesión, toca «¿Olvidaste tu contraseña?». Escribe tu usuario y toca «Enviar enlace».',
            shot: 'forgot-password',
            alt: 'La pantalla «Recuperar tu contraseña», con tu usuario escrito.',
          },
          {
            text: 'Te llega un correo, «Recupera tu contraseña de DepAdmin». Toca «Elegir una contraseña nueva». El enlace vence en 1 hora y sirve una sola vez.',
          },
          {
            text: 'Escribe tu contraseña nueva dos veces y toca «Guardar contraseña». Luego toca «Iniciar sesión» y entra con ella.',
            shot: 'reset-password',
            alt: 'La pantalla «Nueva contraseña», con la contraseña nueva dos veces.',
          },
        ],
      },
    ],
    tips: [
      'Solo funciona si tienes un correo confirmado (ve «Agregar tu correo»). Si no, pídele al administrador una contraseña temporal.',
      'Al cambiarla se cierran tus sesiones en todos tus dispositivos, y te llega un aviso por correo.',
    ],
  },
  {
    slug: 'install',
    title: 'Instalar la app en tu celular',
    summary: 'Un ícono en tu pantalla, como cualquier otra app',
    intro:
      'No hace falta descargar nada de la tienda: el navegador agrega el ícono de DepAdmin a tu pantalla de inicio.',
    sections: [
      {
        heading: 'En Android (Chrome)',
        steps: [
          { text: `Abre ${APP_ADDRESS} en Chrome.` },
          { text: 'Toca los tres puntos ⋮, arriba a la derecha.' },
          { text: 'Toca «Instalar app» o «Agregar a la pantalla principal», y confirma.' },
        ],
      },
      {
        heading: 'En iPhone (Safari)',
        steps: [
          { text: `Abre ${APP_ADDRESS} en Safari. Desde otro navegador no se puede.` },
          { text: 'Toca el botón de compartir: un cuadro con una flecha hacia arriba.' },
          { text: 'Toca «Agregar a inicio» y luego «Agregar».' },
        ],
      },
    ],
    tips: ['Después abre DepAdmin desde su ícono. Tu sesión sigue abierta.'],
  },
  {
    slug: 'monthly-report',
    title: 'Ver el balance del mes y su PDF',
    summary: 'Lo que entró, lo que salió y el saldo, como la hoja de cada mes',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Libro», abajo. Ves el mes en curso: con cuánto empezó la caja, lo que entró, lo que salió y el saldo.',
            shot: 'month-summary',
            alt: 'El resumen del mes: saldo inicial, ingresos, egresos y saldo actual.',
          },
          {
            text: 'Más abajo está cada pago y cada gasto, día por día.',
            shot: 'movements',
            alt: 'La lista de movimientos del mes, agrupados por día.',
          },
          {
            text: 'Toca «Calendario» para ver el mes como calendario: los días con una barra verde tuvieron entradas, y los de barra rayada, salidas. Toca un día para ver solo sus movimientos, y «Ver todo el mes» para volver a verlos todos.',
            shot: 'book-calendar',
            alt: 'El calendario del mes en el libro, con las barras de entradas y salidas en los días con movimientos.',
          },
          {
            text: 'Para ver otro mes, usa las flechas junto al nombre del mes, o toca «Todos los meses».',
            shot: 'all-months',
            alt: 'La lista de todos los meses, cada uno con su saldo.',
          },
          {
            text: 'Toca «Vista previa» para ver el reporte del mes antes de bajarlo, «Descargar PDF» para guardarlo, o «Compartir» para mandarlo por WhatsApp.',
            shot: 'report-pdf',
            alt: 'Los botones Vista previa, Descargar PDF y Compartir.',
          },
        ],
      },
    ],
    tips: [
      'Un clip junto a un movimiento quiere decir que tiene comprobantes: tócalo para verlos o descargarlos.',
      'Para mandar varios meses en un solo PDF, como el balance de toda una administración, toca «Todos los meses» y baja a «Balance de varios meses». Elige la administración, o los meses, y descárgalo o compártelo.',
    ],
  },
  {
    slug: 'yearly-summary',
    title: 'Ver el resumen del año',
    summary: 'Gráficas de lo que entró y salió, de las cuotas y de los atrasos',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Libro», luego «Todos los meses» y «Resumen del año». Ves el año en curso: con cuánto empezó la caja, lo que entró, lo que salió y con cuánto terminó.',
            shot: 'summary',
            alt: 'El resumen del año: el periodo, los botones del PDF y los totales.',
          },
          {
            text: 'Más abajo, una gráfica con lo que entró y salió cada mes y la línea del saldo al cierre. Toca «Ver las cifras» para leerlas en una tabla. Después ves de dónde entró el dinero, en qué se gastó y los gastos más grandes.',
            shot: 'summary-months',
            alt: 'La gráfica de barras de ingresos y egresos de cada mes, con la línea del saldo.',
          },
          {
            text: 'Al final, cómo se pagaron las cuotas de cada mes: a tiempo, tarde o pendientes; y cuántos meses de cuota debía cada depto al cierre de cada mes.',
            shot: 'summary-fees',
            alt: 'Las cuotas de cada mes en una barra verde, amarilla y roja, con sus importes.',
          },
        ],
      },
    ],
    tips: [
      'Arriba puedes elegir otro año, «Últimos 12 meses», o poner «Desde» y «Hasta» para cualquier periodo de hasta 24 meses, como una administración completa.',
      '«Descargar PDF» guarda el resumen, con sus tablas y barras, y «Compartir» lo manda por WhatsApp.',
      'Las cuotas y los atrasos empiezan con la app, en agosto de 2026. Los meses de antes solo tienen lo que dicen las hojas de papel.',
    ],
  },
  {
    slug: 'shifts',
    title: 'Ver los turnos y el calendario',
    summary: 'A quién le toca, cuándo te toca y qué pasa cada día',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Turnos». Ves el ciclo completo, del turno actual en adelante: los 10 deptos, dos meses cada uno. Arriba, cuándo es tu próximo turno. Cada turno trae el edificio en pequeño con el depto que lo lleva marcado, y dice si alguien lo cubre o si hay multa.',
            shot: 'shifts',
            alt: 'La pantalla «Turnos»: tu próximo turno y los primeros turnos del ciclo, cada uno con su edificio.',
          },
          {
            text: 'Toca «Calendario de actividades» para ver un mes día por día: cuándo empieza un turno, los días de entrega, el último día para cerrar cada mes, los sábados de pago de la basura y las visitas de limpieza. En «Día por día» lo lees en palabras.',
            shot: 'activity-calendar',
            alt: 'El calendario de un mes, con marcas en los días de entrega, de cierre, de basura y de limpieza.',
          },
        ],
      },
    ],
    tips: [
      '«Ver turnos anteriores» muestra los turnos de antes, hasta agosto de 2026, cuando empezó la app.',
      'En «Compartir el calendario de turnos» eliges «Desde» y «Hasta», y descargas o compartes un PDF con los turnos, quién los cubre, las multas y el último día para cerrar cada mes.',
      'En el calendario, en rojo lo que falta: una semana de basura por confirmar o un mes que sigue abierto. Las flechas cambian de mes.',
    ],
  },
  {
    slug: 'account-statement',
    title: 'Ver tu estado de cuenta',
    summary: 'Si debes algo o tienes un adelanto',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Más» y luego «Estados de cuenta». Ves si cada depto debe o está al corriente. El tuyo dice «(tú)».',
            shot: 'accounts',
            alt: 'La lista de deptos con lo que debe cada uno.',
          },
          {
            text: 'Toca tu depto para ver cada cuota y multa, y si ya está pagada o pendiente. Cada pago cubre primero lo más antiguo.',
            shot: 'statement',
            alt: 'El estado de cuenta de un depto: su adeudo, su adelanto y sus cuotas.',
          },
        ],
      },
    ],
    tips: [
      'En «Inicio», «Tu depto» dice lo que debes, lo del mes y lo de antes, y marca cada mes del último año: a tiempo, tarde o pendiente. El día 1 también te llega por correo, si lo tienes confirmado.',
      'Abajo de tus cuotas están tus pagos, cada uno con su folio y su «Recibo» en PDF, y tu estado de cuenta en PDF, al día de hoy o al cierre de un mes. Los puedes ver antes con «Vista previa» y compartir por WhatsApp.',
      'Un recibo dice «SIN EMITIR» hasta que la administración en turno lo emite; desde entonces lleva un código QR. Al escanearlo, una página pública dice si es auténtico, con su folio, fecha e importe, sin datos de nadie: así lo puede comprobar también quien rente tu depto.',
    ],
  },
  {
    slug: 'notices',
    title: 'Leer y publicar avisos',
    summary: 'Lo que la administración le avisa al edificio',
    intro:
      'Los avisos los publica quien lleva la administración del mes: un corte de agua, una junta, una reparación. Los ven todos en la app, y les llegan por correo a quienes lo tienen confirmado.',
    sections: [
      {
        steps: [
          {
            text: 'Cuando hay un aviso nuevo, aparece en «Inicio». Tócalo para leerlo. Todos los avisos están en «Más» → «Avisos».',
            shot: 'notices-home',
            alt: 'La tarjeta «Aviso nuevo» en Inicio, con el título del aviso.',
          },
          {
            text: 'Si llevas la administración del mes, en «Avisos» toca «Publicar aviso». Escribe el título y el aviso. Si solo sirve hasta cierto día, elígelo en «Vigente hasta». Toca «Publicar».',
            shot: 'notice-publish',
            alt: 'El formulario «Publicar aviso», con el título, el aviso y el día en que deja de estar vigente.',
          },
          {
            text: 'Un aviso no se edita, porque su correo ya salió. Si te equivocaste, toca «Retirar» y publícalo de nuevo.',
          },
        ],
      },
    ],
    tips: [
      'No escribas importes ni nombres en un aviso: el correo pasa por un servicio externo.',
      'Para no recibir los avisos por correo, apaga «Avisos del edificio» en «Mi cuenta», o toca «Dejar de recibir estos correos» al final del correo. Los sigues viendo en la app.',
    ],
  },
  {
    slug: 'cash-count',
    title: 'Contar la caja',
    summary: 'El efectivo y tu cuenta, comparados con el libro',
    intro:
      'Al administrar, a veces recibes las cuotas por transferencia en tu propia cuenta. El contador suma el efectivo y lo que tienes en tu cuenta, y lo compara con la caja del libro.',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Más» → «Herramientas» → «Contador de efectivo». Escribe cuántos billetes y monedas hay de cada uno, y en «En cuenta del administrador» lo que tienes en tu cuenta.',
          },
          {
            text: 'Abajo ves el total, la «Caja según el libro» y si «Cuadra», o cuánto sobra o falta.',
            shot: 'cash-count',
            alt: 'El total del contador, la caja según el libro y la diferencia.',
          },
          {
            text: 'Para seguirlo después, toca «Guardar». Al volver, el contador abre con lo guardado y te dice cuánto era la caja entonces y cuánto es hoy. «Borrar lo guardado» lo quita.',
          },
        ],
      },
    ],
    tips: [
      'Lo que guardas solo lo ves tú, en tu celular o en la computadora; no va a la bitácora. Se guarda solo el último conteo.',
      '«Limpiar» borra la pantalla, no lo guardado.',
    ],
  },
  {
    slug: 'contacts',
    title: 'Llamar a un vecino o a un servicio',
    summary: 'La agenda de los deptos y de los servicios del edificio',
    intro:
      'La agenda tiene los contactos que dio cada depto y los servicios del edificio: la limpieza, la basura, las cámaras, la pintura y los portones. Solo la ven los dueños.',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Más» → «Agenda» y busca el depto o el servicio. Toca «Llamar» para marcarle, o «WhatsApp» para abrir su chat.',
            shot: 'contacts',
            alt: 'El depto 401 en la agenda, con su contacto, su teléfono y los botones «Llamar» y «WhatsApp».',
          },
          {
            text: 'Si llevas la administración del mes, toca «Agregar contacto» en el depto, escribe el nombre y el teléfono, y toca «Guardar». Con «Editar» y «Quitar» la mantienes al día, y con «Agregar servicio» sumas un servicio.',
          },
        ],
      },
    ],
    tips: [
      'Los teléfonos y correos de la agenda no salen de la app: no van en los PDF ni en los correos, y la bitácora solo dice que cambiaron.',
      'Quien tiene una cuenta de solo lectura, como un inquilino, no ve la agenda.',
    ],
  },
  {
    slug: 'rules',
    title: 'Leer el reglamento',
    summary: 'El reglamento interno y la ley de acuerdos',
    intro:
      'El reglamento interno dice cómo convivimos en el edificio. La ley de acuerdos dice cómo se administra: turnos, cuotas y multas.',
    sections: [
      {
        steps: [
          {
            text: 'Toca «Más» → «Reglamento» y elige el documento. Arriba dice desde cuándo está vigente. Toca el nombre de un apartado para ir directo a él.',
            shot: 'rules',
            alt: 'El reglamento interno, con su versión, el índice y sus apartados.',
          },
          {
            text: 'Para guardarlo o mandarlo por WhatsApp, toca «Descargar PDF» o «Compartir». Siempre sale la versión vigente.',
          },
        ],
      },
    ],
    tips: [
      'Los importes de la ley de acuerdos salen de «Parámetros»: si cambia la cuota, el texto ya dice la nueva.',
      '«Versiones» muestra las anteriores, para leerlas o compararlas con la vigente.',
    ],
  },
  {
    slug: 'vote',
    title: 'Votar una reforma',
    summary: 'Cómo cambian el reglamento, la ley de acuerdos y los parámetros',
    intro:
      'El reglamento y la ley de acuerdos cambian por votación. Quien lleva la administración del mes propone el cambio, y cada depto vota una vez, con la cuenta de su dueño.',
    sections: [
      {
        steps: [
          {
            text: 'Cuando hay una reforma por votar, aparece en «Pendientes», en Inicio, y te llega un correo. Tócala para verla.',
          },
          {
            text: 'Arriba dice hasta cuándo se vota. En «Cambios contra la versión» ves lo que cambia: lo agregado subrayado y lo quitado tachado. En «Votos», cómo votó cada depto.',
          },
          {
            text: 'Toca «A favor» o «En contra», y confírmalo. Votar es firmar: tu voto no se puede cambiar, y lo ven todos los vecinos.',
          },
          {
            text: 'Si llevas la administración del mes, en el documento toca «Proponer reforma», escribe el texto como quedaría y guárdalo. Es un borrador: solo tú lo ves. Cuando esté listo, toca «Publicar».',
          },
          {
            text: 'La cuota, las tarifas, la mayoría y el plazo también se votan: en «Más» → «Parámetros», quien lleva la administración toca «Proponer cambio» y elige desde qué mes aplicaría. Si se aprueba, aparece en sus «Pendientes»: toca «Aplicar» y elige ese mes o uno posterior.',
          },
        ],
      },
    ],
    tips: [
      'Se aprueba con 6 de los 10 deptos a favor, y se vota durante 15 días. Un depto inactivo no vota y cuenta como no aprobado.',
      'Si se aprueba otra reforma del mismo documento antes, la tuya queda desactualizada: tócala, «Actualizar a la versión vigente», revisa el texto y publícala otra vez. Sus votos empiezan de cero.',
      'Para no recibir los correos de las votaciones, apaga «Votaciones» en «Mi cuenta».',
    ],
  },
  {
    slug: 'shift',
    title: 'Cuando te toca el turno',
    summary: 'Anotar los pagos, la basura y la limpieza',
    intro:
      'Cada depto administra dos meses seguidos, en orden: 501, 502, 401, 402, 301, 302, 201, 202, 101 y 102. En «Inicio» ves de quién es el turno, y si el que sigue es el tuyo; desde el día 25 del mes anterior también te llega por correo. Mientras es el tuyo, en «Libro» anotas todo lo que entra y sale.',
    sections: [
      {
        steps: [
          {
            text: 'Cuando un depto te pague, toca «Agregar» y elige «Pago de depto». Elige el depto y, si quieres, cómo pagó (efectivo, transferencia o depósito: sale en el recibo). Revisa la fecha y el importe (la app sugiere lo que debe) y toca «Guardar».',
            shot: 'payment',
            alt: 'El formulario «Agregar movimiento» con un pago de depto.',
          },
          {
            text: 'Luego emite su recibo: toca el pago, después «Emitir recibo» y «Sí, emitir». Así confirmas que lo recibiste, y el recibo lleva un código QR con el que cualquiera comprueba que es auténtico. Si después corriges el pago, emítelo de nuevo. Lo puedes hacer hasta 5 días después de que termine tu turno.',
          },
          {
            text: 'Al recolector se le paga el sábado. Ese mismo día, toca «Agregar» y elige «Basura»: la app propone la semana y la fecha. Si se te pasa, desde el domingo la semana aparece en «Basura por confirmar»: toca «Confirmar» y queda registrada el sábado. Si cambió el importe o la fecha, toca la semana para ajustarla antes.',
            shot: 'garbage',
            alt: 'La lista «Basura por confirmar», con una semana y su botón Confirmar.',
          },
          {
            text: 'Para la limpieza, toca «Marcar visitas» en «Limpieza por semana», toca los días que vino y luego «Registrar».',
            shot: 'cleaning',
            alt: 'El calendario para marcar las visitas de limpieza.',
          },
          {
            text: 'Para otros ingresos o gastos, toca «Agregar» y elige «Otro ingreso» u «Otro egreso», con una descripción.',
          },
          {
            text: 'Para guardar el ticket, la factura o el recibo de un movimiento, tócalo y, en «Comprobantes», toca «Tomar foto» o «Agregar archivo» (fotos o PDF). Al agregar uno nuevo también los puedes elegir; se suben al guardar.',
            shot: 'attachments',
            alt: 'La sección «Comprobantes» de un movimiento, con la foto de un recibo y los botones Tomar foto y Agregar archivo.',
          },
          {
            text: 'Si te equivocas, toca el renglón para corregirlo, mientras el mes siga abierto.',
          },
          {
            text: 'Si tienes una emergencia y debes dejar la administración unos días, en «Turnos» toca «Pedir que me cubran»: elige el depto, desde qué día y hasta cuándo, y toca «Enviar solicitud». Ese depto acepta en sus «Pendientes»; mientras te cubre administra igual que tú, sin multa, y tú sigues pudiendo escribir. Con «Avisar por WhatsApp» le avisas al momento, y con «Retomar la administración» vuelves cuando quieras.',
          },
        ],
      },
    ],
    tips: [
      'Cada cambio queda anotado en la «Bitácora», con quién lo hizo y cuándo.',
      'Para encontrar un movimiento, busca por texto o filtra por depto y tipo arriba de la lista; el filtro se queda al pasar de un mes a otro. «Más recientes primero» cambia el orden, y tu celular lo recuerda.',
    ],
  },
  {
    slug: 'close-month',
    title: 'Cerrar el mes y entregar el turno',
    summary: 'Del día 1 al 5 del mes siguiente',
    intro:
      'Cada quien cierra solo los meses de su turno: el depto que te entrega el turno cierra los suyos, y tú los tuyos al terminar. Un mes se cierra cuando ya terminó, y siempre después del anterior. Tienes hasta el día 5 del mes que sigue a tu turno; después solo puede el administrador.',
    sections: [
      {
        steps: [
          {
            text: 'En «Libro», toca la flecha «Mes anterior» hasta llegar al mes que vas a cerrar. Revisa que el saldo cuadre con el efectivo en caja.',
          },
          {
            text: 'Toca «Cerrar el mes» en «Cierre del mes».',
            shot: 'close-month',
            alt: 'La tarjeta «Cierre del mes» con el botón Cerrar el mes.',
          },
          {
            text: 'La app te avisa si falta registrar alguna semana de basura. Si todo está bien, confirma con «Cerrar el mes». El mes queda congelado y su saldo pasa al siguiente.',
            shot: 'close-confirm',
            alt: 'La pregunta para confirmar el cierre, con el saldo final.',
          },
          {
            text: 'Si el depto que sigue no va a tomar el turno, o está inactivo, entra a «Turnos» y toca «Registrar entrega» para anotar quién lo cubre. Hazlo también dentro de esos 5 días; si te equivocas, en esos días puedes cancelarla.',
          },
        ],
      },
    ],
    tips: [
      'Un mes cerrado ya no se puede cambiar. Si hay que corregir algo, pídele al administrador que lo reabra.',
      'La app te lo recuerda: en «Inicio» → «Pendientes», y por correo si lo tienes confirmado. Desde el día 25 de tu último mes te escribe qué falta para la entrega, y del día 3 al 5 qué meses siguen abiertos.',
      'El depto que no toma su turno paga una multa por cada mes.',
      'Si la asamblea acuerda cambiar la cuota o una tarifa, quien lleva la administración del mes lo registra en «Más» → «Parámetros», desde un mes que todavía no empieza.',
    ],
  },
];

export function topicBySlug(slug: string): GuideTopic | undefined {
  return GUIDE.find((topic) => topic.slug === slug);
}

export const shotUrl = (shot: string) => `/help/${shot}.png`;
