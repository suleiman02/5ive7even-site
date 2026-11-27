import {
  AlertCircle,
  ArrowRight,
  Clock,
  CreditCard,
  History,
  LogIn,
  MapPin,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useStore} from '../context/StoreContext';
import {resolveAssetUrl} from '../utils/assets';
import {vibrateTap} from '../utils/haptics';
import {BrandLogo} from './BrandLogo';

interface LoginLandingPageProps {
  onContinueAsGuest: () => void;
}

export function LoginLandingPage({onContinueAsGuest}: LoginLandingPageProps) {
  const {authBusy, authError, signInWithGoogle, clearAuthError} = useAuth();
  const {settings, theme, toggleTheme} = useStore();

  const handleGoogleSignIn = async () => {
    vibrateTap();
    clearAuthError();
    await signInWithGoogle();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-zinc-900 dark:bg-[#0A0A0B] dark:text-zinc-100">
      {/* Compact Top Bar */}
      <header className="h-16 border-b border-zinc-900/[0.08] dark:border-white/[0.08] bg-[#FAF9F7]/90 dark:bg-[#0A0A0B]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="w-8 h-8 rounded-lg p-0.5" alt="5ive7even" />
            <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
              {settings.business_name}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300">
              <MapPin className="w-3.5 h-3.5 text-amber-500" />
              <span>{settings.service_areas}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                vibrateTap();
                toggleTheme();
              }}
              aria-label="Toggle color theme"
              className="w-9 h-9 rounded-lg border border-zinc-900/10 dark:border-white/15 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-amber-500/50 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Entry View */}
      <main className="flex-1 flex items-center py-8 sm:py-12">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Brand Narrative & Food Visual */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Abuja Hot Combos · Kitchen Open Daily</span>
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white leading-[1.08]">
                {settings.tagline}
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-xl leading-relaxed">
                Crispy golden fries, sweet fried yam, signature 7even dips, and chilled drinks — cooked hot to order in Dakwa and delivered fast across Dei-Dei, Zuba, Kubwa &amp; Dutse Alhaji.
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-zinc-900/10 dark:border-white/10 bg-zinc-900 aspect-[16/9] max-h-[300px] relative shadow-xl">
              <img
                src={resolveAssetUrl('/assets/images/platter_combo.jpg')}
                alt="5ive7even Large Combo Platter with Fries, Sweet Yam and Signature Dips"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-2 text-white">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-amber-400">
                    Fresh Batch Guarantee
                  </p>
                  <p className="font-display text-base sm:text-lg font-bold">
                    250 g · 400 g · 650 g Hot Combos from ₦2,500
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm border border-white/15 text-xs font-mono">
                  {settings.target_delivery_minutes} mins
                </span>
              </div>
            </div>
          </div>

          {/* Dedicated Login Gate Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.1] shadow-2xl space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
                  Sign in to 5ive7even
                </h2>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                  Sign in first to save your order history, loyalty stamps, and checkout details across devices.
                </p>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] flex items-start gap-3">
                  <History className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-zinc-950 dark:text-white">
                      Synced Order History &amp; 1-Tap Reorder
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Access past receipts, favorite combos, and delivery pins anywhere.
                    </p>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] flex items-start gap-3">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-zinc-950 dark:text-white">
                      Live Prep Countdown &amp; 7-Order Loyalty
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Watch your kitchen prep timer tick live and track stamps in your account menu.
                    </p>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] flex items-start gap-3">
                  <CreditCard className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-zinc-950 dark:text-white">
                      Saved Card Details for Faster Checkout
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Store masked card summaries securely without saving full numbers or CVV.
                    </p>
                  </div>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full min-h-[50px] px-5 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2.5 shadow-[0_10px_24px_rgba(245,158,11,0.28)]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {authBusy ? 'Connecting to Google...' : 'Continue with Google'}
                  </span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-zinc-900/10 dark:border-white/10" />
                  <span className="px-3 text-[11px] font-medium text-zinc-400">
                    or
                  </span>
                  <div className="flex-1 border-t border-zinc-900/10 dark:border-white/10" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    vibrateTap();
                    onContinueAsGuest();
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-zinc-900/10 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-amber-500/50 hover:text-zinc-950 dark:hover:text-white transition-colors flex items-center justify-center gap-1.5"
                >
                  <span>Browse Menu as Guest</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
