import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {
  CartItem,
  CustomerRecord,
  DeliveryPin,
  DeliveryZone,
  ExpenseItem,
  MenuItem,
  OptionItem,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  PromotionItem,
  ReviewItem,
  SiteSettings,
} from '../types/controlSheet';
import {
  SEED_CUSTOMERS,
  SEED_DELIVERY_ZONES,
  SEED_EXPENSES,
  SEED_MENU,
  SEED_OPTIONS,
  SEED_ORDERS,
  SEED_PROMOTIONS,
  SEED_REVIEWS,
  SEED_SETTINGS,
} from '../data/seedControlSheet';
import {
  buildGoogleMapsSearchLink,
  formatOrderTimestamp,
  haversineKm,
  resolveDeliveryZone,
  todayIsoDate,
} from '../utils/geo';
import {useAuth} from './AuthContext';

export const LOYALTY_REWARD_POINTS = 500;
export const LOYALTY_STAMP_GOAL = 7;
export const LOYALTY_REWARD_VALUE = 1000;

export interface LoyaltySummary {
  phone: string;
  name: string;
  points: number;
  stamps: number;
  pendingOrders: number;
  tier: 'Starter' | 'Regular' | '7even VIP';
  rewardAvailable: boolean;
  ordersCount: number;
  totalSpent: number;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  menu: MenuItem[];
  options: OptionItem[];
  deliveryZones: DeliveryZone[];
  settings: SiteSettings;
  orders: OrderRecord[];
  customers: CustomerRecord[];
  reviews: ReviewItem[];
  promotions: PromotionItem[];
  expenses: ExpenseItem[];
  cart: CartItem[];
  appliedPromo: PromotionItem | null;
  activeCustomerPhone: string;
  redeemLoyalty: boolean;
  deliveryPin: DeliveryPin;
  locationConfirmed: boolean;
  theme: 'dark' | 'light';
  isSyncing: boolean;
  toasts: ToastMessage[];
  toggleTheme: () => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  setActiveCustomerPhone: (phone: string) => void;
  setRedeemLoyalty: (val: boolean) => void;
  getCustomerLoyalty: (phone: string) => LoyaltySummary;
  addToCart: (item: Omit<CartItem, 'cartId'>) => void;
  attachDrinkToCartItem: (cartId: string, drink: MenuItem) => void;
  detachDrinkFromCartItem: (cartId: string) => void;
  reorderFromOrder: (order: OrderRecord) => void;
  updateCartQty: (cartId: string, qty: number) => void;
  removeFromCart: (cartId: string) => void;
  clearCart: () => void;
  applyPromoCode: (rawCode: string) => {ok: boolean; message: string};
  removePromoCode: () => void;
  setDeliveryPinCoords: (
    lat: number,
    lng: number,
    address?: string,
    durationText?: string
  ) => DeliveryPin;
  confirmDeliveryLocation: () => void;
  placeOrder: (input: {
    customer_name: string;
    phone: string;
    userEmail?: string;
    address: string;
    notes: string;
    health_notes?: string;
    allergy_confirmed?: boolean;
    payment_reference: string;
    payment_status: PaymentStatus;
    payment_method_label?: string;
  }) => OrderRecord;
  submitReview: (input: {name: string; rating: number; comment: string}) => ReviewItem;
  // Admin / Control Sheet mutations
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPayment: (
    orderId: string,
    status: PaymentStatus,
    ref?: string,
    paymentMethodLabel?: string
  ) => void;
  updateOrderRider: (orderId: string, rider: string) => void;
  saveMenuItem: (item: MenuItem) => void;
  deleteMenuItem: (id: string) => void;
  saveOptionItem: (item: OptionItem) => void;
  saveDeliveryZone: (zone: DeliveryZone) => void;
  savePromotion: (promo: PromotionItem) => void;
  deletePromotion: (code: string) => void;
  toggleReviewApproval: (id: string, approved: boolean) => void;
  addExpense: (exp: Omit<ExpenseItem, 'id'>) => void;
  deleteExpense: (id: string) => void;
  updateSettings: (next: Partial<SiteSettings>) => void;
  syncFromAppsScript: (urlOverride?: string) => Promise<boolean>;
  exportStoreBackup: () => string;
  importStoreBackup: (jsonText: string) => boolean;
  resetDemoData: () => void;
}

const STORAGE_KEY = '5ive7even_control_sheet_v2';

interface PersistedData {
  menu: MenuItem[];
  options: OptionItem[];
  deliveryZones: DeliveryZone[];
  settings: SiteSettings;
  orders: OrderRecord[];
  customers: CustomerRecord[];
  reviews: ReviewItem[];
  promotions: PromotionItem[];
  expenses: ExpenseItem[];
  cart: CartItem[];
  activeCustomerPhone: string;
  theme: 'dark' | 'light';
}

