import type { Reform } from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatParameter, PARAMETERS } from '@/features/parameters/labels';
import { dayKey, formatFullDate, formatMonth } from '@/lib/format';
import { reformQueryOptions, useReformStep, useVote } from '../api';
import { ApplyReformSheet } from '../components/ApplyReformSheet';
import { ConfirmStep } from '../components/ConfirmStep';
import { DocumentText } from '../components/DocumentText';
import { ReformSheet } from '../components/ReformSheet';
import { ReformStatusBadge } from '../components/ReformStatusBadge';
import { TextDiff } from '../components/TextDiff';
import { type DocumentSlug, OF_DOCUMENT } from '../labels';

const UNIT_COUNT = 10;

/** Where the reform stands, in one sentence. */
function standing(reform: Reform): string {
  switch (reform.status) {
    case 'DRAFT':
      return 'Es un borrador: solo lo ve quien lo propuso, hasta que lo publique.';
    case 'VOTING':
      return `Se vota hasta el ${reform.closesOn ? formatFullDate(reform.closesOn) : ''}. Se aprueba con ${reform.majority} de los ${UNIT_COUNT} deptos a favor.`;
    case 'APPROVED':
      if (reform.target === 'PARAMETER') {
        return reform.appliedFrom
          ? `Se aprobó y aplica desde ${formatMonth(reform.appliedFrom)}.`
          : `Se aprobó. Lo aplica quien lleva la administración, desde ${formatMonth(reform.appliesFrom ?? '')} o un mes posterior.`;
      }
      return `Se aprobó: ahora es la versión ${reform.resultingVersion}, la vigente.`;
    case 'REJECTED':
      return reform.target === 'PARAMETER'
        ? 'No alcanzó la mayoría. No cambia nada.'
        : 'No alcanzó la mayoría. El texto vigente no cambió.';
    case 'WITHDRAWN':
      return 'Quien la propuso la retiró.';
    case 'OUTDATED':
      return 'Otra reforma se aprobó antes: esta parte de un texto que ya no es el vigente.';
  }
}

