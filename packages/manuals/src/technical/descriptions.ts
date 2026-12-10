// What the technical manual says, in Spanish, about each thing it reads from the code. The
// code lists them (routes.ts, schema.ts, code.ts); this says what they are for. A spec checks
// that every route, module, table, variable and job has its line, and none is left over, so
// a route added to the code fails the tests until it is described here.

/** Each business module, by its folder under backend/src/modules/. */
export const MODULES: Readonly<Record<string, string>> = {
  appearance: 'Las paletas de acento por fecha, que programa el superadmin (ADR-0041).',
  audit:
    'La bitácora: el puerto `AUDIT_TRAIL` que usan todos los casos de uso al escribir, y su lectura (ADR-0014).',
  billing:
    'Los cargos de cada depto (cuotas y multas) y la asignación de los pagos, del más antiguo al más reciente.',
  cashbook:
    'El libro de cada mes: los movimientos, sus reglas por categoría y los comprobantes adjuntos.',
  contacts:
    'La agenda de los deptos y de los servicios del edificio; la edita el administrador en turno (ADR-0048).',
  dashboard:
    'El Inicio: una sola lectura con los widgets de cada cuenta (ADR-0046). Está en la cima del grafo y no escribe.',
  files:
    'El almacén de archivos: revisa los bytes, recodifica las fotos y purga lo que nadie usa (ADR-0036).',
  governance:
    'El reglamento interno y la ley de acuerdos con sus versiones, las reformas y las votaciones (ADR-0037 y ADR-0038).',
  history:
    'El historial en papel: la importación de los meses de antes de la app y sus hojas (ADR-0023).',
  identity:
    'Las cuentas, las sesiones, las contraseñas, los correos de cada quien y la gestión de usuarios (ADR-0013).',
  legal:
    'Los términos de uso y el aviso de privacidad: sus versiones y quién aceptó cada una (ADR-0042).',
  mail: 'La bandeja de salida transaccional y el envío por SMTP, con su límite diario (ADR-0033).',
  notices: 'Los avisos del edificio y quién los leyó (ADR-0034).',
  reminders: 'Los recordatorios por correo que salen cada mañana, uno por motivo (ADR-0035).',
  reports:
    'Los reportes: abrir y cerrar los meses, los saldos, los estados de cuenta, los recibos y todos los PDF.',
  settings:
    'Las tarifas (cuota, limpieza, basura y multa) y las reglas de las votaciones, con su historial.',
  shifts:
    'Los turnos: el calendario calculado, las delegaciones de la entrega y las coberturas temporales (ADR-0015 y ADR-0045).',
  tools: 'Las herramientas: el contador de efectivo y su estado guardado por dueño (ADR-0049).',
  units: 'Los 10 deptos, su propietario y sus periodos inactivos.',
};

