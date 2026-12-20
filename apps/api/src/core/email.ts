/**
 * Pay first (design 2026-12-20): `users.email` is NULL for a provisional customer until
 * „Konto sichern“. Code paths that can only ever see an account with an address (staff rows, full
 * sessions, Stripe) assert it here instead of falling back to a made-up address. The CHECK
 * `users_email_or_provisional` keeps staff rows non-null; the session filter keeps provisional
 * accounts out of full sessions.
 */
export function requireEmail(email: string | null): string {
  if (email === null) throw new Error('email missing');
  return email;
}
