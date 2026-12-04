import type { AccountSession } from '@depadmin/shared';
import { DevicesIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FormError } from '@/components/FormError';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { errorMessage } from '@/lib/error-messages';
import { dayKey, formatDuration, formatShortDate, formatTime } from '@/lib/format';
import { sessionsQueryOptions, useCloseOtherSessions, useCloseSession } from '../api';

/** «Chrome en Android», or as much of it as the browser said. */
function deviceLabel({ browser, system }: Pick<AccountSession, 'browser' | 'system'>) {
  if (browser && system) return `${browser} en ${system}`;
  return browser ?? system ?? 'Dispositivo desconocido';
}

/** «3 dic, 10:20». */
const when = (iso: string) => `${formatShortDate(dayKey(iso))}, ${formatTime(iso)}`;

/** «hace 25 min», counted from when the list was read; the activity moves every 15 minutes. */
function ago(iso: string, readAt: number) {
  const seconds = Math.floor((readAt - Date.parse(iso)) / 1000);
  return seconds < 60 ? 'hace un momento' : `hace ${formatDuration(seconds)}`;
}

/** Asks before closing: the other device goes back to the login at once. */
function CloseDialog({
  trigger,
  title,
  description,
  action,
  onConfirm,
}: {
  trigger: string;
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
        {trigger}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>No</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Where the account is signed in (phase 33), like WhatsApp's linked devices: each device's
 * browser and system, when it started and its last activity, this one marked. Any other can
 * be closed, or all of them at once; each closing goes to the audit log. Never an address.
 */
export function SessionsCard() {
  const sessions = useQuery(sessionsQueryOptions);
  const closeOne = useCloseSession();
  const closeOthers = useCloseOtherSessions();
  if (!sessions.isSuccess) return null;
  const readAt = sessions.dataUpdatedAt;
  const others = sessions.data.filter((session) => !session.current);

  return (
    <Card role="region" aria-labelledby="sessions">
      <CardHeader>
        <CardTitle>
          <h2 id="sessions">Sesiones abiertas</h2>
        </CardTitle>
        <CardDescription>
          Los dispositivos donde entraste con tu cuenta. Si no reconoces uno, ciérralo y cambia tu
          contraseña.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="divide-y">
          {sessions.data.map((session) => {
            const device = deviceLabel(session);
            return (
              <li key={session.id} className="flex items-start gap-3 py-2">
                <DevicesIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {device}
                    {session.current && <Badge>Este dispositivo</Badge>}
                  </span>
                  <span className="text-muted-foreground">
                    Inició: {session.startedAt ? when(session.startedAt) : 'sin registro'}
                  </span>
                  <span className="text-muted-foreground">
                    Última actividad:{' '}
                    {session.current ? 'ahora' : ago(session.lastActiveAt, readAt)}
                  </span>
                </div>
                {!session.current && (
                  <CloseDialog
                    trigger="Cerrar"
                    title={`¿Cerrar la sesión en ${device}?`}
                    description="Ese dispositivo vuelve a pedir usuario y contraseña de inmediato."
                    action="Cerrar sesión"
                    onConfirm={() => closeOne.mutate(session.id)}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <FormError
          message={
            closeOne.error || closeOthers.error
              ? errorMessage(closeOne.error ?? closeOthers.error)
              : null
          }
        />
      </CardContent>
      {others.length > 1 && (
        <CardFooter>
          <CloseDialog
            trigger="Cerrar las demás sesiones"
            title={`¿Cerrar las otras ${others.length} sesiones?`}
            description="Solo este dispositivo sigue con la sesión abierta. Los demás vuelven a pedir usuario y contraseña de inmediato."
            action="Cerrar las demás"
            onConfirm={() => closeOthers.mutate()}
          />
        </CardFooter>
      )}
    </Card>
  );
}