/** Each table, by its Prisma model: the module that owns it and what it keeps. */
export const MODELS: Readonly<Record<string, { readonly module: string; readonly text: string }>> =
  {
    Unit: { module: 'units', text: 'Los 10 deptos, con el nombre de su propietario.' },
    UnitInactivePeriod: {
      module: 'units',
      text: 'Los meses en que un depto estuvo inactivo: sin cuota y sin turno.',
    },
    User: {
      module: 'identity',
      text: 'Las cuentas: el superadmin, un dueño por depto y las de solo lectura, con su vencimiento, su correo y los correos que eligió recibir.',
    },
    UserToken: {
      module: 'identity',
      text: 'Los enlaces de un solo uso que van por correo (confirmar un correo, recuperar la contraseña); solo se guarda su SHA-256.',
    },
    RefreshToken: {
      module: 'identity',
      text: 'Cada eslabón de la rotación de una sesión; solo se guarda su SHA-256.',
    },
    UserSession: {
      module: 'identity',
      text: 'Cada sesión abierta: cuándo empezó y el navegador y sistema del dispositivo, nunca la IP (ADR-0047).',
    },
    ShiftDelegation: {
      module: 'shifts',
      text: 'Quién cubre los meses de un turno que su depto no toma o que está inactivo, con su motivo.',
    },
    TemporaryDelegation: {
      module: 'shifts',
      text: 'Las coberturas temporales por días: quién cubre, desde y hasta cuándo, y cómo terminó.',
    },
    RateChange: {
      module: 'settings',
      text: 'Los cambios de cada tarifa, desde el mes en que aplican; solo se agregan después del último.',
    },
    VotingRuleChange: {
      module: 'settings',
      text: 'Los cambios de las reglas de las votaciones (mayoría y plazo), como las tarifas.',
    },
    ReportingStart: {
      module: 'reports',
      text: 'Una sola fila: el primer mes de los libros, el efectivo con que empezó y el mes en que la app entró en vivo.',
    },
    MonthlyReport: {
      module: 'reports',
      text: 'Un mes existe al abrirse; al cerrarse guarda la foto de sus saldos.',
    },
    CashMovement: {
      module: 'cashbook',
      text: 'Cada renglón del libro: pagos de depto, otros ingresos, basura, limpieza y otros egresos. El folio de un pago lo pone un trigger.',
    },
    MovementAttachment: {
      module: 'cashbook',
      text: 'Los comprobantes de un movimiento: qué archivo es de qué renglón.',
    },
    ReceiptIssue: {
      module: 'reports',
      text: 'Cada emisión de un recibo, con la huella de lo que el pago registraba; solo se agregan filas (ADR-0044).',
    },
    Charge: {
      module: 'billing',
      text: 'Los cargos de cada depto por mes y tipo: la cuota y las multas.',
    },
    OpeningCredit: {
      module: 'billing',
      text: 'El adelanto que tenía un depto cuando empezaron los libros.',
    },
    AuditLog: {
      module: 'audit',
      text: 'La bitácora: quién, cuándo y qué valores cambió. Un trigger y los permisos de la base impiden editarla o borrarla.',
    },
    PaperSheet: {
      module: 'history',
      text: 'Las hojas de papel de los meses del historial: sus cifras, sus alertas y una línea por depto.',
    },
    EmailOutbox: {
      module: 'mail',
      text: 'La bandeja de salida: cada correo por enviar, con sus intentos y para cuándo debe salir.',
    },
    Notice: {
      module: 'notices',
      text: 'Los avisos publicados, con su vigencia y si se retiraron.',
    },
    NoticeRead: { module: 'notices', text: 'Qué cuenta leyó qué aviso.' },
    ReminderSent: {
      module: 'reminders',
      text: 'Cada recordatorio enviado, para que salga una sola vez: su motivo, su mes y a quién.',
    },
    StoredFile: {
      module: 'files',
      text: 'Los archivos guardados: su tipo, su tamaño, cuándo se registraron y cuándo se descartaron.',
    },
    DocumentVersion: {
      module: 'governance',
      text: 'Cada versión del reglamento interno y de la ley de acuerdos, con su texto y desde cuándo rige.',
    },
    Reform: {
      module: 'governance',
      text: 'Las reformas: un texto nuevo o el cambio de un parámetro, su estado y su votación.',
    },
    ReformVote: {
      module: 'governance',
      text: 'El voto de cada depto en cada reforma; es público.',
    },
    PaletteSchedule: {
      module: 'appearance',
      text: 'Las paletas programadas por fechas; una restricción de exclusión impide dos el mismo día.',
    },
    LegalDocumentVersion: {
      module: 'legal',
      text: 'Las versiones publicadas de los términos de uso y del aviso de privacidad.',
    },
    LegalAcceptance: {
      module: 'legal',
      text: 'Quién aceptó qué versión y cuándo; solo se agregan filas.',
    },
    JobRun: {
      module: 'dashboard',
      text: 'La última corrida de cada trabajo programado, para el Inicio del superadmin.',
    },
    BackupRun: {
      module: 'dashboard',
      text: 'Cada respaldo terminado; lo escribe `infra/backup.sh` cuando restic ya tiene la copia.',
    },
    UnitContact: {
      module: 'contacts',
      text: 'Los contactos de cada depto: nombre, teléfono, correo y una nota.',
    },
    BuildingService: {
      module: 'contacts',
      text: 'Los servicios del edificio: quién los da, su teléfono y sus notas.',
    },
    CashCount: {
      module: 'tools',
      text: 'El último conteo guardado de cada dueño, privado; no va a la bitácora.',
    },
  };

