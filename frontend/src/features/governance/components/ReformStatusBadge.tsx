import type { ReformStatus } from '@depadmin/shared';
import { Badge } from '@/components/ui/badge';
import { REFORM_STATUS } from '../labels';

/** A reform's state, in words: color alone never says it. */
export function ReformStatusBadge({ status }: { status: ReformStatus }) {
  return (
    <Badge variant={status === 'VOTING' ? 'default' : 'outline'}>{REFORM_STATUS[status]}</Badge>
  );
}
