import {
  type TemporaryDelegationRequest,
  temporaryDelegationRequestSchema,
  type TemporaryDelegationResponse,
  type UnitNumberValue,
} from '@depadmin/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { WhatsappLogoIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormError } from '@/components/FormError';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { errorMessage } from '@/lib/error-messages';
import { formatFullDate } from '@/lib/format';
import { useRequestCover } from '../api';
import { whatsAppLink } from '../cover';

/** The form's strings, turned into the API's request. */
const formSchema = z
  .object({
    delegateUnit: z.string().min(1, 'Elige quién te cubre'),
    startsOn: z.string(),
    untilTaken: z.boolean(),
    endsOn: z.string(),
  })
  .transform((form): z.input<typeof temporaryDelegationRequestSchema> => ({
    delegateUnit: Number(form.delegateUnit) as UnitNumberValue,
    startsOn: form.startsOn,
    endsOn: form.untilTaken ? null : form.endsOn,
  }))
  .pipe(temporaryDelegationRequestSchema);

type FormValues = z.input<typeof formSchema>;

/**
 * «Pedir que me cubran» (phase 35, ADR-0045): the shift administrator asks another depto to
 * administer some days, for an emergency. No reason is asked: everyone reads the log. Once
 * sent, it offers «Avisar por WhatsApp», the quickest way to reach someone in a hurry.
 */
export function RequestCoverSheet({
  view,
  administratorUnit,
}: {
  view: TemporaryDelegationResponse & { lastDay: string };
  administratorUnit: UnitNumberValue;
}) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<TemporaryDelegationRequest | null>(null);
  const request = useRequestCover();
  const defaults: FormValues = {
    delegateUnit: '',
    startsOn: view.today,
    untilTaken: false,
    endsOn: view.today,
  };
  const form = useForm<FormValues, unknown, TemporaryDelegationRequest>({
    resolver: zodResolver(formSchema),
    defaultValues: defaults,
  });
  const { errors } = form.formState;
  const [startsOn, untilTaken] = useWatch({
    control: form.control,
    name: ['startsOn', 'untilTaken'],
  });
  const reset = () => {
    form.reset(defaults);
    setSent(null);
    request.reset();
  };
  const submit = form.handleSubmit((body) => {
    request.mutate(body, { onSuccess: () => setSent(body) });
  });

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) reset();
      }}
    >
      <SheetTrigger render={<Button size="sm" variant="outline" className="self-start" />}>
        Pedir que me cubran
      </SheetTrigger>
      <FormSheetContent>
        <SheetHeader>
          <SheetTitle>Pedir que me cubran</SheetTitle>
          <SheetDescription>
            Para una emergencia: otro depto administra el edificio unos días, si acepta. El turno
            sigue siendo tuyo, tú también puedes seguir escribiendo y no hay multa. A más tardar el{' '}
            {formatFullDate(view.lastDay)}.
          </SheetDescription>
        </SheetHeader>
        {sent ? (
          <div className="flex flex-col gap-4 px-4">
            <p role="status">
              Listo: Depto {sent.delegateUnit} la ve en «Pendientes» y, si tiene correo, le llega un
              aviso. Tiene 48 horas para responder.
            </p>
            <a
              className={buttonVariants({ className: 'self-start' })}
              href={whatsAppLink(
                { ...sent, lastDay: view.lastDay },
                administratorUnit,
                location.origin,
              )}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsappLogoIcon /> Avisar por WhatsApp
            </a>
          </div>
        ) : (
          <FieldGroup className="px-4">
            <Field data-invalid={!!errors.delegateUnit}>
              <FieldLabel htmlFor="cover-unit">Quién te cubre</FieldLabel>
              <NativeSelect
                id="cover-unit"
                className="w-full"
                aria-invalid={!!errors.delegateUnit}
                {...form.register('delegateUnit')}
              >
                <NativeSelectOption value="">Selecciona</NativeSelectOption>
                {view.candidates.map((unit) => (
                  <NativeSelectOption key={unit} value={String(unit)}>
                    Depto {unit}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldDescription>
                Solo los deptos activos cuyo dueño puede entrar a la app.
              </FieldDescription>
              <FieldError errors={[errors.delegateUnit]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="cover-from">Desde</FieldLabel>
              <Input
                id="cover-from"
                type="date"
                min={view.today}
                max={view.lastDay}
                {...form.register('startsOn')}
              />
            </Field>
            <Field orientation="horizontal">
              <input
                id="cover-until-taken"
                type="checkbox"
                className="size-4"
                {...form.register('untilTaken')}
              />
              <FieldLabel htmlFor="cover-until-taken">Hasta que la retome</FieldLabel>
            </Field>
            {!untilTaken && (
              <Field data-invalid={!!errors.endsOn}>
                <FieldLabel htmlFor="cover-to">Hasta</FieldLabel>
                <Input
                  id="cover-to"
                  type="date"
                  min={startsOn}
                  max={view.lastDay}
                  aria-invalid={!!errors.endsOn}
                  {...form.register('endsOn')}
                />
                <FieldError errors={[errors.endsOn]} />
              </Field>
            )}
            <FormError message={request.isError ? errorMessage(request.error) : null} />
          </FieldGroup>
        )}
        <SheetFooter>
          {sent ? (
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cerrar
            </Button>
          ) : (
            <Button
              type="button"
              disabled={request.isPending}
              onClick={(event) => void submit(event)}
            >
              {request.isPending ? 'Enviando…' : 'Enviar solicitud'}
            </Button>
          )}
        </SheetFooter>
      </FormSheetContent>
    </Sheet>
  );
}
