import type { Reform } from '@depadmin/shared';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { errorMessage } from '@/lib/error-messages';
import { formatMonth } from '@/lib/format';
import { useApplyReform } from '../api';

/**
 * The shift administrator applies an approved parameter change (ADR-0038): from the month
 * voted, or a later one; a rate, from a month that has not opened yet.
 */
export function ApplyReformSheet({ reform }: { reform: Reform }) {
  const apply = useApplyReform(reform.id);
  const voted = reform.appliesFrom ?? '';
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(voted);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setFrom(voted);
          apply.reset();
        }
      }}
    >
      <SheetTrigger render={<Button />}>Aplicar</SheetTrigger>
      <FormSheetContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            apply.mutate(from, { onSuccess: () => setOpen(false) });
          }}
        >
          <SheetHeader>
            <SheetTitle>Aplicar el cambio</SheetTitle>
            <SheetDescription>
              Se votó desde {formatMonth(voted)}. Puedes aplicarlo desde ese mes o uno posterior,
              nunca antes.
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4">
            <Field>
              <FieldLabel htmlFor="apply-from">Desde</FieldLabel>
              <Input
                id="apply-from"
                type="month"
                min={voted}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
              <FieldDescription>
                Una tarifa aplica desde un mes que todavía no se abre.
              </FieldDescription>
            </Field>
            <FormError message={apply.isError ? errorMessage(apply.error) : null} />
          </FieldGroup>
          <SheetFooter>
            <Button type="submit" disabled={apply.isPending || from < voted}>
              {apply.isPending ? 'Aplicando…' : 'Aplicar'}
            </Button>
          </SheetFooter>
        </form>
      </FormSheetContent>
    </Sheet>
  );
}
