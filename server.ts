import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import {
  CHIBOKI_PRODUCTS,
  DEFAULT_CATEGORIES,
  DEFAULT_CHECKOUT_FORM_CONFIG,
  INITIAL_ORDERS,
  type CartItem,
  type CategoryRecord,
  type CheckoutFormConfig,
  type OrderCustomer,
  type OrderRecord,
  type Product,
} from './src/data/products.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const ADMIN_PATH = path.resolve(DATA_DIR, 'admin.json');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const ADMIN_EMAILS = ['hoanganhtabu1@gmail.com', 'uaem0902@gmail.com'];

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();

interface StoredOrder extends OrderRecord {
  editTokenHash?: string;
}

interface StoreSettings {
  zaloPhone: string;
  googleSheetUrl: string;
  checkoutForm?: CheckoutFormConfig;
}

interface ServerStore {
  categories: CategoryRecord[];
  products: Product[];
  orders: StoredOrder[];
  settings: StoreSettings;
}

interface AdminCreds {
  salt: string;
  hash: string;
}

function getFirebaseWebApiKey(): string {
  if (process.env.FIREBASE_API_KEY) return process.env.FIREBASE_API_KEY.trim();
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')) as {
        apiKey?: string;
      };
      return typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
    }
  } catch {}
  return '';
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  ensureDataDir();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const tmpPath = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, resolved);
}

const SLUSHY_IDS = new Set(['sp2_var_22', 'sp2_var_23']);

