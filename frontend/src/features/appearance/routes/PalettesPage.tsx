import {
  type AccentColors,
  PALETTE_IDS,
  PALETTES,
  type PaletteId,
  schedulePaletteRequestSchema,
} from '@depadmin/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FormError } from '@/components/FormError';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { errorMessage } from '@/lib/error-messages';
import { buildingToday, formatFullDate } from '@/lib/format';
import { paletteSchedulesQueryOptions, useRemovePaletteSchedule, useSchedulePalette } from '../api';

/** A sample of an accent: a button-like chip with its text, as the screens will show it. */
function Swatch({ colors, theme }: { colors: AccentColors; theme: 'claro' | 'oscuro' }) {
  return (
    <svg
      role="img"
      aria-label={`Tema ${theme}`}
      viewBox="0 0 72 24"
      className="h-6 w-18 border border-border"
    >
      <rect width="72" height="24" fill={theme === 'claro' ? '#ffffff' : '#0a0a0a'} />
      <rect x="6" y="4" width="60" height="16" fill={colors.primary} />
      <text
        x="36"
        y="15.5"
        textAnchor="middle"
        fontSize="9"
        fontFamily="monospace"
        fill={colors.primaryForeground}
      >
        Aa
      </text>
    </svg>
  );
}

function Swatches({ id }: { id: PaletteId }) {
  return (
    <span className="flex gap-1">
      <Swatch colors={PALETTES[id].light} theme="claro" />
      <Swatch colors={PALETTES[id].dark} theme="oscuro" />
    </span>
  );
}

/** Picks a palette of the catalog and its days. */
function ScheduleForm() {
  const today = buildingToday();
  const [palette, setPalette] = useState<string>('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const schedule = useSchedulePalette();

  const submit = async () => {
    setError(null);
    const parsed = schedulePaletteRequestSchema.safeParse({ palette, from, to });
    if (!parsed.success) {
      setInvalid(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setInvalid({});
    try {
      await schedule.mutateAsync(parsed.data);
      setPalette('');
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };
  const fieldError = (name: string) => (invalid[name] ? [{ message: invalid[name] }] : []);

  return (
    <Card size="sm" role="region" aria-label="Programar una paleta">
      <CardHeader>
        <CardTitle>
          <h2>Programar una paleta</h2>
        </CardTitle>
        <CardDescription>
          Cambia solo los colores de acento (botones, enlaces, lo seleccionado), en tema claro y
          oscuro. El dinero que entra y sale y el fondo no cambian.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field data-invalid={!!invalid['palette']}>
            <FieldLabel htmlFor="palette-id">Paleta</FieldLabel>
            <NativeSelect
              id="palette-id"
              className="w-full"
              aria-invalid={!!invalid['palette']}
              value={palette}
              onChange={(event) => setPalette(event.target.value)}
            >
              <NativeSelectOption value="">Elige una</NativeSelectOption>
              {PALETTE_IDS.map((id) => (
                <NativeSelectOption key={id} value={id}>
                  {PALETTES[id].name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {palette in PALETTES && <Swatches id={palette as PaletteId} />}
            <FieldError errors={fieldError('palette')} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field data-invalid={!!invalid['from']}>
              <FieldLabel htmlFor="palette-from">Desde</FieldLabel>
              <Input
                id="palette-from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
              <FieldError errors={fieldError('from')} />
            </Field>
            <Field data-invalid={!!invalid['to']}>
              <FieldLabel htmlFor="palette-to">Hasta</FieldLabel>
              <Input
                id="palette-to"
                type="date"
                aria-invalid={!!invalid['to']}
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
              <FieldError errors={fieldError('to')} />
            </Field>
          </div>
          <FormError message={error} />
          <Button
            className="self-start"
            disabled={schedule.isPending}
            onClick={() => void submit()}
          >
            {schedule.isPending ? 'Guardando…' : 'Programar'}
          </Button>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}

/** Today's schedule and the ones ahead, each with a way to take it back. */
function Scheduled() {
  const today = buildingToday();
  const schedules = useQuery(paletteSchedulesQueryOptions);
  const remove = useRemovePaletteSchedule();
  const [error, setError] = useState<string | null>(null);

  return (
    <Card size="sm" role="region" aria-label="Programadas">
      <CardHeader>
        <CardTitle>
          <h2>Programadas</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {schedules.isPending && <p className="text-xs/relaxed text-muted-foreground">Cargando…</p>}
        {schedules.isError && (
          <p className="text-xs/relaxed text-muted-foreground">No se pudieron cargar.</p>
        )}
        {schedules.data?.length === 0 && (
          <p className="text-xs/relaxed text-muted-foreground">
            Ninguna: la app se ve con sus colores de siempre.
          </p>
        )}
        {schedules.data && schedules.data.length > 0 && (
          <ul className="flex flex-col gap-3">
            {schedules.data.map((schedule) => {
              const name = PALETTES[schedule.palette].name;
              const current = schedule.from <= today && today <= schedule.to;
              return (
                <li key={schedule.id} className="flex flex-wrap items-center gap-3">
                  <Swatches id={schedule.palette} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 font-medium">
                      {name}
                      {current && <Badge>Hoy</Badge>}
                    </span>
                    <span className="text-muted-foreground">
                      Del {formatFullDate(schedule.from)} al {formatFullDate(schedule.to)}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Quitar ${name}`}
                    disabled={remove.isPending}
                    onClick={() => {
                      setError(null);
                      remove.mutate(schedule.id, {
                        onError: (failure) => setError(errorMessage(failure)),
                      });
                    }}
                  >
                    Quitar
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <FormError message={error} />
      </CardContent>
    </Card>
  );
}

/**
 * Palettes by date (phase 30b, ADR-0041): the superadmin picks one of the catalog and its
 * days. Each passes WCAG AA in the light and the dark theme.
 */
export function PalettesPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-lg font-bold">Paletas</h1>
        <p className="text-xs/relaxed text-muted-foreground">
          Colores de temporada para todos, en las fechas que elijas: una paleta por día.
        </p>
      </div>
      <ScheduleForm />
      <Scheduled />
    </div>
  );
}
