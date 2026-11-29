import {FormEvent, useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  CreditCard,
  CupSoda,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Wand2,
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
import {formatNaira} from '../utils/geo';
import {
  vibrateAdd,
  vibrateOrderPlaced,
  vibrateTap,
  vibrateWarning,
} from '../utils/haptics';
import {getSmartOrderSuggestions, OrderSuggestion} from '../utils/smartSuggestions';
import {resolveAssetUrl} from '../utils/assets';
import type {AccountModalTab} from './AccountModal';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onAddMoreFromMenu?: () => void;
  onOpenZonesMap: () => void;
  onRequestLocationCheck?: () => void;
  onOpenAccount?: (tab?: AccountModalTab) => void;
  onOrderPlaced: (order: OrderRecord) => void;
}

export function CartDrawer({
  open,
  onClose,
  onAddMoreFromMenu,
  onOpenZonesMap,
  onRequestLocationCheck,
  onOpenAccount,
  onOrderPlaced,
}: CartDrawerProps) {
  const {user, profile, savedCards} = useAuth();
  const {
    cart,
    menu,
    options,
    orders,
    appliedPromo,
    activeCustomerPhone,
    setActiveCustomerPhone,
    redeemLoyalty,
    setRedeemLoyalty,
    getCustomerLoyalty,
    deliveryPin,
    locationConfirmed,
    setDeliveryPinCoords,
    settings,
    addToCart,
    detachDrinkFromCartItem,
    updateCartQty,
    removeFromCart,
    reorderFromOrder,
    applyPromoCode,
    removePromoCode,
    placeOrder,
    pushToast,
  } = useStore();

  const [step, setStep] = useState<'bag' | 'checkout'>('bag');
  const [promoInput, setPromoInput] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ok: boolean; text: string} | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState(activeCustomerPhone);
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [orderHealthNote, setOrderHealthNote] = useState('');
  const [allergyConfirmed, setAllergyConfirmed] = useState(false);
  const [allergyError, setAllergyError] = useState(false);
  const allergySectionRef = useRef<HTMLDivElement | null>(null);

  const defaultSavedCard = useMemo(
    () => savedCards.find((c) => c.isDefault) ?? savedCards[0] ?? null,
    [savedCards]
  );

  useEffect(() => {
    if (!open) return;
    if (!phone && activeCustomerPhone) {
      setPhone(activeCustomerPhone);
    }
    if (profile) {
      if (!customerName && profile.displayName) {
        setCustomerName(profile.displayName);
      }
      if (!phone && profile.phone) {
        setPhone(profile.phone);
        setActiveCustomerPhone(profile.phone);
      }
      if (!address && profile.defaultAddress) {
        setAddress(profile.defaultAddress);
      }
      if (!checkoutEmail && (profile.email || user?.email)) {
        setCheckoutEmail(profile.email || user?.email || '');
      }
    } else if (user?.email && !checkoutEmail) {
      setCheckoutEmail(user.email);
    }
  }, [
    open,
    phone,
    customerName,
    address,
    checkoutEmail,
    activeCustomerPhone,
    profile,
    user?.email,
    setActiveCustomerPhone,
  ]);

  const effectivePhone = phone.trim() || activeCustomerPhone;
  const loyaltySummary = useMemo(
    () => getCustomerLoyalty(effectivePhone),
    [getCustomerLoyalty, effectivePhone]
  );

  const lastOrder = orders[0];

  const smartSuggestions = useMemo(
    () =>
      getSmartOrderSuggestions({
        cart,
        menu,
        options,
        orders,
        limit: 2,
      }),
    [cart, menu, options, orders]
  );

  const availableDrinks = useMemo(
    () =>
      menu
        .filter((m) => m.category === 'Drinks' && m.available)
        .sort((a, b) => a.sort_order - b.sort_order),
    [menu]
  );

  const drinkCountById = useMemo(() => {
    const counts: Record<string, number> = {};
    cart.forEach((c) => {
      if (c.pairedDrink) {
        counts[c.pairedDrink.menuId] = (counts[c.pairedDrink.menuId] ?? 0) + 1;
      }
      const isDrink =
        c.category === 'Drinks' ||
        menu.find((m) => m.id === c.menuId)?.category === 'Drinks';
      if (isDrink) {
        counts[c.menuId] = (counts[c.menuId] ?? 0) + c.qty;
      }
    });
    return counts;
  }, [cart, menu]);

  const hasDrinkInBag = useMemo(
    () => Object.values(drinkCountById).some((n) => n > 0),
    [drinkCountById]
  );

  const handleQuickAddDrink = (drinkId: string) => {
    const drink = availableDrinks.find((d) => d.id === drinkId);
    if (!drink) return;
    if (!settings.orders_open) {
      vibrateWarning();
      pushToast('Orders are currently paused.', 'error');
      return;
    }
    vibrateAdd();
    addToCart({
      menuId: drink.id,
      category: drink.category,
      name: drink.name,
      size: drink.size,
      unitPrice: drink.price,
      qty: 1,
      image_url: drink.image_url,
    });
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
  };

  const itemHealthSummary = useMemo(() => {
    const entries: string[] = [];
    cart.forEach((item) => {
      const parts = [
        ...(item.healthPrefs ?? []),
        item.healthNote?.trim() ?? '',
      ].filter(Boolean);
      if (parts.length > 0) {
        entries.push(`${item.name}: ${parts.join(', ')}`);
      }
    });
    return entries;
  }, [cart]);

  const subtotalRaw = useMemo(
    () =>
      cart.reduce(
        (sum, c) => sum + c.unitPrice * c.qty + (c.pairedDrink?.price ?? 0),
        0
      ),
    [cart]
  );

  const discount = useMemo(() => {
    if (!appliedPromo) return 0;
    if (appliedPromo.type === 'percent') {
      return Math.round((subtotalRaw * appliedPromo.value) / 100);
    }
    return Math.min(subtotalRaw, appliedPromo.value);
  }, [appliedPromo, subtotalRaw]);

  const loyaltyDiscount = useMemo(() => {
    if (!redeemLoyalty || !loyaltySummary.rewardAvailable) return 0;
    return Math.min(Math.max(0, subtotalRaw - discount), LOYALTY_REWARD_VALUE);
  }, [redeemLoyalty, loyaltySummary.rewardAvailable, subtotalRaw, discount]);

  const subtotal = Math.max(0, subtotalRaw - discount - loyaltyDiscount);
  const deliveryFee =
    cart.length > 0 && settings.delivery_on ? deliveryPin.zone?.fee ?? 0 : 0;
  const total = subtotal + deliveryFee;

  const handleApplyPromo = (codeOverride?: string) => {
    const targetCode = codeOverride ?? promoInput;
    const res = applyPromoCode(targetCode);
    if (res.ok) vibrateTap();
    else vibrateWarning();
    setPromoMsg({ok: res.ok, text: res.message});
    if (res.ok && codeOverride) {
      setPromoInput(codeOverride);
    }
  };

  const handlePlaceOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!settings.orders_open) {
      vibrateWarning();
      pushToast('Orders are currently paused.', 'error');
      return;
    }
    if (!hasDrinkInBag) {
      vibrateWarning();
      pushToast('1 drink is required for each order. Add a drink to continue.', 'error');
      setStep('bag');
      return;
    }
    if (!allergyConfirmed) {
      vibrateWarning();
      setStep('bag');
      setAllergyError(true);
      window.setTimeout(() => {
        allergySectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      }, 120);
      pushToast('Please tick the allergy confirmation checkbox in Food & Drinks to continue.', 'error');
      return;
    }
    if (settings.delivery_on && (!locationConfirmed || !deliveryPin.withinRadius)) {
      vibrateWarning();
      pushToast(
        !locationConfirmed
          ? 'Please confirm your delivery location first.'
          : `Drop-off pin is beyond our ${settings.max_radius_km} km delivery radius.`,
        'error'
      );
      if (onRequestLocationCheck) {
        onClose();
        onRequestLocationCheck();
      }
      return;
    }

    vibrateOrderPlaced();
    const finalAddress = address.trim() || deliveryPin.address;
    const order = placeOrder({
      customer_name: customerName,
      phone: effectivePhone,
      userEmail: checkoutEmail.trim() || user?.email || undefined,
      address: finalAddress,
      notes,
      health_notes: orderHealthNote,
      allergy_confirmed: allergyConfirmed,
      payment_reference: '',
      payment_status: 'Pending',
      payment_method_label: defaultSavedCard
        ? `${defaultSavedCard.brand} •••• ${defaultSavedCard.last4}`
        : undefined,
    });

    setStep('bag');
    setAllergyConfirmed(false);
    setAllergyError(false);
    setOrderHealthNote('');
    onClose();
    onOrderPlaced(order);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Order bag and checkout"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.18}}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.aside
            initial={{x: '100%'}}
            animate={{x: 0}}
            exit={{x: '100%'}}
            transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
            drag="x"
            dragConstraints={{left: 0, right: 320}}
            dragElastic={0.12}
            onDragEnd={(_, info) => {
              if (info.offset.x > 110 || info.velocity.x > 500) {
                onClose();
              }
            }}
            className="relative w-full max-w-md h-full bg-[#FAF9F7] dark:bg-[#111114] border-l border-zinc-900/10 dark:border-white/10 flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {step === 'checkout' && (
                  <button
                    type="button"
                    onClick={() => setStep('bag')}
                    aria-label="Back to bag"
                    className="min-w-[38px] min-h-[38px] -ml-1.5 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/5 dark:hover:bg-white/5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {step === 'bag' ? 'Your Bag' : 'Order Details'}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close bag"
                className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cart.length > 0 && (
              <div className="px-4 sm:px-5 py-2 border-b border-zinc-900/[0.06] dark:border-white/[0.06] bg-zinc-100/70 dark:bg-zinc-900/60 flex items-center justify-between gap-2 text-[11px] font-semibold">
                <span className={step === 'bag' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-500'}>
                  1. Food &amp; Drinks
                </span>
                <span className="text-zinc-400">→</span>
                <span className={step === 'checkout' ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-500 dark:text-zinc-400'}>
                  2. Details
                </span>
                <span className="text-zinc-400">→</span>
                <span className="text-zinc-500 dark:text-zinc-400">3. Paystack → WhatsApp</span>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="py-14 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 flex items-center justify-center text-zinc-500">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                      Your bag is empty
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                      Pick a Small, Medium, or Large Combo from the menu to start.
                    </p>
                  </div>
                  {lastOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        vibrateAdd();
                        reorderFromOrder(lastOrder);
                      }}
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Quick Reorder #{lastOrder.order_id}</span>
                    </button>
                  )}

                  {smartSuggestions.length > 0 && (
                    <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] text-left space-y-2.5">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                        <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                        <span>Popular Combos</span>
                      </p>
                      <div className="space-y-2">
                        {smartSuggestions.map((s) => (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                                {s.title}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {s.reason}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!settings.orders_open}
                              onClick={() => handleAddSuggestion(s)}
                              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 shrink-0 transition-colors"
                            >
                              + {formatNaira(s.price)}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : step === 'bag' ? (
                <>
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {cart.map((item) => {
                        const opts = [item.baseOption?.name, item.dipOption?.name]
                          .filter(Boolean)
                          .join(' · ');
                        const healthSummary = [
                          ...(item.healthPrefs ?? []),
                          item.healthNote?.trim() ?? '',
                        ]
                          .filter(Boolean)
                          .join(', ');
                        const lineTotal =
                          item.unitPrice * item.qty + (item.pairedDrink?.price ?? 0);
                        return (
                          <motion.div
                            key={item.cartId}
                            layout="position"
                            initial={{opacity: 0, y: 10}}
                            animate={{opacity: 1, y: 0}}
                            exit={{opacity: 0, x: 24}}
                            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
                            className="p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-zinc-950 dark:text-white">
                                  {item.name}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  {opts || item.size}
                                </p>
                                {healthSummary && (
                                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                                    Care note: {healthSummary}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.cartId)}
                                aria-label={`Remove ${item.name}`}
                                className="min-w-[34px] min-h-[34px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-500 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {item.pairedDrink && (
                              <div className="px-2.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {item.pairedDrink.image_url ? (
                                    <img
                                      src={resolveAssetUrl(item.pairedDrink.image_url)}
                                      alt={item.pairedDrink.name}
                                      className="w-7 h-7 rounded-lg object-cover shrink-0 bg-zinc-900"
                                    />
                                  ) : (
                                    <CupSoda className="w-4 h-4 text-amber-500 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                      Paired: {item.pairedDrink.name}
                                    </p>
                                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                                      +{formatNaira(item.pairedDrink.price)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => detachDrinkFromCartItem(item.cartId)}
                                  aria-label={`Remove paired ${item.pairedDrink.name}`}
                                  className="text-[11px] font-medium text-zinc-500 hover:text-red-500 shrink-0 px-1.5 py-1"
                                >
                                  Remove
                                </button>
                              </div>
                            )}

                            <div className="flex items-center justify-between pt-2 border-t border-zinc-900/[0.05] dark:border-white/[0.05]">
                              <div className="flex items-center rounded-lg border border-zinc-900/10 dark:border-white/10">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.cartId, item.qty - 1)}
                                  aria-label="Decrease item quantity"
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center text-zinc-600 dark:text-zinc-300"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-zinc-950 dark:text-white">
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.cartId, item.qty + 1)}
                                  aria-label="Increase item quantity"
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center text-zinc-600 dark:text-zinc-300"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                                {formatNaira(lineTotal)}
                              </span>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>

                    {onAddMoreFromMenu && (
                      <button
                        type="button"
                        onClick={() => {
                          vibrateTap();
                          onClose();
                          onAddMoreFromMenu();
                        }}
                        className="w-full min-h-[38px] rounded-xl border border-dashed border-zinc-900/15 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Combo or Item</span>
                      </button>
                    )}
                  </div>

                  {/* Drinks Section: Always visible so customers can add a required drink OR extra drinks */}
                  {availableDrinks.length > 0 && (
                    <div
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        hasDrinkInBag
                          ? 'bg-emerald-500/5 border-emerald-500/30'
                          : 'bg-amber-500/10 border-amber-500/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                          <CupSoda
                            className={`w-3.5 h-3.5 ${
                              hasDrinkInBag ? 'text-emerald-500' : 'text-amber-500'
                            }`}
                          />
                          <span>
                            {hasDrinkInBag
                              ? 'Drink Included · Add Extra Drink'
                              : 'Required: Add 1 Drink'}
                          </span>
                        </span>
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          {hasDrinkInBag ? 'Tap + to add more' : '1 drink min'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {availableDrinks.map((drink) => {
                          const count = drinkCountById[drink.id] ?? 0;
                          return (
                            <button
                              key={drink.id}
                              type="button"
                              onClick={() => handleQuickAddDrink(drink.id)}
                              className="min-h-[46px] p-2 rounded-xl bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 hover:border-amber-500 active:scale-[0.98] text-left flex items-center gap-2 transition-all"
                            >
                              {drink.image_url && (
                                <img
                                  src={resolveAssetUrl(drink.image_url)}
                                  alt={drink.name}
                                  className="w-8 h-8 rounded-lg object-cover shrink-0 bg-zinc-900"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                                  {drink.name}
                                </p>
                                <p className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                                  +{formatNaira(drink.price)}
                                  {count > 0 ? ` · ${count} in bag` : ''}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Smart Add-Ons */}
                  {smartSuggestions.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                        <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                        <span>Add Another Favorite</span>
                      </span>
                      <div className="space-y-2">
                        {smartSuggestions.map((s) => (
                          <div
                            key={s.id}
                            className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.05] dark:border-white/[0.05] flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                                {s.title}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {s.reason}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddSuggestion(s)}
                              className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                            >
                              + {formatNaira(s.price)}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Discount Code Entry */}
                  {settings.discounts_enabled && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={promoInput}
                            onChange={(e) => setPromoInput(e.target.value)}
                            placeholder="Discount code"
                            aria-label="Email discount code"
                            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl text-xs font-mono uppercase bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        {appliedPromo ? (
                          <button
                            type="button"
                            onClick={() => {
                              removePromoCode();
                              setPromoMsg(null);
                            }}
                            className="min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-300"
                          >
                            Clear
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApplyPromo()}
                            className="min-h-[42px] px-4 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                          >
                            Apply
                          </button>
                        )}
                      </div>

                      {promoMsg && (
                        <p
                          className={`text-xs ${
                            promoMsg.ok ? 'text-emerald-500' : 'text-red-500'
                          }`}
                        >
                          {promoMsg.text}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Loyalty Points */}
                  {settings.loyalty_enabled && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                          <Award className="w-3.5 h-3.5 text-amber-500" />
                          7-Order Loyalty
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {loyaltySummary.stamps % LOYALTY_STAMP_GOAL || (loyaltySummary.stamps >= LOYALTY_STAMP_GOAL ? LOYALTY_STAMP_GOAL : 0)}/{LOYALTY_STAMP_GOAL} stamps
                          </span>
                          {onOpenAccount && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAccount('loyalty');
                              }}
                              className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                            >
                              Card
                            </button>
                          )}
                        </div>
                      </div>

                      {loyaltySummary.rewardAvailable ? (
                        <button
                          type="button"
                          onClick={() => setRedeemLoyalty(!redeemLoyalty)}
                          className={`w-full min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-between ${
                            redeemLoyalty
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <span>
                            {redeemLoyalty
                              ? 'Redeeming Loyalty Reward'
                              : `Use Reward (-${formatNaira(LOYALTY_REWARD_VALUE)})`}
                          </span>
                          <span>{redeemLoyalty ? 'Applied' : 'Redeem'}</span>
                        </button>
                      ) : (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {effectivePhone
                            ? `1 stamp credits when delivered (${LOYALTY_STAMP_GOAL} stamps or ${LOYALTY_REWARD_POINTS} pts = ${formatNaira(LOYALTY_REWARD_VALUE)} off).`
                            : 'Add your phone next step to collect loyalty stamps.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Health & Allergy Order Confirmation on Step 1 (Food & Drinks) */}
                  <div
                    ref={allergySectionRef}
                    className={`p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border space-y-2.5 transition-all ${
                      allergyError && !allergyConfirmed
                        ? 'border-red-500 ring-2 ring-red-500/35'
                        : 'border-zinc-900/[0.08] dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-950 dark:text-white">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>Allergy &amp; Prep Confirmation</span>
                      </div>
                      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Required
                      </span>
                    </div>

                    {itemHealthSummary.length > 0 && (
                      <div className="text-[11px] text-amber-600 dark:text-amber-400 space-y-0.5 bg-amber-500/10 p-2 rounded-lg">
                        {itemHealthSummary.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>
                    )}

                    <input
                      type="text"
                      value={orderHealthNote}
                      onChange={(e) => setOrderHealthNote(e.target.value)}
                      placeholder="Extra allergy or prep note (e.g. keep dip separate, mild pepper)"
                      aria-label="Order-wide health or allergy instruction"
                      className="w-full min-h-[38px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={allergyConfirmed}
                      onClick={() => {
                        vibrateTap();
                        setAllergyConfirmed((v) => !v);
                        setAllergyError(false);
                      }}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors ${
                        allergyConfirmed
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : allergyError
                            ? 'bg-red-500/10 border-red-500/60'
                            : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-900/10 dark:border-white/10 hover:border-amber-500/40'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 mt-0.5 rounded flex items-center justify-center shrink-0 border ${
                          allergyConfirmed
                            ? 'bg-emerald-500 border-emerald-500 text-zinc-950'
                            : allergyError
                              ? 'border-red-500'
                              : 'border-zinc-400 dark:border-zinc-600'
                        }`}
                      >
                        {allergyConfirmed && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-300">
                        <strong className="text-zinc-950 dark:text-white">
                          Required:
                        </strong>{' '}
                        I confirm my allergy &amp; spice choices above (fries &amp; yam share frying oil).
                      </span>
                    </button>

                    {allergyError && !allergyConfirmed && (
                      <p role="alert" className="text-[11px] font-medium text-red-500">
                        Please tick the confirmation box above before continuing to checkout.
                      </p>
                    )}
                  </div>

                  {/* Delivery Pin Preview */}
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Delivery Pin · {deliveryPin.distanceKm} km
                      </p>
                      <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate mt-0.5">
                        {deliveryPin.address}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenZonesMap();
                      }}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Change</span>
                    </button>
                  </div>
                </>
              ) : (
                <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-3.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="co-name"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="co-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full min-h-[42px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="co-phone"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Phone / WhatsApp Number
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setActiveCustomerPhone(e.target.value);
                      }}
                      placeholder="080XXXXXXXX"
                      className="w-full min-h-[42px] px-3.5 rounded-xl text-sm font-mono bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="co-email"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Email for Receipt (Optional — works without login)
                    </label>
                    <input
                      id="co-email"
                      type="email"
                      value={checkoutEmail}
                      onChange={(e) => setCheckoutEmail(e.target.value)}
                      placeholder="you@example.com (optional)"
                      className="w-full min-h-[40px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="co-address"
                        className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Street Address &amp; Estate
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenZonesMap();
                        }}
                        className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        Pin on Map ({deliveryPin.distanceKm} km)
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        {label: 'Dakwa', addr: 'Sunday Adewusi Estate, Dakwa', lat: 9.1185203, lng: 7.2415601},
                        {label: 'Dei-Dei', addr: 'Dei-Dei, Abuja', lat: 9.1108, lng: 7.2832},
                        {label: 'Kubwa', addr: 'Kubwa Central, Abuja', lat: 9.1536, lng: 7.3269},
                        {label: 'Dutse Alh.', addr: 'Dutse Alhaji, Abuja', lat: 9.1462, lng: 7.3591},
                      ].map((area) => {
                        const active = deliveryPin.address.toLowerCase().includes(area.label.replace('.', '').toLowerCase());
                        return (
                          <button
                            key={area.label}
                            type="button"
                            onClick={() => {
                              vibrateTap();
                              setDeliveryPinCoords(area.lat, area.lng, area.addr);
                              if (
                                !address.trim() ||
                                address === 'Sunday Adewusi Estate, Dakwa' ||
                                address === 'Sunday Adewusi Housing Estate, Dakwa' ||
                                address === 'Dei-Dei, Abuja' ||
                                address === 'Kubwa Central, Abuja' ||
                                address === 'Dutse Alhaji, Abuja'
                              ) {
                                setAddress(area.addr);
                              }
                            }}
                            className={`min-h-[34px] px-1.5 rounded-lg text-[11px] font-semibold border transition-colors truncate ${
                              active
                                ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                                : 'bg-white dark:bg-[#17171B] border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-amber-500/40'
                            }`}
                          >
                            {area.label}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      id="co-address"
                      type="text"
                      required
                      value={address || deliveryPin.address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House no, Street, Dakwa / Dei-Dei / Kubwa / Dutse Alhaji"
                      className="w-full min-h-[42px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="co-notes"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      Gate / Rider Note (Optional)
                    </label>
                    <input
                      id="co-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Call at gate, yellow house"
                      className="w-full min-h-[40px] px-3.5 rounded-xl text-sm bg-white dark:bg-[#17171B] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Direct Paystack -> WhatsApp Confirmation Preview */}
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-[#17171B] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CreditCard className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                          Pay with Paystack → Confirm on WhatsApp
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Pay via Card, Bank Transfer, or USSD first, then get directed straight to WhatsApp with your receipt · ~{settings.target_delivery_minutes}m delivery
                        </p>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Footer Summary */}
            {cart.length > 0 && (
              <div className="p-4 sm:p-5 pb-safe border-t border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#141418] space-y-2.5">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatNaira(subtotalRaw)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-500">
                      <span>Promo ({appliedPromo?.code})</span>
                      <span className="font-mono tabular-nums">-{formatNaira(discount)}</span>
                    </div>
                  )}
                  {loyaltyDiscount > 0 && (
                    <div className="flex justify-between text-emerald-500">
                      <span>Loyalty Reward</span>
                      <span className="font-mono tabular-nums">-{formatNaira(loyaltyDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>
                      Delivery {deliveryPin.zone ? `(Zone ${deliveryPin.zone.zone})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {settings.delivery_on ? formatNaira(deliveryFee) : 'Paused'}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-zinc-900/[0.06] dark:border-white/[0.06] text-sm font-bold text-zinc-950 dark:text-white">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">{formatNaira(total)}</span>
                  </div>
                </div>

                {step === 'bag' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasDrinkInBag) {
                        vibrateWarning();
                        pushToast(
                          '1 drink is required for each order. Tap a drink above to continue.',
                          'error'
                        );
                        return;
                      }
                      if (!allergyConfirmed) {
                        vibrateWarning();
                        setAllergyError(true);
                        allergySectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'center',
                        });
                        pushToast(
                          'Please tick the allergy confirmation checkbox above to continue.',
                          'error'
                        );
                        return;
                      }
                      vibrateTap();
                      setAllergyError(false);
                      setStep('checkout');
                    }}
                    className={`w-full min-h-[46px] rounded-xl font-semibold text-sm active:scale-[0.98] transition-all ${
                      hasDrinkInBag && allergyConfirmed
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                        : 'bg-zinc-900 text-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {!hasDrinkInBag
                      ? 'Add a Required Drink Above to Continue'
                      : !allergyConfirmed
                        ? 'Confirm Allergy Check Above to Continue'
                        : `Continue to Checkout · ${formatNaira(total)}`}
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={settings.delivery_on && !deliveryPin.withinRadius}
                    className="w-full min-h-[46px] rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm Order &amp; Pay · {formatNaira(total)}</span>
                  </button>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
