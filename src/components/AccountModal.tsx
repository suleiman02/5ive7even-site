import {FormEvent, useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertCircle,
  Award,
  Check,
  Clock,
  CreditCard,
  ExternalLink,
  History,
  Lock,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {
  LOYALTY_REWARD_POINTS,
  LOYALTY_REWARD_VALUE,
  LOYALTY_STAMP_GOAL,
  useStore,
} from '../context/StoreContext';
import {OrderRecord} from '../types/controlSheet';
import {
  detectCardBrand,
  formatCardNumberInput,
  formatExpiryInput,
  validateCardInput,
} from '../utils/cards';
import {formatNaira} from '../utils/geo';
import {vibrateAdd, vibrateTap, vibrateWarning} from '../utils/haptics';

export type AccountModalTab = 'orders' | 'loyalty' | 'cards' | 'profile';

interface AccountModalProps {
  open: boolean;
  initialTab?: AccountModalTab;
  onClose: () => void;
  onReorderAndOpenBag: () => void;
  onSignedOut?: () => void;
}

export function AccountModal({
  open,
  initialTab = 'orders',
  onClose,
  onReorderAndOpenBag,
  onSignedOut,
}: AccountModalProps) {
  const {
    user,
    authBusy,
    authError,
    authPopupBlocked,
    authDomainUnauthorized,
    profile,
    savedCards,
    signInWithGoogle,
    signOutUser,
    saveProfile,
    addSavedCard,
    setDefaultCard,
    removeSavedCard,
    clearAuthError,
  } = useAuth();
  const {
    orders,
    settings,
    activeCustomerPhone,
    setActiveCustomerPhone,
    getCustomerLoyalty,
    reorderFromOrder,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<AccountModalTab>(initialTab);
  const [orderFilter, setOrderFilter] = useState<'All' | 'Active' | 'Delivered'>('All');

  // Add card state (never persisted raw)
  const [showAddCard, setShowAddCard] = useState(false);
  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [makeDefault, setMakeDefault] = useState(true);
  const [cardError, setCardError] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      clearAuthError();
      setCardError('');
    }
  }, [open, initialTab, clearAuthError]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || user?.displayName || '');
      setPhone(profile.phone || '');
      setDefaultAddress(profile.defaultAddress || '');
      if (profile.phone && !activeCustomerPhone) {
        setActiveCustomerPhone(profile.phone);
      }
      if (!cardholderName) {
        setCardholderName(profile.displayName || user?.displayName || '');
      }
    }
  }, [
    profile,
    user?.displayName,
    cardholderName,
    activeCustomerPhone,
    setActiveCustomerPhone,
  ]);

  const loyaltySummary = useMemo(
    () => getCustomerLoyalty(activeCustomerPhone || profile?.phone || ''),
    [getCustomerLoyalty, activeCustomerPhone, profile?.phone]
  );
  const stampsInCycle = loyaltySummary.stamps % LOYALTY_STAMP_GOAL;
  const filledStamps =
    loyaltySummary.stamps > 0 && stampsInCycle === 0
      ? LOYALTY_STAMP_GOAL
      : stampsInCycle;
  const stampProgressPct = Math.min(
    100,
    Math.round((filledStamps / LOYALTY_STAMP_GOAL) * 100)
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'Delivered') return o.order_status === 'Delivered';
      if (orderFilter === 'Active') {
        return o.order_status !== 'Delivered' && o.order_status !== 'Cancelled';
      }
      return true;
    });
  }, [orders, orderFilter]);

  const handleReorder = (order: OrderRecord) => {
    vibrateAdd();
    reorderFromOrder(order);
    onClose();
    onReorderAndOpenBag();
  };

  const handleSaveNewCard = async (e: FormEvent) => {
    e.preventDefault();
    setCardError('');
    const check = validateCardInput({
      cardholderName,
      cardNumber,
      expiry,
      cvv,
    });
    if (!check.ok) {
      vibrateWarning();
      setCardError(check.message);
      return;
    }

    setSavingCard(true);
    try {
      const saved = await addSavedCard({
        ...check.card,
        isDefault: makeDefault || savedCards.length === 0,
      });
      if (saved) {
        vibrateTap();
        pushToast(
          `${saved.brand} •••• ${saved.last4} saved for future checkouts`,
          'success'
        );
        setCardNumber('');
        setExpiry('');
        setCvv('');
        setShowAddCard(false);
      }
    } finally {
      setSavingCard(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const ok = await saveProfile({
        displayName,
        phone,
        defaultAddress,
      });
      if (ok) {
        vibrateTap();
        pushToast('Profile details saved', 'success');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const previewBrand = detectCardBrand(cardNumber);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="5ive7even Account"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.18}}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{opacity: 0, y: 24, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 16, scale: 0.98}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
              {user ? (
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={profile?.displayName || user.displayName || 'Account'}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-amber-500/40 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-amber-500 text-zinc-950 font-bold text-sm flex items-center justify-center shrink-0">
                      {(profile?.displayName || user.displayName || 'U')
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white truncate">
                      {profile?.displayName || user.displayName || 'My Account'}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                      Sign In to 5ive7even
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Sync order history &amp; saved cards across devices
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1.5 shrink-0">
                {user && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      await signOutUser();
                      onClose();
                      if (onSignedOut) onSignedOut();
                    }}
                    title="Sign Out"
                    aria-label="Sign out"
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs font-semibold border border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:text-red-500 hover:border-red-500/40 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close account modal"
                  className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!user ? (
              <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
                <div className="space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-start gap-3">
                    <History className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-zinc-950 dark:text-white">
                        Persistent Order History
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Every combo order, live kitchen status, and 1-tap reorder stays synced to your account.
                      </p>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-start gap-3">
                    <CreditCard className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-zinc-950 dark:text-white">
                        Save Card Details Safely
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Keep masked card summaries ready for faster checkouts without re-entering everything.
                      </p>
                    </div>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 space-y-2"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{authError}</span>
                    </div>
                    {!authDomainUnauthorized &&
                      (authPopupBlocked ||
                        (typeof window !== 'undefined' && window.self !== window.top)) &&
                      typeof window !== 'undefined' && (
                        <a
                          href={window.location.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold underline text-zinc-900 dark:text-white"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open in New Tab to Sign In</span>
                        </a>
                      )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {authBusy ? 'Signing in...' : 'Continue with Google'}
                  </span>
                </button>
              </div>
            ) : (
              <>
                {/* Account Tabs */}
                <div className="px-5 py-2.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {[
                    {
                      id: 'orders' as const,
                      label: `Orders (${orders.length})`,
                      icon: History,
                    },
                    {
                      id: 'loyalty' as const,
                      label: 'Loyalty',
                      icon: Award,
                    },
                    {
                      id: 'cards' as const,
                      label: `Cards (${savedCards.length})`,
                      icon: CreditCard,
                    },
                    {id: 'profile' as const, label: 'Profile', icon: User},
                  ].map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id)}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-amber-500 text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 pb-safe space-y-4">
                  {tab === 'orders' && (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                          Synced to {user.email}
                        </p>
                        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
                          {(['All', 'Active', 'Delivered'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setOrderFilter(f)}
                              className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                                orderFilter === f
                                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                                  : 'text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredOrders.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] text-center space-y-2">
                          <History className="w-6 h-6 mx-auto text-zinc-400" />
                          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                            No orders in {orderFilter.toLowerCase()} yet
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Orders placed while signed in appear here automatically across your devices.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {filteredOrders.map((order) => (
                            <div
                              key={order.order_id}
                              className="p-4 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-mono text-xs font-bold text-zinc-950 dark:text-white">
                                    #{order.order_id} · {order.order_status}
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    <span>{order.date_time}</span>
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                    {formatNaira(order.total)}
                                  </span>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {order.payment_status}
                                    {order.payment_method_label
                                      ? ` · ${order.payment_method_label}`
                                      : ''}
                                  </p>
                                </div>
                              </div>

                              <p className="text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-line leading-relaxed">
                                {order.items}
                              </p>

                              <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2">
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {order.address}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleReorder(order)}
                                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 shrink-0"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reorder</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'loyalty' && (
                    <div className="space-y-4">
                      {!settings.loyalty_enabled ? (
                        <div className="p-6 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] text-center space-y-2">
                          <Award className="w-6 h-6 mx-auto text-zinc-400" />
                          <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                            Loyalty program is currently paused
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Check back soon — your past order count stays safe.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="p-4 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                            <div className="flex items-center gap-2">
                              <Award className="w-4 h-4 text-amber-500" />
                              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                                5ive7even 7-Order Loyalty Card
                              </h3>
                            </div>
                            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              Every delivered order unlocks <strong className="text-zinc-950 dark:text-white">1 stamp</strong> plus 50 points per ₦1,000 spent. Reach{' '}
                              <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-200">
                                {LOYALTY_STAMP_GOAL} delivered orders
                              </span>{' '}
                              (or {LOYALTY_REWARD_POINTS} pts) for{' '}
                              <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                                {formatNaira(LOYALTY_REWARD_VALUE)} off
                              </span>
                              .
                            </p>
                            <input
                              type="tel"
                              value={activeCustomerPhone}
                              onChange={(e) => setActiveCustomerPhone(e.target.value)}
                              placeholder="Enter phone number to check stamps"
                              aria-label="Loyalty phone number"
                              className="w-full min-h-[42px] px-3.5 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                            />
                          </div>

                          <div className="p-4 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                Tier:{' '}
                                <strong className="text-zinc-950 dark:text-white">
                                  {loyaltySummary.tier}
                                </strong>
                              </span>
                              <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                                {loyaltySummary.points} pts
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                              <div
                                style={{width: `${stampProgressPct}%`}}
                                className="h-full bg-amber-500 transition-all duration-300"
                              />
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                              {loyaltySummary.rewardAvailable
                                ? `Reward unlocked: ${formatNaira(LOYALTY_REWARD_VALUE)} off ready in your bag`
                                : `${LOYALTY_STAMP_GOAL - filledStamps} more delivered ${LOYALTY_STAMP_GOAL - filledStamps === 1 ? 'order' : 'orders'} to unlock ${formatNaira(LOYALTY_REWARD_VALUE)} off`}
                            </p>
                          </div>

                          <div className="p-4 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                Delivered Stamps
                              </span>
                              <span className="font-mono text-zinc-950 dark:text-white tabular-nums">
                                {filledStamps} / {LOYALTY_STAMP_GOAL}
                              </span>
                            </div>
                            <div className="grid grid-cols-7 gap-1.5">
                              {[1, 2, 3, 4, 5, 6, 7].map((slot) => {
                                const filled = slot <= filledStamps;
                                return (
                                  <span
                                    key={slot}
                                    className={`h-9 rounded-lg flex items-center justify-center font-mono text-xs font-bold border transition-colors ${
                                      filled
                                        ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                        : 'border-zinc-300 dark:border-zinc-700 text-zinc-400'
                                    }`}
                                  >
                                    {filled ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : slot}
                                  </span>
                                );
                              })}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {loyaltySummary.pendingOrders > 0
                                ? `${loyaltySummary.pendingOrders} active ${loyaltySummary.pendingOrders === 1 ? 'order' : 'orders'} will credit on delivery`
                                : loyaltySummary.name
                                  ? `Member: ${loyaltySummary.name} · ${loyaltySummary.stamps} delivered total`
                                  : 'Stamps credit automatically once an order is delivered'}
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {tab === 'cards' && (
                    <div className="space-y-4">
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          For your security, only your card brand, expiry, and last 4 digits are saved. Full card numbers and CVV codes are never stored.
                        </span>
                      </div>

                      {savedCards.length > 0 && (
                        <div className="space-y-2.5">
                          {savedCards.map((card) => (
                            <div
                              key={card.id}
                              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                                card.isDefault
                                  ? 'bg-amber-500/10 border-amber-500/40'
                                  : 'bg-white dark:bg-[#17171B] border-zinc-900/[0.08] dark:border-white/[0.08]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-amber-400 flex items-center justify-center shrink-0">
                                  <CreditCard className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="font-mono text-xs font-bold text-zinc-950 dark:text-white flex items-center gap-1.5">
                                    <span>
                                      {card.brand} •••• {card.last4}
                                    </span>
                                    {card.isDefault && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-amber-600 dark:text-amber-400">
                                        <Star className="w-3 h-3 fill-current" />
                                        Default
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {card.cardholderName} · Exp {card.expiryMonth}/{card.expiryYear}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!card.isDefault && (
                                  <button
                                    type="button"
                                    onClick={() => void setDefaultCard(card.id)}
                                    className="min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-amber-500"
                                  >
                                    Set Default
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void removeSavedCard(card.id)}
                                  aria-label={`Remove ${card.brand} ending ${card.last4}`}
                                  className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {!showAddCard ? (
                        <button
                          type="button"
                          onClick={() => setShowAddCard(true)}
                          className="w-full min-h-[44px] px-4 rounded-xl border border-dashed border-zinc-900/20 dark:border-white/20 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors flex items-center justify-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Save New Card for Later</span>
                        </button>
                      ) : (
                        <form
                          onSubmit={handleSaveNewCard}
                          className="p-4 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold text-zinc-950 dark:text-white flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-500" />
                              <span>Add Card ({previewBrand})</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowAddCard(false);
                                setCardError('');
                              }}
                              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>

                          <input
                            type="text"
                            required
                            value={cardholderName}
                            onChange={(e) => setCardholderName(e.target.value)}
                            placeholder="Cardholder full name"
                            aria-label="Cardholder full name"
                            className="w-full min-h-[40px] px-3 rounded-xl text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />

                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={cardNumber}
                            onChange={(e) =>
                              setCardNumber(formatCardNumberInput(e.target.value))
                            }
                            placeholder="Card number (4000 1234 5678 9010)"
                            aria-label="Card number"
                            className="w-full min-h-[40px] px-3 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />

                          <div className="grid grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              required
                              value={expiry}
                              onChange={(e) =>
                                setExpiry(formatExpiryInput(e.target.value))
                              }
                              placeholder="MM/YY"
                              aria-label="Expiry date"
                              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              required
                              value={cvv}
                              onChange={(e) =>
                                setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="CVV"
                              aria-label="CVV"
                              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                          </div>

                          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={makeDefault}
                              onChange={(e) => setMakeDefault(e.target.checked)}
                              className="accent-amber-500"
                            />
                            <span>Set as default checkout card</span>
                          </label>

                          {cardError && (
                            <p className="text-xs text-red-500">{cardError}</p>
                          )}

                          <button
                            type="submit"
                            disabled={savingCard}
                            className="w-full min-h-[42px] rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {savingCard ? 'Saving...' : 'Save Card Summary'}
                            </span>
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {tab === 'profile' && (
                    <form onSubmit={handleSaveProfile} className="space-y-3.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="acc-name"
                          className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                        >
                          Full Name
                        </label>
                        <input
                          id="acc-name"
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="w-full min-h-[42px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="acc-phone"
                          className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                        >
                          Phone / WhatsApp Number
                        </label>
                        <input
                          id="acc-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="080XXXXXXXX"
                          className="w-full min-h-[42px] px-3.5 rounded-xl text-sm font-mono bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="acc-addr"
                          className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                        >
                          Default Delivery Address
                        </label>
                        <input
                          id="acc-addr"
                          type="text"
                          value={defaultAddress}
                          onChange={(e) => setDefaultAddress(e.target.value)}
                          placeholder="House no, Street, Dakwa / Dei-Dei / Kubwa"
                          className="w-full min-h-[42px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="w-full min-h-[44px] rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-60 transition-colors"
                      >
                        {savingProfile ? 'Saving...' : 'Save Profile'}
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
