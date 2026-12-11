import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import {
  CHIBOKI_PRODUCTS,
  CartItem,
  CategoryRecord,
  CheckoutFormConfig,
  DEFAULT_CATEGORIES,
  DEFAULT_CHECKOUT_FORM_CONFIG,
  INITIAL_ORDERS,
  OrderCustomer,
  OrderRecord,
  Product,
} from '../data/products';
import { db, handleFirestoreError, OperationType } from '../firebase';

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object') return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function formatViNow(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

export function sortOrdersAlphabetical(orders: OrderRecord[]): OrderRecord[] {
  return [...orders].sort((a, b) => {
    const cmp = a.customer.fullName
      .trim()
      .localeCompare(b.customer.fullName.trim(), 'vi', { sensitivity: 'base' });
    if (cmp !== 0) return cmp;
    return a.customer.phone.localeCompare(b.customer.phone, 'vi');
  });
}

function formatTimestamp(ts: unknown, fallbackText?: string): string {
  if (typeof fallbackText === 'string' && fallbackText.trim()) return fallbackText;
  if (ts instanceof Timestamp) {
    const d = ts.toDate();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
  }
  return formatViNow();
}

function recalculateProductTotals(product: Product): Product {
  const totalStock = product.variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0);
  let nextStatus: Product['status'] = product.status;
  if (product.variants.length > 0) {
    if (totalStock <= 0) nextStatus = 'Hết hàng';
    else if (product.status === 'Hết hàng') nextStatus = 'Hoạt động';
  }
  const positivePrices = product.variants.map((v) => v.price).filter((p) => p > 0);
  const priceMin =
    positivePrices.length > 0 ? Math.min(...positivePrices) : Math.max(0, product.priceMin);
  const priceMax =
    positivePrices.length > 0 ? Math.max(...positivePrices) : Math.max(0, product.priceMax);

  return {
    ...product,
    stock: product.variants.length > 0 ? totalStock : Math.max(0, product.stock),
    priceMin,
    priceMax,
    status: nextStatus,
  };
}

function sanitizeSafeId(val: unknown, fallback: string, maxLen = 64): string {
  const cleaned = sanitizeString(val, maxLen).replace(/[^a-zA-Z0-9_-]/g, '-');
  return cleaned || fallback;
}

function buildCategoryPayload(cat: CategoryRecord): Record<string, unknown> {
  const safeId = sanitizeSafeId(cat.id, `cat-${Date.now()}`, 50);
  const payload: Record<string, unknown> = {
    id: safeId,
    name: sanitizeString(cat.name, 100) || 'Danh mục mới',
    label: sanitizeString(cat.label, 64) || 'MỚI',
    active: Boolean(cat.active),
  };
  const desc = sanitizeString(cat.description, 300);
  if (desc) {
    payload.description = desc;
  }
  return {
    ...stripUndefinedDeep(payload),
    updatedAt: serverTimestamp(),
  };
}

function normalizePaymentMethodForRule(pm: unknown): 'zalo' | 'vietqr' | 'cod' {
  if (pm === 'cod') return 'cod';
  if (pm === 'vietqr' || pm === 'bank') return 'vietqr';
  return 'zalo';
}

function safeNonNegNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function buildProductPayload(product: Product, lastOrderCode?: string): Record<string, unknown> {
  const normalized = recalculateProductTotals(product);
  const safeId = sanitizeSafeId(normalized.id, `sp-${Date.now()}`, 64);
  const rawStatus = String(normalized.status || '');
  const safeStatus: 'Hoạt động' | 'Hết hàng' | 'Ẩn' =
    rawStatus === 'Hết hàng'
      ? 'Hết hàng'
      : rawStatus === 'Ẩn' || rawStatus === 'Ngừng bán'
      ? 'Ẩn'
      : 'Hoạt động';

  const cleanGallery = (Array.isArray(normalized.galleryImages) ? normalized.galleryImages : [])
    .slice(0, 20)
    .map((s) => sanitizeString(s, 250000))
    .filter(Boolean);

  const cleanVariants = (Array.isArray(normalized.variants) ? normalized.variants : [])
    .slice(0, 80)
    .map((v) => {
      const cleaned = stripUndefinedDeep({ ...v });
      if (typeof cleaned.image === 'string') {
        const imgStr = sanitizeString(cleaned.image, 250000);
        if (imgStr) cleaned.image = imgStr;
        else delete cleaned.image;
      }
      return cleaned;
    });

  const clean: Record<string, unknown> = {
    id: safeId,
    code: sanitizeString(normalized.code, 32) || safeId.slice(0, 32),
    slug: sanitizeString(normalized.slug, 140) || safeId,
    name: sanitizeString(normalized.name, 160) || 'Sản phẩm Squishy',
    category: sanitizeString(normalized.category, 50) || 'chiboki',
    categoryLabel: sanitizeString(normalized.categoryLabel, 64) || 'CHIBOKI',
    scent: sanitizeString(normalized.scent, 160),
    material: sanitizeString(normalized.material, 160),
    reboundSeconds: sanitizeString(normalized.reboundSeconds, 120),
    softnessRating: Math.max(0, Math.min(10, safeNonNegNumber(normalized.softnessRating, 9))),
    dimensions: sanitizeString(normalized.dimensions, 120),
    priceMin: safeNonNegNumber(normalized.priceMin, 0),
    priceMax: safeNonNegNumber(normalized.priceMax, 0),
    stock: Math.min(1000000, Math.floor(safeNonNegNumber(normalized.stock, 0))),
    status: safeStatus,
    image: sanitizeString(normalized.image, 250000) || '/assets/products/sp1_img_0.jpg',
    galleryImages: cleanGallery,
    description: sanitizeString(normalized.description, 2000),
    careNote: sanitizeString(normalized.careNote, 500),
    variants: cleanVariants,
  };

  const featuredTag = sanitizeString(normalized.featuredTag, 64);
  if (featuredTag) {
    clean.featuredTag = featuredTag;
  }
  const attributeName = sanitizeString(normalized.attributeName, 64);
  if (attributeName) {
    clean.attributeName = attributeName;
  }
  if (Array.isArray(normalized.groups)) {
    clean.groups = normalized.groups.slice(0, 20).map((g) => stripUndefinedDeep(g));
  }
  if (lastOrderCode) {
    const safeOrderCode = sanitizeSafeId(lastOrderCode, '', 40);
    if (safeOrderCode) {
      clean.lastOrderCode = safeOrderCode;
    }
  }

  return {
    ...stripUndefinedDeep(clean),
    updatedAt: serverTimestamp(),
  };
}

