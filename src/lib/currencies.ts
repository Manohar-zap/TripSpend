import type { CurrencyCode } from '../types';

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', locale: 'en-US' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', locale: 'en-AE' },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyInfo> = CURRENCIES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyInfo>
);

export function formatMoney(
  amount: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; decimals?: number }
): string {
  const info = CURRENCY_MAP[currency] ?? CURRENCY_MAP.INR;
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  const decimals = options?.decimals ?? (currency === 'JPY' || isWhole ? 0 : 2);

  if (options?.compact && Math.abs(amount) >= 100000 && currency === 'INR') {
    return `${info.symbol}${(amount / 100000).toFixed(1)}L`;
  }
  if (options?.compact && Math.abs(amount) >= 10000) {
    return `${info.symbol}${(amount / 1000).toFixed(1)}k`;
  }

  const formatted = new Intl.NumberFormat(info.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(amount));

  return `${amount < -0.005 ? '-' : ''}${info.symbol}${formatted}`;
}
