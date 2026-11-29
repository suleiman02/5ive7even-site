import dotenv from 'dotenv';
dotenv.config({override: true});
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {Request, Response} from 'express';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_AUTH_ATTEMPTS = 12;
const CHAT_WINDOW_MS = 60 * 1000;
const MAX_CHAT_REQUESTS = 25;
const PAYSTACK_WINDOW_MS = 60 * 1000;
const MAX_PAYSTACK_REQUESTS = 15;
const MAX_RATE_ENTRIES = 5000;
const MAX_TRACKED_PAYSTACK_REFS = 2000;

interface ClaimedAdmin {
  username: string;
  salt: string;
  hash: string;
}

interface AdminSession {
  username: string;
  expiresAt: number;
}

interface RateEntry {
  count: number;
  resetAt: number;
}

interface PersistedAdminState {
  claimedAdmin: ClaimedAdmin | null;
  sessions: Record<string, AdminSession>;
}

const ADMIN_STATE_FILE = path.resolve(__dirname, '.5ive7even-admin.json');

function loadAdminState(): PersistedAdminState {
  try {
    if (!fs.existsSync(ADMIN_STATE_FILE)) {
      return {claimedAdmin: null, sessions: {}};
    }
    const raw = fs.readFileSync(ADMIN_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedAdminState>;
    const now = Date.now();
    const validSessions: Record<string, AdminSession> = {};
    if (parsed.sessions && typeof parsed.sessions === 'object') {
      for (const [token, session] of Object.entries(parsed.sessions)) {
        if (
          session &&
          typeof session.username === 'string' &&
          typeof session.expiresAt === 'number' &&
          session.expiresAt > now
        ) {
          validSessions[token] = session;
        }
      }
    }
    return {
      claimedAdmin:
        parsed.claimedAdmin &&
        typeof parsed.claimedAdmin.username === 'string' &&
        typeof parsed.claimedAdmin.salt === 'string' &&
        typeof parsed.claimedAdmin.hash === 'string'
          ? parsed.claimedAdmin
          : null,
      sessions: validSessions,
    };
  } catch {
    return {claimedAdmin: null, sessions: {}};
  }
}

const persistedAdmin = loadAdminState();
let claimedAdmin: ClaimedAdmin | null = persistedAdmin.claimedAdmin;
const activeSessions = new Map<string, AdminSession>(
  Object.entries(persistedAdmin.sessions)
);
const authAttempts = new Map<string, RateEntry>();
const chatAttempts = new Map<string, RateEntry>();
const paystackAttempts = new Map<string, RateEntry>();
const initializedPaystackRefs = new Map<
  string,
  {orderId: string; expectedAmountNaira: number; createdAt: number}
>();

function saveAdminState(): void {
  try {
    const now = Date.now();
    const sessionsObj: Record<string, AdminSession> = {};
    for (const [token, session] of activeSessions.entries()) {
      if (session.expiresAt > now) {
        sessionsObj[token] = session;
      } else {
        activeSessions.delete(token);
      }
    }
    fs.writeFileSync(
      ADMIN_STATE_FILE,
      JSON.stringify({claimedAdmin, sessions: sessionsObj}, null, 2),
      'utf8'
    );
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function timingSafeEqualString(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

function hashPassword(password: string, salt: string): Buffer {
  return crypto.scryptSync(password, salt, 64);
}

function getEnvAdminCredentials(): {username: string; password: string} | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = (process.env.ADMIN_USERNAME || '').trim();
  return {username, password};
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function getValidSession(req: Request): AdminSession | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessions.delete(token);
    saveAdminState();
    return null;
  }
  return session;
}

function issueSessionToken(username: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    username,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  saveAdminState();
  return token;
}

function pruneExpiredEntries(map: Map<string, RateEntry>, now: number): void {
  if (map.size < MAX_RATE_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (now > v.resetAt) map.delete(k);
  }
  while (map.size >= MAX_RATE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  pruneExpiredEntries(authAttempts, now);
  const entry = authAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(clientKey, {count: 1, resetAt: now + RATE_WINDOW_MS});
    return true;
  }
  if (entry.count >= MAX_AUTH_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function checkChatRateLimit(clientKey: string): boolean {
  const now = Date.now();
  pruneExpiredEntries(chatAttempts, now);
  const entry = chatAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    chatAttempts.set(clientKey, {count: 1, resetAt: now + CHAT_WINDOW_MS});
    return true;
  }
  if (entry.count >= MAX_CHAT_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function checkPaystackRateLimit(clientKey: string): boolean {
  const now = Date.now();
  pruneExpiredEntries(paystackAttempts, now);
  const entry = paystackAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    paystackAttempts.set(clientKey, {count: 1, resetAt: now + PAYSTACK_WINDOW_MS});
    return true;
  }
  if (entry.count >= MAX_PAYSTACK_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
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

let paystackKeyStatusCache: {
  key: string;
  valid: boolean;
  reason?: string;
  checkedAt: number;
} | null = null;

async function validatePaystackServerKey(): Promise<{
  configured: boolean;
  invalidKey: boolean;
  reason?: string;
}> {
  const raw = (process.env.PAYSTACK_SECRET_KEY || '').trim();
  if (!raw || raw === 'MY_PAYSTACK_SECRET_KEY') {
    return {configured: false, invalidKey: false};
  }
  const key = getPaystackSecretKey();
  if (!key) {
    return {
      configured: false,
      invalidKey: true,
      reason: 'PAYSTACK_SECRET_KEY must be a Paystack secret key starting with sk_live_ or sk_test_.',
    };
  }

  const now = Date.now();
  if (
    paystackKeyStatusCache &&
    paystackKeyStatusCache.key === key &&
    now - paystackKeyStatusCache.checkedAt < 5 * 60 * 1000
  ) {
    return {
      configured: paystackKeyStatusCache.valid,
      invalidKey: !paystackKeyStatusCache.valid,
      reason: paystackKeyStatusCache.reason,
    };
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
      const reason = 'PAYSTACK_SECRET_KEY was rejected by Paystack (invalid or revoked key).';
      paystackKeyStatusCache = {key, valid: false, reason, checkedAt: now};
      return {configured: false, invalidKey: true, reason};
    }

    if (upstream.ok) {
      paystackKeyStatusCache = {key, valid: true, checkedAt: now};
      return {configured: true, invalidKey: false};
    }

    return {configured: true, invalidKey: false};
  } catch {
    return {configured: true, invalidKey: false};
  }
}

function resolveSafeAppOrigin(req: Request, clientOrigin?: string): string {
  let refererOrigin = '';
  if (typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
    try {
      refererOrigin = new URL(req.headers.referer.trim()).origin;
    } catch {
      refererOrigin = '';
    }
  }
  const candidates = [
    typeof clientOrigin === 'string' ? clientOrigin.trim() : '',
    typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '',
    refererOrigin,
    (process.env.APP_URL || '').trim(),
    req.get('host') ? `${req.protocol}://${req.get('host')}` : '',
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
  return `http://localhost:${PORT}`;
}

function buildStoreContextSummary(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return 'Standard 5ive7even Abuja store settings.';
  const ctx = raw as Record<string, unknown>;
  const safeStr = (val: unknown, max = 160): string =>
    typeof val === 'string' ? val.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const safeNum = (val: unknown, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  const safeBool = (val: unknown): string => (val === true ? 'Yes' : 'No');

  const menuLines: string[] = [];
  if (Array.isArray(ctx.menu)) {
    ctx.menu.slice(0, 16).forEach((item) => {
      if (item && typeof item === 'object') {
        const m = item as Record<string, unknown>;
        const name = safeStr(m.name, 50);
        const cat = safeStr(m.category, 30);
        const price = safeNum(m.price, 0);
        const avail = m.available === true ? 'Available' : 'Sold out';
        if (name) menuLines.push(`- [${cat}] ${name}: NGN ${price} (${avail})`);
      }
    });
  }

  const zoneLines: string[] = [];
  if (Array.isArray(ctx.zones)) {
    ctx.zones.slice(0, 8).forEach((z) => {
      if (z && typeof z === 'object') {
        const zr = z as Record<string, unknown>;
        zoneLines.push(
          `- Zone ${safeNum(zr.zone, 1)} (${safeNum(zr.min_km, 0)}-${safeNum(zr.max_km, 0)} km, ${safeStr(zr.label, 40)}): NGN ${safeNum(zr.fee, 0)}`
        );
      }
    });
  }

  return [
    `Business: ${safeStr(ctx.businessName, 40) || '5ive7even'}`,
    `Service Areas: ${safeStr(ctx.serviceAreas, 100) || 'Kubwa, Gwarinpa, Dakwa and nearby'}`,
    `Opening Hours: ${safeStr(ctx.openingHours, 80) || 'Mon - Sun, 8:00 AM - 8:00 PM'}`,
    `Orders Open: ${safeBool(ctx.ordersOpen)} | Delivery Active: ${safeBool(ctx.deliveryOn)} | Max Radius: ${safeNum(ctx.maxRadiusKm, 12)} km`,
    `Discounts Enabled: ${safeBool(ctx.discountsEnabled)} | 7-Order Loyalty Enabled: ${safeBool(ctx.loyaltyEnabled)}`,
    `Kitchen Queue: ${safeStr(ctx.kitchenLoadStatus, 30) || 'Steady'} (~${safeNum(ctx.kitchenPrepMinutes, 15)} mins prep)`,
    `Paystack Checkout Link Configured: ${safeBool(ctx.hasPaystackLink)}`,
    `Bag Item Count: ${safeNum(ctx.cartCount, 0)} | Bag Has Required Drink: ${safeBool(ctx.cartHasDrink)}`,
    menuLines.length > 0 ? `Live Menu:\n${menuLines.join('\n')}` : '',
    zoneLines.length > 0 ? `Delivery Zones:\n${zoneLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), payment=(self "https://js.paystack.co" "https://checkout.paystack.com")'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    next();
  });
  app.use(express.json({limit: '64kb'}));

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const envCreds = getEnvAdminCredentials();
    const session = getValidSession(req);
    const mode = envCreds ? 'env' : claimedAdmin ? 'claimed' : 'setup';
    res.json({
      configured: mode !== 'setup',
      mode,
      usernameOptional: Boolean(envCreds && !envCreds.username),
      authenticated: Boolean(session),
      username: session?.username ?? null,
    });
  });

  app.post('/api/admin/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many setup attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    if (envCreds || claimedAdmin) {
      res.status(409).json({
        error: 'Admin credentials are already configured. Sign in instead.',
      });
      return;
    }

    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword =
      typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawUsername.length < 3 || rawUsername.length > 50) {
      res.status(400).json({error: 'Username must be between 3 and 50 characters.'});
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({error: 'Password must be between 8 and 128 characters.'});
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(rawPassword, salt).toString('hex');
    claimedAdmin = {
      username: rawUsername,
      salt,
      hash,
    };
    saveAdminState();

    const token = issueSessionToken(rawUsername);
    res.status(201).json({token, username: rawUsername});
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword =
      typeof req.body?.password === 'string' ? req.body.password : '';

    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      if (!rawPassword || (envCreds.username && !rawUsername)) {
        res.status(400).json({error: 'Username and password are required.'});
        return;
      }
      const userMatches = envCreds.username
        ? timingSafeEqualString(rawUsername, envCreds.username)
        : true;
      const passMatches = timingSafeEqualString(rawPassword, envCreds.password);
      if (!userMatches || !passMatches) {
        res.status(401).json({error: 'Invalid username or password.'});
        return;
      }
      const token = issueSessionToken(envCreds.username || rawUsername);
      res.json({token, username: envCreds.username || rawUsername});
      return;
    }

    if (!claimedAdmin) {
      res.status(409).json({
        error: 'Admin account is not set up yet. Complete initial setup first.',
      });
      return;
    }

    const userMatches = timingSafeEqualString(rawUsername, claimedAdmin.username);
    const derived = hashPassword(rawPassword, claimedAdmin.salt);
    const storedHash = Buffer.from(claimedAdmin.hash, 'hex');
    const passMatches =
      derived.length === storedHash.length &&
      crypto.timingSafeEqual(derived, storedHash);

    if (!userMatches || !passMatches) {
      res.status(401).json({error: 'Invalid username or password.'});
      return;
    }

    const token = issueSessionToken(claimedAdmin.username);
    res.json({token, username: claimedAdmin.username});
  });

  app.get('/api/admin/verify', (req: Request, res: Response) => {
    const session = getValidSession(req);
    if (!session) {
      res.status(401).json({error: 'Unauthorized'});
      return;
    }
    res.json({ok: true, username: session.username});
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeSessions.delete(token);
      saveAdminState();
    }
    res.json({ok: true});
  });

  app.get('/api/paystack/status', async (_req: Request, res: Response) => {
    const status = await validatePaystackServerKey();
    res.json(status);
  });

  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      const raw = (process.env.PAYSTACK_SECRET_KEY || '').trim();
      const isBadFormat = Boolean(raw && raw !== 'MY_PAYSTACK_SECRET_KEY');
      res.status(503).json({
        configured: false,
        invalidKey: isBadFormat,
        error: isBadFormat
          ? 'Server Paystack API key format is invalid (expected sk_live_... or sk_test_...). Update Secrets or save a Paystack Payment Link in Control Hub.'
          : 'Paystack API key is not configured on the server.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkPaystackRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many payment requests right now. Please wait a moment and try again.',
      });
      return;
    }

    const rawOrderId =
      typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const orderId = rawOrderId.replace(/^#/, '');
    if (!/^[a-zA-Z0-9_-]{2,40}$/.test(orderId)) {
      res.status(400).json({error: 'Invalid order identifier.'});
      return;
    }

    const total = Number(req.body?.total);
    if (!Number.isFinite(total) || total < 100 || total > 5_000_000) {
      res.status(400).json({error: 'Order total must be at least ₦100.'});
      return;
    }

    const rawEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const email =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) && rawEmail.length <= 160
        ? rawEmail
        : 'guest@5ive7even.com';

    const customerName =
      typeof req.body?.customerName === 'string'
        ? req.body.customerName.trim().slice(0, 100)
        : '5ive7even Customer';
    const phone =
      typeof req.body?.phone === 'string'
        ? req.body.phone.trim().slice(0, 25)
        : '';
    const items =
      typeof req.body?.items === 'string'
        ? req.body.items.trim().slice(0, 1000)
        : '';
    const address =
      typeof req.body?.address === 'string'
        ? req.body.address.trim().slice(0, 300)
        : '';
    const subtotal = Number(req.body?.subtotal) || total;
    const deliveryFee = Number(req.body?.deliveryFee) || 0;

    const allowedChannels = new Set(['card', 'bank', 'ussd', 'bank_transfer']);
    const channels = Array.isArray(req.body?.channels)
      ? req.body.channels.filter(
          (ch: unknown): ch is string =>
            typeof ch === 'string' && allowedChannels.has(ch)
        )
      : undefined;

    const clientOrigin =
      typeof req.body?.clientOrigin === 'string' ? req.body.clientOrigin : '';
    const isInlineMode = req.body?.inline === true;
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
              {
                display_name: 'Order ID',
                variable_name: 'order_id',
                value: orderId,
              },
              {
                display_name: 'Customer',
                variable_name: 'customer_name',
                value: customerName,
              },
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
        if (isInvalidKey) {
          paystackKeyStatusCache = {
            key: secretKey,
            valid: false,
            reason:
              'PAYSTACK_SECRET_KEY was rejected by Paystack (invalid or revoked key).',
            checkedAt: Date.now(),
          };
        }
        res.status(502).json({
          invalidKey: isInvalidKey,
          error: isInvalidKey
            ? 'Server Paystack API key is invalid or expired. Update PAYSTACK_SECRET_KEY in Secrets or use your Paystack Payment Link in Control Hub.'
            : msg,
        });
        return;
      }

      const finalRef = payload.data.reference || reference;
      if (initializedPaystackRefs.size >= MAX_TRACKED_PAYSTACK_REFS) {
        const oldest = initializedPaystackRefs.keys().next().value;
        if (oldest) initializedPaystackRefs.delete(oldest);
      }
      initializedPaystackRefs.set(finalRef, {
        orderId,
        expectedAmountNaira: Math.round(total),
        createdAt: Date.now(),
      });

      res.json({
        ok: true,
        authorization_url: payload.data.authorization_url,
        access_code: payload.data.access_code || '',
        reference: finalRef,
      });
    } catch {
      res.status(502).json({
        error: 'Unable to reach Paystack right now. Please try again.',
      });
    }
  });

  app.get('/api/paystack/verify', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkPaystackRateLimit(clientIp)) {
      res.status(429).json({
        verified: false,
        error: 'Too many verification checks. Please wait a moment and try again.',
      });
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

    const reference =
      typeof req.query.reference === 'string' ? req.query.reference.trim() : '';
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
      const tracked = initializedPaystackRefs.get(d.reference || reference);
      const amountMatched = !tracked || paidNaira >= tracked.expectedAmountNaira;
      const verified = d.status === 'success' && amountMatched;
      res.json({
        ok: true,
        verified,
        status: amountMatched ? d.status || 'unknown' : 'amount_mismatch',
        reference: d.reference || reference,
        amountNaira: paidNaira,
        channel: d.channel || 'card',
        gatewayResponse: amountMatched
          ? d.gateway_response || ''
          : `Paid amount (₦${paidNaira.toLocaleString()}) is below expected order total (₦${tracked?.expectedAmountNaira.toLocaleString()}).`,
        paidAt: d.paid_at || '',
        orderId: String(d.metadata?.order_id || tracked?.orderId || ''),
      });
    } catch {
      res.status(502).json({
        verified: false,
        error: 'Unable to verify transaction with Paystack right now.',
      });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkChatRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many chat messages right now. Please wait a moment and try again.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Live chat assistant is currently unavailable. Try the Quick Feature Tutorial or reach us on WhatsApp.',
      });
      return;
    }

    const rawMessage =
      typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!rawMessage || rawMessage.length > 1000) {
      res.status(400).json({
        error: 'Please enter a short question (1 to 1000 characters).',
      });
      return;
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const safeHistory = rawHistory
      .slice(-10)
      .filter(
        (turn: unknown): turn is {role: 'user' | 'model'; text: string} =>
          Boolean(
            turn &&
              typeof turn === 'object' &&
              ((turn as {role?: unknown}).role === 'user' ||
                (turn as {role?: unknown}).role === 'model') &&
              typeof (turn as {text?: unknown}).text === 'string' &&
              (turn as {text: string}).text.trim().length > 0
          )
      )
      .map((turn: {role: 'user' | 'model'; text: string}) => ({
        role: turn.role,
        parts: [{text: turn.text.trim().slice(0, 800)}],
      }));

    const storeSummary = buildStoreContextSummary(req.body?.storeContext);

    const systemInstruction = [
      'You are the friendly customer support & navigation assistant for 5ive7even (Kubwa, Gwarinpa, Dakwa - Abuja food kitchen).',
      'Keep replies concise, accurate, warm, and easy to skim (2-5 short sentences or crisp bullets). Use Naira (₦) for prices.',
      'Core ordering & site rules:',
      '- Combos: Small Combo (Fries OR Yam), Medium & Large Combos (Fries, Sweet Yam, OR Fries & Yam Mix).',
      '- Dips: 7even Cream, 7even Red, 7even Fire. Keep dip descriptions simple — NEVER invent or reveal exact secret ingredients or recipes.',
      '- Required Drink Rule: 1 drink (Small Fanta, Small Coke, Small Sprite, or Bottled Water) is required per order. When paired, food + drink stay unified as 1 order in the Bag.',
      '- Delivery Zones: Kubwa, Gwarinpa, Dakwa and nearby within max delivery radius (default 12 km across Zones 1-4). Users can search their street, click Use My Location, or drag the pin on the Delivery Zones map.',
      '- Checkout & Payment Redirect: Health/allergy confirmation checkbox is required before checkout. Confirming an order creates Order #57-XXXX and redirects to the Paystack Payment Page; after paying, customers send their transaction receipt & order number on WhatsApp.',
      '- Loyalty & Promos: Customers earn 1 loyalty stamp & points once an order is Delivered (7 stamps or 500 pts = ₦1,000 reward). Email discount codes go in the Bag discount bar.',
      '- Navigation & Tutorial: You can suggest clicking action buttons to jump to sections (#home, #menu, #zones, #track, #reviews), open the Bag, launch the interactive feature highlight Tutorial (Add to Cart, Add Discount, Track Order, Order on WhatsApp), or message WhatsApp directly.',
      '- Troubleshooting Common Errors:',
      '  * "1 drink is required for each order": Pick a drink inside the Combo customizer or in the Required Drink box inside Your Bag.',
      '  * "Please confirm your health & allergy check": Scroll down inside Checkout and tick the Required allergy/dietary confirmation box.',
      '  * "Drop-off pin is beyond our 12 km delivery radius": Open the Delivery Zones map, search an address in Kubwa, Gwarinpa, or Dakwa, or drag the pin closer.',
      '  * "Orders are currently paused": Kitchen is temporarily closed/paused; check opening hours or tap WhatsApp to ask when batches resume.',
      '  * "Discount codes are currently disabled" / "Code not recognized": Check code spelling from your email newsletter or check if promos are active.',
      '  * Map/GPS location permission denied: Type your estate or street name into the Delivery Zones address search bar instead of GPS.',
      '- STRICT PRIVACY RULE: Never mention, reveal, or give hints about any hidden admin search keywords, admin login screens, or internal management dashboards. If asked about staff/admin access, state that customer support only helps with customer ordering and delivery.',
      '',
      'LIVE STORE SNAPSHOT:',
      storeSummary,
    ].join('\n');

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        reply: {
          type: Type.STRING,
          description:
            'Helpful, friendly customer response answering the question, navigation request, or error fix.',
        },
        actions: {
          type: Type.ARRAY,
          description:
            'Up to 3 helpful clickable quick-action buttons relevant to this reply.',
          items: {
            type: Type.OBJECT,
            properties: {
              label: {
                type: Type.STRING,
                description: 'Short button label, 2-4 words.',
              },
              type: {
                type: Type.STRING,
                enum: ['navigate', 'open_cart', 'open_tutorial', 'whatsapp'],
              },
              target: {
                type: Type.STRING,
                description:
                  'For navigate: home, menu, zones, track, or reviews. Empty string for other action types.',
              },
            },
            required: ['label', 'type', 'target'],
          },
        },
      },
      required: ['reply', 'actions'],
    };

    const callModel = async (model: string, withThinking: boolean) =>
      ai.models.generateContent({
        model,
        contents: [
          ...safeHistory,
          {role: 'user', parts: [{text: rawMessage}]},
        ],
        config: {
          systemInstruction,
          ...(withThinking ? {thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}} : {}),
          responseMimeType: 'application/json',
          responseSchema,
        },
      });

    try {
      let response;
      try {
        response = await callModel('gemini-4-hydrogen', true);
      } catch (primaryErr: unknown) {
        const primaryStatus =
          primaryErr && typeof primaryErr === 'object' && 'status' in primaryErr
            ? Number((primaryErr as {status?: unknown}).status)
            : 500;
        if (primaryStatus === 503 || primaryStatus === 429 || primaryStatus === 404) {
          response = await callModel('gemini-3.1-flash-lite', false);
        } else {
          throw primaryErr;
        }
      }

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Assistant returned an empty response. Please try again.',
        });
        return;
      }

      let parsed: {reply?: string; actions?: unknown[]};
      try {
        parsed = JSON.parse(rawText) as {reply?: string; actions?: unknown[]};
      } catch {
        parsed = {reply: rawText, actions: []};
      }

      const validTargets = new Set(['home', 'menu', 'zones', 'track', 'reviews']);
      const validTypes = new Set(['navigate', 'open_cart', 'open_tutorial', 'whatsapp']);
      const cleanActions = Array.isArray(parsed.actions)
        ? parsed.actions
            .slice(0, 3)
            .filter((a): a is {label: string; type: string; target: string} => {
              if (!a || typeof a !== 'object') return false;
              const obj = a as Record<string, unknown>;
              if (typeof obj.label !== 'string' || !obj.label.trim()) return false;
              if (typeof obj.type !== 'string' || !validTypes.has(obj.type)) return false;
              if (obj.type === 'navigate') {
                return typeof obj.target === 'string' && validTargets.has(obj.target);
              }
              return true;
            })
            .map((a) => ({
              label: a.label.trim().slice(0, 40),
              type: a.type,
              target: a.type === 'navigate' ? a.target : '',
            }))
        : [];

      res.json({
        reply:
          typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim()
            : 'Here is how we can help with your 5ive7even order.',
        actions: cleanActions,
      });
    } catch (err: unknown) {
      const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
      const status = typeof errObj.status === 'number' ? errObj.status : 500;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('Chat assistant error:', status, errMsg);

      if (status === 429 || errMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Assistant is busy right now. Please wait a few seconds and retry.',
        });
        return;
      }
      res.status(502).json({
        error:
          'Live assistant is temporarily unavailable. You can open the Quick Feature Tutorial or contact us on WhatsApp.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const staticOpts = {
      maxAge: '7d',
      setHeaders: (res: Response, filePath: string) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    };
    app.use('/5ive7even-Site', express.static(distDir, staticOpts));
    app.use(express.static(distDir, staticOpts));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`5ive7even server listening on port ${PORT}`);
    void validatePaystackServerKey().catch(() => {
      // non-blocking cache warm-up
    });
  });
}

void startServer();
