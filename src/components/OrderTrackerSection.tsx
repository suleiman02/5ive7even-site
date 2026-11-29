import {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Clock,
  CreditCard,
  ExternalLink,
  Flame,
  History,
  LogIn,
  MessageCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  Timer,
  UtensilsCrossed,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useStore} from '../context/StoreContext';
import {OrderRecord, OrderStatus} from '../types/controlSheet';
import {formatNaira} from '../utils/geo';
import {vibrateAdd} from '../utils/haptics';
import {normalizeSafePaymentUrl} from '../utils/payment';
import {buildWhatsAppOrderUrl} from '../utils/whatsapp';

interface OrderTrackerSectionProps {
  onOpenCart?: () => void;
  onBrowseMenu?: () => void;
  onOpenAccount?: () => void;
  onPayOrder?: (order: OrderRecord) => void;
  onSecretAdminTrigger?: () => void;
}

const PROGRESS_STEPS: Array<{status: OrderStatus; label: string; hint: string}> = [
  {status: 'New', label: 'New', hint: 'Order received by kitchen'},
  {status: 'Confirmed', label: 'Confirmed', hint: 'Payment & address verified'},
  {status: 'Cooking', label: 'Cooking', hint: 'Fries & yam frying fresh'},
  {status: 'Out for delivery', label: 'Out for delivery', hint: 'Rider en route to pin'},
  {status: 'Delivered', label: 'Delivered', hint: 'Enjoy hot and fresh'},
];

function formatCountdownMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function OrderTrackerSection({
  onOpenCart,
  onBrowseMenu,
  onOpenAccount,
  onPayOrder,
  onSecretAdminTrigger,
}: OrderTrackerSectionProps) {
  const {user} = useAuth();
  const {orders, settings, reorderFromOrder} = useStore();

  const [lookupId, setLookupId] = useState<string>('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Delivered'>('All');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const filteredOrders = useMemo(() => {
    const q = lookupId.trim().toLowerCase();
    return orders.filter((o) => {
      const matchesFilter =
        statusFilter === 'All'
          ? true
          : statusFilter === 'Delivered'
            ? o.order_status === 'Delivered'
            : o.order_status !== 'Delivered' && o.order_status !== 'Cancelled';
      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        o.order_id.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q)
      );
    });
  }, [orders, lookupId, statusFilter]);

  const activeOrder: OrderRecord | undefined = useMemo(() => {
    if (selectedOrderId) {
      const exact = orders.find((o) => o.order_id === selectedOrderId);
      if (exact) return exact;
    }
    return filteredOrders[0] ?? orders[0];
  }, [orders, filteredOrders, selectedOrderId]);

  const isCountingDown =
    activeOrder?.order_status === 'Confirmed' ||
    activeOrder?.order_status === 'Cooking';

  useEffect(() => {
    if (!isCountingDown) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isCountingDown, activeOrder?.order_id, activeOrder?.order_status]);

  const prepMinutes = Math.max(5, Number(settings.kitchen_prep_minutes || 15));
  const prepCountdown = useMemo(() => {
    if (!activeOrder) return null;
    const totalSec = prepMinutes * 60;
    const fallbackStart = Date.parse(activeOrder.date_time.replace(' ', 'T'));
    const startMs =
      activeOrder.prep_started_at && activeOrder.prep_started_at > 0
        ? activeOrder.prep_started_at
        : Number.isNaN(fallbackStart)
          ? nowMs
          : fallbackStart;
    const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const remainingSec = Math.max(0, totalSec - elapsedSec);
    const progressPct = Math.min(100, Math.max(0, Math.round((elapsedSec / totalSec) * 100)));
    const readyAtDate = new Date(startMs + totalSec * 1000);
    const readyAtLabel = readyAtDate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      totalSec,
      remainingSec,
      progressPct,
      readyAtLabel,
      formattedRemaining: formatCountdownMMSS(remainingSec),
    };
  }, [activeOrder, prepMinutes, nowMs]);

  const activeStepIdx = useMemo(() => {
    if (!activeOrder) return 0;
    if (activeOrder.order_status === 'Cancelled') return -1;
    return PROGRESS_STEPS.findIndex((s) => s.status === activeOrder.order_status);
  }, [activeOrder]);

  const handleReorder = (order: OrderRecord) => {
    vibrateAdd();
    reorderFromOrder(order);
    if (onOpenCart) onOpenCart();
  };

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = prepCountdown
    ? ringCircumference * (1 - prepCountdown.progressPct / 100)
    : 0;

  return (
    <section
      id="track"
      className="py-8 md:py-14 border-b border-zinc-900/[0.08] dark:border-white/[0.08]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* Section Header + Search */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Order History &amp; Live Tracking
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Follow your live prep countdown once confirmed, check past orders, or quick-reorder in one tap.
            </p>
          </div>

          <div
            data-tutorial="track-order"
            className="flex items-center gap-2 w-full md:w-80"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookupId}
                onChange={(e) => {
                  const val = e.target.value;
                  const normalized = val.trim().toLowerCase();
                  if (
                    (normalized === '#admin' || normalized === 'admin') &&
                    onSecretAdminTrigger
                  ) {
                    setLookupId('');
                    onSecretAdminTrigger();
                    return;
                  }
                  setLookupId(val);
                }}
                placeholder="Search order ID or phone"
                aria-label="Search order history by order ID or phone"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl text-sm font-mono bg-white dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Account Sync Banner for Persistent Order History */}
        <div className="rounded-2xl p-4 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                user
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-amber-500/15 text-amber-500'
              }`}
            >
              {user ? <ShieldCheck className="w-4 h-4" /> : <History className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                {user
                  ? `Order History synced to ${user.email}`
                  : 'Sign in to sync your Order History & saved cards'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {user
                  ? 'Your past orders, payment records, loyalty stamps, and 1-tap reorders follow your account across devices.'
                  : 'Sign in with Google to save past orders, delivery pins, and cards across sessions.'}
              </p>
            </div>
          </div>
          {onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{user ? 'Open Account' : 'Sign In'}</span>
            </button>
          )}
        </div>

        {/* Order History & Live Tracker */}
        {orders.length === 0 ? (
          <div className="rounded-2xl p-10 text-center bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-500">
              <History className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
              No orders placed yet
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              Once you place an order, your receipt, estimated kitchen prep countdown, and one-tap reorder history will appear right here.
            </p>
            {onBrowseMenu && (
              <button
                type="button"
                onClick={onBrowseMenu}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Browse Menu</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
            {/* Left: Filterable Order History List */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Order History ({filteredOrders.length})
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08]">
                  {(['All', 'Active', 'Delivered'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors ${
                        statusFilter === tab
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No orders match "{lookupId}" in {statusFilter.toLowerCase()}.
                </div>
              ) : (
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {filteredOrders.map((order) => {
                    const selected = activeOrder?.order_id === order.order_id;
                    return (
                      <div
                        key={order.order_id}
                        onClick={() => setSelectedOrderId(order.order_id)}
                        className={`p-4 rounded-2xl border cursor-pointer transition-colors space-y-2.5 ${
                          selected
                            ? 'bg-amber-500/10 border-amber-500/50'
                            : 'bg-white dark:bg-[#131316] border-zinc-900/[0.08] dark:border-white/[0.08] hover:border-amber-500/30'
                        }`}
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
                          <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                            {formatNaira(order.total)}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-2 whitespace-pre-line">
                          {order.items}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {order.address}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleReorder(order);
                            }}
                            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reorder</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Selected Order Live Timeline, Visual Prep Countdown & Receipt */}
            {activeOrder && (
              <div className="lg:col-span-7 rounded-2xl p-4 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-5 sm:space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Order #{activeOrder.order_id} · {activeOrder.date_time}
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-white mt-1 truncate">
                      {activeOrder.customer_name}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 break-words">
                      {activeOrder.address}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      {activeOrder.order_status}
                    </span>
                    <p className="font-mono text-base font-bold text-zinc-950 dark:text-white tabular-nums mt-0.5">
                      {formatNaira(activeOrder.total)}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Payment: {activeOrder.payment_status}
                    </p>
                  </div>
                </div>

                {/* Visual Estimated Preparation Countdown Timer */}
                {activeOrder.order_status === 'New' && (
                  <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                        <Timer className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                          Waiting for Kitchen Confirmation
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Your {prepMinutes}-minute prep countdown starts as soon as the kitchen confirms this order.
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                      ~{prepMinutes}:00
                    </span>
                  </div>
                )}

                {isCountingDown && prepCountdown && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {/* Circular SVG Ring Timer */}
                        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                          <svg
                            viewBox="0 0 64 64"
                            className="w-full h-full -rotate-90"
                            aria-hidden="true"
                          >
                            <circle
                              cx="32"
                              cy="32"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="5"
                              className="text-amber-500/20"
                            />
                            <circle
                              cx="32"
                              cy="32"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="5"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringOffset}
                              className="text-amber-500 transition-[stroke-dashoffset] duration-700 ease-linear"
                            />
                          </svg>
                          <Flame className="w-4 h-4 text-amber-500 absolute" />
                        </div>

                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                            {activeOrder.order_status === 'Cooking'
                              ? 'Cooking Fresh Now'
                              : 'Order Confirmed · Prep Active'}
                          </p>
                          <p className="font-display text-sm sm:text-base font-bold text-zinc-950 dark:text-white mt-0.5">
                            {prepCountdown.remainingSec > 0
                              ? 'Estimated Preparation Time'
                              : 'Batch Finishing & Packing'}
                          </p>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                            {prepCountdown.remainingSec > 0
                              ? `Est. ready for rider dispatch around ${prepCountdown.readyAtLabel}`
                              : 'Kitchen is wrapping up your hot combo for rider hand-off.'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white tabular-nums tracking-tight">
                          {prepCountdown.formattedRemaining}
                        </p>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          {prepCountdown.remainingSec > 0 ? 'min : sec' : 'ready soon'}
                        </p>
                      </div>
                    </div>

                    {/* Linear Progress Bar */}
                    <div className="space-y-1">
                      <div className="w-full h-2 rounded-full bg-amber-500/20 overflow-hidden">
                        <div
                          style={{width: `${prepCountdown.progressPct}%`}}
                          className="h-full bg-amber-500 transition-all duration-700 ease-linear"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                        <span>{prepCountdown.progressPct}% prepped</span>
                        <span>{prepMinutes} min target prep</span>
                      </div>
                    </div>
                  </div>
                )}

                {(activeOrder.order_status === 'Out for delivery' ||
                  activeOrder.order_status === 'Delivered') && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                          {activeOrder.order_status === 'Out for delivery'
                            ? 'Preparation Complete · Out for Delivery'
                            : 'Prepared & Delivered'}
                        </p>
                        <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                          {activeOrder.order_status === 'Out for delivery'
                            ? 'Fresh batch packed hot and heading to your drop-off pin.'
                            : activeOrder.delivered_at
                              ? `Completed at ${activeOrder.delivered_at}`
                              : 'Order completed.'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                      00:00
                    </span>
                  </div>
                )}

                {activeOrder.order_status === 'Cancelled' ? (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-500 font-medium">
                    This order was cancelled. Reach out on WhatsApp if you need help.
                  </div>
                ) : (
                  <ol className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {PROGRESS_STEPS.map((step, idx) => {
                      const done = idx < activeStepIdx;
                      const current = idx === activeStepIdx;
                      return (
                        <li key={step.status} className="flex items-start gap-3">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-semibold shrink-0 border ${
                              done
                                ? 'bg-emerald-500 border-emerald-500 text-zinc-950'
                                : current
                                  ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                  : 'border-zinc-300 dark:border-zinc-700 text-zinc-400'
                            }`}
                          >
                            {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                          </span>
                          <div className="pt-0.5">
                            <p
                              className={`text-sm font-semibold ${
                                current || done
                                  ? 'text-zinc-950 dark:text-white'
                                  : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {step.label}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {step.hint}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-200">
                    Items Ordered
                  </p>
                  <p className="whitespace-pre-line leading-relaxed">{activeOrder.items}</p>
                  {activeOrder.notes && (
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Notes: {activeOrder.notes}
                    </p>
                  )}
                  {activeOrder.rider && (
                    <p className="text-amber-600 dark:text-amber-400 font-medium">
                      Rider: {activeOrder.rider}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeOrder.payment_status !== 'Paid' &&
                      activeOrder.order_status !== 'Cancelled' &&
                      onPayOrder && (
                        <button
                          type="button"
                          onClick={() => onPayOrder(activeOrder)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#0A2540] dark:bg-[#00C3F7] text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-95 transition-opacity"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay {formatNaira(activeOrder.total)} on Paystack</span>
                        </button>
                      )}
                    <a
                      href={buildWhatsAppOrderUrl(
                        settings.whatsapp,
                        activeOrder,
                        settings.business_name
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send Receipt on WhatsApp</span>
                    </a>
                    <a
                      href={normalizeSafePaymentUrl(activeOrder.map_link) ?? '#zones'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-zinc-900/10 dark:border-white/10 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40"
                    >
                      <span>Drop-Off Pin</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleReorder(activeOrder)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reorder</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
