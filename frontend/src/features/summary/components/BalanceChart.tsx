import { useId } from 'react';
import { formatMoney, formatMonth } from '@/lib/format';
import { Gridlines, MonthAxis } from './MonthChart';
import { slotsFor, svgId, ticksFor } from './scale';
import { useWidth } from './use-width';

const TOP = 22;
const PLOT = 110;
const HEIGHT = TOP + PLOT + 34;

/**
 * The cash at each month's end, as a line on its own axis (never the bars' axis: the balance
 * is far larger than a month's flow and would flatten them). Its scale fits the balances, so
 * the trend shows; the axis says where it starts. The last balance is written at its end.
 */
export function BalanceChart({
  months,
  balances,
  title,
}: {
  months: readonly string[];
  balances: readonly number[];
  title: string;
}) {
  const id = useId();
  const [ref, available] = useWidth<HTMLDivElement>();
  const ticks = ticksFor(Math.min(...balances), Math.max(...balances), 3);
  const low = ticks[0] ?? 0;
  const high = ticks.at(-1) ?? 1;
  const { width, center } = slotsFor(available, months.length);
  const y = (value: number) => TOP + PLOT - ((value - low) / (high - low || 1)) * PLOT;
  const points = balances.map((value, i) => `${center(i)},${y(value)}`).join(' ');
  const last = balances.length - 1;

  return (
    <div ref={ref} className="overflow-x-auto">
      <svg
        role="img"
        aria-labelledby={svgId(id, 'title')}
        width={width}
        height={HEIGHT}
        className="block"
      >
        <title id={svgId(id, 'title')}>{title}</title>
        <Gridlines ticks={ticks} y={y} width={width} />
        <polyline
          points={points}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="stroke-foreground"
        />
        {balances.map((value, i) => (
          <g key={months[i]}>
            <title>{`${formatMonth(months[i] ?? '')}: ${formatMoney(value)}`}</title>
            <circle
              cx={center(i)}
              cy={y(value)}
              r={4}
              strokeWidth={2}
              className="fill-foreground stroke-card"
            />
          </g>
        ))}
        {last >= 0 && (
          <text
            x={Math.min(center(last), width - 2)}
            y={y(balances[last] ?? 0) - 10}
            textAnchor="end"
            className="fill-foreground text-[11px] font-medium"
          >
            {formatMoney(balances[last] ?? 0)}
          </text>
        )}
        <MonthAxis months={months} y={TOP + PLOT} center={center} />
      </svg>
    </div>
  );
}
