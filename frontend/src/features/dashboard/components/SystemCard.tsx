import type { ScheduledJob } from '@depadmin/shared';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDuration, formatShortDate } from '@/lib/format';
import { userLabel } from '@/lib/user-label';
import { cn } from '@/lib/utils';
import { Widget } from './Widget';

/** A nightly backup older than this is a problem: one night was missed. */
const BACKUP_LATE_HOURS = 26;

/** The scheduled jobs, by what they do. */
const JOBS: Record<ScheduledJob, string> = {
  'open-current-month': 'Abrir el mes',
  'close-reforms': 'Cerrar las votaciones',
  'purge-expired-sessions': 'Borrar las sesiones vencidas',
  'purge-files': 'Borrar los archivos sin usar',
  'send-reminders': 'Enviar los recordatorios',
  'deliver-emails': 'Enviar los correos',
};

/** "hace 5 h 3 min", from an instant to now. */
const ago = (iso: string, now: number) =>
  `hace ${formatDuration(Math.max(0, Math.floor((now - Date.parse(iso)) / 1000)))}`;

function Row({
  term,
  children,
  alert = false,
}: {
  term: string;
  children: ReactNode;
  alert?: boolean;
}) {
  return (
    <>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className={cn('text-right', alert && 'font-medium text-destructive')}>{children}</dd>
    </>
  );
}

/**
 * The superadmin's view of the system (phase 41): the version it runs, the last backups,
 * the scheduled jobs that failed or stopped, the emails stuck in the queue and the accounts
 * about to expire. Each problem is written in words, never only in red.
 */
export function SystemCard() {
  return (
    <Widget name="system" title="Sistema">
      {(system, _, now) => {
        const { backups, emails } = system;
        const backupLate =
          !backups.lastNightly ||
          now - Date.parse(backups.lastNightly) > BACKUP_LATE_HOURS * 3_600_000;
        const troubled = system.jobs.filter((job) => job.failed || job.late);
        return (
          <Card size="sm" role="region" aria-labelledby="system">
            <CardHeader>
              <CardTitle>
                <h2 id="system">Sistema</h2>
              </CardTitle>
              <CardAction>
                <Button variant="ghost" size="sm" render={<Link to="/admin/users" />}>
                  Usuarios
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
                <Row term="Versión">
                  <span className="tabular-nums">{system.version}</span>
                </Row>
                <Row term="Último respaldo con copia en B2" alert={backupLate}>
                  {backups.lastNightly ? ago(backups.lastNightly, now) : 'sin registro'}
                  {backupLate && ': revisa el respaldo nocturno'}
                </Row>
                {backups.lastLocal && (
                  <Row term="Antes del último deploy">{ago(backups.lastLocal, now)}</Row>
                )}
                <Row term="Correos en cola" alert={!emails.delivers && emails.pending > 0}>
                  {emails.pending}
                  {emails.oldestPendingAt && `, el más antiguo ${ago(emails.oldestPendingAt, now)}`}
                </Row>
                <Row
                  term="Fallidos o vencidos en 7 días"
                  alert={emails.failed + emails.expired > 0}
                >
                  {emails.failed} fallidos, {emails.expired} vencidos
                </Row>
              </dl>
              {!emails.delivers && (
                <p className="text-muted-foreground">
                  Sin proveedor de correo: los correos esperan en la cola.
                </p>
              )}
              <section aria-labelledby="jobs" className="flex flex-col gap-1">
                <h3 id="jobs" className="font-medium">
                  Trabajos programados
                </h3>
                {troubled.length === 0 ? (
                  <p className="text-muted-foreground">Los {system.jobs.length} al día.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {troubled.map((job) => (
                      <li key={job.name} className="flex justify-between gap-2">
                        <span>{JOBS[job.name]}</span>
                        <span className="text-right font-medium text-destructive">
                          {job.failed
                            ? 'falló en su última corrida'
                            : job.lastRunAt
                              ? `su última corrida fue ${ago(job.lastRunAt, now)}`
                              : 'no ha corrido'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section aria-labelledby="expiring" className="flex flex-col gap-1">
                <h3 id="expiring" className="font-medium">
                  Cuentas por vencer
                </h3>
                {system.expiring.length === 0 ? (
                  <p className="text-muted-foreground">Ninguna en las próximas 2 semanas.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {system.expiring.map((account) => (
                      <li key={account.username} className="flex justify-between gap-2">
                        <span>{userLabel(account)}</span>
                        <span className="tabular-nums">
                          su último día: {formatShortDate(account.expiresOn)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </CardContent>
          </Card>
        );
      }}
    </Widget>
  );
}
