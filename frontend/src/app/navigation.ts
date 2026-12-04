import {
  AddressBookIcon,
  ArchiveIcon,
  BookOpenTextIcon,
  BuildingsIcon,
  CalendarDotsIcon,
  ClockCounterClockwiseIcon,
  FlagIcon,
  HouseIcon,
  InfoIcon,
  type Icon,
  ListBulletsIcon,
  MegaphoneIcon,
  PaletteIcon,
  QuestionIcon,
  ReceiptIcon,
  ScalesIcon,
  ScrollIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  ToolboxIcon,
  UserCircleIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import type { Role } from '@depadmin/shared';
import type { LinkProps } from '@tanstack/react-router';

/** A screen the menu opens. */
export interface NavEntry {
  readonly to: NonNullable<LinkProps['to']>;
  readonly label: string;
  /** What it is for, under its name in «Más». */
  readonly description: string;
  readonly icon: Icon;
  /** Screens reached from this one, which keep it highlighted. */
  readonly sections?: readonly string[];
  /** It shows how many notices wait to be read. */
  readonly unreadNotices?: boolean;
  /** Who sees it; everyone in its group when absent. */
  readonly roles?: readonly Role[];
}

/** A group of the menu: a title, or none for the top (Inicio and Libro). */
export interface NavGroup {
  readonly title: string | null;
  readonly entries: readonly NavEntry[];
  /** Who sees it; everyone when absent. */
  readonly roles?: readonly Role[];
}

const entry = (value: NavEntry) => value;

const HOME = entry({
  to: '/',
  label: 'Inicio',
  description: 'La caja, el turno y lo pendiente',
  icon: HouseIcon,
});
const BOOK = entry({
  to: '/book',
  label: 'Libro',
  description: 'Los ingresos y egresos del mes',
  icon: BookOpenTextIcon,
  sections: ['/book/', '/history'],
});
const SHIFTS = entry({
  to: '/shifts',
  label: 'Turnos',
  description: 'A quién le toca, y el calendario de actividades',
  icon: CalendarDotsIcon,
});
const ACCOUNT = entry({
  to: '/account',
  label: 'Mi cuenta',
  description: 'Correo, contraseña y cerrar sesión',
  icon: UserCircleIcon,
});

/**
 * The whole menu (phase 40, `docs/PLAN-ETAPA-4.md`): Inicio and Libro on their own at the top,
 * the most used, and the rest in groups. The side menu, «Más» and «Atrás» read it.
 */
export const NAVIGATION: readonly NavGroup[] = [
  { title: null, entries: [HOME, BOOK] },
  {
    title: 'Turnos y avisos',
    entries: [
      SHIFTS,
      entry({
        to: '/notices',
        label: 'Avisos',
        description: 'Lo que la administración avisa al edificio',
        icon: MegaphoneIcon,
        unreadNotices: true,
      }),
    ],
  },
  {
    title: 'Cuentas y reportes',
    entries: [
      entry({
        to: '/accounts',
        label: 'Estados de cuenta',
        description: 'Adeudos y adelantos de cada depto',
        icon: ReceiptIcon,
      }),
      entry({
        to: '/history',
        label: 'Histórico',
        description: 'Todos los meses, el resumen del año y el balance',
        icon: ListBulletsIcon,
      }),
      entry({
        to: '/audit',
        label: 'Bitácora',
        description: 'Quién cambió qué, y cuándo',
        icon: ClockCounterClockwiseIcon,
      }),
    ],
  },
  {
    title: 'El edificio',
    entries: [
      entry({
        to: '/rules',
        label: 'Reglamento',
        description: 'Reglamento interno, ley de acuerdos y votaciones',
        icon: ScrollIcon,
      }),
      entry({
        to: '/parameters',
        label: 'Parámetros',
        description: 'Cuota y tarifas que acordó el edificio',
        icon: SlidersHorizontalIcon,
      }),
      entry({
        to: '/contacts',
        label: 'Agenda',
        description: 'Contactos de cada depto y de los servicios',
        icon: AddressBookIcon,
        // Phase 34: the neighbors' phones are for the owners.
        roles: ['SUPERADMIN', 'OWNER'],
      }),
    ],
  },
  {
    title: 'Herramientas',
    entries: [
      entry({
        to: '/tools',
        label: 'Herramientas',
        description: 'Para contar la caja y compararla con el libro',
        icon: ToolboxIcon,
      }),
    ],
  },
  {
    title: 'Tu cuenta',
    entries: [
      ACCOUNT,
      entry({
        to: '/help',
        label: 'Ayuda',
        description: 'Guía paso a paso para usar la app',
        icon: QuestionIcon,
      }),
      entry({
        to: '/about',
        label: 'Acerca de',
        description: 'DepAdmin: versión, autor y código fuente',
        icon: InfoIcon,
      }),
    ],
  },
  {
    title: 'Administración',
    roles: ['SUPERADMIN'],
    entries: [
      entry({
        to: '/admin/users',
        label: 'Usuarios',
        description: 'Acceso de cada depto y contraseñas temporales',
        icon: UsersThreeIcon,
      }),
      entry({
        to: '/admin/units',
        label: 'Deptos',
        description: 'Propietarios, activos e inactivos',
        icon: BuildingsIcon,
      }),
      entry({
        to: '/admin/start',
        label: 'Inicio de la contabilidad',
        description: 'Primer mes y efectivo en caja',
        icon: FlagIcon,
      }),
      entry({
        to: '/admin/opening',
        label: 'Carga inicial',
        description: 'Adeudos y adelantos de cada depto al empezar',
        icon: ScalesIcon,
      }),
      entry({
        to: '/admin/history',
        label: 'Historial',
        description: 'Los balances en papel desde 2022, para revisarlos',
        icon: ArchiveIcon,
      }),
      entry({
        to: '/admin/palettes',
        label: 'Paletas',
        description: 'Colores de temporada en las fechas que elijas',
        icon: PaletteIcon,
      }),
      entry({
        to: '/admin/legal',
        label: 'Términos y privacidad',
        description: 'Publicarlos, y quién aceptó cada versión',
        icon: ShieldCheckIcon,
      }),
    ],
  },
];

/** The phone's bottom bar, besides «Más»: the most used, within the thumb's reach. */
export const TABS: readonly NavEntry[] = [HOME, BOOK, SHIFTS, ACCOUNT];

/** The groups a role sees. */
export const navigationFor = (role: Role): NavGroup[] =>
  NAVIGATION.filter((group) => !group.roles || group.roles.includes(role))
    .map((group) => ({
      ...group,
      entries: group.entries.filter((item) => !item.roles || item.roles.includes(role)),
    }))
    .filter((group) => group.entries.length > 0);

/** Every screen the menu opens, for any role. */
export const MENU_PATHS: readonly string[] = NAVIGATION.flatMap((group) =>
  group.entries.map((item) => item.to),
);

/** What «Más» lists on the phone: everything but the tabs, by group. */
export function moreFor(role: Role): NavGroup[] {
  const tabs = new Set(TABS.map((tab) => tab.to));
  return navigationFor(role)
    .map((group) => ({ ...group, entries: group.entries.filter((item) => !tabs.has(item.to)) }))
    .filter((group) => group.entries.length > 0);
}

/** The screens «Más» leads to, which keep it highlighted on the phone. */
export const MORE_SECTIONS: readonly string[] = [
  ...new Set(
    NAVIGATION.flatMap((group) => group.entries)
      .filter((item) => !TABS.some((tab) => tab.to === item.to) && item.to !== '/history')
      .map((item) => item.to.split('/').slice(0, 2).join('/')),
  ),
];
