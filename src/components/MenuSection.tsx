import {useEffect, useMemo, useRef, useState} from 'react';
import {motion} from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  CupSoda,
  Flame,
  MapPin,
  Plus,
  RotateCcw,
  Scale,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {MenuItem} from '../types/controlSheet';
import {resolveAssetUrl} from '../utils/assets';
import {formatNaira} from '../utils/geo';
import {vibrateAdd, vibrateTap, vibrateWarning} from '../utils/haptics';
import {LimitedTimeOfferBanner} from './LimitedTimeOfferBanner';

interface MenuSectionProps {
  onSelectItem: (item: MenuItem) => void;
  onAppliedPromo?: () => void;
  onQuickReorder?: () => void;
  onOpenLocationGate?: () => void;
  onRequireLocation?: (action: () => void) => void;
}

function LimitedOfferSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#131316] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-xl skeleton-shimmer shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3 w-28 rounded skeleton-shimmer" />
          <div className="h-4 w-56 max-w-full rounded skeleton-shimmer" />
          <div className="h-3 w-72 max-w-full rounded skeleton-shimmer" />
        </div>
      </div>
      <div className="h-[42px] w-32 rounded-xl skeleton-shimmer shrink-0" />
    </div>
  );
}

function CategoryTabsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-900/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
    >
      {['w-12', 'w-20', 'w-16', 'w-16'].map((widthClass, i) => (
        <div
          key={`tab-skeleton-${i}`}
          className={`h-9 ${widthClass} rounded-lg skeleton-shimmer`}
        />
      ))}
    </div>
  );
}

function MenuCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl overflow-hidden bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-col justify-between"
    >
      <div>
        <div className="aspect-[4/3] w-full skeleton-shimmer relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-t from-black/[0.04] to-transparent dark:from-black/20" />
        </div>
        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="h-3 w-24 rounded skeleton-shimmer" />
            <div className="h-3 w-16 rounded skeleton-shimmer" />
          </div>
          <div className="h-5 w-3/4 rounded skeleton-shimmer" />
          <div className="space-y-1.5 pt-1">
            <div className="h-3.5 w-full rounded skeleton-shimmer" />
            <div className="h-3.5 w-4/5 rounded skeleton-shimmer" />
          </div>
          <div className="flex items-center gap-2 pt-1.5">
            <div className="h-6 w-16 rounded-md skeleton-shimmer" />
            <div className="h-6 w-20 rounded-md skeleton-shimmer" />
          </div>
        </div>
      </div>

      <div className="px-5 pb-5 pt-3 flex items-center justify-between gap-3 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
        <div className="h-5 w-16 rounded skeleton-shimmer" />
        <div className="h-10 w-24 rounded-lg skeleton-shimmer" />
      </div>
    </div>
  );
}

