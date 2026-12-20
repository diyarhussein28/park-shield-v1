import type { Href } from 'expo-router';

/**
 * The car set-up after the sign-up (redesign 2027, frames 3.1–3.5): 1 the car, 2 its sticker (the
 * order and its confirmation), 3 the sticker test. Its own sequence, separate from the sign-up steps
 * (`signup-steps.ts`); the photo of the car belongs to step 1.
 */
export const CAR_SETUP_STEPS = 3;
export const CAR_SETUP_STEP = { car: 1, sticker: 2, test: 3 } as const;

/** Step 1 is the vehicle route with this id (`/fahrzeug/neu`); real vehicle ids are UUIDs. */
export const NEW_CAR_ID = 'neu';

export const newCarHref: Href = { pathname: '/fahrzeug/[id]', params: { id: NEW_CAR_ID } };

/**
 * Step 1 from a partner-decal claim (`/aktivieren`): the car is created, then the owner goes back to the
 * claim. Their sticker is the partner's, so our sticker order is never offered as step 2.
 */
export const newCarForClaimHref: Href = {
  pathname: '/fahrzeug/[id]',
  params: { id: NEW_CAR_ID, claim: '1' },
};

/** Step 2: the real order confirmation of the print screen, opened at once. */
export const stickerStepHref = (id: string): Href => ({
  pathname: '/fahrzeug/drucken/[id]',
  params: { id, bestellen: '1', setup: '1' },
});

/** The sticker test (step 3 with `setup`; Start's tile and the vehicle open it without). */
export const stickerTestHref = (id: string, setup = false): Href => ({
  pathname: '/fahrzeug/[id]',
  params: setup ? { id, test: '1', setup: '1' } : { id, test: '1' },
});
