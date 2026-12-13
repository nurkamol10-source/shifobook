export const SUPPORTED_LOCALES = ['uz', 'ru', 'en'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'uz';

export const LOCALE_TO_BCP47 = {
  uz: 'uz-UZ',
  ru: 'ru-RU',
  en: 'en-GB',
} as const satisfies Record<SupportedLocale, string>;

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}
