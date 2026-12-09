import { ApiError } from './api-error';

/** Spanish text for the API's error codes. Unknown codes fall back to a generic message. */
const MESSAGES: Record<string, string> = {
  NETWORK_ERROR: 'No se pudo contactar al servidor. Revisa tu conexión e inténtalo de nuevo.',
  INVALID_CREDENTIALS: 'Usuario o contraseña incorrectos.',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
  CURRENT_PASSWORD_INCORRECT: 'La contraseña actual no es correcta.',
  PASSWORD_UNCHANGED: 'La nueva contraseña debe ser distinta de la actual.',
  PASSWORD_TOO_COMMON:
    'Esa contraseña es de las más usadas y fácil de adivinar. Elige otra; una frase sirve bien.',
  SUPERADMIN_ONLY: 'Solo el superadmin puede hacer esto.',
  READ_ONLY: 'Tu usuario es de solo lectura: puedes ver todo, pero no cambiar nada.',
  ACCESS_DISABLED: 'Tu acceso está desactivado. Pídele al superadmin que lo reactive.',
  ACCESS_EXPIRED: 'Tu acceso ya venció. Pídele al superadmin que lo extienda.',
  USERNAME_TAKEN: 'Ese nombre de usuario ya existe.',
  USERNAME_RESERVED: 'Un número solo es el usuario del dueño de un depto; usa otro nombre.',
  USER_EXPIRY_PAST:
    'El vencimiento no puede ser una fecha pasada; para quitar el acceso ya, desactiva al usuario.',
  USER_UNIT_INVALID: 'El dueño se queda con su depto.',
  SUPERADMIN_ACCESS_FIXED: 'El acceso del superadmin no vence ni se desactiva.',
  USER_ALREADY_DISABLED: 'Ese usuario ya estaba desactivado.',
  USER_NOT_DISABLED: 'Ese usuario no estaba desactivado.',
  USER_NOT_FOUND: 'Ese usuario ya no existe.',
  SESSION_NOT_FOUND: 'Esa sesión ya estaba cerrada.',
  CANNOT_RESET_OWN_PASSWORD: 'Cambia tu propia contraseña desde tu cuenta.',
  SESSION_INVALID: 'Tu sesión terminó. Vuelve a iniciar sesión.',
  REFRESH_TOKEN_REUSED: 'Tu sesión se cerró por seguridad. Vuelve a iniciar sesión.',
  // Email and password recovery
  EMAIL_INVALID: 'Escribe un correo válido, como nombre@ejemplo.com.',
  EMAIL_ALREADY_CONFIRMED: 'Ese correo ya es el confirmado.',
  EMAIL_NONE: 'Esa cuenta no tiene correo.',
  EMAIL_CONFIRMATION_LIMIT:
    'Ya enviamos 3 correos de confirmación en la última hora. Espera un poco antes de pedir otro.',
  EMAIL_LINK_INVALID:
    'Este enlace ya no sirve: venció o se pidió otro después. Pide uno nuevo desde Mi cuenta.',
  EMAIL_LINK_OTHER_ACCOUNT:
    'Este enlace es de otra cuenta. Cierra sesión y entra con la cuenta que dice el correo.',
  UNSUBSCRIBE_LINK_INVALID:
    'Este enlace ya no sirve: puede que la cuenta tenga otro correo. Elige qué correos recibes en Mi cuenta.',
  RECOVERY_LINK_INVALID:
    'Este enlace ya no sirve: venció, ya se usó o se pidió otro después. Pide uno nuevo.',
  AUDIT_CURSOR_INVALID:
    'No se pudo cargar esa página de la bitácora. Recarga e inténtalo de nuevo.',
  UNIT_NUMBER_INVALID: 'Ese depto no existe.',
  // Shifts and write windows
  NOT_RESPONSIBLE: 'Ese turno no te corresponde.',
  OUTSIDE_WRITE_WINDOW: 'Ya pasó tu plazo para hacer esto; pídeselo al superadmin.',
  HANDOVER_INVALID:
    'La entrega empieza en el primer mes del turno siguiente, porque el depto no lo toma o está inactivo.',
  SHIFT_ADMIN_ONLY: 'Solo el depto que lleva la administración este mes puede hacer esto.',
  DELEGATION_INVALID: 'Esa delegación no es válida para ese turno.',
  DELEGATIONS_OVERLAP: 'Ya hay una delegación en esos meses. Cancélala primero.',
  DELEGATE_INACTIVE: 'El depto que cubre está inactivo en esos meses.',
  DELEGATION_NOT_FOUND: 'Esa delegación ya no existe.',
  DELEGATION_ALREADY_CANCELLED: 'Esa delegación ya estaba cancelada.',
  DELEGATION_MONTH_CLOSED:
    'Ese mes ya está cerrado, y con él quién lo cubrió. El superadmin tendría que reabrirlo.',
  CALENDAR_RANGE_INVALID: 'Ese rango de meses no es válido.',
  // The cash counter (phase 38)
  CASH_COUNT_INVALID: 'Revisa las piezas y el importe: hay uno que no es válido.',
  // The agenda (phase 34)
  OWNERS_ONLY: 'Solo los dueños de un depto pueden hacer esto.',
  PHONE_INVALID: 'Escribe los 10 dígitos del teléfono.',
  CONTACT_NAME_INVALID: 'El nombre lleva de 1 a 80 caracteres.',
  CONTACT_NOTE_INVALID: '«Quién es» lleva hasta 60 caracteres.',
  SERVICE_NAME_INVALID: 'El servicio lleva de 1 a 80 caracteres.',
  SERVICE_NOTES_INVALID: 'Las notas llevan hasta 500 caracteres.',
  UNIT_CONTACTS_FULL: 'Ese depto ya tiene 5 contactos. Quita uno antes de agregar otro.',
  CONTACT_NOT_FOUND: 'Ese contacto ya no está en la agenda.',
  SERVICE_NOT_FOUND: 'Ese servicio ya no está en la agenda.',
  // Notices
  NOTICE_TITLE_INVALID: 'El título lleva de 1 a 100 caracteres.',
  NOTICE_BODY_INVALID: 'El aviso lleva de 1 a 2,000 caracteres.',
  NOTICE_EXPIRY_PAST: 'El último día no puede ser una fecha pasada.',
  NOTICE_WITHDRAWN: 'Ese aviso ya estaba retirado.',
  NOTICE_NOT_FOUND: 'Ese aviso ya no existe: quizá alguien lo retiró.',
  PALETTE_UNKNOWN: 'Esa paleta no está en el catálogo.',
  PALETTE_CONTRAST_TOO_LOW: 'Esa paleta no tiene contraste suficiente para leerse bien.',
  PALETTE_PERIOD_INVALID: 'El último día no puede ser anterior al primero.',
  PALETTE_PERIOD_OVER: 'Esas fechas ya pasaron: elige unas de hoy en adelante.',
  PALETTES_OVERLAP: 'Ya hay una paleta en algunos de esos días: quítala o elige otras fechas.',
  PALETTE_SCHEDULE_NOT_FOUND: 'Esa paleta ya no está programada.',
  // Terms of use and privacy notice (ADR-0042)
  TERMS_NOT_ACCEPTED: 'Antes de seguir, acepta los términos de uso y el aviso de privacidad.',
  LEGAL_VERSION_OUTDATED:
    'Se publicó una versión nueva mientras leías. Revísala y vuelve a tocar «Acepto».',
  LEGAL_VERSION_NOT_FOUND: 'Esa versión no existe.',
  LEGAL_ACCEPTANCE_NOT_NEEDED: 'El superadmin publica estos documentos; no los acepta.',
  LEGAL_TEXT_UNCHANGED: 'El texto es igual al de la versión vigente: no hay nada que publicar.',
  LEGAL_TEXT_INVALID: 'El texto no puede quedar vacío ni pasar de 50,000 caracteres.',
  LEGAL_TEXT_HAS_PARAMETERS: 'Este texto no lleva {{parámetros}}: escríbelo tal cual.',
  LEGAL_SUMMARY_INVALID: 'Escribe qué cambia, en no más de 300 caracteres.',
  // Deptos and rates
  UNIT_NOT_FOUND: 'Ese depto no existe.',
  UNIT_ALREADY_INACTIVE: 'El depto ya está inactivo en esos meses.',
  UNIT_NOT_INACTIVE: 'El depto no está inactivo en ese mes.',
  RATES_NOT_CONFIGURED: 'Faltan las tarifas; el superadmin debe configurarlas.',
  RATE_NOT_DEFINED: 'No hay tarifa vigente para ese mes.',
  RATE_INVALID: 'El importe debe ser mayor que cero.',
  RATE_CHANGE_TOO_EARLY:
    'Ese mes ya se abrió y cobró sus cuotas; el cambio aplica desde un mes que todavía no se abre.',
  RATE_CHANGE_NOT_LATEST:
    'Ya hay un cambio programado después de ese mes: quítalo primero o elige un mes posterior.',
  RATE_CHANGE_NOT_FOUND: 'Ese cambio ya no existe.',
  RATE_CHANGE_FIRST: 'El primer valor de una tarifa no se puede quitar.',
  RATE_AGREEMENT_INVALID:
    'Escribe qué se acordó y la fecha de la asamblea, que no puede ser futura.',
  UNIT_STATUS_MONTH_OPENED:
    'Ese mes ya se abrió y cobró sus cuotas; el cambio debe empezar el mes siguiente.',
  // Books
  REPORTING_NOT_STARTED: 'Falta capturar el inicio de la contabilidad.',
  REPORTING_START_LOCKED:
    'El mes de inicio ya no se puede cambiar: ya hay meses abiertos o cerrados, o los libros empiezan con el historial.',
  MONTH_BEFORE_START: 'Ese mes es anterior al inicio de la contabilidad.',
  MONTH_NOT_STARTED: 'Ese mes todavía no empieza.',
  MONTH_NOT_OPENED: 'Ese mes no se ha abierto.',
  MONTH_CLOSED: 'Ese mes está cerrado; solo el superadmin puede reabrirlo.',
  MONTH_OUT_OF_ORDER: 'Los meses se abren en orden.',
  OWNER_NAME_TOO_LONG: 'El nombre es demasiado largo.',
  OPENING_CHARGE_NOT_BEFORE_START: 'Los adeudos iniciales son de meses anteriores al inicio.',
  OPENING_CHARGE_DUPLICATED: 'Ese mes y concepto están repetidos.',
  OPENING_CREDIT_INVALID: 'El adelanto no puede ser negativo.',
  OPENING_BALANCE_LOCKED:
    'El primer mes en vivo ya se cerró; reábrelo para cambiar la carga inicial.',
  OPENING_BALANCES_SET:
    'Ya hay adeudos o adelantos iniciales: vacíalos antes de cambiar el primer mes.',
  MONTH_IN_PROGRESS: 'El mes todavía no termina; se cierra a partir del día 1 siguiente.',
  MONTH_ALREADY_CLOSED: 'Ese mes ya estaba cerrado.',
  PREVIOUS_MONTH_OPEN: 'Los meses se cierran en orden: cierra primero el anterior.',
  MONTH_NOT_CLOSED: 'Ese mes no está cerrado.',
  REPORT_NOT_FOUND: 'Ese mes no se ha abierto.',
  RECEIPT_NOT_FOUND: 'Ese pago ya no existe, o no es un pago de depto con recibo.',
  TEMPORARY_DELEGATION_INVALID: 'Revisa los días: desde hoy, y el último no antes del primero.',
  TEMPORARY_DELEGATION_PAST_PERIOD: 'No puede pasar del último día de tu turno.',
  TEMPORARY_DELEGATION_EXISTS: 'Ya hay una solicitud o una cobertura en este turno.',
  TEMPORARY_DELEGATE_UNAVAILABLE:
    'Ese depto no puede cubrir: está inactivo o su dueño no puede entrar a la app.',
  TEMPORARY_DELEGATION_EXPIRED: 'La solicitud venció: pasaron 48 horas sin respuesta.',
  TEMPORARY_DELEGATION_ANSWERED: 'Esa solicitud ya se respondió o se retiró.',
  TEMPORARY_DELEGATION_OVER: 'Los días de esa solicitud ya pasaron.',
  TEMPORARY_DELEGATION_NOT_IN_FORCE: 'Esa cobertura ya terminó.',
  TEMPORARY_DELEGATION_NOT_YOURS: 'Esa solicitud no te toca a ti.',
  TEMPORARY_DELEGATION_STALE: 'Quien la pidió ya no lleva la administración.',
  TEMPORARY_DELEGATION_NOT_FOUND: 'Esa solicitud ya no existe.',
  RECEIPT_ALREADY_ISSUED: 'Este recibo ya está emitido tal como se lee ahora.',
  EXPORT_RANGE_INVALID: 'Elige de 1 a 120 meses, y que el último no sea anterior al primero.',
  DOCUMENT_TEXT_INVALID: 'Escribe el texto: hasta 50,000 caracteres.',
  DOCUMENT_REASON_INVALID: 'Escribe de dónde sale: hasta 300 caracteres.',
  DOCUMENT_PARAMETER_UNKNOWN:
    'El texto usa un importe que no existe: solo {{cuota}}, {{limpieza}}, {{basura}} o {{multa}}.',
  DOCUMENT_DATE_IN_FUTURE: 'La fecha no puede ser posterior a hoy.',
  INITIAL_VERSION_LOCKED: 'Ya hay una versión posterior: la transcripción ya no se corrige.',
  DOCUMENT_VERSION_NOT_FOUND: 'Esa versión no existe.',
  DOCUMENT_NOT_FOUND: 'Todavía no hay una versión de este documento.',
  REFORM_NOT_FOUND: 'Esa reforma no existe, o es un borrador de alguien más.',
  REFORM_NOT_OPEN: 'La reforma ya no está abierta a eso: puede que ya se haya decidido.',
  REFORM_NOT_YOURS: 'Solo quien propuso la reforma puede hacer eso.',
  REFORM_OUTDATED: 'Otra reforma se aprobó antes: actualiza esta a la versión vigente.',
  REFORM_TITLE_INVALID: 'Escribe un título de hasta 100 caracteres.',
  ALREADY_VOTED: 'Tu depto ya votó esta reforma. Un voto no se cambia.',
  OWNERS_VOTE: 'Solo votan los dueños, con la cuenta de su depto.',
  VOTE_UNIT_INACTIVE: 'Un depto inactivo no vota.',
  PARAMETER_VALUE_INVALID: 'Ese valor no se puede: revisa el importe, o el rango de la regla.',
  PARAMETER_MONTH_PAST: 'El cambio no puede aplicar desde un mes que ya pasó.',
  REFORM_APPLY_TOO_EARLY:
    'Se votó desde un mes más adelante: aplícalo desde ese mes o uno posterior.',
  RATE_CHANGE_VOTED: 'Ese cambio se aprobó por votación: se deshace desde su votación.',
  VOTING_RULE_INVALID: 'La mayoría va de 1 a 10 deptos, y el plazo de 1 a 60 días.',
  REPORT_RANGE_INVALID: 'Elige de 1 a 12 meses, y que el último no sea anterior al primero.',
  SUMMARY_RANGE_INVALID: 'Elige de 1 a 24 meses, y que el último no sea anterior al primero.',
  MOVEMENT_NOT_FOUND: 'Ese movimiento ya no existe.',
  ATTACHMENT_NOT_FOUND: 'Ese comprobante ya no está; quizá alguien lo quitó.',
  ATTACHMENTS_FULL: 'Ese movimiento ya tiene 5 comprobantes, el máximo.',
  FILE_EMPTY: 'El archivo está vacío.',
  FILE_TOO_LARGE: 'El archivo pesa más de 10 MB.',
  FILE_TYPE_UNSUPPORTED: 'Solo se aceptan fotos (JPG, PNG o WebP) y archivos PDF.',
  FILE_UNREADABLE: 'No se pudo leer esa foto. Tómala de nuevo o elige otra.',
  FILE_STORAGE_FULL: 'Ya no cabe otro archivo en la app. Avísale al superadmin.',
  MOVEMENT_REMOVED: 'Ese movimiento ya se había borrado.',
  MOVEMENT_DUPLICATED: 'Ese movimiento ya estaba registrado.',
  MOVEMENT_OUTSIDE_MONTH:
    'La fecha debe ser del mismo mes. Para moverlo, bórralo y captúralo en su mes.',
  MOVEMENT_AMOUNT_INVALID: 'El importe debe ser mayor que cero.',
  MOVEMENT_UNIT_REQUIRED: 'Elige el depto que pagó.',
  MOVEMENT_UNIT_NOT_ALLOWED: 'Este tipo de movimiento no lleva depto.',
  MOVEMENT_DESCRIPTION_REQUIRED: 'Describe el movimiento.',
  MOVEMENT_WEEK_REQUIRED: 'Elige la semana de basura que se paga.',
  MOVEMENT_WEEK_NOT_ALLOWED: 'Solo la basura lleva semana.',
  MOVEMENT_WEEK_INVALID: 'La semana se indica por su lunes.',
  GARBAGE_WEEK_PAID: 'Esa semana de basura ya está pagada.',
  CLEANING_VISIT_RECORDED: 'Uno de esos días ya tiene su visita de limpieza.',
  PAYLOAD_TOO_LARGE: 'El archivo es demasiado grande.',
  VALIDATION_FAILED: 'Hay datos que no son válidos. Revísalos e inténtalo de nuevo.',
  // The building's history
  BOOKS_ALREADY_STARTED:
    'Los libros ya empezaron: el historial solo se importa antes de empezar los libros.',
  MONTH_NOT_HISTORY: 'Ese mes no es del historial: sus renglones se capturan uno por uno.',
  REPORTING_START_INVALID: 'El inicio de los libros no es válido.',
  RATE_CHANGE_NOT_EARLIER: 'Las tarifas del historial deben ser anteriores a las vigentes.',
  HISTORY_FILE_INVALID:
    'El archivo tiene un error: revisa los meses y las fechas de sus renglones.',
  SHEET_DAY_INVALID: 'Ese día no existe en el mes.',
  SHEET_SOURCE_INVALID: 'Escribe de dónde sale la hoja.',
  SHEET_FIGURES_INVALID: 'Los ingresos, egresos y pagos no pueden ser negativos.',
  SHEET_LINES_DUPLICATED: 'Cada depto lleva un solo renglón por hoja.',
  SHEET_TEXT_TOO_LONG: 'Un texto es demasiado largo.',
  SHEET_DUPLICATED: 'Ese mes ya tiene una hoja que empieza ese día.',
  SHEET_NOT_FOUND: 'Esa hoja ya no existe.',
};

const GENERIC = 'Algo salió mal. Inténtalo de nuevo.';

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? (MESSAGES[error.code] ?? GENERIC) : GENERIC;
}
