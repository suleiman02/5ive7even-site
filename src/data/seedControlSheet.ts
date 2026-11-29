import {
  CustomerRecord,
  DeliveryZone,
  ExpenseItem,
  MenuItem,
  OptionItem,
  OrderRecord,
  PromotionItem,
  ReviewItem,
  SiteSettings,
} from '../types/controlSheet';

export const SEED_MENU: MenuItem[] = [
  {
    id: 'M01',
    category: 'Combos',
    name: 'Small Combo',
    description: '250 g of crispy fries or sweet fried yam, served with a house dip',
    price: 2500,
    size: '250 g',
    nutrition: {calories: 680, weight_grams: 250},
    options: ['base', 'dip'],
    image_url: '/assets/images/fries_combo.jpg',
    recommended: false,
    available: true,
    sort_order: 1,
  },
  {
    id: 'M02',
    category: 'Combos',
    name: 'Medium Combo',
    description: '400 g of fries, sweet yam, or a mix of both, served with a dip',
    price: 3800,
    size: '400 g',
    nutrition: {calories: 1050, weight_grams: 400},
    options: ['base', 'dip'],
    image_url: '/assets/images/yam_combo.jpg',
    recommended: true,
    available: true,
    sort_order: 2,
  },
  {
    id: 'M03',
    category: 'Combos',
    name: 'Large Combo',
    description: '650 g sharing platter — fries, sweet yam, or both, with a dip',
    price: 5500,
    size: '650 g',
    nutrition: {calories: 1680, weight_grams: 650},
    options: ['base', 'dip'],
    image_url: '/assets/images/platter_combo.jpg',
    recommended: false,
    available: true,
    sort_order: 3,
  },
  {
    id: 'M04',
    category: 'Extras',
    name: 'Extra Dip Tub',
    description: '60 g extra tub of 7even Cream, Red, or Fire dip',
    price: 400,
    size: '60 g',
    nutrition: {calories: 190, weight_grams: 60},
    options: ['dip'],
    image_url: '',
    recommended: false,
    available: true,
    sort_order: 4,
  },
  {
    id: 'D01',
    category: 'Drinks',
    name: 'Small Fanta',
    description: 'Chilled orange Fanta (35 cl PET)',
    price: 400,
    size: '35 cl PET',
    nutrition: {calories: 150, weight_grams: 350},
    options: [],
    image_url: '/assets/images/drink_small_fanta.jpg',
    recommended: false,
    available: true,
    sort_order: 5,
  },
  {
    id: 'D02',
    category: 'Drinks',
    name: 'Small Coke',
    description: 'Chilled classic Coca-Cola (35 cl PET)',
    price: 400,
    size: '35 cl PET',
    nutrition: {calories: 147, weight_grams: 350},
    options: [],
    image_url: '/assets/images/drink_small_coke.jpg',
    recommended: true,
    available: true,
    sort_order: 6,
  },
  {
    id: 'D03',
    category: 'Drinks',
    name: 'Small Sprite',
    description: 'Chilled lemon-lime Sprite (35 cl PET)',
    price: 400,
    size: '35 cl PET',
    nutrition: {calories: 140, weight_grams: 350},
    options: [],
    image_url: '/assets/images/drink_small_sprite.jpg',
    recommended: false,
    available: true,
    sort_order: 7,
  },
  {
    id: 'D04',
    category: 'Drinks',
    name: 'Bottled Water',
    description: 'Chilled still table water (50 cl)',
    price: 250,
    size: '50 cl',
    nutrition: {calories: 0, weight_grams: 500},
    options: [],
    image_url: '/assets/images/drink_bottled_water.jpg',
    recommended: false,
    available: true,
    sort_order: 8,
  },
];

