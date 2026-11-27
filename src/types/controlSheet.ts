export type OrderStatus =
  | 'New'
  | 'Confirmed'
  | 'Cooking'
  | 'Out for delivery'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Pending' | 'Paid' | 'Refunded';

export type PromoType = 'percent' | 'amount' | 'free_item';

export type ExpenseCategory =
  | 'Ingredients'
  | 'Oil and gas'
  | 'Packaging'
  | 'Delivery'
  | 'Marketing'
  | 'Equipment'
  | 'Other';

export interface MenuNutrition {
  calories: number;
  weight_grams: number;
}

export interface MenuItem {
  id: string;
  category: string;
  name: string;
  description: string;
  price: number;
  size: string;
  nutrition?: MenuNutrition;
  options: string[]; // e.g. ['base', 'dip']
  image_url: string;
  recommended: boolean;
  available: boolean;
  sort_order: number;
}

export interface OptionItem {
  id: string;
  group: 'base' | 'dip' | string;
  name: string;
  description: string;
  extra_price: number;
  available: boolean;
}

export interface DeliveryZone {
  zone: number;
  min_km: number;
  max_km: number;
  fee: number;
  label: string;
}

export type KitchenLoadStatus = 'Quiet' | 'Steady' | 'Busy' | 'Rush';

export interface SiteSettings {
  business_name: string;
  tagline: string;
  whatsapp: string;
  email: string;
  instagram: string;
  service_areas: string;
  kitchen_lat: number;
  kitchen_lng: number;
  max_radius_km: number;
  delivery_on: boolean;
  orders_open: boolean;
  discounts_enabled: boolean;
  loyalty_enabled: boolean;
  kitchen_queue_enabled: boolean;
  kitchen_load_status: KitchenLoadStatus;
  kitchen_prep_minutes: number;
  kitchen_queue_override: number | null;
  kitchen_status_note: string;
  kitchen_updated_at: string;
  opening_hours: string;
  announcement_banner: string;
  paystack_link: string;
  target_delivery_minutes: string;
  sheet_version: string;
  apps_script_url: string;
  google_maps_api_key?: string;
  limited_offer_enabled?: boolean;
  limited_offer_title?: string;
  limited_offer_subtitle?: string;
  limited_offer_code?: string;
}

export type CardBrand = 'Visa' | 'Mastercard' | 'Verve' | 'Amex' | 'Card';

export interface SavedCardRecord {
  id: string;
  userId: string;
  brand: CardBrand;
  last4: string;
  expiryMonth: string;
  expiryYear: string;
  cardholderName: string;
  isDefault: boolean;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  photoURL: string;
  defaultAddress: string;
}

export interface OrderRecord {
  order_id: string;
  userId?: string;
  userEmail?: string;
  date_time: string;
  customer_name: string;
  phone: string;
  items: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  address: string;
  latitude: number;
  longitude: number;
  map_link: string;
  notes: string;
  payment_status: PaymentStatus;
  payment_reference: string;
  payment_method_label?: string;
  order_status: OrderStatus;
  rider: string;
  delivered_at: string;
  cart_snapshot?: CartItem[];
  allergy_confirmed?: boolean;
  health_notes?: string;
  loyalty_awarded?: boolean;
  prep_started_at?: number;
}

export interface CustomerRecord {
  phone: string;
  name: string;
  first_order: string;
  total_orders: number;
  total_spent: number;
  last_order: string;
  loyalty_points?: number;
  loyalty_stamps?: number;
}

export interface ReviewItem {
  id: string;
  date: string;
  name: string;
  rating: number;
  comment: string;
  approved: boolean;
}

export interface PromotionItem {
  code: string;
  description: string;
  type: PromoType;
  value: number;
  active: boolean;
  start_date: string;
  end_date: string;
  seasonal?: boolean;
  season_label?: string;
}

export interface ExpenseItem {
  id: string;
  date: string;
  item: string;
  category: ExpenseCategory;
  amount: number;
  note: string;
}

export interface PairedDrink {
  menuId: string;
  name: string;
  size: string;
  price: number;
  image_url?: string;
}

export interface CartItem {
  cartId: string;
  menuId: string;
  category?: string;
  name: string;
  size: string;
  baseOption?: OptionItem;
  dipOption?: OptionItem;
  pairedDrink?: PairedDrink;
  healthPrefs?: string[];
  healthNote?: string;
  unitPrice: number;
  qty: number;
  image_url: string;
}

export interface DeliveryPin {
  lat: number;
  lng: number;
  address: string;
  distanceKm: number;
  zone: DeliveryZone | null;
  withinRadius: boolean;
  durationText?: string;
}
