import {
  CATEGORY_RULES,
  type GarbageWeek,
  MOVEMENT_CATEGORIES,
  type Movement,
  type MovementCategory,
  type MovementRequest,
  movementCategorySchema,
  PAYMENT_METHODS,
  paymentMethodSchema,
  type PaymentMethod,
  movementRequestSchema,
  type MonthlyReport,
  UNIT_NUMBERS,
} from '@depadmin/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangeEvent, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { MAX_ATTACHMENTS_PER_MOVEMENT } from '@depadmin/shared';
import { XIcon } from '@phosphor-icons/react';
import { FormError } from '@/components/FormError';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { errorMessage } from '@/lib/error-messages';
import {
  buildingToday,
  formatMoney,
  formatMonth,
  formatWeek,
  parsePesos,
  PESOS_PATTERN,
  pesosInput,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAddMovement, useRemoveMovement, useReviseMovement } from '../api';
import { useAttachFile } from '../attachments/api';
import { AttachmentsSection, FilePickers } from '../attachments/AttachmentsSection';
import { prepareUpload, UploadRefused } from '../attachments/prepare-upload';
import { CATEGORIES, PAYMENT_METHOD_LABELS } from '../labels';
import { ReceiptSection } from './ReceiptSection';

/** The types of row, money in first and money out after, each with its accent. */
const DIRECTIONS = [
  { legend: 'Ingresos', direction: 'IN' },
  { legend: 'Egresos', direction: 'OUT' },
] as const;

interface FormValues {
  category: MovementCategory;
  date: string;
  amount: string;
  unit: string;
  description: string;
  week: string;
  /** '' for «sin indicar». */
  paymentMethod: '' | PaymentMethod;
}

/** How a new row starts: its type and, for garbage, the week it pays for. */
export interface MovementPreset {
  readonly category: MovementCategory;
  readonly week?: string;
}

/** The form's strings, checked and turned into the API's row (which applies the category rules). */
function formSchema(month: string) {
  return z
    .object({
      category: movementCategorySchema,
      date: z.string().refine((date) => date.startsWith(`${month}-`), {
        message: `La fecha debe ser de ${formatMonth(month)}`,
      }),
      amount: z
        .string()
        .trim()
        .regex(PESOS_PATTERN, 'Escribe un importe, por ejemplo 700 o 150.50'),
      unit: z.string(),
      description: z.string(),
      week: z.string(),
      paymentMethod: z.union([z.literal(''), paymentMethodSchema]),
    })
    .transform((form): z.input<typeof movementRequestSchema> => ({
      date: form.date,
      category: form.category,
      amount: parsePesos(form.amount),
      unit: form.unit ? (Number(form.unit) as MovementRequest['unit']) : null,
      description: form.description.trim() || null,
      week: form.week || null,
      paymentMethod: form.paymentMethod || null,
    }))
    .pipe(movementRequestSchema);
}

function suggestion(category: MovementCategory, report: MonthlyReport): string {
  const rates = report.suggestions;
  if (!rates) return '';
  const amounts: Partial<Record<MovementCategory, number>> = {
    UNIT_PAYMENT: rates.maintenanceFee,
    CLEANING: rates.cleaningPerVisit,
    GARBAGE: rates.garbageWeekly,
  };
  const amount = amounts[category];
  return amount === undefined ? '' : pesosInput(amount);
}

/** The week a new garbage row most likely pays: the first one pending, else the next one. */
function nextGarbageWeek(report: MonthlyReport): GarbageWeek | undefined {
  return (
    report.garbageWeeks.find((week) => week.status === 'PENDING') ??
    report.garbageWeeks.find((week) => week.status === 'UPCOMING')
  );
}

function valuesFor(
  report: MonthlyReport,
  movement: Movement | null,
  { category, week }: MovementPreset,
): FormValues {
  if (movement) {
    return {
      category: movement.category,
      date: movement.date,
      amount: pesosInput(movement.amount),
      unit: movement.unit === null ? '' : String(movement.unit),
      description: movement.description ?? '',
      week: movement.week ?? '',
      paymentMethod: movement.paymentMethod ?? '',
    };
  }
  const today = buildingToday();
  const garbageWeek = CATEGORY_RULES[category].week
    ? (report.garbageWeeks.find((w) => w.week === week) ?? nextGarbageWeek(report))
    : undefined;
  return {
    category,
    date:
      garbageWeek?.suggestedDate ??
      (today.startsWith(`${report.month}-`) ? today : `${report.month}-01`),
    amount: suggestion(category, report),
    unit: '',
    description: '',
    week: garbageWeek?.week ?? '',
    paymentMethod: '',
  };
}

