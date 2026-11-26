import {useEffect, useMemo, useState} from 'react';
import {motion} from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  CupSoda,
  Flame,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  Tag,
  UtensilsCrossed,
  Wand2,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {MenuItem} from '../types/controlSheet';
import {resolveAssetUrl} from '../utils/assets';
import {formatNaira} from '../utils/geo';
import {vibrateAdd, vibrateTap, vibrateWarning} from '../utils/haptics';
import {getSmartOrderSuggestions, OrderSuggestion} from '../utils/smartSuggestions';
import {buildWhatsAppQuickOrderUrl} from '../utils/whatsapp';

interface MenuSectionProps {
  onSelectItem: (item: MenuItem) => void;
  onAppliedPromo?: () => void;
  onQuickReorder?: () => void;
  onOpenLocationGate?: () => void;
  onRequireLocation?: (action: () => void) => void;
}

function MenuCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl overflow-hidden bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col justify-between animate-pulse"
    >
      <div>
        <div className="aspect-[4/3] w-full bg-zinc-200 dark:bg-zinc-800/80" />
        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-16 rounded bg-amber-500/20" />
          </div>
          <div className="h-5 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="space-y-1.5 pt-1">
            <div className="h-3.5 w-full rounded bg-zinc-200/80 dark:bg-zinc-800/70" />
            <div className="h-3.5 w-5/6 rounded bg-zinc-200/80 dark:bg-zinc-800/70" />
          </div>
        </div>
      </div>

      <div className="px-5 pb-5 pt-3 flex items-center justify-between gap-3 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
        <div className="h-5 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-10 w-24 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

