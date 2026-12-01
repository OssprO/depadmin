import type { UseMutationResult } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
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

interface ConfirmStepProps<Value> {
  /** The button that asks. */
  readonly trigger: ReactNode;
  readonly variant?: 'default' | 'outline' | 'destructive';
  readonly title: string;
  readonly description: ReactNode;
  readonly confirm: string;
  readonly mutation: UseMutationResult<unknown, Error, Value>;
  readonly value: Value;
}

/** A step of a reform that cannot be undone (vote, publish, withdraw, update), confirmed first. */
export function ConfirmStep<Value>({
  trigger,
  variant = 'outline',
  title,
  description,
  confirm,
  mutation,
  value,
}: ConfirmStepProps<Value>) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) mutation.reset();
      }}
    >
      <AlertDialogTrigger render={<Button variant={variant} />}>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button
            variant={variant === 'destructive' ? 'destructive' : 'default'}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(value, { onSuccess: () => setOpen(false) })}
          >
            {confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
