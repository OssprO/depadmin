import type { ActivityEvent, ActivityEventKind } from '@depadmin/shared';
import { BroomIcon, FlagIcon, HandshakeIcon, LockKeyIcon, TrashIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

/**
 * Each kind of event of the activity calendar: its mark and its name in the legend. The
 * calendar's screen and the home's «Esta semana» share them.
 */
export const KINDS: Record<ActivityEventKind, { icon: ReactNode; label: string }> = {
  SHIFT_START: { icon: <FlagIcon />, label: 'Empieza un turno' },
  HANDOVER: { icon: <HandshakeIcon />, label: 'Días de entrega' },
  CLOSE_DEADLINE: { icon: <LockKeyIcon />, label: 'Último día para cerrar' },
  GARBAGE: { icon: <TrashIcon />, label: 'Pago de basura' },
  CLEANING: { icon: <BroomIcon />, label: 'Limpieza' },
};

/** A garbage week still to confirm, or a month left to close, needs someone's attention. */
export const needsAttention = (event: ActivityEvent) =>
  (event.kind === 'GARBAGE' && event.status === 'PENDING') ||
  (event.kind === 'CLOSE_DEADLINE' && event.months.some(({ closed }) => !closed));
