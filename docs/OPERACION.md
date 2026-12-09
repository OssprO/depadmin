# Operación: qué hacer cuando algo pasa

Este documento es para el día en que algo falla: un correo de aviso, la app que no abre, o datos que hay que recuperar. También es la entrega para quien un día ayude al superadmin o lo reemplace. Cómo se instaló todo está en [`DESPLIEGUE.md`](DESPLIEGUE.md); por qué, en el [ADR-0030](adr/0030-operacion.md).

**Convenciones:** igual que en `DESPLIEGUE.md`. Los comandos **(como deploy)** se corren en el VPS con `sudo -iu deploy`, dentro de `/opt/depadmin`. **Los respaldos y las restauraciones, siempre como `deploy`, nunca con `sudo` ni desde el crontab de root:** un archivo de root en `/var/backups/depadmin` detiene el siguiente respaldo y el siguiente despliegue (`DESPLIEGUE.md` §9).

---

## 1. Las cuentas y dónde está cada secreto

Aquí no va ningún secreto, solo dónde vive cada uno. **El gestor de contraseñas del superadmin tiene una copia de todos.** Sin la contraseña de `restic` no se puede restaurar ningún respaldo de B2.

| Qué                                    | Para qué                                                   | Dónde vive el secreto                                                                                             |
| -------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| VPS (usuario propio y `deploy`)        | Corre la app                                               | La llave SSH en la computadora del superadmin; la de `deploy`, en los secretos de GitHub                          |
| `/opt/depadmin/.env`                   | Contraseñas de la base, `JWT_SECRET`, `restic`, B2, Resend | En el VPS (`chmod 600`) y en el gestor de contraseñas                                                             |
| La llave de los recibos                | Firma los recibos en PDF (ADR-0044)                        | En el `.env` (`RECEIPT_SIGNING_KEY`, `RECEIPT_SIGNING_CERT`) y en el gestor de contraseñas. Sección 8             |
| GitHub (repositorio `OssprO/depadmin`) | El código, CI, los despliegues y las versiones             | Cuenta del superadmin. _Settings → Secrets_: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` |
| Backblaze B2                           | La copia cifrada de los respaldos fuera del VPS            | Cuenta del superadmin. La llave `depadmin-restic` está en el `.env` (`B2_KEY_ID`, `B2_APPLICATION_KEY`)           |
| healthchecks.io                        | Avisa si un respaldo o un job falla o no llega             | Cuenta del superadmin. La URL con la llave está en el `.env` (`HEALTHCHECKS_PING_URL`)                            |
| UptimeRobot                            | Avisa si la app deja de responder                          | Cuenta del superadmin                                                                                             |
| Resend                                 | Manda los correos de la app (ADR-0033)                     | Cuenta del superadmin. La llave `depadmin-vps` está en el `.env` (`SMTP_PASSWORD`)                                |
| Namecheap                              | El dominio `osspro.site` y su DNS                          | Cuenta del superadmin                                                                                             |
| Usuario superadmin de la app           | Reabrir meses, usuarios, contraseñas                       | El superadmin                                                                                                     |

---

## 2. Llegó un correo de aviso

Antes de que llegue un correo, la tarjeta «Sistema», en el Inicio del superadmin (fase 41, ADR-0046), muestra:

- **Versión:** la que corre.
- **Último respaldo con copia en B2:** `backup.sh` lo anota en la tabla `backup_run`. Pasadas 26 horas, la tarjeta lo marca. El de antes del último deploy aparece aparte.
- **Trabajos programados:** los que fallaron en su última corrida o no han corrido a tiempo, desde la tabla `job_run`.
- **Correos:** los que esperan en la cola, y los fallidos y vencidos de los últimos 7 días.
- **Cuentas por vencer:** las temporales que vencen en las próximas 2 semanas.

Es lo mismo que vigila healthchecks.io, visto desde la app. Si `backup.sh` dice `backup: could not write it down in the database`, el respaldo sí se hizo. Solo faltó anotarlo, lo que es normal en el respaldo local del primer deploy con la fase 41, que corre antes de crear la tabla.

| Aviso                                     | Qué significa y qué hacer                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UptimeRobot: la app está caída            | Nadie puede entrar. Sigue la sección 3                                                                                                                                                                                                                                                                                                                                                          |
| healthchecks.io: `backup` falló           | El correo dice en qué paso (`failed at: …`). Si fue al copiar a B2, la copia del VPS sí está: revisa la cuenta y las llaves de B2 (abajo) y corre `./backup.sh` a mano **(como deploy)**. Si fue al sacar la copia, la base tiene un problema: sigue la sección 3. Si dice `files in … that are not deploy's`, algo corrió como root: como root, `chown -R deploy:deploy /var/backups/depadmin` |
| healthchecks.io: `backup` no llegó        | El cron no corrió o el VPS estuvo apagado a las 3:30. Revisa `crontab -l` y `tail /var/backups/depadmin/backup.log`, y corre `./backup.sh` a mano                                                                                                                                                                                                                                               |
| healthchecks.io: `open-current-month`     | El job no abrió el mes. Entra como superadmin y abre el mes desde el libro; luego busca la causa en `docker compose logs --since 24h api`. Si el aviso es que **no llegó**, la API no estuvo arriba a las 00:05: sigue la sección 3                                                                                                                                                             |
| healthchecks.io: `purge-expired-sessions` | Las sesiones vencidas no se borraron. No es urgente: el job lo intenta cada noche. Revisa `docker compose logs api`                                                                                                                                                                                                                                                                             |
| healthchecks.io: `restore-test`           | Pasaron 90 días sin probar la restauración. Corre `./restore-test.sh` **(como deploy)**                                                                                                                                                                                                                                                                                                         |
| healthchecks.io: `deliver-emails`         | Un correo no salió, o el límite de 90 al día detuvo alguno. Sigue «Los correos de la app», abajo                                                                                                                                                                                                                                                                                                |
| healthchecks.io: `send-reminders`         | Los recordatorios del día no se calcularon o no se encolaron. No es urgente: el job corre cada mañana a las 9:00 y cada recordatorio vale varios días (ADR-0035). Revisa `docker compose logs --since 24h api`                                                                                                                                                                                  |
| healthchecks.io: `purge-files`            | No se borraron del disco los archivos quitados hace un mes. No es urgente: el job lo intenta cada noche a las 4:15. Revisa `docker compose logs --since 24h api` y el espacio libre con `df -h`                                                                                                                                                                                                 |

