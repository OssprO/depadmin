import { Document, Page, Rect, StyleSheet, Svg, Text, View } from '@react-pdf/renderer';
import type { ReactNode } from 'react';
import { type LocalDate, Money, type MovementCategory } from '../../../../shared-kernel/index.js';
import type { YearlySummary } from '../../application/index.js';
import { money, monthName, monthTitle, timestamp } from './format.js';

// The summary of a period (phase 28), in the monthly report's colors and standard fonts:
// tables, and plain bars drawn with react-pdf's Svg, no chart library.

const NAVY = '#1f3355';
const LINE = '#b3b3b3';
const MUTED = '#595959';
const INCOME = '#2e7d32';
const EXPENSE = '#c62828';
const LATE = '#e0a100';

const CATEGORY: Record<MovementCategory, string> = {
  UNIT_PAYMENT: 'Pagos de deptos',
  OTHER_INCOME: 'Otros ingresos',
  GARBAGE: 'Basura',
  CLEANING: 'Limpieza',
  OTHER_EXPENSE: 'Otros egresos',
};

export const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontFamily: 'Helvetica',
    fontSize: 8.5,
  },
  building: { fontFamily: 'Helvetica-Bold', fontSize: 12, textAlign: 'center' },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    color: NAVY,
  },
  totals: { flexDirection: 'row', marginTop: 12, borderWidth: 1, borderColor: NAVY },
  total: { flex: 1, padding: 6, alignItems: 'center' },
  totalValue: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginTop: 2 },
  section: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 9.5,
    color: NAVY,
    marginTop: 14,
    marginBottom: 4,
  },
  head: {
    flexDirection: 'row',
    backgroundColor: NAVY,
    color: 'white',
    fontFamily: 'Helvetica-Bold',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: LINE,
    alignItems: 'center',
  },
  cell: { paddingVertical: 3, paddingHorizontal: 4 },
  right: { textAlign: 'right' },
  center: { textAlign: 'center' },
  muted: { color: MUTED },
  footer: { position: 'absolute', bottom: 20, left: 36, right: 36, fontSize: 7, color: MUTED },
});

