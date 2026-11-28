import {
  Component,
  ReactNode,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {AnimatePresence, motion, MotionConfig} from 'motion/react';
import {AlertCircle, CheckCircle2, Info, MessageCircle, X} from 'lucide-react';
import {AuthProvider, useAuth} from './context/AuthContext';
import {StoreProvider, useStore} from './context/StoreContext';
import {MapsProvider} from './components/MapsProvider';
import {BrandLoader} from './components/BrandLoader';
import {LoginLandingPage} from './components/LoginLandingPage';
import {Header} from './components/Header';
import {HeroSection} from './components/HeroSection';
import {MenuSection} from './components/MenuSection';
import type {AccountModalTab} from './components/AccountModal';
import {MenuItem, OrderRecord} from './types/controlSheet';

const ComboCustomizerSheet = lazy(() =>
  import('./components/ComboCustomizerSheet').then((m) => ({
    default: m.ComboCustomizerSheet,
  }))
);
const DeliveryMapExplorer = lazy(() =>
  import('./components/DeliveryMapExplorer').then((m) => ({
    default: m.DeliveryMapExplorer,
  }))
);
const OrderTrackerSection = lazy(() =>
  import('./components/OrderTrackerSection').then((m) => ({
    default: m.OrderTrackerSection,
  }))
);
const ReviewsSection = lazy(() =>
  import('./components/ReviewsSection').then((m) => ({
    default: m.ReviewsSection,
  }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({
    default: m.CartDrawer,
  }))
);
const LocationCheckModal = lazy(() =>
  import('./components/LocationCheckModal').then((m) => ({
    default: m.LocationCheckModal,
  }))
);
const ControlHubModal = lazy(() =>
  import('./components/ControlHubModal').then((m) => ({
    default: m.ControlHubModal,
  }))
);
const AdminAuthModal = lazy(() =>
  import('./components/AdminAuthModal').then((m) => ({
    default: m.AdminAuthModal,
  }))
);
const WhatsAppOrderModal = lazy(() =>
  import('./components/WhatsAppOrderModal').then((m) => ({
    default: m.WhatsAppOrderModal,
  }))
);
const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({
    default: m.AccountModal,
  }))
);
const SiteAssistantWidget = lazy(() =>
  import('./components/SiteAssistantWidget').then((m) => ({
    default: m.SiteAssistantWidget,
  }))
);
const SiteTutorialModal = lazy(() =>
  import('./components/SiteTutorialModal').then((m) => ({
    default: m.SiteTutorialModal,
  }))
);
const Footer = lazy(() =>
  import('./components/Footer').then((m) => ({
    default: m.Footer,
  }))
);
import {buildWhatsAppQuickOrderUrl} from './utils/whatsapp';
import {vibrateTap} from './utils/haptics';
import {
  clearPendingPaystackAttempt,
  parsePaystackCallbackFromLocation,
  readPendingPaystackAttempt,
} from './utils/payment';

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
  const {user, authReady} = useAuth();
  const {
    settings,
    cart,
    orders,
    deliveryPin,
    locationConfirmed,
    toasts,
    dismissToast,
    updateOrderPayment,
    pushToast,
  } = useStore();
  const [guestAccess, setGuestAccess] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [paystackApiConfigured, setPaystackApiConfigured] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<AccountModalTab>('orders');
  const [locationGateOpen, setLocationGateOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [paymentModalView, setPaymentModalView] = useState<'payment' | 'result' | undefined>(
    undefined
  );
  const [paymentModalOutcome, setPaymentModalOutcome] = useState<
    'success' | 'failed' | undefined
  >(undefined);
  const [paymentFeedbackMsg, setPaymentFeedbackMsg] = useState('');
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [controlHubOpen, setControlHubOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [mountedChunks, setMountedChunks] = useState({
    customizer: false,
    cart: false,
    account: false,
    locationGate: false,
    orderModal: false,
    adminAuth: false,
    controlHub: false,
    tutorial: false,
    assistant: false,
  });
  const paystackCallbackHandledRef = useRef(false);
  const queuedPaystackCbRef = useRef<ReturnType<typeof parsePaystackCallbackFromLocation> | null>(
    null
  );
  const paystackGraceTimerRef = useRef<number | null>(null);

  const openAccountModal = useCallback((tab: AccountModalTab = 'orders') => {
    setAccountTab(tab);
    setAccountOpen(true);
  }, []);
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

  // Mount heavy lazy modal/widget chunks only once needed or after initial paint
  useEffect(() => {
    setMountedChunks((prev) => {
      const next = {
        ...prev,
        customizer: prev.customizer || Boolean(selectedItem),
        cart: prev.cart || cartOpen,
        account: prev.account || accountOpen,
        locationGate: prev.locationGate || locationGateOpen,
        orderModal: prev.orderModal || Boolean(confirmedOrder),
        adminAuth: prev.adminAuth || adminAuthOpen,
        controlHub: prev.controlHub || controlHubOpen,
        tutorial: prev.tutorial || tutorialOpen,
      };
      if (
        next.customizer === prev.customizer &&
        next.cart === prev.cart &&
        next.account === prev.account &&
        next.locationGate === prev.locationGate &&
        next.orderModal === prev.orderModal &&
        next.adminAuth === prev.adminAuth &&
        next.controlHub === prev.controlHub &&
        next.tutorial === prev.tutorial
      ) {
        return prev;
      }
      return next;
    });
  }, [
    selectedItem,
    cartOpen,
    accountOpen,
    locationGateOpen,
    confirmedOrder,
    adminAuthOpen,
    controlHubOpen,
    tutorialOpen,
  ]);

  useEffect(() => {
    if (!authReady || (!user && !guestAccess) || mountedChunks.assistant) return;
    const timer = window.setTimeout(() => {
      setMountedChunks((prev) => (prev.assistant ? prev : {...prev, assistant: true}));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [authReady, user, guestAccess, mountedChunks.assistant]);

  // Google Maps Demo Key Quota Banner listener
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Check if server-side Paystack API is configured
  useEffect(() => {
    let cancelled = false;
    fetch('/api/paystack/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {configured?: boolean} | null) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setPaystackApiConfigured(data.configured);
        }
      })
      .catch(() => {
        // optional endpoint in static mode
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Handle redirect return from Paystack back to Payment Feedback (waits cleanly for Firestore orders if needed)
  useEffect(() => {
    if (!authReady || paystackCallbackHandledRef.current) return;

    if (!queuedPaystackCbRef.current) {
      const parsed = parsePaystackCallbackFromLocation();
      if (!parsed.isCallback) return;
      queuedPaystackCbRef.current = parsed;
      setGuestAccess(true);

      // Strip query params immediately so refreshing doesn't replay the callback
      try {
        const cleanUrl =
          window.location.pathname + (window.location.hash || '');
        window.history.replaceState(null, '', cleanUrl);
      } catch {
        // ignore history errors
      }
    }

    const cb = queuedPaystackCbRef.current;
    if (!cb) return;

    const pending = readPendingPaystackAttempt();
    const targetOrderId = cb.orderId || pending?.orderId || orders[0]?.order_id || '';
    const targetOrder =
      (targetOrderId
        ? orders.find((o) => o.order_id === targetOrderId)
        : undefined) ??
      (!cb.orderId ? orders[0] : undefined) ??
      null;

    const isExplicitCancelOrFail =
      cb.statusParam === 'cancelled' ||
      cb.statusParam === 'canceled' ||
      cb.statusParam === 'failed';

    if (!targetOrder) {
      if (paystackGraceTimerRef.current === null) {
        paystackGraceTimerRef.current = window.setTimeout(() => {
          paystackGraceTimerRef.current = null;
          if (paystackCallbackHandledRef.current) return;
          paystackCallbackHandledRef.current = true;
          queuedPaystackCbRef.current = null;
          clearPendingPaystackAttempt();
          pushToast(
            isExplicitCancelOrFail
              ? 'Payment was cancelled on Paystack — open your order to retry.'
              : 'Returned from Paystack checkout.',
            isExplicitCancelOrFail ? 'error' : 'info'
          );
        }, 1800);
      }
      return;
    }

    if (paystackGraceTimerRef.current !== null) {
      window.clearTimeout(paystackGraceTimerRef.current);
      paystackGraceTimerRef.current = null;
    }
    paystackCallbackHandledRef.current = true;
    queuedPaystackCbRef.current = null;

    const refToVerify = cb.reference || pending?.reference || '';

    const broadcastOutcome = (
      outcome: 'success' | 'failed',
      message: string,
      updatedOrder: typeof targetOrder
    ) => {
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('5ive7even_paystack_cb');
          bc.postMessage({
            orderId: updatedOrder.order_id,
            outcome,
            message,
            payment_status: updatedOrder.payment_status,
            payment_reference: updatedOrder.payment_reference,
            payment_method_label: updatedOrder.payment_method_label,
          });
          bc.close();
        }
      } catch {
        // ignore BroadcastChannel unavailability
      }
    };

    const resolveCallback = async () => {
      if (isExplicitCancelOrFail) {
        clearPendingPaystackAttempt();
        const msg =
          cb.statusParam === 'failed'
            ? 'Payment failed on Paystack — you can retry or pay via another method below.'
            : 'Payment was cancelled on Paystack — you can retry whenever you are ready.';
        setPaymentModalView('result');
        setPaymentModalOutcome('failed');
        setPaymentFeedbackMsg(msg);
        setConfirmedOrder(targetOrder);
        broadcastOutcome('failed', msg, targetOrder);
        return;
      }

      if (refToVerify) {
        try {
          const res = await fetch(
            `/api/paystack/verify?reference=${encodeURIComponent(refToVerify)}`
          );
          if (res.ok) {
            const data = (await res.json()) as {
              verified?: boolean;
              status?: string;
              reference?: string;
              amountNaira?: number;
              channel?: string;
              gatewayResponse?: string;
            };
            clearPendingPaystackAttempt();
            if (data.verified) {
              if (
                typeof data.amountNaira === 'number' &&
                data.amountNaira > 0 &&
                data.amountNaira < Math.round(targetOrder.total)
              ) {
                const msg = `Amount mismatch: Paystack received ₦${data.amountNaira.toLocaleString()}, which is less than order total ₦${Math.round(targetOrder.total).toLocaleString()}. Order remains unpaid.`;
                setPaymentModalView('result');
                setPaymentModalOutcome('failed');
                setPaymentFeedbackMsg(msg);
                setConfirmedOrder(targetOrder);
                broadcastOutcome('failed', msg, targetOrder);
                return;
              }
              const verifiedRef = data.reference || refToVerify;
              const channelLabel = data.channel
                ? `Paystack (${data.channel})`
                : 'Paystack';
              updateOrderPayment(
                targetOrder.order_id,
                'Paid',
                verifiedRef,
                channelLabel
              );
              const msg = `Verified by Paystack (${channelLabel})${
                data.gatewayResponse ? ` · ${data.gatewayResponse}` : ''
              }`;
              const updatedOrder = {
                ...targetOrder,
                payment_status: 'Paid' as const,
                payment_reference: verifiedRef,
                payment_method_label: channelLabel,
              };
              setPaymentModalView('result');
              setPaymentModalOutcome('success');
              setPaymentFeedbackMsg(msg);
              setConfirmedOrder(updatedOrder);
              broadcastOutcome('success', msg, updatedOrder);
              return;
            }
            const failMsg =
              data.gatewayResponse ||
              `Paystack status: ${data.status || 'cancelled'}. You can retry below.`;
            setPaymentModalView('result');
            setPaymentModalOutcome('failed');
            setPaymentFeedbackMsg(failMsg);
            setConfirmedOrder(targetOrder);
            broadcastOutcome('failed', failMsg, targetOrder);
            return;
          }
        } catch {
          // fall through to link-based callback resolution
        }
      }

      if (cb.reference) {
        clearPendingPaystackAttempt();
        updateOrderPayment(
          targetOrder.order_id,
          'Paid',
          cb.reference,
          'Paystack'
        );
        const msg = `Paystack payment confirmed (${cb.reference})`;
        const updatedOrder = {
          ...targetOrder,
          payment_status: 'Paid' as const,
          payment_reference: cb.reference,
          payment_method_label: 'Paystack',
        };
        setPaymentModalView('result');
        setPaymentModalOutcome('success');
        setPaymentFeedbackMsg(msg);
        setConfirmedOrder(updatedOrder);
        broadcastOutcome('success', msg, updatedOrder);
      } else {
        setPaymentModalView('payment');
        setPaymentModalOutcome(undefined);
        setPaymentFeedbackMsg('');
        setConfirmedOrder(targetOrder);
      }
    };

    void resolveCallback();
  }, [authReady, orders, updateOrderPayment, pushToast]);

  useEffect(() => {
    return () => {
      if (paystackGraceTimerRef.current !== null) {
        window.clearTimeout(paystackGraceTimerRef.current);
      }
    };
  }, []);

  const openTutorial = useCallback(() => {
    setTutorialOpen(true);
    try {
      localStorage.setItem('5ive7even_tutorial_seen', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem('5ive7even_tutorial_seen', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  // Offer quick spotlight tutorial once on first storefront visit (never interrupt payment callbacks)
  useEffect(() => {
    if (!authReady) return;
    if (!user && !guestAccess) return;
    if (confirmedOrder || queuedPaystackCbRef.current) return;
    try {
      if (localStorage.getItem('5ive7even_tutorial_seen')) return;
      const timer = window.setTimeout(() => {
        openTutorial();
      }, 900);
      return () => window.clearTimeout(timer);
    } catch {
      // ignore storage errors
    }
  }, [authReady, user, guestAccess, confirmedOrder, openTutorial]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('5ive7even_paystack_cb');
      bc.onmessage = (
        event: MessageEvent<{
          orderId?: string;
          outcome?: 'success' | 'failed';
          message?: string;
          payment_status?: 'Pending' | 'Paid' | 'Refunded';
          payment_reference?: string;
          payment_method_label?: string;
        }>
      ) => {
        const d = event.data;
        if (!d?.orderId) return;
        const matched = orders.find((o) => o.order_id === d.orderId);
        if (!matched) return;
        if (d.outcome === 'success' && d.payment_status === 'Paid') {
          updateOrderPayment(
            matched.order_id,
            'Paid',
            d.payment_reference || '',
            d.payment_method_label || 'Paystack'
          );
          setConfirmedOrder({
            ...matched,
            payment_status: 'Paid',
            payment_reference: d.payment_reference || '',
            payment_method_label: d.payment_method_label || 'Paystack',
          });
        } else {
          setConfirmedOrder(matched);
        }
        setPaymentModalView('result');
        setPaymentModalOutcome(d.outcome === 'success' ? 'success' : 'failed');
        setPaymentFeedbackMsg(d.message || '');
      };
    } catch {
      // ignore BroadcastChannel errors
    }
    return () => {
      bc?.close();
    };
  }, [orders, updateOrderPayment]);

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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] dark:bg-[#0A0A0B]">
        <BrandLoader fullscreen label="5ive7even · Crunch loud. Dip bold. Repeat." />
      </div>
    );
  }

  if (!user && !guestAccess) {
    return (
      <>
        <LoginLandingPage onContinueAsGuest={() => setGuestAccess(true)} />
        <Suspense fallback={null}>
          {mountedChunks.adminAuth && (
            <AdminAuthModal
              open={adminAuthOpen}
              onClose={closeAdminViews}
              onAuthenticated={(token, username) => {
                saveAdminSession(token, username);
                setAdminAuthOpen(false);
                setControlHubOpen(true);
              }}
            />
          )}
          {mountedChunks.controlHub && (
            <ControlHubModal
              open={controlHubOpen && Boolean(adminToken)}
              onClose={closeAdminViews}
              adminUsername={adminUsername}
              onSignOut={() => {
                void handleAdminSignOut();
              }}
            />
          )}
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col overflow-x-clip bg-[#FAF9F7] text-zinc-900 dark:bg-[#0A0A0B] dark:text-zinc-100">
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
        onOpenAccount={() => openAccountModal('orders')}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        <HeroSection
          onOrderClick={() =>
            requireConfirmedLocation(() => navigateToSection('menu'))
          }
          onZonesClick={() => navigateToSection('zones')}
          onOpenTutorial={openTutorial}
        />
        <MenuSection
          onSelectItem={(item) => setSelectedItem(item)}
          onAppliedPromo={() => setCartOpen(true)}
          onQuickReorder={() => setCartOpen(true)}
          onOpenLocationGate={() => setLocationGateOpen(true)}
          onRequireLocation={requireConfirmedLocation}
        />
        <Suspense
          fallback={
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
              <div className="h-44 rounded-2xl skeleton-shimmer" />
            </div>
          }
        >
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
            onOpenAccount={() => openAccountModal('orders')}
            onPayOrder={(order) => {
              setPaymentModalView('payment');
              setPaymentModalOutcome(undefined);
              setPaymentFeedbackMsg('');
              setConfirmedOrder(order);
            }}
            onSecretAdminTrigger={() => {
              void openAdminPortal();
            }}
          />
          <ReviewsSection />
        </Suspense>
      </main>

      <Suspense fallback={null}>
        <Footer />
      </Suspense>

      <Suspense fallback={null}>
        {mountedChunks.customizer && (
          <ComboCustomizerSheet
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            onAddedToBag={() => setCartOpen(true)}
          />
        )}

        {mountedChunks.cart && (
          <CartDrawer
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            onAddMoreFromMenu={() => navigateToSection('menu')}
            onOpenZonesMap={() => navigateToSection('zones')}
            onRequestLocationCheck={() => setLocationGateOpen(true)}
            onOpenAccount={(tab) => openAccountModal(tab ?? 'orders')}
            onOrderPlaced={(order) => {
              setPaymentModalView(undefined);
              setPaymentModalOutcome(undefined);
              setPaymentFeedbackMsg('');
              setConfirmedOrder(order);
            }}
          />
        )}

        {mountedChunks.account && (
          <AccountModal
            open={accountOpen}
            initialTab={accountTab}
            onClose={() => setAccountOpen(false)}
            onReorderAndOpenBag={() => setCartOpen(true)}
            onSignedOut={() => setGuestAccess(false)}
          />
        )}

        {mountedChunks.locationGate && (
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
        )}

        {mountedChunks.orderModal && (
          <WhatsAppOrderModal
            order={
              confirmedOrder
                ? orders.find((o) => o.order_id === confirmedOrder.order_id) ?? confirmedOrder
                : null
            }
            initialView={paymentModalView}
            initialOutcome={paymentModalOutcome}
            feedbackMessage={paymentFeedbackMsg}
            paystackApiConfigured={paystackApiConfigured}
            onClose={() => {
              setConfirmedOrder(null);
              setPaymentModalView(undefined);
              setPaymentModalOutcome(undefined);
              setPaymentFeedbackMsg('');
            }}
            onTrackOrder={() => navigateToSection('track')}
          />
        )}

        {mountedChunks.adminAuth && (
          <AdminAuthModal
            open={adminAuthOpen}
            onClose={closeAdminViews}
            onAuthenticated={(token, username) => {
              saveAdminSession(token, username);
              setAdminAuthOpen(false);
              setControlHubOpen(true);
            }}
          />
        )}

        {mountedChunks.controlHub && (
          <ControlHubModal
            open={controlHubOpen && Boolean(adminToken)}
            onClose={closeAdminViews}
            adminUsername={adminUsername}
            onSignOut={() => {
              void handleAdminSignOut();
            }}
          />
        )}
      </Suspense>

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

      <Suspense fallback={null}>
        {mountedChunks.assistant && (
          <SiteAssistantWidget
            collapsed={isScrolled}
            onNavigate={navigateToSection}
            onOpenCart={() => setCartOpen(true)}
            onOpenTutorial={openTutorial}
          />
        )}

        {mountedChunks.tutorial && (
          <SiteTutorialModal
            open={tutorialOpen}
            onClose={closeTutorial}
            onNavigate={navigateToSection}
            onOpenCart={() => setCartOpen(true)}
          />
        )}
      </Suspense>

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-32 md:bottom-20 right-3 sm:right-4 z-[60] flex flex-col gap-2 max-w-[calc(100%-1.5rem)] sm:max-w-xs w-full pointer-events-none"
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
        <AuthProvider>
          <StoreProvider>
            <MapsProvider>
              <AppShell />
            </MapsProvider>
          </StoreProvider>
        </AuthProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
