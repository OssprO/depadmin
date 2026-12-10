import { BookOpenIcon, CaretRightIcon, FilePdfIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { GUIDE, MANUAL_PDF } from '../guide';

/** The guide's tasks, part by part (one per kind of account), its glossary and the manual. */
export function HelpPage() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl font-bold">Ayuda</h1>
        <p className="text-lg/relaxed">
          Elige lo que quieres hacer. Cada tarea va paso por paso, con la pantalla que vas a ver.
          Empieza por la primera parte; las demás son según tu cuenta.
        </p>
      </div>
      {GUIDE.map((part, index) => (
        <section
          key={part.slug}
          aria-labelledby={`part-${part.slug}`}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-1">
            <h2 id={`part-${part.slug}`} className="font-heading text-xl font-bold">
              {index + 1}. {part.title}
            </h2>
            <p className="text-muted-foreground">{part.audience}</p>
          </div>
          <Card>
            <CardContent>
              <ul className="divide-y">
                {part.topics.map((topic) => (
                  <li key={topic.slug}>
                    <Link
                      to="/help/$topic"
                      params={{ topic: topic.slug }}
                      className="flex items-center gap-3 py-4"
                    >
                      <span className="flex flex-1 flex-col gap-1">
                        <span className="text-lg font-medium">{topic.title}</span>
                        <span className="text-muted-foreground">{topic.summary}</span>
                      </span>
                      <CaretRightIcon className="size-6 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      ))}
      <Link
        to="/help/glossary"
        className={buttonVariants({ variant: 'outline', size: 'lg', className: 'self-start' })}
      >
        <BookOpenIcon /> Glosario: las palabras de la app
      </Link>
      <a
        href={MANUAL_PDF}
        download
        className={buttonVariants({ variant: 'outline', size: 'lg', className: 'self-start' })}
      >
        <FilePdfIcon /> Descargar el manual en PDF
      </a>
      <p className="text-muted-foreground">
        El manual tiene todo lo de esta guía, para leerlo o imprimirlo. Para compartirlo, por
        ejemplo por WhatsApp, descárgalo y mándalo como documento.
      </p>
    </>
  );
}
