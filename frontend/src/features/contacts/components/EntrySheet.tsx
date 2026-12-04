import type { ReactElement } from 'react';
import { useState } from 'react';
import type { z } from 'zod';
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

/** One input of an agenda form. */
export interface EntryField<Name extends string> {
  readonly name: Name;
  readonly label: string;
  readonly maxLength: number;
  readonly hint?: string;
  readonly type?: 'text' | 'tel' | 'email';
  readonly autoComplete?: string;
  readonly multiline?: boolean;
}

/**
 * The agenda's form, for a depto's contact or a service, to add one or correct it: the
 * fields as text, checked with the shared contract before they go.
 */
export function EntrySheet<Name extends string, Schema extends z.ZodType>({
  trigger,
  title,
  description,
  fields,
  initial,
  schema,
  save,
  pending,
  error,
  reset,
}: {
  readonly trigger: ReactElement;
  readonly title: string;
  readonly description: string;
  readonly fields: readonly EntryField<Name>[];
  readonly initial: Readonly<Record<Name, string>>;
  readonly schema: Schema;
  readonly save: (values: z.infer<Schema>) => Promise<unknown>;
  readonly pending: boolean;
  readonly error: Error | null;
  readonly reset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<Name, string>>>({});
  const id = (name: Name) => `entry-${name}`;

  const submit = async () => {
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const found: Partial<Record<Name, string>> = {};
      for (const issue of parsed.error.issues) found[issue.path[0] as Name] ??= issue.message;
      setErrors(found);
      return;
    }
    setErrors({});
    try {
      await save(parsed.data);
      setOpen(false);
    } catch {
      // The error shows below the form.
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setForm(initial);
          setErrors({});
          reset();
        }
      }}
    >
      <SheetTrigger render={trigger} />
      <FormSheetContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            {fields.map((field) => {
              const props = {
                id: id(field.name),
                value: form[field.name],
                maxLength: field.maxLength,
                'aria-invalid': !!errors[field.name],
                onChange: (event: { target: { value: string } }) =>
                  setForm((values) => ({ ...values, [field.name]: event.target.value })),
              };
              return (
                <Field key={field.name} data-invalid={!!errors[field.name]}>
                  <FieldLabel htmlFor={id(field.name)}>{field.label}</FieldLabel>
                  {field.multiline ? (
                    <Textarea rows={4} {...props} />
                  ) : (
                    <Input
                      type={field.type ?? 'text'}
                      inputMode={field.type === 'tel' ? 'tel' : undefined}
                      autoComplete={field.autoComplete ?? 'off'}
                      {...props}
                    />
                  )}
                  {field.hint && <FieldDescription>{field.hint}</FieldDescription>}
                  <FieldError>{errors[field.name]}</FieldError>
                </Field>
              );
            })}
            <FormError message={error ? errorMessage(error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={pending}>
              {pending ? 'Guardando…' : 'Guardar'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
