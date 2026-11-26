import {Component, ReactNode, useCallback, useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion, MotionConfig} from 'motion/react';
import {AlertCircle, CheckCircle2, Info, MessageCircle, X} from 'lucide-react';
import {StoreProvider, useStore} from './context/StoreContext';
import {MapsProvider} from './components/MapsProvider';
import {BrandLoader} from './components/BrandLoader';
import {Header} from './components/Header';
import {HeroSection} from './components/HeroSection';
import {MenuSection} from './components/MenuSection';
import {ComboCustomizerSheet} from './components/ComboCustomizerSheet';
import {DeliveryMapExplorer} from './components/DeliveryMapExplorer';
import {OrderTrackerSection} from './components/OrderTrackerSection';
import {ReviewsSection} from './components/ReviewsSection';
import {CartDrawer} from './components/CartDrawer';
import {LocationCheckModal} from './components/LocationCheckModal';
import {ControlHubModal} from './components/ControlHubModal';
import {AdminAuthModal} from './components/AdminAuthModal';
import {WhatsAppOrderModal} from './components/WhatsAppOrderModal';
import {SiteAssistantWidget} from './components/SiteAssistantWidget';
import {Footer} from './components/Footer';
import {MenuItem, OrderRecord} from './types/controlSheet';
import {buildWhatsAppQuickOrderUrl} from './utils/whatsapp';
import {vibrateTap} from './utils/haptics';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<
  {children: ReactNode},
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {hasError: false};

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[#FAF9F7] text-zinc-900 dark:bg-[#0A0A0B] dark:text-zinc-100 space-y-4">
          <h1 className="font-display text-2xl font-bold">
            5ive7even had a quick hiccup
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
            Tap reload below to refresh the menu and continue ordering.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-6 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppShell() {
  const {
    settings,
    cart,
    orders,
    deliveryPin,
    locationConfirmed,
    toasts,
    dismissToast,
  } = useStore();
  const [booting, setBooting] = useState(true);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [locationGateOpen, setLocationGateOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [controlHubOpen, setControlHubOpen] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem('5ive7even_admin_session');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        token?: string;
        expiresAt?: number;
      };
      if (
        typeof parsed.token === 'string' &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > Date.now()
      ) {
        return parsed.token;
      }
      localStorage.removeItem('5ive7even_admin_session');
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [adminUsername, setAdminUsername] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem('5ive7even_admin_session');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        username?: string;
        expiresAt?: number;
      };
      if (
        typeof parsed.username === 'string' &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > Date.now()
      ) {
        return parsed.username;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [isScrolled, setIsScrolled] = useState(false);
  const [whatsappBubbleOpen, setWhatsappBubbleOpen] = useState(false);
  const whatsappOpenScrollYRef = useRef(0);
  const pendingPostLocationActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const scrolled = y > 90;
      setIsScrolled(scrolled);
      if (!scrolled || Math.abs(y - whatsappOpenScrollYRef.current) > 24) {
        setWhatsappBubbleOpen(false);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Logo icon loading screen on initial boot
  useEffect(() => {
    const timer = window.setTimeout(() => setBooting(false), 620);
    return () => window.clearTimeout(timer);
  }, []);

  // Google Maps Demo Key Quota Banner listener
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const clearAdminSession = useCallback(() => {
    setAdminToken(null);
    setAdminUsername(null);
    try {
      localStorage.removeItem('5ive7even_admin_session');
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveAdminSession = useCallback((token: string, username: string) => {
    setAdminToken(token);
    setAdminUsername(username);
    try {
      localStorage.setItem(
        '5ive7even_admin_session',
        JSON.stringify({
          token,
          username,
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  const openAdminPortal = useCallback(async () => {
    if (window.location.hash !== '#admin') {
      window.history.replaceState(null, '', '#admin');
    }
    if (adminToken) {
      if (adminToken.startsWith('local:')) {
        setControlHubOpen(true);
        return;
      }
      try {
        const res = await fetch('/api/admin/verify', {
          headers: {Authorization: `Bearer ${adminToken}`},
        });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          setControlHubOpen(true);
          return;
        }
      } catch {
        // fall through to auth gate
      }
      clearAdminSession();
    }
    setAdminAuthOpen(true);
  }, [adminToken, clearAdminSession]);

  const closeAdminViews = useCallback(() => {
    setAdminAuthOpen(false);
    setControlHubOpen(false);
    if (window.location.hash === '#admin') {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
  }, []);

  const handleAdminSignOut = useCallback(async () => {
    if (adminToken && !adminToken.startsWith('local:')) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: {Authorization: `Bearer ${adminToken}`},
        });
      } catch {
        // ignore network errors on logout
      }
    }
    clearAdminSession();
    closeAdminViews();
  }, [adminToken, clearAdminSession, closeAdminViews]);

  // Route #admin hash or ?admin=1 query param to the portal (never bypassing auth)
  useEffect(() => {
    const checkRoute = () => {
      const h = window.location.hash.replace('#', '');
      const params = new URLSearchParams(window.location.search);
      if (h === 'admin' || params.get('admin') === '1') {
        void openAdminPortal();
      }
    };
    checkRoute();
    window.addEventListener('hashchange', checkRoute);
    return () => window.removeEventListener('hashchange', checkRoute);
  }, [openAdminPortal]);

  const navigateToSection = useCallback((sectionId: string) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }, []);

  const requireConfirmedLocation = useCallback(
    (onReady: () => void) => {
      if (
        !settings.delivery_on ||
        (locationConfirmed && deliveryPin.withinRadius)
      ) {
        onReady();
        return;
      }
      pendingPostLocationActionRef.current = onReady;
      setLocationGateOpen(true);
    },
    [settings.delivery_on, locationConfirmed, deliveryPin.withinRadius]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-zinc-900 dark:bg-[#0A0A0B] dark:text-zinc-100">
      <AnimatePresence>
        {booting && <BrandLoader fullscreen label="5ive7even · Crunch loud. Dip bold. Repeat." />}
      </AnimatePresence>

      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeSection={activeSection}
        onNavigate={navigateToSection}
        onOrderNow={() =>
          requireConfirmedLocation(() => navigateToSection('menu'))
        }
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        <HeroSection
          onOrderClick={() =>
            requireConfirmedLocation(() => navigateToSection('menu'))
          }
          onZonesClick={() => navigateToSection('zones')}
        />
        <MenuSection
          onSelectItem={(item) => setSelectedItem(item)}
          onAppliedPromo={() => setCartOpen(true)}
          onQuickReorder={() => setCartOpen(true)}
          onOpenLocationGate={() => setLocationGateOpen(true)}
          onRequireLocation={requireConfirmedLocation}
        />
        <DeliveryMapExplorer
          onStartOrder={() => {
            if (cart.length > 0) {
              setCartOpen(true);
            } else {
              navigateToSection('menu');
            }
          }}
        />
        <OrderTrackerSection
          onOpenCart={() => setCartOpen(true)}
          onBrowseMenu={() => navigateToSection('menu')}
          onSecretAdminTrigger={() => {
            void openAdminPortal();
          }}
        />
        <ReviewsSection />
      </main>

      <Footer />

      <ComboCustomizerSheet
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onAddedToBag={() => setCartOpen(true)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onAddMoreFromMenu={() => navigateToSection('menu')}
        onOpenZonesMap={() => navigateToSection('zones')}
        onRequestLocationCheck={() => setLocationGateOpen(true)}
        onOrderPlaced={(order) => {
          setConfirmedOrder(order);
        }}
      />

      <LocationCheckModal
        open={locationGateOpen}
        onClose={() => {
          pendingPostLocationActionRef.current = null;
          setLocationGateOpen(false);
        }}
        onOpenFullMap={() => navigateToSection('zones')}
        onConfirmed={() => {
          setLocationGateOpen(false);
          const pending = pendingPostLocationActionRef.current;
          pendingPostLocationActionRef.current = null;
          if (pending) {
            pending();
          } else {
            navigateToSection('menu');
          }
        }}
      />

      <WhatsAppOrderModal
        order={
          confirmedOrder
            ? orders.find((o) => o.order_id === confirmedOrder.order_id) ?? confirmedOrder
            : null
        }
        onClose={() => setConfirmedOrder(null)}
        onTrackOrder={() => navigateToSection('track')}
      />

      <AdminAuthModal
        open={adminAuthOpen}
        onClose={closeAdminViews}
        onAuthenticated={(token, username) => {
          saveAdminSession(token, username);
          setAdminAuthOpen(false);
          setControlHubOpen(true);
        }}
      />

      <ControlHubModal
        open={controlHubOpen && Boolean(adminToken)}
        onClose={closeAdminViews}
        adminUsername={adminUsername}
        onSignOut={() => {
          void handleAdminSignOut();
        }}
      />

      {/* Single Scroll-Triggered WhatsApp Bubble: compact icon by default, says Order on WhatsApp when clicked, closes when scrolling */}
      <AnimatePresence>
        {isScrolled &&
          (whatsappBubbleOpen ? (
            <motion.a
              key="whatsapp-bubble-open"
              initial={{opacity: 0, scale: 0.92}}
              animate={{opacity: 1, scale: 1}}
              exit={{opacity: 0, scale: 0.92}}
              transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
              href={buildWhatsAppQuickOrderUrl(settings.whatsapp, settings.business_name)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                vibrateTap();
                setWhatsappBubbleOpen(false);
              }}
              title="Order on WhatsApp"
              aria-label="Order on WhatsApp"
              className="fixed bottom-16 md:bottom-6 left-4 z-40 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-full bg-emerald-500 text-zinc-950 font-semibold text-xs shadow-[0_10px_28px_rgba(16,185,129,0.42)] hover:bg-emerald-400 active:scale-[0.97] transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">Order on WhatsApp</span>
            </motion.a>
          ) : (
            <motion.button
              key="whatsapp-bubble-closed"
              type="button"
              initial={{opacity: 0, y: 14, scale: 0.9}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: 10, scale: 0.9}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              onClick={() => {
                vibrateTap();
                whatsappOpenScrollYRef.current = window.scrollY;
                setWhatsappBubbleOpen(true);
              }}
              title="Order on WhatsApp"
              aria-label="Order on WhatsApp"
              className="fixed bottom-16 md:bottom-6 left-4 z-40 inline-flex items-center justify-center w-11 h-11 rounded-full bg-emerald-500 text-zinc-950 shadow-[0_10px_28px_rgba(16,185,129,0.42)] hover:bg-emerald-400 active:scale-[0.96] transition-colors"
            >
              <MessageCircle className="w-5 h-5 shrink-0" />
            </motion.button>
          ))}
      </AnimatePresence>

      <SiteAssistantWidget
        collapsed={isScrolled}
        onNavigate={navigateToSection}
        onOpenCart={() => setCartOpen(true)}
      />

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-32 md:bottom-20 right-4 z-[60] flex flex-col gap-2 max-w-xs w-full pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{opacity: 0, y: 12, scale: 0.96}}
              animate={{opacity: 1, y: 0, scale: 1}}
              exit={{opacity: 0, y: 8, scale: 0.96}}
              transition={{duration: 0.16}}
              className="pointer-events-auto p-3.5 rounded-xl bg-zinc-900 text-zinc-100 border border-white/10 shadow-xl flex items-center justify-between gap-3 text-xs font-medium"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {t.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : t.tone === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="truncate">{t.text}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-zinc-400 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StoreProvider>
          <MapsProvider>
            <AppShell />
          </MapsProvider>
        </StoreProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
