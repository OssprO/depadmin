# Registro de decisiones de arquitectura (ADR)

Cada ADR documenta una decisión: el contexto, lo que se decidió y sus consecuencias. Un ADR aceptado no se edita; si la decisión cambia, se escribe uno nuevo que lo reemplace y se marca el anterior como _Reemplazado por ADR-XXXX_.

| ADR                                                 | Decisión                                                                                                                     | Estado               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [0001](0001-monorepo-pnpm.md)                       | Monorepo con pnpm workspaces                                                                                                 | Aceptado             |
| [0002](0002-arquitectura-hexagonal.md)              | Arquitectura hexagonal en el backend                                                                                         | Aceptado             |
| [0003](0003-prisma.md)                              | Prisma como capa de persistencia                                                                                             | Aceptado             |
| [0004](0004-contratos-zod.md)                       | Contratos compartidos con Zod                                                                                                | Aceptado             |
| [0005](0005-autenticacion.md)                       | JWT de acceso + refresh token rotativo en cookie                                                                             | Aceptado             |
| [0006](0006-stack-frontend.md)                      | React + TanStack Router/Query + shadcn (Base UI)                                                                             | Aceptado             |
| [0007](0007-pdf.md)                                 | PDF con @react-pdf/renderer                                                                                                  | Aceptado             |
| [0008](0008-pruebas.md)                             | Vitest + Testcontainers + Playwright                                                                                         | Aceptado             |
| [0009](0009-despliegue.md)                          | Docker Compose + Caddy en VPS                                                                                                | Reemplazado por 0026 |
| [0010](0010-convenciones-dominio.md)                | Dinero en centavos, código en inglés, base de caja                                                                           | Aceptado             |
| [0011](0011-nest12-esm-eslint.md)                   | NestJS 12 en ESM, ESLint como único linter                                                                                   | Aceptado             |
| [0012](0012-persistencia.md)                        | Convenciones de persistencia (Prisma 7)                                                                                      | Aceptado             |
| [0013](0013-identidad-y-sesion.md)                  | Identidad, sesión y autorización                                                                                             | Aceptado             |
| [0014](0014-bitacora.md)                            | Bitácora de auditoría en la capa de aplicación                                                                               | Aceptado             |
| [0015](0015-turnos-y-delegaciones.md)               | Turnos, delegaciones y comunicación entre módulos                                                                            | Aceptado             |
| [0016](0016-libro-del-mes.md)                       | Libro del mes, apertura de meses y cuentas                                                                                   | Aceptado             |
| [0017](0017-egresos-recurrentes.md)                 | Egresos recurrentes asistidos (basura y limpieza)                                                                            | Aceptado             |
| [0018](0018-cierre-e-historico.md)                  | Cierre de mes, histórico, dashboard y apertura automática                                                                    | Aceptado             |
| [0019](0019-reporte-pdf.md)                         | Reporte mensual en PDF                                                                                                       | Aceptado             |
| [0020](0020-carga-inicial-y-formato-del-reporte.md) | Carga inicial y reporte con el formato del edificio                                                                          | Aceptado             |
| [0021](0021-concurrencia.md)                        | Peticiones simultáneas: la base de datos tiene la última palabra                                                             | Aceptado             |
| [0022](0022-historial.md)                           | El historial del edificio, aparte de los libros                                                                              | Reemplazado por 0023 |
| [0023](0023-historial-en-los-libros.md)             | El historial del edificio, dentro de los libros                                                                              | Aceptado             |
| [0024](0024-captura-y-apariencia.md)                | Capturar como en el papel, y una apariencia que sigue al sistema                                                             | Aceptado             |
| [0025](0025-usuarios-de-solo-lectura.md)            | Usuarios de solo lectura, temporales y desactivados                                                                          | Aceptado             |
| [0026](0026-despliegue-con-nginx.md)                | Despliegue detrás del nginx del VPS                                                                                          | Aceptado             |
| [0027](0027-versiones.md)                           | Versiones semánticas a partir de los commits                                                                                 | Aceptado             |
| [0028](0028-guia-de-usuario.md)                     | Guía de usuario dentro de la app, con capturas generadas                                                                     | Aceptado             |
| [0029](0029-estabilidad.md)                         | Sesiones que aguantan una red mala, salud real y despliegue con vuelta atrás                                                 | Aceptado             |
| [0030](0030-operacion.md)                           | Respaldos cifrados fuera del VPS, avisos de fallas y errores del navegador                                                   | Aceptado             |
| [0031](0031-gobierno-y-tarifas.md)                  | El administrador en turno gobierna, el superadmin es auxiliar; tarifas desde la app                                          | Aceptado             |
| [0032](0032-recibos-y-folios.md)                    | Recibos con folio, estado de cuenta en PDF y exportación a CSV                                                               | Aceptado             |
| [0033](0033-correo-y-recuperacion.md)               | Correo propio, bandeja de salida y recuperación de contraseña                                                                | Aceptado             |
| [0034](0034-avisos.md)                              | Avisos del edificio en la app y por correo, con preferencias y salida firmada                                                | Aceptado             |
| [0035](0035-recordatorios.md)                       | Recordatorios automáticos de pago y del turno, en la app y por correo                                                        | Aceptado             |
| [0036](0036-comprobantes.md)                        | Archivos de la app: revisados por sus bytes, fotos sin metadatos, respaldados; comprobantes del libro                        | Aceptado             |
| [0037](0037-reglamento-y-ley-de-acuerdos.md)        | Reglamento interno y ley de acuerdos, con versiones; la inicial la transcribe el superadmin                                  | Aceptado             |
| [0038](0038-reformas-y-votaciones.md)               | Reformas por votación: 6 de 10 deptos, 15 días, voto público; la aprobada es la versión nueva                                | Aceptado             |
| [0039](0039-resumen-del-ano.md)                     | Resumen del año, con gráficas hechas a mano en SVG                                                                           | Aceptado             |
| [0040](0040-ciclo-de-turnos-y-calendario.md)        | El ciclo de turnos, el calendario de actividades y el PDF de turnos; todo calculado                                          | Aceptado             |
| [0041](0041-paletas-por-fecha.md)                   | Paletas de acento por fecha, de un catálogo incluido en la app; las programa el superadmin                                   | Aceptado             |
| [0042](0042-terminos-y-privacidad.md)               | Términos de uso y aviso de privacidad, con aceptación obligatoria en el servidor                                             | Aceptado             |
| [0043](0043-recibo-como-el-talonario.md)            | El recibo como el talonario (media carta horizontal, cantidad con letra, marca de agua) y la forma de pago                   | Aceptado             |
| [0044](0044-firma-de-los-recibos.md)                | Recibos firmados por la app (PAdES), emitidos por el administrador en turno y verificables por QR                            | Aceptado             |
| [0045](0045-delegacion-temporal.md)                 | Delegación temporal de la administración por días, aceptada por quien cubre; la política cuenta por día                      | Aceptado             |
| [0046](0046-inicio-con-widgets.md)                  | Inicio con widgets: una sola lectura (`GetDashboard`), cada widget por su cuenta y el orden de cada cuenta                   | Aceptado             |
| [0047](0047-sesiones-activas.md)                    | Sesiones activas en _Mi cuenta_: cada quien ve y cierra las suyas, y una sesión cerrada queda fuera al instante              | Aceptado             |
| [0048](0048-agenda-de-contactos.md)                 | La agenda de contactos: la leen los dueños y el superadmin, la edita el administrador en turno, sin teléfonos en la bitácora | Aceptado             |
| [0049](0049-contador-guardado.md)                   | El contador de efectivo suma la cuenta del administrador, compara con la caja y guarda el estado de cada dueño, sin bitácora | Aceptado             |
| [0050](0050-manuales.md)                            | Los manuales se imprimen desde el repositorio con Chromium; el de usuario sale de la guía de la app, organizada por rol      | Aceptado             |

Plantilla: copia cualquier ADR y conserva las secciones _Contexto_, _Decisión_ y _Consecuencias_.