/** Each environment variable of backend/src/platform/config/env.ts. */
export const ENV: Readonly<Record<string, string>> = {
  NODE_ENV: 'El entorno: development, test o production.',
  PORT: 'El puerto donde escucha la API.',
  LOG_LEVEL: 'Cuánto escribe el log, de silent a trace.',
  APP_VERSION:
    'La versión que muestra «Estado del sistema»; la pone el workflow Deploy, y es «dev» en desarrollo.',
  DATABASE_URL: 'La conexión a PostgreSQL. Obligatoria.',
  JWT_SECRET:
    'Firma los tokens de acceso y las ligas para dejar de recibir correos. Obligatoria, de al menos 32 caracteres; es secreta.',
  LOGIN_ATTEMPTS_PER_MINUTE:
    'Intentos de inicio de sesión por minuto para cada IP y usuario; también el límite de las rutas de recuperación.',
  JOBS_ENABLED: 'Prende los trabajos programados; las pruebas los apagan.',
  HEALTHCHECKS_PING_URL:
    'La dirección de healthchecks.io a la que cada trabajo reporta cómo le fue; vacía no reporta nada.',
  SMTP_HOST:
    'El servidor de correo (Resend en producción, Mailpit en desarrollo). Vacío no envía nada y esconde «¿Olvidaste tu contraseña?».',
  SMTP_PORT: '465 es TLS desde el inicio; otro puerto sube a TLS con STARTTLS.',
  SMTP_USER: 'El usuario del servidor de correo; el de Resend es «resend».',
  SMTP_PASSWORD: 'La llave de Resend. Es secreta: solo va en el `.env` del VPS.',
  EMAIL_FROM: 'De quién llegan los correos, como lo ven quienes los reciben.',
  APP_URL: 'La dirección pública de la app, a la que llevan los enlaces de los correos.',
  EMAIL_DAILY_LIMIT:
    'Los correos que pueden salir en 24 horas, debajo del límite gratuito de Resend.',
  FILES_DIR: 'Dónde se guardan los archivos subidos: un volumen propio en producción.',
  FILES_MAX_TOTAL_MB:
    'Lo más que pueden sumar los archivos guardados, en MB, para no llenar el disco.',
  RECEIPT_SIGNING_KEY:
    'La llave privada con que la app firma los recibos. Es secreta; vacía deja los recibos sin firma.',
  RECEIPT_SIGNING_CERT: 'El certificado X.509 de esa llave.',
  RECEIPT_TSA_URL: 'La autoridad de sellado de tiempo de las firmas; solo recibe una huella.',
  TRUST_PROXY:
    'Los proxies delante de la API, para saber la IP real del cliente que cuenta el límite del inicio de sesión.',
};

/** Each scheduled job, by its cron name. */
export const JOBS: Readonly<Record<string, string>> = {
  'open-current-month':
    'Abre el mes si nadie lo hizo, y antes los meses anteriores sin abrir; abrir carga las cuotas.',
  'close-reforms': 'Cierra las votaciones cuyo plazo terminó: aprobadas o rechazadas.',
  'send-reminders':
    'Envía los recordatorios del día: lo que debe cada depto el día 1, la entrega del turno y los meses por cerrar.',
  'deliver-emails': 'Reintenta los correos que siguen en la bandeja de salida.',
  'purge-expired-sessions': 'Borra las sesiones y los enlaces vencidos.',
  'purge-files':
    'Borra los archivos que no se registraron en un día y los descartados hace más de 30.',
};

