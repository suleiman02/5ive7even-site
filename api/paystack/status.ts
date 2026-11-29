interface ApiRequest {
  method?: string;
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

  const raw = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!raw || raw === 'MY_PAYSTACK_SECRET_KEY') {
    res.status(200).json({configured: false, invalidKey: false});
    return;
  }

  const key = getPaystackSecretKey();
  if (!key) {
    res.status(200).json({
      configured: false,
      invalidKey: true,
      reason:
        'PAYSTACK_SECRET_KEY must be a Paystack secret key starting with sk_live_ or sk_test_.',
    });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(
      'https://api.paystack.co/integration/payment_session_timeout',
      {
        headers: {Authorization: `Bearer ${key}`},
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (upstream.status === 401 || upstream.status === 403) {
      res.status(200).json({
        configured: false,
        invalidKey: true,
        reason: 'PAYSTACK_SECRET_KEY was rejected by Paystack (invalid or revoked key).',
      });
      return;
    }

    res.status(200).json({configured: true, invalidKey: false});
  } catch {
    res.status(200).json({configured: true, invalidKey: false});
  }
}
