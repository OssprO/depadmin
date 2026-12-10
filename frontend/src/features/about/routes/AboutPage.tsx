import {
  ArrowSquareOutIcon,
  BookOpenTextIcon,
  CodeIcon,
  ScalesIcon,
  ShieldCheckIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { healthQueryOptions } from '@/features/system-status/api';
import { ABOUT } from '../about';

const LINK = 'font-medium underline underline-offset-4';

/** A link that leaves the app: it opens apart, and says so to screen readers. */
function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium underline underline-offset-4"
    >
      {children}
      <ArrowSquareOutIcon aria-hidden className="size-3.5" />
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}

/** One fact about the app, with its icon; the icon only adorns it. */
function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <li
      aria-label={label}
      className="flex items-start gap-3 py-3 [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0"
    >
      {icon}
      <div className="flex flex-col gap-0.5">{children}</div>
    </li>
  );
}

/**
 * Who made DepAdmin, its version, its license and its public code (phase 40): the building
 * can see how the app computes what it shows.
 */
export function AboutPage() {
  const health = useQuery(healthQueryOptions);
  const version = health.data?.version;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-lg font-bold">Acerca de DepAdmin</h1>
        <p className="text-xs/relaxed text-muted-foreground">
          La administración del Edificio Correspondencia 63, en una app: el libro de cada mes, los
          turnos, las cuentas de cada depto, los avisos y el reglamento.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>DepAdmin{version ? ` ${version}` : ''}</h2>
          </CardTitle>
          <CardDescription>Hecho en México por {ABOUT.author}.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            <Row icon={<UserIcon aria-hidden />} label="Autor">
              <span>{ABOUT.author}</span>
              <span className="text-muted-foreground">
                Diseño, desarrollo y operación, desde {ABOUT.since}.
              </span>
            </Row>
            <Row icon={<CodeIcon aria-hidden />} label="Código fuente">
              <OutLink href={ABOUT.repository}>Código fuente en GitHub</OutLink>
              <span className="text-muted-foreground">
                Es público: cualquiera puede revisar cómo calcula la app las cuotas, los saldos y
                los turnos.
              </span>
            </Row>
            <Row icon={<BookOpenTextIcon aria-hidden />} label="Manual técnico">
              <OutLink href={ABOUT.technicalManual}>Manual técnico en PDF</OutLink>
              <span className="text-muted-foreground">
                Cómo está hecha la app: arquitectura, datos, API, seguridad y despliegue. Para quien
                la mantenga.
              </span>
            </Row>
            <Row icon={<ScalesIcon aria-hidden />} label="Licencia">
              <OutLink href={ABOUT.licenseUrl}>Licencia {ABOUT.license}</OutLink>
              <span className="text-muted-foreground">Software libre.</span>
            </Row>
            <Row icon={<ShieldCheckIcon aria-hidden />} label="Términos y privacidad">
              <span className="flex flex-wrap gap-x-3">
                <Link to="/legal/$slug" params={{ slug: 'terms' }} className={LINK}>
                  Términos de uso
                </Link>
                <Link to="/legal/$slug" params={{ slug: 'privacy' }} className={LINK}>
                  Aviso de privacidad
                </Link>
              </span>
              <span className="text-muted-foreground">
                Cómo se usa la app y qué pasa con tus datos.
              </span>
            </Row>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
