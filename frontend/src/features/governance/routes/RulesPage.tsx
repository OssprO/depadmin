import { HandshakeIcon, ScrollIcon } from '@phosphor-icons/react';
import { MenuEntry, MenuList } from '@/components/MenuList';
import { DOCUMENTS } from '../labels';

/** The building's two documents (ADR-0037): everyone with a session reads them. */
export function RulesPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Reglamento</h1>
      <MenuList>
        <MenuEntry
          to="/rules/$slug"
          params={{ slug: 'house-rules' }}
          icon={<ScrollIcon />}
          title={DOCUMENTS['house-rules'].title}
          description={DOCUMENTS['house-rules'].description}
        />
        <MenuEntry
          to="/rules/$slug"
          params={{ slug: 'agreements' }}
          icon={<HandshakeIcon />}
          title={DOCUMENTS.agreements.title}
          description={DOCUMENTS.agreements.description}
        />
      </MenuList>
    </div>
  );
}
