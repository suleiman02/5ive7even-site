import {OrderRecord} from '../types/controlSheet';

const PENDING_PAYSTACK_STORAGE_KEY = '5ive7even_pending_paystack';

export interface PendingPaystackAttempt {
  orderId: string;
  reference: string;
  total: number;
  mode: 'api' | 'link';
  createdAt: number;
}

export interface ParsedPaystackCallback {
  isCallback: boolean;
  orderId: string | null;
  reference: string | null;
  statusParam: string | null;
}

export function normalizeSafePaymentUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isPaystackUrl(rawUrl: string): boolean {
  const safe = normalizeSafePaymentUrl(rawUrl);
  if (!safe) return false;
  try {
    const host = new URL(safe).hostname.toLowerCase();
    return (
      host === 'paystack.com' ||
      host.endsWith('.paystack.com') ||
      host === 'paystack.shop' ||
      host.endsWith('.paystack.shop')
    );
  } catch {
    return false;
  }
}

export function generatePaystackAttemptReference(orderId: string): string {
  const cleanOrder = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30) || '57';
  const suffix = Date.now().toString(36).toUpperCase().slice(-4);
  return `${cleanOrder}-${suffix}`;
}

export function buildPaystackCallbackUrl(orderId?: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.pathname || '/', window.location.origin);
  url.searchParams.set('paystack_callback', '1');
  if (orderId) {
    url.searchParams.set('order_id', orderId);
  }
  return url.toString();
}

export function isEmbeddedViewport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function buildPaystackCheckoutUrl(
  configuredLink: string,
  order: OrderRecord,
  customerEmail?: string,
  referenceOverride?: string,
  callbackUrlOverride?: string
): string | null {
  const safeBase = normalizeSafePaymentUrl(configuredLink);
  if (!safeBase) return null;

  try {
    const url = new URL(safeBase);
    const ref =
      referenceOverride?.trim() ||
      order.payment_reference?.trim() ||
      order.order_id;
    // Paystack Payment Pages (paystack.com/pay/...) expect amount in Naira (NOT kobo)
    const totalNaira = Math.max(0, Math.round(order.total));
    const resolvedEmail =
      (customerEmail && customerEmail.includes('@') ? customerEmail.trim() : '') ||
      (order.userEmail && order.userEmail.includes('@') ? order.userEmail.trim() : '');

    const nameParts = order.customer_name.trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ');

    const readOnlyFields: string[] = [];
    url.searchParams.set('reference', ref);
    if (totalNaira > 0) {
      url.searchParams.set('amount', String(totalNaira));
      readOnlyFields.push('amount');
    }
    if (resolvedEmail) {
      url.searchParams.set('email', resolvedEmail);
      readOnlyFields.push('email');
    } else {
      url.searchParams.set('email', 'guest@5ive7even.com');
    }
    if (firstName) {
      url.searchParams.set('first_name', firstName);
      readOnlyFields.push('first_name');
    }
    if (lastName) {
      url.searchParams.set('last_name', lastName);
      readOnlyFields.push('last_name');
    }
    if (order.phone.trim()) {
      url.searchParams.set('phone', order.phone.trim());
    }
    if (readOnlyFields.length > 0) {
      url.searchParams.set('read-only', readOnlyFields.join(','));
    }

    const callbackUrl =
      callbackUrlOverride || buildPaystackCallbackUrl(order.order_id);
    if (callbackUrl) {
      url.searchParams.set('callback_url', callbackUrl);
    }

    return url.toString().replace(/read-only=([^&]+)/, (_m, val: string) => {
      return `read-only=${val.replace(/%2C/gi, ',')}`;
    });
  } catch {
    return safeBase;
  }
}

export function navigateToPaystackCheckout(
  url: string
): 'same_tab' | 'new_tab' | 'invalid' {
  const safeUrl = normalizeSafePaymentUrl(url);
  if (!safeUrl || typeof window === 'undefined') return 'invalid';

  if (!isEmbeddedViewport()) {
    window.location.assign(safeUrl);
    return 'same_tab';
  }

  const link = document.createElement('a');
  link.href = safeUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.position = 'fixed';
  link.style.opacity = '0';
  link.style.pointerEvents = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
  }, 1500);
  return 'new_tab';
}

export function savePendingPaystackAttempt(attempt: PendingPaystackAttempt): void {
  try {
    localStorage.setItem(PENDING_PAYSTACK_STORAGE_KEY, JSON.stringify(attempt));
  } catch {
    // ignore storage errors
  }
}

export function readPendingPaystackAttempt(): PendingPaystackAttempt | null {
  try {
    const raw = localStorage.getItem(PENDING_PAYSTACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPaystackAttempt>;
    if (!parsed || typeof parsed.orderId !== 'string') return null;
    // Expire pending attempts older than 2 hours
    if (
      typeof parsed.createdAt === 'number' &&
      Date.now() - parsed.createdAt > 2 * 60 * 60 * 1000
    ) {
      localStorage.removeItem(PENDING_PAYSTACK_STORAGE_KEY);
      return null;
    }
    return {
      orderId: parsed.orderId,
      reference: typeof parsed.reference === 'string' ? parsed.reference : '',
      total: Number(parsed.total) || 0,
      mode: parsed.mode === 'api' ? 'api' : 'link',
      createdAt: Number(parsed.createdAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearPendingPaystackAttempt(): void {
  try {
    localStorage.removeItem(PENDING_PAYSTACK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function parsePaystackCallbackFromLocation(): ParsedPaystackCallback {
  if (typeof window === 'undefined') {
    return {isCallback: false, orderId: null, reference: null, statusParam: null};
  }
  const params = new URLSearchParams(window.location.search);
  const reference =
    params.get('reference')?.trim() || params.get('trxref')?.trim() || null;
  const orderId = params.get('order_id')?.trim() || null;
  const statusParam = params.get('status')?.trim()?.toLowerCase() || null;
  const isCallback =
    params.get('paystack_callback') === '1' ||
    Boolean(reference) ||
    Boolean(orderId);

  return {
    isCallback,
    orderId,
    reference,
    statusParam,
  };
}
