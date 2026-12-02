import { Link } from '@tanstack/react-router';

/** The foot of the menus: whose app this is, and where to read more about it. */
export function MadeIn() {
  return (
    <p className="text-xs text-muted-foreground">
      <Link to="/about" className="underline-offset-4 hover:underline">
        DepAdmin
      </Link>{' '}
      · Hecho en México
    </p>
  );
}
