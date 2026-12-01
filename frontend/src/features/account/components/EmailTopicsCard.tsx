import { type EmailTopic, emailTopicsFor } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { FormError } from '@/components/FormError';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { errorMessage } from '@/lib/error-messages';
import { useCurrentUser } from '@/lib/use-session';
import { accountEmailQueryOptions, useChangeEmailTopic } from '../api';

/** Each optional email as _Mi cuenta_ names it. */
const EMAIL_TOPIC_LABELS: Record<EmailTopic, { label: string; description: string }> = {
  NOTICES: { label: 'Avisos del edificio', description: 'Los que publica la administración.' },
  PAYMENT_REMINDERS: {
    label: 'Recordatorios de pago',
    description: 'El día 1, lo que tu depto tiene por pagar.',
  },
  SHIFT_REMINDERS: {
    label: 'Recordatorios del turno',
    description: 'Cuando empieza o termina tu turno y cuando falta cerrar un mes.',
  },
  VOTES: {
    label: 'Votaciones',
    description: 'Cuando hay una reforma por votar y cuando se decide.',
  },
};

/**
 * Which optional emails the account gets (ADR-0034, ADR-0035), only those that can reach it.
 * The security notices (a password or an address changed) are not among them: they always
 * go out.
 */
export function EmailTopicsCard() {
  const user = useCurrentUser();
  const email = useQuery(accountEmailQueryOptions);
  const change = useChangeEmailTopic();
  if (!email.isSuccess) return null;
  const { optOuts } = email.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Correos que recibo</h2>
        </CardTitle>
        <CardDescription>
          Los de seguridad, cuando cambian tu contraseña o tu correo, te llegan siempre.
          {!email.data.email && ' Estos te llegarán cuando confirmes tu correo.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {emailTopicsFor(user).map((topic) => {
          const id = `topic-${topic.toLowerCase().replaceAll('_', '-')}`;
          return (
            <Field key={topic} orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={id}>{EMAIL_TOPIC_LABELS[topic].label}</FieldLabel>
                <FieldDescription>
                  {topic === 'SHIFT_REMINDERS' && user.role === 'SUPERADMIN'
                    ? 'Cuando un mes quedó abierto y ya solo tú puedes cerrarlo.'
                    : EMAIL_TOPIC_LABELS[topic].description}
                </FieldDescription>
              </FieldContent>
              <Switch
                id={id}
                checked={!optOuts.includes(topic)}
                disabled={change.isPending}
                onCheckedChange={(receive) => change.mutate({ topic, receive })}
              />
            </Field>
          );
        })}
        <FormError message={change.isError ? errorMessage(change.error) : null} />
      </CardContent>
    </Card>
  );
}
