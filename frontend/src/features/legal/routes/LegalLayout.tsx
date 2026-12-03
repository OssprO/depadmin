import { CaretLeftIcon } from '@phosphor-icons/react';
import { Outlet, useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router';
import { Brand } from '@/components/Brand';
import { Button } from '@/components/ui/button';

/**
 * The legal documents' own shell: public, like the guide, so they can be read before
 * signing in. «Atrás» returns to the previous screen, or to the app (the login, without a
 * session).
 */
export function LegalLayout() {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col">
      <header className="flex flex-col gap-2 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-4 md:px-8">
        <Brand />
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 self-start"
          onClick={() => {
            if (canGoBack) router.history.back();
            else void navigate({ to: '/' });
          }}
        >
          <CaretLeftIcon /> Atrás
        </Button>
      </header>
      <main className="flex flex-1 flex-col gap-6 px-4 pb-10 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}
