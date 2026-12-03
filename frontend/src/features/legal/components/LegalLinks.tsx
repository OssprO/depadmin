import { Link } from '@tanstack/react-router';
import { LEGAL_SLUGS } from '../labels';

const linkClass = 'font-medium text-foreground underline underline-offset-4';

/** «Términos de uso · Aviso de privacidad», readable before signing in (ADR-0042). */
export function LegalLinks() {
  return (
    <nav aria-label="Documentos legales">
      <Link to="/legal/$slug" params={{ slug: LEGAL_SLUGS.TERMS_OF_USE }} className={linkClass}>
        Términos de uso
      </Link>
      <span aria-hidden> · </span>
      <Link to="/legal/$slug" params={{ slug: LEGAL_SLUGS.PRIVACY_NOTICE }} className={linkClass}>
        Aviso de privacidad
      </Link>
    </nav>
  );
}
