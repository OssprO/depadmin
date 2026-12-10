import type { QueryClient } from '@tanstack/react-query';
import { receiptVerificationQuerySchema, UNIT_NUMBERS, yearMonthSchema } from '@depadmin/shared';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  notFound,
  Outlet,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { auditFiltersFrom } from '@/features/audit/filters';
import { movementFiltersFrom } from '@/features/book/movement-filters';
import { isDocumentSlug } from '@/features/governance/labels';
import { documentBySlug } from '@/features/legal/labels';
import { periodFrom } from '@/features/summary/period';
import { LoginPage } from '@/features/auth/routes/LoginPage';
import { HomePage } from '@/features/dashboard/routes/HomePage';
import { HelpLayout } from '@/features/help/components/HelpLayout';
import { topicBySlug } from '@/features/help/guide';
import { buildingToday } from '@/lib/format';
import { safeRedirect } from '@/lib/safe-redirect';
import type { SessionStore } from '@/lib/session';
import { AppLayout } from './AppLayout';
import { NotFound, RouteError } from './RouteError';

export interface RouterContext {
  readonly queryClient: QueryClient;
  readonly session: SessionStore;
}

const CHANGE_PASSWORD = '/account/password';

// Every screen but the first ones (login, home) loads on demand, in its own chunk: the
// phone downloads the book's code when the book is opened. Hovering or touching a link
// preloads it (defaultPreload: 'intent').
const AccountPage = lazyRouteComponent(
  () => import('@/features/account/routes/AccountPage'),
  'AccountPage',
);
const AccountStatementPage = lazyRouteComponent(
  () => import('@/features/accounts/routes/AccountStatementPage'),
  'AccountStatementPage',
);
const AccountsPage = lazyRouteComponent(
  () => import('@/features/accounts/routes/AccountsPage'),
  'AccountsPage',
);
const AdminPage = lazyRouteComponent(
  () => import('@/features/admin/routes/AdminPage'),
  'AdminPage',
);
const AuditLogPage = lazyRouteComponent(
  () => import('@/features/audit/routes/AuditLogPage'),
  'AuditLogPage',
);
const BookPage = lazyRouteComponent(() => import('@/features/book/routes/BookPage'), 'BookPage');
const ConfirmEmailPage = lazyRouteComponent(
  () => import('@/features/account/routes/ConfirmEmailPage'),
  'ConfirmEmailPage',
);
const ForgotPasswordPage = lazyRouteComponent(
  () => import('@/features/auth/routes/ForgotPasswordPage'),
  'ForgotPasswordPage',
);
const ResetPasswordPage = lazyRouteComponent(
  () => import('@/features/auth/routes/ResetPasswordPage'),
  'ResetPasswordPage',
);
const ChangePasswordPage = lazyRouteComponent(
  () => import('@/features/auth/routes/ChangePasswordPage'),
  'ChangePasswordPage',
);
const HelpPage = lazyRouteComponent(() => import('@/features/help/routes/HelpPage'), 'HelpPage');
const HelpGlossaryPage = lazyRouteComponent(
  () => import('@/features/help/routes/HelpGlossaryPage'),
  'HelpGlossaryPage',
);
const HelpTopicPage = lazyRouteComponent(
  () => import('@/features/help/routes/HelpTopicPage'),
  'HelpTopicPage',
);
const HistoryReviewPage = lazyRouteComponent(
  () => import('@/features/historical/routes/HistoryReviewPage'),
  'HistoryReviewPage',
);
const HistoryPage = lazyRouteComponent(
  () => import('@/features/book/routes/HistoryPage'),
  'HistoryPage',
);
const SummaryPage = lazyRouteComponent(
  () => import('@/features/summary/routes/SummaryPage'),
  'SummaryPage',
);
const MorePage = lazyRouteComponent(() => import('@/features/more/routes/MorePage'), 'MorePage');
const AboutPage = lazyRouteComponent(
  () => import('@/features/about/routes/AboutPage'),
  'AboutPage',
);
const NoticesPage = lazyRouteComponent(
  () => import('@/features/notices/routes/NoticesPage'),
  'NoticesPage',
);
const RulesPage = lazyRouteComponent(
  () => import('@/features/governance/routes/RulesPage'),
  'RulesPage',
);
const DocumentPage = lazyRouteComponent(
  () => import('@/features/governance/routes/DocumentPage'),
  'DocumentPage',
);
const ReformPage = lazyRouteComponent(
  () => import('@/features/governance/routes/ReformPage'),
  'ReformPage',
);
const OpeningBalancesPage = lazyRouteComponent(
  () => import('@/features/admin/routes/OpeningBalancesPage'),
  'OpeningBalancesPage',
);
const ContactsPage = lazyRouteComponent(
  () => import('@/features/contacts/routes/ContactsPage'),
  'ContactsPage',
);
const ParametersPage = lazyRouteComponent(
  () => import('@/features/parameters/routes/ParametersPage'),
  'ParametersPage',
);
const ReportingStartPage = lazyRouteComponent(
  () => import('@/features/admin/routes/ReportingStartPage'),
  'ReportingStartPage',
);
const CashCounterPage = lazyRouteComponent(
  () => import('@/features/tools/routes/CashCounterPage'),
  'CashCounterPage',
);
const ToolsPage = lazyRouteComponent(
  () => import('@/features/tools/routes/ToolsPage'),
  'ToolsPage',
);
const UnsubscribePage = lazyRouteComponent(
  () => import('@/features/account/routes/UnsubscribePage'),
  'UnsubscribePage',
);
const ShiftsPage = lazyRouteComponent(
  () => import('@/features/shifts/routes/ShiftsPage'),
  'ShiftsPage',
);
const ActivityCalendarPage = lazyRouteComponent(
  () => import('@/features/shifts/routes/ActivityCalendarPage'),
  'ActivityCalendarPage',
);
const UnitsPage = lazyRouteComponent(
  () => import('@/features/admin/routes/UnitsPage'),
  'UnitsPage',
);
const UsersPage = lazyRouteComponent(
  () => import('@/features/admin/routes/UsersPage'),
  'UsersPage',
);
const VerifyReceiptPage = lazyRouteComponent(
  () => import('@/features/receipts/routes/VerifyReceiptPage'),
  'VerifyReceiptPage',
);
const LegalPage = lazyRouteComponent(
  () => import('@/features/legal/routes/LegalPage'),
  'LegalPage',
);
const LegalLayout = lazyRouteComponent(
  () => import('@/features/legal/routes/LegalLayout'),
  'LegalLayout',
);
const LegalAdminPage = lazyRouteComponent(
  () => import('@/features/legal/routes/LegalAdminPage'),
  'LegalAdminPage',
);
const PalettesPage = lazyRouteComponent(
  () => import('@/features/appearance/routes/PalettesPage'),
  'PalettesPage',
);