export const SEED_OPTIONS: OptionItem[] = [
  {
    id: 'O01',
    group: 'base',
    name: 'Fries',
    description: 'Crispy golden fries',
    extra_price: 0,
    available: true,
  },
  {
    id: 'O02',
    group: 'base',
    name: 'Yam',
    description: 'Fried yam with the sweet touch',
    extra_price: 0,
    available: true,
  },
  {
    id: 'O06',
    group: 'base',
    name: 'Fries & Yam Mix',
    description: 'Half crispy golden fries, half sweet fried yam (400 g & 650 g)',
    extra_price: 0,
    available: true,
  },
  {
    id: 'O03',
    group: 'dip',
    name: '7even Cream',
    description: 'Smooth, savory, and balanced house cream dip',
    extra_price: 0,
    available: true,
  },
  {
    id: 'O04',
    group: 'dip',
    name: '7even Red',
    description: 'Rich, tangy glaze with a gentle smoky warmth',
    extra_price: 0,
    available: true,
  },
  {
    id: 'O05',
    group: 'dip',
    name: '7even Fire',
    description: 'Bold signature spiced dip with a warm local kick',
    extra_price: 0,
    available: true,
  },
];

export const SEED_DELIVERY_ZONES: DeliveryZone[] = [
  {zone: 1, min_km: 0, max_km: 3, fee: 1000, label: 'Dakwa (Sunday Adewusi & nearby)'},
  {zone: 2, min_km: 3, max_km: 6, fee: 1400, label: 'Dakwa Market, Dei-Dei & Zuba'},
  {zone: 3, min_km: 6, max_km: 10, fee: 1800, label: 'Kubwa (Arab Rd, Phase 2 & F01)'},
  {zone: 4, min_km: 10, max_km: 14, fee: 2200, label: 'Kubwa PW, Byazhin & Dutse Alhaji'},
];

export const SEED_SETTINGS: SiteSettings = {
  business_name: '5ive7even',
  tagline: 'Crunch loud. Dip bold. Repeat.',
  whatsapp: '2347063251099',
  email: '5ive7even0@gmail.com',
  instagram: '5ive7even0',
  service_areas: 'Dakwa, Dei-Dei, Zuba, Kubwa & Dutse Alhaji',
  kitchen_lat: 9.1185203,
  kitchen_lng: 7.2415601,
  max_radius_km: 14,
  delivery_on: true,
  orders_open: true,
  discounts_enabled: true,
  loyalty_enabled: true,
  kitchen_queue_enabled: false,
  kitchen_load_status: 'Steady',
  kitchen_prep_minutes: 15,
  kitchen_queue_override: null,
  kitchen_status_note:
    'Frying hot to order — crispy fries & sweet yam batches moving smoothly.',
  kitchen_updated_at: 'Live',
  opening_hours: 'Mon – Sun · 8:00 AM – 8:00 PM',
  announcement_banner:
    'Fresh batches frying now · Order on site or confirm fast on WhatsApp',
  paystack_link: 'https://paystack.shop/pay/4p83s09t4h',
  target_delivery_minutes: '25 to 40',
  sheet_version: '1.0',
  apps_script_url: '',
  google_maps_api_key: '',
  limited_offer_enabled: true,
  limited_offer_title: 'Limited Time Offer · ₦500 Off Any Combo',
  limited_offer_subtitle:
    'Save ₦500 on 250 g, 400 g, or 650 g combos today — tap to apply code HARMATTAN.',
  limited_offer_code: 'HARMATTAN',
};

export const SEED_ORDERS: OrderRecord[] = [];

export const SEED_CUSTOMERS: CustomerRecord[] = [];

export const SEED_REVIEWS: ReviewItem[] = [
  {
    id: 'R01',
    date: '2026-11-24',
    name: 'Tunde A., Kubwa',
    rating: 5,
    comment: '7even Fire dip hits differently with crispy fries. Arrived piping hot in 30 minutes.',
    approved: true,
  },
  {
    id: 'R02',
    date: '2026-11-23',
    name: 'Amaka O., Dei-Dei',
    rating: 5,
    comment: '650 g Large Combo easily fed two of us. 7even Cream and 7even Red are both dialed in.',
    approved: true,
  },
  {
    id: 'R03',
    date: '2026-11-22',
    name: 'Sadiq B., Dakwa',
    rating: 5,
    comment: 'Sweet fried yam stays crisp even on delivery in Dakwa. Worth every naira.',
    approved: true,
  },
];

