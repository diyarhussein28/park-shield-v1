/**
 * Arabic-Indic (٠–٩) and Eastern Arabic-Indic (۰–۹) digits, typed on an Arabic or Persian keyboard,
 * become ASCII digits; everything else is kept. Codes, postcodes and phone numbers stay usable
 * whatever keyboard the phone has.
 */
export function asciiDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/** Only the digits of the input (after conversion), at most `max`. */
export const digitsOnly = (input: string, max: number) =>
  asciiDigits(input).replace(/\D/g, '').slice(0, max);

/**
 * An e-mail address never contains whitespace; the iOS keyboard adds a space after an accepted word
 * suggestion („name 97@…“), which made the address invalid and kept „Code senden“ grey (owner test
 * 2026-12-20). Every e-mail field drops it while typing (`Field` with the e-mail keyboard).
 */
export const emailInput = (input: string): string => input.replace(/\s+/g, '');

/**
 * A text split after its first sentence (the first „. “), for a long declaration shown as its first
 * sentence with „Mehr lesen“ (the paywall's immediate-start consent, 2026-12-20). Joined with one space
 * the parts give the text back; `rest` is empty when there is no second sentence (no link then).
 */
export function firstSentence(text: string): [first: string, rest: string] {
  const at = text.indexOf('. ');
  if (at < 0) return [text, ''];
  const rest = text.slice(at + 2).trim();
  return rest ? [text.slice(0, at + 1), rest] : [text, ''];
}
