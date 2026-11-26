import {OrderRecord} from '../types/controlSheet';

export function normalizeSafePaymentUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildPaystackCheckoutUrl(
  configuredLink: string,
  order: OrderRecord,
  supportEmail?: string
): string | null {
  const safeBase = normalizeSafePaymentUrl(configuredLink);
  if (!safeBase) return null;

  try {
    const url = new URL(safeBase);
    url.searchParams.set('reference', order.order_id);
    url.searchParams.set('amount', String(Math.max(0, Math.round(order.total * 100))));
    if (supportEmail && supportEmail.includes('@')) {
      url.searchParams.set('email', supportEmail.trim());
    }
    return url.toString();
  } catch {
    return safeBase;
  }
}

export function triggerExternalPaymentLink(url: string): boolean {
  const safeUrl = normalizeSafePaymentUrl(url);
  if (!safeUrl) return false;

  const link = document.createElement('a');
  link.href = safeUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
