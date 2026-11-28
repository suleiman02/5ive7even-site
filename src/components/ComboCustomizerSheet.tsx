import {useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  Check,
  CupSoda,
  Flame,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Utensils,
  X,
} from 'lucide-react';
import {useStore} from '../context/StoreContext';
import {MenuItem, OptionItem} from '../types/controlSheet';
import {formatNaira} from '../utils/geo';
import {resolveAssetUrl} from '../utils/assets';
import {vibrateAdd, vibrateTap, vibrateWarning} from '../utils/haptics';

interface ComboCustomizerSheetProps {
  item: MenuItem | null;
  onClose: () => void;
  onAddedToBag: () => void;
}

const SPICE_OPTIONS = ['Regular spice', 'Mild pepper', 'No added pepper'] as const;

const HEALTH_ALLERGY_PRESETS = [
  'Dips in separate cup',
  'Light salt / low sodium',
  'No creamy dip (dairy/egg)',
  'Peanut / tree-nut allergy',
  'Soy / gluten sensitivity',
];

export function ComboCustomizerSheet({
  item,
  onClose,
  onAddedToBag,
}: ComboCustomizerSheetProps) {
  const {menu, options, cart, addToCart, settings, pushToast} = useStore();

  const needsBase = item?.options.includes('base') ?? false;
  const needsDip = item?.options.includes('dip') ?? false;
  const isDrinkItem = item?.category === 'Drinks';

  const allowsMixBase = useMemo(() => {
    if (!item) return false;
    const lower = item.name.toLowerCase();
    return (
      item.id === 'M02' ||
      item.id === 'M03' ||
      lower.includes('medium') ||
      lower.includes('large')
    );
  }, [item]);

  const baseChoices = useMemo(
    () =>
      options.filter((o) => {
        if (o.group !== 'base' || !o.available) return false;
        const isMix = o.id === 'O06' || o.name.toLowerCase().includes('mix');
        if (isMix && !allowsMixBase) return false;
        return true;
      }),
    [options, allowsMixBase]
  );
  const dipChoices = useMemo(
    () => options.filter((o) => o.group === 'dip' && o.available),
    [options]
  );
  const availableDrinks = useMemo(
    () =>
      menu
        .filter((m) => m.category === 'Drinks' && m.available)
        .sort((a, b) => a.sort_order - b.sort_order),
    [menu]
  );
  const hasDrinkInCart = useMemo(
    () =>
      cart.some(
        (c) =>
          Boolean(c.pairedDrink) ||
          c.category === 'Drinks' ||
          menu.find((m) => m.id === c.menuId)?.category === 'Drinks'
      ),
    [cart, menu]
  );

  const [selectedBase, setSelectedBase] = useState<OptionItem | undefined>(undefined);
  const [selectedDip, setSelectedDip] = useState<OptionItem | undefined>(undefined);
  const [pairedDrink, setPairedDrink] = useState<MenuItem | null>(null);
  const [spiceLevel, setSpiceLevel] = useState<(typeof SPICE_OPTIONS)[number]>('Regular spice');
  const [healthPrefs, setHealthPrefs] = useState<string[]>([]);
  const [healthNote, setHealthNote] = useState('');
  const [healthConfirmed, setHealthConfirmed] = useState(false);
  const [highlightHealth, setHighlightHealth] = useState(false);
  const [qty, setQty] = useState(1);
  const healthCheckRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!item) return;
    setQty(1);
    setSelectedBase(item.options.includes('base') ? baseChoices[0] : undefined);
    setSelectedDip(item.options.includes('dip') ? dipChoices[0] : undefined);
    if (!isDrinkItem && !hasDrinkInCart && availableDrinks.length > 0) {
      const recommended =
        availableDrinks.find((d) => d.recommended) ?? availableDrinks[0];
      setPairedDrink(recommended);
    } else {
      setPairedDrink(null);
    }
    setSpiceLevel('Regular spice');
    setHealthPrefs([]);
    setHealthNote('');
    setHealthConfirmed(false);
    setHighlightHealth(false);
  }, [item, baseChoices, dipChoices, isDrinkItem, hasDrinkInCart, availableDrinks]);

  const toggleHealthPref = (pref: string) => {
    vibrateTap();
    setHealthPrefs((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref]
    );
  };

  const unitPrice = useMemo(() => {
    if (!item) return 0;
    return (
      item.price +
      (selectedBase?.extra_price ?? 0) +
      (selectedDip?.extra_price ?? 0)
    );
  }, [item, selectedBase, selectedDip]);

  const totalWithDrink = unitPrice * qty + (pairedDrink?.price ?? 0);

  const combinedHealthPrefs = useMemo(() => {
    const prefs = [...healthPrefs];
    if (spiceLevel !== 'Regular spice') {
      prefs.unshift(spiceLevel);
    }
    return prefs;
  }, [healthPrefs, spiceLevel]);

  const handleConfirm = (openBagAfter: boolean) => {
    if (!item) return;
    if (!healthConfirmed) {
      vibrateWarning();
      setHighlightHealth(true);
      healthCheckRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
      window.setTimeout(() => setHighlightHealth(false), 3200);
      pushToast('Please tick the allergy & prep confirmation box before adding to bag.', 'error');
      return;
    }
    vibrateAdd();
    addToCart({
      menuId: item.id,
      category: item.category,
      name: item.name,
      size: item.size,
      baseOption: needsBase ? selectedBase : undefined,
      dipOption: needsDip ? selectedDip : undefined,
      pairedDrink:
        pairedDrink && !isDrinkItem
          ? {
              menuId: pairedDrink.id,
              name: pairedDrink.name,
              size: pairedDrink.size,
              price: pairedDrink.price,
              image_url: pairedDrink.image_url,
            }
          : undefined,
      healthPrefs: combinedHealthPrefs.length > 0 ? combinedHealthPrefs : undefined,
      healthNote: healthNote.trim() || undefined,
      unitPrice,
      qty,
      image_url: item.image_url,
    });
    onClose();
    if (openBagAfter) {
      onAddedToBag();
    }
  };

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customizer-title"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.18}}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.div
            initial={{y: 40, opacity: 0}}
            animate={{y: 0, opacity: 1}}
            exit={{y: 52, opacity: 0}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            drag="y"
            dragConstraints={{top: 0, bottom: 260}}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) {
                onClose();
              }
            }}
            className="relative w-full md:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-2xl bg-[#FAF9F7] dark:bg-[#131316] border border-zinc-900/10 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-zinc-400/50 dark:bg-zinc-600" />
            </div>

            <div className="px-4 sm:px-6 pt-3 pb-3.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>
                    {item.category} · {item.size}
                  </span>
                  {item.nutrition && (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                      · {item.nutrition.weight_grams} g ·{' '}
                      {item.nutrition.calories.toLocaleString()} kcal
                    </span>
                  )}
                </div>
                <h3
                  id="customizer-title"
                  className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-white mt-0.5"
                >
                  {item.name}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                  {item.description}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close customizer"
                className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              {needsBase && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 dark:text-white">
                      <Utensils className="w-3.5 h-3.5 text-amber-500" />
                      <span>Choose Base</span>
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Required · Pick 1
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {baseChoices.map((opt) => {
                      const active = selectedBase?.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            vibrateTap();
                            setSelectedBase(opt);
                          }}
                          className={`min-h-[56px] p-3 rounded-xl text-left border transition-all duration-150 flex items-start justify-between gap-2.5 ${
                            active
                              ? 'border-amber-500 bg-amber-500/10'
                              : 'border-zinc-900/10 dark:border-white/10 hover:border-zinc-900/25 dark:hover:border-white/25'
                          }`}
                        >
                          <div>
                            <p className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-white">
                              {opt.name}
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                              {opt.description}
                            </p>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${
                              active
                                ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                : 'border-zinc-400 dark:border-zinc-600'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {needsDip && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 dark:text-white">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      <span>Choose Signature Dip</span>
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Required · Pick 1
                    </span>
                  </div>
                  <div className="space-y-2">
                    {dipChoices.map((opt) => {
                      const active = selectedDip?.id === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            vibrateTap();
                            setSelectedDip(opt);
                          }}
                          className={`w-full min-h-[52px] p-3 rounded-xl text-left border transition-all duration-150 flex items-center justify-between gap-2.5 ${
                            active
                              ? 'border-amber-500 bg-amber-500/10'
                              : 'border-zinc-900/10 dark:border-white/10 hover:border-zinc-900/25 dark:hover:border-white/25'
                          }`}
                        >
                          <div>
                            <p className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-white">
                              {opt.name}
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                              {opt.description}
                            </p>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                              active
                                ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                : 'border-zinc-400 dark:border-zinc-600'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pair a Drink or Add an Extra Drink (Available on all food combos) */}
              {!isDrinkItem && availableDrinks.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 dark:text-white">
                      <CupSoda className="w-4 h-4 text-amber-500" />
                      <span>
                        {hasDrinkInCart ? 'Add an Extra Drink' : 'Pair Your Drink'}
                      </span>
                    </span>
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                      {hasDrinkInCart ? 'Optional · Extra bottle' : '1 drink required per order'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {availableDrinks.map((drink) => {
                      const active = pairedDrink?.id === drink.id;
                      return (
                        <button
                          key={drink.id}
                          type="button"
                          onClick={() => {
                            vibrateTap();
                            setPairedDrink(active ? null : drink);
                          }}
                          className={`min-h-[50px] p-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'border-amber-500 bg-amber-500/10'
                              : 'border-zinc-900/10 dark:border-white/10 hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {drink.image_url && (
                              <img
                                src={resolveAssetUrl(drink.image_url)}
                                alt={drink.name}
                                className="w-8 h-8 rounded-lg object-cover shrink-0 bg-zinc-900"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                                {drink.name}
                              </p>
                              <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                                +{formatNaira(drink.price)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                              active
                                ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                : 'border-zinc-400 dark:border-zinc-600'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Realistic Spice, Kitchen Prep & Allergy Care */}
              <div className="space-y-3 pt-2 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>Allergy &amp; Prep Care</span>
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Realistic kitchen controls
                  </span>
                </div>

                {!isDrinkItem && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block">
                      Seasoning &amp; Spice Level
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SPICE_OPTIONS.map((sp) => {
                        const active = spiceLevel === sp;
                        return (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => {
                              vibrateTap();
                              setSpiceLevel(sp);
                            }}
                            className={`min-h-[36px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              active
                                ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                                : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-amber-500/40'
                            }`}
                          >
                            {sp}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {HEALTH_ALLERGY_PRESETS.map((pref) => {
                    const active = healthPrefs.includes(pref);
                    return (
                      <button
                        key={pref}
                        type="button"
                        onClick={() => toggleHealthPref(pref)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300 font-semibold'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-amber-500/40'
                        }`}
                      >
                        {pref}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={healthNote}
                  onChange={(e) => setHealthNote(e.target.value)}
                  placeholder="Other allergy or note (e.g. sesame, garlic sensitivity, pack extra napkins)"
                  aria-label="Specific health or allergy note"
                  className="w-full min-h-[40px] px-3 rounded-xl text-xs bg-white dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                  Kitchen notice: Fries &amp; sweet yam are fried in shared vegetable oil; dips are prepared in-house (Cream contains egg/dairy).
                </p>

                <button
                  ref={healthCheckRef}
                  type="button"
                  role="checkbox"
                  aria-checked={healthConfirmed}
                  onClick={() => {
                    vibrateTap();
                    setHealthConfirmed((v) => !v);
                    setHighlightHealth(false);
                  }}
                  className={`w-full p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all ${
                    healthConfirmed
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : highlightHealth
                        ? 'bg-red-500/10 border-red-500 ring-2 ring-red-500/40'
                        : 'bg-zinc-100/70 dark:bg-zinc-900/70 border-zinc-900/10 dark:border-white/10 hover:border-amber-500/40'
                  }`}
                >
                  <span
                    className={`w-5 h-5 mt-0.5 rounded-md flex items-center justify-center shrink-0 border ${
                      healthConfirmed
                        ? 'bg-emerald-500 border-emerald-500 text-zinc-950'
                        : highlightHealth
                          ? 'border-red-500'
                          : 'border-zinc-400 dark:border-zinc-600'
                    }`}
                  >
                    {healthConfirmed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                  <span className="text-xs leading-snug text-zinc-700 dark:text-zinc-300">
                    <strong className="text-zinc-950 dark:text-white block">
                      Confirm allergy &amp; prep check (Required)
                    </strong>
                    {combinedHealthPrefs.length > 0 || healthNote.trim()
                      ? 'Kitchen will pack this item with my selected care notes above.'
                      : 'No allergies for this item — proceed with standard fresh prep.'}
                  </span>
                </button>
                {highlightHealth && !healthConfirmed && (
                  <p role="alert" className="text-xs font-medium text-red-500">
                    Please tick the confirmation box above before adding this item to your bag.
                  </p>
                )}
              </div>
            </div>

            {/* Compact Mobile-Friendly Bottom Action Bar */}
            <div className="p-4 pb-safe border-t border-zinc-900/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101013] space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center rounded-xl border border-zinc-900/10 dark:border-white/10 bg-zinc-50 dark:bg-zinc-900 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="min-w-[40px] min-h-[44px] flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-amber-500"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    aria-label="Increase quantity"
                    className="min-w-[40px] min-h-[44px] flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-amber-500"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!settings.orders_open}
                  onClick={() => handleConfirm(true)}
                  className={`flex-1 min-h-[44px] px-4 rounded-xl font-semibold text-xs sm:text-sm active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 flex items-center justify-between gap-2 ${
                    healthConfirmed
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                      : 'bg-zinc-900 text-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4" />
                    <span>{settings.orders_open ? 'Add & Open Bag' : 'Paused'}</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatNaira(totalWithDrink)}
                  </span>
                </button>
              </div>

              <button
                type="button"
                disabled={!settings.orders_open}
                onClick={() => handleConfirm(false)}
                className="w-full min-h-[34px] rounded-lg text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                + Add to bag &amp; pick another combo or drink
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