### Los correos de la app

Cada correo espera en la tabla `email_outbox` hasta que Resend lo toma (ADR-0033). Si falla, se reintenta solo, con esperas cada vez más largas. Un enlace vencido nunca se manda. **(como deploy)**, para ver qué pasó en el último día, sin mostrar destinatarios:

```bash
docker compose exec db psql -U depadmin -d depadmin -c \
  "SELECT kind, status, attempts, last_error, created_at FROM email_outbox
   WHERE created_at > now() - interval '1 day' ORDER BY created_at DESC;"
```

- **`last_error` dice `EAUTH`:** Resend rechazó la llave. Revisa `SMTP_PASSWORD` en el `.env` y que la llave siga viva en Resend (**API Keys**). Corre `docker compose up -d api`. Los correos que esperaban salen solos.
- **`last_error` habla de la conexión (`ETIMEDOUT`, `ECONNECTION`):** Resend o la red del VPS fallaron un momento. Se reintenta solo; si dura horas, revisa [status.resend.com](https://status.resend.com).
- **`FAILED` con `EENVELOPE`:** Resend rechazó esa dirección. Pídele al vecino que revise su correo en _Mi cuenta_.
- **El límite del día:** se mandaron 90 correos en 24 horas. Los demás salen cuando se libera cupo; la recuperación de contraseñas va primero. Si pasa seguido, sube `EMAIL_DAILY_LIMIT` en el `.env` sin pasar de 100, el tope del plan gratis.
- **Un correo que nunca llegó al vecino aunque diga `SENT`:** Resend lo entregó. Busca en **Emails** de Resend si rebotó, y pide al vecino revisar su carpeta de spam.

### Las llaves de B2

Si B2 rechaza la llave (`Signature validation failed`, `Access Denied`, `403`), revisa en este orden **(como deploy)**. Ningún comando muestra el secreto.

1. **¿Está completa en el `.env`?**

   ```bash
   for v in B2_KEY_ID B2_APPLICATION_KEY; do
     val="$(sed -n "s/^$v=//p" .env | tail -n 1)"
     printf '%s: %s caracteres, empieza con %s' "$v" "${#val}" "${val:0:4}"
     [[ "$val" =~ [[:space:]\"\'] ]] && printf '  ⚠ tiene espacios, comillas o un fin de línea de Windows'
     echo
   done
   grep -cE '^B2_(KEY_ID|APPLICATION_KEY)=' .env    # 2: sin líneas repetidas
   ```

   El `keyID` tiene 25 caracteres (el de producción empieza con `005`); el `applicationKey`, 31 y empieza con `K00`. Si `keyID` empieza con `K`, están al revés. «Signature validation failed» es casi siempre un `applicationKey` cortado: B2 reconoce el `keyID` y la firma no coincide. Pasó al configurarlo: se pegó con 14 caracteres.

2. **¿La acepta Backblaze?** Sin `restic` de por medio:

   ```bash
   printf 'user = "%s:%s"\n' \
     "$(sed -n 's/^B2_KEY_ID=//p' .env | tail -n 1)" \
     "$(sed -n 's/^B2_APPLICATION_KEY=//p' .env | tail -n 1)" |
     curl -s -K - -o /dev/null -w '%{http_code}\n' https://api.backblazeb2.com/b2api/v3/b2_authorize_account
   ```

   `200` es que sí; el problema está en `RESTIC_REMOTE_REPOSITORY` (el endpoint o el bucket). `401` es que no: corrige el `applicationKey` desde el gestor de contraseñas, o, si ahí tampoco está completo, crea otra llave en **Application Keys** (solo ese bucket, _Read and Write_), borra la vieja y pon la nueva en el `.env`.

3. **Vuelve a intentar:** `./backup.sh init` si fue al configurar (crea solo el repositorio que falta), o `./backup.sh` si fue un respaldo.

---

## 3. La app no abre

Ve en orden, y para en cuanto encuentres la causa. Los comandos son **(como deploy)**.

1. **¿Es la app o el VPS?** `curl -s https://depadmin.osspro.site/api/health/ready`. Si no responde nada, entra al VPS por SSH. Si tampoco puedes, el VPS está caído: revísalo en el panel del proveedor.
2. **¿Están arriba los contenedores?** `docker compose ps`. Si alguno no está `healthy`, `docker compose up -d --wait` y luego `docker compose logs --tail 100 api` (o `db`, `web`).
3. **¿Hay disco?** `df -h /`. Si está lleno, `docker system df` y `docker image prune -a`.
4. **¿Fue un despliegue?** Si empezó justo después de uno, vuelve a la versión anterior: `./deploy.sh 1.0.2`, con el número anterior de **GitHub → Releases**.
5. **¿Responde la base?** `docker compose exec db pg_isready -U depadmin`. Si no, `docker compose logs --tail 100 db`. Si los datos se dañaron, sigue la sección 4.
6. **¿Es solo un celular?** Revisa los errores que mandan los navegadores: `docker compose logs --since 24h api | grep BrowserError`.

---

## 4. Restaurar un respaldo

Solo si los datos se perdieron o se dañaron. Para comprobar que los respaldos sirven, basta el simulacro (4.1), que no toca la base de la app.

### 4.1 El simulacro, cada tres meses

`restore-test.sh` baja de B2 la última copia de la base, la restaura en una base aparte (`prueba_restauracion`), cuenta sus filas, restaura los archivos subidos y compara cada uno con su SHA-256. Al final borra la base y los archivos de prueba. La app sigue funcionando mientras corre.

1. Entra al VPS. Si entras como root: `sudo -iu deploy`.
2. `cd /opt/depadmin && ./restore-test.sh`
3. Debe terminar con una línea así:

   ```
   2026-12-08T22:47:17-06:00 restore-test: OK (snapshot 75946b15 del 2026-12-09 04:46:58 UTC, movimientos 412, usuarios 14, bitácora 2310, archivos 3, 41 s)
   ```

   El snapshot es el de B2, así que su ID no coincide con el del VPS: `restic copy` le da otro. La hora es la del respaldo, en UTC.

4. Anota la fecha, el snapshot, las cifras y el tiempo en la tabla de abajo. Si falló, la salida dice en qué paso (`failed at: …`), y healthchecks.io manda el mismo aviso.

| Fecha                   | Snapshot (B2)                                                          | Movimientos | Usuarios | Bitácora | Archivos | Tiempo | Quién                                                                        |
| ----------------------- | ---------------------------------------------------------------------- | ----------- | -------- | -------- | -------- | ------ | ---------------------------------------------------------------------------- |
| 24 de noviembre de 2026 | —                                                                      | —           | —        | —        | —        | —      | El superadmin, al configurar los respaldos (`DESPLIEGUE.md` §9.4)            |
| 9 de diciembre de 2026  | `12185af4`, el nocturno del 9 de diciembre (09:30 UTC, 3:30 en el VPS) | 1433        | 11       | 239      | 0        | 7 s    | El superadmin (fase 43d, con el script anterior: el snapshot se leyó aparte) |

### 4.2 Restaurar de verdad

1. **(como deploy)** Elige la copia. `./backup.sh list` muestra las del VPS y las de B2, con la hora en UTC. La más reciente es `latest`. Para otra, usa su ID.
2. **(como deploy)** Sácala a un archivo. Desde el VPS:

   ```bash
   cd /opt/depadmin
   docker compose --progress quiet run --rm -T --user "$(id -u):$(id -g)" restic \
     dump --host depadmin --path /depadmin.dump latest /depadmin.dump > /var/backups/depadmin/restaurar.dump
   ```

   Cada corrida guarda dos copias: la base (`/depadmin.dump`) y los archivos subidos (`/files`). Por eso va `--path`.

   O desde B2, si la copia del VPS no sirve: agrega `-r "$(sed -n 's/^RESTIC_REMOTE_REPOSITORY=//p' .env)"` después de `restic`.

3. **(como deploy)** Reemplaza la base con ese archivo, igual que en el paso 7.2 de `DESPLIEGUE.md`:

   ```bash
   docker compose stop api web
   docker compose exec -T db dropdb -U depadmin depadmin
   docker compose exec -T db createdb -U depadmin depadmin
   docker compose exec -T db pg_restore -U depadmin -d depadmin --no-owner --exit-on-error < /var/backups/depadmin/restaurar.dump
   docker compose exec -T db psql -U depadmin -d depadmin -c 'DELETE FROM refresh_token'
   docker compose up --detach --wait
   shred -u /var/backups/depadmin/restaurar.dump
   ```

4. **(como deploy)** Si también se perdieron los archivos subidos (los comprobantes, ADR-0036), restaura los de la misma corrida. Sin este paso, los archivos de hoy siguen ahí, y la base restaurada solo nombra archivos que todavía existen: uno quitado tarda 30 días en borrarse del disco.

   ```bash
   docker compose --progress quiet run --rm -T --user "$(id -u):$(id -g)" restic \
     restore --host depadmin --path /files latest --target /backups/restaurar-archivos
   docker compose stop api
   docker run --rm -v depadmin_files-data:/data/files -v /var/backups/depadmin/restaurar-archivos/files:/from:ro \
     node:24-bookworm-slim sh -c 'cp -a /from/. /data/files/ && chown -R node:node /data/files'
   docker compose up --detach --wait
   rm -rf /var/backups/depadmin/restaurar-archivos
   ```

5. Todo lo registrado después de esa copia se perdió. Avisa a los vecinos y vuelve a capturar lo que falte.

**Si el VPS se perdió por completo:** instala uno nuevo con `DESPLIEGUE.md` (pasos 2 a 6) y pon en su `.env` los mismos valores que guardaste en el gestor de contraseñas: la misma `RESTIC_PASSWORD` y las mismas llaves de B2. Luego saca la copia desde B2 (paso 2 de esta sección, con `-r`) y sigue con el paso 3.

---

## 5. Desplegar a mano

- **La versión de `main` otra vez:** en GitHub, **Actions → Deploy → Run workflow**, sobre `main`.
- **Una versión concreta:** **(como deploy)** `./deploy.sh 1.0.2`, con un número de **Releases**. Saca un respaldo antes y, si la versión no arranca sana, regresa sola a la que estaba.

---

## 6. Si el superadmin no está

El edificio lo gobierna el administrador en turno; el superadmin es un auxiliar (ADR-0031). Aun así, hoy solo el superadmin reabre meses, restablece contraseñas, administra usuarios y despliega. **Todavía no hay suplente** (pregunta 25 del [plan de la Etapa 3](PLAN-ETAPA-3.md)).

Mientras no lo haya:

- **Los turnos siguen solos.** Cada depto escribe su mes y lo cierra en su entrega. El mes se abre solo el día 1.
- **Lo que espera al superadmin:** reabrir un mes cerrado, restablecer una contraseña, asignar quién cubre un depto inactivo si el saliente no lo hizo en su entrega, y cualquier problema del VPS.
- **Lo que necesitaría un suplente:** una cuenta en la app con esos permisos, que todavía no existe, y para la infraestructura acceso al gestor de contraseñas con lo de la sección 1. Cuando se elija a alguien, se crea su acceso y se escribe aquí su nombre.

---

## 7. A quién llamar

| Para                      | Quién                                                      |
| ------------------------- | ---------------------------------------------------------- |
| La app, el VPS, los datos | El superadmin                                              |
| El turno del mes          | El depto que lo tiene (en la app, **Turnos**)              |
| El suplente               | _Pendiente: se escribe aquí cuando se elija (pregunta 25)_ |

---

## 8. La firma de los recibos

La app firma cada recibo con su propia llave (ADR-0044). El certificado es autofirmado y dura 5 años. Sin llave, los recibos salen sin firma; el QR de los emitidos sigue funcionando, porque no depende de ella.

### Crear la llave y el certificado

En la computadora del superadmin, no en el VPS:

```bash
openssl req -x509 -newkey rsa:3072 -nodes -days 1826 \
  -keyout recibos-llave.pem -out recibos-certificado.pem \
  -subj "/CN=DepAdmin Recibos/O=Edificio Correspondencia 63/C=MX" \
  -addext "keyUsage=critical,digitalSignature,nonRepudiation"
base64 -w0 recibos-llave.pem; echo          # va en RECEIPT_SIGNING_KEY
base64 -w0 recibos-certificado.pem; echo    # va en RECEIPT_SIGNING_CERT
```

1. Guarda los dos archivos en el gestor de contraseñas.
2. Pon las dos líneas en `/opt/depadmin/.env` **(como deploy)**.
3. Corre `docker compose up -d api`.
4. Borra los archivos de la computadora.

Si la llave no es la del certificado, la API no arranca: revisa que copiaste las dos líneas del mismo par.

### Comprobar que firma

Descarga un recibo desde la app y revísalo con `pdfsig recibo-0001.pdf` (paquete `poppler-utils`). Debe decir `Signature is Valid` y `ETSI.CAdES.detached`. «Certificate issuer is unknown» es lo esperado con un certificado propio. Acrobat dice lo mismo con otras palabras.

Si el log de la API dice `Receipt signed without a timestamp`, el sello de tiempo de DigiCert no respondió. El recibo salió firmado igual. Si pasa seguido, prueba otra autoridad en `RECEIPT_TSA_URL` (por ejemplo `http://timestamp.sectigo.com`).

### Renovarlos

La API avisa en su log 60 días antes de que venza el certificado (`The receipts' certificate expires in …`). Para renovar:

1. Crea un par nuevo, como arriba.
2. Cambia las dos líneas del `.env` y reinicia la API.
3. Guarda el par viejo en el gestor de contraseñas, marcado como vencido.

Los recibos ya descargados conservan la firma con la que salieron. Los que se descarguen después llevan la nueva. Cambiar la llave no cambia las huellas ni los QR, así que la verificación de los recibos emitidos no se toca.

Si la llave se filtra, cámbiala igual, sin esperar al vencimiento, y avisa al edificio: los recibos firmados con la llave filtrada no prueban nada por su firma, pero su QR sigue valiendo.