/** Each depto's vote: public, like a list of signatures (question 26). */
function Votes({ reform }: { reform: Reform }) {
  const { tally } = reform;
  return (
    <Card size="sm" role="region" aria-labelledby="reform-votes">
      <CardHeader>
        <CardTitle>
          <h2 id="reform-votes">Votos</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p>
          {tally.inFavor} a favor · {tally.against} en contra · {tally.pending} sin votar
          {tally.inactive > 0 && ` · ${tally.inactive} inactivo${tally.inactive === 1 ? '' : 's'}`}
        </p>
        <table className="w-full">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="py-1 font-normal">
                Depto
              </th>
              <th scope="col" className="py-1 font-normal">
                Voto
              </th>
            </tr>
          </thead>
          <tbody>
            {reform.votes.map((row) => (
              <tr key={row.unit} className="border-t">
                <th scope="row" className="py-1 text-left font-medium">
                  {row.unit}
                </th>
                <td className="py-1">
                  {row.vote
                    ? `${row.vote.inFavor ? 'A favor' : 'En contra'}, el ${formatFullDate(dayKey(row.vote.votedAt))}`
                    : row.active
                      ? 'Sin votar'
                      : 'Inactivo: cuenta como no aprobado'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/** «A favor» or «En contra», each confirmed: voting is signing (question 28). */
function VotePanel({ reform }: { reform: Reform }) {
  const vote = useVote(reform.id);
  const description = 'Votar es firmar: no se puede cambiar. Tu voto lo ven todos los vecinos.';
  return (
    <Card size="sm" role="region" aria-labelledby="reform-vote">
      <CardHeader>
        <CardTitle>
          <h2 id="reform-vote">Tu voto</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <ConfirmStep
          trigger="A favor"
          variant="default"
          title="¿Votar a favor?"
          description={description}
          confirm="Sí, a favor"
          mutation={vote}
          value={true}
        />
        <ConfirmStep
          trigger="En contra"
          title="¿Votar en contra?"
          description={description}
          confirm="Sí, en contra"
          mutation={vote}
          value={false}
        />
      </CardContent>
    </Card>
  );
}

/** What its proposer can do: edit and publish the draft, withdraw it, update it. */
function ProposerActions({ reform }: { reform: Reform }) {
  const publish = useReformStep(reform.id, 'publish');
  const withdraw = useReformStep(reform.id, 'withdraw');
  const update = useReformStep(reform.id, 'update');
  const unapply = useReformStep(reform.id, 'unapply');
  const { can } = reform;
  if (!can.edit && !can.publish && !can.withdraw && !can.update && !can.apply && !can.unapply) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {can.edit && reform.kind && reform.baseText !== null && (
        <ReformSheet kind={reform.kind} baseText={reform.baseText} reform={reform} />
      )}
      {can.apply && <ApplyReformSheet reform={reform} />}
      {can.unapply && (
        <ConfirmStep
          trigger="Deshacer la aplicación"
          title="¿Deshacer la aplicación?"
          description="El cambio deja de aplicar y la reforma queda aprobada, para aplicarla desde otro mes. Solo mientras ese mes no se abra."
          confirm="Sí, deshacer"
          mutation={unapply}
          value={undefined}
        />
      )}
      {can.publish && (
        <ConfirmStep
          trigger="Publicar"
          variant="default"
          title="¿Publicar la reforma?"
          description="Se abre la votación y les llega un correo a los dueños. Ya publicada no se puede editar, solo retirar."
          confirm="Sí, publicar"
          mutation={publish}
          value={undefined}
        />
      )}
      {can.update && (
        <ConfirmStep
          trigger="Actualizar a la versión vigente"
          title="¿Actualizar la reforma?"
          description="Vuelve a borrador sobre la versión vigente y sus votos se borran: un texto nuevo se vota de nuevo. Revisa el texto antes de publicarla otra vez."
          confirm="Sí, actualizar"
          mutation={update}
          value={undefined}
        />
      )}
      {can.withdraw && (
        <ConfirmStep
          trigger="Retirar"
          variant="destructive"
          title="¿Retirar la reforma?"
          description="Deja de votarse. Si ya estaba publicada, queda en la bitácora."
          confirm="Sí, retirar"
          mutation={withdraw}
          value={undefined}
        />
      )}
    </div>
  );
}

/**
 * A reform (ADR-0038): what it changes against the version it starts from, how each depto
 * voted, and the vote itself for an owner who has not.
 */
export function ReformPage({ id }: { slug?: DocumentSlug; id: string }) {
  const query = useQuery(reformQueryOptions(id));
  const [whole, setWhole] = useState(false);
  const reform = query.data;

  return (
    <div className="flex flex-col gap-4">
      {query.isPending && <p className="text-muted-foreground">Cargando…</p>}
      {query.isError && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-muted-foreground">No se pudo cargar la reforma.</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        </div>
      )}
      {reform && (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-muted-foreground">
              {reform.kind ? `Reforma ${OF_DOCUMENT[reform.kind]}` : 'Cambio de un parámetro'}
            </p>
            <h1 className="flex flex-wrap items-center gap-2 font-heading text-lg font-bold">
              {reform.title}
              <ReformStatusBadge status={reform.status} />
            </h1>
            <p>{standing(reform)}</p>
            <p className="text-muted-foreground">
              Propuesta por el depto {reform.proposerUnit}, sobre la versión {reform.baseVersion}.
            </p>
            <p>{reform.reason}</p>
          </div>
          <ProposerActions reform={reform} />
          {reform.can.vote && <VotePanel reform={reform} />}
          {reform.parameter && reform.value !== null ? (
            <Card size="sm" role="region" aria-labelledby="reform-changes">
              <CardHeader>
                <CardTitle>
                  <h2 id="reform-changes">Qué cambia</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-1">
                <p className="font-medium">{PARAMETERS[reform.parameter].title}</p>
                <p>
                  {reform.currentValue === null
                    ? '—'
                    : formatParameter(reform.parameter, reform.currentValue)}{' '}
                  → <strong>{formatParameter(reform.parameter, reform.value)}</strong>, desde{' '}
                  {formatMonth(reform.appliesFrom ?? '')}
                </p>
                <p className="text-muted-foreground">{PARAMETERS[reform.parameter].unit}</p>
              </CardContent>
            </Card>
          ) : (
            reform.text !== null &&
            reform.baseText !== null && (
              <Card size="sm" role="region" aria-labelledby="reform-changes">
                <CardHeader>
                  <CardTitle>
                    <h2 id="reform-changes">
                      {whole
                        ? 'Texto propuesto'
                        : `Cambios contra la versión ${reform.baseVersion}`}
                    </h2>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    aria-pressed={whole}
                    onClick={() => setWhole((shown) => !shown)}
                  >
                    Ver el texto completo
                  </Button>
                  {whole ? (
                    <DocumentText text={reform.text} />
                  ) : (
                    <TextDiff before={reform.baseText} after={reform.text} />
                  )}
                </CardContent>
              </Card>
            )
          )}
          {reform.publishedAt && <Votes reform={reform} />}
        </>
      )}
    </div>
  );
}