function migrateSlushyToChibokiTron(products: Product[]): {
  products: Product[];
  changed: boolean;
} {
  const sp2Idx = products.findIndex((p) => p.id === 'sp-2');
  const sp6Idx = products.findIndex((p) => p.id === 'sp-6');
  if (sp2Idx === -1 || sp6Idx === -1) {
    return { products, changed: false };
  }

  const sp2 = products[sp2Idx];
  const sp6 = products[sp6Idx];
  const movedVariants = sp2.variants.filter((v) => SLUSHY_IDS.has(v.id));
  const needsGroupFix = sp6.variants.some(
    (v) => SLUSHY_IDS.has(v.id) && v.group !== 'Chiboki Tròn'
  );

  if (movedVariants.length === 0 && !needsGroupFix) {
    return { products, changed: false };
  }

  const nextProducts = products.map((p) => ({
    ...p,
    galleryImages: [...p.galleryImages],
    variants: p.variants.map((v) => ({ ...v })),
  }));

  const nextSp2 = nextProducts[sp2Idx];
  const nextSp6 = nextProducts[sp6Idx];

  if (movedVariants.length > 0) {
    nextSp2.variants = nextSp2.variants.filter((v) => !SLUSHY_IDS.has(v.id));
    for (const moved of movedVariants) {
      const normalized = { ...moved, group: 'Chiboki Tròn' };
      if (!nextSp6.variants.some((v) => v.id === normalized.id)) {
        nextSp6.variants.push(normalized);
      }
      if (normalized.image && !nextSp6.galleryImages.includes(normalized.image)) {
        nextSp6.galleryImages.push(normalized.image);
      }
    }
  }

  nextSp6.variants = nextSp6.variants.map((v) =>
    SLUSHY_IDS.has(v.id) ? { ...v, group: 'Chiboki Tròn' } : v
  );

  nextProducts[sp2Idx] = recalculateProductTotals(nextSp2);
  nextProducts[sp6Idx] = recalculateProductTotals(nextSp6);

  return { products: nextProducts, changed: true };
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

function sanitizeCategorySlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function normalizeCategories(raw: unknown, products: Product[]): CategoryRecord[] {
  const map = new Map<string, CategoryRecord>();
  const sourceList =
    Array.isArray(raw) && raw.length > 0 ? raw : DEFAULT_CATEGORIES;

  for (const item of sourceList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CategoryRecord>;
    const id = sanitizeCategorySlug(obj.id || obj.label || obj.name);
    if (!id || id === 'all') continue;
    const name = sanitizeText(obj.name || obj.label || id.toUpperCase(), 100) || id.toUpperCase();
    const label = sanitizeText(obj.label || obj.name || id.toUpperCase(), 60) || name;
    const description = sanitizeText(obj.description || '', 240);
    map.set(id, {
      id,
      name,
      label,
      description,
      active: obj.active !== false,
    });
  }

  for (const prod of products) {
    const cid = sanitizeCategorySlug(prod.category || 'chiboki') || 'chiboki';
    if (!map.has(cid)) {
      const lbl = sanitizeText(prod.categoryLabel || cid.toUpperCase(), 60) || cid.toUpperCase();
      map.set(cid, {
        id: cid,
        name: cid === 'chiboki' ? 'CHIBOKI SERIES' : lbl,
        label: lbl,
        description: '',
        active: true,
      });
    }
  }

  if (map.size === 0) {
    return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  }
  return Array.from(map.values());
}

function readStore(): ServerStore {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initialProducts = CHIBOKI_PRODUCTS.map(recalculateProductTotals);
    const initial: ServerStore = {
      categories: normalizeCategories(DEFAULT_CATEGORIES, initialProducts),
      products: initialProducts,
      orders: INITIAL_ORDERS,
      settings: {
        zaloPhone: '0768418568',
        googleSheetUrl: '',
        checkoutForm: DEFAULT_CHECKOUT_FORM_CONFIG,
      },
    };
    writeJsonAtomic(STORE_PATH, initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStore>;
    const rawProducts =
      Array.isArray(parsed.products) && parsed.products.length > 0
        ? parsed.products
        : CHIBOKI_PRODUCTS;
    const migrated = migrateSlushyToChibokiTron(rawProducts);
    const normalizedProducts = migrated.products.map(recalculateProductTotals);
    const categories = normalizeCategories(parsed.categories, normalizedProducts);
    const store: ServerStore = {
      categories,
      products: normalizedProducts,
      orders: Array.isArray(parsed.orders) ? parsed.orders : INITIAL_ORDERS,
      settings: {
        zaloPhone:
          typeof parsed.settings?.zaloPhone === 'string' && parsed.settings.zaloPhone.trim()
            ? parsed.settings.zaloPhone
            : '0768418568',
        googleSheetUrl:
          typeof parsed.settings?.googleSheetUrl === 'string'
            ? parsed.settings.googleSheetUrl
            : '',
        checkoutForm: normalizeCheckoutForm(parsed.settings?.checkoutForm),
      },
    };
    if (migrated.changed || !Array.isArray(parsed.categories)) {
      writeJsonAtomic(STORE_PATH, store);
    }
    return store;
  } catch {
    const fallbackProducts = CHIBOKI_PRODUCTS.map(recalculateProductTotals);
    const fallback: ServerStore = {
      categories: normalizeCategories(DEFAULT_CATEGORIES, fallbackProducts),
      products: fallbackProducts,
      orders: INITIAL_ORDERS,
      settings: {
        zaloPhone: '0768418568',
        googleSheetUrl: '',
        checkoutForm: DEFAULT_CHECKOUT_FORM_CONFIG,
      },
    };
    return fallback;
  }
}

function saveStore(store: ServerStore) {
  writeJsonAtomic(STORE_PATH, store);
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function readAdminCreds(): AdminCreds | null {
  if (!fs.existsSync(ADMIN_PATH)) return null;
  try {
    const raw = fs.readFileSync(ADMIN_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminCreds>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

function hashPasscode(passcode: string, salt?: string): AdminCreds {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualText(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    return safeEqualText(passcode, envPass);
  }
  const stored = readAdminCreds();
  if (!stored) return false;
  const derived = crypto.scryptSync(passcode, stored.salt, 64).toString('hex');
  return safeEqualText(derived, stored.hash);
}

function issueToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      jti: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearer(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!verifyToken(token)) {
    res.status(401).json({ error: 'Phiên quản trị hết hạn hoặc chưa đăng nhập.' });
    return;
  }
  next();
}

function sanitizeText(val: unknown, maxLen = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeCustomer(raw: unknown): OrderCustomer | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fullName = sanitizeText(obj.fullName, 120);
  const phone = sanitizeText(obj.phone, 40);
  const address = sanitizeText(obj.address, 250);
  const city = sanitizeText(obj.city, 120);
  const note = sanitizeText(obj.note, 400);
  if (!fullName || !phone || !address || !city) {
    return null;
  }
  const result: OrderCustomer = { fullName, phone, address, city, note };
  if (obj.extraFields && typeof obj.extraFields === 'object') {
    const cleanExtra: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.extraFields as Record<string, unknown>).slice(0, 15)) {
      const ck = sanitizeText(k, 80);
      if (ck) cleanExtra[ck] = sanitizeText(v, 400);
    }
    if (Object.keys(cleanExtra).length > 0) {
      result.extraFields = cleanExtra;
    }
  }
  return result;
}

function normalizeCartItems(raw: unknown): CartItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const normalized: CartItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') return null;
    const item = entry as Record<string, unknown>;
    const productId = sanitizeText(item.productId, 80);
    const name = sanitizeText(item.name, 160);
    const variantId = sanitizeText(item.variantId, 80);
    const variantLabel = sanitizeText(item.variantLabel, 120);
    const image = sanitizeText(item.image, 500);
    const unitPrice = Number(item.unitPrice);
    const quantity = Math.floor(Number(item.quantity));
    if (
      !productId ||
      !name ||
      !variantId ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      !Number.isFinite(quantity) ||
      quantity < 1 ||
      quantity > 999
    ) {
      return null;
    }
    normalized.push({
      cartKey: sanitizeText(item.cartKey, 160) || `${productId}__${variantId}`,
      productId,
      name,
      image: image.startsWith('http') || image.startsWith('/') ? image : '/assets/products/sp1_img_0.jpg',
      variantId,
      variantLabel: variantLabel || 'Tiêu chuẩn',
      unitPrice,
      quantity,
    });
  }
  return normalized;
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

function stripOrderSecret(order: StoredOrder): OrderRecord {
  const { editTokenHash: _hidden, ...clean } = order;
  return clean;
}

function sortOrdersAlphabetical(orders: OrderRecord[]): OrderRecord[] {
  return [...orders].sort((a, b) => {
    const cmp = a.customer.fullName
      .trim()
      .localeCompare(b.customer.fullName.trim(), 'vi', { sensitivity: 'base' });
    if (cmp !== 0) return cmp;
    return a.customer.phone.localeCompare(b.customer.phone, 'vi');
  });
}

function toPublicTrackingOrder(order: StoredOrder) {
  return {
    orderCode: order.orderCode,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    status: order.status,
    paymentMethod: order.paymentMethod,
    shippingMethod: order.shippingMethod,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    total: order.total,
    customer: {
      fullName: order.customer.fullName,
      phone: '',
      address: '',
      city: order.customer.city,
    },
  };
}

function validateGoogleSheetUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'script.google.com' ||
      host.endsWith('.script.google.com') ||
      host === 'script.googleusercontent.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function cloneProducts(products: Product[]): Product[] {
  return products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({ ...v })),
  }));
}

