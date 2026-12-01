import { z } from 'zod';
import { loginRequestSchema, newPasswordSchema, type Role } from './auth.js';

/** Email and password recovery (ADR-0033). */

export const EMAIL_MAX_LENGTH = 254;

/** An address as it is stored: lowercase, without spaces around. */
export const emailAddressSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Escribe un correo')
  .max(EMAIL_MAX_LENGTH, 'Ese correo es demasiado largo')
  .pipe(z.email('Escribe un correo válido, como nombre@ejemplo.com'));

/**
 * The emails a user may turn off (ADR-0034, ADR-0035). Security notices always go out.
 * - `NOTICES`: the building's notices.
 * - `PAYMENT_REMINDERS`: what a depto has to pay, on the 1st.
 * - `SHIFT_REMINDERS`: closing months and handing the shift over, for whoever must.
 */
export const emailTopicSchema = z.enum([
  'NOTICES',
  'PAYMENT_REMINDERS',
  'SHIFT_REMINDERS',
  'VOTES',
]);
export type EmailTopic = z.infer<typeof emailTopicSchema>;

/**
 * The topics that can reach an account, so _Mi cuenta_ offers only those: the payment
 * reminders go to the accounts of a depto (its owner and its read-only users), the shift's
 * to the owners and to the superadmin (a month left open), and notices and votes to everyone
 * (a reform to vote on reaches the owners; its result, everyone).
 */
export function emailTopicsFor(account: { role: Role; unit: number | null }): EmailTopic[] {
  switch (account.role) {
    case 'OWNER':
      return ['NOTICES', 'PAYMENT_REMINDERS', 'SHIFT_REMINDERS', 'VOTES'];
    case 'SUPERADMIN':
      return ['NOTICES', 'SHIFT_REMINDERS', 'VOTES'];
    case 'READER':
      return account.unit === null
        ? ['NOTICES', 'VOTES']
        : ['NOTICES', 'PAYMENT_REMINDERS', 'VOTES'];
  }
}

/**
 * `GET /api/account/email`: the confirmed address, the one waiting, if any, and the optional
 * emails turned off.
 */
export const accountEmailSchema = z.object({
  email: z.string().nullable(),
  pendingEmail: z.string().nullable(),
  optOuts: z.array(emailTopicSchema),
});
export type AccountEmail = z.infer<typeof accountEmailSchema>;

/** `PUT /api/account/email`: an address to confirm (the same one again sends a new link). */
export const changeEmailRequestSchema = z.object({ email: emailAddressSchema });
export type ChangeEmailRequest = z.infer<typeof changeEmailRequestSchema>;

/** `PUT /api/users/:id/email`: the superadmin captures or removes (null) someone's email. */
export const userEmailRequestSchema = z.object({ email: emailAddressSchema.nullable() });
export type UserEmailRequest = z.infer<typeof userEmailRequestSchema>;

/** `PUT /api/account/email/topics/:topic`: whether to get those emails. */
export const emailTopicParamsSchema = z.object({ topic: emailTopicSchema });
export type EmailTopicParams = z.infer<typeof emailTopicParamsSchema>;
export const emailTopicRequestSchema = z.object({ receive: z.boolean() });
export type EmailTopicRequest = z.infer<typeof emailTopicRequestSchema>;

/** A link's secret, as it comes after the `#` of the address. */
export const linkTokenSchema = z.string().trim().min(1).max(200);

export const emailLinkRequestSchema = z.object({ token: linkTokenSchema });
export type EmailLinkRequest = z.infer<typeof emailLinkRequestSchema>;

/** `GET /api/auth/password-recovery`: whether the app can send recovery links now. */
export const passwordRecoveryAvailabilitySchema = z.object({ available: z.boolean() });
export type PasswordRecoveryAvailability = z.infer<typeof passwordRecoveryAvailabilitySchema>;

/** `POST /api/auth/password-recovery`: always answered the same way. */
export const passwordRecoveryRequestSchema = loginRequestSchema.pick({ username: true });
export type PasswordRecoveryRequest = z.infer<typeof passwordRecoveryRequestSchema>;

/** `POST /api/auth/password-recovery/check`: the account a working link is for. */
export const recoveryLinkResponseSchema = z.object({ username: z.string() });
export type RecoveryLinkResponse = z.infer<typeof recoveryLinkResponseSchema>;

/** `POST /api/auth/password-recovery/complete`. */
export const completeRecoveryRequestSchema = z.object({
  token: linkTokenSchema,
  newPassword: newPasswordSchema,
});
export type CompleteRecoveryRequest = z.infer<typeof completeRecoveryRequestSchema>;

/** `POST /api/email/unsubscribe/:token`, from the link at the foot of an email. */
export const unsubscribeParamsSchema = z.object({ token: linkTokenSchema });
export type UnsubscribeParams = z.infer<typeof unsubscribeParamsSchema>;

/** The accounts of that address that no longer get those emails. */
export const unsubscribeResponseSchema = z.object({
  topic: emailTopicSchema,
  accounts: z.array(z.string()),
});
export type UnsubscribeResponse = z.infer<typeof unsubscribeResponseSchema>;