function buildCustomerPayload(c: OrderCustomer): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    fullName: sanitizeString(c.fullName, 120),
    phone: sanitizeString(c.phone, 40),
    address: sanitizeString(c.address, 250),
    city: sanitizeString(c.city, 120),
    note: sanitizeString(c.note, 400),
  };
  if (c.extraFields && typeof c.extraFields === 'object') {
    const cleanExtra: Record<string, string> = {};
    for (const [k, v] of Object.entries(c.extraFields).slice(0, 15)) {
      const ck = sanitizeString(k, 80);
      if (ck) cleanExtra[ck] = sanitizeString(v, 400);
    }
    if (Object.keys(cleanExtra).length > 0) {
      payload.extraFields = cleanExtra;
    }
  }
  return payload;
}

function sanitizeItems(items: CartItem[]): CartItem[] {
  return items.slice(0, 50).map((it) =>
    stripUndefinedDeep({
      cartKey: sanitizeString(it.cartKey, 160) || `${it.productId}__${it.variantId}`,
      productId: sanitizeString(it.productId, 80),
      name: sanitizeString(it.name, 160),
      image: sanitizeString(it.image, 120000) || '/assets/products/sp1_img_0.jpg',
      variantId: sanitizeString(it.variantId, 80),
      variantLabel: sanitizeString(it.variantLabel, 120) || 'Tiêu chuẩn',
      unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      quantity: Math.max(1, Math.min(999, Math.floor(Number(it.quantity) || 1))),
    })
  );
}

function mapDocToOrder(data: Record<string, unknown>): OrderRecord {
  const rawCust = (data.customer || {}) as Record<string, unknown>;
  return {
    orderCode: String(data.orderCode || ''),
    createdAt: formatTimestamp(data.createdAt, data.createdAtText as string | undefined),
    updatedAt:
      typeof data.updatedAtText === 'string' && data.updatedAtText
        ? data.updatedAtText
        : undefined,
    status: (data.status as OrderRecord['status']) || 'Đang chuẩn bị hàng',
    paymentMethod: (data.paymentMethod as OrderRecord['paymentMethod']) || 'zalo',
    shippingMethod:
      typeof data.shippingMethod === 'string' && data.shippingMethod
        ? data.shippingMethod
        : undefined,
    items: Array.isArray(data.items) ? (data.items as CartItem[]) : [],
    subtotal: Number(data.subtotal) || 0,
    discount: Number(data.discount) || 0,
    shippingFee: Number(data.shippingFee) || 0,
    total: Number(data.total) || 0,
    customer: {
      fullName: String(rawCust.fullName || ''),
      phone: String(rawCust.phone || ''),
      address: String(rawCust.address || ''),
      city: String(rawCust.city || ''),
      note: typeof rawCust.note === 'string' ? rawCust.note : undefined,
      extraFields:
        rawCust.extraFields && typeof rawCust.extraFields === 'object'
          ? (rawCust.extraFields as Record<string, string>)
          : undefined,
    },
  };
}

function mapTrackingDocToOrder(data: Record<string, unknown>): OrderRecord {
  return {
    orderCode: String(data.orderCode || ''),
    createdAt: formatTimestamp(data.createdAt, data.createdAtText as string | undefined),
    status: (data.status as OrderRecord['status']) || 'Đang chuẩn bị hàng',
    paymentMethod: (data.paymentMethod as OrderRecord['paymentMethod']) || 'zalo',
    shippingMethod:
      typeof data.shippingMethod === 'string' && data.shippingMethod
        ? data.shippingMethod
        : undefined,
    items: Array.isArray(data.items) ? (data.items as CartItem[]) : [],
    subtotal: Number(data.subtotal) || 0,
    discount: Number(data.discount) || 0,
    shippingFee: Number(data.shippingFee) || 0,
    total: Number(data.total) || 0,
    customer: {
      fullName: String(data.customerName || ''),
      phone: '',
      address: '',
      city: String(data.customerCity || ''),
    },
  };
}

