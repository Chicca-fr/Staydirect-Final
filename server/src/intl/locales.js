/**
 * Interface languages supported by StayDirect.
 *
 * The dictionaries themselves live in the client (client/src/i18n) — the server only needs the
 * list to validate profile preferences (`locale`) and to advertise the options in /api/config.
 * `dir` drives right-to-left layout for Arabic.
 */
export const LOCALES = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
];

export const DEFAULT_LOCALE = 'en';

export const LOCALE_CODES = LOCALES.map((l) => l.code);

/** Returns the canonical locale code, or null when unsupported. */
export function normalizeLocale(value) {
  if (typeof value !== 'string') return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0];
  return LOCALE_CODES.includes(base) ? base : null;
}
