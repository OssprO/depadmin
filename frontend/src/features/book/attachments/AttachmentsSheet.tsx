import type { Movement } from '@depadmin/shared';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatLocalDate } from '@/lib/format';
import { movementTitle } from '../labels';
import { AttachmentsSection } from './AttachmentsSection';

/**
 * A row's files for whoever cannot change it (a reader, a closed month): to look at them,
 * download them or share them.
 */
export function AttachmentsSheet({
  movement,
  onClose,
}: {
  movement: Movement;
  onClose: () => void;
}) {
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <FormSheetContent>
        <SheetHeader>
          <SheetTitle>{movementTitle(movement)}</SheetTitle>
          <SheetDescription className="first-letter:uppercase">
            {formatLocalDate(movement.date)}
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          <AttachmentsSection
            movementId={movement.id}
            attachments={movement.attachments}
            canEdit={false}
          />
        </div>
      </FormSheetContent>
    </Sheet>
  );
}