const WEEK_STATUS = { PAID: 'pagada', PENDING: 'pendiente', UPCOMING: 'próxima' } as const;

interface MovementSheetProps {
  readonly report: MonthlyReport;
  /** The row to edit, or null to add new ones. */
  readonly movement: Movement | null;
  /** How new rows start; a payment unless said otherwise. */
  readonly preset?: MovementPreset | undefined;
  readonly onClose: () => void;
}

/**
 * Adds rows one after another, or edits one. The fields follow the type: a depto for a
 * payment (those that owe first), a description for "other" rows, and the amount in force
 * prefilled. It is mounted while open, so each opening starts from fresh values.
 */
export function MovementSheet({
  report,
  movement,
  preset = { category: 'UNIT_PAYMENT' },
  onClose,
}: MovementSheetProps) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  // A new row's files, picked before saving and uploaded right after (ADR-0036).
  const [pending, setPending] = useState<File[]>([]);
  // Set when the row was saved but a file did not go: only retrying them is left.
  const [savedWithout, setSavedWithout] = useState<string | null>(null);
  const attach = useAttachFile();
  const add = useAddMovement();
  const revise = useReviseMovement();
  const remove = useRemoveMovement();
  const schema = useMemo(() => formSchema(report.month), [report.month]);
  const form = useForm<FormValues, unknown, MovementRequest>({
    resolver: zodResolver(schema),
    defaultValues: valuesFor(report, movement, preset),
  });
  const { errors, isSubmitting } = form.formState;
  const category = useWatch({ control: form.control, name: 'category' });
  const rule = CATEGORY_RULES[category];

  // Those that owe go first, with what they owe, so the usual payment is one tap away. A
  // month of the history has no accounts behind it, so it lists them in order.
  const units = [...UNIT_NUMBERS]
    .map((unit) => ({
      unit,
      owes: report.historical
        ? 0
        : (report.accounts.find((account) => account.unit === unit)?.outstanding ?? 0),
    }))
    .sort((a, b) => b.owes - a.owes || a.unit - b.unit);

  // The month's weeks, plus the one an edited row pays for if it belongs to another month.
  const weekOptions = report.garbageWeeks.map((week) => ({
    week: week.week,
    label:
      week.paidBy && week.paidBy.id === movement?.id
        ? formatWeek(week.week)
        : `${formatWeek(week.week)} · ${WEEK_STATUS[week.status]}`,
  }));
  if (movement?.week && !weekOptions.some((option) => option.week === movement.week)) {
    weekOptions.unshift({ week: movement.week, label: formatWeek(movement.week) });
  }

  /** A new garbage row is dated when its week is usually paid; the date can still change. */
  const dateForWeek = (week: string) => {
    const suggested = report.garbageWeeks.find((w) => w.week === week)?.suggestedDate;
    if (!movement && suggested) form.setValue('date', suggested);
  };

  const chooseCategory = (next: MovementCategory) => {
    form.setValue('category', next);
    if (!movement) form.setValue('amount', suggestion(next, report));
    if (!CATEGORY_RULES[next].unit) form.setValue('unit', '');
    if (!CATEGORY_RULES[next].paymentMethod) form.setValue('paymentMethod', '');
    if (!CATEGORY_RULES[next].week) {
      form.setValue('week', '');
    } else if (!form.getValues('week')) {
      const week = nextGarbageWeek(report)?.week ?? '';
      form.setValue('week', week);
      dateForWeek(week);
    }
  };

  const pick = async (files: File[]) => {
    setError(null);
    const room = MAX_ATTACHMENTS_PER_MOVEMENT - pending.length;
    const picked: File[] = [];
    for (const file of files.slice(0, room)) {
      try {
        picked.push(await prepareUpload(file));
      } catch (failure) {
        setError(
          `«${file.name}»: ${failure instanceof UploadRefused ? failure.message : errorMessage(failure)}`,
        );
      }
    }
    setPending((current) => [...current, ...picked]);
  };

  /** Uploads the picked files to the saved row; says which one failed, if one did. */
  const uploadPending = async (movementId: string): Promise<string | null> => {
    const left = [...pending];
    while (left.length > 0) {
      const file = left[0]!;
      try {
        await attach.mutateAsync({ movementId, file });
        left.shift();
      } catch (failure) {
        setPending(left);
        return `El movimiento se guardó, pero «${file.name}» no se subió: ${errorMessage(failure)}`;
      }
    }
    setPending([]);
    return null;
  };

  const retryUploads = async () => {
    if (!savedWithout) return;
    setError(null);
    const failed = await uploadPending(savedWithout);
    if (failed) setError(failed);
    else onClose();
  };

  const submit = (keepAdding: boolean) =>
    form.handleSubmit(async (body) => {
      if (savedWithout) return;
      setError(null);
      setSaved(null);
      try {
        if (movement) {
          await revise.mutateAsync({ id: movement.id, body });
        } else {
          const { id } = await add.mutateAsync(body);
          const failed = await uploadPending(id);
          if (failed) {
            setSavedWithout(id);
            setError(failed);
            return;
          }
        }
        if (keepAdding) {
          setSaved(`Guardado: ${CATEGORIES[body.category]} por ${formatMoney(body.amount)}.`);
          form.reset(
            CATEGORY_RULES[body.category].week
              ? valuesFor(report, null, { category: body.category })
              : { ...valuesFor(report, null, { category: body.category }), date: body.date },
          );
        } else {
          onClose();
        }
      } catch (failure) {
        setError(errorMessage(failure));
      }
    });

  const removeMovement = async () => {
    if (!movement) return;
    setError(null);
    try {
      await remove.mutateAsync(movement.id);
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <FormSheetContent>
        <form onSubmit={(event) => void submit(false)(event)} noValidate>
          <SheetHeader>
            <SheetTitle>{movement ? 'Corregir movimiento' : 'Agregar movimiento'}</SheetTitle>
            <SheetDescription>{formatMonth(report.month)}</SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            {DIRECTIONS.map(({ legend, direction }) => (
              <FieldSet key={direction}>
                <FieldLegend variant="label">{legend}</FieldLegend>
                <div className="flex flex-wrap gap-2">
                  {MOVEMENT_CATEGORIES.filter(
                    (option) => CATEGORY_RULES[option].direction === direction,
                  ).map((option) => (
                    <label
                      key={option}
                      className={cn(
                        'relative cursor-pointer border border-b-4 px-3 py-2 has-focus-visible:ring-2 has-focus-visible:ring-ring',
                        // Each side's color apart, so the accent below is never overridden.
                        option === category
                          ? 'border-x-primary border-t-primary bg-primary text-primary-foreground'
                          : 'border-x-input border-t-input',
                        direction === 'IN' ? 'border-b-income' : 'border-b-expense',
                      )}
                    >
                      <input
                        type="radio"
                        name="category"
                        value={option}
                        checked={option === category}
                        onChange={() => chooseCategory(option)}
                        className="sr-only"
                      />
                      {CATEGORIES[option]}
                    </label>
                  ))}
                </div>
              </FieldSet>
            ))}
            {rule.unit && (
              <Field data-invalid={!!errors.unit}>
                <FieldLabel htmlFor="movement-unit">Depto</FieldLabel>
                <NativeSelect
                  id="movement-unit"
                  className="w-full"
                  aria-invalid={!!errors.unit}
                  {...form.register('unit')}
                >
                  <NativeSelectOption value="">Selecciona</NativeSelectOption>
                  {units.map(({ unit, owes }) => (
                    <NativeSelectOption key={unit} value={unit}>
                      Depto {unit}
                      {owes > 0 ? ` · debe ${formatMoney(owes)}` : ''}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <FieldError errors={[errors.unit]} />
              </Field>
            )}
            {rule.paymentMethod && (
              <Field>
                <FieldLabel htmlFor="movement-payment-method">Forma de pago</FieldLabel>
                <NativeSelect
                  id="movement-payment-method"
                  className="w-full"
                  {...form.register('paymentMethod')}
                >
                  <NativeSelectOption value="">Sin indicar</NativeSelectOption>
                  {PAYMENT_METHODS.map((method) => (
                    <NativeSelectOption key={method} value={method}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <FieldDescription>Sale en el recibo.</FieldDescription>
              </Field>
            )}
            {rule.week && (
              <Field data-invalid={!!errors.week}>
                <FieldLabel htmlFor="movement-week">Semana que se paga</FieldLabel>
                <NativeSelect
                  id="movement-week"
                  className="w-full"
                  aria-invalid={!!errors.week}
                  {...form.register('week', {
                    onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                      dateForWeek(event.target.value),
                  })}
                >
                  <NativeSelectOption value="">Selecciona</NativeSelectOption>
                  {weekOptions.map(({ week, label }) => (
                    <NativeSelectOption key={week} value={week}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <FieldError errors={[errors.week]} />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field data-invalid={!!errors.date}>
                <FieldLabel htmlFor="movement-date">Fecha</FieldLabel>
                <Input
                  id="movement-date"
                  type="date"
                  min={`${report.month}-01`}
                  max={`${report.month}-31`}
                  aria-invalid={!!errors.date}
                  {...form.register('date')}
                />
                <FieldError errors={[errors.date]} />
              </Field>
              <Field data-invalid={!!errors.amount}>
                <FieldLabel htmlFor="movement-amount">Importe ($)</FieldLabel>
                <Input
                  id="movement-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={!!errors.amount}
                  {...form.register('amount')}
                />
                <FieldError errors={[errors.amount]} />
              </Field>
            </div>
            <Field data-invalid={!!errors.description}>
              <FieldLabel htmlFor="movement-description">
                {rule.direction === 'IN' ? 'Observaciones' : 'Descripción'}
                {rule.description ? '' : ' (opcional)'}
              </FieldLabel>
              {rule.direction === 'IN' ? (
                <Textarea
                  id="movement-description"
                  rows={2}
                  aria-invalid={!!errors.description}
                  {...form.register('description')}
                />
              ) : (
                <Input
                  id="movement-description"
                  autoComplete="off"
                  aria-invalid={!!errors.description}
                  {...form.register('description')}
                />
              )}
              {category === 'UNIT_PAYMENT' && (
                <FieldDescription>
                  Salen en el reporte junto al depto, como «Liquida julio» o «Adelanta agosto».
                </FieldDescription>
              )}
              <FieldError errors={[errors.description]} />
            </Field>
            {movement ? (
              <AttachmentsSection
                movementId={movement.id}
                attachments={movement.attachments}
                canEdit
              />
            ) : (
              <PendingFiles
                files={pending}
                disabled={isSubmitting || savedWithout !== null}
                onPick={(files) => void pick(files)}
                onDrop={(file) => setPending((current) => current.filter((f) => f !== file))}
              />
            )}
            <FormError message={error} />
            {/* A recorded payment's receipt, from the same form that corrects it. */}
            {movement?.receiptNumber != null && (
              <ReceiptSection
                movement={{ ...movement, receiptNumber: movement.receiptNumber }}
                canIssue={report.canIssueReceipts}
              />
            )}
            {saved && (
              <p role="status" className="text-muted-foreground">
                {saved}
              </p>
            )}
          </FieldGroup>
          {savedWithout ? (
            <SheetFooter>
              <Button type="button" disabled={attach.isPending} onClick={() => void retryUploads()}>
                Reintentar
              </Button>
              <Button type="button" variant="outline" onClick={onClose}>
                Cerrar sin esos archivos
              </Button>
            </SheetFooter>
          ) : (
            <SheetFooter>
              <Button type="submit" disabled={isSubmitting}>
                {movement ? 'Guardar cambios' : 'Guardar'}
              </Button>
              {!movement && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={(event) => void submit(true)(event)}
                >
                  Guardar y agregar otro
                </Button>
              )}
              {movement &&
                (confirmingRemoval ? (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={remove.isPending}
                    onClick={() => void removeMovement()}
                  >
                    Sí, borrar este movimiento
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" onClick={() => setConfirmingRemoval(true)}>
                    Borrar
                  </Button>
                ))}
            </SheetFooter>
          )}
        </form>
      </FormSheetContent>
    </Sheet>
  );
}

/** A new row's files, before it is saved: picked here, uploaded once it is. */
function PendingFiles({
  files,
  disabled,
  onPick,
  onDrop,
}: {
  files: readonly File[];
  disabled: boolean;
  onPick: (files: File[]) => void;
  onDrop: (file: File) => void;
}) {
  const room = MAX_ATTACHMENTS_PER_MOVEMENT - files.length;
  return (
    <FieldSet>
      <FieldLegend variant="label">Comprobantes (opcional)</FieldLegend>
      {files.length > 0 && (
        <ul className="flex flex-col gap-1">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center gap-2">
              <span className="flex-1 break-all">{file.name}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Quitar «${file.name}»`}
                disabled={disabled}
                onClick={() => onDrop(file)}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {room > 0 && <FilePickers disabled={disabled} multiple={room > 1} onPick={onPick} />}
      <FieldDescription>
        La foto del ticket o la factura, o un PDF. Se sube al guardar.
      </FieldDescription>
    </FieldSet>
  );
}
