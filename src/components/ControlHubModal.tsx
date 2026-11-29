import {FormEvent, useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Flame,
  ImagePlus,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {LOYALTY_STAMP_GOAL, useStore} from '../context/StoreContext';
import {APPS_SCRIPT_CODE_GS} from '../data/seedControlSheet';
import {
  ExpenseCategory,
  KitchenLoadStatus,
  MenuItem,
  OrderStatus,
  PaymentStatus,
  PromoType,
} from '../types/controlSheet';
import {formatNaira, todayIsoDate} from '../utils/geo';
import {processUploadedMenuImage} from '../utils/imageUpload';
import {resolveAssetUrl} from '../utils/assets';
import {isPaystackUrl, normalizeSafePaymentUrl} from '../utils/payment';

interface ControlHubModalProps {
  open: boolean;
  onClose: () => void;
  adminUsername?: string | null;
  onSignOut?: () => void;
}

type HubTab = 'dashboard' | 'orders' | 'catalog' | 'reviews_expenses' | 'settings';

const ORDER_STATUSES: OrderStatus[] = [
  'New',
  'Confirmed',
  'Cooking',
  'Out for delivery',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = ['Pending', 'Paid', 'Refunded'];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Ingredients',
  'Oil and gas',
  'Packaging',
  'Delivery',
  'Marketing',
  'Equipment',
  'Other',
];

const KITCHEN_LOAD_PRESETS: Array<{
  status: KitchenLoadStatus;
  prepMinutes: number;
  note: string;
}> = [
  {
    status: 'Quiet',
    prepMinutes: 10,
    note: 'Oil hot & ready — minimal wait time right now.',
  },
  {
    status: 'Steady',
    prepMinutes: 15,
    note: 'Frying hot to order — crispy fries & sweet yam batches moving smoothly.',
  },
  {
    status: 'Busy',
    prepMinutes: 22,
    note: 'Active kitchen batch in progress — frying every order fresh in sequence.',
  },
  {
    status: 'Rush',
    prepMinutes: 30,
    note: 'Peak rush hour — hot batches cooking non-stop, riders on standby.',
  },
];

export function ControlHubModal({
  open,
  onClose,
  adminUsername,
  onSignOut,
}: ControlHubModalProps) {
  const {
    menu,
    deliveryZones,
    settings,
    orders,
    customers,
    reviews,
    promotions,
    expenses,
    isSyncing,
    updateOrderStatus,
    updateOrderPayment,
    updateOrderRider,
    saveMenuItem,
    deleteMenuItem,
    saveDeliveryZone,
    savePromotion,
    deletePromotion,
    toggleReviewApproval,
    addExpense,
    deleteExpense,
    updateSettings,
    syncFromAppsScript,
    exportStoreBackup,
    importStoreBackup,
    resetDemoData,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<HubTab>('dashboard');
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedCallbackUrl, setCopiedCallbackUrl] = useState(false);
  const [paystackApiConfigured, setPaystackApiConfigured] = useState<boolean | null>(null);
  const [paystackApiInvalidKey, setPaystackApiInvalidKey] = useState(false);
  const [paystackGuideOpen, setPaystackGuideOpen] = useState(() => !settings.paystack_link.trim());

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/paystack/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {configured?: boolean; invalidKey?: boolean} | null) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setPaystackApiConfigured(data.configured);
          setPaystackApiInvalidKey(Boolean(data.invalidKey));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPaystackApiConfigured(false);
          setPaystackApiInvalidKey(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const paystackCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?paystack_callback=1`
      : '/?paystack_callback=1';

  const handleCopyPaystackCallback = async () => {
    try {
      await navigator.clipboard.writeText(paystackCallbackUrl);
      setCopiedCallbackUrl(true);
      pushToast('Paystack Redirect URL copied', 'success');
      setTimeout(() => setCopiedCallbackUrl(false), 2500);
    } catch {
      pushToast('Could not copy automatically — select the URL and copy.', 'error');
    }
  };

  // Add Menu Item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Combos');
  const [customCategory, setCustomCategory] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemSize, setNewItemSize] = useState('');
  const [newItemCalories, setNewItemCalories] = useState('');
  const [newItemWeightGrams, setNewItemWeightGrams] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemImage, setNewItemImage] = useState('');
  const [isUploadingNewImg, setIsUploadingNewImg] = useState(false);
  const [newItemHasBase, setNewItemHasBase] = useState(false);
  const [newItemHasDip, setNewItemHasDip] = useState(false);
  const [newItemRecommended, setNewItemRecommended] = useState(false);

  // Expense form
  const [expItem, setExpItem] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('Ingredients');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');

  // Custom Discount / Email Promo Creator
  const [promoCode, setPromoCode] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoType, setPromoType] = useState<PromoType>('amount');
  const [promoValue, setPromoValue] = useState('');
  const [promoEndDate, setPromoEndDate] = useState('');

  // Settings draft
  const [scriptUrlInput, setScriptUrlInput] = useState(settings.apps_script_url);

  // Dashboard KPIs & Recommended Operational Insights
  const metrics = useMemo(() => {
    const today = todayIsoDate();
    const monthPrefix = today.slice(0, 7);
    const activeOrders = orders.filter((o) => o.order_status !== 'Cancelled');

    const ordersToday = activeOrders.filter((o) => o.date_time.startsWith(today));
    const revenueToday = ordersToday.reduce((s, o) => s + o.total, 0);

    const ordersMonth = activeOrders.filter((o) =>
      o.date_time.startsWith(monthPrefix)
    );
    const revenueMonth = ordersMonth.reduce((s, o) => s + o.total, 0);

    const avgOrderValue =
      activeOrders.length > 0
        ? activeOrders.reduce((s, o) => s + o.total, 0) / activeOrders.length
        : 0;

    const paidOrders = orders.filter((o) => o.payment_status === 'Paid').length;
    const waitingPayment = activeOrders.filter(
      (o) => o.payment_status === 'Pending'
    ).length;

    const expensesMonth = expenses
      .filter((e) => e.date.startsWith(monthPrefix))
      .reduce((s, e) => s + e.amount, 0);

    const estimatedProfit = revenueMonth - expensesMonth;

    const approvedRevs = reviews.filter((r) => r.approved);
    const avgReview =
      approvedRevs.length > 0
        ? approvedRevs.reduce((s, r) => s + r.rating, 0) / approvedRevs.length
        : 0;

    const pendingReviewsList = reviews.filter((r) => !r.approved);

    // Kitchen Queue Breakdown
    const queueCounts = {
      New: orders.filter((o) => o.order_status === 'New').length,
      Confirmed: orders.filter((o) => o.order_status === 'Confirmed').length,
      Cooking: orders.filter((o) => o.order_status === 'Cooking').length,
      OutForDelivery: orders.filter((o) => o.order_status === 'Out for delivery')
        .length,
      Delivered: orders.filter((o) => o.order_status === 'Delivered').length,
    };

    // Dip & Base Mix Analytics
    const dipMix: Record<string, number> = {
      '7even Cream': 0,
      '7even Red': 0,
      '7even Fire': 0,
    };
    const baseMix: Record<string, number> = {
      Fries: 0,
      Yam: 0,
    };
    activeOrders.forEach((o) => {
      const text = o.items;
      Object.keys(dipMix).forEach((d) => {
        if (text.includes(d)) dipMix[d] += 1;
      });
      if (text.includes('Fries') || text.includes('Large Combo')) baseMix.Fries += 1;
      if (text.includes('Yam') || text.includes('Large Combo')) baseMix.Yam += 1;
    });

    // Area / Zone Demand Breakdown
    const areaCounts: Record<string, number> = {
      Dakwa: 0,
      'Dei-Dei': 0,
      Kubwa: 0,
      'Dutse Alhaji': 0,
      Zuba: 0,
    };
    activeOrders.forEach((o) => {
      const addr = o.address.toLowerCase();
      if (addr.includes('dakwa')) areaCounts.Dakwa += 1;
      else if (addr.includes('dei')) areaCounts['Dei-Dei'] += 1;
      else if (addr.includes('kubwa')) areaCounts.Kubwa += 1;
      else if (addr.includes('dutse')) areaCounts['Dutse Alhaji'] += 1;
      else if (addr.includes('zuba')) areaCounts.Zuba += 1;
    });

    // Best sellers count
    const counts: Record<string, number> = {};
    activeOrders.forEach((o) => {
      o.items.split('\n').forEach((line) => {
        const clean = line.trim();
        if (clean) counts[clean] = (counts[clean] ?? 0) + 1;
      });
    });
    const bestSellers = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    // 14-day revenue series
    const days: Array<{label: string; total: number}> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = todayIsoDate(d);
      const dayRev = activeOrders
        .filter((o) => o.date_time.startsWith(iso))
        .reduce((s, o) => s + o.total, 0);
      days.push({label: iso.slice(5), total: dayRev});
    }

    // Star distribution across all reviews
    const starDist = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: reviews.filter((r) => r.rating === stars).length,
    }));

    return {
      ordersToday: ordersToday.length,
      revenueToday,
      ordersMonth: ordersMonth.length,
      revenueMonth,
      avgOrderValue,
      paidOrders,
      waitingPayment,
      expensesMonth,
      estimatedProfit,
      avgReview,
      pendingReviews: pendingReviewsList.length,
      pendingReviewsList,
      queueCounts,
      dipMix,
      baseMix,
      areaCounts,
      bestSellers,
      days,
      starDist,
    };
  }, [orders, expenses, reviews]);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE_GS);
      setCopiedScript(true);
      pushToast('Code.gs copied to clipboard', 'success');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      pushToast('Could not copy automatically — select text manually.', 'error');
    }
  };

  const handleExportOrdersCsv = () => {
    if (orders.length === 0) {
      pushToast('No orders to export yet.', 'info');
      return;
    }
    const headers = [
      'order_id',
      'date_time',
      'customer_name',
      'phone',
      'items',
      'subtotal',
      'delivery_fee',
      'total',
      'address',
      'payment_status',
      'order_status',
      'rider',
      'notes',
    ];
    const escapeCell = (val: unknown) =>
      `"${String(val ?? '').replace(/"/g, '""').replace(/\n/g, ' | ')}"`;
    const csvRows = [
      headers.join(','),
      ...orders.map((o) =>
        [
          o.order_id,
          o.date_time,
          o.customer_name,
          o.phone,
          o.items,
          o.subtotal,
          o.delivery_fee,
          o.total,
          o.address,
          o.payment_status,
          o.order_status,
          o.rider,
          o.notes,
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `5ive7even-orders-${todayIsoDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Orders exported as CSV', 'success');
  };

  const handleAddExpense = (e: FormEvent) => {
    e.preventDefault();
    if (!expItem.trim() || !expAmount) return;
    addExpense({
      date: todayIsoDate(),
      item: expItem.trim(),
      category: expCat,
      amount: Number(expAmount) || 0,
      note: expNote.trim(),
    });
    setExpItem('');
    setExpAmount('');
    setExpNote('');
  };

  const handleCreatePromo = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCode.trim().toUpperCase();
    if (!cleanCode || !promoValue) return;
    savePromotion({
      code: cleanCode,
      description:
        promoDesc.trim() ||
        `${promoType === 'percent' ? `${promoValue}% off` : `${formatNaira(Number(promoValue))} off`} email discount`,
      type: promoType,
      value: Math.max(0, Number(promoValue) || 0),
      active: true,
      start_date: '',
      end_date: promoEndDate,
      seasonal: false,
    });
    setPromoCode('');
    setPromoDesc('');
    setPromoValue('');
    setPromoEndDate('');
  };

  const handleNewItemImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsUploadingNewImg(true);
    try {
      const dataUrl = await processUploadedMenuImage(file);
      setNewItemImage(dataUrl);
      pushToast('Item photo ready (cropped & resized to 4:3)', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to process image',
        'error'
      );
    } finally {
      setIsUploadingNewImg(false);
    }
  };

  const handleExistingItemImageUpload = async (
    item: MenuItem,
    file: File | undefined
  ) => {
    if (!file) return;
    try {
      const dataUrl = await processUploadedMenuImage(file);
      saveMenuItem({...item, image_url: dataUrl});
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to process image',
        'error'
      );
    }
  };

  const handleExportFullBackup = () => {
    const json = exportStoreBackup();
    const blob = new Blob([json], {type: 'application/json;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `5ive7even-store-backup-${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Full store backup downloaded', 'success');
  };

  const handleImportFullBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      importStoreBackup(text);
    } catch {
      pushToast('Could not read backup file', 'error');
    }
  };

  const handleAddMenuItem = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newItemName.trim();
    const finalCat =
      newItemCategory === '__custom__'
        ? customCategory.trim() || 'Specials'
        : newItemCategory;
    if (!cleanName || !newItemPrice) return;

    const prefix = finalCat === 'Drinks' ? 'D' : 'M';
    const nextIdx = menu.length + 1;
    const id = `${prefix}${String(nextIdx).padStart(2, '0')}-${Date.now().toString().slice(-3)}`;

    const opts: string[] = [];
    if (newItemHasBase) opts.push('base');
    if (newItemHasDip) opts.push('dip');

    const parsedCalories =
      newItemCalories.trim() !== '' ? Math.max(0, Number(newItemCalories) || 0) : undefined;
    const parsedWeight =
      newItemWeightGrams.trim() !== ''
        ? Math.max(0, Number(newItemWeightGrams) || 0)
        : undefined;

    saveMenuItem({
      id,
      category: finalCat,
      name: cleanName,
      description: newItemDesc.trim() || `${cleanName} freshly prepared`,
      price: Math.max(0, Number(newItemPrice) || 0),
      size: newItemSize.trim() || (finalCat === 'Drinks' ? '35 cl' : 'Standard'),
      ...(parsedCalories !== undefined || parsedWeight !== undefined
        ? {
            nutrition: {
              calories: parsedCalories ?? 0,
              weight_grams: parsedWeight ?? 0,
            },
          }
        : {}),
      options: opts,
      image_url: newItemImage,
      recommended: newItemRecommended,
      available: true,
      sort_order: menu.length + 1,
    });

    setNewItemName('');
    setNewItemPrice('');
    setNewItemSize('');
    setNewItemCalories('');
    setNewItemWeightGrams('');
    setNewItemDesc('');
    setNewItemImage('');
    setCustomCategory('');
    setNewItemHasBase(false);
    setNewItemHasDip(false);
    setNewItemRecommended(false);
  };

  const maxDayRev = Math.max(1, ...metrics.days.map((d) => d.total));

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="5ive7even Owner Control Hub"
        >
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{opacity: 0, y: 20, scale: 0.98}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: 20, scale: 0.98}}
            transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
            className="relative w-full h-full md:h-[88vh] md:max-w-5xl md:rounded-2xl bg-[#FAF9F7] dark:bg-[#0D0D10] border border-zinc-900/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Top Bar */}
            <div className="px-5 py-4 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  5ive7even Control Sheet Hub
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {adminUsername ? `Signed in as ${adminUsername} · ` : ''}Live store controls, kitchen analytics, discounts, loyalty &amp; Apps Script sync
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-red-500/40 hover:text-red-500 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close control hub"
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-900/5 dark:hover:bg-white/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="px-5 py-2.5 border-b border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                {id: 'dashboard', label: 'Dashboard'},
                {id: 'orders', label: `Orders (${orders.length})`},
                {id: 'catalog', label: 'Menu, Zones & Discounts'},
                {
                  id: 'reviews_expenses',
                  label: `Feedback (${metrics.pendingReviews}) & Expenses`,
                },
                {id: 'settings', label: 'Settings & Apps Script'},
              ].map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as HubTab)}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-amber-500 text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {tab === 'dashboard' && (
                <>
                  {/* Quick Operations & Discount/Loyalty Toggles */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({orders_open: !settings.orders_open})
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.orders_open
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-red-500/15 text-red-500'
                        }`}
                      >
                        Orders: {settings.orders_open ? 'OPEN' : 'PAUSED'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({delivery_on: !settings.delivery_on})
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.delivery_on
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-red-500/15 text-red-500'
                        }`}
                      >
                        Delivery: {settings.delivery_on ? 'ON' : 'PAUSED'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            discounts_enabled: !settings.discounts_enabled,
                          })
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.discounts_enabled
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        Discounts: {settings.discounts_enabled ? 'ENABLED' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({loyalty_enabled: !settings.loyalty_enabled})
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.loyalty_enabled
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        Loyalty (7-Order): {settings.loyalty_enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            limited_offer_enabled:
                              settings.limited_offer_enabled === false,
                          })
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.limited_offer_enabled !== false
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        Limited Offer:{' '}
                        {settings.limited_offer_enabled !== false ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('catalog')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Menu Item</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('catalog')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-amber-500 hover:text-zinc-950 transition-colors"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Customize Promos</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportOrdersCsv}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-medium border border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* KPI Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                      {label: 'Orders today', value: String(metrics.ordersToday)},
                      {label: 'Revenue today', value: formatNaira(metrics.revenueToday)},
                      {label: 'Orders this month', value: String(metrics.ordersMonth)},
                      {label: 'Revenue this month', value: formatNaira(metrics.revenueMonth)},
                      {label: 'Average order value', value: formatNaira(metrics.avgOrderValue)},
                      {label: 'Paid orders', value: String(metrics.paidOrders)},
                      {label: 'Waiting for payment', value: String(metrics.waitingPayment)},
                      {label: 'Estimated profit (mo)', value: formatNaira(metrics.estimatedProfit)},
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08]"
                      >
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {kpi.label}
                        </p>
                        <p className="font-mono text-xl font-bold text-zinc-950 dark:text-white tabular-nums mt-1">
                          {kpi.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Adjustable Live Kitchen Queue Update (Customer-Facing Broadcast) */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Flame className="w-4 h-4 text-amber-500 shrink-0" />
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                            Customer Live Kitchen Queue Broadcast
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Adjust pace, prep time, queue count, and message shown live to customers.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            kitchen_queue_enabled: !settings.kitchen_queue_enabled,
                          })
                        }
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold ${
                          settings.kitchen_queue_enabled
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        {settings.kitchen_queue_enabled ? 'Visible to Customers' : 'Hidden'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* Kitchen Pace Preset Selector */}
                      <div className="lg:col-span-5 space-y-2">
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                          Kitchen Pace Preset
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {KITCHEN_LOAD_PRESETS.map((preset) => {
                            const active = settings.kitchen_load_status === preset.status;
                            return (
                              <button
                                key={preset.status}
                                type="button"
                                onClick={() =>
                                  updateSettings({
                                    kitchen_load_status: preset.status,
                                    kitchen_prep_minutes: preset.prepMinutes,
                                    kitchen_status_note: preset.note,
                                  })
                                }
                                className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold border transition-colors ${
                                  active
                                    ? 'bg-amber-500 border-amber-500 text-zinc-950'
                                    : 'border-zinc-900/10 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/40'
                                }`}
                              >
                                {preset.status}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Prep Time & Queue Override */}
                      <div className="lg:col-span-4 grid grid-cols-2 gap-2.5">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="hub-prep-mins"
                            className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block"
                          >
                            Prep Time (mins)
                          </label>
                          <input
                            id="hub-prep-mins"
                            type="number"
                            min={5}
                            max={90}
                            value={settings.kitchen_prep_minutes}
                            onChange={(e) =>
                              updateSettings({
                                kitchen_prep_minutes: Math.max(
                                  5,
                                  Number(e.target.value) || 15
                                ),
                              })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label
                              htmlFor="hub-queue-count"
                              className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                            >
                              Queue Display
                            </label>
                            {settings.kitchen_queue_override !== null && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSettings({kitchen_queue_override: null})
                                }
                                className="text-[10px] font-semibold text-amber-500 hover:underline"
                              >
                                Use Auto
                              </button>
                            )}
                          </div>
                          <input
                            id="hub-queue-count"
                            type="number"
                            min={0}
                            placeholder={`Auto (${
                              metrics.queueCounts.New +
                              metrics.queueCounts.Confirmed +
                              metrics.queueCounts.Cooking
                            })`}
                            value={
                              settings.kitchen_queue_override === null
                                ? ''
                                : settings.kitchen_queue_override
                            }
                            onChange={(e) =>
                              updateSettings({
                                kitchen_queue_override:
                                  e.target.value === ''
                                    ? null
                                    : Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Timestamp indicator */}
                      <div className="lg:col-span-3 flex flex-col justify-end">
                        <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] text-xs">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                            Customer Feed Status
                          </span>
                          <span className="font-mono font-semibold text-zinc-950 dark:text-white">
                            {settings.kitchen_updated_at || 'Live'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="hub-kitchen-note"
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block"
                      >
                        Live Kitchen Note Shown to Customers
                      </label>
                      <input
                        id="hub-kitchen-note"
                        type="text"
                        value={settings.kitchen_status_note}
                        onChange={(e) =>
                          updateSettings({kitchen_status_note: e.target.value})
                        }
                        placeholder="e.g. Frying fresh fries & sweet yam batches now — dispatch active"
                        className="w-full min-h-[40px] px-3 rounded-xl text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Kitchen Queue, Dip/Base Prep Mix & Area Demand */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Live Kitchen Queue
                      </h3>
                      <div className="space-y-2 text-xs">
                        {[
                          {label: 'New (Action needed)', val: metrics.queueCounts.New},
                          {label: 'Confirmed', val: metrics.queueCounts.Confirmed},
                          {label: 'Cooking', val: metrics.queueCounts.Cooking},
                          {
                            label: 'Out for delivery',
                            val: metrics.queueCounts.OutForDelivery,
                          },
                          {label: 'Delivered (Credited)', val: metrics.queueCounts.Delivered},
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center justify-between text-zinc-600 dark:text-zinc-400"
                          >
                            <span>{row.label}</span>
                            <span className="font-mono font-bold text-zinc-950 dark:text-white tabular-nums">
                              {row.val}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Kitchen Prep Mix
                      </h3>
                      <div className="space-y-2 text-xs">
                        {Object.entries(metrics.dipMix).map(([name, count]) => (
                          <div
                            key={name}
                            className="flex items-center justify-between text-zinc-600 dark:text-zinc-400"
                          >
                            <span>{name}</span>
                            <span className="font-mono font-semibold text-amber-500 tabular-nums">
                              {count} orders
                            </span>
                          </div>
                        ))}
                        <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between text-zinc-600 dark:text-zinc-400">
                          <span>Fries vs Yam</span>
                          <span className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                            {metrics.baseMix.Fries} / {metrics.baseMix.Yam}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Delivery Area Demand
                      </h3>
                      <div className="space-y-2 text-xs">
                        {Object.entries(metrics.areaCounts).map(([area, count]) => (
                          <div
                            key={area}
                            className="flex items-center justify-between text-zinc-600 dark:text-zinc-400"
                          >
                            <span>{area}</span>
                            <span className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                              {count} orders
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 14-day Revenue Chart + Quick Feedback Pulse */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08]">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                          Revenue by Day (Last 14 Days)
                        </h3>
                        <span className="font-mono text-xs text-zinc-500 tabular-nums">
                          {customers.length} customers
                        </span>
                      </div>
                      <div className="h-40 flex items-end gap-1.5 pt-4">
                        {metrics.days.map((d) => {
                          const pct = Math.max(4, Math.round((d.total / maxDayRev) * 100));
                          return (
                            <div
                              key={d.label}
                              className="flex-1 flex flex-col items-center gap-1.5 group"
                              title={`${d.label}: ${formatNaira(d.total)}`}
                            >
                              <div className="w-full h-28 flex items-end">
                                <div
                                  style={{height: `${pct}%`}}
                                  className="w-full rounded-t-md bg-amber-500/80 group-hover:bg-amber-400 transition-colors"
                                />
                              </div>
                              <span className="font-mono text-[9px] text-zinc-500 tabular-nums">
                                {d.label.slice(3)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                          Quick Feedback Pulse
                        </h3>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-500">
                          <Star className="w-3.5 h-3.5 fill-amber-500" />
                          {metrics.avgReview.toFixed(1)} avg
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {metrics.starDist.map((row) => {
                          const pct =
                            reviews.length > 0
                              ? Math.round((row.count / reviews.length) * 100)
                              : 0;
                          return (
                            <div
                              key={row.stars}
                              className="flex items-center gap-2 text-[11px] font-mono text-zinc-500"
                            >
                              <span className="w-6">{row.stars}★</span>
                              <div className="flex-1 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                                <div
                                  style={{width: `${pct}%`}}
                                  className="h-full bg-amber-500"
                                />
                              </div>
                              <span className="w-5 text-right tabular-nums">
                                {row.count}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {metrics.pendingReviewsList.length > 0 ? (
                        <div className="pt-2 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                          <p className="text-[11px] font-semibold text-amber-500">
                            Pending Approval ({metrics.pendingReviewsList.length})
                          </p>
                          {metrics.pendingReviewsList.slice(0, 2).map((r) => (
                            <div
                              key={r.id}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-zinc-700 dark:text-zinc-300 truncate">
                                {r.name}: "{r.comment}"
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleReviewApproval(r.id, true)}
                                className="min-h-[28px] px-2.5 rounded-md bg-emerald-500/15 text-emerald-500 font-semibold shrink-0"
                              >
                                Approve
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          All customer feedback reviewed.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Customer Loyalty Directory */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Tab 6: Customer Loyalty Directory ({LOYALTY_STAMP_GOAL}-Order Card)
                      </h3>
                      <span className="font-mono text-xs text-zinc-500 tabular-nums">
                        {customers.length} members
                      </span>
                    </div>
                    {customers.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        No customers recorded yet. Stamps and points progress automatically when orders are marked Delivered.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {customers.map((c) => {
                          const tier =
                            c.total_orders >= 10 || c.total_spent >= 60000
                              ? '7even VIP'
                              : c.total_orders >= 3 || c.total_spent >= 15000
                                ? 'Regular'
                                : 'Starter';
                          return (
                            <div
                              key={c.phone}
                              className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-zinc-950 dark:text-white truncate">
                                  {c.name} · {tier}
                                </p>
                                <p className="font-mono text-zinc-500 dark:text-zinc-400">
                                  {c.phone} · {c.loyalty_stamps ?? 0}/{LOYALTY_STAMP_GOAL} stamps
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-mono font-bold text-amber-500 tabular-nums">
                                  {c.loyalty_points ?? 0} pts
                                </p>
                                <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                                  {formatNaira(c.total_spent)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              {tab === 'orders' && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] text-center text-xs text-zinc-500">
                      No orders placed yet. Mark incoming orders Delivered here to advance customer loyalty stamps &amp; points.
                    </div>
                  ) : (
                    orders.map((o) => (
                      <div
                        key={o.order_id}
                        className="p-4 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-zinc-950 dark:text-white">
                                #{o.order_id}
                              </span>
                              <span className="text-xs text-zinc-500 font-mono">
                                {o.date_time}
                              </span>
                              <span
                                className={`text-[11px] font-medium ${
                                  o.loyalty_awarded
                                    ? 'text-emerald-500'
                                    : 'text-zinc-400'
                                }`}
                              >
                                ·{' '}
                                {o.loyalty_awarded
                                  ? 'Loyalty credited'
                                  : 'Credits on delivery'}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                              {o.customer_name} · {o.phone}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {o.address}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-mono text-base font-bold text-amber-500 tabular-nums">
                              {formatNaira(o.total)}
                            </p>
                            <a
                              href={normalizeSafePaymentUrl(o.map_link) ?? '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-amber-500 mt-1"
                            >
                              <span>Map Link</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>

                        <p className="text-xs text-zinc-700 dark:text-zinc-300 whitespace-pre-line bg-zinc-50 dark:bg-zinc-900/70 p-3 rounded-xl">
                          {o.items}
                          {o.notes ? `\nNotes: ${o.notes}` : ''}
                          {o.allergy_confirmed ? '\nAllergy & health check: Confirmed' : ''}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <select
                            aria-label={`Order status for ${o.order_id}`}
                            value={o.order_status}
                            onChange={(e) =>
                              updateOrderStatus(o.order_id, e.target.value as OrderStatus)
                            }
                            className="min-h-[40px] px-3 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                Status: {st}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`Payment status for ${o.order_id}`}
                            value={o.payment_status}
                            onChange={(e) =>
                              updateOrderPayment(
                                o.order_id,
                                e.target.value as PaymentStatus
                              )
                            }
                            className="min-h-[40px] px-3 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          >
                            {PAYMENT_STATUSES.map((ps) => (
                              <option key={ps} value={ps}>
                                Payment: {ps}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            value={o.rider}
                            onChange={(e) => updateOrderRider(o.order_id, e.target.value)}
                            placeholder="Assign rider name..."
                            aria-label={`Rider for ${o.order_id}`}
                            className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'catalog' && (
                <div className="space-y-6">
                  {/* Menu */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Tab 1: Menu Items
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Add new food items, drinks, or extras, adjust prices, or toggle visibility.
                      </p>
                    </div>

                    {/* Add New Menu Item Form */}
                    <form
                      onSubmit={handleAddMenuItem}
                      className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3"
                    >
                      <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                        Add Other Item to Menu
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          required
                          value={newItemName}
                          onChange={(e) => setNewItemName(e.target.value)}
                          placeholder="Item name (e.g. Chicken Wings)"
                          aria-label="New menu item name"
                          className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                        <select
                          value={newItemCategory}
                          onChange={(e) => setNewItemCategory(e.target.value)}
                          aria-label="New menu item category"
                          className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        >
                          <option value="Combos">Combos</option>
                          <option value="Drinks">Drinks</option>
                          <option value="Extras">Extras</option>
                          <option value="Sides">Sides</option>
                          <option value="__custom__">Custom Category...</option>
                        </select>
                        <input
                          type="number"
                          required
                          min={0}
                          value={newItemPrice}
                          onChange={(e) => setNewItemPrice(e.target.value)}
                          placeholder="Price (₦)"
                          aria-label="New menu item price"
                          className="min-h-[40px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
                          value={newItemSize}
                          onChange={(e) => setNewItemSize(e.target.value)}
                          placeholder="Size (e.g. 250 g / 35 cl PET)"
                          aria-label="New menu item size"
                          className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newItemWeightGrams}
                          onChange={(e) => setNewItemWeightGrams(e.target.value)}
                          placeholder="Weight (g, e.g. 250)"
                          aria-label="New menu item weight in grams"
                          className="min-h-[40px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newItemCalories}
                          onChange={(e) => setNewItemCalories(e.target.value)}
                          placeholder="Calories (kcal, e.g. 680)"
                          aria-label="New menu item calories"
                          className="min-h-[40px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      </div>

                      {newItemCategory === '__custom__' && (
                        <input
                          type="text"
                          required
                          value={customCategory}
                          onChange={(e) => setCustomCategory(e.target.value)}
                          placeholder="Custom category name (e.g. Chicken, Platters, Desserts)"
                          aria-label="Custom category name"
                          className="w-full min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                        <input
                          type="text"
                          value={newItemDesc}
                          onChange={(e) => setNewItemDesc(e.target.value)}
                          placeholder="Short description shown on menu card"
                          aria-label="New menu item description"
                          className="sm:col-span-6 min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                        <div className="sm:col-span-6 flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-300">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newItemHasBase}
                              onChange={(e) => setNewItemHasBase(e.target.checked)}
                              className="accent-amber-500"
                            />
                            <span>Base</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newItemHasDip}
                              onChange={(e) => setNewItemHasDip(e.target.checked)}
                              className="accent-amber-500"
                            />
                            <span>Dip</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newItemRecommended}
                              onChange={(e) => setNewItemRecommended(e.target.checked)}
                              className="accent-amber-500"
                            />
                            <span>Featured</span>
                          </label>
                        </div>
                      </div>

                      {/* Item Image Upload + Preview */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-lg text-xs font-medium cursor-pointer bg-zinc-50 dark:bg-zinc-900 border border-dashed border-zinc-900/20 dark:border-white/20 hover:border-amber-500 text-zinc-700 dark:text-zinc-200 transition-colors">
                            <ImagePlus className="w-4 h-4 text-amber-500" />
                            <span>
                              {isUploadingNewImg
                                ? 'Processing image...'
                                : newItemImage
                                  ? 'Change Item Photo'
                                  : 'Upload Item Image'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                void handleNewItemImageUpload(file);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {newItemImage && (
                            <div className="flex items-center gap-2">
                              <img
                                src={newItemImage}
                                alt="New item preview"
                                className="w-12 h-9 rounded-lg object-cover border border-zinc-900/10 dark:border-white/10"
                              />
                              <button
                                type="button"
                                onClick={() => setNewItemImage('')}
                                className="text-[11px] font-medium text-zinc-500 hover:text-red-500"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="submit"
                          className="min-h-[40px] px-4 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-400 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Item</span>
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2.5">
                      {menu.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <label
                              title="Upload or change item photo"
                              className="relative w-12 h-9 rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 flex items-center justify-center cursor-pointer group shrink-0"
                            >
                              {item.image_url ? (
                                <img
                                  src={resolveAssetUrl(item.image_url)}
                                  alt={item.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImagePlus className="w-4 h-4 text-zinc-400 group-hover:text-amber-500" />
                              )}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  void handleExistingItemImageUpload(item, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                            <div>
                              <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                                {item.id} · {item.name}
                              </p>
                              <p className="text-xs text-zinc-500">
                                {item.category} · {item.size}
                                {item.nutrition
                                  ? ` · ${item.nutrition.weight_grams} g · ${item.nutrition.calories} kcal`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <input
                              type="number"
                              value={item.price}
                              onChange={(e) =>
                                saveMenuItem({
                                  ...item,
                                  price: Number(e.target.value) || 0,
                                })
                              }
                              aria-label={`Price for ${item.name}`}
                              className="w-24 min-h-[38px] px-2.5 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                            <input
                              type="number"
                              min={0}
                              value={item.nutrition?.weight_grams ?? ''}
                              placeholder="g"
                              title="Weight in grams"
                              onChange={(e) =>
                                saveMenuItem({
                                  ...item,
                                  nutrition: {
                                    calories: item.nutrition?.calories ?? 0,
                                    weight_grams: Math.max(0, Number(e.target.value) || 0),
                                  },
                                })
                              }
                              aria-label={`Weight in grams for ${item.name}`}
                              className="w-20 min-h-[38px] px-2.5 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                            <input
                              type="number"
                              min={0}
                              value={item.nutrition?.calories ?? ''}
                              placeholder="kcal"
                              title="Calories (kcal)"
                              onChange={(e) =>
                                saveMenuItem({
                                  ...item,
                                  nutrition: {
                                    weight_grams: item.nutrition?.weight_grams ?? 0,
                                    calories: Math.max(0, Number(e.target.value) || 0),
                                  },
                                })
                              }
                              aria-label={`Calories for ${item.name}`}
                              className="w-20 min-h-[38px] px-2.5 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                saveMenuItem({...item, recommended: !item.recommended})
                              }
                              className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border ${
                                item.recommended
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                                  : 'border-zinc-900/10 dark:border-white/10 text-zinc-500'
                              }`}
                            >
                              {item.recommended ? 'Recommended' : 'Standard'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                saveMenuItem({...item, available: !item.available})
                              }
                              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold ${
                                item.available
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-red-500/15 text-red-500'
                              }`}
                            >
                              {item.available ? 'Available' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteMenuItem(item.id)}
                              aria-label={`Delete ${item.name}`}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Delivery Zones */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Tab 3: Delivery Zones
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {deliveryZones.map((z) => (
                        <div
                          key={z.zone}
                          className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-xs font-semibold text-zinc-950 dark:text-white">
                              Zone {z.zone} ({z.min_km}–{z.max_km} km)
                            </p>
                            <p className="text-xs text-zinc-500">{z.label}</p>
                          </div>
                          <input
                            type="number"
                            value={z.fee}
                            onChange={(e) =>
                              saveDeliveryZone({...z, fee: Number(e.target.value) || 0})
                            }
                            aria-label={`Fee for Zone ${z.zone}`}
                            className="w-24 min-h-[38px] px-2.5 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Limited Time Offer Banner Control */}
                  <div className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-amber-500/30 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                          Menu Top Banner: Limited Time Offer
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Toggle the Limited Time Offer banner at the top of the menu on or off and edit its offer copy.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            limited_offer_enabled:
                              settings.limited_offer_enabled === false,
                          })
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.limited_offer_enabled !== false
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-red-500/15 text-red-500'
                        }`}
                      >
                        Limited Time Offer:{' '}
                        {settings.limited_offer_enabled !== false ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={settings.limited_offer_title ?? ''}
                        onChange={(e) =>
                          updateSettings({limited_offer_title: e.target.value})
                        }
                        placeholder="Offer headline (e.g. Limited Time Offer · ₦500 Off Any Combo)"
                        aria-label="Limited time offer headline"
                        className="sm:col-span-5 min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={settings.limited_offer_subtitle ?? ''}
                        onChange={(e) =>
                          updateSettings({limited_offer_subtitle: e.target.value})
                        }
                        placeholder="Offer subtitle"
                        aria-label="Limited time offer subtitle"
                        className="sm:col-span-5 min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={settings.limited_offer_code ?? ''}
                        onChange={(e) =>
                          updateSettings({
                            limited_offer_code: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="Promo code"
                        aria-label="Limited time offer promo code"
                        className="sm:col-span-2 min-h-[40px] px-3 rounded-lg text-xs font-mono uppercase bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Discount & Promo Customizations */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                          Tab 8: Discount &amp; Email Promo Customizations
                        </h3>
                        <p className="text-xs text-zinc-500">
                          Toggle discounts storewide or create custom email codes for customers.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            discounts_enabled: !settings.discounts_enabled,
                          })
                        }
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold ${
                          settings.discounts_enabled
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-red-500/15 text-red-500'
                        }`}
                      >
                        Discount Codes: {settings.discounts_enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>

                    <form
                      onSubmit={handleCreatePromo}
                      className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        placeholder="Code (e.g. VIP57)"
                        aria-label="New discount code"
                        className="min-h-[40px] px-3 rounded-lg text-xs font-mono uppercase bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <select
                        value={promoType}
                        onChange={(e) => setPromoType(e.target.value as PromoType)}
                        aria-label="Discount type"
                        className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      >
                        <option value="amount">Fixed Amount (₦)</option>
                        <option value="percent">Percentage (%)</option>
                        <option value="free_item">Free Item Value (₦)</option>
                      </select>
                      <input
                        type="number"
                        required
                        value={promoValue}
                        onChange={(e) => setPromoValue(e.target.value)}
                        placeholder={promoType === 'percent' ? 'e.g. 15' : 'e.g. 1000'}
                        aria-label="Discount value"
                        className="min-h-[40px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={promoDesc}
                        onChange={(e) => setPromoDesc(e.target.value)}
                        placeholder="Description (for email)"
                        aria-label="Discount description"
                        className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Code</span>
                      </button>
                    </form>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {promotions.map((p) => (
                        <div
                          key={p.code}
                          className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-zinc-950 dark:text-white">
                              {p.code} ·{' '}
                              {p.type === 'percent' ? `${p.value}%` : formatNaira(p.value)}
                            </p>
                            <p className="text-xs text-zinc-500 truncate">
                              {p.description}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              value={p.value}
                              onChange={(e) =>
                                savePromotion({
                                  ...p,
                                  value: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              aria-label={`Value for ${p.code}`}
                              className="w-16 min-h-[36px] px-2 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => savePromotion({...p, active: !p.active})}
                              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold ${
                                p.active
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-zinc-500/15 text-zinc-400'
                              }`}
                            >
                              {p.active ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePromotion(p.code)}
                              aria-label={`Delete ${p.code}`}
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'reviews_expenses' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Tab 7: Reviews Moderation */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Tab 7: Quick Feedback &amp; Reviews Moderation
                    </h3>
                    <div className="space-y-2.5">
                      {reviews.map((r) => (
                        <div
                          key={r.id}
                          className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-zinc-950 dark:text-white">
                              {r.name} · {r.rating}/5
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleReviewApproval(r.id, !r.approved)}
                              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                                r.approved
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-amber-500/15 text-amber-500'
                              }`}
                            >
                              {r.approved ? 'Approved' : 'Pending Approval'}
                            </button>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400">
                            "{r.comment}"
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tab 9: Expenses */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Tab 9: Log Expense
                    </h3>
                    <form
                      onSubmit={handleAddExpense}
                      className="p-4 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3"
                    >
                      <input
                        type="text"
                        required
                        value={expItem}
                        onChange={(e) => setExpItem(e.target.value)}
                        placeholder="Item (e.g. Frozen fries 2.5 kg)"
                        className="w-full min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={expCat}
                          onChange={(e) =>
                            setExpCat(e.target.value as ExpenseCategory)
                          }
                          className="min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          required
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="Amount (₦)"
                          className="min-h-[40px] px-3 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                        />
                      </div>
                      <input
                        type="text"
                        value={expNote}
                        onChange={(e) => setExpNote(e.target.value)}
                        placeholder="Note (optional)"
                        className="w-full min-h-[40px] px-3 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[40px] rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Expense</span>
                      </button>
                    </form>

                    <div className="space-y-2">
                      {expenses.map((ex) => (
                        <div
                          key={ex.id}
                          className="p-3 rounded-xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-zinc-950 dark:text-white">
                              {ex.item}
                            </p>
                            <p className="text-zinc-500">
                              {ex.category} · {ex.date}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-zinc-950 dark:text-white tabular-nums">
                              {formatNaira(ex.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteExpense(ex.id)}
                              aria-label={`Delete ${ex.item}`}
                              className="p-1.5 text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'settings' && (
                <div className="space-y-6">
                  {/* Tab 4: Settings */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Kitchen Latitude
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={settings.kitchen_lat}
                        onChange={(e) =>
                          updateSettings({kitchen_lat: Number(e.target.value)})
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Kitchen Longitude
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={settings.kitchen_lng}
                        onChange={(e) =>
                          updateSettings({kitchen_lng: Number(e.target.value)})
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Opening Hours
                      </label>
                      <input
                        type="text"
                        value={settings.opening_hours}
                        onChange={(e) =>
                          updateSettings({opening_hours: e.target.value})
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Paystack Payment Link (Synced to Customers)
                        </label>
                        <div className="flex items-center gap-2">
                          {settings.paystack_link.trim() && (
                            <span
                              className={`text-[10px] font-semibold ${
                                isPaystackUrl(settings.paystack_link)
                                  ? 'text-emerald-500'
                                  : 'text-amber-500'
                              }`}
                            >
                              {isPaystackUrl(settings.paystack_link)
                                ? 'Valid Paystack URL'
                                : 'Custom Payment URL'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setPaystackGuideOpen((prev) => !prev)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>{paystackGuideOpen ? 'Hide Guide' : 'Setup Guide'}</span>
                          </button>
                        </div>
                      </div>
                      <input
                        type="url"
                        value={settings.paystack_link}
                        onChange={(e) =>
                          updateSettings({paystack_link: e.target.value})
                        }
                        onBlur={(e) => {
                          const normalized = normalizeSafePaymentUrl(e.target.value);
                          if (normalized && normalized !== e.target.value.trim()) {
                            updateSettings({paystack_link: normalized});
                          }
                        }}
                        placeholder="https://paystack.com/pay/5ive7even"
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-full">
                          Redirect URL:{' '}
                          <span className="font-mono text-zinc-700 dark:text-zinc-300 select-all">
                            {paystackCallbackUrl}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyPaystackCallback()}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-zinc-900/5 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 hover:text-amber-500"
                        >
                          {copiedCallbackUrl ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Redirect URL</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Announcement Banner (Leave empty to hide)
                      </label>
                      <input
                        type="text"
                        value={settings.announcement_banner}
                        onChange={(e) =>
                          updateSettings({announcement_banner: e.target.value})
                        }
                        placeholder="e.g. Check your email for this week's subscriber code!"
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Google Maps Browser Key (Optional · for Places Search &amp; Route Lines)
                      </label>
                      <input
                        type="text"
                        value={settings.google_maps_api_key ?? ''}
                        onChange={(e) =>
                          updateSettings({google_maps_api_key: e.target.value.trim()})
                        }
                        placeholder="Optional AIza... key restricted to your domain (Live Embed Map works even without this)"
                        className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono bg-white dark:bg-[#141418] border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Step-by-Step Paystack Payment Link & Redirect Guide */}
                  <div className="rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setPaystackGuideOpen((prev) => !prev)}
                      className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-zinc-900/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                            How to Create &amp; Connect Your Paystack Payment Link
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            Follow these 4 steps so totals calculate accurately and customers return to Payment Feedback.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
                            settings.paystack_link.trim()
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {settings.paystack_link.trim() ? 'Link Saved' : 'Link Needed'}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold ${
                            paystackApiConfigured
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : paystackApiInvalidKey
                                ? 'bg-red-500/15 text-red-500'
                                : 'bg-zinc-500/15 text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {paystackApiConfigured
                            ? 'API Verify Active'
                            : paystackApiInvalidKey
                              ? 'API Key Invalid'
                              : 'Link Mode'}
                        </span>
                        {paystackGuideOpen ? (
                          <ChevronUp className="w-4 h-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                    </button>

                    {paystackGuideOpen && (
                      <div className="px-5 pb-5 pt-1 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
                          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] space-y-1.5">
                            <p className="text-xs font-bold text-zinc-950 dark:text-white">
                              1. Create a One-time Payment Page
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              Sign in to your Paystack Dashboard, open{' '}
                              <strong className="text-zinc-900 dark:text-zinc-200">
                                Payment Pages
                              </strong>
                              , click{' '}
                              <strong className="text-zinc-900 dark:text-zinc-200">
                                + New Page
                              </strong>
                              , and pick{' '}
                              <strong className="text-zinc-900 dark:text-zinc-200">
                                One-time Payment
                              </strong>
                              . Name it <span className="font-mono">5ive7even Abuja Order</span>.
                            </p>
                            <a
                              href="https://dashboard.paystack.com/#/payment-pages"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline pt-0.5"
                            >
                              <span>Open Paystack Payment Pages</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>

                          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] space-y-1.5">
                            <p className="text-xs font-bold text-zinc-950 dark:text-white">
                              2. Leave the Fixed Amount Blank (Important)
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              Do <strong className="text-zinc-900 dark:text-zinc-200">not</strong>{' '}
                              lock a fixed Naira price on the Paystack page — leave the amount open/flexible (<em>&ldquo;I want to enter amount&rdquo;</em> unchecked or blank). 5ive7even automatically calculates food + drinks + delivery − discounts and sends the exact Naira amount (locked with <span className="font-mono">read-only=amount</span>), customer info, and itemized summary directly to Paystack.
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                            <p className="text-xs font-bold text-zinc-950 dark:text-white">
                              3. Paste Redirect URL in Advanced Options
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              Inside your Payment Page settings on Paystack, expand{' '}
                              <strong className="text-zinc-900 dark:text-zinc-200">
                                Advanced Options → Redirect after payment
                              </strong>{' '}
                              and paste this URL so customers bounce straight back to the Payment Feedback receipt popup:
                            </p>
                            <div className="flex items-center gap-2">
                              <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-900/10 dark:border-white/10 text-[11px] font-mono text-zinc-800 dark:text-zinc-200 truncate select-all">
                                {paystackCallbackUrl}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyPaystackCallback()}
                                className="inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-semibold shrink-0 hover:bg-amber-400"
                              >
                                {copiedCallbackUrl ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              Tip: If you later move to a custom domain or Vercel URL, open Control Hub on that URL and update Paystack with that domain&apos;s Redirect URL.
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-900/[0.06] dark:border-white/[0.06] space-y-1.5">
                            <p className="text-xs font-bold text-zinc-950 dark:text-white">
                              4. Paste Your Paystack Link Above
                            </p>
                            <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              Copy the generated link (for example{' '}
                              <span className="font-mono text-zinc-800 dark:text-zinc-200">
                                https://paystack.com/pay/your-page
                              </span>
                              ) and paste it into the{' '}
                              <strong className="text-zinc-900 dark:text-zinc-200">
                                Paystack Payment Link
                              </strong>{' '}
                              box above. It saves automatically and syncs live to every customer.
                            </p>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                          <div className="flex items-start gap-2.5">
                            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <p className="font-semibold text-zinc-950 dark:text-white">
                                Lock Amount &amp; Skip Payment Form (
                                {paystackApiConfigured
                                  ? 'Active'
                                  : paystackApiInvalidKey
                                    ? 'Invalid Key Detected'
                                    : 'Secret Key Needed'}
                                )
                              </p>
                              <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                                {paystackApiConfigured
                                  ? 'PAYSTACK_SECRET_KEY is active on your server. Customers skip the form page completely, go straight to Card / Bank Transfer / USSD with a server-locked amount, and payments verify automatically.'
                                  : paystackApiInvalidKey
                                    ? 'Public Payment Page links (paystack.shop/pay/...) always show the form first and allow URL editing. To skip that form completely and lock the exact amount server-side, replace the invalid PAYSTACK_SECRET_KEY in Settings → Secrets with your real Secret Key (sk_live_... or sk_test_...) from Paystack Dashboard → Settings → API Keys & Webhooks.'
                                    : 'Public Payment Page links (paystack.shop/pay/...) still show the form first and can be URL-edited. To skip that page completely and lock the exact amount so customers cannot alter it, add PAYSTACK_SECRET_KEY (sk_live_... or sk_test_... from Paystack Dashboard → Settings → API Keys & Webhooks) in Settings → Secrets.'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updateSettings({orders_open: !settings.orders_open})}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                        settings.orders_open
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-red-500/15 text-red-500'
                      }`}
                    >
                      Orders: {settings.orders_open ? 'OPEN' : 'PAUSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({delivery_on: !settings.delivery_on})}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                        settings.delivery_on
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-red-500/15 text-red-500'
                      }`}
                    >
                      Delivery: {settings.delivery_on ? 'ON' : 'PAUSED'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({discounts_enabled: !settings.discounts_enabled})
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                        settings.discounts_enabled
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-zinc-500/15 text-zinc-400'
                      }`}
                    >
                      Discounts: {settings.discounts_enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({loyalty_enabled: !settings.loyalty_enabled})
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                        settings.loyalty_enabled
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-zinc-500/15 text-zinc-400'
                      }`}
                    >
                      Loyalty: {settings.loyalty_enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          limited_offer_enabled:
                            settings.limited_offer_enabled === false,
                        })
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold ${
                        settings.limited_offer_enabled !== false
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-zinc-500/15 text-zinc-400'
                      }`}
                    >
                      Limited Offer:{' '}
                      {settings.limited_offer_enabled !== false ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={resetDemoData}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-medium border border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                  </div>

                  {/* Full Store Backup & Portability */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Export &amp; Restore Store Backup (JSON)
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Save your custom menu items, uploaded photos, promos, delivery zones, and orders into one file before publishing or switching URLs, then restore anytime.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleExportFullBackup}
                        className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Store Backup (.json)</span>
                      </button>

                      <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl border border-zinc-900/15 dark:border-white/15 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-amber-500 cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5 text-amber-500" />
                        <span>Restore Backup (.json)</span>
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleImportFullBackup(file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Google Apps Script Web App Connection */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#141418] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-4">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                        Connect Your Google Sheet (Apps Script Web App)
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Open Extensions → Apps Script in your 5ive7even Control Sheet, paste the script below, deploy as a Web App executing as you, and paste the URL here.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={scriptUrlInput}
                        onChange={(e) => setScriptUrlInput(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="flex-1 min-h-[42px] px-3 rounded-xl text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-900/10 dark:border-white/10 text-zinc-950 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          updateSettings({apps_script_url: scriptUrlInput});
                          void syncFromAppsScript(scriptUrlInput);
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                        />
                        <span>{isSyncing ? 'Syncing...' : 'Save & Sync Sheet'}</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-zinc-500">Code.gs</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyScript()}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg text-xs font-semibold bg-zinc-900 dark:bg-zinc-800 text-white"
                        >
                          {copiedScript ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Apps Script</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 rounded-xl bg-zinc-950 text-zinc-300 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-56">
                        {APPS_SCRIPT_CODE_GS}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
