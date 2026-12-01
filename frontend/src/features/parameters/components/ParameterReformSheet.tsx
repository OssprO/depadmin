import {
  DOCUMENT_REASON_MAX_LENGTH,
  isVotingRule,
  type ParameterName,
  type ParameterReformRequest,
  parameterReformRequestSchema,
  REFORM_TITLE_MAX_LENGTH,
} from '@depadmin/shared';
import { PlusIcon } from '@phosphor-icons/react';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/error-messages';
import { buildingToday, formatMonth, parsePesos } from '@/lib/format';
import { useProposeParameterChange } from '../api';
import { formatParameter, PARAMETERS } from '../labels';

type Errors = Partial<Record<keyof ParameterReformRequest, string>>;

const NAMES = Object.keys(PARAMETERS) as ParameterName[];

/**
 * The shift administrator proposes a parameter's new value from a month (ADR-0038): a rate or
 * a rule of the votes. It is voted like a reform; approved, they apply it from that month or
 * a later one.
 */
export function ParameterReformSheet() {
  const navigate = useNavigate();
  const propose = useProposeParameterChange();
  const [open, setOpen] = useState(false);
  const thisMonth = buildingToday().slice(0, 7);
  const blank = {
    parameter: 'maintenanceFee' as ParameterName,
    value: '',
    appliesFrom: thisMonth,
    title: '',
    reason: '',
  };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Errors>({});
  const rule = isVotingRule(form.parameter);

  const value = rule ? Number(form.value) : parsePesos(form.value);
  /** «Cuota de mantenimiento a $750.00 desde enero 2027», unless they wrote their own. */
  const suggested =
    Number.isFinite(value) && value > 0
      ? `${PARAMETERS[form.parameter].title} a ${formatParameter(form.parameter, value)} desde ${formatMonth(form.appliesFrom)}`
      : '';

  const submit = async () => {
    const parsed = parameterReformRequestSchema.safeParse({
      parameter: form.parameter,
      value,
      appliesFrom: form.appliesFrom,
      title: form.title.trim() || suggested,
      reason: form.reason,
    });
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ParameterReformRequest;
        found[field] ??= field === 'appliesFrom' ? 'Elige el mes' : issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    try {
      const saved = await propose.mutateAsync(parsed.data);
      setOpen(false);
      await navigate({ to: '/parameters/reforms/$id', params: { id: saved.id } });
    } catch {
      // The error shows below the form.
    }
  };

  const field = (name: keyof typeof form) => ({
    value: form[name],
    'aria-invalid': !!errors[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((values) => ({ ...values, [name]: event.target.value })),
  });

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(blank);
          setErrors({});
          propose.reset();
        }
      }}
    >
      <SheetTrigger render={<Button />}>
        <PlusIcon /> Proponer cambio
      </SheetTrigger>
      <FormSheetContent className="overflow-y-auto">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SheetHeader>
            <SheetTitle>Proponer cambio</SheetTitle>
            <SheetDescription>
              Se vota como una reforma. Si se aprueba, quien lleve la administración lo aplica desde
              el mes que elijas, o uno posterior.
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            <Field>
              <FieldLabel htmlFor="parameter-name">Qué cambia</FieldLabel>
              <NativeSelect id="parameter-name" {...field('parameter')}>
                {NAMES.map((name) => (
                  <NativeSelectOption key={name} value={name}>
                    {PARAMETERS[name].title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field data-invalid={!!errors.value}>
              <FieldLabel htmlFor="parameter-value">
                {rule ? 'Valor nuevo' : 'Importe nuevo ($)'}
              </FieldLabel>
              <Input
                id="parameter-value"
                inputMode={rule ? 'numeric' : 'decimal'}
                autoComplete="off"
                {...field('value')}
              />
              <FieldDescription>{PARAMETERS[form.parameter].unit}</FieldDescription>
              <FieldError>{errors.value}</FieldError>
            </Field>
            <Field data-invalid={!!errors.appliesFrom}>
              <FieldLabel htmlFor="parameter-from">Desde</FieldLabel>
              <Input id="parameter-from" type="month" min={thisMonth} {...field('appliesFrom')} />
              <FieldDescription>El primer mes en que aplicaría.</FieldDescription>
              <FieldError>{errors.appliesFrom}</FieldError>
            </Field>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="parameter-title">Título</FieldLabel>
              <Input
                id="parameter-title"
                autoComplete="off"
                maxLength={REFORM_TITLE_MAX_LENGTH}
                placeholder={suggested}
                {...field('title')}
              />
              <FieldError>{errors.title}</FieldError>
            </Field>
            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="parameter-reason">Por qué se propone</FieldLabel>
              <Textarea
                id="parameter-reason"
                rows={3}
                maxLength={DOCUMENT_REASON_MAX_LENGTH}
                {...field('reason')}
              />
              <FieldError>{errors.reason}</FieldError>
            </Field>
            <FormError message={propose.isError ? errorMessage(propose.error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={propose.isPending}>
              {propose.isPending ? 'Guardando…' : 'Guardar borrador'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
