import { cashCountTotal } from '@depadmin/shared';
import { ArrowCounterClockwiseIcon, FloppyDiskIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { type KeyboardEvent, useRef, useState } from 'react';
import { FormError } from '@/components/FormError';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { historyQueryOptions } from '@/features/book/api';
import { errorMessage } from '@/lib/error-messages';
import {
  dayKey,
  formatFullDate,
  formatMoney,
  formatTime,
  parsePesos,
  pesosInput,
} from '@/lib/format';
import { useCurrentUser } from '@/lib/use-session';
import { cn } from '@/lib/utils';
import { cashCountQueryOptions, useClearCashCount, useSaveCashCount } from '../api';
import {
  type CashCount,
  countFrom,
  DENOMINATIONS,
  type Denomination,
  denominationLabel,
  differenceOf,
  piecesFrom,
  piecesInput,
  subtotalOf,
  totalOf,
} from '../cash-count';

const KINDS = {
  BILL: 'Billetes',
  COIN: 'Monedas',
} as const satisfies Record<Denomination['kind'], string>;

const ACCOUNT_ID = 'account-amount';

interface RowProps {
  readonly denomination: Denomination;
  readonly count: CashCount;
  readonly onChange: (text: string) => void;
  readonly onNext: () => void;
  readonly inputRef: (input: HTMLInputElement | null) => void;
}

/** Enter goes to the next field, as the phone's keyboard offers. */
const onEnter = (next: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  next();
};

function DenominationRow({ denomination, count, onChange, onNext, inputRef }: RowProps) {
  const id = `pieces-${denomination.id}`;
  const subtotal = subtotalOf(denomination, count);
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)_7rem] items-center gap-3 py-2">
      <label htmlFor={id} className="text-base font-medium tabular-nums">
        {/* "$20" is a bill and a coin: the name says which. */}
        <span className="sr-only">{KINDS[denomination.kind]} de </span>
        {denominationLabel(denomination)}
      </label>
      <Input
        id={id}
        ref={inputRef}
        value={count[denomination.id] ?? ''}
        onChange={(event) => onChange(piecesInput(event.target.value))}
        onFocus={(event) => event.target.select()}
        onKeyDown={onEnter(onNext)}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        enterKeyHint="next"
        autoComplete="off"
        placeholder="0"
        className="h-12 text-right text-lg tabular-nums md:h-10 md:text-base"
      />
      <span className={cn('text-right tabular-nums', subtotal === 0 && 'text-muted-foreground')}>
        {formatMoney(subtotal)}
      </span>
    </li>
  );
}

/** «12 de enero de 2027 a las 18:40». */
const when = (iso: string) => `${formatFullDate(dayKey(iso))} a las ${formatTime(iso)}`;

/**
 * The book's cash, the same as the home's «Caja» (the newest month's closing balance, live
 * while it is open), and how the count compares, in words and not only by color. Without a
 * connection the counter keeps adding up; only this says it could not load.
 */
