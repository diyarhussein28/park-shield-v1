import type { Env } from '../config/env';
import { normalizeEmail } from '../core/crypto';

/**
 * App Review login (2026-11-30): Apple's and Google's reviewers cannot receive our sign-in e-mail or
 * an SMS to a German mobile number, so one configured address signs in with a fixed 6-digit code and
 * confirms one configured number with the same code. Nothing is sent to either. Everything else stays
 * as for every customer: the same rate limits, the 5 wrong-code limit per request, the 15-minute expiry.
 * Off unless all of REVIEW_LOGIN_EMAIL, REVIEW_LOGIN_CODE and REVIEW_LOGIN_PHONE are set.
 */
export interface ReviewLogin {
  email: string;
  code: string;
  phone: string;
}

export function reviewLogin(env: Env): ReviewLogin | null {
  const email = env.REVIEW_LOGIN_EMAIL ? normalizeEmail(env.REVIEW_LOGIN_EMAIL) : '';
  if (!email || !env.REVIEW_LOGIN_CODE || !env.REVIEW_LOGIN_PHONE) return null;
  return { email, code: env.REVIEW_LOGIN_CODE, phone: env.REVIEW_LOGIN_PHONE };
}

/** True only for the configured review address (always false while the review login is off). */
export function isReviewAccount(env: Env, email: string): boolean {
  const r = reviewLogin(env);
  return r !== null && normalizeEmail(email) === r.email;
}