function computeInventoryDelta(
  sourceProducts: Product[],
  itemsToRestore: CartItem[],
  itemsToDeduct: CartItem[]
): { ok: true; updatedProducts: Product[]; allProducts: Product[] } | { ok: false; error: string } {
  const nextProducts: Product[] = sourceProducts.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({ ...v })),
  }));
  const touchedIds = new Set<string>();

  for (const item of itemsToRestore) {
    const prod = nextProducts.find((p) => p.id === item.productId);
    if (!prod) continue;
    touchedIds.add(prod.id);
    const variant = prod.variants.find((v) => v.id === item.variantId);
    if (variant) {
      variant.stock = Math.max(0, variant.stock) + item.quantity;
    } else {
      prod.stock = Math.max(0, prod.stock) + item.quantity;
    }
  }

  const deductMap = new Map<
    string,
    { productId: string; variantId: string; qty: number }
  >();
  for (const item of itemsToDeduct) {
    const key = `${item.productId}__${item.variantId}`;
    const existing = deductMap.get(key);
    if (existing) existing.qty += item.quantity;
    else deductMap.set(key, { productId: item.productId, variantId: item.variantId, qty: item.quantity });
  }

  for (const req of deductMap.values()) {
    const prod = nextProducts.find((p) => p.id === req.productId);
    if (!prod) continue;
    touchedIds.add(prod.id);
    const variant = prod.variants.find((v) => v.id === req.variantId);
    if (variant) {
      if (variant.stock < req.qty) {
        return {
          ok: false,
          error: `Sản phẩm "${prod.name} (${variant.label})" chỉ còn ${variant.stock} sản phẩm trong kho (không đủ ${req.qty}).`,
        };
      }
      variant.stock -= req.qty;
    } else {
      if (prod.stock < req.qty) {
        return {
          ok: false,
          error: `Sản phẩm "${prod.name}" chỉ còn ${prod.stock} sản phẩm trong kho (không đủ ${req.qty}).`,
        };
      }
      prod.stock -= req.qty;
    }
  }

  const finalized = nextProducts.map((p) =>
    touchedIds.has(p.id) ? recalculateProductTotals(p) : p
  );
  const updatedProducts = finalized.filter((p) => touchedIds.has(p.id));
  return { ok: true, updatedProducts, allProducts: finalized };
}

