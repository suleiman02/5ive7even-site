import {useMemo, useState} from 'react';
import {
  Award,
  Bike,
  Check,
  Clock,
  ExternalLink,
  Flame,
  History,
  MessageCircle,
  RotateCcw,
  Search,
  UtensilsCrossed,
} from 'lucide-react';
import {
  LOYALTY_REWARD_POINTS,
  LOYALTY_REWARD_VALUE,
  LOYALTY_STAMP_GOAL,
  useStore,
} from '../context/StoreContext';
import {OrderRecord, OrderStatus} from '../types/controlSheet';
import {formatNaira, todayIsoDate} from '../utils/geo';
import {vibrateAdd} from '../utils/haptics';
import {buildWhatsAppOrderUrl} from '../utils/whatsapp';

interface OrderTrackerSectionProps {
  onOpenCart?: () => void;
  onBrowseMenu?: () => void;
  onSecretAdminTrigger?: () => void;
}

const PROGRESS_STEPS: Array<{status: OrderStatus; label: string; hint: string}> = [
  {status: 'New', label: 'New', hint: 'Order received by kitchen'},
  {status: 'Confirmed', label: 'Confirmed', hint: 'Payment & address verified'},
  {status: 'Cooking', label: 'Cooking', hint: 'Fries & yam frying fresh'},
  {status: 'Out for delivery', label: 'Out for delivery', hint: 'Rider en route to pin'},
  {status: 'Delivered', label: 'Delivered', hint: 'Enjoy hot and fresh'},
];

export function OrderTrackerSection({
  onOpenCart,
  onBrowseMenu,
  onSecretAdminTrigger,
}: OrderTrackerSectionProps) {
  const {
    orders,
    settings,
    activeCustomerPhone,
    setActiveCustomerPhone,
    getCustomerLoyalty,
    reorderFromOrder,
  } = useStore();

  const [lookupId, setLookupId] = useState<string>('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Delivered'>('All');

  const loyaltySummary = useMemo(
    () => getCustomerLoyalty(activeCustomerPhone),
    [getCustomerLoyalty, activeCustomerPhone]
  );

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

  const activeStepIdx = useMemo(() => {
    if (!activeOrder) return 0;
    if (activeOrder.order_status === 'Cancelled') return -1;
    return PROGRESS_STEPS.findIndex((s) => s.status === activeOrder.order_status);
  }, [activeOrder]);

  const stampsInCycle = loyaltySummary.stamps % LOYALTY_STAMP_GOAL;
  const filledStamps =
    loyaltySummary.stamps > 0 && stampsInCycle === 0
      ? LOYALTY_STAMP_GOAL
      : stampsInCycle;
  const stampProgressPct = Math.min(
    100,
    Math.round((filledStamps / LOYALTY_STAMP_GOAL) * 100)
  );

  const kitchenStats = useMemo(() => {
    const inKitchen = orders.filter(
      (o) =>
        o.order_status === 'New' ||
        o.order_status === 'Confirmed' ||
        o.order_status === 'Cooking'
    ).length;
    const outForDelivery = orders.filter(
      (o) => o.order_status === 'Out for delivery'
    ).length;
    const today = todayIsoDate();
    const deliveredToday = orders.filter(
      (o) => o.order_status === 'Delivered' && o.date_time.startsWith(today)
    ).length;
    const displayedQueue =
      settings.kitchen_queue_override !== null &&
      settings.kitchen_queue_override !== undefined
        ? settings.kitchen_queue_override
        : inKitchen;
    return {
      displayedQueue,
      outForDelivery,
      deliveredToday,
    };
  }, [orders, settings.kitchen_queue_override]);

  const handleReorder = (order: OrderRecord) => {
    vibrateAdd();
    reorderFromOrder(order);
    if (onOpenCart) onOpenCart();
  };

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
              Order History, Tracking &amp; Loyalty
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Check past orders, track live kitchen status, quick-reorder in one tap, or view your 7-order loyalty progress.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full md:w-80">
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

        {/* Live Kitchen Queue Update (Customer-Facing Trust & Loyalty Board) */}
        {settings.kitchen_queue_enabled && (
          <div className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                    Live Kitchen Queue Update
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {settings.kitchen_status_note}
                  </p>
                </div>
              </div>

              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {settings.kitchen_updated_at || 'Live'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Kitchen Pace
                </p>
                <p className="font-display text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {settings.kitchen_load_status}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Orders in Kitchen
                </p>
                <p className="font-mono text-base font-bold text-zinc-950 dark:text-white tabular-nums mt-0.5">
                  {kitchenStats.displayedQueue} active
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Fresh Fry Prep
                </p>
                <p className="font-mono text-base font-bold text-zinc-950 dark:text-white tabular-nums mt-0.5">
                  ~{settings.kitchen_prep_minutes} mins
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                  <Bike className="w-3 h-3 text-amber-500" />
                  <span>Out / Delivered Today</span>
                </p>
                <p className="font-mono text-base font-bold text-zinc-950 dark:text-white tabular-nums mt-0.5">
                  {kitchenStats.outForDelivery} / {kitchenStats.deliveredToday}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Loyalty Card (7 Delivered Orders) */}
        {settings.loyalty_enabled && (
          <div className="rounded-2xl p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-3">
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
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={activeCustomerPhone}
                  onChange={(e) => setActiveCustomerPhone(e.target.value)}
                  placeholder="Enter your phone to load loyalty"
                  aria-label="Loyalty phone number"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Points & Tier */}
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Tier: <strong className="text-zinc-950 dark:text-white">{loyaltySummary.tier}</strong>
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

              {/* 7-Order Stamp Progress */}
              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.08] space-y-2.5">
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
                        className={`h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold border transition-colors ${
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
            </div>
          </div>
        )}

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
              Once you place an order, your receipt, live kitchen steps, loyalty points, and one-tap reorder history will appear right here.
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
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

            {/* Right: Selected Order Live Timeline & Receipt (No Redundant Map) */}
            {activeOrder && (
              <div className="lg:col-span-7 rounded-2xl p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
                  <div>
                    <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Order #{activeOrder.order_id} · {activeOrder.date_time}
                    </p>
                    <h3 className="font-display text-xl font-bold text-zinc-950 dark:text-white mt-1">
                      {activeOrder.customer_name}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                      {activeOrder.address}
                    </p>
                  </div>

                  <div className="text-right">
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
                      href={activeOrder.map_link}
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
