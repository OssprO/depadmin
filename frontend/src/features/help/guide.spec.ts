import { describe, expect, it } from 'vitest';
import { GLOSSARY, GUIDE, partOf, topicBySlug, TOPICS } from './guide';

// The screenshots the guide shows, as e2e/guide/ saves them (only the names matter here).
const saved = Object.keys(import.meta.glob('/public/help/*.png')).map((path) =>
  path.replace(/^\/public\/help\/(.+)\.png$/, '$1'),
);
const steps = TOPICS.flatMap((topic) => topic.sections.flatMap((section) => section.steps));
const shots = steps.flatMap((step) => (step.shot ? [step.shot] : []));

/** Every sentence the guide says, to read what it quotes. */
const sentences = [
  ...GUIDE.map((part) => part.intro),
  ...TOPICS.flatMap((topic) => [topic.intro ?? '', ...(topic.tips ?? [])]),
  ...steps.map((step) => step.text),
];

describe('the guide', () => {
  it('gives every task and every part its own address', () => {
    const slugs = [...GUIDE.map((part) => part.slug), ...TOPICS.map((topic) => topic.slug)];
    expect(new Set(slugs).size).toBe(slugs.length);
    // A static route of the help: no task may take its address.
    expect(topicBySlug('glossary')).toBeUndefined();
  });

  it('has a part for each kind of account, each with its tasks', () => {
    expect(GUIDE.map((part) => part.audience)).toEqual([
      'Para todos',
      'Para todos, también las cuentas de solo lectura',
      'Para cada dueño',
      'Para el dueño que administra',
      'Para el superadmin',
    ]);
    for (const part of GUIDE) expect(part.topics.length).toBeGreaterThan(0);
    for (const topic of TOPICS) expect(partOf(topic).topics).toContain(topic);
  });

  it('has a saved screenshot for every step that shows one, and none left over', () => {
    expect(new Set(shots).size).toBe(shots.length);
    expect([...saved].sort()).toEqual([...shots].sort());
  });

  it('describes every screenshot for screen readers', () => {
    expect(steps.filter((step) => step.shot && !step.alt)).toEqual([]);
  });

  it('only points to tasks and parts that exist', () => {
    const titles = new Set([...TOPICS, ...GUIDE].map((entry) => entry.title));
    const pointers = sentences.flatMap((sentence) =>
      [...sentence.matchAll(/(?:\bve|Lo explica|la parte) «([^«»]+)»/g)].map((match) => match[1]),
    );
    expect(pointers.length).toBeGreaterThan(5);
    expect(pointers.filter((title) => !titles.has(title!))).toEqual([]);
  });

  it('closes every quote it opens, so the names it quotes can be found', () => {
    expect(sentences.filter((sentence) => /«[^»]*«|»[^«]*»/.test(sentence))).toEqual([]);
    expect(
      sentences.filter((sentence) => sentence.split('«').length !== sentence.split('»').length),
    ).toEqual([]);
  });

  it('never says the app is made in Mexico: that is for the menus, not the documents', () => {
    expect(sentences.filter((sentence) => /Hecho en México/i.test(sentence))).toEqual([]);
  });

  it('keeps the glossary in alphabetical order, each word once', () => {
    const terms = GLOSSARY.map((entry) => entry.term);
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, 'es')));
    expect(new Set(terms).size).toBe(terms.length);
  });
});
