# La configuración y los trabajos programados

## Las variables de entorno

- **Se validan al arrancar** con el esquema Zod de `backend/src/platform/config/env.ts`. Si falta una o no sirve, la API no arranca, y dice cuáles.
- **En desarrollo** están en `backend/.env`, copiado de `backend/.env.example`.
- **En producción** están en el `.env` del VPS (`infra/env.production.example`), y el servicio `api` de `infra/docker-compose.yml` las pasa.
- **Los secretos solo viven en el `.env` del VPS,** nunca en el repositorio. Son `JWT_SECRET`, `SMTP_PASSWORD`, la llave de los recibos y las contraseñas de la base y de restic. Dónde está cada uno lo dice la operación (capítulo 4.2, sección 1).

Una variable nueva va en las tres partes: el esquema, `.env.example` y, si producción la necesita, el compose.

## Los trabajos programados

- **Corren dentro de la API,** con `@Cron` de `@nestjs/schedule`, en la hora de la Ciudad de México.
- **Cada uno llama a un caso de uso** desde la carpeta `jobs/` de su módulo, envuelto en `JobRunner`, que:
  - lo salta si `JOBS_ENABLED` es falso;
  - registra su última corrida para el Inicio del superadmin;
  - reporta cada corrida a healthchecks.io bajo su nombre, si hay `HEALTHCHECKS_PING_URL`.
- **Un trabajo nunca truena:** si su caso de uso falla, lo registra y sigue.
- **Lo que un trabajo cambia** va a la bitácora como «Sistema» (`SYSTEM_ACTOR`).
