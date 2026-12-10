// The user guide (phase 18, reorganized by role in phase 44): parts for each kind of account,
// one task per topic, numbered steps and a screenshot per step where the app can show it.
// The help screens render it, and packages/manuals prints it as the user manual (PDF). The
// screenshots live in public/help/ and are taken by e2e/guide/, which walks the same steps
// with the button names quoted here (between «»), so a renamed button breaks it.
//
// Keep this file free of imports besides @depadmin/shared: the manual's press reads it with
// Node, outside Vite.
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

/** A part of the guide: the tasks of one kind of account. */
export interface GuidePart {
  readonly slug: string;
  readonly title: string;
  /** Who it is for, in a few words. */
  readonly audience: string;
  /** What the part covers, before its tasks. */
  readonly intro: string;
  readonly topics: readonly GuideTopic[];
}

/** A word the guide uses, explained. */
export interface GlossaryEntry {
  readonly term: string;
  readonly meaning: string;
}

export const APP_ADDRESS = 'depadmin.osspro.site';

/** The user manual as a PDF, to share by WhatsApp. packages/manuals prints it. */
export const MANUAL_PDF = '/manual-de-usuario-depadmin.pdf';

const FIRST_STEPS: GuidePart = {
  slug: 'first-steps',
  title: 'Primeros pasos',
  audience: 'Para todos',
  intro:
    'Cómo entrar a DepAdmin, moverte por sus pantallas y cuidar tu cuenta: la contraseña, el correo y los dispositivos donde la abriste. Es igual para todos, tengas la cuenta que tengas.',
  topics: [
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
              text: 'En «Usuario» escribe el número de tu depto, por ejemplo 401; si tu cuenta no es de un dueño, el usuario que te dieron. En «Contraseña», la que te dio el administrador. Luego toca «Entrar».',
            },
            {
              text: 'La primera vez la app te pide elegir tu propia contraseña. Escribe la que te dio el administrador y después tu contraseña nueva dos veces. Toca «Guardar contraseña».',
              shot: 'choose-password',
              alt: 'La pantalla «Elige tu contraseña», con la contraseña temporal y la nueva dos veces.',
            },
            {
              text: 'Después lees los términos de uso y el aviso de privacidad: cómo se usa la app y qué pasa con tus datos. Para seguir, toca «Acepto».',
              shot: 'accept-terms',
              alt: 'La pantalla de los términos de uso y el aviso de privacidad, con su texto y el botón Acepto.',
            },
            {
              text: 'Listo: llegas a «Inicio», con lo más importante para ti. Lo explica «La pantalla de Inicio».',
              shot: 'home',
              alt: 'La pantalla de Inicio de un dueño, con sus primeras tarjetas.',
            },
          ],
        },
      ],
      tips: [
        `Usa una contraseña de al menos ${PASSWORD_MIN_LENGTH} letras o números que puedas recordar, como una frase corta.`,
        '¿Olvidaste tu contraseña? Si tienes un correo confirmado, recupérala tú: ve «Si olvidaste tu contraseña». Si no, pídele al administrador una temporal. Con ella entras y eliges una nueva, igual que la primera vez.',
        'Si la app dice «Tu acceso ya venció» o «Tu acceso está desactivado», pídele al superadmin que lo revise.',
      ],
    },
    {
      slug: 'navigation',
      title: 'Moverte por la app',
      summary: 'La barra de abajo, «Más», «Atrás» y tu cuenta',
      sections: [
        {
          steps: [
            {
              text: 'En el celular, la barra de abajo lleva a lo que más se usa: «Inicio», «Libro», «Turnos» y «Mi cuenta». Todo lo demás está en «Más», por grupos: turnos y avisos, cuentas y reportes, el edificio, herramientas y tu cuenta.',
              shot: 'more',
              alt: 'La pantalla «Más», con las secciones de la app agrupadas.',
            },
            {
              text: 'En la tableta y la computadora no hay barra abajo: el menú está siempre a la izquierda, con los mismos grupos.',
            },
            {
              text: 'Arriba a la derecha, el círculo dice con qué cuenta entraste: el número de tu depto, una llave si eres el superadmin, o la inicial de tu usuario si tu cuenta es de solo lectura. Tócalo para ir a «Mi cuenta». En la tableta y la computadora está arriba del menú, con su nombre. En las pantallas que se abren desde otra, «Atrás», arriba, te regresa a la anterior.',
            },
          ],
        },
      ],
      tips: [
        'Un número junto a «Más» o a «Avisos» dice cuántos avisos te faltan por leer.',
        'Al final de «Más» y del menú está el «Estado del sistema»: si la app está en línea y su versión.',
        '«Más» → «Acerca de» dice quién hizo DepAdmin, su licencia, dónde está su código y su manual técnico, y lleva a los términos de uso y al aviso de privacidad.',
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
      slug: 'change-password',
      title: 'Cambiar tu contraseña',
      summary: 'Cuando quieras una nueva',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Mi cuenta», en la barra de abajo (en la tableta y la computadora, en el menú de la izquierda).',
              shot: 'my-account',
              alt: 'La pantalla «Mi cuenta», con tu usuario, tu correo y los botones Cambiar contraseña y Cerrar sesión.',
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
        'Si tienes un correo confirmado, te llega un aviso cada vez que tu contraseña cambia.',
        'Para salir de la app en este dispositivo, toca «Cerrar sesión» en «Mi cuenta».',
      ],
    },
    {
      slug: 'sessions',
      title: 'Ver dónde está abierta tu cuenta',
      summary: 'Tus sesiones abiertas, y cerrar las que no reconozcas',
      sections: [
        {
          steps: [
            {
              text: 'En «Mi cuenta», «Sesiones abiertas» lista los dispositivos donde entraste con tu cuenta: el navegador y el sistema de cada uno, cuándo empezó y su última actividad. El tuyo dice «Este dispositivo».',
              shot: 'sessions',
              alt: 'La lista «Sesiones abiertas», con este dispositivo y otro, cada uno con su navegador y su última actividad.',
            },
            {
              text: 'Si no reconoces uno, toca «Cerrar» junto a él y confirma con «Cerrar sesión». Luego cambia tu contraseña.',
            },
            {
              text: 'Para dejar abierta solo la de este dispositivo, toca «Cerrar las demás sesiones» y confirma.',
            },
          ],
        },
      ],
      tips: [
        'Un dispositivo cerrado vuelve a pedir usuario y contraseña de inmediato.',
        'Cada sesión cerrada queda en la bitácora, sin dirección ni ubicación.',
      ],
    },
    {
      slug: 'email',
      title: 'Agregar tu correo',
      summary: 'Para recuperar tu contraseña tú solo, y elegir qué correos recibes',
      intro:
        'La app solo te escribe lo necesario: el enlace para confirmar tu correo, el de recuperar tu contraseña y un aviso cuando tu contraseña cambia. Lo demás lo eliges tú en «Correos que recibo».',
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
            {
              text: 'Más abajo, en «Correos que recibo», enciende o apaga cada tipo: «Avisos del edificio», «Recordatorios de pago» (el día 1, lo que tu depto tiene por pagar), «Recordatorios del turno» y «Votaciones».',
              shot: 'email-topics',
              alt: 'La tarjeta «Correos que recibo», con un interruptor por cada tipo de correo.',
            },
          ],
        },
      ],
      tips: [
        'Si no ves el correo, revisa la carpeta de spam. El enlace vence en 60 días; si venció, toca «Reenviar el enlace».',
        'Para cambiarlo, toca «Cambiar correo». El anterior sigue sirviendo hasta que confirmes el nuevo.',
        'Cada correo opcional trae al final «Dejar de recibir estos correos»: un toque y deja de llegar ese tipo, sin entrar a la app.',
        'Los correos no llevan importes ni nombres: para verlos, entra a la app.',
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
      slug: 'terms',
      title: 'Los términos de uso y el aviso de privacidad',
      summary: 'Qué aceptas al usar la app, y cuándo te los vuelve a pedir',
      sections: [
        {
          steps: [
            {
              text: 'Los términos de uso dicen cómo se usa DepAdmin; el aviso de privacidad, qué datos guarda, para qué y cómo pedir que se corrijan. Los aceptas la primera vez que entras.',
            },
            {
              text: 'Cuando se publica una versión nueva, la app te la muestra al entrar, con lo que cambia: toca «Cambios desde la versión» para ver solo lo nuevo, o «Texto completo». Para seguir, toca «Acepto».',
            },
            {
              text: 'Si tocas «No acepto», se cierra la sesión. Tu cuenta sigue igual, y puedes aceptarlos la próxima vez que entres.',
            },
          ],
        },
      ],
      tips: [
        'Los puedes leer cuando quieras, aun sin entrar: en la pantalla para iniciar sesión, o en «Más» → «Acerca de».',
        'Cada aceptación queda en la bitácora, con la versión que aceptaste.',
      ],
    },
  ],
};