/** A table: each column its width (in points) and alignment. */
export function Table({
  columns,
  rows,
}: {
  columns: readonly {
    readonly title: string;
    readonly width: number;
    readonly align?: 'right' | 'center';
  }[];
  rows: readonly (readonly ReactNode[])[];
}) {
  const cell = (index: number) => [
    styles.cell,
    { width: columns[index]?.width ?? 60 },
    ...(columns[index]?.align === 'right' ? [styles.right] : []),
    ...(columns[index]?.align === 'center' ? [styles.center] : []),
  ];
  return (
    <View>
      <View style={styles.head} fixed>
        {columns.map((column, index) => (
          <Text key={column.title} style={cell(index)}>
            {column.title}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row} wrap={false}>
          {row.map((value, index) =>
            typeof value === 'string' ? (
              <Text key={index} style={cell(index)}>
                {value}
              </Text>
            ) : (
              <View key={index} style={cell(index)}>
                {value}
              </View>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * Bars scaled to `max` in a `width` × 8 point box: one over the other (income over expense),
 * or stacked in one bar with a 1 point white gap between its parts. Their figures are always
 * in the same row, so the color is never the only way to read them.
 */
function Bars({
  parts,
  max,
  width,
  stacked = false,
}: {
  parts: readonly { readonly value: Money; readonly color: string }[];
  max: Money;
  width: number;
  stacked?: boolean;
}) {
  const scale = (value: Money) =>
    max.isPositive() ? (Math.max(value.centavos, 0) / max.centavos) * width : 0;
  const widths = parts.map((part) => scale(part.value));
  const shown = widths.filter((w) => w > 0).length;
  const gap = stacked && shown > 1 ? 1 : 0;
  const offsets = widths.map((_, index) =>
    widths.slice(0, index).reduce((sum, w) => sum + (w > 0 ? w + gap : 0), 0),
  );
  const height = stacked ? 8 : 8 / parts.length - 0.5;
  return (
    <Svg width={width + gap * shown} height={8}>
      {parts.map((part, index) =>
        stacked ? (
          <Rect
            key={index}
            x={offsets[index] ?? 0}
            y={0}
            width={widths[index] ?? 0}
            height={height}
            fill={part.color}
          />
        ) : (
          <Rect
            key={index}
            x={0}
            y={index * (height + 1)}
            width={widths[index] ?? 0}
            height={height}
            fill={part.color}
          />
        ),
      )}
    </Svg>
  );
}

const short = (month: YearlySummary['months'][number]['month']) =>
  `${monthName(month).slice(0, 3)} ${String(month.year).slice(2)}`;
const percent = (part: Money, whole: Money) =>
  whole.isPositive() ? `${Math.round((part.centavos / whole.centavos) * 100)}%` : '-';
const day = (date: LocalDate) => `${date.day}/${date.month}/${date.year}`;

export function SummaryPdf({ summary }: { summary: YearlySummary }) {
  const period =
    summary.months.length === 1
      ? monthTitle(summary.months[0]!.month)
      : `${monthTitle(summary.months[0]!.month)} A ${monthTitle(summary.months.at(-1)!.month)}`;
  const largest = (values: readonly Money[]) =>
    values.reduce((a, b) => Money.max(a, b), Money.ZERO);
  const flow = largest(summary.months.flatMap((m) => [m.income, m.expense]));
  const expenses: MovementCategory[] = ['GARBAGE', 'CLEANING', 'OTHER_EXPENSE'];
  const incomes: MovementCategory[] = ['UNIT_PAYMENT', 'OTHER_INCOME'];
  const feeMax = largest(summary.fees.map((fee) => fee.charged));
  const open = summary.months.some((month) => month.status === 'OPEN');

  return (
    <Document title={`Resumen ${period}`} author="DepAdmin" language="es-MX">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.building}>EDIFICIO CORRESPONDENCIA 63</Text>
        <Text style={styles.title}>RESUMEN DE {period}</Text>
        {open && (
          <Text style={[styles.muted, styles.center]}>
            Un mes sigue abierto: sus cifras pueden cambiar (borrador).
          </Text>
        )}

        <View style={styles.totals}>
          {(
            [
              ['Saldo al inicio', summary.openingBalance],
              ['Ingresos', summary.income],
              ['Egresos', summary.expense],
              ['Saldo al final', summary.closingBalance],
            ] as const
          ).map(([label, value]) => (
            <View key={label} style={styles.total}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={styles.totalValue}>{money(value)}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.section} minPresenceAhead={60}>
          MES POR MES
        </Text>
        <Table
          columns={[
            { title: 'Mes', width: 90 },
            { title: 'Ingresos', width: 80, align: 'right' },
            { title: 'Egresos', width: 80, align: 'right' },
            { title: 'Saldo final', width: 85, align: 'right' },
            { title: 'Ingresos y egresos', width: 165 },
          ]}
          rows={summary.months.map((month) => [
            `${monthTitle(month.month)}${month.status === 'OPEN' ? ' *' : ''}`,
            money(month.income),
            money(month.expense),
            money(month.closingBalance),
            <Bars
              key="bars"
              width={155}
              max={flow}
              parts={[
                { value: month.income, color: INCOME },
                { value: month.expense, color: EXPENSE },
              ]}
            />,
          ])}
        />

        <Text style={[styles.muted, { marginTop: 3 }]}>
          En cada mes, la barra de arriba (verde) son los ingresos y la de abajo (roja), los
          egresos.
        </Text>

        <Text style={styles.section} minPresenceAhead={60}>
          DE DÓNDE ENTRÓ Y EN QUÉ SE GASTÓ
        </Text>
        <Table
          columns={[
            { title: 'Tipo', width: 120 },
            { title: 'Importe', width: 85, align: 'right' },
            { title: '%', width: 45, align: 'right' },
            { title: '', width: 250 },
          ]}
          rows={[
            ...incomes.map((category) => [
              CATEGORY[category],
              money(summary.byCategory[category]),
              percent(summary.byCategory[category], summary.income),
              <Bars
                key="b"
                width={240}
                max={summary.income}
                parts={[{ value: summary.byCategory[category], color: INCOME }]}
              />,
            ]),
            ...expenses.map((category) => [
              CATEGORY[category],
              money(summary.byCategory[category]),
              percent(summary.byCategory[category], summary.expense),
              <Bars
                key="b"
                width={240}
                max={summary.expense}
                parts={[{ value: summary.byCategory[category], color: EXPENSE }]}
              />,
            ]),
          ]}
        />

        {summary.biggestExpenses.length > 0 && (
          <>
            <Text style={styles.section} minPresenceAhead={60}>
              LOS OTROS EGRESOS MÁS GRANDES
            </Text>
            <Table
              columns={[
                { title: 'Fecha', width: 70 },
                { title: 'Descripción', width: 345 },
                { title: 'Importe', width: 85, align: 'right' },
              ]}
              rows={summary.biggestExpenses.map((row) => [
                day(row.date),
                row.description ?? '',
                money(row.amount),
              ])}
            />
          </>
        )}

        {summary.fees.length > 0 && (
          <>
            <Text style={styles.section} minPresenceAhead={60}>
              CUOTAS COBRADAS (DESDE {monthTitle(summary.cutover)})
            </Text>
            <Table
              columns={[
                { title: 'Mes', width: 100 },
                { title: 'Cuotas', width: 70, align: 'right' },
                { title: 'A tiempo', width: 70, align: 'right' },
                { title: 'Tarde', width: 70, align: 'right' },
                { title: 'Pendiente', width: 70, align: 'right' },
                { title: '', width: 120 },
              ]}
              rows={summary.fees.map((fee) => [
                monthTitle(fee.month),
                money(fee.charged),
                money(fee.onTime),
                money(fee.late),
                money(fee.owed),
                <Bars
                  key="b"
                  width={108}
                  max={feeMax}
                  stacked
                  parts={[
                    { value: fee.onTime, color: INCOME },
                    { value: fee.late, color: LATE },
                    { value: fee.owed, color: EXPENSE },
                  ]}
                />,
              ])}
            />
            <Text style={[styles.muted, { marginTop: 3 }]}>
              Verde: pagado a tiempo o por adelantado. Amarillo: pagado después. Rojo: pendiente.
            </Text>

            <Text style={styles.section} minPresenceAhead={60}>
              ATRASOS POR DEPTO: MESES DE CUOTA QUE DEBÍA AL CIERRE DE CADA MES
            </Text>
            <Table
              columns={[
                { title: 'Depto', width: 36 },
                ...summary.fees.map((fee) => ({
                  title: short(fee.month),
                  width: Math.min(40, 390 / summary.fees.length),
                  align: 'center' as const,
                })),
                { title: 'Debía al final', width: 74, align: 'right' },
              ]}
              rows={summary.arrears.map((row) => [
                String(row.unit.value),
                ...row.months.map((month) =>
                  month.monthsOwed === 0 ? '' : String(month.monthsOwed),
                ),
                money(row.months.at(-1)?.owed ?? Money.ZERO),
              ])}
            />
          </>
        )}

        <Text style={styles.footer} fixed>
          Generado el {timestamp(summary.generatedAt)} con DepAdmin
          {open ? ' · * mes abierto' : ''}
        </Text>
      </Page>
    </Document>
  );
}
