import { ListBulletsIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import { GLOSSARY } from '../guide';

/** The words the app uses, explained, as at the end of the manual. */
export function HelpGlossaryPage() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl font-bold">Glosario</h1>
        <p className="text-lg/relaxed">Las palabras que usan la app y esta guía.</p>
      </div>
      <dl className="flex flex-col divide-y border-y">
        {GLOSSARY.map((entry) => (
          <div key={entry.term} className="flex flex-col gap-1 py-3">
            <dt className="text-lg font-semibold">{entry.term}</dt>
            <dd className="text-lg/relaxed">{entry.meaning}</dd>
          </div>
        ))}
      </dl>
      <Link
        to="/help"
        className={buttonVariants({ variant: 'outline', size: 'lg', className: 'self-start' })}
      >
        <ListBulletsIcon /> Todas las tareas
      </Link>
    </>
  );
}