const READING: GuidePart = {
  slug: 'reading',
  title: 'Consultar las cuentas del edificio',
  audience: 'Para todos, también las cuentas de solo lectura',
  intro:
    'Todo lo que cualquier cuenta puede ver: el libro de cada mes, los balances en PDF, el resumen del año, los turnos, las cuentas de cada depto, los avisos, el reglamento y la bitácora. Nada de esto cambia los libros.',
  topics: [
    {
      slug: 'read-only',
      title: 'Si tu cuenta es de solo lectura',
      summary: 'Qué ve un inquilino, un familiar o un contador, y hasta cuándo',
      intro:
        'El superadmin da cuentas de solo lectura a quien necesita ver las cuentas del edificio sin ser dueño: quien renta un depto, un familiar o un contador. Su usuario no es un número, por ejemplo «inquilino.302».',
      sections: [
        {
          steps: [
            {
              text: 'Ves lo mismo que un dueño: el libro, los balances, los turnos, los estados de cuenta, los avisos, el reglamento y la bitácora. Si tu cuenta es de un depto, «Inicio» te muestra «Tu depto».',
            },
            {
              text: 'No puedes cambiar nada: el libro no tiene «Agregar» y dice «Solo lectura: lo anota el depto en turno», como a los dueños que no administran ese mes.',
              shot: 'read-only',
              alt: 'El libro del mes visto con una cuenta de solo lectura, sin el botón Agregar.',
            },
            {
              text: 'Tampoco ves la agenda de los vecinos, no votas las reformas y el contador de efectivo no guarda tu conteo.',
            },
            {
              text: 'Tu acceso puede tener un último día. Después ya no entras y tus sesiones se cierran solas: la app dice «Tu acceso ya venció». Si lo necesitas más tiempo, pídeselo al superadmin.',
            },
          ],
        },
      ],
    },
    {
      slug: 'home',
      title: 'La pantalla de Inicio',
      summary: 'La caja, tu depto, la cobranza, el turno y lo que viene',
      intro:
        'Inicio cambia según quién eres: un dueño ve primero su depto; quien administra, lo que hay que hacer; el superadmin, el estado del sistema. Arriba van siempre los avisos que no has leído.',
      sections: [
        {
          steps: [
            {
              text: '«Tu depto» dice lo que debe tu depto, lo del mes y lo de antes, cuándo es tu próximo turno, y marca cada mes del último año: a tiempo, tarde o pendiente.',
              shot: 'my-unit',
              alt: 'La tarjeta «Tu depto», con el adeudo, el próximo turno y los pagos de la cuota mes por mes.',
            },
            {
              text: '«Cobranza» dice cuánto se ha cobrado de las cuotas del mes y qué deptos deben meses anteriores. «Caja», cuánto dinero tiene el edificio hoy, su saldo al cierre de cada mes y para cuántos meses de gastos alcanza.',
              shot: 'cash',
              alt: 'La tarjeta «Caja», con el saldo actual, una gráfica del saldo de cada mes y para cuántos meses alcanza.',
            },
            {
              text: 'Más abajo: «Esta semana en el edificio» (lo que pasa los próximos 7 días), el turno actual, «Gastos» del mes y del año por tipo, los «Mayores gastos del año» y las «Tarifas vigentes». Cada tarjeta lleva a su pantalla.',
            },
          ],
        },
      ],
      tips: [
        '«Pendientes» aparece solo cuando tienes algo por hacer: votar una reforma, cerrar un mes, confirmar la basura o aceptar cubrir la administración.',
      ],
    },
    {
      slug: 'monthly-report',
      title: 'Ver el balance del mes y su PDF',
      summary: 'Lo que entró, lo que salió y el saldo, como la hoja de cada mes',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Libro», abajo. Ves el mes en curso: con cuánto empezó la caja, lo que entró, lo que salió y el saldo, y quién administra el mes.',
              shot: 'month-summary',
              alt: 'El resumen del mes: saldo inicial, ingresos, egresos y saldo actual.',
            },
            {
              text: 'Más abajo está cada pago y cada gasto, día por día. Un pago de depto dice su folio y, si se indicó, cómo se pagó.',
              shot: 'movements',
              alt: 'La lista de movimientos del mes, agrupados por día.',
            },
            {
              text: 'Para encontrar un movimiento, escribe en «Buscar» o elige un depto y un tipo. El filtro se queda al pasar de un mes a otro; «Quitar filtros» lo borra. «Más recientes primero» cambia el orden, y tu dispositivo lo recuerda.',
              shot: 'filters',
              alt: 'La búsqueda y los filtros por depto y por tipo, arriba de la lista de movimientos.',
            },
            {
              text: 'Toca «Calendario» para ver el mes como calendario: los días con una barra verde tuvieron entradas, y los de barra rayada, salidas. Toca un día para ver solo sus movimientos, y «Ver todo el mes» para volver a verlos todos.',
              shot: 'book-calendar',
              alt: 'El calendario del mes en el libro, con las barras de entradas y salidas en los días con movimientos.',
            },
            {
              text: 'Para ver otro mes, usa las flechas junto al nombre del mes, o toca «Todos los meses».',
            },
            {
              text: 'Toca «Vista previa» para ver el reporte del mes antes de bajarlo, «Descargar PDF» para guardarlo, o «Compartir» para mandarlo por WhatsApp. Mientras el mes sigue abierto, el PDF sale como borrador.',
              shot: 'report-pdf',
              alt: 'Los botones Vista previa, Descargar PDF y Compartir.',
            },
          ],
        },
      ],
      tips: [
        'Un clip junto a un movimiento quiere decir que tiene comprobantes: tócalo para verlos o descargarlos.',
        'Un mes cerrado ya no cambia: su PDF es siempre el mismo.',
      ],
    },
    {
      slug: 'all-months',
      title: 'Ver todos los meses y el balance de varios',
      summary: 'El histórico, varios meses en un PDF y los movimientos en Excel',
      sections: [
        {
          steps: [
            {
              text: 'En «Libro», toca «Todos los meses» (o «Más» → «Histórico»). Ves cada mes con su saldo y su estado: abierto, por cerrar o cerrado. Toca uno para abrirlo.',
              shot: 'all-months',
              alt: 'La lista de todos los meses, cada uno con su saldo y su estado.',
            },
            {
              text: 'Para mandar varios meses en un solo PDF, como el balance de toda una administración, baja a «Balance de varios meses». Elige la administración, o los meses en «Desde» y «Hasta», y descárgalo o compártelo.',
              shot: 'report-range',
              alt: 'La tarjeta «Balance de varios meses», con los meses elegidos y los botones del PDF.',
            },
            {
              text: 'Para trabajar las cifras en Excel o Google Sheets, en «Exportar movimientos» elige «Desde» y «Hasta», y toca «Descargar CSV».',
            },
          ],
        },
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
      title: 'Ver los estados de cuenta',
      summary: 'Si un depto debe algo o tiene un adelanto',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Más» y luego «Estados de cuenta». Ves si cada depto debe o está al corriente. El tuyo dice «(tú)».',
              shot: 'accounts',
              alt: 'La lista de deptos con lo que debe cada uno.',
            },
            {
              text: 'Toca un depto para ver cada cuota y multa, y si ya está pagada, pagada en parte o pendiente. Cada pago cubre primero lo más antiguo.',
              shot: 'statement',
              alt: 'El estado de cuenta de un depto: su adeudo, su adelanto y sus cuotas.',
            },
          ],
        },
      ],
      tips: [
        'Debajo de las cuotas están los pagos del depto, cada uno con su recibo, y el estado de cuenta en PDF. Lo explica «Tus recibos y tu estado de cuenta», en la parte para los dueños.',
      ],
    },
    {
      slug: 'notices',
      title: 'Leer los avisos',
      summary: 'Lo que la administración le avisa al edificio',
      intro:
        'Los avisos los publica quien lleva la administración del mes: un corte de agua, una junta, una reparación. Los ven todos en la app, y les llegan por correo a quienes lo tienen confirmado.',
      sections: [
        {
          steps: [
            {
              text: 'Cuando hay un aviso nuevo, aparece arriba en «Inicio». Tócalo para leerlo.',
              shot: 'notices-home',
              alt: 'La tarjeta «Aviso nuevo» en Inicio, con el título del aviso.',
            },
            {
              text: 'Todos los avisos están en «Más» → «Avisos»: arriba los «Vigentes», y abajo los «Anteriores». Un aviso que no has leído dice «Nuevo».',
            },
          ],
        },
      ],
      tips: [
        'Para no recibir los avisos por correo, apaga «Avisos del edificio» en «Mi cuenta», o toca «Dejar de recibir estos correos» al final del correo. Los sigues viendo en la app.',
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
            {
              text: '«Versiones» muestra las anteriores: toca «Leer» en una para ver su texto, o compárala con la vigente: lo agregado subrayado y lo quitado tachado.',
            },
          ],
        },
      ],
      tips: [
        'Los importes de la ley de acuerdos salen de «Parámetros»: si cambia la cuota, el texto ya dice la nueva.',
        'Debajo del documento están sus «Reformas»: las que se votan, las aprobadas y las que no pasaron.',
      ],
    },
    {
      slug: 'parameters',
      title: 'Ver la cuota y las tarifas',
      summary: 'Lo que se paga hoy, y los cambios que se votan',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Más» → «Parámetros». Arriba, en «Cambios por votación», están los cambios propuestos: los que se votan, los aprobados con el mes desde el que aplican, y los que no pasaron. Toca uno para ver sus votos.',
            },
            {
              text: 'En «Tarifas» ves la cuota de mantenimiento, lo que se paga por cada visita de limpieza y por cada semana de basura, y la multa por no tomar el turno: lo vigente, cuándo se acordó y los cambios que vienen.',
              shot: 'parameters',
              alt: 'Las tarifas en «Parámetros»: la cuota, la limpieza, la basura y la multa, cada una con su importe.',
            },
            {
              text: 'En «Votaciones», la mayoría para aprobar (cuántos deptos a favor, de los 10) y el plazo para votar (cuántos días desde que se publica).',
            },
          ],
        },
      ],
      tips: ['Un cambio nunca toca los meses pasados: aplica desde un mes que todavía no empieza.'],
    },
    {
      slug: 'audit-log',
      title: 'Revisar la bitácora',
      summary: 'Quién cambió qué, y cuándo',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Más» → «Bitácora». Cada cambio queda registrado: quién lo hizo, cuándo y qué valores cambió, del más reciente al más antiguo. Nadie puede editarla ni borrarla, ni el superadmin.',
              shot: 'audit',
              alt: 'La bitácora, con los últimos cambios: quién, cuándo y qué valores cambiaron.',
            },
            {
              text: 'Arriba, en «Qué» y «Quién», filtra por tipo de cambio o por cuenta. «Sistema» son los cambios que hace la app sola, como abrir el mes el día 1. Abajo, «Ver más» trae los anteriores.',
            },
          ],
        },
      ],
      tips: [
        'Las contraseñas y los teléfonos nunca salen en la bitácora: solo dice que cambiaron.',
        'Los meses del historial en papel, de antes de la app, no van a la bitácora mientras se capturan; cerrarlos sí.',
      ],
    },
    {
      slug: 'cash-count',
      title: 'Contar la caja',
      summary: 'El efectivo y la cuenta del administrador, comparados con el libro',
      intro:
        'El contador suma los billetes y monedas de la caja, y lo que el administrador tiene en su cuenta por transferencias, y lo compara con la caja del libro. Nunca cambia los libros.',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Más» → «Herramientas» → «Contador de efectivo». Escribe cuántos billetes y monedas hay de cada uno, y en «En cuenta del administrador» lo que hay en la cuenta.',
            },
            {
              text: 'Abajo ves el total, la «Caja según el libro» y si «Cuadra», o cuánto sobra o falta.',
              shot: 'cash-count',
              alt: 'El total del contador, la caja según el libro y la diferencia.',
            },
            {
              text: 'Si eres dueño, toca «Guardar» para seguirlo después. Al volver, el contador abre con lo guardado y te dice cuánto era la caja entonces y cuánto es hoy. «Borrar lo guardado» lo quita.',
            },
          ],
        },
      ],
      tips: [
        'Lo que guardas solo lo ves tú, en tu celular o en la computadora; no va a la bitácora. Se guarda solo el último conteo.',
        '«Limpiar» borra la pantalla, no lo guardado. Las cuentas de solo lectura y el superadmin cuentan sin guardar.',
      ],
    },
    {
      slug: 'verify-receipt',
      title: 'Comprobar un recibo',
      summary: 'Su código QR dice si es auténtico',
      sections: [
        {
          steps: [
            {
              text: 'Un recibo emitido lleva un código QR. Escanéalo con la cámara del celular: abre una página de DepAdmin, sin necesidad de entrar.',
            },
            {
              text: 'Si el recibo es auténtico, la página dice «Recibo auténtico», con su folio, la fecha del pago, el importe y cuándo se emitió. Compáralos con el papel: si coinciden, lo emitió la administración en turno y dice lo mismo que el libro.',
              shot: 'verify',
              alt: 'La página «Verificar un recibo», con un recibo auténtico: su folio, fecha, importe y emisión.',
            },
          ],
        },
      ],
      tips: [
        'La página no dice nombres ni de qué depto es: la puede abrir quien tenga el papel, como quien renta el depto.',
        'Si el pago cambió después de emitirse, o se borró, la página lo dice. Si el código no es de un recibo emitido, no lo encuentra.',
      ],
    },
  ],
};

