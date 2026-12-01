import {
  DOCUMENT_REASON_MAX_LENGTH,
  DOCUMENT_TEXT_MAX_LENGTH,
  type DocumentKind,
  REFORM_TITLE_MAX_LENGTH,
  type Reform,
  type ReformDraftRequest,
  reformDraftRequestSchema,
} from '@depadmin/shared';
import { PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useNavigate } from '@tanstack/react-router';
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
import { useEditReform, useProposeReform } from '../api';
import { DOCUMENT_SLUGS } from '../labels';
import { DocumentText } from './DocumentText';
import { TextDiff } from './TextDiff';

type Errors = Partial<Record<keyof ReformDraftRequest, string>>;
type View = 'write' | 'compare' | 'preview';

/**
 * The shift administrator drafts a reform (ADR-0038): the whole new text, starting from the
 * version in force, with why. «Comparar» shows what changes; nobody else sees the draft until
 * it is published.
 */
export function ReformSheet({
  kind,
  baseText,
  reform,
}: {
  kind: DocumentKind;
  /** The text it starts from. */
  baseText: string;
  /** The draft to edit; none to propose a new one. */
  reform?: Reform;
}) {
  const navigate = useNavigate();
  const propose = useProposeReform(kind);
  const edit = useEditReform(reform?.id ?? '');
  const save = reform ? edit : propose;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('write');
  const start = {
    title: reform?.title ?? '',
    reason: reform?.reason ?? '',
    text: reform?.text ?? baseText,
  };
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<Errors>({});

  const submit = async () => {
    const parsed = reformDraftRequestSchema.safeParse(form);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ReformDraftRequest;
        found[field] ??= issue.message;
      }
      setErrors(found);
      setView('write');
      return;
    }
    setErrors({});
    try {
      const saved = await save.mutateAsync(parsed.data);
      setOpen(false);
      if (!reform) {
        await navigate({
          to: '/rules/$slug/reforms/$id',
          params: { slug: DOCUMENT_SLUGS[kind], id: saved.id },
        });
      }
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

  const viewButton = (name: View, label: string) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={view === name}
      onClick={() => setView(name)}
    >
      {label}
    </Button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(start);
          setErrors({});
          setView('write');
          save.reset();
        }
      }}
    >
      <SheetTrigger render={<Button variant={reform ? 'outline' : 'default'} />}>
        {reform ? <PencilSimpleIcon /> : <PlusIcon />}
        {reform ? 'Editar borrador' : 'Proponer reforma'}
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
            <SheetTitle>{reform ? 'Editar borrador' : 'Proponer reforma'}</SheetTitle>
            <SheetDescription>
              Escribe el texto completo como quedaría. Es un borrador: solo tú lo ves hasta que lo
              publiques.
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="reform-title">Título</FieldLabel>
              <Input
                id="reform-title"
                autoComplete="off"
                maxLength={REFORM_TITLE_MAX_LENGTH}
                {...field('title')}
              />
              <FieldError>{errors.title}</FieldError>
            </Field>
            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="reform-reason">Por qué se propone</FieldLabel>
              <Textarea
                id="reform-reason"
                rows={3}
                maxLength={DOCUMENT_REASON_MAX_LENGTH}
                {...field('reason')}
              />
              <FieldError>{errors.reason}</FieldError>
            </Field>
            <Field data-invalid={!!errors.text}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <FieldLabel htmlFor="reform-text">Texto nuevo</FieldLabel>
                <div className="flex gap-1">
                  {viewButton('write', 'Escribir')}
                  {viewButton('compare', 'Comparar')}
                  {viewButton('preview', 'Vista previa')}
                </div>
              </div>
              {view === 'write' && (
                <Textarea
                  id="reform-text"
                  rows={14}
                  maxLength={DOCUMENT_TEXT_MAX_LENGTH}
                  className="font-mono text-xs"
                  {...field('text')}
                />
              )}
              {view !== 'write' && (
                <section
                  aria-label={view === 'compare' ? 'Cambios contra la vigente' : 'Vista previa'}
                  className="max-h-[50svh] overflow-y-auto border bg-muted p-3"
                >
                  {view === 'compare' ? (
                    <TextDiff before={baseText} after={form.text} />
                  ) : (
                    <DocumentText text={form.text} />
                  )}
                </section>
              )}
              <FieldDescription>
                «## Apartado» empieza un apartado y «- » una regla; los importes se escriben
                {' {{cuota}}, {{limpieza}}, {{basura}} o {{multa}}'}.
              </FieldDescription>
              <FieldError>{errors.text}</FieldError>
            </Field>
            <FormError message={save.isError ? errorMessage(save.error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : 'Guardar borrador'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