function Comparison({ total }: { total: number }) {
  const history = useQuery(historyQueryOptions);
  if (history.isPending) return <p className="text-muted-foreground">Cargando la caja…</p>;
  if (history.isError) {
    return (
      <p className="text-muted-foreground">
        No se pudo cargar la caja del libro para compararla. El contador sigue sumando.
      </p>
    );
  }
  const latest = history.data.months[0];
  if (!latest) return <p className="text-muted-foreground">El libro todavía no empieza.</p>;
  const difference = differenceOf(total, latest.closingBalance);
  return (
    <dl className="flex flex-col gap-1" aria-live="polite" aria-atomic>
      <div className="flex justify-between gap-2">
        <dt className="text-muted-foreground">Caja según el libro</dt>
        <dd className="tabular-nums">{formatMoney(latest.closingBalance)}</dd>
      </div>
      <div className="flex justify-between gap-2">
        <dt className="text-muted-foreground">Diferencia</dt>
        <dd
          className={cn(
            'font-medium tabular-nums',
            difference.kind === 'OVER' && 'border-r-4 border-r-income pr-2',
            difference.kind === 'SHORT' && 'border-r-4 border-r-expense pr-2',
          )}
        >
          {difference.kind === 'EVEN'
            ? 'Cuadra'
            : `${difference.kind === 'OVER' ? 'Sobran' : 'Faltan'} ${formatMoney(difference.amount)}`}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Counts the cash in the box (phase 15) and what the administrator keeps in their own account
 * (phase 38), in centavos as they are typed, and compares it with the book's cash. An owner
 * may keep the count to follow it later: the last one only, private to them, never audited.
 * The tool never writes the books.
 */
export function CashCounterPage() {
  const user = useCurrentUser();
  const keeps = user.role === 'OWNER';
  const saved = useQuery({ ...cashCountQueryOptions, enabled: keeps });
  const history = useQuery(historyQueryOptions);
  const save = useSaveCashCount();
  const clearSaved = useClearCashCount();

  const [count, setCount] = useState<CashCount>({});
  const [account, setAccount] = useState('');
  const inputs = useRef(new Map<string, HTMLInputElement>());

  // The saved count fills the counter once, when it arrives, unless something was typed
  // already (React's "adjust state while rendering").
  const [restored, setRestored] = useState(false);
  if (!restored && saved.isSuccess) {
    setRestored(true);
    const kept = saved.data.saved;
    if (kept && Object.keys(count).length === 0 && account === '') {
      setCount(countFrom(kept.pieces));
      setAccount(kept.account ? pesosInput(kept.account) : '');
    }
  }

  const accountAmount = account.trim() === '' ? 0 : parsePesos(account);
  const accountInvalid = Number.isNaN(accountAmount);
  const pieces = piecesFrom(count);
  const total = cashCountTotal(pieces, accountInvalid ? 0 : accountAmount);
  const empty = Object.keys(pieces).length === 0 && account === '';

  const focus = (index: number) => {
    const next = DENOMINATIONS[index];
    if (next) inputs.current.get(next.id)?.focus();
    else inputs.current.get(ACCOUNT_ID)?.focus();
  };

  const clear = () => {
    setCount({});
    setAccount('');
    focus(0);
  };

  const kept = saved.data?.saved ?? null;
  const cashNow = history.data?.months[0]?.closingBalance;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-lg font-bold">Contador de efectivo</h1>
        <p className="text-muted-foreground">
          Escribe cuántas piezas hay de cada una y lo que hay en tu cuenta; la suma se hace sola.
          {keeps ? ' Si lo guardas, solo tú lo ves.' : ' No se guarda nada.'}
        </p>
        {kept && (
          <p role="status" className="border-l-4 border-l-primary pl-2">
            Guardado el {when(kept.savedAt)}.
            {kept.cashAtSave !== null && ` La caja era ${formatMoney(kept.cashAtSave)}`}
            {kept.cashAtSave !== null &&
              cashNow !== undefined &&
              `; hoy es ${formatMoney(cashNow)}`}
            {kept.cashAtSave !== null && '.'}
          </p>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {(Object.keys(KINDS) as Denomination['kind'][]).map((kind) => (
          <Card key={kind} size="sm">
            <CardHeader>
              <CardTitle>
                <h2>{KINDS[kind]}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {DENOMINATIONS.map((denomination, index) =>
                  denomination.kind === kind ? (
                    <DenominationRow
                      key={denomination.id}
                      denomination={denomination}
                      count={count}
                      onChange={(text) =>
                        setCount((current) => ({ ...current, [denomination.id]: text }))
                      }
                      onNext={() => focus(index + 1)}
                      inputRef={(input) => {
                        if (input) inputs.current.set(denomination.id, input);
                        else inputs.current.delete(denomination.id);
                      }}
                    />
                  ) : null,
                )}
              </ul>
            </CardContent>
          </Card>
        ))}
        <Card size="sm" role="region" aria-labelledby="account-title">
          <CardHeader>
            <CardTitle>
              <h2 id="account-title">En cuenta del administrador</h2>
            </CardTitle>
            <CardDescription>
              Lo que entró por transferencia a tu propia cuenta y sigue ahí.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Field data-invalid={accountInvalid}>
              <FieldLabel htmlFor={ACCOUNT_ID}>Importe en tu cuenta ($)</FieldLabel>
              <Input
                id={ACCOUNT_ID}
                ref={(input) => {
                  if (input) inputs.current.set(ACCOUNT_ID, input);
                  else inputs.current.delete(ACCOUNT_ID);
                }}
                value={account}
                onChange={(event) => setAccount(event.target.value)}
                onFocus={(event) => event.target.select()}
                // After the last field, close the phone's keyboard so the total shows.
                onKeyDown={onEnter(() => (document.activeElement as HTMLElement | null)?.blur())}
                aria-invalid={accountInvalid}
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                placeholder="0.00"
                className="h-12 text-right text-lg tabular-nums md:h-10 md:text-base"
              />
              <FieldDescription>Pesos y centavos, como 1234.56.</FieldDescription>
              <FieldError>
                {accountInvalid ? 'Escribe un importe, como 1234.56' : undefined}
              </FieldError>
            </Field>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <dl className="flex flex-col gap-1">
            {(Object.keys(KINDS) as Denomination['kind'][]).map((kind) => (
              <div key={kind} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{KINDS[kind]}</dt>
                <dd className="tabular-nums">{formatMoney(totalOf(count, kind))}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">En cuenta</dt>
              <dd className="tabular-nums">{formatMoney(accountInvalid ? 0 : accountAmount)}</dd>
            </div>
            <div
              className="flex items-baseline justify-between gap-2 border-t pt-2"
              aria-live="polite"
              aria-atomic
            >
              <dt className="text-base font-medium">Total</dt>
              <dd className="font-heading text-2xl font-bold tabular-nums">{formatMoney(total)}</dd>
            </div>
          </dl>
          <div className="border-t pt-3">
            <Comparison total={total} />
          </div>
          <FormError
            message={
              save.error || clearSaved.error ? errorMessage(save.error ?? clearSaved.error) : null
            }
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="lg" disabled={empty} onClick={clear}>
              <ArrowCounterClockwiseIcon /> Limpiar
            </Button>
            {keeps && (
              <Button
                size="lg"
                disabled={accountInvalid || save.isPending}
                onClick={() => save.mutate({ pieces, account: accountAmount })}
              >
                <FloppyDiskIcon /> {save.isPending ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
            {keeps && kept && (
              <Button
                variant="ghost"
                size="lg"
                disabled={clearSaved.isPending}
                onClick={() => clearSaved.mutate()}
              >
                <TrashIcon /> Borrar lo guardado
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