function loadPersistedState(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      const cleanOrders = (parsed.orders ?? SEED_ORDERS).filter(
        (o) => o.customer_name !== 'Sample Customer' && o.phone !== '08012345678'
      );
      const cleanCustomers = (parsed.customers ?? SEED_CUSTOMERS).filter(
        (c) => c.name !== 'Sample Customer' && c.phone !== '08012345678'
      );
      const cleanReviews = (parsed.reviews ?? SEED_REVIEWS)
        .filter((r) => r.name !== 'Sample Customer')
        .map((r) =>
          r.id === 'R01' && r.comment.includes('yaji oil')
            ? {
                ...r,
                comment:
                  '7even Fire dip hits differently with crispy fries. Arrived piping hot in 32 minutes.',
              }
            : r
        );
      const cleanOptions = (parsed.options ?? SEED_OPTIONS).map((opt) => {
        const seedMatch = SEED_OPTIONS.find((s) => s.id === opt.id);
        if (
          seedMatch &&
          (opt.description.includes('Mayonnaise') ||
            opt.description.includes('Ketchup') ||
            opt.description.includes('Yaji with garlic oil'))
        ) {
          return {...opt, description: seedMatch.description};
        }
        return opt;
      });
      if (!cleanOptions.some((o) => o.id === 'O06')) {
        const mixSeed = SEED_OPTIONS.find((s) => s.id === 'O06');
        if (mixSeed) {
          const yamIdx = cleanOptions.findIndex((o) => o.id === 'O02');
          if (yamIdx >= 0) {
            cleanOptions.splice(yamIdx + 1, 0, mixSeed);
          } else {
            cleanOptions.push(mixSeed);
          }
        }
      }

      const rawMenu = parsed.menu ?? SEED_MENU;
      const migratedMenu = rawMenu.map((m) => {
        const seedMatch = SEED_MENU.find((s) => s.id === m.id);
        let next = m;
        if (
          seedMatch &&
          seedMatch.image_url &&
          (!next.image_url || next.image_url.startsWith('/src/assets/images/drink_'))
        ) {
          next = {...next, image_url: seedMatch.image_url};
        }
        if (!next.nutrition && seedMatch?.nutrition) {
          next = {...next, nutrition: seedMatch.nutrition};
        }
        if (next.id === 'M02' && next.description === 'One pick, fries or yam, with a dip') {
          next = {
            ...next,
            description: 'Fries, sweet yam, or a mix of both, with a dip',
          };
        }
        if (next.id === 'M03') {
          const hasBase = next.options.includes('base');
          next = {
            ...next,
            options: hasBase ? next.options : ['base', ...next.options],
            description:
              next.description === 'Fries and yam together, with a dip'
                ? 'Generous portion — fries, sweet yam, or a mix of both, with a dip'
                : next.description,
          };
        }
        return next;
      });
      SEED_MENU.forEach((seedItem) => {
        if (!migratedMenu.some((m) => m.id === seedItem.id)) {
          migratedMenu.push(seedItem);
        }
      });

      const migratedCart = (parsed.cart ?? []).map((c) => {
        const menuSeed = SEED_MENU.find((s) => s.id === c.menuId);
        const drinkSeed = c.pairedDrink
          ? SEED_MENU.find((s) => s.id === c.pairedDrink?.menuId)
          : undefined;
        return {
          ...c,
          image_url:
            menuSeed &&
            menuSeed.image_url &&
            (!c.image_url || c.image_url.startsWith('/src/assets/images/drink_'))
              ? menuSeed.image_url
              : c.image_url,
          pairedDrink: c.pairedDrink
            ? {
                ...c.pairedDrink,
                image_url:
                  drinkSeed && drinkSeed.image_url
                    ? drinkSeed.image_url
                    : c.pairedDrink.image_url,
              }
            : undefined,
        };
      });

      const mergedSettings = {...SEED_SETTINGS, ...(parsed.settings ?? {})};
      if (!mergedSettings.paystack_link?.trim()) {
        mergedSettings.paystack_link = SEED_SETTINGS.paystack_link;
      }
      if (mergedSettings.tagline === 'Hot, fresh and signature') {
        mergedSettings.tagline = SEED_SETTINGS.tagline;
      }
      if (
        !mergedSettings.announcement_banner &&
        !localStorage.getItem('5ive7even_ann_migrated_v1')
      ) {
        mergedSettings.announcement_banner = SEED_SETTINGS.announcement_banner;
        localStorage.setItem('5ive7even_ann_migrated_v1', '1');
      }
      if (!localStorage.getItem('5ive7even_kitchen_dakwa_v1')) {
        if (
          Math.abs((mergedSettings.kitchen_lat ?? 0) - 9.15) < 0.005 &&
          Math.abs((mergedSettings.kitchen_lng ?? 0) - 7.33) < 0.005
        ) {
          mergedSettings.kitchen_lat = SEED_SETTINGS.kitchen_lat;
          mergedSettings.kitchen_lng = SEED_SETTINGS.kitchen_lng;
        }
        if (mergedSettings.service_areas === 'Kubwa, Gwarinpa, Dakwa and nearby') {
          mergedSettings.service_areas = SEED_SETTINGS.service_areas;
        }
        localStorage.setItem('5ive7even_kitchen_dakwa_v1', '1');
      }

      let finalMenu = migratedMenu;
      let finalOptions = cleanOptions;
      let finalZones = parsed.deliveryZones ?? SEED_DELIVERY_ZONES;
      let finalPromotions = parsed.promotions ?? SEED_PROMOTIONS;
      let finalReviews = cleanReviews.length > 0 ? cleanReviews : SEED_REVIEWS;

      if (!localStorage.getItem('5ive7even_v3_grams_zones_migrated')) {
        finalMenu = migratedMenu.map((m) => {
          const seedMatch = SEED_MENU.find((s) => s.id === m.id);
          if (!seedMatch) return m;
          if (
            (m.id === 'M01' && (m.price === 3500 || m.size.includes('About'))) ||
            (m.id === 'M02' && (m.price === 5000 || m.size.includes('About'))) ||
            (m.id === 'M03' && (m.price === 7000 || m.size.includes('About'))) ||
            (m.id === 'M04' && (m.price === 500 || m.size === '1 tub'))
          ) {
            return {
              ...m,
              price: seedMatch.price,
              size: seedMatch.size,
              description: seedMatch.description,
            };
          }
          return m;
        });

        finalOptions = cleanOptions.map((opt) => {
          const seedMatch = SEED_OPTIONS.find((s) => s.id === opt.id);
          return opt.id === 'O06' && seedMatch
            ? {...opt, description: seedMatch.description}
            : opt;
        });

        finalZones = SEED_DELIVERY_ZONES;
        mergedSettings.max_radius_km = SEED_SETTINGS.max_radius_km;
        mergedSettings.service_areas = SEED_SETTINGS.service_areas;
        mergedSettings.kitchen_queue_enabled = false;
        mergedSettings.target_delivery_minutes = SEED_SETTINGS.target_delivery_minutes;
        if (mergedSettings.limited_offer_enabled === undefined) {
          mergedSettings.limited_offer_enabled = SEED_SETTINGS.limited_offer_enabled;
        }
        if (!mergedSettings.limited_offer_title) {
          mergedSettings.limited_offer_title = SEED_SETTINGS.limited_offer_title;
        }
        if (!mergedSettings.limited_offer_subtitle) {
          mergedSettings.limited_offer_subtitle = SEED_SETTINGS.limited_offer_subtitle;
        }
        if (!mergedSettings.limited_offer_code) {
          mergedSettings.limited_offer_code = SEED_SETTINGS.limited_offer_code;
        }

        finalPromotions = finalPromotions.map((p) => {
          const seedPromo = SEED_PROMOTIONS.find((sp) => sp.code === p.code);
          if (p.code === 'HARMATTAN' && seedPromo && p.value === 1000) {
            return {...p, value: seedPromo.value, description: seedPromo.description};
          }
          return p;
        });

        finalReviews = finalReviews.map((r) => {
          const seedRev = SEED_REVIEWS.find((sr) => sr.id === r.id);
          if (
            seedRev &&
            (r.name.includes('Gwarinpa') ||
              r.name.includes('Bwari') ||
              r.comment.includes('Bwari'))
          ) {
            return seedRev;
          }
          return r;
        });

        localStorage.setItem('5ive7even_v3_grams_zones_migrated', '1');
      }

      if (!localStorage.getItem('5ive7even_v4_drinks_migrated')) {
        finalMenu = finalMenu.map((m) => {
          const seedMatch = SEED_MENU.find((s) => s.id === m.id);
          if (!seedMatch) return m;
          if (
            ((m.id === 'D01' || m.id === 'D02' || m.id === 'D03') && m.price === 500) ||
            (m.id === 'D04' && m.price === 300)
          ) {
            return {
              ...m,
              price: seedMatch.price,
              size: seedMatch.size,
              description: seedMatch.description,
            };
          }
          return m;
        });
        localStorage.setItem('5ive7even_v4_drinks_migrated', '1');
      }

      return {
        menu: finalMenu,
        options: finalOptions,
        deliveryZones: finalZones,
        settings: mergedSettings,
        orders: cleanOrders,
        customers: cleanCustomers,
        reviews: finalReviews,
        promotions: finalPromotions,
        expenses: parsed.expenses ?? SEED_EXPENSES,
        cart: migratedCart,
        activeCustomerPhone: parsed.activeCustomerPhone ?? '',
        theme: parsed.theme ?? 'dark',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    menu: SEED_MENU,
    options: SEED_OPTIONS,
    deliveryZones: SEED_DELIVERY_ZONES,
    settings: SEED_SETTINGS,
    orders: SEED_ORDERS,
    customers: SEED_CUSTOMERS,
    reviews: SEED_REVIEWS,
    promotions: SEED_PROMOTIONS,
    expenses: SEED_EXPENSES,
    cart: [],
    activeCustomerPhone: '',
    theme: 'dark',
  };
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({children}: {children: React.ReactNode}) {
  const {
    user,
    remoteOrders,
    storefrontBanner,
    isFirebaseAdmin,
    createCloudOrder,
    updateCloudOrderPayment,
    updateCloudOrderStatus,
    saveStorefrontBannerConfig,
  } = useAuth();
  const initial = useMemo(() => loadPersistedState(), []);

  const [menu, setMenu] = useState<MenuItem[]>(initial.menu);
  const [options, setOptions] = useState<OptionItem[]>(initial.options);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>(initial.deliveryZones);
  const [settings, setSettings] = useState<SiteSettings>(initial.settings);
  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(initial.orders);
  const [customers, setCustomers] = useState<CustomerRecord[]>(initial.customers);
  const [reviews, setReviews] = useState<ReviewItem[]>(initial.reviews);
  const [promotions, setPromotions] = useState<PromotionItem[]>(initial.promotions);
  const [expenses, setExpenses] = useState<ExpenseItem[]>(initial.expenses);
  const [cart, setCart] = useState<CartItem[]>(initial.cart);
  const [appliedPromo, setAppliedPromo] = useState<PromotionItem | null>(null);
  const [activeCustomerPhone, setActiveCustomerPhone] = useState<string>(
    initial.activeCustomerPhone
  );
  const [redeemLoyalty, setRedeemLoyalty] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(initial.theme);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const orders = useMemo(() => {
    if (!user || !user.emailVerified) return localOrders;
    const byId = new Map<string, OrderRecord>();
    remoteOrders.forEach((ro) => byId.set(ro.order_id, ro));
    localOrders.forEach((lo) => {
      if (!byId.has(lo.order_id)) {
        if (!lo.userId || lo.userId === user.uid || isFirebaseAdmin) {
          byId.set(lo.order_id, lo);
        }
      } else {
        const remote = byId.get(lo.order_id)!;
        if (
          (lo.cart_snapshot && !remote.cart_snapshot) ||
          (lo.prep_started_at && !remote.prep_started_at)
        ) {
          byId.set(lo.order_id, {
            ...remote,
            cart_snapshot: remote.cart_snapshot ?? lo.cart_snapshot,
            prep_started_at: remote.prep_started_at ?? lo.prep_started_at,
          });
        }
      }
    });
    return Array.from(byId.values()).sort((a, b) =>
      b.date_time.localeCompare(a.date_time)
    );
  }, [user, remoteOrders, localOrders, isFirebaseAdmin]);

  useEffect(() => {
    if (!storefrontBanner) return;
    setSettings((prev) => ({
      ...prev,
      limited_offer_enabled: storefrontBanner.limited_offer_enabled,
      limited_offer_title:
        storefrontBanner.limited_offer_title || prev.limited_offer_title,
      limited_offer_subtitle:
        storefrontBanner.limited_offer_subtitle || prev.limited_offer_subtitle,
      limited_offer_code:
        storefrontBanner.limited_offer_code || prev.limited_offer_code,
      ...(storefrontBanner.paystack_link
        ? {paystack_link: storefrontBanner.paystack_link}
        : {}),
    }));
  }, [storefrontBanner]);

  const [locationConfirmed, setLocationConfirmed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('5ive7even_loc_confirmed') === '1';
    } catch {
      return false;
    }
  });

  const [deliveryPin, setDeliveryPin] = useState<DeliveryPin>(() => {
    const dist = 0;
    const {zone, withinRadius} = resolveDeliveryZone(
      dist,
      initial.deliveryZones,
      initial.settings.max_radius_km
    );
    return {
      lat: initial.settings.kitchen_lat,
      lng: initial.settings.kitchen_lng,
      address: 'Sunday Adewusi Housing Estate, Dakwa',
      distanceKm: dist,
      zone,
      withinRadius,
    };
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    try {
      const payload: PersistedData = {
        menu,
        options,
        deliveryZones,
        settings,
        orders: localOrders,
        customers,
        reviews,
        promotions,
        expenses,
        cart,
        activeCustomerPhone,
        theme,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [
    menu,
    options,
    deliveryZones,
    settings,
    localOrders,
    customers,
    reviews,
    promotions,
    expenses,
    cart,
    activeCustomerPhone,
    theme,
  ]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, {id, text, tone}]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 3400);
    },
    [dismissToast]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const getCustomerLoyalty = useCallback(
    (rawPhone: string): LoyaltySummary => {
      const clean = rawPhone.trim();
      const record = customers.find((c) => c.phone === clean);
      const points = record?.loyalty_points ?? 0;
      const stamps = record?.loyalty_stamps ?? 0;
      const pendingOrders = clean
        ? orders.filter(
            (o) =>
              o.phone === clean &&
              o.order_status !== 'Delivered' &&
              o.order_status !== 'Cancelled' &&
              !o.loyalty_awarded
          ).length
        : 0;
      const ordersCount = record?.total_orders ?? 0;
      const totalSpent = record?.total_spent ?? 0;
      const tier: LoyaltySummary['tier'] =
        ordersCount >= 10 || totalSpent >= 60000
          ? '7even VIP'
          : ordersCount >= 3 || totalSpent >= 15000
            ? 'Regular'
            : 'Starter';
      return {
        phone: clean,
        name: record?.name ?? '',
        points,
        stamps,
        pendingOrders,
        tier,
        rewardAvailable:
          settings.loyalty_enabled &&
          (points >= LOYALTY_REWARD_POINTS || stamps >= LOYALTY_STAMP_GOAL),
        ordersCount,
        totalSpent,
      };
    },
    [customers, orders, settings.loyalty_enabled]
  );

  const confirmDeliveryLocation = useCallback(() => {
    setLocationConfirmed(true);
    try {
      sessionStorage.setItem('5ive7even_loc_confirmed', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const setDeliveryPinCoords = useCallback(
    (lat: number, lng: number, address?: string, durationText?: string): DeliveryPin => {
      const distanceKm = haversineKm(
        settings.kitchen_lat,
        settings.kitchen_lng,
        lat,
        lng
      );
      const {zone, withinRadius} = resolveDeliveryZone(
        distanceKm,
        deliveryZones,
        settings.max_radius_km
      );
      const next: DeliveryPin = {
        lat,
        lng,
        address: address ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        distanceKm,
        zone,
        withinRadius,
        durationText,
      };
      setDeliveryPin(next);
      // Only confirm location automatically when pin updates inside the active delivery radius
      if (durationText === undefined) {
        setLocationConfirmed(withinRadius);
        try {
          if (withinRadius) {
            sessionStorage.setItem('5ive7even_loc_confirmed', '1');
          } else {
            sessionStorage.removeItem('5ive7even_loc_confirmed');
          }
        } catch {
          // ignore storage errors
        }
      }
      return next;
    },
    [settings.kitchen_lat, settings.kitchen_lng, settings.max_radius_km, deliveryZones]
  );

  const addToCart = useCallback(
    (item: Omit<CartItem, 'cartId'>) => {
      const isDrink =
        item.category === 'Drinks' ||
        menu.find((m) => m.id === item.menuId)?.category === 'Drinks';

      let toastMsg = `${item.name} added to your bag`;

      setCart((prev) => {
        // If adding a drink and there's a food order in the bag without a paired drink yet,
        // unify them into ONE single bag order so it doesn't show 2 separate orders.
        if (isDrink) {
          const foodTargetIdx = prev.findIndex((c) => {
            const cIsDrink =
              c.category === 'Drinks' ||
              menu.find((m) => m.id === c.menuId)?.category === 'Drinks';
            return !cIsDrink && !c.pairedDrink;
          });
          if (foodTargetIdx > -1) {
            const clone = [...prev];
            const target = clone[foodTargetIdx];
            clone[foodTargetIdx] = {
              ...target,
              pairedDrink: {
                menuId: item.menuId,
                name: item.name,
                size: item.size,
                price: item.unitPrice,
                image_url: item.image_url,
              },
            };
            toastMsg = `${item.name} paired with ${target.name}`;
            return clone;
          }
        }

        // If adding a food order without a pairedDrink while a standalone drink is in the bag,
        // absorb the standalone drink into this food order to keep 1 unified order in the bag.
        let nextItem = item;
        let nextPrev = prev;
        if (!isDrink && !item.pairedDrink) {
          const standaloneDrinkIdx = prev.findIndex((c) => {
            const cIsDrink =
              c.category === 'Drinks' ||
              menu.find((m) => m.id === c.menuId)?.category === 'Drinks';
            return cIsDrink;
          });
          if (standaloneDrinkIdx > -1) {
            const d = prev[standaloneDrinkIdx];
            nextItem = {
              ...item,
              pairedDrink: {
                menuId: d.menuId,
                name: d.name,
                size: d.size,
                price: d.unitPrice,
                image_url: d.image_url,
              },
            };
            nextPrev =
              d.qty <= 1
                ? prev.filter((_, i) => i !== standaloneDrinkIdx)
                : prev.map((c, i) =>
                    i === standaloneDrinkIdx ? {...c, qty: c.qty - 1} : c
                  );
            toastMsg = `${item.name} + ${d.name} added as 1 order`;
          }
        }

        const healthSig = `${(nextItem.healthPrefs ?? []).slice().sort().join(',')}::${(nextItem.healthNote ?? '').trim().toLowerCase()}`;
        const drinkSig = nextItem.pairedDrink?.menuId ?? '';
        const signature = `${nextItem.menuId}::${nextItem.baseOption?.id ?? ''}::${nextItem.dipOption?.id ?? ''}::${drinkSig}::${healthSig}`;

        const idx = nextPrev.findIndex((c) => {
          const cHealthSig = `${(c.healthPrefs ?? []).slice().sort().join(',')}::${(c.healthNote ?? '').trim().toLowerCase()}`;
          const cDrinkSig = c.pairedDrink?.menuId ?? '';
          return (
            `${c.menuId}::${c.baseOption?.id ?? ''}::${c.dipOption?.id ?? ''}::${cDrinkSig}::${cHealthSig}` ===
            signature
          );
        });
        if (idx > -1) {
          const clone = [...nextPrev];
          clone[idx] = {...clone[idx], qty: clone[idx].qty + nextItem.qty};
          return clone;
        }
        return [...nextPrev, {...nextItem, cartId: `${signature}::${Date.now()}`}];
      });
      pushToast(toastMsg, 'success');
    },
    [menu, pushToast]
  );

  const attachDrinkToCartItem = useCallback(
    (cartId: string, drink: MenuItem) => {
      setCart((prev) =>
        prev.map((c) =>
          c.cartId === cartId
            ? {
                ...c,
                pairedDrink: {
                  menuId: drink.id,
                  name: drink.name,
                  size: drink.size,
                  price: drink.price,
                  image_url: drink.image_url,
                },
              }
            : c
        )
      );
      pushToast(`${drink.name} paired with your order`, 'success');
    },
    [pushToast]
  );

  const detachDrinkFromCartItem = useCallback((cartId: string) => {
    setCart((prev) =>
      prev.map((c) =>
        c.cartId === cartId ? {...c, pairedDrink: undefined} : c
      )
    );
  }, []);

  const reorderFromOrder = useCallback(
    (order: OrderRecord) => {
      if (order.cart_snapshot && order.cart_snapshot.length > 0) {
        order.cart_snapshot.forEach((snap) => {
          addToCart({
            menuId: snap.menuId,
            category: snap.category,
            name: snap.name,
            size: snap.size,
            baseOption: snap.baseOption,
            dipOption: snap.dipOption,
            pairedDrink: snap.pairedDrink,
            healthPrefs: snap.healthPrefs,
            healthNote: snap.healthNote,
            unitPrice: snap.unitPrice,
            qty: snap.qty,
            image_url: snap.image_url,
          });
        });
        return;
      }

      // Fallback parse from itemized text lines ("1 x Medium Combo (Yam, 7even Fire)")
      const lines = order.items.split('\n').filter(Boolean);
      let addedAny = false;
      lines.forEach((line) => {
        const match = line.match(/^(\d+)\s*x\s*([^(]+?)(?:\s*\(([^)]+)\))?$/i);
        if (!match) return;
        const qty = Math.max(1, parseInt(match[1], 10));
        const itemName = match[2].trim();
        const optParts = (match[3] ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const menuItem = menu.find(
          (m) => m.name.toLowerCase() === itemName.toLowerCase()
        );
        if (!menuItem) return;
        const baseOption = options.find(
          (o) =>
            o.group === 'base' &&
            optParts.some((p) => p.toLowerCase() === o.name.toLowerCase())
        );
        const dipOption = options.find(
          (o) =>
            o.group === 'dip' &&
            optParts.some((p) => p.toLowerCase() === o.name.toLowerCase())
        );
        const unitPrice =
          menuItem.price +
          (baseOption?.extra_price ?? 0) +
          (dipOption?.extra_price ?? 0);
        addToCart({
          menuId: menuItem.id,
          name: menuItem.name,
          size: menuItem.size,
          baseOption,
          dipOption,
          unitPrice,
          qty,
          image_url: menuItem.image_url,
        });
        addedAny = true;
      });
      if (!addedAny) {
        pushToast('Items from that order are no longer on the menu.', 'info');
      }
    },
    [menu, options, addToCart, pushToast]
  );

  const updateCartQty = useCallback((cartId: string, qty: number) => {
    setCart((prev) =>
      qty <= 0
        ? prev.filter((c) => c.cartId !== cartId)
        : prev.map((c) => (c.cartId === cartId ? {...c, qty} : c))
    );
  }, []);

  const removeFromCart = useCallback((cartId: string) => {
    setCart((prev) => prev.filter((c) => c.cartId !== cartId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedPromo(null);
    setRedeemLoyalty(false);
  }, []);

  const applyPromoCode = useCallback(
    (rawCode: string) => {
      if (!settings.discounts_enabled) {
        return {ok: false, message: 'Discount codes are currently disabled.'};
      }
      const code = rawCode.trim().toUpperCase();
      if (!code) return {ok: false, message: 'Enter a discount code first.'};
      const found = promotions.find((p) => p.code.toUpperCase() === code);
      if (!found || !found.active) {
        return {ok: false, message: 'Code not recognized or inactive.'};
      }
      const today = todayIsoDate();
      if (found.start_date && today < found.start_date) {
        return {
          ok: false,
          message: `${found.code} opens on ${found.start_date}.`,
        };
      }
      if (found.end_date && today > found.end_date) {
        return {ok: false, message: `${found.code} has expired.`};
      }
      setAppliedPromo(found);
      return {ok: true, message: `${found.code} applied: ${found.description}`};
    },
    [promotions, settings.discounts_enabled]
  );

  const removePromoCode = useCallback(() => {
    setAppliedPromo(null);
  }, []);

  const isSafeExternalHttpsUrl = (rawUrl: string): boolean => {
    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol !== 'https:') return false;
      const host = u.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const postToAppsScript = useCallback(
    async (action: string, payload: Record<string, unknown>) => {
      if (!settings.apps_script_url || !isSafeExternalHttpsUrl(settings.apps_script_url)) {
        return;
      }
      try {
        await fetch(settings.apps_script_url, {
          method: 'POST',
          mode: 'no-cors',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({action, ...payload}),
        });
      } catch {
        // Non-blocking background sync
      }
    },
    [settings.apps_script_url]
  );

  const placeOrder = useCallback(
    (input: {
      customer_name: string;
      phone: string;
      userEmail?: string;
      address: string;
      notes: string;
      health_notes?: string;
      allergy_confirmed?: boolean;
      payment_reference: string;
      payment_status: PaymentStatus;
      payment_method_label?: string;
    }): OrderRecord => {
      const cleanPhone = input.phone.trim();
      const subtotalRaw = cart.reduce(
        (sum, c) => sum + c.unitPrice * c.qty + (c.pairedDrink?.price ?? 0),
        0
      );
      let discount = 0;
      if (appliedPromo && settings.discounts_enabled) {
        if (appliedPromo.type === 'percent') {
          discount = Math.round((subtotalRaw * appliedPromo.value) / 100);
        } else {
          discount = Math.min(subtotalRaw, appliedPromo.value);
        }
      }

      const loyaltyStatus = getCustomerLoyalty(cleanPhone);
      const canRedeemLoyalty =
        settings.loyalty_enabled &&
        redeemLoyalty &&
        loyaltyStatus.rewardAvailable &&
        subtotalRaw - discount > 0;
      const loyaltyDiscount = canRedeemLoyalty
        ? Math.min(subtotalRaw - discount, LOYALTY_REWARD_VALUE)
        : 0;

      const subtotal = Math.max(0, subtotalRaw - discount - loyaltyDiscount);
      const deliveryFee = settings.delivery_on ? deliveryPin.zone?.fee ?? 0 : 0;
      const total = subtotal + deliveryFee;

      const nextNum = String(orders.length + 1).padStart(3, '0');
      const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
      const orderId = `57-${nextNum}-${suffix}`;
      const itemsText = cart
        .map((c) => {
          const picks = [
            c.baseOption?.name,
            c.dipOption?.name,
            c.pairedDrink ? `+ ${c.pairedDrink.name}` : '',
          ]
            .filter(Boolean)
            .join(', ');
          const healthParts = [
            ...(c.healthPrefs ?? []),
            c.healthNote?.trim() ?? '',
          ].filter(Boolean);
          const healthTag =
            healthParts.length > 0 ? ` [${healthParts.join(', ')}]` : '';
          return `${c.qty} x ${c.name}${picks ? ` (${picks})` : ''}${healthTag}`;
        })
        .join('\n');

      const nowStr = formatOrderTimestamp();
      const cleanHealthNotes = (input.health_notes ?? '').trim();
      const cleanInputEmail = input.userEmail?.trim();
      const newOrder: OrderRecord = {
        order_id: orderId,
        userId: user?.uid,
        userEmail: user?.email ?? (cleanInputEmail || undefined),
        date_time: nowStr,
        customer_name: input.customer_name.trim(),
        phone: cleanPhone,
        items: itemsText,
        subtotal,
        delivery_fee: deliveryFee,
        total,
        address: input.address.trim(),
        latitude: Number(deliveryPin.lat.toFixed(4)),
        longitude: Number(deliveryPin.lng.toFixed(4)),
        map_link: buildGoogleMapsSearchLink(deliveryPin.lat, deliveryPin.lng),
        notes: [
          input.notes.trim(),
          cleanHealthNotes ? `Health/Allergy: ${cleanHealthNotes}` : '',
          appliedPromo && settings.discounts_enabled
            ? `Promo: ${appliedPromo.code}`
            : '',
          canRedeemLoyalty ? `Loyalty Reward: -₦${loyaltyDiscount}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        payment_status: input.payment_status,
        payment_reference: input.payment_reference.trim(),
        payment_method_label: input.payment_method_label,
        order_status: 'New',
        rider: '',
        delivered_at: '',
        cart_snapshot: [...cart],
        allergy_confirmed: input.allergy_confirmed ?? true,
        health_notes: cleanHealthNotes,
        loyalty_awarded: false,
      };

      setLocalOrders((prev) => [newOrder, ...prev]);
      if (user && user.emailVerified) {
        void createCloudOrder(newOrder);
      }

      // Upsert Customer record (Tab 6) — points & stamps accrue when order is Delivered
      const today = todayIsoDate();
      const redeemedByStamps =
        canRedeemLoyalty && loyaltyStatus.stamps >= LOYALTY_STAMP_GOAL;
      const redeemedByPoints = canRedeemLoyalty && !redeemedByStamps;

      setCustomers((prev) => {
        const existingIdx = prev.findIndex((c) => c.phone === newOrder.phone);
        if (existingIdx > -1) {
          const clone = [...prev];
          const curr = clone[existingIdx];
          clone[existingIdx] = {
            ...curr,
            name: newOrder.customer_name,
            total_orders: curr.total_orders + 1,
            total_spent: curr.total_spent + newOrder.total,
            last_order: today,
            loyalty_points: redeemedByPoints
              ? Math.max(0, (curr.loyalty_points ?? 0) - LOYALTY_REWARD_POINTS)
              : curr.loyalty_points ?? 0,
            loyalty_stamps: redeemedByStamps
              ? Math.max(0, (curr.loyalty_stamps ?? 0) - LOYALTY_STAMP_GOAL)
              : curr.loyalty_stamps ?? 0,
          };
          return clone;
        }
        return [
          {
            phone: newOrder.phone,
            name: newOrder.customer_name,
            first_order: today,
            total_orders: 1,
            total_spent: newOrder.total,
            last_order: today,
            loyalty_points: 0,
            loyalty_stamps: 0,
          },
          ...prev,
        ];
      });

      setActiveCustomerPhone(cleanPhone);
      void postToAppsScript('create_order', {order: newOrder});
      setCart([]);
      setAppliedPromo(null);
      setRedeemLoyalty(false);
      pushToast(
        `Order ${orderId} placed — loyalty stamp & points unlock on delivery`,
        'success'
      );
      return newOrder;
    },
    [
      cart,
      appliedPromo,
      redeemLoyalty,
      getCustomerLoyalty,
      settings.delivery_on,
      settings.discounts_enabled,
      settings.loyalty_enabled,
      deliveryPin,
      orders.length,
      user,
      createCloudOrder,
      postToAppsScript,
      pushToast,
    ]
  );

  const submitReview = useCallback(
    (input: {name: string; rating: number; comment: string}): ReviewItem => {
      const nextNum = String(reviews.length + 1).padStart(2, '0');
      const newReview: ReviewItem = {
        id: `R${nextNum}`,
        date: todayIsoDate(),
        name: input.name.trim(),
        rating: input.rating,
        comment: input.comment.trim(),
        approved: false,
      };
      setReviews((prev) => [newReview, ...prev]);
      void postToAppsScript('submit_review', {review: newReview});
      pushToast('Review submitted — pending owner approval', 'info');
      return newReview;
    },
    [reviews.length, postToAppsScript, pushToast]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderStatus) => {
      const targetOrder = orders.find((o) => o.order_id === orderId);
      const shouldAwardLoyalty =
        status === 'Delivered' &&
        targetOrder &&
        !targetOrder.loyalty_awarded &&
        settings.loyalty_enabled;
      const deliveredStamp =
        status === 'Delivered' ? formatOrderTimestamp() : targetOrder?.delivered_at ?? '';
      const nextPrepStartedAt =
        status === 'Confirmed'
          ? Date.now()
          : status === 'Cooking'
            ? targetOrder?.order_status === 'Confirmed' && targetOrder.prep_started_at
              ? targetOrder.prep_started_at
              : Date.now()
            : targetOrder?.prep_started_at;

      setLocalOrders((prev) =>
        prev.map((o) =>
          o.order_id === orderId
            ? {
                ...o,
                order_status: status,
                delivered_at: deliveredStamp,
                loyalty_awarded: shouldAwardLoyalty ? true : o.loyalty_awarded,
                ...(nextPrepStartedAt !== undefined
                  ? {prep_started_at: nextPrepStartedAt}
                  : {}),
              }
            : o
        )
      );

      if (isFirebaseAdmin) {
        void updateCloudOrderStatus(orderId, {
          order_status: status,
          delivered_at: deliveredStamp,
        });
      }

      if (shouldAwardLoyalty && targetOrder) {
        const earnedPoints = Math.max(
          50,
          Math.floor(targetOrder.total / 1000) * 50
        );
        const today = todayIsoDate();
        setCustomers((prev) => {
          const existingIdx = prev.findIndex((c) => c.phone === targetOrder.phone);
          if (existingIdx > -1) {
            const clone = [...prev];
            const curr = clone[existingIdx];
            clone[existingIdx] = {
              ...curr,
              loyalty_points: (curr.loyalty_points ?? 0) + earnedPoints,
              loyalty_stamps: (curr.loyalty_stamps ?? 0) + 1,
              last_order: today,
            };
            return clone;
          }
          return [
            {
              phone: targetOrder.phone,
              name: targetOrder.customer_name,
              first_order: today,
              total_orders: 1,
              total_spent: targetOrder.total,
              last_order: today,
              loyalty_points: earnedPoints,
              loyalty_stamps: 1,
            },
            ...prev,
          ];
        });
        pushToast(
          `Order ${orderId} delivered — +1 loyalty stamp & +${earnedPoints} pts credited!`,
          'success'
        );
      } else {
        pushToast(`Order ${orderId} updated to ${status}`, 'info');
      }
    },
    [orders, settings.loyalty_enabled, isFirebaseAdmin, updateCloudOrderStatus, pushToast]
  );

  const updateOrderPayment = useCallback(
    (
      orderId: string,
      status: PaymentStatus,
      ref?: string,
      paymentMethodLabel?: string
    ) => {
      const existing = orders.find((o) => o.order_id === orderId);
      const nextRef = ref !== undefined ? ref : existing?.payment_reference ?? '';
      setLocalOrders((prev) =>
        prev.map((o) =>
          o.order_id === orderId
            ? {
                ...o,
                payment_status: status,
                payment_reference: nextRef,
                ...(paymentMethodLabel !== undefined
                  ? {payment_method_label: paymentMethodLabel}
                  : {}),
              }
            : o
        )
      );
      if (user && user.emailVerified) {
        void updateCloudOrderPayment(orderId, status, nextRef, paymentMethodLabel);
      }
      pushToast(`Payment marked ${status}`, 'success');
    },
    [orders, user, updateCloudOrderPayment, pushToast]
  );

  const updateOrderRider = useCallback(
    (orderId: string, rider: string) => {
      setLocalOrders((prev) =>
        prev.map((o) => (o.order_id === orderId ? {...o, rider} : o))
      );
      if (isFirebaseAdmin) {
        void updateCloudOrderStatus(orderId, {rider});
      }
    },
    [isFirebaseAdmin, updateCloudOrderStatus]
  );

  const saveMenuItem = useCallback(
    (item: MenuItem) => {
      setMenu((prev) => {
        const exists = prev.some((m) => m.id === item.id);
        return exists
          ? prev.map((m) => (m.id === item.id ? item : m))
          : [...prev, item];
      });
      pushToast(`${item.name} saved`, 'success');
    },
    [pushToast]
  );

  const deleteMenuItem = useCallback(
    (id: string) => {
      setMenu((prev) => prev.filter((m) => m.id !== id));
      pushToast('Menu item removed', 'info');
    },
    [pushToast]
  );

  const saveOptionItem = useCallback(
    (item: OptionItem) => {
      setOptions((prev) =>
        prev.some((o) => o.id === item.id)
          ? prev.map((o) => (o.id === item.id ? item : o))
          : [...prev, item]
      );
      pushToast(`${item.name} updated`, 'success');
    },
    [pushToast]
  );

  const saveDeliveryZone = useCallback(
    (zone: DeliveryZone) => {
      setDeliveryZones((prev) =>
        prev.some((z) => z.zone === zone.zone)
          ? prev.map((z) => (z.zone === zone.zone ? zone : z))
          : [...prev, zone]
      );
      pushToast(`Zone ${zone.zone} updated`, 'success');
    },
    [pushToast]
  );

  const savePromotion = useCallback(
    (promo: PromotionItem) => {
      const normalized = {...promo, code: promo.code.trim().toUpperCase()};
      setPromotions((prev) =>
        prev.some((p) => p.code === normalized.code)
          ? prev.map((p) => (p.code === normalized.code ? normalized : p))
          : [normalized, ...prev]
      );
      pushToast(`Promo ${normalized.code} saved`, 'success');
    },
    [pushToast]
  );

  const deletePromotion = useCallback(
    (code: string) => {
      setPromotions((prev) => prev.filter((p) => p.code !== code));
      pushToast(`Promo ${code} removed`, 'info');
    },
    [pushToast]
  );

  const toggleReviewApproval = useCallback(
    (id: string, approved: boolean) => {
      setReviews((prev) =>
        prev.map((r) => (r.id === id ? {...r, approved} : r))
      );
      pushToast(approved ? 'Review approved for public site' : 'Review hidden', 'info');
    },
    [pushToast]
  );

  const addExpense = useCallback(
    (exp: Omit<ExpenseItem, 'id'>) => {
      const nextNum = String(expenses.length + 1).padStart(2, '0');
      setExpenses((prev) => [{...exp, id: `E${nextNum}`}, ...prev]);
      pushToast('Expense logged', 'success');
    },
    [expenses.length, pushToast]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      pushToast('Expense deleted', 'info');
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    (next: Partial<SiteSettings>) => {
      const touchesKitchen =
        'kitchen_queue_enabled' in next ||
        'kitchen_load_status' in next ||
        'kitchen_prep_minutes' in next ||
        'kitchen_queue_override' in next ||
        'kitchen_status_note' in next;

      const touchesOffer =
        'limited_offer_enabled' in next ||
        'limited_offer_title' in next ||
        'limited_offer_subtitle' in next ||
        'limited_offer_code' in next ||
        'paystack_link' in next;

      const stamp = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      setSettings((prev) => {
        const merged = {
          ...prev,
          ...next,
          ...(touchesKitchen && !('kitchen_updated_at' in next)
            ? {kitchen_updated_at: `Updated ${stamp}`}
            : {}),
        };
        if (touchesOffer && isFirebaseAdmin) {
          void saveStorefrontBannerConfig({
            limited_offer_enabled: merged.limited_offer_enabled !== false,
            limited_offer_title:
              merged.limited_offer_title ??
              SEED_SETTINGS.limited_offer_title ??
              '',
            limited_offer_subtitle:
              merged.limited_offer_subtitle ??
              SEED_SETTINGS.limited_offer_subtitle ??
              '',
            limited_offer_code:
              merged.limited_offer_code ??
              SEED_SETTINGS.limited_offer_code ??
              '',
            paystack_link: merged.paystack_link ?? '',
          });
        }
        return merged;
      });
      pushToast('Settings saved', 'success');
    },
    [isFirebaseAdmin, saveStorefrontBannerConfig, pushToast]
  );

  const syncFromAppsScript = useCallback(
    async (urlOverride?: string): Promise<boolean> => {
      const targetUrl = (urlOverride ?? settings.apps_script_url).trim();
      if (!targetUrl) {
        pushToast('Paste your deployed Apps Script Web App URL first', 'error');
        return false;
      }
      if (!isSafeExternalHttpsUrl(targetUrl)) {
        pushToast('Apps Script URL must be a valid public https:// URL', 'error');
        return false;
      }
      setIsSyncing(true);
      try {
        const res = await fetch(targetUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          ok?: boolean;
          data?: {
            menu?: Record<string, unknown>[];
            options?: Record<string, unknown>[];
            deliveryZones?: Record<string, unknown>[];
            settings?: Record<string, unknown>;
            reviews?: Record<string, unknown>[];
            promotions?: Record<string, unknown>[];
          };
        };
        if (!json.ok || !json.data) throw new Error('Invalid sheet payload');

        if (Array.isArray(json.data.menu) && json.data.menu.length > 0) {
          setMenu(
            json.data.menu.map((row, idx) => {
              const id = String(row.id || `M0${idx + 1}`);
              const seedMatch = SEED_MENU.find((s) => s.id === id);
              const parsedCalories =
                row.calories !== undefined && row.calories !== ''
                  ? Number(row.calories)
                  : seedMatch?.nutrition?.calories;
              const parsedWeight =
                row.weight_grams !== undefined && row.weight_grams !== ''
                  ? Number(row.weight_grams)
                  : seedMatch?.nutrition?.weight_grams;
              const nutrition =
                typeof parsedCalories === 'number' &&
                Number.isFinite(parsedCalories) &&
                typeof parsedWeight === 'number' &&
                Number.isFinite(parsedWeight)
                  ? {calories: parsedCalories, weight_grams: parsedWeight}
                  : seedMatch?.nutrition;
              return {
                id,
                category: String(row.category || 'Combos'),
                name: String(row.name || ''),
                description: String(row.description || ''),
                price: Number(row.price || 0),
                size: String(row.size || ''),
                ...(nutrition ? {nutrition} : {}),
                options: String(row.options || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                image_url: String(row.image_url || ''),
                recommended: String(row.recommended).toUpperCase() === 'TRUE' || row.recommended === true,
                available: String(row.available).toUpperCase() !== 'FALSE' && row.available !== false,
                sort_order: Number(row.sort_order || idx + 1),
              };
            })
          );
        }

        if (Array.isArray(json.data.options) && json.data.options.length > 0) {
          setOptions(
            json.data.options.map((row, idx) => ({
              id: String(row.id || `O0${idx + 1}`),
              group: String(row.group || 'dip'),
              name: String(row.name || ''),
              description: String(row.description || ''),
              extra_price: Number(row.extra_price || 0),
              available: String(row.available).toUpperCase() !== 'FALSE' && row.available !== false,
            }))
          );
        }

        if (Array.isArray(json.data.deliveryZones) && json.data.deliveryZones.length > 0) {
          setDeliveryZones(
            json.data.deliveryZones.map((row, idx) => ({
              zone: Number(row.zone || idx + 1),
              min_km: Number(row.min_km || 0),
              max_km: Number(row.max_km || 3),
              fee: Number(row.fee || 1000),
              label: String(row.label || ''),
            }))
          );
        }

        if (json.data.settings) {
          const s = json.data.settings;
          setSettings((prev) => ({
            ...prev,
            business_name: String(s.business_name ?? prev.business_name),
            tagline: String(s.tagline ?? prev.tagline),
            whatsapp: String(s.whatsapp ?? prev.whatsapp),
            email: String(s.email ?? prev.email),
            instagram: String(s.instagram ?? prev.instagram),
            service_areas: String(s.service_areas ?? prev.service_areas),
            kitchen_lat: s.kitchen_lat ? Number(s.kitchen_lat) : prev.kitchen_lat,
            kitchen_lng: s.kitchen_lng ? Number(s.kitchen_lng) : prev.kitchen_lng,
            max_radius_km: s.max_radius_km ? Number(s.max_radius_km) : prev.max_radius_km,
            delivery_on:
              s.delivery_on !== undefined
                ? String(s.delivery_on).toUpperCase() === 'TRUE' || s.delivery_on === true
                : prev.delivery_on,
            orders_open:
              s.orders_open !== undefined
                ? String(s.orders_open).toUpperCase() === 'TRUE' || s.orders_open === true
                : prev.orders_open,
            opening_hours: String(s.opening_hours ?? prev.opening_hours),
            announcement_banner: String(s.announcement_banner ?? prev.announcement_banner),
            paystack_link: String(s.paystack_link ?? prev.paystack_link),
            target_delivery_minutes: String(
              s.target_delivery_minutes ?? prev.target_delivery_minutes
            ),
            sheet_version: String(s.sheet_version ?? prev.sheet_version),
            apps_script_url: targetUrl,
          }));
        }

        if (Array.isArray(json.data.reviews) && json.data.reviews.length > 0) {
          setReviews(
            json.data.reviews
              .filter((row) => String(row.name || '') !== 'Sample Customer')
              .map((row, idx) => ({
                id: String(row.id || `R0${idx + 1}`),
                date: String(row.date || todayIsoDate()),
                name: String(row.name || 'Customer'),
                rating: Number(row.rating || 5),
                comment: String(row.comment || ''),
                approved: String(row.approved).toUpperCase() === 'TRUE' || row.approved === true,
              }))
          );
        }

        if (Array.isArray(json.data.promotions) && json.data.promotions.length > 0) {
          setPromotions(
            json.data.promotions.map((row) => ({
              code: String(row.code || '').toUpperCase(),
              description: String(row.description || ''),
              type: String(row.type || 'free_item') as PromotionItem['type'],
              value: Number(row.value || 0),
              active: String(row.active).toUpperCase() === 'TRUE' || row.active === true,
              start_date: String(row.start_date || ''),
              end_date: String(row.end_date || ''),
            }))
          );
        }

        pushToast('Synced live data from Google Sheet', 'success');
        return true;
      } catch (err) {
        pushToast(
          `Sync failed: ${err instanceof Error ? err.message : 'Check Web App access'}`,
          'error'
        );
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [settings.apps_script_url, pushToast]
  );

  const exportStoreBackup = useCallback((): string => {
    const payload: PersistedData = {
      menu,
      options,
      deliveryZones,
      settings,
      orders,
      customers,
      reviews,
      promotions,
      expenses,
      cart,
      activeCustomerPhone,
      theme,
    };
    return JSON.stringify(payload, null, 2);
  }, [
    menu,
    options,
    deliveryZones,
    settings,
    orders,
    customers,
    reviews,
    promotions,
    expenses,
    cart,
    activeCustomerPhone,
    theme,
  ]);

  const importStoreBackup = useCallback(
    (jsonText: string): boolean => {
      try {
        if (jsonText.length > 2_000_000) {
          throw new Error('Backup file is too large');
        }
        const parsed = JSON.parse(jsonText, (key, value) =>
          key === '__proto__' || key === 'constructor' || key === 'prototype'
            ? undefined
            : value
        ) as Partial<PersistedData>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Invalid backup format');
        }
        if (Array.isArray(parsed.menu) && parsed.menu.length > 0) {
          setMenu(
            parsed.menu.slice(0, 100).map((m) => {
              const seedMatch = SEED_MENU.find((s) => s.id === m.id);
              const safeImg =
                typeof m.image_url === 'string' &&
                !/^(javascript|vbscript):/i.test(m.image_url.trim())
                  ? m.image_url
                  : seedMatch?.image_url ?? '';
              const nextItem = {...m, image_url: safeImg};
              if (nextItem.nutrition) return nextItem;
              return seedMatch?.nutrition
                ? {...nextItem, nutrition: seedMatch.nutrition}
                : nextItem;
            })
          );
        }
        if (Array.isArray(parsed.options) && parsed.options.length > 0)
          setOptions(parsed.options.slice(0, 100));
        if (Array.isArray(parsed.deliveryZones) && parsed.deliveryZones.length > 0)
          setDeliveryZones(parsed.deliveryZones.slice(0, 20));
        if (parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)) {
          const safeSettings = {...SEED_SETTINGS, ...parsed.settings};
          if (
            safeSettings.paystack_link &&
            !/^https:\/\//i.test(safeSettings.paystack_link.trim())
          ) {
            safeSettings.paystack_link = '';
          }
          if (
            safeSettings.apps_script_url &&
            !isSafeExternalHttpsUrl(safeSettings.apps_script_url)
          ) {
            safeSettings.apps_script_url = '';
          }
          setSettings(safeSettings);
        }
        if (Array.isArray(parsed.orders)) setLocalOrders(parsed.orders.slice(0, 500));
        if (Array.isArray(parsed.customers)) setCustomers(parsed.customers.slice(0, 1000));
        if (Array.isArray(parsed.reviews)) setReviews(parsed.reviews.slice(0, 500));
        if (Array.isArray(parsed.promotions)) setPromotions(parsed.promotions.slice(0, 100));
        if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses.slice(0, 500));
        pushToast('Store backup restored successfully', 'success');
        return true;
      } catch {
        pushToast('Could not import backup — invalid JSON file.', 'error');
        return false;
      }
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    setMenu(SEED_MENU);
    setOptions(SEED_OPTIONS);
    setDeliveryZones(SEED_DELIVERY_ZONES);
    setSettings(SEED_SETTINGS);
    setLocalOrders(SEED_ORDERS);
    setCustomers(SEED_CUSTOMERS);
    setReviews(SEED_REVIEWS);
    setPromotions(SEED_PROMOTIONS);
    setExpenses(SEED_EXPENSES);
    setCart([]);
    setAppliedPromo(null);
    setActiveCustomerPhone('');
    setRedeemLoyalty(false);
    pushToast('Reset to clean 5ive7even defaults', 'info');
  }, [pushToast]);

  return (
    <StoreContext.Provider
      value={{
        menu,
        options,
        deliveryZones,
        settings,
        orders,
        customers,
        reviews,
        promotions,
        expenses,
        cart,
        appliedPromo,
        activeCustomerPhone,
        redeemLoyalty,
        deliveryPin,
        locationConfirmed,
        theme,
        isSyncing,
        toasts,
        toggleTheme,
        pushToast,
        dismissToast,
        setActiveCustomerPhone,
        setRedeemLoyalty,
        getCustomerLoyalty,
        addToCart,
        attachDrinkToCartItem,
        detachDrinkFromCartItem,
        reorderFromOrder,
        updateCartQty,
        removeFromCart,
        clearCart,
        applyPromoCode,
        removePromoCode,
        setDeliveryPinCoords,
        confirmDeliveryLocation,
        placeOrder,
        submitReview,
        updateOrderStatus,
        updateOrderPayment,
        updateOrderRider,
        saveMenuItem,
        deleteMenuItem,
        saveOptionItem,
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
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