function getItemNutritionInfo(item: MenuItem): {
  calories: number | null;
  weightGrams: number | null;
} {
  const calories =
    typeof item.nutrition?.calories === 'number' &&
    Number.isFinite(item.nutrition.calories)
      ? item.nutrition.calories
      : null;

  let weightGrams =
    typeof item.nutrition?.weight_grams === 'number' &&
    Number.isFinite(item.nutrition.weight_grams) &&
    item.nutrition.weight_grams > 0
      ? item.nutrition.weight_grams
      : null;

  if (weightGrams === null && item.size) {
    const gramMatch = item.size.match(/(\d+(?:\.\d+)?)\s*g\b/i);
    if (gramMatch) {
      weightGrams = Math.round(Number(gramMatch[1]));
    } else {
      const clMatch = item.size.match(/(\d+(?:\.\d+)?)\s*cl\b/i);
      if (clMatch) {
        weightGrams = Math.round(Number(clMatch[1]) * 10);
      }
    }
  }

  return {calories, weightGrams};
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
    orders,
    settings,
    deliveryPin,
    locationConfirmed,
    isSyncing,
    addToCart,
    reorderFromOrder,
    pushToast,
  } = useStore();
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isMenuUpdating, setIsMenuUpdating] = useState(true);
  const categoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsMenuUpdating(false), 300);
    return () => {
      window.clearTimeout(timer);
      if (categoryTimerRef.current !== null) {
        window.clearTimeout(categoryTimerRef.current);
      }
    };
  }, []);

  const handleCategoryChange = (cat: string) => {
    if (cat === activeCategory) return;
    setActiveCategory(cat);
    setIsMenuUpdating(true);
    if (categoryTimerRef.current !== null) {
      window.clearTimeout(categoryTimerRef.current);
    }
    categoryTimerRef.current = window.setTimeout(() => {
      setIsMenuUpdating(false);
      categoryTimerRef.current = null;
    }, 180);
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

  const showMenuGridSkeleton =
    isSyncing || isMenuUpdating || (availableMenu.length === 0 && isSyncing);

  const skeletonCardCount =
    filteredItems.length > 0
      ? filteredItems.length
      : activeCategory === 'All'
        ? 8
        : 4;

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
        <div data-tutorial="discount-promo">
          {isSyncing ? (
            <LimitedOfferSkeleton />
          ) : (
            <LimitedTimeOfferBanner onAppliedOffer={onAppliedPromo} />
          )}
        </div>

        {/* Header + Animated Segmented Category Filter */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Menu
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Crisp fries &amp; sweet yam combos in grams with signature 7even Cream, Red &amp; Fire dips.
            </p>
          </div>

          {isSyncing ? (
            <CategoryTabsSkeleton />
          ) : (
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
          )}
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
                      : 'Confirm your delivery location before ordering'}
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5">
                  {locationConfirmed && !deliveryPin.withinRadius
                    ? 'Orders are blocked outside our delivery zone. Track a closer area to continue.'
                    : locationConfirmed && deliveryPin.withinRadius && deliveryPin.zone
                      ? `Zone ${deliveryPin.zone.zone} · ${deliveryPin.distanceKm} km away · ${formatNaira(deliveryPin.zone.fee)} delivery fee`
                      : `Confirm you are within ${settings.service_areas} before placing an order.`}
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

        {/* Product Grid (shimmer skeleton screen loaders while fetching/filtering + per-image skeleton overlay) */}
        <div
          data-tutorial="menu-cart"
          aria-busy={showMenuGridSkeleton}
          aria-label={showMenuGridSkeleton ? 'Loading menu items' : 'Menu items'}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6"
        >
          {showMenuGridSkeleton ? (
            Array.from({length: skeletonCardCount}).map((_, idx) => (
              <MenuCardSkeleton key={`menu-skeleton-${idx}`} />
            ))
          ) : filteredItems.length === 0 ? (
            <div className="col-span-full rounded-2xl p-8 text-center bg-white dark:bg-[#131316] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2">
              <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                No items in this category yet
              </p>
              <button
                type="button"
                onClick={() => handleCategoryChange('All')}
                className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
              >
                Show All Items
              </button>
            </div>
          ) : (
            filteredItems.map((item) => {
              const imgKey = `${item.id}:${item.image_url}`;
              const hasImage = Boolean(item.image_url) && !failedImages[imgKey];
              const isImageLoaded = Boolean(loadedImages[imgKey]);
              const {calories, weightGrams} = getItemNutritionInfo(item);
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
                    {/* Uniform 4:3 Image Frame with Shimmer Skeleton Until Loaded */}
                    <div className="aspect-[4/3] w-full bg-zinc-100 dark:bg-zinc-900 relative overflow-hidden">
                      {hasImage ? (
                        <>
                          {!isImageLoaded && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 skeleton-shimmer"
                            />
                          )}
                          <img
                            src={resolveAssetUrl(item.image_url)}
                            alt={item.name}
                            className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.03] ${
                              isImageLoaded ? 'opacity-100' : 'opacity-0'
                            }`}
                            referrerPolicy="no-referrer"
                            onLoad={() =>
                              setLoadedImages((prev) => ({...prev, [imgKey]: true}))
                            }
                            onError={() =>
                              setFailedImages((prev) => ({...prev, [imgKey]: true}))
                            }
                          />
                        </>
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

                    <div className="p-4 sm:p-5 space-y-2">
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

                      {(weightGrams !== null || calories !== null) && (
                        <div
                          aria-label="Portion weight and calorie information"
                          className="flex flex-wrap items-center gap-2 pt-1.5"
                        >
                          {weightGrams !== null && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-900/[0.06] dark:border-white/[0.07]">
                              <Scale className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                              <span>{weightGrams} g</span>
                            </span>
                          )}
                          {calories !== null && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium tabular-nums bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                              <Flame className="w-3 h-3 text-amber-500" />
                              <span>{calories.toLocaleString()} kcal</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2.5 flex items-center justify-between gap-3 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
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
      </div>
    </section>
  );
}
