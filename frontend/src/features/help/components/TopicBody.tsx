import { Fragment } from 'react';
import type { GuideTopic } from '../guide';
import { shotUrl } from '../guide';

/**
 * A guide's sentence with the names it quotes (buttons, screens, «Más») in bold, so a step
 * can be skimmed for what to tap.
 */
export function GuideText({ text }: { text: string }) {
  return text.split(/(«[^«»]+»)/).map((part, index) =>
    part.startsWith('«') ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

/** A topic's steps, numbered, each with its screenshot; then its tips. */
export function TopicBody({ topic }: { topic: GuideTopic }) {
  return (
    <div className="flex flex-col gap-6">
      {topic.intro && (
        <p className="text-lg/relaxed">
          <GuideText text={topic.intro} />
        </p>
      )}
      {topic.sections.map((section, index) => (
        <section key={section.heading ?? index} className="flex flex-col gap-4">
          {section.heading && <h2 className="font-heading text-lg font-bold">{section.heading}</h2>}
          <ol className="flex flex-col gap-8">
            {section.steps.map((step, number) => (
              <li key={step.text} className="flex gap-4">
                <span
                  aria-hidden
                  className="flex size-9 shrink-0 items-center justify-center bg-primary text-lg font-bold text-primary-foreground"
                >
                  {number + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <p className="text-lg/relaxed">
                    <GuideText text={step.text} />
                  </p>
                  {step.shot && (
                    // Taken at twice the phone's size: `2x` shows them as big as on the phone.
                    <img
                      src={shotUrl(step.shot)}
                      srcSet={`${shotUrl(step.shot)} 2x`}
                      alt={step.alt ?? ''}
                      loading="lazy"
                      className="max-w-full self-start border"
                    />
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {topic.tips && (
        <aside aria-label="Consejos" className="flex flex-col gap-2 border-l-4 border-primary pl-4">
          {topic.tips.map((tip) => (
            <p key={tip} className="text-lg/relaxed">
              <GuideText text={tip} />
            </p>
          ))}
        </aside>
      )}
    </div>
  );
}
