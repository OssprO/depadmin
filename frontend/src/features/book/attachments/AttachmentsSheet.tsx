import type { Movement } from '@depadmin/shared';
import { FormSheetContent } from '@/components/FormSheetContent';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatLocalDate } from '@/lib/format';
import { ReceiptSection } from '../components/ReceiptSection';
import { movementTitle } from '../labels';
import { AttachmentsSection } from './AttachmentsSection';

/**
 * A row for whoever cannot change it (a reader, a closed month): its files, to look at them,
 * download them or share them, and a payment's receipt, which the month's administrator may
 * still issue within their window (ADR-0044).
 */
export function AttachmentsSheet({
  movement,
  canIssueReceipts = false,
  onClose,
}: {
  movement: Movement;
  canIssueReceipts?: boolean;
  onClose: () => void;
}) {
  const folio = movement.receiptNumber;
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
        <div className="flex flex-col gap-6 px-4 pb-4">
          {folio !== null && (
            <ReceiptSection
              movement={{ ...movement, receiptNumber: folio }}
              canIssue={canIssueReceipts}
            />
          )}
          {(movement.attachments.length > 0 || folio === null) && (
            <AttachmentsSection
              movementId={movement.id}
              attachments={movement.attachments}
              canEdit={false}
            />
          )}
        </div>
      </FormSheetContent>
    </Sheet>
  );
}
