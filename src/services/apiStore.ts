import type {
  CartItem,
  CategoryRecord,
  CheckoutFormConfig,
  OrderCustomer,
  OrderRecord,
  Product,
} from '../data/products';

const ADMIN_TOKEN_KEY = 'chiboki_admin_token_v1';

export function getSavedAdminToken(): string {
  try {
    return window.localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveAdminToken(token: string) {
  try {
    if (token) {
      window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {}
}

async function parseJsonSafe<T>(resp: Response): Promise<T> {
  const text = await resp.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('Máy chủ phản hồi dữ liệu không hợp lệ.');
  }
  if (!resp.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Lỗi máy chủ (${resp.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export interface BootstrapResponse {
  categories: CategoryRecord[];
  products: Product[];
  settings: {
    zaloPhone: string;
    googleSheetUrl: string;
    checkoutForm?: CheckoutFormConfig;
  };
  recentTracking: OrderRecord[];
}

export async function fetchBootstrapFromServer(): Promise<BootstrapResponse> {
  const resp = await fetch('/api/bootstrap', { cache: 'no-store' });
  return parseJsonSafe<BootstrapResponse>(resp);
}

export async function lookupOrderTrackingFromServer(
  orderCode: string
): Promise<OrderRecord | null> {
  const cleaned = orderCode.trim().toUpperCase().replace('#', '');
  if (!cleaned) return null;
  const resp = await fetch(`/api/tracking/${encodeURIComponent(cleaned)}`, {
    cache: 'no-store',
  });
  if (resp.status === 404) return null;
  const data = await parseJsonSafe<{ order: OrderRecord }>(resp);
  return data.order || null;
}

export async function placeOrderOnServer(payload: {
  orderCode?: string;
  createdAt?: string;
  items: CartItem[];
  customer: OrderCustomer;
  subtotal: number;
  shippingFee: number;
  shippingMethod: string;
  total: number;
  paymentMethod?: string;
}): Promise<{ order: OrderRecord; editToken: string; products: Product[] }> {
  const resp = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ order: OrderRecord; editToken: string; products: Product[] }>(resp);
}

export async function customerEditOrderOnServer(
  orderCode: string,
  editToken: string,
  payload: {
    customer: OrderCustomer;
    items: CartItem[];
    shippingFee?: number;
    shippingMethod?: string;
  }
): Promise<{ order: OrderRecord; products: Product[] }> {
  const resp = await fetch(`/api/orders/${encodeURIComponent(orderCode)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-order-edit-token': editToken,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ order: OrderRecord; products: Product[] }>(resp);
}

export async function fetchAdminStatusFromServer(): Promise<boolean> {
  const resp = await fetch('/api/admin/status', { cache: 'no-store' });
  const data = await parseJsonSafe<{ configured: boolean }>(resp);
  return Boolean(data.configured);
}

export async function verifyAdminTokenOnServer(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const resp = await fetch('/api/admin/me', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function adminLoginWithPasscode(passcode: string): Promise<string> {
  const resp = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await parseJsonSafe<{ token: string }>(resp);
  saveAdminToken(data.token);
  return data.token;
}

export async function adminSetupPasscode(passcode: string): Promise<string> {
  const resp = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await parseJsonSafe<{ token: string }>(resp);
  saveAdminToken(data.token);
  return data.token;
}

export async function adminLoginWithGoogleToken(idToken: string): Promise<string> {
  const resp = await fetch('/api/admin/google-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = await parseJsonSafe<{ token: string }>(resp);
  saveAdminToken(data.token);
  return data.token;
}

export async function adminLogoutOnServer(token: string): Promise<void> {
  try {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch {}
  saveAdminToken('');
}

export async function fetchAdminOrdersFromServer(token: string): Promise<{
  categories: CategoryRecord[];
  orders: OrderRecord[];
  products: Product[];
  settings?: BootstrapResponse['settings'];
}> {
  const resp = await fetch('/api/admin/orders', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  return parseJsonSafe<{
    categories: CategoryRecord[];
    orders: OrderRecord[];
    products: Product[];
    settings?: BootstrapResponse['settings'];
  }>(resp);
}

export async function saveAdminCategoriesOnServer(
  token: string,
  categories: CategoryRecord[],
  products?: Product[]
): Promise<{ categories: CategoryRecord[]; products: Product[] }> {
  const resp = await fetch('/api/admin/categories', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(products ? { categories, products } : { categories }),
  });
  return parseJsonSafe<{ categories: CategoryRecord[]; products: Product[] }>(resp);
}

export async function saveAdminProductsOnServer(
  token: string,
  products: Product[]
): Promise<{ categories: CategoryRecord[]; products: Product[] }> {
  const resp = await fetch('/api/admin/products', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ products }),
  });
  return parseJsonSafe<{ categories: CategoryRecord[]; products: Product[] }>(resp);
}

export async function restoreDefaultProductsOnServer(
  token: string
): Promise<{ categories: CategoryRecord[]; products: Product[] }> {
  const resp = await fetch('/api/admin/products/restore-defaults', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonSafe<{ categories: CategoryRecord[]; products: Product[] }>(resp);
}

export async function updateAdminOrderOnServer(
  token: string,
  order: OrderRecord
): Promise<{ order: OrderRecord; orders: OrderRecord[]; products: Product[] }> {
  const resp = await fetch(`/api/admin/orders/${encodeURIComponent(order.orderCode)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(order),
  });
  return parseJsonSafe<{ order: OrderRecord; orders: OrderRecord[]; products: Product[] }>(resp);
}

export async function mergeAdminOrdersOnServer(
  token: string,
  targetOrderCode: string,
  sourceOrderCode: string
): Promise<{ order: OrderRecord; orders: OrderRecord[]; products: Product[] }> {
  const resp = await fetch('/api/admin/orders/merge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ targetOrderCode, sourceOrderCode }),
  });
  return parseJsonSafe<{ order: OrderRecord; orders: OrderRecord[]; products: Product[] }>(resp);
}

export async function deleteAdminOrderOnServer(
  token: string,
  orderCode: string,
  options?: { restoreStock?: boolean }
): Promise<{ ok: boolean; orders: OrderRecord[]; products: Product[] }> {
  const qs = options?.restoreStock === false ? '?restoreStock=false' : '';
  const resp = await fetch(`/api/admin/orders/${encodeURIComponent(orderCode)}${qs}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonSafe<{ ok: boolean; orders: OrderRecord[]; products: Product[] }>(resp);
}

export async function saveAdminSettingsOnServer(
  token: string,
  settings: {
    zaloPhone: string;
    googleSheetUrl: string;
    checkoutForm?: CheckoutFormConfig;
  }
): Promise<BootstrapResponse['settings']> {
  const resp = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(settings),
  });
  const data = await parseJsonSafe<{ settings: BootstrapResponse['settings'] }>(resp);
  return data.settings;
}
