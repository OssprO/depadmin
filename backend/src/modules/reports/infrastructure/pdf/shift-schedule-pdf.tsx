import { Document, Page, Text } from '@react-pdf/renderer';
import type { LocalDate, Money, UnitNumber, YearMonth } from '../../../../shared-kernel/index.js';
import type {
  DelegationReason,
  ScheduleMonth,
  SchedulePeriod,
  ShiftDelegation,
  ShiftSchedule,
} from '../../../shifts/application/index.js';
import { money, monthName, timestamp } from './format.js';
import { styles, Table } from './summary-pdf.js';

// The shift schedule of a range (phase 29), to share: one row per period, in the summary's
// table style. Only WinAnsi characters: "x" for times, "-" for ranges.

const WHY: Record<DelegationReason, string> = {
  SKIPPED_SHIFT: 'No tomó el turno',
  INACTIVE_UNIT: 'Depto inactivo',
  OTHER: 'Otro acuerdo',
};

/** "oct 2026". */
const month = (value: YearMonth) => `${monthName(value).slice(0, 3).toLowerCase()} ${value.year}`;

/** "oct 2026", "oct-nov 2026" or "dic 2026 - ene 2027". */
export function monthRange(from: YearMonth, to: YearMonth): string {
  if (from.equals(to)) return month(from);
  const first = monthName(from).slice(0, 3).toLowerCase();
  if (from.year === to.year) return `${first}-${month(to)}`;
  return `${month(from)} - ${month(to)}`;
}

/** "5 dic 2026". */
const day = (date: LocalDate) => `${date.day} ${month(date.yearMonth)}`;

const units = (list: readonly UnitNumber[]) =>
  list.length === 0 ? 'Nadie' : list.map((unit) => String(unit.value)).join(' y ');

/**
 * One value for the period when its months agree ("501"), or month by month when they
 * differ ("oct: 502 · nov: 301"); "-" for a month without one.
 */
function perMonth(months: readonly ScheduleMonth[], text: (m: ScheduleMonth) => string): string {
  const values = months.map(text);
  if (values.every((value) => value === values[0])) return values[0] ?? '-';
  return months
    .map((m, i) => `${monthName(m.month).slice(0, 3).toLowerCase()}: ${values[i]}`)
    .join(' · ');
}

/** What a row of the PDF says about a period besides its holder. */
export function periodNotes(period: SchedulePeriod): string[] {
  const { months } = period;
  const span = (list: readonly ScheduleMonth[]) =>
    list.length === months.length ? '' : ` (${monthRange(list[0]!.month, list.at(-1)!.month)})`;
  const notes: string[] = [];

  const before = months.filter((m) => m.beforeRotation);
  if (before.length > 0) notes.push(`Antes de la rotación: sin turno${span(before)}`);

  const inactive = months.filter((m) => !m.scheduledUnitActive && !m.beforeRotation);
  if (inactive.length > 0)
    notes.push(`Depto ${period.scheduledUnit.value} inactivo${span(inactive)}`);

  const delegations = new Map<string, ShiftDelegation>();
  for (const m of months) if (m.delegation) delegations.set(m.delegation.id, m.delegation);
  for (const delegation of delegations.values()) {
    const covered = months.filter((m) => m.delegation?.id === delegation.id);
    notes.push(
      `${WHY[delegation.reason]}: lo cubre ${delegation.delegateUnit.value}${span(covered)}`,
    );
  }

  const fined = months.flatMap((m) => (m.skipPenalty ? [m.skipPenalty] : []));
  if (fined.length > 0) notes.push(`Multa a ${period.scheduledUnit.value}: ${fines(fined)}`);

  const uncovered = months.filter((m) => !m.beforeRotation && m.administrators.length === 0);
  if (uncovered.length > 0) notes.push(`Sin responsable${span(uncovered)}`);
  return notes;
}

/** "$500.00", or "2 x $500.00" for the same amount twice, or else each one. */
function fines(amounts: readonly Money[]): string {
  if (amounts.length === 1 || amounts.every((a) => a.equals(amounts[0]!))) {
    return amounts.length === 1 ? money(amounts[0]!) : `${amounts.length} x ${money(amounts[0]!)}`;
  }
  return amounts.map(money).join(' + ');
}

export function ShiftSchedulePdf({ schedule }: { schedule: ShiftSchedule }) {
  const range = monthRange(schedule.from, schedule.to);
  return (
    <Document title={`Turnos ${range}`} author="DepAdmin" language="es-MX">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.building}>EDIFICIO CORRESPONDENCIA 63</Text>
        <Text style={styles.title}>CALENDARIO DE TURNOS · {range.toUpperCase()}</Text>
        <Text style={[styles.muted, styles.center, { marginTop: 2, marginBottom: 10 }]}>
          Cada depto administra dos meses, en orden: 501, 502, 401, 402, 301, 302, 201, 202, 101 y
          102. Quien entrega tiene hasta el día 5 del mes siguiente para cerrar sus meses.
        </Text>
        <Table
          columns={[
            { title: 'Meses', width: 95 },
            { title: 'Turno de', width: 45, align: 'center' },
            { title: 'Administra', width: 70 },
            { title: 'Notas', width: 240 },
            { title: 'Cierre a más tardar', width: 90 },
          ]}
          rows={schedule.periods.map((period) => [
            monthRange(period.months[0]!.month, period.months.at(-1)!.month),
            String(period.scheduledUnit.value),
            perMonth(period.months, (m) => (m.beforeRotation ? '-' : units(m.administrators))),
            periodNotes(period).join('. '),
            perMonth(period.months, (m) => (m.closeBy ? day(m.closeBy) : '-')),
          ])}
        />
        <Text style={styles.footer} fixed>
          Generado el {timestamp(schedule.generatedAt)} con DepAdmin
        </Text>
      </Page>
    </Document>
  );
}
