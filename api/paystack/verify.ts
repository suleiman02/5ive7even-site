interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method && req.method !== 'GET') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const secretKey = getPaystackSecretKey();
  if (!secretKey) {
    res.status(503).json({
      configured: false,
      error: 'Paystack verification is not configured on the server.',
    });
    return;
  }

  const rawRef = req.query?.reference;
  const reference = (Array.isArray(rawRef) ? rawRef[0] : rawRef || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,100}$/.test(reference)) {
    res.status(400).json({error: 'Invalid transaction reference.'});
    return;
  }

  try {
    const upstream = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${secretKey}`,
        },
      }
    );

    const rawBody = await upstream.text();
    let payload: {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        reference?: string;
        amount?: number;
        channel?: string;
        gateway_response?: string;
        paid_at?: string;
        metadata?: {order_id?: string};
      };
    } = {};
    try {
      payload = JSON.parse(rawBody);
    } catch {
      // non-JSON upstream body
    }

    if (!upstream.ok || !payload.status || !payload.data) {
      const msg = payload.message || 'Could not verify Paystack transaction.';
      const isInvalidKey =
        upstream.status === 401 || /invalid key|unauthorized/i.test(msg);
      res.status(502).json({
        verified: false,
        invalidKey: isInvalidKey,
        error: isInvalidKey
          ? 'Server Paystack API key is invalid or expired.'
          : msg,
      });
      return;
    }

    const d = payload.data;
    const paidNaira = Math.round((Number(d.amount) || 0) / 100);
    res.status(200).json({
      ok: true,
      verified: d.status === 'success',
      status: d.status || 'unknown',
      reference: d.reference || reference,
      amountNaira: paidNaira,
      channel: d.channel || 'card',
      gatewayResponse: d.gateway_response || '',
      paidAt: d.paid_at || '',
      orderId: String(d.metadata?.order_id || ''),
    });
  } catch {
    res.status(502).json({
      verified: false,
      error: 'Unable to verify transaction with Paystack right now.',
    });
  }
}
