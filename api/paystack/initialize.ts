interface ApiRequest {
  method?: string;
  body?: Record<string, unknown> | string;
  headers: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function getPaystackSecretKey(): string | null {
  const key = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (
    !key ||
    key === 'MY_PAYSTACK_SECRET_KEY' ||
    !/^sk_(live|test)_[a-zA-Z0-9]{12,}$/.test(key)
  ) {
    return null;
  }
  return key;
}

function getHeader(req: ApiRequest, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] || '';
  return raw || '';
}

function resolveSafeAppOrigin(req: ApiRequest, clientOrigin?: string): string {
  let refererOrigin = '';
  const referer = getHeader(req, 'referer').trim();
  if (referer) {
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = '';
    }
  }
  const hostHeader = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  const protoHeader = getHeader(req, 'x-forwarded-proto') || 'https';

  const candidates = [
    typeof clientOrigin === 'string' ? clientOrigin.trim() : '',
    getHeader(req, 'origin').trim(),
    refererOrigin,
    (process.env.APP_URL || '').trim(),
    hostHeader ? `${protoHeader}://${hostHeader}` : '',
  ];

  for (const raw of candidates) {
    if (!raw || raw === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !parsed.username &&
        !parsed.password &&
        !host.endsWith('paystack.com') &&
        !host.endsWith('paystack.shop')
      ) {
        return parsed.origin;
      }
    } catch {
      // skip invalid candidate
    }
  }
  return 'http://localhost:3000';
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    const raw = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    const isBadFormat = Boolean(raw && raw !== 'MY_PAYSTACK_SECRET_KEY');
    res.status(503).json({
      configured: false,
      invalidKey: isBadFormat,
      error: isBadFormat
        ? 'Server Paystack API key format is invalid (expected sk_live_... or sk_test_...).'
        : 'Paystack API key is not configured on the server.',
    });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      body = {};
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body;
  }

  const rawOrderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const orderId = rawOrderId.replace(/^#/, '');
  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(orderId)) {
    res.status(400).json({error: 'Invalid order identifier.'});
    return;
  }

  const total = Number(body.total);
  if (!Number.isFinite(total) || total < 100 || total > 5_000_000) {
    res.status(400).json({error: 'Order total must be at least ₦100.'});
    return;
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
  const email =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) && rawEmail.length <= 160
      ? rawEmail
      : 'guest@5ive7even.com';

  const customerName =
    typeof body.customerName === 'string'
      ? body.customerName.trim().slice(0, 100)
      : '5ive7even Customer';
  const phone =
    typeof body.phone === 'string' ? body.phone.trim().slice(0, 25) : '';
  const items =
    typeof body.items === 'string' ? body.items.trim().slice(0, 1000) : '';
  const address =
    typeof body.address === 'string' ? body.address.trim().slice(0, 300) : '';
  const subtotal = Number(body.subtotal) || total;
  const deliveryFee = Number(body.deliveryFee) || 0;

  const allowedChannels = new Set(['card', 'bank', 'ussd', 'bank_transfer']);
  const channels = Array.isArray(body.channels)
    ? body.channels.filter(
        (ch: unknown): ch is string =>
          typeof ch === 'string' && allowedChannels.has(ch)
      )
    : undefined;

  const clientOrigin =
    typeof body.clientOrigin === 'string' ? body.clientOrigin : '';
  const isInlineMode = body.inline === true;
  const appOrigin = resolveSafeAppOrigin(req, clientOrigin);
  const attemptSuffix = Date.now().toString(36).toUpperCase().slice(-5);
  const reference = `${orderId}-${attemptSuffix}`;
  const callbackUrl = `${appOrigin}/?paystack_callback=1&order_id=${encodeURIComponent(orderId)}`;
  const cancelActionUrl = `${appOrigin}/?paystack_callback=1&order_id=${encodeURIComponent(orderId)}&reference=${encodeURIComponent(reference)}&status=cancelled`;

  try {
    const upstream = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: Math.round(total * 100),
        currency: 'NGN',
        reference,
        callback_url: callbackUrl,
        ...(channels && channels.length > 0 ? {channels} : {}),
        metadata: {
          ...(isInlineMode ? {} : {cancel_action: cancelActionUrl}),
          order_id: orderId,
          customer_name: customerName,
          phone,
          address,
          items,
          subtotal_ngn: subtotal,
          delivery_fee_ngn: deliveryFee,
          total_ngn: total,
          custom_fields: [
            {display_name: 'Order ID', variable_name: 'order_id', value: orderId},
            {display_name: 'Customer', variable_name: 'customer_name', value: customerName},
            {
              display_name: 'Order Summary',
              variable_name: 'items',
              value: items.replace(/\n/g, '; ').slice(0, 200),
            },
          ],
        },
      }),
    });

    const rawBody = await upstream.text();
    let payload: {
      status?: boolean;
      message?: string;
      data?: {
        authorization_url?: string;
        access_code?: string;
        reference?: string;
      };
    } = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      // non-JSON upstream body
    }

    if (!upstream.ok || !payload.status || !payload.data?.authorization_url) {
      const msg = payload.message || 'Could not initialize Paystack checkout.';
      const isInvalidKey =
        upstream.status === 401 || /invalid key|unauthorized/i.test(msg);
      res.status(502).json({
        invalidKey: isInvalidKey,
        error: isInvalidKey
          ? 'Server Paystack API key is invalid or expired.'
          : msg,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      authorization_url: payload.data.authorization_url,
      access_code: payload.data.access_code || '',
      reference: payload.data.reference || reference,
    });
  } catch {
    res.status(502).json({
      error: 'Unable to reach Paystack right now. Please try again.',
    });
  }
}
