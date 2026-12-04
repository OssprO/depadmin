/** Mexico City, Guadalajara and Monterrey dial a 2-digit area code; the rest, 3. */
const TWO_DIGIT_AREAS = ['55', '56', '33', '81'];

/** «55 1234 5678», «222 123 4567». */
export function formatPhone(digits: string): string {
  return TWO_DIGIT_AREAS.includes(digits.slice(0, 2))
    ? `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`
    : `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

/** Opens the phone's dialer. */
export const callLink = (digits: string) => `tel:+52${digits}`;

/** Opens the chat in WhatsApp, on the phone or the web. */
export const whatsAppChat = (digits: string) => `https://wa.me/52${digits}`;