const OWNERS: GuidePart = {
  slug: 'owners',
  title: 'Tu depto',
  audience: 'Para cada dueño',
  intro:
    'Lo que hace el dueño de un depto con su cuenta: revisar sus pagos y sus recibos, votar las reformas, llamar a un vecino y saber cuándo le toca administrar. Cada depto tiene una sola cuenta de dueño, con su número como usuario.',
  topics: [
    {
      slug: 'my-documents',
      title: 'Tus recibos y tu estado de cuenta',
      summary: 'Cada pago con su recibo, y tu estado de cuenta en PDF',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Estados de cuenta», toca tu depto, el que dice «(tú)». Arriba ves lo que debes o tu adelanto, y cada cuota y multa con su estado.',
            },
            {
              text: 'Abajo, en «Pagos», está cada pago de tu depto con su fecha, su folio y su importe. Toca «Vista previa» para ver su recibo, «Recibo» para descargarlo o «Compartir» para mandarlo por WhatsApp.',
              shot: 'my-documents',
              alt: 'Los pagos de un depto, cada uno con su folio y su recibo, y el estado de cuenta en PDF.',
            },
            {
              text: 'En «Estado de cuenta en PDF», elige «El día de hoy» o el cierre de un mes, y descárgalo o compártelo.',
            },
          ],
        },
      ],
      tips: [
        'Un recibo dice «SIN EMITIR» hasta que la administración en turno lo emite; desde entonces lleva un código QR para comprobarlo (ve «Comprobar un recibo»).',
        'En «Inicio», «Tu depto» dice lo que debes, y el día 1 te llega por correo, si lo tienes confirmado.',
      ],
    },
    {
      slug: 'vote',
      title: 'Votar una reforma',
      summary: 'Cómo cambian el reglamento, la ley de acuerdos y los parámetros',
      intro:
        'El reglamento, la ley de acuerdos, la cuota y las tarifas cambian por votación. Quien lleva la administración del mes propone el cambio, y cada depto activo vota una vez, con la cuenta de su dueño.',
      sections: [
        {
          steps: [
            {
              text: 'Cuando hay una reforma por votar, aparece en «Pendientes», en Inicio, y te llega un correo. Tócala para verla.',
            },
            {
              text: 'Arriba dice hasta cuándo se vota y cuántos deptos a favor necesita. En «Cambios contra la versión» ves lo que cambia: lo agregado subrayado y lo quitado tachado. En «Votos», cómo votó cada depto.',
              shot: 'reform-vote',
              alt: 'Una reforma en votación: su plazo, los votos de cada depto y los botones A favor y En contra.',
            },
            {
              text: 'Toca «A favor» o «En contra», y confírmalo. Votar es firmar: tu voto no se puede cambiar, y lo ven todos los vecinos.',
            },
          ],
        },
      ],
      tips: [
        'Se aprueba en cuanto junta los votos a favor que pide, y no pasa en cuanto ya no puede juntarlos o se acaba el plazo. Un depto inactivo no vota y cuenta como no aprobado.',
        'Para no recibir los correos de las votaciones, apaga «Votaciones» en «Mi cuenta».',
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
          ],
        },
      ],
      tips: [
        'La mantiene al día quien lleva la administración: si cambió tu teléfono, avísale.',
        'Los teléfonos y correos de la agenda no salen de la app: no van en los PDF ni en los correos, y la bitácora solo dice que cambiaron.',
      ],
    },
    {
      slug: 'my-shift',
      title: 'Cuándo te toca administrar',
      summary: 'Tu próximo turno, los recordatorios y la multa',
      intro:
        'Cada depto administra dos meses seguidos, en orden: 501, 502, 401, 402, 301, 302, 201, 202, 101 y 102. El ciclo completo dura 20 meses.',
      sections: [
        {
          steps: [
            {
              text: 'En «Inicio» y en «Turnos» ves de quién es el turno actual y cuándo es el tuyo.',
              shot: 'current-shift',
              alt: 'La tarjeta «Turno actual», con el depto que administra y el siguiente.',
            },
            {
              text: 'Desde el día 25 del mes anterior a tu turno te llega un correo, si lo tienes confirmado. El día 1 empiezas: en «Libro» anotas todo lo que entra y sale (ve la parte «La administración del turno»).',
            },
            {
              text: 'Si no vas a tomar tu turno, avísale a quien te lo entrega: en sus días de entrega registra quién te cubre. Tu depto paga una multa por cada mes que no toma.',
            },
          ],
        },
      ],
      tips: [
        'Un depto inactivo no paga cuota ni toma turno, y no paga multa: lo cubre quien asigne la entrega o el superadmin.',
      ],
    },
    {
      slug: 'cover',
      title: 'Cubrir a quien administra',
      summary: 'Cuando el administrador te pide que lo cubras unos días',
      intro:
        'Si quien lleva la administración tiene una emergencia, puede pedirle a otro dueño que lo cubra unos días. Mientras lo cubres, administras igual que él.',
      sections: [
        {
          steps: [
            {
              text: 'La solicitud aparece en «Pendientes», en Inicio: «Depto … te pide cubrir la administración», con los días. Toca «Aceptar» o «Rechazar». Si no respondes en 48 horas, vence.',
            },
            {
              text: 'Mientras lo cubres haces todo lo que hace quien administra: anotar en el libro, emitir recibos, publicar avisos. Solo no puedes pedirle a otro que te cubra, ni registrar la entrega del turno siguiente. Él sigue pudiendo escribir.',
            },
            {
              text: 'La cobertura termina el día acordado, o cuando él toca «Retomar la administración». Si ya no puedes, toca «Devolver la administración» en «Turnos».',
            },
          ],
        },
      ],
      tips: ['Cubrir no genera multa para nadie.'],
    },
  ],
};

