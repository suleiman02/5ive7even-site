import {useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {Compass, Home, Megaphone, ShoppingBag, User, UtensilsCrossed, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useStore} from '../context/StoreContext';
import {vibrateTap} from '../utils/haptics';
import {BrandLogo} from './BrandLogo';

interface HeaderProps {
  onOpenCart: () => void;
  onOrderNow: () => void;
  onOpenAccount: () => void;
  activeSection: string;
  onNavigate: (sectionId: string) => void;
}

const ANNOUNCEMENT_DURATION_MS = 6000;

export function Header({
  onOpenCart,
  onOrderNow,
  onOpenAccount,
  activeSection,
  onNavigate,
}: HeaderProps) {
  const {user, profile} = useAuth();
  const {settings, cart} = useStore();
  const [bannerVisible, setBannerVisible] = useState(false);

  const announcementText = settings.announcement_banner?.trim() ?? '';

  useEffect(() => {
    if (!announcementText) {
      setBannerVisible(false);
      return;
    }
    setBannerVisible(true);
    const timer = window.setTimeout(() => {
      setBannerVisible(false);
    }, ANNOUNCEMENT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [announcementText]);

  const itemCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const showBanner = Boolean(announcementText) && bannerVisible;

  const navItems = [
    {id: 'home', label: 'Home'},
    {id: 'menu', label: 'Menu'},
    {id: 'zones', label: 'Zones'},
    {id: 'track', label: 'Track'},
    {id: 'reviews', label: 'Reviews'},
  ];

  return (
    <>
      <AnimatePresence>
        {showBanner && (
          <motion.div
            key={announcementText}
            initial={{opacity: 0, y: -14, scale: 0.96}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: -12, scale: 0.96}}
            transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
            role="status"
            aria-live="polite"
            className="fixed top-16 md:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-auto"
          >
            <div className="relative overflow-hidden rounded-2xl bg-zinc-950/95 text-white border border-amber-400/70 shadow-[0_14px_34px_rgba(245,158,11,0.32)] backdrop-blur-md px-3.5 py-2.5 flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                <Megaphone className="w-3.5 h-3.5" />
              </span>
              <p className="text-xs font-medium leading-snug text-zinc-100 flex-1 pr-1">
                {announcementText}
              </p>
              <button
                type="button"
                onClick={() => setBannerVisible(false)}
                aria-label="Dismiss announcement"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <motion.span
                aria-hidden="true"
                initial={{scaleX: 1}}
                animate={{scaleX: 0}}
                transition={{duration: ANNOUNCEMENT_DURATION_MS / 1000, ease: 'linear'}}
                style={{transformOrigin: 'left'}}
                className="absolute bottom-0 left-0 right-0 h-[2px] bg-amber-400"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#FAF9F7]/90 dark:bg-[#0A0A0B]/90 backdrop-blur-md border-b border-zinc-900/[0.08] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('home');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-500 rounded-md"
          >
            <BrandLogo className="w-8 h-8 rounded-lg p-0.5" alt="5ive7even" />
            <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {settings.business_name}
            </span>
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.id);
                  }}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-amber-500 rounded-sm ${
                    isActive
                      ? 'text-zinc-950 dark:text-white'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-amber-500"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Account + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                vibrateTap();
                onOpenAccount();
              }}
              aria-label={user ? 'Open account and order history' : 'Sign in to account'}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border border-zinc-900/10 dark:border-white/15 text-zinc-800 dark:text-zinc-200 hover:border-amber-500/50 transition-colors"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile?.displayName || user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-amber-500" />
              )}
              <span className="hidden sm:inline max-w-[90px] truncate">
                {user
                  ? (profile?.displayName || user.displayName || 'Account').split(' ')[0]
                  : 'Sign In'}
              </span>
            </button>

            <button
              type="button"
              data-tutorial="header-bag"
              onClick={() => {
                vibrateTap();
                if (itemCount > 0) {
                  onOpenCart();
                } else {
                  onOrderNow();
                }
              }}
              aria-label={
                itemCount > 0
                  ? `Open order bag (${itemCount} items)`
                  : 'Order now — go to menu'
              }
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 bg-amber-500 text-zinc-950 hover:bg-amber-400 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{itemCount > 0 ? `Bag (${itemCount})` : 'Order Now'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-[#FAF9F7]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-md border-t border-zinc-900/[0.08] dark:border-white/[0.08]"
      >
        <div className="grid grid-cols-5 h-full max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'home'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'menu'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <UtensilsCrossed className="w-5 h-5" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeSection === 'track'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span>Orders</span>
          </button>
          <button
            type="button"
            onClick={() => {
              vibrateTap();
              onOpenAccount();
            }}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-amber-500 transition-colors"
          >
            <User className="w-5 h-5" />
            <span>{user ? 'Account' : 'Sign In'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              vibrateTap();
              onOpenCart();
            }}
            className="min-h-[44px] relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {itemCount}
                </span>
              )}
            </div>
            <span>Bag</span>
          </button>
        </div>
      </nav>
    </>
  );
}