function recalculateProductTotals(product: Product): Product {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const totalStock = variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
  let nextStatus = product.status;
  if (variants.length > 0) {
    if (totalStock <= 0) {
      nextStatus = 'Hết hàng';
    } else if (product.status === 'Hết hàng') {
      nextStatus = 'Hoạt động';
    }
  } else if ((Number(product.stock) || 0) <= 0) {
    nextStatus = 'Hết hàng';
  }
  const positivePrices = variants.map((v) => Number(v.price) || 0).filter((p) => p > 0);
  const priceMin =
    positivePrices.length > 0 ? Math.min(...positivePrices) : Math.max(0, Number(product.priceMin) || 0);
  const priceMax =
    positivePrices.length > 0 ? Math.max(...positivePrices) : Math.max(0, Number(product.priceMax) || 0);

  return {
    ...product,
    variants,
    priceMin,
    priceMax,
    stock: variants.length > 0 ? totalStock : Math.max(0, Number(product.stock) || 0),
    status: nextStatus,
  };
}

function applyInventoryDelta(
  products: Product[],
  itemsToRestore: CartItem[],
  itemsToDeduct: CartItem[]
): { ok: true; products: Product[] } | { ok: false; error: string } {
  const next = cloneProducts(products);

  // 1. Restore quantities (when cancelling, deleting, or replacing old order items)
  for (const item of itemsToRestore) {
    const prod = next.find((p) => p.id === item.productId);
    if (!prod) continue;
    const variant = prod.variants.find((v) => v.id === item.variantId);
    if (variant) {
      variant.stock = Math.max(0, variant.stock) + item.quantity;
    } else {
      prod.stock = Math.max(0, prod.stock) + item.quantity;
    }
  }

  // 2. Aggregate items to deduct by productId + variantId
  const deductMap = new Map<
    string,
    { productId: string; variantId: string; name: string; variantLabel: string; qty: number }
  >();
  for (const item of itemsToDeduct) {
    const key = `${item.productId}__${item.variantId}`;
    const prev = deductMap.get(key);
    if (prev) {
      prev.qty += item.quantity;
    } else {
      deductMap.set(key, {
        productId: item.productId,
        variantId: item.variantId,
        name: item.name,
        variantLabel: item.variantLabel,
        qty: item.quantity,
      });
    }
  }

  // 3. Validate availability & deduct
  for (const reqItem of deductMap.values()) {
    const prod = next.find((p) => p.id === reqItem.productId);
    if (!prod) continue;
    const variant = prod.variants.find((v) => v.id === reqItem.variantId);
    if (variant) {
      if (variant.stock < reqItem.qty) {
        return {
          ok: false,
          error: `Sản phẩm "${prod.name} (${variant.label})" chỉ còn ${variant.stock} sản phẩm trong kho (không đủ ${reqItem.qty}).`,
        };
      }
      variant.stock -= reqItem.qty;
    } else {
      if (prod.stock < reqItem.qty) {
        return {
          ok: false,
          error: `Sản phẩm "${prod.name}" chỉ còn ${prod.stock} sản phẩm trong kho (không đủ ${reqItem.qty}).`,
        };
      }
      prod.stock -= reqItem.qty;
    }
  }

  // 4. Recompute total product stock & status
  const finalized: Product[] = next.map((p) => {
    if (p.variants.length > 0) {
      return recalculateProductTotals(p);
    }
    const nextStatus: Product['status'] =
      p.stock <= 0 ? 'Hết hàng' : p.status === 'Hết hàng' ? 'Hoạt động' : p.status;
    return {
      ...p,
      status: nextStatus,
    };
  });

  return { ok: true, products: finalized };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Public bootstrap: categories + products + public store settings (Zalo / Sheet webhook URL)
  app.get('/api/bootstrap', (_req, res) => {
    const store = readStore();
    res.json({
      categories: store.categories,
      products: store.products,
      settings: store.settings,
      recentTracking: store.orders.slice(0, 6).map(toPublicTrackingOrder),
    });
  });

  // Public order lookup (non-PII)
  app.get('/api/tracking/:orderCode', (req, res) => {
    const code = sanitizeText(req.params.orderCode, 40).toUpperCase().replace('#', '');
    if (!code) {
      res.status(400).json({ error: 'Thiếu mã đơn hàng.' });
      return;
    }
    const store = readStore();
    const found = store.orders.find((o) => o.orderCode.toUpperCase() === code);
    if (!found) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }
    res.json({ order: toPublicTrackingOrder(found) });
  });

  // Customer places a new order -> deducts stock + saves on server + returns editToken
  app.post('/api/orders', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const customer = normalizeCustomer(body.customer);
    const items = normalizeCartItems(body.items);
    if (!customer || !items) {
      res.status(400).json({ error: 'Thông tin người nhận hoặc sản phẩm không hợp lệ.' });
      return;
    }

    const store = readStore();
    const stockResult = applyInventoryDelta(store.products, [], items);
    if (!stockResult.ok) {
      res.status(400).json({ error: stockResult.error });
      return;
    }

    const paymentMethod =
      body.paymentMethod === 'cod' || body.paymentMethod === 'bank' ? body.paymentMethod : 'zalo';
    const shippingMethod = sanitizeText(body.shippingMethod, 160);
    const discount = Math.max(0, Number(body.discount) || 0);
    const shippingFee = Math.max(0, Math.min(500000, Number(body.shippingFee) || 0));
    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const total = Math.max(0, subtotal - discount + shippingFee);

    let orderCode = sanitizeText(body.orderCode, 30).toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!orderCode || store.orders.some((o) => o.orderCode.toUpperCase() === orderCode)) {
      orderCode = `KS-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const editToken = crypto.randomBytes(24).toString('hex');
    const editTokenHash = crypto.createHash('sha256').update(editToken).digest('hex');

    const newOrder: StoredOrder = {
      orderCode,
      createdAt: sanitizeText(body.createdAt, 60) || formatViNow(),
      status: 'Đang chuẩn bị hàng',
      paymentMethod,
      ...(shippingMethod ? { shippingMethod } : {}),
      items,
      subtotal,
      discount,
      shippingFee,
      total,
      customer,
      editTokenHash,
    };

    store.products = stockResult.products;
    store.orders = [newOrder, ...store.orders];
    saveStore(store);

    res.status(201).json({
      order: stripOrderSecret(newOrder),
      editToken,
      products: store.products,
    });
  });

  // Customer edits their just-placed order using editToken (or Admin Bearer token) -> adjusts stock delta
  app.patch('/api/orders/:orderCode', (req, res) => {
    const code = sanitizeText(req.params.orderCode, 40).toUpperCase().replace('#', '');
    const store = readStore();
    const idx = store.orders.findIndex((o) => o.orderCode.toUpperCase() === code);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }

    const existing = store.orders[idx];
    const isAdmin = verifyToken(extractBearer(req));
    const headerToken = sanitizeText(req.headers['x-order-edit-token'], 128);
    const headerHash = headerToken
      ? crypto.createHash('sha256').update(headerToken).digest('hex')
      : '';
    const isOwnerWithToken =
      Boolean(existing.editTokenHash) &&
      Boolean(headerHash) &&
      safeEqualText(headerHash, existing.editTokenHash!);

    if (!isAdmin && !isOwnerWithToken) {
      res.status(403).json({ error: 'Không có quyền chỉnh sửa đơn hàng này.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const updatedCustomer = body.customer ? normalizeCustomer(body.customer) : existing.customer;
    const updatedItems = body.items ? normalizeCartItems(body.items) : existing.items;
    if (!updatedCustomer || !updatedItems) {
      res.status(400).json({ error: 'Dữ liệu chỉnh sửa không hợp lệ.' });
      return;
    }

    let nextStatus = existing.status;
    if (
      isAdmin &&
      (body.status === 'Đang chuẩn bị hàng' ||
        body.status === 'Đang giao hàng' ||
        body.status === 'Đã giao thành công' ||
        body.status === 'Đã hủy')
    ) {
      nextStatus = body.status;
    }

    const wasCancelled = existing.status === 'Đã hủy';
    const willBeCancelled = nextStatus === 'Đã hủy';
    const stockResult = applyInventoryDelta(
      store.products,
      wasCancelled ? [] : existing.items,
      willBeCancelled ? [] : updatedItems
    );
    if (!stockResult.ok) {
      res.status(400).json({ error: stockResult.error });
      return;
    }

    const subtotal = updatedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const discount =
      isAdmin && body.discount !== undefined
        ? Math.max(0, Number(body.discount) || 0)
        : existing.discount;
    const shippingFee =
      body.shippingFee !== undefined
        ? Math.max(0, Math.min(500000, Number(body.shippingFee) || 0))
        : existing.shippingFee;
    const shippingMethod =
      typeof body.shippingMethod === 'string'
        ? sanitizeText(body.shippingMethod, 160)
        : existing.shippingMethod;
    const total = Math.max(0, subtotal - discount + shippingFee);

    const nextPayment =
      body.paymentMethod === 'cod' || body.paymentMethod === 'bank' || body.paymentMethod === 'zalo'
        ? body.paymentMethod
        : existing.paymentMethod;

    const updatedOrder: StoredOrder = {
      ...existing,
      customer: updatedCustomer,
      items: updatedItems,
      subtotal,
      discount,
      shippingFee,
      ...(shippingMethod ? { shippingMethod } : {}),
      total,
      status: nextStatus,
      paymentMethod: nextPayment,
      updatedAt: formatViNow(),
    };

    store.products = stockResult.products;
    store.orders[idx] = updatedOrder;
    saveStore(store);

    res.json({ order: stripOrderSecret(updatedOrder), products: store.products });
  });

  // Admin auth endpoints
  app.get('/api/admin/status', (_req, res) => {
    const configured = Boolean(getEnvPasscode()) || Boolean(readAdminCreds());
    res.json({ configured });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (getEnvPasscode() || readAdminCreds()) {
      res.status(409).json({ error: 'Mật khẩu quản trị đã được thiết lập.' });
      return;
    }
    const passcode = sanitizeText((req.body as Record<string, unknown>)?.passcode, 100);
    if (passcode.length < 4) {
      res.status(400).json({ error: 'Mật khẩu phải có ít nhất 4 ký tự.' });
      return;
    }
    const creds = hashPasscode(passcode);
    writeJsonAtomic(ADMIN_PATH, creds);
    const token = issueToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = sanitizeText((req.body as Record<string, unknown>)?.passcode, 100);
    if (!passcode || !verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Mật khẩu không chính xác.' });
      return;
    }
    const token = issueToken();
    res.json({ token });
  });

  // Verify Firebase Google ID token via Identity Toolkit and exchange for local admin Bearer token
  app.post('/api/admin/google-login', async (req, res) => {
    const idToken = sanitizeText((req.body as Record<string, unknown>)?.idToken, 8192);
    const apiKey = getFirebaseWebApiKey();
    if (!idToken || !apiKey) {
      res.status(400).json({ error: 'Thiếu mã xác thực Google.' });
      return;
    }
    try {
      const verifyResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!verifyResp.ok) {
        res.status(401).json({ error: 'Phiên Google không hợp lệ hoặc đã hết hạn.' });
        return;
      }
      const data = (await verifyResp.json()) as {
        users?: Array<{ email?: string; emailVerified?: boolean }>;
      };
      const user = data.users?.[0];
      const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
      if (!user?.emailVerified || !ADMIN_EMAILS.includes(email)) {
        res.status(403).json({
          error: `Tài khoản Google "${email || 'không xác định'}" không có quyền quản trị.`,
        });
        return;
      }
      const token = issueToken();
      res.json({ token, email });
    } catch {
      res.status(500).json({ error: 'Không thể xác thực tài khoản Google lúc này.' });
    }
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearer(req);
    if (token) {
      revokedTokens.add(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/me', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  // Admin orders (alphabetically sorted by customer full name by default) + live categories/products + settings
  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    const store = readStore();
    const clean = store.orders.map(stripOrderSecret);
    res.json({
      categories: store.categories,
      orders: sortOrdersAlphabetical(clean),
      products: store.products,
      settings: store.settings,
    });
  });

  app.patch('/api/admin/orders/:orderCode', requireAdmin, (req, res) => {
    const code = sanitizeText(req.params.orderCode, 40).toUpperCase().replace('#', '');
    const store = readStore();
    const idx = store.orders.findIndex((o) => o.orderCode.toUpperCase() === code);
    if (idx === -1) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }

    const existing = store.orders[idx];
    const body = req.body as Record<string, unknown>;
    const updatedCustomer = body.customer ? normalizeCustomer(body.customer) : existing.customer;
    const updatedItems = body.items ? normalizeCartItems(body.items) : existing.items;
    if (!updatedCustomer || !updatedItems) {
      res.status(400).json({ error: 'Dữ liệu đơn hàng không hợp lệ.' });
      return;
    }

    let nextStatus = existing.status;
    if (
      body.status === 'Đang chuẩn bị hàng' ||
      body.status === 'Đang giao hàng' ||
      body.status === 'Đã giao thành công' ||
      body.status === 'Đã hủy'
    ) {
      nextStatus = body.status;
    }

    const wasCancelled = existing.status === 'Đã hủy';
    const willBeCancelled = nextStatus === 'Đã hủy';
    const stockResult = applyInventoryDelta(
      store.products,
      wasCancelled ? [] : existing.items,
      willBeCancelled ? [] : updatedItems
    );
    if (!stockResult.ok) {
      res.status(400).json({ error: stockResult.error });
      return;
    }

    const subtotal = updatedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const discount =
      body.discount !== undefined ? Math.max(0, Number(body.discount) || 0) : existing.discount;
    const shippingFee =
      body.shippingFee !== undefined
        ? Math.max(0, Number(body.shippingFee) || 0)
        : existing.shippingFee;
    const total = Math.max(0, subtotal - discount + shippingFee);

    const nextPayment =
      body.paymentMethod === 'cod' || body.paymentMethod === 'bank' || body.paymentMethod === 'zalo'
        ? body.paymentMethod
        : existing.paymentMethod;

    const shippingMethod =
      typeof body.shippingMethod === 'string'
        ? sanitizeText(body.shippingMethod, 160)
        : existing.shippingMethod;

    const updatedOrder: StoredOrder = {
      ...existing,
      customer: updatedCustomer,
      items: updatedItems,
      subtotal,
      discount,
      shippingFee,
      ...(shippingMethod ? { shippingMethod } : {}),
      total,
      status: nextStatus,
      paymentMethod: nextPayment,
      updatedAt: formatViNow(),
    };

    store.products = stockResult.products;
    store.orders[idx] = updatedOrder;
    saveStore(store);

    res.json({
      order: stripOrderSecret(updatedOrder),
      orders: sortOrdersAlphabetical(store.orders.map(stripOrderSecret)),
      products: store.products,
    });
  });

  // Admin atomic merge of two orders from the same customer
  app.post('/api/admin/orders/merge', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const targetCode = sanitizeText(body.targetOrderCode, 40).toUpperCase().replace('#', '');
    const sourceCode = sanitizeText(body.sourceOrderCode, 40).toUpperCase().replace('#', '');
    if (!targetCode || !sourceCode || targetCode === sourceCode) {
      res.status(400).json({ error: 'Mã đơn gộp không hợp lệ.' });
      return;
    }

    const store = readStore();
    const targetIdx = store.orders.findIndex((o) => o.orderCode.toUpperCase() === targetCode);
    const sourceIdx = store.orders.findIndex((o) => o.orderCode.toUpperCase() === sourceCode);
    if (targetIdx === -1 || sourceIdx === -1) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng để gộp.' });
      return;
    }

    const target = store.orders[targetIdx];
    const source = store.orders[sourceIdx];

    // If one was cancelled and the other active, reconcile stock cleanly
    let nextProducts = store.products;
    if (source.status === 'Đã hủy' && target.status !== 'Đã hủy') {
      const stockRes = applyInventoryDelta(store.products, [], source.items);
      if (!stockRes.ok) {
        res.status(400).json({ error: stockRes.error });
        return;
      }
      nextProducts = stockRes.products;
    } else if (source.status !== 'Đã hủy' && target.status === 'Đã hủy') {
      const stockRes = applyInventoryDelta(store.products, source.items, []);
      if (stockRes.ok) nextProducts = stockRes.products;
    }

    const mergedMap = new Map<string, CartItem>();
    for (const item of [...target.items, ...source.items]) {
      const key = `${item.productId}__${item.variantId}`;
      const prev = mergedMap.get(key);
      if (prev) {
        mergedMap.set(key, { ...prev, quantity: prev.quantity + item.quantity });
      } else {
        mergedMap.set(key, { ...item, cartKey: key });
      }
    }

    const mergedItems = Array.from(mergedMap.values());
    const subtotal = mergedItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    const discount = target.discount + source.discount;
    const total = Math.max(0, subtotal - discount + target.shippingFee);
    const mergedNote = [target.customer.note, source.customer.note].filter(Boolean).join(' | ');

    const mergedOrder: StoredOrder = {
      ...target,
      items: mergedItems,
      subtotal,
      discount,
      total,
      customer: { ...target.customer, note: mergedNote },
      updatedAt: formatViNow(),
    };

    store.products = nextProducts;
    store.orders[targetIdx] = mergedOrder;
    store.orders = store.orders.filter((o) => o.orderCode.toUpperCase() !== sourceCode);
    saveStore(store);

    res.json({
      order: stripOrderSecret(mergedOrder),
      orders: sortOrdersAlphabetical(store.orders.map(stripOrderSecret)),
      products: store.products,
    });
  });

  // Delete / cancel order -> refills stock unless restoreStock=false
  app.delete('/api/admin/orders/:orderCode', requireAdmin, (req, res) => {
    const code = sanitizeText(req.params.orderCode, 40).toUpperCase().replace('#', '');
    const skipRestore = req.query.restoreStock === 'false';
    const store = readStore();
    const existing = store.orders.find((o) => o.orderCode.toUpperCase() === code);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return;
    }

    if (!skipRestore && existing.status !== 'Đã hủy') {
      const stockRes = applyInventoryDelta(store.products, existing.items, []);
      if (stockRes.ok) {
        store.products = stockRes.products;
      }
    }

    store.orders = store.orders.filter((o) => o.orderCode.toUpperCase() !== code);
    saveStore(store);
    res.json({
      ok: true,
      orders: sortOrdersAlphabetical(store.orders.map(stripOrderSecret)),
      products: store.products,
    });
  });

  // Admin categories, products & settings sync
  app.put('/api/admin/categories', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!Array.isArray(body.categories)) {
      res.status(400).json({ error: 'Danh sách danh mục không hợp lệ.' });
      return;
    }
    const store = readStore();
    const nextProducts = Array.isArray(body.products)
      ? (body.products as Product[]).map(recalculateProductTotals)
      : store.products;
    const nextCategories = normalizeCategories(body.categories, []);

    // Keep product categoryLabel in sync with updated category labels
    const catMap = new Map(nextCategories.map((c) => [c.id, c]));
    store.products = nextProducts.map((p) => {
      const matched = catMap.get(p.category);
      return matched ? { ...p, categoryLabel: matched.label } : p;
    });
    store.categories = nextCategories;
    saveStore(store);
    res.json({ categories: store.categories, products: store.products });
  });

  app.put('/api/admin/products', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!Array.isArray(body.products)) {
      res.status(400).json({ error: 'Danh sách sản phẩm không hợp lệ.' });
      return;
    }
    const store = readStore();
    store.products = (body.products as Product[]).map(recalculateProductTotals);
    store.categories = normalizeCategories(store.categories, store.products);
    saveStore(store);
    res.json({ categories: store.categories, products: store.products });
  });

  app.post('/api/admin/products/restore-defaults', requireAdmin, (_req, res) => {
    const store = readStore();
    const existingMap = new Map(store.products.map((p) => [p.id, p]));
    for (const defProd of CHIBOKI_PRODUCTS) {
      if (!existingMap.has(defProd.id)) {
        existingMap.set(defProd.id, recalculateProductTotals(defProd));
      }
    }
    store.products = Array.from(existingMap.values()).sort((a, b) => {
      const numA = parseInt(String(a.code || '').replace(/\D/g, ''), 10) || 999;
      const numB = parseInt(String(b.code || '').replace(/\D/g, ''), 10) || 999;
      return numA - numB;
    });
    store.categories = normalizeCategories(store.categories, store.products);
    saveStore(store);
    res.json({ categories: store.categories, products: store.products });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const store = readStore();
    const zaloPhone =
      typeof body.zaloPhone === 'string'
        ? sanitizeText(body.zaloPhone, 30) || store.settings.zaloPhone
        : store.settings.zaloPhone;
    const googleSheetUrl =
      typeof body.googleSheetUrl === 'string'
        ? sanitizeText(body.googleSheetUrl, 500)
        : store.settings.googleSheetUrl;

    if (!validateGoogleSheetUrl(googleSheetUrl)) {
      res.status(400).json({
        error: 'Link Google Apps Script phải bắt đầu bằng https://script.google.com/...',
      });
      return;
    }

    const checkoutForm =
      body.checkoutForm !== undefined
        ? normalizeCheckoutForm(body.checkoutForm)
        : store.settings.checkoutForm || DEFAULT_CHECKOUT_FORM_CONFIG;

    store.settings = { zaloPhone, googleSheetUrl, checkoutForm };
    saveStore(store);
    res.json({ settings: store.settings });
  });

  // Mount Vite middleware in dev or serve static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kiwi Squishy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