// The route tree is declared in code, in one place, while each screen lives in its feature
// folder. Guards run in `beforeLoad`, before anything renders. They are about navigation
// only: the API enforces the same rules on every request.

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  errorComponent: RouteError,
  notFoundComponent: NotFound,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search['redirect'] === 'string' ? { redirect: search['redirect'] } : {},
  beforeLoad: async ({ context, search }) => {
    if (await context.session.restore()) throw redirect({ href: safeRedirect(search.redirect) });
  },
  component: LoginPage,
});

/** «¿Olvidaste tu contraseña?» and where its email leads: public, for whoever cannot sign in. */
const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
});

/** The link at the foot of an optional email: public, it works without signing in (ADR-0034). */
const unsubscribeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/email/unsubscribe',
  component: UnsubscribePage,
});

/** The user guide: public, so it also helps whoever cannot sign in. */
const helpRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/help',
  component: HelpLayout,
});

const helpIndexRoute = createRoute({
  getParentRoute: () => helpRoute,
  path: '/',
  component: HelpPage,
});

/** The words the guide uses; a static path wins over a topic's. */
const helpGlossaryRoute = createRoute({
  getParentRoute: () => helpRoute,
  path: '/glossary',
  component: HelpGlossaryPage,
});

const helpTopicRoute = createRoute({
  getParentRoute: () => helpRoute,
  path: '/$topic',
  params: {
    parse: ({ topic }) => {
      if (!topicBySlug(topic)) throw notFound();
      return { topic };
    },
    stringify: ({ topic }) => ({ topic }),
  },
  component: function HelpTopicRoute() {
    const { topic } = helpTopicRoute.useParams();
    return <HelpTopicPage key={topic} topic={topicBySlug(topic)!} />;
  },
});

/**
 * The terms of use and the privacy notice (ADR-0042): public, like the guide, so they can be
 * read before signing in; an earlier version by `?version=`.
 */
const legalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/legal',
  component: LegalLayout,
});

const legalDocumentRoute = createRoute({
  getParentRoute: () => legalRoute,
  path: '/$slug',
  params: {
    parse: ({ slug }) => {
      if (!documentBySlug(slug)) throw notFound();
      return { slug };
    },
    stringify: ({ slug }) => ({ slug }),
  },
  validateSearch: (search: Record<string, unknown>): { version?: number } => {
    const version = Number(search['version']);
    return Number.isInteger(version) && version > 0 ? { version } : {};
  },
  component: function LegalDocumentRoute() {
    const { slug } = legalDocumentRoute.useParams();
    const { version } = legalDocumentRoute.useSearch();
    return <LegalPage document={documentBySlug(slug)!} version={version} />;
  },
});