const ADMINISTRATION: GuidePart = {
  slug: 'administration',
  title: 'La administración del turno',
  audience: 'Para el dueño que administra',
  intro:
    'Lo que hace el dueño del depto que lleva la administración: anotar los pagos y los gastos, emitir los recibos, pagar la basura y la limpieza, cerrar sus meses y entregar el turno; también publicar avisos, mantener la agenda y proponer reformas. Los dos meses de su turno, y hasta 5 días después.',
  topics: [
    {
      slug: 'shift',
      title: 'Cuando te toca el turno',
      summary: 'Qué haces durante tus dos meses, y hasta cuándo',
      intro:
        'Desde el día 1 de tu primer mes puedes escribir en el libro de tus dos meses, hasta 5 días después de que termina tu turno: esos son los días de entrega. El que sigue no puede cambiar tus meses.',
      sections: [
        {
          steps: [
            {
              text: 'En «Inicio», «Pendientes» te dice qué falta: confirmar la basura, cerrar un mes, elegir quién cubre un turno o aplicar un cambio aprobado. Toca cada uno para ir a resolverlo.',
              shot: 'pending',
              alt: 'La tarjeta «Pendientes» de quien administra, con las tareas por hacer.',
            },
            {
              text: 'El mes se abre solo el día 1, y al abrirse carga las cuotas a los deptos activos. Si un día 1 no se abrió, en «Libro» toca «Abrir el mes».',
            },
            {
              text: 'Lo de cada día está en «Libro»: los pagos, la basura, la limpieza y los demás gastos. Lo explican los temas que siguen.',
            },
          ],
        },
      ],
      tips: [
        'Cada cambio queda anotado en la «Bitácora», con quién lo hizo y cuándo.',
        'En la computadora, la tecla N abre «Agregar» en el libro.',
      ],
    },
    {
      slug: 'payments',
      title: 'Anotar un pago y emitir su recibo',
      summary: 'La cuota de un depto, con su recibo y su folio',
      sections: [
        {
          steps: [
            {
              text: 'Cuando un depto te pague, en «Libro» toca «Agregar» y elige «Pago de depto». Elige el depto: los que deben van primero, con lo que deben. Si quieres, elige cómo pagó (efectivo, transferencia o depósito: sale en el recibo).',
              shot: 'payment',
              alt: 'El formulario «Agregar movimiento» con un pago de depto.',
            },
            {
              text: 'Revisa la fecha y el importe (la app sugiere la cuota) y, si hace falta, escribe una observación como «Liquida julio» o «Adelanta agosto»: sale en el reporte junto al depto. Toca «Guardar», o «Guardar y agregar otro».',
            },
            {
              text: 'Luego emite su recibo: toca el pago, después «Emitir recibo» y «Sí, emitir». Así confirmas que lo recibiste, y el recibo lleva un código QR con el que cualquiera comprueba que es auténtico.',
              shot: 'receipt-issue',
              alt: 'La sección del recibo de un pago, con su folio y el botón Emitir recibo.',
            },
          ],
        },
      ],
      tips: [
        'El folio lo pone la app, y nunca se repite. En el libro, un pago cuyo recibo falta emitir dice «recibo sin emitir».',
        'Si después corriges el pago, su recibo vuelve a decir «SIN EMITIR»: emítelo de nuevo.',
        'Cada pago cubre primero lo más antiguo que debe el depto. Si paga de más, queda como adelanto.',
      ],
    },
    {
      slug: 'garbage-cleaning',
      title: 'Pagar la basura y la limpieza',
      summary: 'Una semana de basura cada sábado, y una fila por visita de limpieza',
      sections: [
        {
          steps: [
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
          ],
        },
      ],
      tips: [
        'Una semana de basura por confirmar no cuenta en los totales hasta que la confirmas.',
        'Cada semana se paga una sola vez, aunque se pague tarde o en otro mes.',
        '«Limpieza por semana» suma lo que se le paga a la persona cada semana.',
      ],
    },
    {
      slug: 'other-movements',
      title: 'Otros ingresos y gastos, y sus comprobantes',
      summary: 'Un foco, una reparación, una venta; con la foto del ticket',
      sections: [
        {
          steps: [
            {
              text: 'Toca «Agregar» y elige «Otro ingreso» u «Otro egreso». Escribe la fecha, el importe y una descripción, como «Focos para el pasillo», y toca «Guardar».',
            },
            {
              text: 'Para guardar el ticket, la factura o el recibo de un movimiento, tócalo y, en «Comprobantes», toca «Tomar foto» o «Agregar archivo» (fotos o PDF). Al agregar uno nuevo también los puedes elegir; se suben al guardar.',
              shot: 'attachments',
              alt: 'La sección «Comprobantes» de un movimiento, con la foto de un recibo y los botones Tomar foto y Agregar archivo.',
            },
          ],
        },
      ],
      tips: [
        'Las fotos se guardan sin la ubicación ni los datos de la cámara.',
        'Los comprobantes se respaldan cada noche junto con los libros.',
      ],
    },
    {
      slug: 'corrections',
      title: 'Corregir o borrar un movimiento',
      summary: 'Mientras el mes siga abierto',
      sections: [
        {
          steps: [
            {
              text: 'Toca el renglón en el libro. Corrige lo que haga falta y toca «Guardar cambios».',
            },
            {
              text: 'Para quitarlo, toca «Borrar» y luego «Sí, borrar este movimiento».',
            },
          ],
        },
      ],
      tips: [
        'Al corregir o borrar un pago, la app vuelve a calcular qué cuotas cubre cada pago del depto.',
        'Un mes cerrado ya no se puede cambiar. Si hay que corregir algo, pídele al superadmin que lo reabra.',
        'La bitácora guarda el antes y el después de cada cambio.',
      ],
    },
    {
      slug: 'close-month',
      title: 'Cerrar el mes',
      summary: 'Del día 1 al 5 del mes siguiente a tu turno',
      intro:
        'Cada quien cierra solo los meses de su turno: el depto que te entrega el turno cierra los suyos, y tú los tuyos al terminar. Un mes se cierra cuando ya terminó, y siempre después del anterior. Tienes hasta el día 5 del mes que sigue a tu turno; después solo puede el superadmin.',
      sections: [
        {
          steps: [
            {
              text: 'En «Libro», toca la flecha «Mes anterior» hasta llegar al mes que vas a cerrar. Revisa que el saldo cuadre con el efectivo en caja: el «Contador de efectivo» te ayuda.',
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
          ],
        },
      ],
      tips: [
        'La app te lo recuerda: en «Pendientes», y por correo si lo tienes confirmado. Desde el día 25 de tu último mes te escribe qué falta para la entrega, y del día 3 al 5 qué meses siguen abiertos.',
        'Cerrado, el reporte en PDF del mes ya no cambia: es el que se comparte con el edificio.',
      ],
    },
    {
      slug: 'handover',
      title: 'Entregar el turno',
      summary: 'Si el depto que sigue no lo toma, o está inactivo',
      sections: [
        {
          steps: [
            {
              text: 'Si el depto que sigue va a tomar su turno, no hay nada que registrar: el día 1 empieza el suyo.',
            },
            {
              text: 'Si no lo va a tomar, o está inactivo, entra a «Turnos» dentro de tus 5 días de entrega y toca «Registrar entrega» en su turno. Elige los meses, «Quién lo cubre» y el «Motivo», y toca «Guardar».',
            },
            {
              text: 'Si te equivocas, en esos mismos días toca «Cancelar» en la delegación y confirma con «Sí, cancelar».',
            },
          ],
        },
      ],
      tips: [
        'Solo «No toma el turno» genera multa: el depto paga una por cada mes que no toma. Un depto inactivo no la paga.',
        'Si un turno se queda sin quien lo cubra, «Pendientes» te lo recuerda: «Elegir quién cubre».',
      ],
    },
    {
      slug: 'request-cover',
      title: 'Pedir que te cubran',
      summary: 'Para una emergencia, unos días, sin multa',
      sections: [
        {
          steps: [
            {
              text: 'En «Turnos», toca «Pedir que me cubran». Elige «Quién te cubre» (solo aparecen los deptos activos cuyo dueño puede entrar), «Desde» y «Hasta», o marca «Hasta que la retome». Toca «Enviar solicitud».',
              shot: 'request-cover',
              alt: 'El formulario «Pedir que me cubran», con el depto que cubre y las fechas.',
            },
            {
              text: 'Con «Avisar por WhatsApp» le avisas al momento. El otro dueño la acepta en sus «Pendientes»; si no responde en 48 horas, vence. Mientras tanto puedes tocar «Retirar la solicitud» y pedírsela a otro.',
            },
            {
              text: 'Mientras te cubre, administra igual que tú y tú sigues pudiendo escribir. Cuando quieras volver, toca «Retomar la administración».',
            },
          ],
        },
      ],
      tips: [
        'La cobertura termina a más tardar el último día de tu turno: tus días de entrega son tuyos.',
        'Quien te cubre no puede pedirle a otro que lo cubra, ni registrar la entrega del turno siguiente.',
      ],
    },
    {
      slug: 'publish-notice',
      title: 'Publicar un aviso',
      summary: 'Un corte de agua, una junta, una reparación',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Avisos», toca «Publicar aviso». Escribe el título y el aviso. Si solo sirve hasta cierto día, elígelo en «Vigente hasta». Toca «Publicar».',
              shot: 'notice-publish',
              alt: 'El formulario «Publicar aviso», con el título, el aviso y el día en que deja de estar vigente.',
            },
            {
              text: 'Les llega por correo a quienes lo tienen confirmado y no apagaron los avisos.',
            },
            {
              text: 'Un aviso no se edita, porque su correo ya salió. Si te equivocaste, toca «Retirar», confirma con «Sí, retirar», y publícalo de nuevo.',
            },
          ],
        },
      ],
      tips: [
        'No escribas importes ni nombres en un aviso: el correo pasa por un servicio externo.',
        'El superadmin también puede publicar avisos, para un caso especial.',
      ],
    },
    {
      slug: 'edit-contacts',
      title: 'Mantener la agenda',
      summary: 'Los contactos de cada depto y los servicios',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Agenda», toca «Agregar contacto» en el depto. Escribe el nombre, el teléfono (los 10 dígitos) y, si quieres, su correo y quién es, como «dueña» o «inquilino». Toca «Guardar».',
            },
            {
              text: 'Para un servicio, toca «Agregar servicio»: el servicio, quién lo da, su teléfono y notas como el horario o cuánto cobra.',
            },
            {
              text: 'Con «Editar» y «Quitar» la mantienes al día.',
            },
          ],
        },
      ],
      tips: ['La bitácora dice qué contacto cambió, pero no guarda los teléfonos ni los correos.'],
    },
    {
      slug: 'propose-reform',
      title: 'Proponer una reforma',
      summary: 'Un cambio al reglamento o a la ley de acuerdos',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Reglamento», abre el documento y toca «Proponer reforma». Escribe el título, por qué se propone y el texto completo como quedaría. «Vista previa» lo muestra como se leerá, y «Cambios contra la vigente», lo que cambia. Toca «Guardar borrador».',
              shot: 'reform-draft',
              alt: 'El formulario «Proponer reforma», con el título, el motivo y el texto nuevo.',
            },
            {
              text: 'Es un borrador: solo tú lo ves, y lo corriges con «Editar borrador». Cuando esté listo, toca «Publicar» y «Sí, publicar». Se abre la votación y les llega un correo a los dueños.',
            },
            {
              text: 'Publicada ya no se edita. Si hace falta, tócala y «Retirar».',
            },
          ],
        },
      ],
      tips: [
        'Si se aprueba, es la versión vigente desde ese momento.',
        'Si antes se aprueba otra reforma del mismo documento, la tuya queda desactualizada: tócala, «Actualizar a la versión vigente», revisa el texto y publícala otra vez. Sus votos empiezan de cero.',
        'En el texto, {{cuota}}, {{limpieza}}, {{basura}} y {{multa}} se cambian por los importes vigentes.',
      ],
    },
    {
      slug: 'propose-parameter',
      title: 'Cambiar la cuota o una tarifa',
      summary: 'Se vota, y se aplica desde un mes que todavía no empieza',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Parámetros», toca «Proponer cambio». En «Qué cambia» elige la cuota, una tarifa, la multa, la mayoría o los días para votar. Escribe el valor nuevo, «Desde» qué mes aplicaría, un título y por qué. Toca «Guardar borrador».',
              shot: 'parameter-draft',
              alt: 'El formulario «Proponer cambio», con el parámetro, el importe nuevo y el mes desde el que aplicaría.',
            },
            {
              text: 'Publícalo como una reforma: tócalo, «Publicar» y «Sí, publicar». Los dueños lo votan.',
            },
            {
              text: 'Si se aprueba, aparece en tus «Pendientes»: toca «Aplicar …», elige ese mes o uno posterior y toca «Aplicar».',
            },
          ],
        },
      ],
      tips: [
        'Mientras ese mes no se abra, «Deshacer la aplicación» lo quita, para aplicarlo desde otro mes.',
        'Si el turno termina antes de aplicarlo, lo aplica quien siga.',
      ],
    },
  ],
};

