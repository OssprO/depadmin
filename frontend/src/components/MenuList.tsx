import { CaretRightIcon } from '@phosphor-icons/react';
import { Link, type LinkProps } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

interface MenuEntryProps {
  readonly to: NonNullable<LinkProps['to']>;
  /** For a screen with parameters, such as `/rules/$slug`. */
  readonly params?: LinkProps['params'];
  readonly icon: ReactNode;
  readonly title: string;
  readonly description: string;
  /** Beside the title (what waits to be read). */
  readonly badge?: ReactNode;
}

export function MenuEntry({ to, params, icon, title, description, badge }: MenuEntryProps) {
  return (
    <li>
      <Link
        to={to}
        {...(params !== undefined && { params })}
        className="flex items-center gap-3 py-3 [&>svg]:size-6"
      >
        {icon}
        <span className="flex flex-1 flex-col">
          <span className="flex items-center gap-2 font-medium">
            {title}
            {badge}
          </span>
          <span className="text-muted-foreground">{description}</span>
        </span>
        <CaretRightIcon className="text-muted-foreground" />
      </Link>
    </li>
  );
}

/** A card of links to other screens, one per row. */
export function MenuList({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardContent>
        <ul className="divide-y">{children}</ul>
      </CardContent>
    </Card>
  );
}
