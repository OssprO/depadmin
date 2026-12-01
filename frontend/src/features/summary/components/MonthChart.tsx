import { useId } from 'react';
import { formatMoney, formatMonth, formatMonthShort } from '@/lib/format';
import { Hatch } from './Hatch';
import { axisLabel, columnPath, GUTTER, slotsFor, svgId, ticksFor } from './scale';
import { useWidth } from './use-width';

const TOP = 10;
const PLOT = 150;
const HEIGHT = TOP + PLOT + 34;

/** The month under each column, and its year under the first month and every January. */
export function MonthAxis({
  months,
  y,
  center,
}: {
  months: readonly string[];
  y: number;
  center: (i: number) => number;
}) {
  return months.map((month, i) => (
    <g key={month}>
      <text
        x={center(i)}
        y={y + 14}
        textAnchor="middle"
        className="fill-muted-foreground text-[11px]"
      >
        {formatMonthShort(month)}
      </text>
      {(i === 0 || month.endsWith('-01')) && (
        <text
          x={center(i)}
          y={y + 28}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px]"
        >
          {month.slice(0, 4)}
        </text>
      )}
    </g>
  ));
}

/** Round values across the plot: hairlines and their labels on the left. */
export function Gridlines({
  ticks,
  y,
  width,
}: {
  ticks: readonly number[];
  y: (value: number) => number;
  width: number;
}) {
  return ticks.map((tick) => (
    <g key={tick}>
      <line
        x1={GUTTER}
        x2={width}
        y1={y(tick)}
        y2={y(tick)}
        strokeWidth={1}
        shapeRendering="crispEdges"
        className="stroke-border"
      />
      <text
        x={GUTTER - 6}
        y={y(tick)}
        dy="0.32em"
        textAnchor="end"
        className="fill-muted-foreground text-[11px]"
      >
        {axisLabel(tick)}
      </text>
    </g>
  ));
}

/**
 * Income and expense of each month, side by side, from one baseline: plain SVG drawn at its
 * real width (no chart library: the CSP allows no injected styles). Expense is striped as well
 * as red. Each month says its figures on hover; the table under it has them all.
 */
export function MonthChart({
  months,
  income,
  expense,
  title,
}: {
  months: readonly string[];
  income: readonly number[];
  expense: readonly number[];
  title: string;
}) {
  const id = useId();
  const [ref, available] = useWidth<HTMLDivElement>();
  const ticks = ticksFor(0, Math.max(0, ...income, ...expense));
  const top = ticks.at(-1) ?? 1;
  const { slot, width, center } = slotsFor(available, months.length);
  const y = (value: number) => TOP + PLOT - (Math.max(value, 0) / top) * PLOT;
  const bar = Math.max(2, Math.min(24, (slot * 0.7 - 2) / 2));
  const column = (x: number, value: number) => columnPath(x, y(value), bar, TOP + PLOT - y(value));

  return (
    <div className="flex flex-col gap-2">
      <div ref={ref} className="overflow-x-auto">
        <svg
          role="img"
          aria-labelledby={svgId(id, 'title')}
          width={width}
          height={HEIGHT}
          className="block"
        >
          <title id={svgId(id, 'title')}>{title}</title>
          <defs>
            <Hatch id={svgId(id, 'hatch')} />
          </defs>
          <Gridlines ticks={ticks} y={y} width={width} />
          {months.map((month, i) => (
            <g key={month}>
              <title>{`${formatMonth(month)}: ingresos ${formatMoney(income[i] ?? 0)}, egresos ${formatMoney(expense[i] ?? 0)}`}</title>
              <rect
                x={center(i) - slot / 2}
                y={TOP}
                width={slot}
                height={PLOT}
                fill="transparent"
              />
              <path d={column(center(i) - 1 - bar, income[i] ?? 0)} className="fill-income" />
              <path
                d={column(center(i) + 1, expense[i] ?? 0)}
                fill={`url(#${svgId(id, 'hatch')})`}
              />
            </g>
          ))}
          <MonthAxis months={months} y={TOP + PLOT} center={center} />
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <svg width="12" height="12">
            <rect width="12" height="12" rx="2" className="fill-income" />
          </svg>
          Ingresos
        </li>
        <li className="flex items-center gap-1.5">
          <svg width="12" height="12">
            <defs>
              <Hatch id={svgId(id, 'legend')} />
            </defs>
            <rect width="12" height="12" rx="2" fill={`url(#${svgId(id, 'legend')})`} />
          </svg>
          Egresos
        </li>
      </ul>
    </div>
  );
}