const SUPERADMIN: GuidePart = {
  slug: 'superadmin',
  title: 'El superadmin',
  audience: 'Para el superadmin',
  intro:
    'El superadmin es un auxiliar: da el soporte técnico y atiende los casos especiales, pero no toma las decisiones del edificio, que son de quien administra el turno y de las votaciones. Da las cuentas, prepara los libros y corrige lo que un dueño ya no puede.',
  topics: [
    {
      slug: 'users',
      title: 'Dar acceso a las cuentas',
      summary: 'Contraseñas temporales, cuentas de solo lectura, vencimientos',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Usuarios» ves cada cuenta con su estado: «Activa», «Temporal» (aún no elige su contraseña), «Sin acceso», «Vencido» o «Desactivado».',
              shot: 'users',
              alt: 'La lista de usuarios, cada uno con su estado y los botones Correo, Acceso y Restablecer.',
            },
            {
              text: 'Para dar acceso a un dueño, toca «Dar acceso» (o «Restablecer», si ya tenía contraseña) y «Generar contraseña». Toca «Copiar» y compártela con la persona: al entrar, elige la suya. No se vuelve a mostrar.',
            },
            {
              text: 'Para una cuenta de solo lectura, toca «Nuevo usuario de solo lectura». Escribe el usuario (no un número, por ejemplo inquilino.302), el depto si es de uno, y en «Vence» su último día, si lo tiene. Toca «Crear usuario» y comparte la contraseña temporal.',
              shot: 'new-reader',
              alt: 'El formulario «Nuevo usuario de solo lectura», con el usuario, el depto y el vencimiento.',
            },
            {
              text: 'En «Acceso» cambias el depto y el vencimiento de una cuenta, o la desactivas con «Desactivar (cierra sus sesiones)»; «Reactivar» la devuelve. En «Correo» cambias o quitas su correo.',
            },
          ],
        },
      ],
      tips: [
        'Restablecer una contraseña cierra las sesiones de esa cuenta.',
        'Tu propia contraseña y tu correo se cambian en «Mi cuenta», como los de todos.',
        'Todo queda en la bitácora.',
      ],
    },
    {
      slug: 'units',
      title: 'Los deptos y sus propietarios',
      summary: 'El nombre que sale en el reporte, y los deptos inactivos',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Deptos», toca el lápiz junto a un depto para escribir el nombre del propietario: sale en el reporte mensual y en los recibos.',
              shot: 'units',
              alt: 'La lista de deptos, cada uno con su propietario, su estado y el botón Marcar inactivo.',
            },
            {
              text: 'Si un depto se queda sin dueño activo, toca «Marcar inactivo» y elige desde qué mes. No paga cuota y su turno se queda sin responsable hasta que alguien lo cubra; el calendario de los demás no cambia. «Reactivar» lo devuelve desde el mes que elijas.',
            },
          ],
        },
      ],
      tips: ['El cambio aplica a meses completos.'],
    },
    {
      slug: 'books-start',
      title: 'Empezar los libros',
      summary: 'El primer mes, la caja inicial y lo que debía cada depto',
      intro:
        'Se hace una vez, antes de anotar nada: desde qué mes lleva la app las cuentas, con cuánto empezó la caja, y lo que cada depto debía o había adelantado.',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Inicio de la contabilidad», elige el «Primer mes» y escribe el «Efectivo en caja al empezar». Toca «Guardar».',
              shot: 'books-start',
              alt: 'El formulario «Inicio de la contabilidad», con el primer mes y el efectivo en caja.',
            },
            {
              text: 'En «Más» → «Carga inicial», toca «Editar» en cada depto que debía algo o tenía un adelanto. Agrega cada adeudo con su mes, importe y concepto, o varios meses de cuota de una vez con «Varios meses completos». Escribe el adelanto, si lo había, y toca «Guardar».',
              shot: 'opening',
              alt: 'La carga inicial, con lo que debía o había adelantado cada depto.',
            },
          ],
        },
      ],
      tips: [
        'El primer mes ya no cambia una vez que se abre, y el efectivo inicial se puede corregir hasta que ese mes se cierra. La carga inicial, hasta que se cierra el primer mes de la app.',
        'Si el edificio tiene balances en papel de antes, impórtalos primero (ve «El historial en papel»).',
      ],
    },
    {
      slug: 'paper-history',
      title: 'El historial en papel',
      summary: 'Los balances de antes de la app, dentro de los libros',
      intro:
        'Los meses de antes de la app se transcriben de sus hojas de papel y se importan en los libros, para que el histórico, el resumen del año y los PDF los incluyan. Solo se puede mientras los libros no empiezan.',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Historial», en «Importar el historial», elige el archivo historial.json de la transcripción. Revisa el resumen: los meses, la caja al empezar, los meses sin hoja o que no cuadran y las alertas. Toca «Importar».',
              shot: 'history-import',
              alt: 'La tarjeta «Importar el historial», para elegir el archivo de la transcripción.',
            },
            {
              text: 'Después, «Historial» muestra cuántos meses están revisados y cuántos cuadran con su hoja. Abre cada mes en el «Libro»: su tarjeta «Hoja de papel» compara el libro con el papel. Corrige los movimientos, o la hoja con «Corregir», y cierra el mes: así queda revisado.',
            },
          ],
        },
      ],
      tips: [
        'En esos meses solo escribe el superadmin, nadie paga cuotas por ellos y lo que se captura no va a la bitácora; cerrarlos sí.',
        'El PDF de un mes del historial reproduce su hoja de papel.',
      ],
    },
    {
      slug: 'special-cases',
      title: 'Los casos especiales de los libros y los turnos',
      summary: 'Reabrir un mes, cerrar uno atrasado, asignar quién cubre',
      sections: [
        {
          steps: [
            {
              text: 'Para corregir un mes cerrado, ábrelo en el «Libro» y toca «Reabrir el mes». Corrígelo y ciérralo otra vez: los saldos de los meses cerrados que le siguen se vuelven a calcular.',
              shot: 'reopen',
              alt: 'La tarjeta de un mes cerrado, con el botón Reabrir el mes.',
            },
            {
              text: 'Puedes escribir y cerrar cualquier mes, por ejemplo uno que quedó abierto después de los días de entrega. Los recibos, en cambio, solo los emite quien administra.',
            },
            {
              text: 'En «Turnos», «Delegar» asigna quién cubre un turno, por ejemplo el de un depto inactivo que nadie cubrió en la entrega, y «Cancelar» quita una delegación mientras sus meses sigan abiertos.',
            },
            {
              text: 'Si una cobertura temporal tiene que acabar antes, toca «Terminar la cobertura» en «Turnos».',
            },
          ],
        },
      ],
      tips: [
        'Cada uno de estos cambios queda en la bitácora, con tu cuenta.',
        'Antes de hacer algo por el edificio, pregúntate si es una decisión del edificio: esas son del administrador en turno y de las votaciones.',
      ],
    },
    {
      slug: 'transcribe-rules',
      title: 'Capturar el reglamento',
      summary: 'La primera versión de cada documento, como está en el papel',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Reglamento», abre el documento que falta y toca «Capturar texto». Escríbelo como está en el papel, sin nombres de vecinos. En «Vigente desde» elige el día de la reunión que lo acordó, y en «De dónde sale», la minuta. Toca «Guardar».',
            },
            {
              text: 'Mientras sea la única versión, la corriges con «Corregir transcripción». Las siguientes versiones solo salen de las reformas.',
            },
          ],
        },
      ],
      tips: [
        'Un título empieza con ## y cada punto de una lista con un guion. «Vista previa» lo muestra como se leerá.',
        'Escribe {{cuota}}, {{limpieza}}, {{basura}} o {{multa}} donde va un importe: la app pone el vigente.',
      ],
    },
    {
      slug: 'legal',
      title: 'Publicar los términos y el aviso de privacidad',
      summary: 'Sus versiones, y quién aceptó cada una',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Términos y privacidad», toca «Publicar» en el documento (o «Publicar versión nueva»). Pega el texto, revisa la «Vista previa» y, en una versión nueva, escribe «Qué cambia». Toca «Publicar».',
              shot: 'legal-publish',
              alt: 'El formulario para publicar los términos de uso, con su texto y la vista previa.',
            },
            {
              text: 'Desde ese momento, cada cuenta menos la tuya tiene que aceptarlo antes de seguir usando la app. En «Quién aceptó» ves qué versión aceptó cada una.',
            },
          ],
        },
      ],
      tips: [
        'Una versión publicada no se cambia: para corregirla, publica otra.',
        'Antes de la primera publicación, el texto lo revisa el abogado del edificio.',
      ],
    },
    {
      slug: 'palettes',
      title: 'Programar los colores de temporada',
      summary: 'Una paleta para unas fechas, como diciembre',
      sections: [
        {
          steps: [
            {
              text: 'En «Más» → «Paletas», en «Programar una paleta», elige la «Paleta», «Desde» y «Hasta», y toca «Programar». Esos días la app se ve con esos colores, para todos.',
              shot: 'palettes',
              alt: 'La pantalla «Paletas», con el formulario para programar una y las ya programadas.',
            },
            {
              text: 'En «Programadas» ves las que vienen; «Quitar» borra una.',
            },
          ],
        },
      ],
      tips: [
        'Solo cambian los acentos (botones, enlaces, lo seleccionado). El fondo y los colores del dinero que entra y sale no cambian, y todas las paletas se leen bien.',
        'Un día solo puede tener una paleta.',
      ],
    },
    {
      slug: 'system',
      title: 'Revisar el sistema',
      summary: 'Los respaldos, los trabajos programados y los correos',
      sections: [
        {
          steps: [
            {
              text: 'En tu «Inicio», «Sistema» dice la versión de la app, cuándo fue el último respaldo con copia fuera del servidor, si algún trabajo programado falló (abrir el mes, enviar los correos y los recordatorios, cerrar las votaciones, borrar lo que sobra), cuántos correos esperan en la cola y qué cuentas vencen pronto.',
            },
            {
              text: 'Cada problema se dice en palabras. Para resolverlo, sigue el manual técnico: la operación y los respaldos están en su parte de despliegue.',
            },
          ],
        },
      ],
    },
  ],
};