/** Each route, by «METHOD /api/path». Who may call it, when it is not everyone signed in. */
export const ROUTES: Readonly<Record<string, string>> = {
  // identity: the session
  'POST /api/auth/login':
    'Inicia sesión con usuario y contraseña; devuelve el token de acceso y deja el de renovación en una cookie httpOnly.',
  'POST /api/auth/refresh':
    'Renueva el token de acceso con la cookie de renovación, que rota; la SPA la llama al cargar y cuando el token vence.',
  'POST /api/auth/logout':
    'Cierra la sesión de este dispositivo; funciona aunque el token ya haya vencido.',
  'GET /api/auth/me':
    'La cuenta con sesión: su rol, su depto y si debe cambiar la contraseña o aceptar los términos.',
  'POST /api/auth/password':
    'Cambia la contraseña: la temporal primero, o la propia; cierra las demás sesiones.',
  'GET /api/auth/password-recovery':
    'Si el inicio de sesión ofrece «¿Olvidaste tu contraseña?»: solo con un proveedor de correo.',
  'POST /api/auth/password-recovery':
    'Pide un enlace de recuperación; responde siempre igual, haya salido el correo o no, para no revelar si el usuario existe.',
  'POST /api/auth/password-recovery/check': 'Revisa que un enlace de recuperación siga sirviendo.',
  'POST /api/auth/password-recovery/complete':
    'Elige la contraseña nueva con el enlace; cierra todas las sesiones de la cuenta.',
  // identity: the account
  'GET /api/account/email':
    'El correo de la cuenta, el que espera confirmación y los correos opcionales que recibe.',
  'PUT /api/account/email': 'Guarda un correo nuevo y le envía el enlace para confirmarlo.',
  'DELETE /api/account/email': 'Quita el correo de la cuenta.',
  'POST /api/account/email/confirm':
    'Confirma el correo con el enlace; necesita una sesión de la misma cuenta.',
  'PUT /api/account/email/topics/:topic': 'Prende o apaga un tipo de correo opcional.',
  'GET /api/account/sessions': 'Las sesiones abiertas de la cuenta, nunca las de otra.',
  'DELETE /api/account/sessions/:id': 'Cierra una sesión de la cuenta; queda en la bitácora.',
  'POST /api/account/sessions/close-others':
    'Cierra todas las sesiones de la cuenta menos la actual.',
  'POST /api/email/unsubscribe/:token':
    'El enlace al pie de un correo opcional: deja de enviar ese tipo, sin sesión. Lo firma un HMAC.',
  // identity: users
  'GET /api/users': 'Todas las cuentas y su estado. Solo el superadmin.',
  'POST /api/users':
    'Crea una cuenta de solo lectura y devuelve su contraseña temporal una sola vez. Solo el superadmin.',
  'PUT /api/users/:id/access':
    'Cambia el depto y el vencimiento de una cuenta. Solo el superadmin.',
  'PUT /api/users/:id/email': 'Captura o quita el correo de una cuenta. Solo el superadmin.',
  'POST /api/users/:id/disable': 'Desactiva una cuenta y cierra sus sesiones. Solo el superadmin.',
  'POST /api/users/:id/enable': 'Reactiva una cuenta. Solo el superadmin.',
  'POST /api/users/:id/password-reset':
    'Genera una contraseña temporal y cierra las sesiones de la cuenta. Solo el superadmin.',
  // legal
  'GET /api/legal/documents/:document':
    'Los términos de uso o el aviso de privacidad vigentes, y sus versiones.',
  'GET /api/legal/documents/:document/versions/:number': 'Una versión anterior de esos documentos.',
  'POST /api/legal/documents/:document/versions':
    'Publica una versión nueva; desde ese momento todas las demás cuentas deben aceptarla. Solo el superadmin.',
  'GET /api/legal/acceptance': 'Lo que la cuenta tiene que aceptar antes de usar lo demás.',
  'POST /api/legal/acceptance':
    '«Acepto»: registra la aceptación de esas versiones, en la bitácora.',
  'GET /api/legal/acceptances': 'Qué versión aceptó cada cuenta. Solo el superadmin.',
  // units and settings
  'GET /api/units': 'Los deptos, su propietario y sus periodos inactivos.',
  'PUT /api/units/:number/owner': 'Cambia el nombre del propietario. Solo el superadmin.',
  'POST /api/units/:number/status':
    'Marca un depto inactivo o lo reactiva desde un mes. Solo el superadmin.',
  'GET /api/rates': 'Las tarifas vigentes y su historial, con los cambios programados.',
  'DELETE /api/rates/changes/:rate/:from':
    'Quita un cambio de tarifa acordado en asamblea antes de la fase 27b, mientras su mes no se abra.',
  'GET /api/voting-rules': 'La mayoría y el plazo de las votaciones, con su historial.',
  // shifts
  'GET /api/shifts/current':
    'El turno actual y el siguiente: quién administra y qué puede hacer quien pregunta.',
  'GET /api/shifts/calendar': 'Los turnos de un rango de meses, con sus delegaciones y multas.',
  'POST /api/shifts/delegations':
    'Registra quién cubre un turno: el depto saliente en su entrega, o el superadmin.',
  'POST /api/shifts/delegations/:id/cancel':
    'Cancela una delegación mientras sus meses sigan abiertos.',
  'GET /api/shifts/temporary-delegation':
    'La cobertura temporal del periodo actual y lo que puede hacer quien pregunta.',
  'POST /api/shifts/temporary-delegations':
    'El administrador en turno pide a otro dueño que lo cubra unos días.',
  'POST /api/shifts/temporary-delegations/:id/:step':
    'Un paso de la cobertura: aceptarla o rechazarla, retirar la solicitud, o terminarla antes.',
  // cashbook
  'POST /api/movements': 'Agrega un renglón al libro, con las reglas de su categoría.',
  'PUT /api/movements/:id': 'Corrige un renglón mientras su mes siga abierto.',
  'DELETE /api/movements/:id':
    'Borra un renglón (lo marca como borrado) mientras su mes siga abierto.',
  'POST /api/movements/cleaning-visits':
    'Registra varias visitas de limpieza a la vez: todas o ninguna.',
  'POST /api/movements/:id/attachments': 'Sube un comprobante a un renglón.',
  'GET /api/movements/:id/attachments/:fileId':
    'Descarga un comprobante, en un sandbox y sin que el navegador adivine su tipo.',
  'DELETE /api/movements/:id/attachments/:fileId': 'Quita un comprobante de un renglón.',
  // reports
  'GET /api/reporting-start':
    'El inicio de la contabilidad: el primer mes y el efectivo con que empezó.',
  'PUT /api/reporting-start': 'Captura o corrige el inicio de la contabilidad. Solo el superadmin.',
  'GET /api/opening-balances': 'La carga inicial: lo que debía o había adelantado cada depto.',
  'PUT /api/opening-balances/:unit': 'Captura la carga inicial de un depto. Solo el superadmin.',
  'GET /api/months':
    'Todos los meses abiertos, del más reciente al más antiguo, con su saldo y estado.',
  'GET /api/months/:month':
    'El reporte de un mes: saldos, movimientos, basura pendiente, cuentas y lo que quien pregunta puede hacer.',
  'POST /api/months/:month/open': 'Abre un mes y carga sus cuotas.',
  'POST /api/months/:month/close': 'Cierra un mes que ya terminó, y guarda la foto de sus saldos.',
  'POST /api/months/:month/reopen': 'Reabre un mes cerrado. Solo el superadmin.',
  'GET /api/months/:month/report.pdf':
    'El reporte del mes en PDF: fijo una vez cerrado, borrador mientras sigue abierto.',
  'GET /api/report.pdf': 'Los reportes de varios meses en un solo PDF.',
  'GET /api/summary':
    'El resumen de un año o de hasta 24 meses: cifras, tipos, gastos, cuotas y atrasos.',
  'GET /api/summary.pdf': 'Ese resumen en PDF.',
  'GET /api/activity-calendar': 'Un mes día por día: turnos, entregas, cierres, basura y limpieza.',
  'GET /api/shifts.pdf': 'El calendario de turnos de un rango, en PDF.',
  'GET /api/accounts': 'El adeudo y el adelanto de cada depto.',
  'GET /api/accounts/:unit': 'El estado de cuenta de un depto: sus cargos y sus pagos.',
  'GET /api/accounts/:unit/statement.pdf': 'El estado de cuenta en PDF, hoy o al cierre de un mes.',
  'GET /api/movements/:id/receipt.pdf': 'El recibo de un pago, firmado por la app.',
  'POST /api/movements/:id/receipt/issue':
    'Emite el recibo de un pago, con su huella; solo el administrador en turno, nunca el superadmin.',
  'GET /api/movements.csv': 'Los movimientos de un rango de meses, en CSV.',
  'GET /api/receipts/verify':
    'Lo que abre el código QR de un recibo: si el folio y la huella coinciden con uno emitido, sin decir de quién es.',
  // governance
  'GET /api/documents/:kind':
    'El reglamento interno o la ley de acuerdos vigentes, y sus versiones.',
  'GET /api/documents/:kind/versions/:number': 'Una versión anterior de un documento.',
  'PUT /api/documents/:kind/initial':
    'Captura la versión inicial, o la corrige mientras sea la única. Solo el superadmin.',
  'GET /api/documents/:kind/document.pdf': 'La versión vigente en PDF.',
  'GET /api/documents/:kind/reforms': 'Las reformas de un documento.',
  'POST /api/documents/:kind/reforms': 'El administrador en turno crea el borrador de una reforma.',
  'GET /api/parameters/reforms':
    'Las reformas de los parámetros (tarifas y reglas de las votaciones).',
  'POST /api/parameters/reforms':
    'El administrador en turno propone el cambio de un parámetro, desde un mes.',
  'GET /api/reforms/pending': 'Las reformas que el depto de quien pregunta no ha votado.',
  'GET /api/reforms/to-apply': 'Los cambios de parámetros aprobados que falta aplicar.',
  'GET /api/reforms/:id': 'Una reforma con sus votos; un borrador, solo para quien lo propuso.',
  'PUT /api/reforms/:id': 'Edita un borrador.',
  'POST /api/reforms/:id/publish':
    'Publica un borrador y abre la votación; avisa por correo a los dueños.',
  'POST /api/reforms/:id/votes':
    'El voto del depto de quien pregunta, a favor o en contra; no se cambia.',
  'POST /api/reforms/:id/withdraw': 'Retira una reforma.',
  'POST /api/reforms/:id/update':
    'Vuelve a borrador una reforma desactualizada, sobre la versión vigente, y borra sus votos.',
  'POST /api/reforms/:id/apply':
    'Aplica un cambio de parámetro aprobado desde un mes que no se ha abierto. Solo el administrador en turno.',
  'POST /api/reforms/:id/unapply': 'Deshace esa aplicación mientras el mes no se abra.',
  // history
  'GET /api/history': 'El historial en papel: sus meses y cómo cuadran con sus hojas.',
  'POST /api/history/preview':
    'Revisa el archivo del historial y lo resume, sin guardar nada. Solo el superadmin.',
  'POST /api/history': 'Importa el historial y empieza los libros con él. Solo el superadmin.',
  'GET /api/history/months/:month':
    'La hoja de papel de un mes del historial, comparada con su libro.',
  'POST /api/history/sheets': 'Agrega la hoja de papel de un mes. Solo el superadmin.',
  'PUT /api/history/sheets/:id': 'Corrige una hoja de papel. Solo el superadmin.',
  'DELETE /api/history/sheets/:id':
    'Borra una hoja de papel; sus movimientos se quedan. Solo el superadmin.',
  // notices
  'GET /api/notices':
    'Los avisos, cuántos le faltan por leer a quien pregunta y si puede publicar.',
  'POST /api/notices':
    'Publica un aviso y lo envía por correo. El administrador en turno o el superadmin.',
  'POST /api/notices/read': 'Marca como leídos los avisos que vio quien pregunta.',
  'DELETE /api/notices/:id': 'Retira un aviso. El administrador en turno o el superadmin.',
  // contacts
  'GET /api/contacts':
    'La agenda: los contactos de cada depto y los servicios. Nunca para las cuentas de solo lectura.',
  'POST /api/contacts/units': 'Agrega el contacto de un depto. Solo el administrador en turno.',
  'PUT /api/contacts/units/:id': 'Corrige el contacto de un depto. Solo el administrador en turno.',
  'DELETE /api/contacts/units/:id':
    'Quita el contacto de un depto. Solo el administrador en turno.',
  'POST /api/contacts/services': 'Agrega un servicio. Solo el administrador en turno.',
  'PUT /api/contacts/services/:id': 'Corrige un servicio. Solo el administrador en turno.',
  'DELETE /api/contacts/services/:id': 'Quita un servicio. Solo el administrador en turno.',
  // the rest
  'GET /api/audit-log': 'La bitácora, por páginas, con filtros por tipo y por cuenta.',
  'GET /api/dashboard': 'Los widgets del Inicio de quien pregunta, en una sola lectura.',
  'GET /api/appearance/palette': 'La paleta de hoy, para todas las pantallas.',
  'GET /api/appearance/palettes': 'Las paletas programadas. Solo el superadmin.',
  'POST /api/appearance/palettes': 'Programa una paleta para unas fechas. Solo el superadmin.',
  'DELETE /api/appearance/palettes/:id': 'Quita una paleta programada. Solo el superadmin.',
  'GET /api/tools/cash-count': 'El conteo de caja guardado de quien pregunta.',
  'PUT /api/tools/cash-count': 'Guarda el conteo de caja de quien pregunta. Solo los dueños.',
  'DELETE /api/tools/cash-count': 'Borra el conteo guardado de quien pregunta.',
  'POST /api/client-errors': 'Recibe los errores del navegador para el log de la API.',
  'GET /api/health': 'Si el proceso está vivo; lo usa el healthcheck de Docker.',
  'GET /api/health/ready': 'Si además responde la base de datos; la vigila UptimeRobot.',
};
