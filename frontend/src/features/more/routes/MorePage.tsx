import { useQuery } from '@tanstack/react-query';
import { MadeIn } from '@/app/MadeIn';
import { moreFor } from '@/app/navigation';
import { MenuEntry, MenuList } from '@/components/MenuList';
import { noticesQueryOptions } from '@/features/notices/api';
import { UnreadBadge } from '@/features/notices/components/UnreadBadge';
import { SystemStatus } from '@/features/system-status/SystemStatus';
import { useCurrentUser } from '@/lib/use-session';

/**
 * Everything that does not fit in the bottom bar, in the menu's groups (phase 40), and the
 * state of the system at its foot.
 */
export function MorePage() {
  const user = useCurrentUser();
  const unread = useQuery(noticesQueryOptions).data?.unread ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-lg font-bold">Más</h1>
      {moreFor(user.role).map((group) => (
        <section key={group.title ?? 'top'} aria-label={group.title ?? 'Principal'}>
          {group.title && (
            <h2 className="pb-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {group.title}
            </h2>
          )}
          <MenuList>
            {group.entries.map((item) => {
              const Icon = item.icon;
              return (
                <MenuEntry
                  key={item.to}
                  to={item.to}
                  icon={<Icon />}
                  title={item.label}
                  description={item.description}
                  badge={item.unreadNotices ? <UnreadBadge count={unread} /> : undefined}
                />
              );
            })}
          </MenuList>
        </section>
      ))}
      <footer className="flex flex-col gap-3 border-t pt-4">
        <SystemStatus />
        <MadeIn />
      </footer>
    </div>
  );
}