/**
 * Where a receipt's QR code leads (ADR-0044): public, for whoever holds the paper. The folio
 * and the fingerprint travel in the path; the API checks them.
 */
const verifyReceiptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verificar/$folio/$code',
  params: {
    parse: ({ folio, code }) => {
      const parsed = receiptVerificationQuerySchema.safeParse({ folio, code });
      if (!parsed.success) throw notFound();
      return parsed.data;
    },
    stringify: ({ folio, code }) => ({ folio: String(folio), code }),
  },
  component: function VerifyReceiptRoute() {
    const { folio, code } = verifyReceiptRoute.useParams();
    return <VerifyReceiptPage folio={folio} code={code} />;
  },
});

/** Everything below requires a session. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context, location }) => {
    const user = await context.session.restore();
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } });
    if (user.mustChangePassword && location.pathname !== CHANGE_PASSWORD) {
      throw redirect({ to: CHANGE_PASSWORD });
    }
    return { user };
  },
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: HomePage,
});

const accountRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account',
  component: AccountPage,
});

/** Where the confirmation email leads; the login brings the user back here, link included. */
const confirmEmailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/email/confirm',
  component: ConfirmEmailPage,
});

const changePasswordRoute = createRoute({
  getParentRoute: () => appRoute,
  path: CHANGE_PASSWORD,
  component: ChangePasswordPage,
});

/** The book opens on the current month in the building. */
const bookIndexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/book',
  beforeLoad: () => {
    throw redirect({ to: '/book/$month', params: { month: buildingToday().slice(0, 7) } });
  },
});

const bookRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/book/$month',
  params: {
    parse: ({ month }) => {
      if (!yearMonthSchema.safeParse(month).success) throw notFound();
      return { month };
    },
    stringify: ({ month }) => ({ month }),
  },
  // The rows' filters (`?depto=301&tipo=UNIT_PAYMENT&q=agua`): they stay from month to month.
  validateSearch: movementFiltersFrom,
  component: function BookRoute() {
    const { month } = bookRoute.useParams();
    const navigate = bookRoute.useNavigate();
    return (
      <BookPage
        key={month}
        month={month}
        filters={bookRoute.useSearch()}
        onFiltersChange={(search) => void navigate({ search, replace: true })}
      />
    );
  },
});

/** Every month since the books started. */
const historyRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/history',
  component: HistoryPage,
});

/** The summary of a year, or of up to 24 months (phase 28); the period stays in the address. */
const summaryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/history/summary',
  validateSearch: (search: Record<string, unknown>): { from?: string; to?: string } => ({
    ...(typeof search['from'] === 'string' && { from: search['from'] }),
    ...(typeof search['to'] === 'string' && { to: search['to'] }),
  }),
  component: function SummaryRoute() {
    const navigate = summaryRoute.useNavigate();
    const period = periodFrom(summaryRoute.useSearch(), buildingToday().slice(0, 7));
    return (
      <SummaryPage
        period={period}
        onPeriodChange={(next) => void navigate({ search: next, replace: true })}
      />
    );
  },
});

const accountsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/accounts',
  component: AccountsPage,
});

const accountStatementRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/accounts/$unit',
  params: {
    parse: ({ unit }) => {
      const number = Number(unit);
      if (!(UNIT_NUMBERS as readonly number[]).includes(number)) throw notFound();
      return { unit: number };
    },
    stringify: ({ unit }) => ({ unit: String(unit) }),
  },
  component: function AccountRoute() {
    return <AccountStatementPage unit={accountStatementRoute.useParams().unit} />;
  },
});

/** The building's notices (ADR-0034): everyone reads them, the shift administrator writes them. */
const noticesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/notices',
  component: NoticesPage,
});

/** The house rules and the agreements (ADR-0037): everyone with a session reads them. */
const rulesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/rules',
  component: RulesPage,
});

const documentRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/rules/$slug',
  params: {
    parse: ({ slug }) => {
      if (!isDocumentSlug(slug)) throw notFound();
      return { slug };
    },
    stringify: ({ slug }) => ({ slug }),
  },
  component: function DocumentRoute() {
    return <DocumentPage slug={documentRoute.useParams().slug} />;
  },
});

/** A reform and its vote (ADR-0038): public once published, a draft only to its proposer. */
const reformRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/rules/$slug/reforms/$id',
  params: {
    parse: ({ slug, id }) => {
      if (!isDocumentSlug(slug)) throw notFound();
      return { slug, id };
    },
    stringify: ({ slug, id }) => ({ slug, id }),
  },
  component: function ReformRoute() {
    const { slug, id } = reformRoute.useParams();
    return <ReformPage key={id} slug={slug} id={id} />;
  },
});