export function subscribeCategories(
  onData: (categories: CategoryRecord[]) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const list: CategoryRecord[] = snapshot.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : d.id;
          return {
            id,
            name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : id.toUpperCase(),
            label: typeof raw.label === 'string' && raw.label.trim() ? raw.label : id.toUpperCase(),
            description:
              typeof raw.description === 'string' && raw.description.trim()
                ? raw.description
                : undefined,
            active: raw.active !== false,
          };
        })
        .sort((a, b) => {
          if (a.id === 'chiboki' && b.id !== 'chiboki') return -1;
          if (b.id === 'chiboki' && a.id !== 'chiboki') return 1;
          return a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' });
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeProducts(
  onData: (products: Product[]) => void
): Unsubscribe {
  const path = 'products';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData([]);
        return;
      }
      const list = snapshot.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : d.id;
          const code = typeof raw.code === 'string' && raw.code.trim() ? raw.code : id.toUpperCase();
          return {
            ...(raw as unknown as Product),
            id,
            code,
            name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : code,
            category: typeof raw.category === 'string' && raw.category.trim() ? raw.category : 'chiboki',
            categoryLabel:
              typeof raw.categoryLabel === 'string' && raw.categoryLabel.trim()
                ? raw.categoryLabel
                : 'CHIBOKI',
            image:
              typeof raw.image === 'string' && raw.image.trim()
                ? raw.image
                : '/assets/products/sp1_img_0.jpg',
            galleryImages: Array.isArray(raw.galleryImages)
              ? (raw.galleryImages as string[])
              : [],
            variants: Array.isArray(raw.variants) ? (raw.variants as Product['variants']) : [],
            priceMin: Number(raw.priceMin) || 0,
            priceMax: Number(raw.priceMax) || 0,
            stock: Number(raw.stock) || 0,
            status:
              raw.status === 'Ẩn'
                ? 'Ngừng bán'
                : ((raw.status as Product['status']) || 'Hoạt động'),
          } as Product;
        })
        .sort((a, b) => {
          const numA = parseInt(String(a.code || '').replace(/\D/g, ''), 10) || 999;
          const numB = parseInt(String(b.code || '').replace(/\D/g, ''), 10) || 999;
          return numA - numB;
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAdminOrders(
  isAdminReady: boolean,
  onData: (orders: OrderRecord[]) => void
): Unsubscribe {
  if (!isAdminReady) return () => {};
  const path = 'orders';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => mapDocToOrder(d.data() as Record<string, unknown>));
      onData(sortOrdersAlphabetical(list));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

function normalizeCheckoutForm(raw: unknown): CheckoutFormConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CHECKOUT_FORM_CONFIG;
  const obj = raw as Partial<CheckoutFormConfig>;
  return {
    formTitle:
      typeof obj.formTitle === 'string' && obj.formTitle.trim()
        ? obj.formTitle.slice(0, 120)
        : DEFAULT_CHECKOUT_FORM_CONFIG.formTitle,
    shippingSectionTitle:
      typeof obj.shippingSectionTitle === 'string' && obj.shippingSectionTitle.trim()
        ? obj.shippingSectionTitle.slice(0, 120)
        : DEFAULT_CHECKOUT_FORM_CONFIG.shippingSectionTitle,
    helperNotice:
      typeof obj.helperNotice === 'string'
        ? obj.helperNotice.slice(0, 400)
        : DEFAULT_CHECKOUT_FORM_CONFIG.helperNotice,
    submitButtonText:
      typeof obj.submitButtonText === 'string' && obj.submitButtonText.trim()
        ? obj.submitButtonText.slice(0, 80)
        : DEFAULT_CHECKOUT_FORM_CONFIG.submitButtonText,
    fields:
      Array.isArray(obj.fields) && obj.fields.length > 0
        ? obj.fields
        : DEFAULT_CHECKOUT_FORM_CONFIG.fields,
    shippingOptions:
      Array.isArray(obj.shippingOptions) && obj.shippingOptions.length > 0
        ? obj.shippingOptions
        : DEFAULT_CHECKOUT_FORM_CONFIG.shippingOptions,
  };
}

export async function loadSettingsFromFirebase(): Promise<{
  zaloPhone: string;
  googleSheetUrl: string;
  checkoutForm: CheckoutFormConfig;
} | null> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      zaloPhone:
        typeof data.zaloPhone === 'string' && data.zaloPhone.trim()
          ? data.zaloPhone
          : '0768418568',
      googleSheetUrl: typeof data.googleSheetUrl === 'string' ? data.googleSheetUrl : '',
      checkoutForm: normalizeCheckoutForm(data.checkoutForm),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeStoreSettings(
  onData: (settings: {
    zaloPhone: string;
    googleSheetUrl: string;
    checkoutForm: CheckoutFormConfig;
  }) => void
): Unsubscribe {
  const path = 'settings/store';
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      onData({
        zaloPhone:
          typeof data.zaloPhone === 'string' && data.zaloPhone.trim()
            ? data.zaloPhone
            : '0768418568',
        googleSheetUrl: typeof data.googleSheetUrl === 'string' ? data.googleSheetUrl : '',
        checkoutForm: normalizeCheckoutForm(data.checkoutForm),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function lookupPublicOrderTracking(
  orderCode: string
): Promise<OrderRecord | null> {
  const cleaned = sanitizeString(orderCode.toUpperCase().replace('#', ''), 40);
  if (!cleaned || !/^[a-zA-Z0-9_-]+$/.test(cleaned)) return null;
  const path = `order_tracking/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, 'order_tracking', cleaned));
    if (!snap.exists()) return null;
    return mapTrackingDocToOrder(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

let seedInFlight: Promise<void> | null = null;

export async function seedInitialCatalogIfNeeded(
  settingsFallback: { zaloPhone: string; googleSheetUrl: string; checkoutForm?: CheckoutFormConfig }
): Promise<void> {
  if (seedInFlight) return seedInFlight;
  seedInFlight = (async () => {
    try {
      const existingCatSnap = await getDocs(query(collection(db, 'categories'), limit(50)));
      const existingCatIds = new Set(existingCatSnap.docs.map((d) => d.id));
      const existingProdSnap = await getDocs(query(collection(db, 'products'), limit(50)));
      const existingIds = new Set(existingProdSnap.docs.map((d) => d.id));

      // Try pulling live store state if Express dev server is running during migration
      let seedCategories = DEFAULT_CATEGORIES;
      let seedProducts = CHIBOKI_PRODUCTS;
      let seedSettings = settingsFallback;
      try {
        const resp = await fetch('/api/bootstrap', { cache: 'no-store' });
        if (resp.ok && resp.headers.get('content-type')?.includes('application/json')) {
          const json = (await resp.json()) as {
            categories?: CategoryRecord[];
            products?: Product[];
            settings?: {
              zaloPhone?: string;
              googleSheetUrl?: string;
              checkoutForm?: CheckoutFormConfig;
            };
          };
          if (Array.isArray(json.categories) && json.categories.length > 0) {
            seedCategories = json.categories;
          }
          if (Array.isArray(json.products) && json.products.length > 0) {
            seedProducts = json.products;
          }
          if (json.settings) {
            seedSettings = {
              zaloPhone: json.settings.zaloPhone || settingsFallback.zaloPhone,
              googleSheetUrl: json.settings.googleSheetUrl ?? settingsFallback.googleSheetUrl,
              checkoutForm: json.settings.checkoutForm || settingsFallback.checkoutForm,
            };
          }
        }
      } catch {
        // ignore if on static host (e.g. Netlify)
      }

      const storeSnap = await getDoc(doc(db, 'settings', 'store'));
      const seedSnap = await getDoc(doc(db, 'settings', 'seed_v1'));

      // 1. Seed any missing categories if collection empty or first-time seed
      const missingCats = seedCategories.filter((c) => !existingCatIds.has(c.id));
      if (existingCatSnap.empty || (!seedSnap.exists() && missingCats.length > 0)) {
        const catBatch = writeBatch(db);
        const targetCats = existingCatSnap.empty ? seedCategories : missingCats;
        for (const cat of targetCats) {
          const payload = buildCategoryPayload(cat);
          catBatch.set(doc(db, 'categories', String(payload.id)), payload);
        }
        try {
          await catBatch.commit();
        } catch (catErr) {
          handleFirestoreError(catErr, OperationType.WRITE, 'categories/seed');
        }
      }

      // 2. Seed any missing products when Firestore is empty or seed_v1 hasn't completed
      const missingProducts = seedProducts.filter((p) => !existingIds.has(p.id));
      if (existingProdSnap.empty || (!seedSnap.exists() && missingProducts.length > 0)) {
        await forceSyncProductsToFirebase(existingProdSnap.empty ? seedProducts : missingProducts);
      }

      // 3. Seed initial settings & sample order if missing
      const existingOrdersSnap = await getDocs(query(collection(db, 'orders'), limit(1)));
      const shouldSeedInitialOrders = !seedSnap.exists() && existingOrdersSnap.empty;

      if (!storeSnap.exists() || !seedSnap.exists() || shouldSeedInitialOrders) {
        const metaBatch = writeBatch(db);

        if (shouldSeedInitialOrders) {
          for (const ord of INITIAL_ORDERS) {
            const items = sanitizeItems(ord.items);
            const pm = normalizePaymentMethodForRule(ord.paymentMethod);
            metaBatch.set(doc(db, 'orders', ord.orderCode), {
              orderCode: ord.orderCode,
              createdAtText: ord.createdAt,
              status: ord.status,
              paymentMethod: pm,
              items,
              subtotal: ord.subtotal,
              discount: ord.discount,
              shippingFee: ord.shippingFee,
              total: ord.total,
              customer: buildCustomerPayload(ord.customer),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            const trackingRef = doc(db, 'order_tracking', ord.orderCode);
            const trackingSnap = await getDoc(trackingRef);
            const trackingBase = {
              orderCode: ord.orderCode,
              createdAtText: ord.createdAt,
              status: ord.status,
              paymentMethod: pm,
              items,
              subtotal: ord.subtotal,
              discount: ord.discount,
              shippingFee: ord.shippingFee,
              total: ord.total,
              customerName: sanitizeString(ord.customer.fullName, 120),
              customerCity: sanitizeString(ord.customer.city, 120),
              updatedAt: serverTimestamp(),
            };
            if (trackingSnap.exists()) {
              metaBatch.update(trackingRef, trackingBase);
            } else {
              metaBatch.set(trackingRef, {
                ...trackingBase,
                createdAt: serverTimestamp(),
              });
            }
          }
        }

        if (!storeSnap.exists()) {
          const storePayload: Record<string, unknown> = {
            zaloPhone: sanitizeString(seedSettings.zaloPhone, 30) || '0768418568',
            googleSheetUrl: sanitizeString(seedSettings.googleSheetUrl, 500),
            updatedAt: serverTimestamp(),
          };
          if (seedSettings.checkoutForm) {
            storePayload.checkoutForm = stripUndefinedDeep(seedSettings.checkoutForm);
          }
          metaBatch.set(doc(db, 'settings', 'store'), storePayload);
        }

        if (!seedSnap.exists()) {
          metaBatch.set(doc(db, 'settings', 'seed_v1'), {
            zaloPhone: sanitizeString(seedSettings.zaloPhone, 30) || '0768418568',
            googleSheetUrl: sanitizeString(seedSettings.googleSheetUrl, 500),
            seeded: true,
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await metaBatch.commit();
        } catch (metaErr) {
          handleFirestoreError(metaErr, OperationType.WRITE, 'settings/seed_v1');
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('{')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, 'products/seed');
    } finally {
      seedInFlight = null;
    }
  })();
  return seedInFlight;
}

export async function forceSyncProductsToFirebase(productsList: Product[]): Promise<Product[]> {
  const list = productsList.length > 0 ? productsList : CHIBOKI_PRODUCTS;
  const chunkSize = 10;

  try {
    for (let i = 0; i < list.length; i += chunkSize) {
      const chunk = list.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const prod of chunk) {
        const payload = buildProductPayload(prod);
        const safeId = String(payload.id);
        batch.set(doc(db, 'products', safeId), payload);
      }
      await batch.commit();
    }
    return list;
  } catch {
    // Fallback to per-document writes so valid items sync and exact failing productId surfaces
    for (const prod of list) {
      const payload = buildProductPayload(prod);
      const safeId = String(payload.id);
      const docPath = `products/${safeId}`;
      try {
        await setDoc(doc(db, 'products', safeId), payload);
      } catch (docError) {
        handleFirestoreError(docError, OperationType.WRITE, docPath);
      }
    }
    return list;
  }
}

async function fetchFreshProductsForItems(
  items: CartItem[],
  fallbackProducts: Product[]
): Promise<{ products: Product[]; missingAnyInFirestore: boolean }> {
  const uniqueIds = Array.from(new Set(items.map((i) => i.productId)));
  const map = new Map(fallbackProducts.map((p) => [p.id, p]));
  let missingAnyInFirestore = false;

  for (const pid of uniqueIds) {
    const snap = await getDoc(doc(db, 'products', pid));
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      map.set(pid, { ...(data as unknown as Product), id: (data.id as string) || pid });
    } else {
      missingAnyInFirestore = true;
    }
  }

  return { products: Array.from(map.values()), missingAnyInFirestore };
}

export async function placeOrderInFirebase(
  order: OrderRecord,
  fallbackProducts: Product[]
): Promise<{ order: OrderRecord; editToken: string; products: Product[] }> {
  const path = `orders/${order.orderCode}`;
  const cleanItems = sanitizeItems(order.items);
  const subtotal = cleanItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const shippingFee = Math.max(0, Math.min(500000, Number(order.shippingFee) || 0));
  const total = subtotal + shippingFee;
  const shippingMethod = sanitizeString(order.shippingMethod || '', 160);
  const editToken = crypto.randomUUID().replace(/-/g, '');
  const createdAtText = formatViNow();

  const { products: freshProducts, missingAnyInFirestore } = await fetchFreshProductsForItems(
    cleanItems,
    fallbackProducts
  );
  if (missingAnyInFirestore) {
    throw new Error(
      'Kho hàng trên Firebase chưa được khởi tạo. Vui lòng nhờ Quản trị viên đăng nhập Google 1 lần đầu để đồng bộ dữ liệu.'
    );
  }

  const stockResult = computeInventoryDelta(freshProducts, [], cleanItems);
  if (!stockResult.ok) {
    throw new Error(stockResult.error);
  }

  try {
    const batch = writeBatch(db);
    const savedOrder: OrderRecord = {
      ...order,
      createdAt: createdAtText,
      status: 'Đang chuẩn bị hàng',
      shippingMethod: shippingMethod || undefined,
      items: cleanItems,
      subtotal,
      discount: 0,
      shippingFee,
      total,
      customer: buildCustomerPayload(order.customer) as unknown as OrderCustomer,
    };

    const pm = normalizePaymentMethodForRule(order.paymentMethod);

    const orderDocPayload: Record<string, unknown> = {
      orderCode: order.orderCode,
      createdAtText,
      status: 'Đang chuẩn bị hàng',
      paymentMethod: pm,
      items: cleanItems,
      subtotal,
      discount: 0,
      shippingFee,
      total,
      customer: buildCustomerPayload(order.customer),
      editTokenCheck: editToken,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) orderDocPayload.shippingMethod = shippingMethod;

    batch.set(doc(db, 'orders', order.orderCode), orderDocPayload);

    batch.set(doc(db, 'orders', order.orderCode, 'secrets', editToken), {
      orderCode: order.orderCode,
      createdAt: serverTimestamp(),
    });

    const trackingDocPayload: Record<string, unknown> = {
      orderCode: order.orderCode,
      createdAtText,
      status: 'Đang chuẩn bị hàng',
      paymentMethod: pm,
      items: cleanItems,
      subtotal,
      discount: 0,
      shippingFee,
      total,
      customerName: sanitizeString(order.customer.fullName, 120),
      customerCity: sanitizeString(order.customer.city, 120),
      editTokenCheck: editToken,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) trackingDocPayload.shippingMethod = shippingMethod;

    batch.set(doc(db, 'order_tracking', order.orderCode), trackingDocPayload);

    for (const prod of stockResult.updatedProducts) {
      const payload = buildProductPayload(prod, order.orderCode);
      batch.update(doc(db, 'products', prod.id), {
        variants: payload.variants,
        stock: payload.stock,
        status: payload.status,
        lastOrderCode: order.orderCode,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { order: savedOrder, editToken, products: stockResult.allProducts };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function customerEditOrderInFirebase(
  orderCode: string,
  editToken: string,
  prevOrder: OrderRecord,
  nextCustomer: OrderCustomer,
  nextItemsRaw: CartItem[],
  fallbackProducts: Product[],
  nextShipping?: { shippingFee: number; shippingMethod?: string }
): Promise<{ order: OrderRecord; products: Product[] }> {
  const path = `orders/${orderCode}`;
  if (!editToken) {
    throw new Error('Không tìm thấy mã xác thực chỉnh sửa đơn hàng.');
  }
  const cleanItems = sanitizeItems(nextItemsRaw);
  if (cleanItems.length === 0) {
    throw new Error('Đơn hàng phải có ít nhất 1 sản phẩm.');
  }
  const subtotal = cleanItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const shippingFee =
    nextShipping !== undefined
      ? Math.max(0, Math.min(500000, Number(nextShipping.shippingFee) || 0))
      : Math.max(0, Number(prevOrder.shippingFee) || 0);
  const shippingMethod =
    nextShipping !== undefined
      ? sanitizeString(nextShipping.shippingMethod || '', 160)
      : sanitizeString(prevOrder.shippingMethod || '', 160);
  const total = Math.max(0, subtotal - (prevOrder.discount || 0) + shippingFee);
  const updatedAtText = formatViNow();

  const { products: freshProducts } = await fetchFreshProductsForItems(
    [...prevOrder.items, ...cleanItems],
    fallbackProducts
  );
  const stockResult = computeInventoryDelta(freshProducts, prevOrder.items, cleanItems);
  if (!stockResult.ok) {
    throw new Error(stockResult.error);
  }

  try {
    const batch = writeBatch(db);
    const nextCust = buildCustomerPayload(nextCustomer);

    const orderUpdate: Record<string, unknown> = {
      customer: nextCust,
      items: cleanItems,
      subtotal,
      shippingFee,
      total,
      updatedAtText,
      editTokenCheck: editToken,
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) orderUpdate.shippingMethod = shippingMethod;

    batch.update(doc(db, 'orders', orderCode), orderUpdate);

    const trackingUpdate: Record<string, unknown> = {
      customerName: sanitizeString(nextCustomer.fullName, 120),
      customerCity: sanitizeString(nextCustomer.city, 120),
      items: cleanItems,
      subtotal,
      shippingFee,
      total,
      editTokenCheck: editToken,
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) trackingUpdate.shippingMethod = shippingMethod;

    batch.update(doc(db, 'order_tracking', orderCode), trackingUpdate);

    for (const prod of stockResult.updatedProducts) {
      const payload = buildProductPayload(prod, orderCode);
      batch.update(doc(db, 'products', prod.id), {
        variants: payload.variants,
        stock: payload.stock,
        status: payload.status,
        lastOrderCode: orderCode,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      order: {
        ...prevOrder,
        customer: nextCust as unknown as OrderCustomer,
        items: cleanItems,
        subtotal,
        shippingFee,
        shippingMethod: shippingMethod || prevOrder.shippingMethod,
        total,
        updatedAt: updatedAtText,
      },
      products: stockResult.allProducts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateOrderInFirebase(
  prevOrder: OrderRecord,
  nextOrder: OrderRecord,
  currentProducts: Product[]
): Promise<void> {
  const path = `orders/${nextOrder.orderCode}`;
  const cleanItems = sanitizeItems(nextOrder.items);
  if (cleanItems.length === 0) {
    throw new Error('Đơn hàng phải có ít nhất 1 sản phẩm.');
  }

  const wasCancelled = prevOrder.status === 'Đã hủy';
  const willBeCancelled = nextOrder.status === 'Đã hủy';

  let stockResult:
    | { ok: true; updatedProducts: Product[]; allProducts: Product[] }
    | { ok: false; error: string } = {
    ok: true,
    updatedProducts: [],
    allProducts: currentProducts,
  };

  if (!wasCancelled && willBeCancelled) {
    stockResult = computeInventoryDelta(currentProducts, prevOrder.items, []);
  } else if (wasCancelled && !willBeCancelled) {
    stockResult = computeInventoryDelta(currentProducts, [], cleanItems);
  } else if (!wasCancelled && !willBeCancelled) {
    stockResult = computeInventoryDelta(currentProducts, prevOrder.items, cleanItems);
  }

  if (!stockResult.ok) {
    throw new Error(stockResult.error);
  }

  const subtotal = cleanItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const discount = Math.max(0, Number(nextOrder.discount) || 0);
  const shippingFee = Math.max(0, Number(nextOrder.shippingFee) || 0);
  const total = Math.max(0, subtotal - discount + shippingFee);
  const updatedAtText = formatViNow();
  const nextCust = buildCustomerPayload(nextOrder.customer);

  const shippingMethod = sanitizeString(nextOrder.shippingMethod || '', 160);
  const pm = normalizePaymentMethodForRule(nextOrder.paymentMethod);

  try {
    const batch = writeBatch(db);
    const adminOrderPatch: Record<string, unknown> = {
      customer: nextCust,
      items: cleanItems,
      status: nextOrder.status,
      paymentMethod: pm,
      subtotal,
      discount,
      shippingFee,
      total,
      updatedAtText,
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) adminOrderPatch.shippingMethod = shippingMethod;

    batch.update(doc(db, 'orders', nextOrder.orderCode), adminOrderPatch);

    const trackingRef = doc(db, 'order_tracking', nextOrder.orderCode);
    const trackingSnap = await getDoc(trackingRef);
    const adminTrackingPatch: Record<string, unknown> = {
      orderCode: nextOrder.orderCode,
      createdAtText: prevOrder.createdAt || formatViNow(),
      status: nextOrder.status,
      paymentMethod: pm,
      items: cleanItems,
      subtotal,
      discount,
      shippingFee,
      total,
      customerName: sanitizeString(nextOrder.customer.fullName, 120),
      customerCity: sanitizeString(nextOrder.customer.city, 120),
      updatedAt: serverTimestamp(),
    };
    if (shippingMethod) adminTrackingPatch.shippingMethod = shippingMethod;

    if (trackingSnap.exists()) {
      batch.update(trackingRef, adminTrackingPatch);
    } else {
      batch.set(trackingRef, {
        ...adminTrackingPatch,
        createdAt: serverTimestamp(),
      });
    }

    for (const prod of stockResult.updatedProducts) {
      const payload = buildProductPayload(prod, nextOrder.orderCode);
      batch.set(doc(db, 'products', String(payload.id)), payload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminMergeOrdersInFirebase(
  target: OrderRecord,
  source: OrderRecord,
  currentProducts: Product[]
): Promise<void> {
  const path = `orders/${target.orderCode}`;
  let updatedProducts: Product[] = [];

  if (source.status === 'Đã hủy' && target.status !== 'Đã hủy') {
    const res = computeInventoryDelta(currentProducts, [], source.items);
    if (!res.ok) throw new Error(res.error);
    updatedProducts = res.updatedProducts;
  } else if (source.status !== 'Đã hủy' && target.status === 'Đã hủy') {
    const res = computeInventoryDelta(currentProducts, source.items, []);
    if (res.ok) updatedProducts = res.updatedProducts;
  }

  const mergedMap = new Map<string, CartItem>();
  for (const it of [...target.items, ...source.items]) {
    const key = `${it.productId}__${it.variantId}`;
    const prev = mergedMap.get(key);
    if (prev) mergedMap.set(key, { ...prev, quantity: prev.quantity + it.quantity });
    else mergedMap.set(key, { ...it, cartKey: key });
  }

  const mergedItems = sanitizeItems(Array.from(mergedMap.values()));
  const subtotal = mergedItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const discount = (target.discount || 0) + (source.discount || 0);
  const total = Math.max(0, subtotal - discount + (target.shippingFee || 0));
  const mergedNote = [target.customer.note, source.customer.note].filter(Boolean).join(' | ');
  const updatedAtText = formatViNow();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', target.orderCode), {
      items: mergedItems,
      subtotal,
      discount,
      total,
      customer: buildCustomerPayload({ ...target.customer, note: mergedNote }),
      updatedAtText,
      updatedAt: serverTimestamp(),
    });

    const trackingRef = doc(db, 'order_tracking', target.orderCode);
    const trackingSnap = await getDoc(trackingRef);
    const mergeTrackingPatch: Record<string, unknown> = {
      orderCode: target.orderCode,
      createdAtText: target.createdAt || formatViNow(),
      status: target.status,
      paymentMethod: normalizePaymentMethodForRule(target.paymentMethod),
      items: mergedItems,
      subtotal,
      discount,
      shippingFee: target.shippingFee || 0,
      total,
      customerName: sanitizeString(target.customer.fullName, 120),
      customerCity: sanitizeString(target.customer.city, 120),
      updatedAt: serverTimestamp(),
    };
    if (trackingSnap.exists()) {
      batch.update(trackingRef, mergeTrackingPatch);
    } else {
      batch.set(trackingRef, {
        ...mergeTrackingPatch,
        createdAt: serverTimestamp(),
      });
    }

    batch.delete(doc(db, 'orders', source.orderCode));
    batch.delete(doc(db, 'order_tracking', source.orderCode));

    for (const prod of updatedProducts) {
      const payload = buildProductPayload(prod, target.orderCode);
      batch.set(doc(db, 'products', String(payload.id)), payload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteOrderInFirebase(
  existingOrder: OrderRecord,
  currentProducts: Product[],
  options?: { restoreStock?: boolean }
): Promise<void> {
  const path = `orders/${existingOrder.orderCode}`;
  const shouldRestore = options?.restoreStock !== false;
  let updatedProducts: Product[] = [];
  if (shouldRestore && existingOrder.status !== 'Đã hủy') {
    const res = computeInventoryDelta(currentProducts, existingOrder.items, []);
    if (res.ok) updatedProducts = res.updatedProducts;
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', existingOrder.orderCode));
    batch.delete(doc(db, 'order_tracking', existingOrder.orderCode));
    for (const prod of updatedProducts) {
      batch.set(doc(db, 'products', prod.id), buildProductPayload(prod));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminBatchDeleteOrdersInFirebase(
  existingOrders: OrderRecord[],
  currentProducts: Product[],
  options?: { restoreStock?: boolean }
): Promise<void> {
  if (existingOrders.length === 0) return;
  const shouldRestore = options?.restoreStock !== false;
  let workingProducts = currentProducts.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({ ...v })),
  }));
  const touchedProductIds = new Set<string>();

  if (shouldRestore) {
    for (const ord of existingOrders) {
      if (ord.status !== 'Đã hủy') {
        const res = computeInventoryDelta(workingProducts, ord.items, []);
        if (res.ok) {
          workingProducts = res.allProducts;
          for (const p of res.updatedProducts) {
            touchedProductIds.add(p.id);
          }
        }
      }
    }
  }

  const chunks: OrderRecord[][] = [];
  for (let i = 0; i < existingOrders.length; i += 100) {
    chunks.push(existingOrders.slice(i, i + 100));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const ord of chunk) {
        batch.delete(doc(db, 'orders', ord.orderCode));
        batch.delete(doc(db, 'order_tracking', ord.orderCode));
      }
      await batch.commit();
    }

    if (shouldRestore && touchedProductIds.size > 0) {
      const touchedProducts = workingProducts.filter((p) => touchedProductIds.has(p.id));
      const prodBatch = writeBatch(db);
      for (const prod of touchedProducts) {
        prodBatch.set(doc(db, 'products', prod.id), buildProductPayload(prod));
      }
      await prodBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders/batch');
  }
}

export async function adminBatchUpdateOrderStatusInFirebase(
  orderCodes: string[],
  newStatus: OrderRecord['status']
): Promise<void> {
  if (orderCodes.length === 0) return;
  const chunks: string[][] = [];
  for (let i = 0; i < orderCodes.length; i += 100) {
    chunks.push(orderCodes.slice(i, i + 100));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const code of chunk) {
        batch.update(doc(db, 'orders', code), {
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'order_tracking', code), {
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'orders/batch-status');
  }
}


export async function adminSaveCategoriesInFirebase(
  nextCategories: CategoryRecord[],
  updatedProducts?: Product[]
): Promise<void> {
  const path = 'categories';
  try {
    const cleanCats = nextCategories.length > 0 ? nextCategories : DEFAULT_CATEGORIES;
    const payloads = cleanCats.map((cat) => buildCategoryPayload(cat));
    const nextIds = new Set(payloads.map((p) => String(p.id)));
    const existingSnap = await getDocs(query(collection(db, 'categories'), limit(50)));

    const batch = writeBatch(db);
    for (const oldDoc of existingSnap.docs) {
      if (!nextIds.has(oldDoc.id)) {
        batch.delete(doc(db, 'categories', oldDoc.id));
      }
    }
    for (const payload of payloads) {
      batch.set(doc(db, 'categories', String(payload.id)), payload);
    }
    await batch.commit();

    if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
      await forceSyncProductsToFirebase(updatedProducts);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSaveProductInFirebase(product: Product): Promise<void> {
  const payload = buildProductPayload(product);
  const safeId = String(payload.id);
  const path = `products/${safeId}`;
  try {
    await setDoc(doc(db, 'products', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteProductInFirebase(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveSettingsInFirebase(
  zaloPhone: string,
  googleSheetUrl: string,
  checkoutForm?: CheckoutFormConfig
): Promise<void> {
  const path = 'settings/store';
  try {
    const payload: Record<string, unknown> = {
      zaloPhone: sanitizeString(zaloPhone, 30) || '0768418568',
      googleSheetUrl: sanitizeString(googleSheetUrl, 500),
      updatedAt: serverTimestamp(),
    };
    if (checkoutForm) {
      const normalized = normalizeCheckoutForm(checkoutForm);
      payload.checkoutForm = stripUndefinedDeep({
        formTitle: normalized.formTitle,
        shippingSectionTitle: normalized.shippingSectionTitle,
        helperNotice: normalized.helperNotice,
        submitButtonText: normalized.submitButtonText,
        fields: normalized.fields,
        shippingOptions: normalized.shippingOptions,
      });
    }
    await setDoc(doc(db, 'settings', 'store'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
