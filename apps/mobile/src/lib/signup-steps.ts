/**
 * The one first-run sequence (review 2026-12-20): 1 e-mail with its code, 2 the plan, 3 how we reach
 * you (notifications, then the optional SMS number inside the same step). The welcome screen is the
 * finish, not a counted step. Face ID offer in between is no step either.
 */
export const SIGNUP_STEPS = 3;
export const SIGNUP_STEP = { email: 1, plan: 2, alerts: 3 } as const;
/**
 * Pay first (plan 2026-12-20, controller ruling): the same three steps in the other order: 1 the plan
 * (bought before any e-mail), 2 „Konto sichern“ (the e-mail with its code), 3 how we reach you.
 */
export const PAY_FIRST_STEP = { plan: 1, secure: 2, alerts: 3 } as const;