export const SEED_PROMOTIONS: PromotionItem[] = [
  {
    code: 'HARMATTAN',
    description: '₦500 off hot combos during Harmattan season',
    type: 'amount',
    value: 500,
    active: true,
    start_date: '2026-11-15',
    end_date: '2027-01-31',
    seasonal: true,
    season_label: 'Harmattan Season',
  },
  {
    code: 'FREEDIP',
    description: 'Free extra dip on launch week orders',
    type: 'free_item',
    value: 500,
    active: true,
    start_date: '2026-12-01',
    end_date: '2026-12-07',
    seasonal: true,
    season_label: 'Launch Week',
  },
  {
    code: 'DECEMBER15',
    description: '15% off Festive December platters',
    type: 'percent',
    value: 15,
    active: true,
    start_date: '2026-12-01',
    end_date: '2026-12-31',
    seasonal: true,
    season_label: 'Festive Season',
  },
  {
    code: 'REFER',
    description: 'Referral reward, one free dip',
    type: 'free_item',
    value: 500,
    active: true,
    start_date: '',
    end_date: '',
    seasonal: false,
  },
];

export const SEED_EXPENSES: ExpenseItem[] = [
  {
    id: 'E01',
    date: '2026-11-25',
    item: 'Frozen fries 2.5 kg',
    category: 'Ingredients',
    amount: 0,
    note: 'Fill in the real price',
  },
];

export const APPS_SCRIPT_CODE_GS = `/**
 * 5ive7even Control Sheet — Google Apps Script Web App
 * Matches tabs: Menu, Options, Delivery Zones, Settings, Orders, Customers, Reviews, Promotions, Expenses
 * Deploy: Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
 */

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = {
    menu: readSheetObjects_(ss.getSheetByName('Menu')),
    options: readSheetObjects_(ss.getSheetByName('Options')),
    deliveryZones: readSheetObjects_(ss.getSheetByName('Delivery Zones')),
    settings: readSettingsObject_(ss.getSheetByName('Settings')),
    reviews: readSheetObjects_(ss.getSheetByName('Reviews')),
    promotions: readSheetObjects_(ss.getSheetByName('Promotions'))
  };
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: payload }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var body = JSON.parse(e.postData.contents || '{}');
  var action = body.action;

  if (action === 'create_order') {
    var o = body.order;
    var ordersSheet = ss.getSheetByName('Orders');
    ordersSheet.appendRow([
      o.order_id, o.date_time, o.customer_name, o.phone, o.items,
      o.subtotal, o.delivery_fee, o.total, o.address, o.latitude,
      o.longitude, o.map_link, o.notes, o.payment_status,
      o.payment_reference, o.order_status, o.rider || '', o.delivered_at || ''
    ]);
    upsertCustomer_(ss.getSheetByName('Customers'), o);
    return jsonOk_({ order_id: o.order_id });
  }

  if (action === 'submit_review') {
    var r = body.review;
    var revSheet = ss.getSheetByName('Reviews');
    revSheet.appendRow([r.id, r.date, r.name, r.rating, r.comment, false]);
    return jsonOk_({ id: r.id });
  }

  return jsonOk_({ message: 'Unknown action' });
}

function readSheetObjects_(sheet) {
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headers = values[0];
  return values.slice(1).filter(function(row) {
    return row.join('') !== '';
  }).map(function(row) {
    var obj = {};
    headers.forEach(function(h, idx) {
      obj[String(h).trim()] = row[idx];
    });
    return obj;
  });
}

function readSettingsObject_(sheet) {
  var rows = readSheetObjects_(sheet);
  var out = {};
  rows.forEach(function(r) {
    if (r.key) out[String(r.key).trim()] = r.value;
  });
  return out;
}

function upsertCustomer_(sheet, order) {
  if (!sheet) return;
  var rows = sheet.getDataRange().getValues();
  var today = String(order.date_time || '').slice(0, 10);
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(order.phone)) {
      sheet.getRange(i + 1, 2).setValue(order.customer_name);
      sheet.getRange(i + 1, 6).setValue(today);
      return;
    }
  }
  var nextRow = rows.length + 1;
  sheet.appendRow([
    order.phone,
    order.customer_name,
    today,
    '=COUNTIF(Orders!D:D,A' + nextRow + ')',
    '=SUMIF(Orders!D:D,A' + nextRow + ',Orders!H:H)',
    today
  ]);
}

function jsonOk_(data) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
