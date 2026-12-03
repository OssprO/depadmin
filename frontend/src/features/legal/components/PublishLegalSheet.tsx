import {
  LEGAL_SUMMARY_MAX_LENGTH,
  LEGAL_TEXT_MAX_LENGTH,
  type LegalDocument,
  type LegalVersion,
  type PublishLegalVersionRequest,
  publishLegalVersionRequestSchema,
} from '@depadmin/shared';
import { MegaphoneIcon } from '@phosphor-icons/react';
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
import { DocumentText } from '@/features/governance/components/DocumentText';
import { errorMessage } from '@/lib/error-messages';
import { usePublishLegalVersion } from '../api';
import { LEGAL_TITLES } from '../labels';

type Errors = Partial<Record<keyof PublishLegalVersionRequest, string>>;

/**
 * The superadmin publishes a version of a legal document (ADR-0042), starting from the one in
 * force. It is final: it is never edited, and everyone else accepts it before going on.
 */
export function PublishLegalSheet({
  document,
  current,
}: {
  document: LegalDocument;
  current: LegalVersion | null;
}) {
  const publish = usePublishLegalVersion(document);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const start = { text: current?.text ?? '', summary: current ? '' : 'Primera versión' };
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<Errors>({});
  const title = LEGAL_TITLES[document];
  const id = (name: string) => `${document}-${name}`;

  const submit = async () => {
    const parsed = publishLegalVersionRequestSchema.safeParse(form);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof PublishLegalVersionRequest;
        found[field] ??= issue.message;
      }
      setErrors(found);
      setPreview(false);
      return;
    }
    setErrors({});
    try {
      await publish.mutateAsync(parsed.data);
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
          publish.reset();
        }
      }}
    >
      <SheetTrigger render={<Button variant={current ? 'outline' : 'default'} size="sm" />}>
        <MegaphoneIcon />
        {current ? 'Publicar versión nueva' : 'Publicar'}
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
              {title}, versión {(current?.number ?? 0) + 1}
            </SheetTitle>
            <SheetDescription>
              Una vez publicada no se cambia. Todas las cuentas, menos la tuya, tendrán que
              aceptarla antes de seguir usando la app, y queda en la bitácora.
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            <Field data-invalid={!!errors.text}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={id('text')}>Texto</FieldLabel>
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
                  id={id('text')}
                  rows={16}
                  maxLength={LEGAL_TEXT_MAX_LENGTH}
                  className="font-mono text-xs"
                  {...field('text')}
                />
              )}
              <FieldDescription>
                «## Apartado» empieza un apartado y «- » un punto de una lista. Escribe todo tal
                cual: estos textos no llevan {'{{parámetros}}'}.
              </FieldDescription>
              <FieldError>{errors.text}</FieldError>
            </Field>
            <Field data-invalid={!!errors.summary}>
              <FieldLabel htmlFor={id('summary')}>Qué cambia</FieldLabel>
              <Input
                id={id('summary')}
                autoComplete="off"
                maxLength={LEGAL_SUMMARY_MAX_LENGTH}
                placeholder="Se agrega el correo para los derechos ARCO"
                {...field('summary')}
              />
              <FieldDescription>Lo leen quienes ya aceptaron la versión anterior.</FieldDescription>
              <FieldError>{errors.summary}</FieldError>
            </Field>
            <FormError message={publish.isError ? errorMessage(publish.error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={publish.isPending}>
              {publish.isPending ? 'Publicando…' : 'Publicar'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
