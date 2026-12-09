import type { LanguageCode } from '../../types/stockbridge';

/**
 * Formats integer XAF (FCFA) amounts cleanly with locale-appropriate grouping.
 */
export function formatXaf(amount: number, lang: LanguageCode = 'en'): string {
  const safeInt = Math.round(Number.isFinite(amount) ? amount : 0);
  const formatted = new Intl.NumberFormat(lang === 'fr' ? 'fr-CM' : 'en-CM', {
    maximumFractionDigits: 0,
  }).format(safeInt);
  return `${formatted} FCFA`;
}

/**
 * Formats an ISO UTC timestamp in the configured business timezone (default Africa/Douala).
 */
export function formatDateTime(
  isoString: string,
  lang: LanguageCode = 'en',
  timezone = 'Africa/Douala'
): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return new Date(isoString).toLocaleString();
  }
}

export function formatShortDate(
  isoString: string,
  lang: LanguageCode = 'en',
  timezone = 'Africa/Douala'
): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(date);
  } catch {
    return isoString;
  }
}
