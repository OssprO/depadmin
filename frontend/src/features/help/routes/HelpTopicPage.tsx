import { CaretRightIcon, ListBulletsIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { buttonVariants } from '@/components/ui/button';
import { TopicBody } from '../components/TopicBody';
import { type GuideTopic, partOf, TOPICS } from '../guide';

/** One task of the guide, under its part, then the way to the next one. */
export function HelpTopicPage({ topic }: { topic: GuideTopic }) {
  const next = TOPICS[TOPICS.indexOf(topic) + 1];
  const part = partOf(topic);
  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">
          {part.title} · {part.audience}
        </p>
        <h1 className="font-heading text-2xl font-bold">{topic.title}</h1>
      </div>
      <TopicBody topic={topic} />
      <nav aria-label="Guía" className="flex flex-col gap-3 border-t pt-6">
        {next && (
          <Link
            to="/help/$topic"
            params={{ topic: next.slug }}
            className={buttonVariants({
              size: 'lg',
              className: 'h-auto min-h-9 justify-between py-2 whitespace-normal',
            })}
          >
            Siguiente: {next.title} <CaretRightIcon />
          </Link>
        )}
        <Link to="/help" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          <ListBulletsIcon /> Todas las tareas
        </Link>
      </nav>
    </>
  );
}
