import { lang } from '@/lib/i18n';

/** German „…“, English “…”. */
export const quoted = (s: string) => (lang() === 'en' ? `“${s}”` : `„${s}“`);