/** A parameter's reform: a rate or a rule of the votes, voted and then applied (ADR-0038). */
const parameterReformRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/parameters/reforms/$id',
  component: function ParameterReformRoute() {
    const { id } = parameterReformRoute.useParams();
    return <ReformPage key={id} id={id} />;
  },
});

const moreRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/more',
  component: MorePage,
});

/** Who made DepAdmin, its version, license and public code (phase 40). */
const aboutRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/about',
  component: AboutPage,
});

const shiftsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/shifts',
  component: ShiftsPage,
});

/** What happens in the building each day of a month (phase 29); the month is in the address. */
const activityCalendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/shifts/calendar',
  validateSearch: (search: Record<string, unknown>): { month?: string } =>
    typeof search['month'] === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(search['month'])
      ? { month: search['month'] }
      : {},
  component: function ActivityCalendarRoute() {
    const navigate = activityCalendarRoute.useNavigate();
    const thisMonth = buildingToday().slice(0, 7);
    const { month = thisMonth } = activityCalendarRoute.useSearch();
    return (
      <ActivityCalendarPage
        month={month}
        thisMonth={thisMonth}
        onMonthChange={(next) => void navigate({ search: { month: next }, replace: true })}
      />
    );
  },
});

/** What the building agreed (its rates): everyone reads it, the shift administrator changes it. */
const parametersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/parameters',
  component: ParametersPage,
});

/** The agenda (phase 34): the owners and the superadmin; a read-only user goes home. */
const contactsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/contacts',
  beforeLoad: ({ context }) => {
    if (context.user.role === 'READER') throw redirect({ to: '/' });
  },
  component: ContactsPage,
});

/** Utilities for everyone, apart from the books. */
const toolsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tools',
  component: ToolsPage,
});

const cashCounterRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tools/cash',
  component: CashCounterPage,
});

/** The superadmin's tools. */
const adminRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/admin',
  beforeLoad: ({ context }) => {
    if (context.user.role !== 'SUPERADMIN') throw redirect({ to: '/' });
  },
  component: Outlet,
});

const adminIndexRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/',
  component: AdminPage,
});

const usersRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/users',
  component: UsersPage,
});

/** Palettes of accents by date (phase 30b): the superadmin's, like the rest of /admin. */
const palettesRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/palettes',
  component: PalettesPage,
});

/** The terms of use and the privacy notice: the superadmin publishes them (ADR-0042). */
const legalAdminRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/legal',
  component: LegalAdminPage,
});

const unitsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/units',
  component: UnitsPage,
});

/** Its filters live in the URL, so they survive a reload and the back button. */
const auditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/audit',
  validateSearch: auditFiltersFrom,
  component: function AuditRoute() {
    const navigate = auditRoute.useNavigate();
    return (
      <AuditLogPage
        filters={auditRoute.useSearch()}
        onFiltersChange={(search) => void navigate({ search, replace: true })}
      />
    );
  },
});

const reportingStartRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/start',
  component: ReportingStartPage,
});

const openingBalancesRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/opening',
  component: OpeningBalancesPage,
});

/** The building's history: the books start with it, and it is checked month by month (ADR-0023). */
const historyReviewRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/history',
  component: HistoryReviewPage,
});

/** A month of the history is reviewed in the book, like any other (ADR-0023). */
const historicalMonthRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: '/history/$month',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/book/$month', params: { month: params.month } });
  },
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  unsubscribeRoute,
  helpRoute.addChildren([helpIndexRoute, helpGlossaryRoute, helpTopicRoute]),
  legalRoute.addChildren([legalDocumentRoute]),
  verifyReceiptRoute,
  appRoute.addChildren([
    homeRoute,
    bookIndexRoute,
    bookRoute,
    historyRoute,
    summaryRoute,
    accountsRoute,
    accountStatementRoute,
    noticesRoute,
    rulesRoute,
    documentRoute,
    reformRoute,
    parameterReformRoute,
    moreRoute,
    aboutRoute,
    shiftsRoute,
    activityCalendarRoute,
    auditRoute,
    parametersRoute,
    contactsRoute,
    toolsRoute,
    cashCounterRoute,
    accountRoute,
    confirmEmailRoute,
    changePasswordRoute,
    adminRoute.addChildren([
      adminIndexRoute,
      usersRoute,
      palettesRoute,
      legalAdminRoute,
      unitsRoute,
      reportingStartRoute,
      openingBalancesRoute,
      historyReviewRoute,
      historicalMonthRoute,
    ]),
  ]),
]);

export function createAppRouter(context: RouterContext, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context,
    ...(history && { history }),
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