/** The whole guide, part by part. */
export const GUIDE: readonly GuidePart[] = [
  FIRST_STEPS,
  READING,
  OWNERS,
  ADMINISTRATION,
  SUPERADMIN,
];

/** Every task, in the guide's order. */
export const TOPICS: readonly GuideTopic[] = GUIDE.flatMap((part) => part.topics);

/** The words the guide uses, in alphabetical order. */
export const GLOSSARY: readonly GlossaryEntry[] = [
  {
    term: 'Adelanto',
    meaning: 'Lo que un depto pagó de más: cubre sus siguientes cuotas.',
  },
  {
    term: 'Adeudo',
    meaning: 'Lo que un depto debe: cuotas o multas sin pagar, de este mes o de antes.',
  },
  {
    term: 'Administrador en turno',
    meaning:
      'El dueño del depto que lleva la administración del mes, o quien lo cubre. Anota los movimientos, emite los recibos, cierra sus meses y propone las reformas.',
  },
  {
    term: 'Bitácora',
    meaning:
      'El registro de cada cambio: quién, cuándo y qué valores cambió. Nadie la puede editar.',
  },
  {
    term: 'Caja',
    meaning:
      'El dinero del edificio: el saldo del libro, en efectivo y en la cuenta del administrador.',
  },
  {
    term: 'Cierre del mes',
    meaning:
      'Congelar un mes que ya terminó: sus movimientos ya no cambian y su saldo pasa al siguiente.',
  },
  {
    term: 'Cobertura temporal',
    meaning:
      'Unos días en que otro dueño administra por quien lleva el turno, a petición suya, sin multa.',
  },
  {
    term: 'Comprobante',
    meaning:
      'La foto o el PDF de un ticket, una factura o un recibo, guardado junto a su movimiento.',
  },
  {
    term: 'Cuota',
    meaning: 'Lo que paga cada depto activo al mes por el mantenimiento del edificio.',
  },
  {
    term: 'Delegación',
    meaning:
      'Cuando otro depto cubre un turno: porque el que sigue no lo toma (con multa) o está inactivo (sin multa).',
  },
  {
    term: 'Depto',
    meaning: 'Cada uno de los 10 departamentos del edificio, del 101 al 502.',
  },
  {
    term: 'Días de entrega',
    meaning:
      'Los 5 primeros días del mes que sigue a un turno: quien sale cierra sus meses y registra quién cubre el turno siguiente, si hace falta.',
  },
  {
    term: 'Estado de cuenta',
    meaning: 'Las cuotas y multas de un depto, sus pagos y lo que debe o tiene adelantado.',
  },
  {
    term: 'Folio',
    meaning: 'El número de un recibo. Lo pone la app y nunca se repite.',
  },
  {
    term: 'Historial',
    meaning: 'Los meses de antes de la app, capturados de sus hojas de papel.',
  },
  {
    term: 'Inactivo',
    meaning: 'Un depto sin dueño activo: no paga cuota ni toma turno.',
  },
  {
    term: 'Ley de acuerdos',
    meaning: 'El documento que dice cómo se administra el edificio: turnos, cuotas y multas.',
  },
  {
    term: 'Libro',
    meaning: 'Los ingresos y egresos de un mes, renglón por renglón, con su saldo.',
  },
  {
    term: 'Movimiento',
    meaning:
      'Un renglón del libro: un pago de depto, otro ingreso, la basura de una semana, una visita de limpieza u otro egreso.',
  },
  {
    term: 'Multa',
    meaning: 'Lo que paga un depto por cada mes de su turno que no toma.',
  },
  {
    term: 'Parámetros',
    meaning:
      'La cuota, las tarifas, la multa y las reglas de las votaciones. Cambian por votación.',
  },
  {
    term: 'Pendientes',
    meaning: 'La tarjeta de Inicio con lo que te toca hacer ahora.',
  },
  {
    term: 'Recibo emitido',
    meaning:
      'Un recibo que quien administra confirmó: lleva un código QR para comprobarlo. Antes dice «SIN EMITIR».',
  },
  {
    term: 'Reforma',
    meaning:
      'Un cambio propuesto al reglamento, a la ley de acuerdos o a un parámetro, que se vota.',
  },
  {
    term: 'Reglamento interno',
    meaning: 'El documento que dice cómo convivimos en el edificio.',
  },
  {
    term: 'Saldo',
    meaning: 'Con cuánto dinero empieza (saldo inicial) o termina (saldo final) un mes.',
  },
  {
    term: 'Sesión',
    meaning: 'Tu cuenta abierta en un dispositivo, hasta que la cierras.',
  },
  {
    term: 'Solo lectura',
    meaning:
      'Una cuenta que ve las cuentas del edificio y no puede cambiar nada: un inquilino, un familiar o un contador.',
  },
  {
    term: 'Superadmin',
    meaning:
      'La cuenta auxiliar para el soporte técnico y los casos especiales. No toma las decisiones del edificio.',
  },
  {
    term: 'Turno',
    meaning: 'Los dos meses seguidos en que un depto lleva la administración del edificio.',
  },
];

export function topicBySlug(slug: string): GuideTopic | undefined {
  return TOPICS.find((topic) => topic.slug === slug);
}

/** The part a topic belongs to. */
export function partOf(topic: GuideTopic): GuidePart {
  return GUIDE.find((part) => part.topics.includes(topic))!;
}

export const shotUrl = (shot: string) => `/help/${shot}.png`;
