import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error-messages';

/** Asks before taking a contact or a service out of the agenda; the audit log keeps its name. */
export function RemoveDialog({
  id,
  name,
  title,
  remove,
}: {
  readonly id: string;
  /** What is removed, e.g. «Ana Pérez». */
  readonly name: string;
  readonly title: string;
  readonly remove: UseMutationResult<unknown, Error, string>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) remove.reset();
      }}
    >
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" />}>
        Quitar <span className="sr-only">{name}</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            «{name}» sale de la agenda. La bitácora registra que se quitó, sin su teléfono.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={remove.isError ? errorMessage(remove.error) : null} />
        <AlertDialogFooter>
          <AlertDialogCancel>No</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(id, { onSuccess: () => setOpen(false) })}
          >
            Sí, quitar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
