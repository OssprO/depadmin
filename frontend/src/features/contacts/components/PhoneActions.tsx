import { PhoneIcon, WhatsappLogoIcon } from '@phosphor-icons/react';
import { buttonVariants } from '@/components/ui/button';
import { callLink, formatPhone, whatsAppChat } from '../phone';

/**
 * A phone, and the two ways the building reaches someone: a call, or a WhatsApp chat. The
 * phone's own apps open them, so nothing leaves DepAdmin but the number dialed.
 */
export function PhoneActions({ phone, name }: { readonly phone: string; readonly name: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="tabular-nums">{formatPhone(phone)}</span>
      <a
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
        href={callLink(phone)}
        aria-label={`Llamar a ${name}`}
      >
        <PhoneIcon /> Llamar
      </a>
      <a
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
        href={whatsAppChat(phone)}
        target="_blank"
        rel="noreferrer"
        aria-label={`WhatsApp a ${name}`}
      >
        <WhatsappLogoIcon /> WhatsApp
      </a>
    </div>
  );
}