export function MenuSection({
  onSelectItem,
  onAppliedPromo,
  onQuickReorder,
  onOpenLocationGate,
  onRequireLocation,
}: MenuSectionProps) {
  const {
    menu,
    options,
    orders,
    cart,
    settings,
    deliveryPin,
    locationConfirmed,
    isSyncing,
    appliedPromo,
    addToCart,
    applyPromoCode,
    removePromoCode,
    reorderFromOrder,
    pushToast,
  } = useStore();
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [emailCode, setEmailCode] = useState('');
  const [isMenuUpdating, setIsMenuUpdating] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsMenuUpdating(false), 320);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCategoryChange = (cat: string) => {
    if (cat === activeCategory) return;
    setActiveCategory(cat);
    setIsMenuUpdating(true);
    window.setTimeout(() => setIsMenuUpdating(false), 200);
  };

  const runWithLocationCheck = (action: () => void) => {
    if (onRequireLocation) {
      onRequireLocation(action);
    } else {
      action();
    }
  };

  const availableMenu = useMemo(
    () =>
      menu
        .filter((m) => m.available)
        .sort((a, b) => a.sort_order - b.sort_order),
    [menu]
  );

  const lastOrder = orders[0];

  const categories = useMemo(() => {
    const unique = Array.from(new Set(availableMenu.map((m) => m.category)));
    return ['All', ...unique];
  }, [availableMenu]);

  const filteredItems = useMemo(() => {
    if (activeCategory === 'All') return availableMenu;
    return availableMenu.filter((m) => m.category === activeCategory);
  }, [availableMenu, activeCategory]);

  const dipOptions = useMemo(
    () => options.filter((o) => o.group === 'dip' && o.available),
    [options]
  );

  const baseOptions = useMemo(
    () => options.filter((o) => o.group === 'base' && o.available),
    [options]
  );

  const smartSuggestions = useMemo(
    () =>
      getSmartOrderSuggestions({
        cart,
        menu,
        options,
        orders,
        limit: 3,
      }),
    [cart, menu, options, orders]
  );

  const handleApplyEmailCode = () => {
    const res = applyPromoCode(emailCode);
    if (res.ok) vibrateTap();
    else vibrateWarning();
    pushToast(res.message, res.ok ? 'success' : 'error');
    if (res.ok && onAppliedPromo) {
      onAppliedPromo();
    }
  };

  const handleQuickReorder = () => {
    if (!lastOrder) return;
    vibrateAdd();
    reorderFromOrder(lastOrder);
    if (onQuickReorder) {
      onQuickReorder();
    } else if (onAppliedPromo) {
      onAppliedPromo();
    }
  };

  const handleAddSuggestion = (s: OrderSuggestion) => {
    if (!settings.orders_open) {
      vibrateWarning();
      pushToast('Orders are currently paused.', 'error');
      return;
    }
    vibrateAdd();
    addToCart({
      menuId: s.menuItem.id,
      category: s.menuItem.category,
      name: s.menuItem.name,
      size: s.menuItem.size,
      baseOption: s.baseOption,
      dipOption: s.dipOption,
      unitPrice: s.price,
      qty: 1,
      image_url: s.menuItem.image_url,
    });
    if (onAppliedPromo) {
      onAppliedPromo();
    }
  };

  const handleQuickAddDrink = (item: MenuItem) => {
    if (!settings.orders_open) {
      vibrateWarning();
      pushToast('Orders are currently paused.', 'error');
      return;
    }
    vibrateAdd();
    addToCart({
      menuId: item.id,
      category: item.category,
      name: item.name,
      size: item.size,
      unitPrice: item.price,
      qty: 1,
      image_url: item.image_url,
    });
    if (onAppliedPromo) {
      onAppliedPromo();
    }
  };

  return (
    <section
      id="menu"
      className="py-8 md:py-14 border-b border-zinc-900/[0.08] dark:border-white/[0.08]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* Header + Animated Segmented Category Filter */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Menu
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Pick combos, extra drinks &amp; signature dips — multi-item orders welcome.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Menu categories"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08] self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full"
          >
            {categories.map((cat) => {
              const selected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleCategoryChange(cat)}
                  className={`relative min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    selected
                      ? 'text-zinc-950 dark:text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="menu-category-pill"
                      transition={{type: 'spring', stiffness: 420, damping: 34}}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-zinc-800 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 1 Delivery Location Verification Banner */}
        {settings.delivery_on && (
          <div
            className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              locationConfirmed && !deliveryPin.withinRadius
                ? 'bg-red-500/10 border-red-500/35'
                : locationConfirmed && deliveryPin.withinRadius
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/35'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  locationConfirmed && !deliveryPin.withinRadius
                    ? 'bg-red-500 text-white'
                    : locationConfirmed && deliveryPin.withinRadius
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'bg-amber-500 text-zinc-950'
                }`}
              >
                {locationConfirmed && !deliveryPin.withinRadius ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : locationConfirmed && deliveryPin.withinRadius ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <MapPin className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-950 dark:text-white truncate">
                  {locationConfirmed && !deliveryPin.withinRadius
                    ? `Outside Delivery Zone (${deliveryPin.distanceKm} km > ${settings.max_radius_km} km max)`
                    : locationConfirmed && deliveryPin.withinRadius
                      ? `Delivering to ${deliveryPin.address}`
                      : 'Step 1: Track or confirm your delivery location first'}
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                  {locationConfirmed && !deliveryPin.withinRadius
                    ? 'Orders are blocked outside our delivery zone. Track a closer area to continue.'
                    : locationConfirmed && deliveryPin.withinRadius && deliveryPin.zone
                      ? `Zone ${deliveryPin.zone.zone} · ${deliveryPin.distanceKm} km away · ${formatNaira(deliveryPin.zone.fee)} delivery fee`
                      : 'Confirm you are within Kubwa, Gwarinpa, Dakwa or nearby before placing an order.'}
                </p>
              </div>
            </div>

            {onOpenLocationGate && (
              <button
                type="button"
                onClick={() => {
                  vibrateTap();
                  onOpenLocationGate();
                }}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  locationConfirmed && !deliveryPin.withinRadius
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : locationConfirmed && deliveryPin.withinRadius
                      ? 'bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/15 text-zinc-900 dark:text-white hover:border-amber-500/40'
                      : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {locationConfirmed ? 'Change Location' : 'Track My Location'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Simple 3-Step Visual Guide */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          {[
            {icon: MapPin, text: '1. Zone check'},
            {icon: UtensilsCrossed, text: '2. Combo & drinks'},
            {icon: CheckCircle2, text: '3. Pay & track'},
          ].map((g) => {
            const Icon = g.icon;
            return (
              <div
                key={g.text}
                className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-[#131316] border border-zinc-900/[0.07] dark:border-white/[0.07] flex items-center gap-2"
              >
                <Icon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-[11px] sm:text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                  {g.text}
                </span>
              </div>
            );
          })}
        </div>

        {/* Quick Reorder Strip for Returning Customers */}
        {lastOrder && (
          <div className="rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#131316] border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Quick Reorder · Last Order #{lastOrder.order_id}
              </p>
              <p className="text-sm font-medium text-zinc-950 dark:text-white truncate">
                {lastOrder.items.replace(/\n/g, ' + ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => runWithLocationCheck(handleQuickReorder)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-amber-400 active:scale-[0.98] transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Quick Reorder · {formatNaira(lastOrder.total)}</span>
            </button>
          </div>
        )}

        {/* Product Grid (with structured skeleton loading states while fetching/updating) */}
        <div
          aria-busy={isSyncing || isMenuUpdating}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
        >
          {isSyncing || isMenuUpdating ? (
            Array.from({length: 4}).map((_, idx) => (
              <MenuCardSkeleton key={`menu-skeleton-${idx}`} />
            ))
          ) : (
            filteredItems.map((item) => {
              const hasImage = Boolean(item.image_url) && !failedImages[item.id];
              return (
                <motion.article
                  key={item.id}
                  whileHover={{y: -2}}
                  whileTap={{scale: 0.99}}
                  transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                  onClick={() => {
                    vibrateTap();
                    runWithLocationCheck(() => onSelectItem(item));
                  }}
                  className="group cursor-pointer rounded-2xl overflow-hidden bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col justify-between transition-colors hover:border-amber-500/40"
                >
                  <div>
                    {/* Uniform 4:3 Image Frame */}
                    <div className="aspect-[4/3] w-full bg-zinc-100 dark:bg-zinc-900 relative overflow-hidden">
                      {hasImage ? (
                        <img
                          src={resolveAssetUrl(item.image_url)}
                          alt={item.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({...prev, [item.id]: true}))
                          }
                        />
                      ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-zinc-900 via-zinc-950 to-amber-950/40">
                        {item.category === 'Drinks' ? (
                          <CupSoda className="w-8 h-8 text-amber-400 mb-2.5" />
                        ) : (
                          <div className="flex items-center gap-2 mb-3">
                            <span className="w-5 h-5 rounded-full bg-amber-100 border border-white/20" />
                            <span className="w-5 h-5 rounded-full bg-red-500 border border-white/20" />
                            <span className="w-5 h-5 rounded-full bg-amber-500 border border-white/20" />
                          </div>
                        )}
                        <p className="font-display text-sm font-semibold text-zinc-100">
                          {item.name}
                        </p>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {item.category === 'Drinks' ? item.size : 'Cream · Red · Fire'}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>
                        {item.category} · {item.size}
                      </span>
                      {item.recommended && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          Recommended
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                      {item.name}
                    </h3>

                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
                  <span className="font-mono text-base font-semibold text-zinc-950 dark:text-white tabular-nums">
                    {formatNaira(item.price)}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.category === 'Drinks' && item.options.length === 0) {
                        runWithLocationCheck(() => handleQuickAddDrink(item));
                      } else {
                        vibrateTap();
                        runWithLocationCheck(() => onSelectItem(item));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-zinc-900 text-white dark:bg-zinc-800 dark:text-zinc-100 group-hover:bg-amber-500 group-hover:text-zinc-950 transition-colors duration-150"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{item.options.length === 0 ? 'Add Drink' : 'Order'}</span>
                  </button>
                </div>
              </motion.article>
              );
            })
          )}
        </div>

        {/* Smart Order Suggestions */}
        {smartSuggestions.length > 0 && (
          <div className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-amber-500 shrink-0" />
                <h3 className="font-display text-sm sm:text-base font-semibold text-zinc-950 dark:text-white">
                  Smart Order Suggestions
                </h3>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {cart.length > 0
                  ? 'Tailored pairings for your current bag'
                  : 'Curated picks based on popular pairings & history'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {smartSuggestions.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      {s.tag}
                    </p>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      {s.title}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {s.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
                    <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white tabular-nums">
                      {formatNaira(s.price)}
                    </span>
                    <button
                      type="button"
                      disabled={!settings.orders_open}
                      onClick={() => runWithLocationCheck(() => handleAddSuggestion(s))}
                      className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-50 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Bag</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Base & Signature Dips Reference Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 pt-1">
          <div className="lg:col-span-4 rounded-2xl p-4 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08]">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              <UtensilsCrossed className="w-3.5 h-3.5 text-amber-500" />
              <span>Combo Bases</span>
            </p>
            <div className="mt-3.5 space-y-3.5">
              {baseOptions.map((opt) => (
                <div
                  key={opt.id}
                  className="pb-3.5 last:pb-0 border-b last:border-b-0 border-zinc-900/[0.06] dark:border-white/[0.06]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-zinc-950 dark:text-white">
                      {opt.name}
                    </span>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {opt.extra_price > 0 ? `+${formatNaira(opt.extra_price)}` : 'Included'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                    {opt.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-2xl p-4 sm:p-6 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>Signature Dips</span>
              </p>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Included with every combo
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {dipOptions.map((dip) => (
                <div
                  key={dip.id}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06]"
                >
                  <p className="font-semibold text-sm text-zinc-950 dark:text-white">
                    {dip.name}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    {dip.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Email Discount Code Quick-Entry Bar */}
        {settings.discounts_enabled && (
          <div className="rounded-2xl p-5 bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Tag className="w-4 h-4 text-amber-500 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                  Have a discount code from your email?
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {appliedPromo
                    ? `${appliedPromo.code} is active on your bag (${appliedPromo.description}).`
                    : 'Enter your code below to apply it straight to your order.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <input
                type="text"
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value)}
                placeholder="Enter email discount code"
                aria-label="Email discount code"
                className="flex-1 md:w-56 min-h-[42px] px-3.5 rounded-xl text-xs font-mono uppercase bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
              />
              {appliedPromo ? (
                <button
                  type="button"
                  onClick={() => {
                    removePromoCode();
                    setEmailCode('');
                  }}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold border border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleApplyEmailCode}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 transition-colors whitespace-nowrap shrink-0"
                >
                  Apply Code
                </button>
              )}
            </div>
          </div>
        )}
        {/* Prominent WhatsApp Ordering Card */}
        <div className="rounded-2xl p-5 bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                Order &amp; Confirm Fast on WhatsApp
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                Prefer chatting directly or sending your transfer receipt right away? Message +{settings.whatsapp} for instant kitchen confirmation.
              </p>
            </div>
          </div>
          <a
            href={buildWhatsAppQuickOrderUrl(settings.whatsapp, settings.business_name)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => vibrateTap()}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-emerald-400 active:scale-[0.98] transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chat to Order on WhatsApp</span>
          </a>
        </div>
      </div>
    </section>
  );
}
