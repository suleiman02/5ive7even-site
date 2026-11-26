import {FormEvent, useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck, User} from 'lucide-react';
import {BrandLogo} from './BrandLogo';

interface AdminAuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, username: string) => void;
}

type AuthMode = 'loading' | 'setup' | 'login' | 'local_setup' | 'local_login';

const LOCAL_CREDS_KEY = '5ive7even_local_admin_creds';

interface LocalAdminCreds {
  username: string;
  salt: string;
  hash: string;
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if SubtleCrypto is restricted in non-HTTPS context
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function randomHex(len = 16): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function readLocalCreds(): LocalAdminCreds | null {
  try {
    const raw = localStorage.getItem(LOCAL_CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAdminCreds>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        hash: parsed.hash,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function AdminAuthModal({
  open,
  onClose,
  onAuthenticated,
}: AdminAuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('loading');
  const [serverMode, setServerMode] = useState<'env' | 'claimed' | 'setup' | 'local'>('setup');
  const [usernameOptional, setUsernameOptional] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setErrorMsg(null);
    setPassword('');
    setConfirmPassword('');
    setMode('loading');
    setUsernameOptional(false);

    fetch('/api/admin/status')
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) {
          throw new Error('Static host mode');
        }
        return (await res.json()) as {
          mode?: 'env' | 'claimed' | 'setup';
          usernameOptional?: boolean;
        };
      })
      .then((data) => {
        if (cancelled) return;
        const resolved = data.mode ?? 'setup';
        setServerMode(resolved);
        setUsernameOptional(Boolean(data.usernameOptional));
        setMode(resolved === 'setup' ? 'setup' : 'login');
      })
      .catch(() => {
        if (cancelled) return;
        // Static hosting fallback (e.g., GitHub Pages without Node backend)
        setServerMode('local');
        const existing = readLocalCreds();
        if (existing) {
          setUsername(existing.username);
          setMode('local_login');
        } else {
          setMode('local_setup');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const isSetup = mode === 'setup' || mode === 'local_setup';

  const handleResetLocalCreds = () => {
    try {
      localStorage.removeItem(LOCAL_CREDS_KEY);
    } catch {
      // ignore storage errors
    }
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setMode('local_setup');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanUser = username.trim() || (usernameOptional ? 'Owner' : '');

    if (isSetup) {
      if (cleanUser.length < 3) {
        setErrorMsg('Username must be at least 3 characters.');
        return;
      }
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    } else if (!usernameOptional && cleanUser.length === 0) {
      setErrorMsg('Please enter your username.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'local_setup') {
        const salt = randomHex(16);
        const hash = await sha256Hex(`${salt}:${password}`);
        localStorage.setItem(
          LOCAL_CREDS_KEY,
          JSON.stringify({username: cleanUser, salt, hash})
        );
        const token = `local:${randomHex(24)}`;
        setPassword('');
        setConfirmPassword('');
        onAuthenticated(token, cleanUser);
        return;
      }

      if (mode === 'local_login') {
        const existing = readLocalCreds();
        if (!existing) {
          setMode('local_setup');
          setErrorMsg('No local credentials found. Set up a username and password below.');
          return;
        }
        const computed = await sha256Hex(`${existing.salt}:${password}`);
        if (
          cleanUser.toLowerCase() !== existing.username.toLowerCase() ||
          computed !== existing.hash
        ) {
          setErrorMsg('Invalid username or password.');
          return;
        }
        const token = `local:${randomHex(24)}`;
        setPassword('');
        onAuthenticated(token, existing.username);
        return;
      }

      const endpoint = mode === 'setup' ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          username: cleanUser,
          password,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        error?: string;
      };

      if (!res.ok || !json.token) {
        setErrorMsg(json.error || 'Authentication failed. Check your credentials.');
        if (res.status === 409 && mode === 'setup') {
          setMode('login');
        }
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(json.token, json.username || cleanUser);
    } catch {
      setErrorMsg('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FAF9F7] dark:bg-[#0A0A0B]"
          role="dialog"
          aria-modal="true"
          aria-label="5ive7even Admin Portal"
        >
          <motion.div
            initial={{opacity: 0, y: 14, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 14, scale: 0.98}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to store</span>
              </button>
              <BrandLogo className="w-8 h-8 rounded-lg p-0.5" alt="5ive7even" />
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                {isSetup ? (
                  <>
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>First-Time Setup</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Owner Access</span>
                  </>
                )}
              </div>
              <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
                {isSetup ? 'Create Dashboard Login' : 'Owner Dashboard Sign In'}
              </h1>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {isSetup
                  ? 'Set your private username and password once to lock the 5ive7even dashboard.'
                  : serverMode === 'env'
                    ? usernameOptional
                      ? 'Enter your ADMIN_PASSWORD secret to open the 5ive7even dashboard (username is optional).'
                      : 'Sign in with your configured ADMIN_USERNAME and ADMIN_PASSWORD secrets to open the dashboard.'
                    : 'Enter your dashboard username and password to open the 5ive7even control hub.'}
              </p>
            </div>

            {mode === 'loading' ? (
              <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Checking portal status…
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-username"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    {usernameOptional ? 'Username (optional)' : 'Username'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-username"
                      type="text"
                      required={!usernameOptional}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        usernameOptional ? 'Owner (optional)' : 'Enter username'
                      }
                      className="w-full min-h-[44px] pl-9 pr-3.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-password"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={isSetup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isSetup ? 'Minimum 8 characters' : 'Enter password'
                      }
                      className="w-full min-h-[44px] pl-9 pr-11 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isSetup && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-password-confirm"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-password-confirm"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full min-h-[44px] pl-9 pr-3.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60 transition-all"
                >
                  {submitting
                    ? 'Verifying…'
                    : isSetup
                      ? 'Save Credentials & Open Dashboard'
                      : 'Sign In to Dashboard'}
                </button>

                {mode === 'local_login' && (
                  <button
                    type="button"
                    onClick={handleResetLocalCreds}
                    className="w-full text-center text-xs font-medium text-zinc-500 hover:text-amber-500 transition-colors pt-1"
                  >
                    Forgot saved browser login? Reset local credentials
                  </button>
                )}
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
