import {
  DOCUMENT_REASON_MAX_LENGTH,
  DOCUMENT_TEXT_MAX_LENGTH,
  type DocumentKind,
  type DocumentVersion,
  type InitialVersionRequest,
  initialVersionRequestSchema,
} from '@depadmin/shared';
import { PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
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
import { buildingToday } from '@/lib/format';
import { useSetInitialVersion } from '../api';
import { DOCUMENT_TITLES } from '../labels';
import { DocumentText } from './DocumentText';

type Errors = Partial<Record<keyof InitialVersionRequest, string>>;

/**
 * The superadmin transcribes a document from paper, or corrects the transcription while it is
 * the only version (ADR-0037). The text is a small Markdown; «Vista previa» shows it as
 * everyone will read it.
 */
export function InitialVersionSheet({
  kind,
  current,
}: {
  kind: DocumentKind;
  current: DocumentVersion | null;
}) {
  const save = useSetInitialVersion(kind);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const start = {
    text: current?.text ?? '',
    effectiveFrom: current?.effectiveFrom ?? '',
    reason: current?.reason ?? '',
  };
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<Errors>({});
  const correcting = current !== null;

  const submit = async () => {
    const parsed = initialVersionRequestSchema.safeParse(form);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof InitialVersionRequest;
        found[field] ??= field === 'effectiveFrom' ? 'Elige el día' : issue.message;
      }
      setErrors(found);
      setPreview(false);
      return;
    }
    setErrors({});
    try {
      await save.mutateAsync(parsed.data);
      setOpen(false);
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
          setForm(start);
          setErrors({});
          setPreview(false);
          save.reset();
        }
      }}
    >
      <SheetTrigger render={<Button variant={correcting ? 'outline' : 'default'} size="sm" />}>
        {correcting ? <PencilSimpleIcon /> : <PlusIcon />}
        {correcting ? 'Corregir transcripción' : 'Capturar texto'}
      </SheetTrigger>
      <FormSheetContent className="overflow-y-auto sm:max-w-2xl">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SheetHeader>
            <SheetTitle>
              {correcting ? 'Corregir transcripción' : `Capturar ${DOCUMENT_TITLES[kind]}`}
            </SheetTitle>
            <SheetDescription>
              {correcting
                ? 'Mientras sea la única versión se puede corregir. La bitácora guarda el texto anterior.'
                : 'Tal como está en el papel, sin nombres de vecinos. Será la versión 1; las siguientes saldrán de las reformas.'}
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            <Field data-invalid={!!errors.text}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="document-text">Texto</FieldLabel>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={preview}
                  onClick={() => setPreview((shown) => !shown)}
                >
                  Vista previa
                </Button>
              </div>
              {preview ? (
                <div className="max-h-[50svh] overflow-y-auto border bg-muted p-3">
                  <DocumentText text={form.text} />
                </div>
              ) : (
                <Textarea
                  id="document-text"
                  rows={16}
                  maxLength={DOCUMENT_TEXT_MAX_LENGTH}
                  className="font-mono text-xs"
                  {...field('text')}
                />
              )}
              <FieldDescription>
                «## Apartado» empieza un apartado y «- » una regla. Los importes se escriben
                {' {{cuota}}, {{limpieza}}, {{basura}} o {{multa}}'}: la app pone la tarifa vigente.
              </FieldDescription>
              <FieldError>{errors.text}</FieldError>
            </Field>
            <Field data-invalid={!!errors.effectiveFrom}>
              <FieldLabel htmlFor="document-from">Vigente desde</FieldLabel>
              <Input
                id="document-from"
                type="date"
                max={buildingToday()}
                {...field('effectiveFrom')}
              />
              <FieldDescription>El día de la reunión que lo acordó.</FieldDescription>
              <FieldError>{errors.effectiveFrom}</FieldError>
            </Field>
            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="document-reason">De dónde sale</FieldLabel>
              <Input
                id="document-reason"
                autoComplete="off"
                maxLength={DOCUMENT_REASON_MAX_LENGTH}
                placeholder="Minuta de la reunión del 14 de enero de 2023"
                {...field('reason')}
              />
              <FieldError>{errors.reason}</FieldError>
            </Field>
            <FormError message={save.isError ? errorMessage(save.error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : correcting ? 'Guardar corrección' : 'Guardar'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
