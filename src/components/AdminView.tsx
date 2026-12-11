import { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
  Check,
  CheckCircle2,
  PackageCheck,
  Truck,
  Clock,
  Phone,
  MessageCircle,
  Copy,
  ExternalLink,
  Table,
  RefreshCw,
  Users,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Minus,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  ArrowRightLeft,
  FolderOpen,
  Calendar,
} from 'lucide-react';
import {
  CartItem,
  CategoryRecord,
  CheckoutFormConfig,
  CheckoutFormFieldConfig,
  DEFAULT_CATEGORIES,
  DEFAULT_CHECKOUT_FORM_CONFIG,
  OrderRecord,
  Product,
  ProductVariant,
  ShippingOptionConfig,
} from '../data/products';
import { formatVND } from '../utils/format';
import { GOOGLE_APPS_SCRIPT_TEMPLATE, sendOrderToGoogleSheet } from '../utils/syncGoogleSheet';
import { StudioImage } from './StudioImage';

interface AdminViewProps {
  products: Product[];
  categories?: CategoryRecord[];
  orders: OrderRecord[];
  onUpdateProduct: (updated: Product) => void;
  onUpdateProductsBulk?: (updatedProducts: Product[]) => void;
  onSaveCategories?: (
    categories: CategoryRecord[],
    updatedProducts?: Product[]
  ) => Promise<void> | void;
  onAddProduct: (newProd: Product) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateOrderStatus: (orderCode: string, newStatus: OrderRecord['status']) => Promise<void> | void;
  onUpdateOrderStatusBulk?: (
    orderCodes: string[],
    newStatus: OrderRecord['status']
  ) => Promise<void> | void;
  onUpdateOrder: (updated: OrderRecord) => Promise<void> | void;
  onMergeOrders?: (targetOrderCode: string, sourceOrderCode: string) => Promise<void> | void;
  onDeleteOrder: (
    orderCode: string,
    options?: { restoreStock?: boolean }
  ) => Promise<void> | void;
  onDeleteOrdersBulk?: (
    orderCodes: string[],
    options?: { restoreStock?: boolean }
  ) => Promise<void> | void;
  onRefreshOrders?: () => Promise<void> | void;
  isRefreshingOrders?: boolean;
  onCloseAdmin: () => void;
  onLogoutAdmin: () => void;
  googleSheetUrl: string;
  onSaveGoogleSheetUrl: (url: string) => void;
  zaloPhone: string;
  onSaveZaloPhone: (phone: string) => void;
  checkoutFormConfig: CheckoutFormConfig;
  onSaveCheckoutForm: (config: CheckoutFormConfig) => void;
  isCatalogSyncedToFirebase?: boolean;
  firebaseProductCount?: number;
  defaultProductCount?: number;
  firebaseSyncError?: string;
  isSyncingFirebase?: boolean;
  onForceSyncFirebase?: () => Promise<void> | void;
  onRestoreDefaultProducts?: () => Promise<void> | void;
}

function getLastWord(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1] || '';
}

function getLocalTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateKeyVN(dateKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return dateKey;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function extractOrderDateInfo(createdAt: string): {
  dateKey: string;
  displayDate: string;
  shortDisplayDate: string;
  timestamp: number;
} {
  const raw = (createdAt || '').trim();
  // Match DD/MM/YYYY with optional HH:mm
  const vnMatch = /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[^\d]*(\d{1,2}):(\d{2}))?/.exec(raw);
  if (vnMatch) {
    const day = Number(vnMatch[1]);
    const month = Number(vnMatch[2]);
    const year = Number(vnMatch[3]);
    const hour = vnMatch[4] ? Number(vnMatch[4]) : 0;
    const min = vnMatch[5] ? Number(vnMatch[5]) : 0;
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return {
      dateKey: `${year}-${mm}-${dd}`,
      displayDate: `${dd}/${mm}/${year}`,
      shortDisplayDate: `${dd}/${mm}`,
      timestamp: new Date(year, month - 1, day, hour, min).getTime(),
    };
  }

  const isoMatch = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return {
      dateKey: `${year}-${mm}-${dd}`,
      displayDate: `${dd}/${mm}/${year}`,
      shortDisplayDate: `${dd}/${mm}`,
      timestamp: new Date(year, month - 1, day).getTime(),
    };
  }

  if (raw.toLowerCase().includes('hôm nay')) {
    const todayKey = getLocalTodayKey();
    const parts = todayKey.split('-');
    return {
      dateKey: todayKey,
      displayDate: `${parts[2]}/${parts[1]}/${parts[0]}`,
      shortDisplayDate: `${parts[2]}/${parts[1]}`,
      timestamp: Date.now(),
    };
  }

  return {
    dateKey: '0000-00-00',
    displayDate: 'Ngày khác',
    shortDisplayDate: 'Khác',
    timestamp: 0,
  };
}

function slugifyCategory(input: string): string {
  const noAccent = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
  const cleaned = noAccent
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return cleaned || `cat-${Date.now()}`;
}

function compressImageToDataUrl(file: File, maxDim = 420, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 220000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function AdminView({
  products,
  categories = DEFAULT_CATEGORIES,
  orders,
  onUpdateProduct,
  onUpdateProductsBulk,
  onSaveCategories,
  onAddProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onUpdateOrderStatusBulk,
  onUpdateOrder,
  onMergeOrders,
  onDeleteOrder,
  onDeleteOrdersBulk,
  onRefreshOrders,
  isRefreshingOrders = false,
  onCloseAdmin,
  onLogoutAdmin,
  googleSheetUrl,
  onSaveGoogleSheetUrl,
  zaloPhone,
  onSaveZaloPhone,
  checkoutFormConfig,
  onSaveCheckoutForm,
  isCatalogSyncedToFirebase = true,
  firebaseProductCount = 0,
  defaultProductCount = 8,
  firebaseSyncError = '',
  isSyncingFirebase = false,
  onForceSyncFirebase,
  onRestoreDefaultProducts,
}: AdminViewProps) {
  const [activeMainTab, setActiveMainTab] = useState<
    'products' | 'categories' | 'orders' | 'form' | 'settings'
  >('products');
  const [search, setSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedOrderCodes, setSelectedOrderCodes] = useState<string[]>([]);
  const [bulkTargetCategoryId, setBulkTargetCategoryId] = useState<string>(
    categories[0]?.id || 'chiboki'
  );

  // Category Management State
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(
    categories[0]?.id || 'chiboki'
  );
  const [showCreateCategoryForm, setShowCreateCategoryForm] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCatDraft, setEditCatDraft] = useState<CategoryRecord | null>(null);
  const [mergeSourceCatId, setMergeSourceCatId] = useState<string | null>(null);
  const [mergeTargetCatId, setMergeTargetCatId] = useState<string>('');
  const [mergeDeleteSource, setMergeDeleteSource] = useState<boolean>(true);
  const [addProdPickByCat, setAddProdPickByCat] = useState<Record<string, string>>({});
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'shipping' | 'completed' | 'cancelled'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSort, setOrderSort] = useState<'name-asc' | 'given-asc' | 'newest'>('name-asc');
  const [collapsedOrderDays, setCollapsedOrderDays] = useState<Record<string, boolean>>({});
  const [revenueMode, setRevenueMode] = useState<'auto' | 'manual'>('auto');
  const [autoRevenuePeriod, setAutoRevenuePeriod] = useState<'all' | 'today' | '7d' | 'month'>('all');
  const [manualRevFrom, setManualRevFrom] = useState<string>(() => getLocalTodayKey());
  const [manualRevTo, setManualRevTo] = useState<string>(() => getLocalTodayKey());
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editTab, setEditTab] = useState<'info' | 'variants'>('info');
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);
  const [galleryImageUrlInput, setGalleryImageUrlInput] = useState('');
  const [variantImageUrlInput, setVariantImageUrlInput] = useState('');

  // Full Order Editor State
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [orderAddProdId, setOrderAddProdId] = useState<string>(products[0]?.id || '');
  const [orderAddVarId, setOrderAddVarId] = useState<string>(products[0]?.variants[0]?.id || '');
  const [orderAddQty, setOrderAddQty] = useState<number>(1);
  const [isSavingOrderEdit, setIsSavingOrderEdit] = useState(false);

  const [localZalo, setLocalZalo] = useState(zaloPhone || '0768418568');
  const [localSheetUrl, setLocalSheetUrl] = useState(googleSheetUrl || '');
  const [localFormConfig, setLocalFormConfig] = useState<CheckoutFormConfig>(
    () => checkoutFormConfig || DEFAULT_CHECKOUT_FORM_CONFIG
  );
  const [isTestingSheet, setIsTestingSheet] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDeleteOrderCode, setConfirmDeleteOrderCode] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    setLocalFormConfig(checkoutFormConfig || DEFAULT_CHECKOUT_FORM_CONFIG);
  }, [checkoutFormConfig]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryRecord>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  useEffect(() => {
    if (categories.length > 0 && !categoryMap.has(bulkTargetCategoryId)) {
      setBulkTargetCategoryId(categories[0].id);
    }
  }, [categories, categoryMap, bulkTargetCategoryId]);

  const filteredProducts = products.filter((p) => {
    if (productCategoryFilter !== 'all' && p.category !== productCategoryFilter) {
      return false;
    }
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const matchBasic =
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.categoryLabel.toLowerCase().includes(q);
    const matchVariant = p.variants.some((v) => v.label.toLowerCase().includes(q));
    return matchBasic || matchVariant;
  });

  // Count how many orders share the exact same customer fullName (case-insensitive)
  const customerNameCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) {
      const key = o.customer.fullName.trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const list = orders.filter((o) => {
      if (orderFilter === 'pending' && o.status !== 'Đang chuẩn bị hàng') return false;
      if (orderFilter === 'shipping' && o.status !== 'Đang giao hàng') return false;
      if (orderFilter === 'completed' && o.status !== 'Đã giao thành công') return false;
      if (orderFilter === 'cancelled' && o.status !== 'Đã hủy') return false;

      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          o.orderCode.toLowerCase().includes(q) ||
          o.customer.fullName.toLowerCase().includes(q) ||
          o.customer.phone.toLowerCase().includes(q) ||
          o.customer.address.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (orderSort === 'newest') {
      return [...list].sort(
        (a, b) =>
          extractOrderDateInfo(b.createdAt).timestamp -
          extractOrderDateInfo(a.createdAt).timestamp
      );
    }

    return [...list].sort((a, b) => {
      if (orderSort === 'given-asc') {
        const cmpLast = getLastWord(a.customer.fullName).localeCompare(
          getLastWord(b.customer.fullName),
          'vi',
          { sensitivity: 'base' }
        );
        if (cmpLast !== 0) return cmpLast;
      }
      const cmpFull = a.customer.fullName
        .trim()
        .localeCompare(b.customer.fullName.trim(), 'vi', { sensitivity: 'base' });
      if (cmpFull !== 0) return cmpFull;
      return a.customer.phone.localeCompare(b.customer.phone, 'vi');
    });
  }, [orders, orderFilter, orderSearch, orderSort]);

  const todayDateKey = getLocalTodayKey();

  const groupedOrdersByDay = useMemo(() => {
    const groupsMap = new Map<
      string,
      {
        dateKey: string;
        displayDate: string;
        shortDisplayDate: string;
        isToday: boolean;
        orders: OrderRecord[];
        pendingCount: number;
        dayRevenue: number;
      }
    >();

    for (const ord of filteredOrders) {
      const info = extractOrderDateInfo(ord.createdAt);
      let group = groupsMap.get(info.dateKey);
      if (!group) {
        group = {
          dateKey: info.dateKey,
          displayDate: info.displayDate,
          shortDisplayDate: info.shortDisplayDate,
          isToday: info.dateKey === todayDateKey,
          orders: [],
          pendingCount: 0,
          dayRevenue: 0,
        };
        groupsMap.set(info.dateKey, group);
      }
      group.orders.push(ord);
      if (ord.status === 'Đang chuẩn bị hàng') {
        group.pendingCount += 1;
      }
      if (ord.status !== 'Đã hủy') {
        group.dayRevenue += ord.total;
      }
    }

    return Array.from(groupsMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [filteredOrders, todayDateKey]);

  const pendingCount = orders.filter((o) => o.status === 'Đang chuẩn bị hàng').length;
  const shippingCount = orders.filter((o) => o.status === 'Đang giao hàng').length;
  const completedCount = orders.filter((o) => o.status === 'Đã giao thành công').length;
  const cancelledCount = orders.filter((o) => o.status === 'Đã hủy').length;

  const revenueSummary = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'Đã hủy');

    if (revenueMode === 'manual') {
      const hasFrom = Boolean(manualRevFrom);
      const hasTo = Boolean(manualRevTo);
      const lowBound =
        hasFrom && hasTo && manualRevFrom > manualRevTo ? manualRevTo : manualRevFrom;
      const highBound =
        hasFrom && hasTo && manualRevFrom > manualRevTo ? manualRevFrom : manualRevTo;

      const matched = validOrders.filter((o) => {
        const { dateKey } = extractOrderDateInfo(o.createdAt);
        if (dateKey === '0000-00-00') return !hasFrom && !hasTo;
        if (lowBound && dateKey < lowBound) return false;
        if (highBound && dateKey > highBound) return false;
        return true;
      });

      const rangeText =
        lowBound && highBound
          ? lowBound === highBound
            ? `Ngày ${formatDateKeyVN(lowBound)}`
            : `${formatDateKeyVN(lowBound)} → ${formatDateKeyVN(highBound)}`
          : lowBound
          ? `Từ ${formatDateKeyVN(lowBound)} trở đi`
          : highBound
          ? `Đến ${formatDateKeyVN(highBound)}`
          : 'Tất cả thời gian';

      return {
        amount: matched.reduce((sum, o) => sum + o.total, 0),
        count: matched.length,
        label: rangeText,
      };
    }

    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const sevenDaysKey = `${sevenDaysAgo.getFullYear()}-${String(
      sevenDaysAgo.getMonth() + 1
    ).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

    const matched = validOrders.filter((o) => {
      if (autoRevenuePeriod === 'all') return true;
      const { dateKey } = extractOrderDateInfo(o.createdAt);
      if (autoRevenuePeriod === 'today') return dateKey === todayDateKey;
      if (autoRevenuePeriod === '7d') return dateKey >= sevenDaysKey && dateKey <= todayDateKey;
      if (autoRevenuePeriod === 'month') return dateKey.startsWith(monthPrefix);
      return true;
    });

    const periodLabel =
      autoRevenuePeriod === 'today'
        ? 'Hôm nay'
        : autoRevenuePeriod === '7d'
        ? '7 ngày gần nhất'
        : autoRevenuePeriod === 'month'
        ? 'Tháng này'
        : 'Tất cả thời gian';

    return {
      amount: matched.reduce((sum, o) => sum + o.total, 0),
      count: matched.length,
      label: periodLabel,
    };
  }, [orders, revenueMode, autoRevenuePeriod, manualRevFrom, manualRevTo, todayDateKey]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    onUpdateProduct(editingProduct);
    setEditingProduct(null);
    showToast('Đã cập nhật sản phẩm thành công!');
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
    showToast('Đã sao chép mã Google Apps Script!');
  };

  const handleTestGoogleSheet = async () => {
    if (!localSheetUrl.trim()) {
      showToast('Vui lòng nhập link Webhook Google Sheet trước!');
      return;
    }
    setIsTestingSheet(true);
    const testOrder: OrderRecord = {
      orderCode: 'TEST-' + Math.floor(1000 + Math.random() * 9000),
      createdAt: 'Hôm nay',
      status: 'Đang chuẩn bị hàng',
      paymentMethod: 'zalo',
      items: [
        {
          cartKey: 'test-1',
          productId: 'sp-1',
          name: 'Chiboki Đơn Hàng Mẫu Test',
          image: '/assets/products/sp1_img_0.jpg',
          variantId: 'v1',
          variantLabel: 'Kiểm tra kết nối',
          unitPrice: 150000,
          quantity: 1,
        },
      ],
      subtotal: 150000,
      discount: 0,
      shippingFee: 0,
      total: 150000,
      customer: {
        fullName: 'Khách Test Google Sheet',
        phone: '0901234567',
        address: 'Số 1 đường Thử Nghiệm',
        city: 'TP.HCM',
        note: 'Đơn test tự động từ web',
      },
    };

    const ok = await sendOrderToGoogleSheet(localSheetUrl, testOrder);
    setIsTestingSheet(false);
    if (ok) {
      showToast('Đã gửi đơn test lên Google Sheet! Hãy mở file kiểm tra.');
    } else {
      showToast('Không thể gửi. Vui lòng kiểm tra lại link Webhook.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-xl bg-[#2B4B15] text-white shadow-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#BEF264]" />
          <span>{toast}</span>
        </div>
      )}

      {(!isCatalogSyncedToFirebase || firebaseProductCount < products.length || Boolean(firebaseSyncError)) && onForceSyncFirebase && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1 text-amber-950">
            <p className="font-bold">
              {firebaseSyncError
                ? '⚠️ Lỗi đồng bộ kho hàng lên Firebase'
                : firebaseProductCount > 0 && firebaseProductCount < products.length
                ? `⚠️ Kho Firebase mới có ${firebaseProductCount}/${products.length} sản phẩm`
                : '⚠️ Kho sản phẩm trên Firebase chưa được đồng bộ'}
            </p>
            <p className="text-amber-900">
              {firebaseSyncError ||
                'Bấm nút bên cạnh để đẩy đầy đủ toàn bộ sản phẩm lên Firebase cho khách hàng bên ngoài.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncingFirebase}
            onClick={async () => {
              try {
                await onForceSyncFirebase();
                showToast('Đã đồng bộ toàn bộ kho sản phẩm lên Firebase thành công!');
              } catch {
                // Error already surfaced in the banner above
              }
            }}
            className="px-4 py-2.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-bold rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
          >
            {isSyncingFirebase ? 'Đang đồng bộ...' : 'Đồng bộ kho lên Firebase ngay'}
          </button>
        </div>
      )}

      {/* Top Admin Sub-bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[#E2E7DB]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCloseAdmin}
            className="px-4 py-2 text-xs font-semibold bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB] rounded-lg transition-colors cursor-pointer"
          >
            ← Xem cửa hàng
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const { runLoadTestSeed40Orders } = await import('../utils/loadTest');
                const res = await runLoadTestSeed40Orders();
                showToast(`Đã test tạo thành công ${res.createdCount} đơn hàng mô phỏng (PC & Mobile)!`);
                if (onRefreshOrders) await onRefreshOrders();
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Lỗi test tải đơn hàng.');
              }
            }}
            className="px-3.5 py-2 text-xs font-bold text-[#2B4B15] bg-[#ECF3E1] hover:bg-[#dceac8] border border-[#cde0ba] rounded-lg cursor-pointer"
            title="Tự động tạo 40 đơn hàng giả lập từ PC & Mobile"
          >
            ⚡ Test 40 đơn tự động
          </button>
          {confirmLogout ? (
            <div className="flex items-center gap-1.5 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
              <span className="text-[11px] font-semibold text-red-800">Thoát quản trị?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmLogout(false);
                  onLogoutAdmin();
                }}
                className="px-2.5 py-1 text-[11px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
              >
                Đăng xuất
              </button>
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="px-2 py-1 text-[11px] text-gray-700 hover:bg-gray-200 rounded cursor-pointer"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="px-4 py-2 text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 rounded-lg transition-colors cursor-pointer"
            >
              Đăng xuất
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveMainTab('products')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeMainTab === 'products'
                ? 'bg-[#2B4B15] text-white'
                : 'bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB]'
            }`}
          >
            Sản phẩm ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('categories')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeMainTab === 'categories'
                ? 'bg-[#2B4B15] text-white'
                : 'bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB]'
            }`}
          >
            Danh mục sản phẩm ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('orders')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors relative cursor-pointer ${
              activeMainTab === 'orders'
                ? 'bg-[#2B4B15] text-white'
                : 'bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB]'
            }`}
          >
            <span>Đơn tiếp nhận</span>
            {pendingCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 bg-red-500 text-white text-[10px] font-bold rounded-full">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('form')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeMainTab === 'form'
                ? 'bg-[#2B4B15] text-white'
                : 'bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB]'
            }`}
          >
            Biểu mẫu đặt đơn
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('settings')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              activeMainTab === 'settings'
                ? 'bg-[#2B4B15] text-white'
                : 'bg-[#F2F5EE] text-[#1A1E17] hover:bg-[#E2E7DB]'
            }`}
          >
            Cài đặt &amp; Google Sheet
          </button>
        </div>
      </div>

      {/* TAB 1: SẢN PHẨM */}
      {activeMainTab === 'products' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h1 className="font-display text-xl font-bold text-[#1A1E17]">QUẢN LÝ SẢN PHẨM</h1>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#555D4E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên hoặc mã SP..."
                  className="pl-9 pr-4 py-2 text-xs bg-white border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15]"
                />
              </div>
              <select
                value={productCategoryFilter}
                onChange={(e) => setProductCategoryFilter(e.target.value)}
                aria-label="Lọc theo danh mục"
                className="px-3 py-2 text-xs font-semibold bg-white border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15] cursor-pointer"
              >
                <option value="all">Tất cả danh mục ({products.length})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({products.filter((p) => p.category === cat.id).length})
                  </option>
                ))}
              </select>
              {onRestoreDefaultProducts && products.length < defaultProductCount && (
                <button
                  type="button"
                  disabled={isSyncingFirebase}
                  onClick={async () => {
                    try {
                      await onRestoreDefaultProducts();
                      showToast(`Đã khôi phục đủ ${defaultProductCount} sản phẩm gốc!`);
                    } catch {
                      // error shown in banner
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#2B4B15] bg-[#ECF3E1] hover:bg-[#d9ebc2] border border-[#cde0ba] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục đủ {defaultProductCount} SP gốc</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const defaultCat =
                    categories.find((c) => c.id === productCategoryFilter) ||
                    categories[0] ||
                    DEFAULT_CATEGORIES[0];
                  const newP: Product = {
                    id: `sp-${Date.now()}`,
                    code: `SP${products.length + 1}`,
                    slug: `san-pham-moi-${Date.now()}`,
                    name: 'Sản phẩm Squishy mới',
                    category: defaultCat.id,
                    categoryLabel: defaultCat.label,
                    scent: 'Hương tự nhiên',
                    material: 'Silicone Taba',
                    reboundSeconds: '10s',
                    softnessRating: 9,
                    dimensions: '10 × 10 cm',
                    priceMin: 140000,
                    priceMax: 160000,
                    stock: 50,
                    status: 'Hoạt động',
                    image: '/assets/products/sp1_img_0.jpg',
                    galleryImages: ['/assets/products/sp1_img_0.jpg'],
                    description: 'Mô tả sản phẩm mới.',
                    careNote: 'Bảo quản nơi khô ráo.',
                    variants: [{ id: 'v-new', label: 'Mặc định', price: 140000, stock: 50 }],
                  };
                  onAddProduct(newP);
                  setEditingProduct(newP);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Thêm sản phẩm</span>
              </button>
            </div>
          </div>

          {/* Bulk Move Bar when products are checked */}
          {selectedProductIds.length > 0 && (
            <div className="p-3.5 rounded-xl bg-[#ECF3E1] border border-[#cde0ba] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#1A1E17]">
                <span>Đã chọn {selectedProductIds.length} sản phẩm</span>
                <button
                  type="button"
                  onClick={() => setSelectedProductIds([])}
                  className="text-[#555D4E] hover:text-[#1A1E17] underline cursor-pointer font-normal"
                >
                  Bỏ chọn
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#555D4E]">Chuyển / gộp qua danh mục:</span>
                <select
                  value={bulkTargetCategoryId}
                  onChange={(e) => setBulkTargetCategoryId(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-[#E2E7DB] rounded-lg font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.label})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const targetCat = categoryMap.get(bulkTargetCategoryId);
                    if (!targetCat) return;
                    const idSet = new Set(selectedProductIds);
                    const updatedAll = products.map((p) =>
                      idSet.has(p.id)
                        ? { ...p, category: targetCat.id, categoryLabel: targetCat.label }
                        : p
                    );
                    if (onUpdateProductsBulk) {
                      onUpdateProductsBulk(updatedAll);
                    } else {
                      updatedAll.filter((p) => idSet.has(p.id)).forEach((p) => onUpdateProduct(p));
                    }
                    showToast(
                      `Đã chuyển ${selectedProductIds.length} sản phẩm sang "${targetCat.name}"!`
                    );
                    setSelectedProductIds([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-bold rounded-lg cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Chuyển ngay</span>
                </button>
              </div>
            </div>
          )}

          {/* Product Table */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F2F5EE] border-b border-[#E2E7DB] text-[#555D4E]">
                <tr>
                  <th className="p-3 w-12 text-center">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      checked={
                        filteredProducts.length > 0 &&
                        filteredProducts.every((p) => selectedProductIds.includes(p.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedProductIds(filteredProducts.map((p) => p.id));
                        } else {
                          setSelectedProductIds([]);
                        }
                      }}
                      className="accent-[#2B4B15] cursor-pointer"
                    />
                  </th>
                  <th className="p-3">Mã SP</th>
                  <th className="p-3">Tên sản phẩm</th>
                  <th className="p-3">Danh mục</th>
                  <th className="p-3">Giá bán</th>
                  <th className="p-3">Tồn kho</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E7DB]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-xs text-[#555D4E] space-y-3">
                      <p className="font-semibold text-[#1A1E17]">
                        {products.length === 0
                          ? 'Danh sách sản phẩm hiện đang trống.'
                          : 'Không tìm thấy sản phẩm khớp với bộ lọc hiện tại.'}
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        {(search.trim() || productCategoryFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch('');
                              setProductCategoryFilter('all');
                            }}
                            className="px-3.5 py-2 bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#1A1E17] font-semibold rounded-lg cursor-pointer"
                          >
                            Xóa bộ lọc
                          </button>
                        )}
                        {onRestoreDefaultProducts && products.length === 0 && (
                          <button
                            type="button"
                            disabled={isSyncingFirebase}
                            onClick={async () => {
                              try {
                                await onRestoreDefaultProducts();
                                showToast('Đã khôi phục 8 sản phẩm gốc!');
                              } catch {
                                // error shown in banner
                              }
                            }}
                            className="px-4 py-2 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-bold rounded-lg cursor-pointer disabled:opacity-60"
                          >
                            Khôi phục 8 sản phẩm gốc
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((prod) => (
                    <tr key={prod.id} className="hover:bg-[#FAFBF8]">
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Chọn ${prod.name}`}
                          checked={selectedProductIds.includes(prod.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedProductIds((prev) =>
                                prev.includes(prod.id) ? prev : [...prev, prod.id]
                              );
                            } else {
                              setSelectedProductIds((prev) => prev.filter((id) => id !== prod.id));
                            }
                          }}
                          className="accent-[#2B4B15] cursor-pointer"
                        />
                      </td>
                      <td className="p-3 font-mono font-bold text-[#1A1E17]">{prod.code}</td>
                      <td className="p-3 flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB] shrink-0">
                          <StudioImage src={prod.image} alt={prod.name} className="w-full h-full object-cover" />
                        </div>
                        <span className="font-semibold text-[#1A1E17]">{prod.name}</span>
                      </td>
                      <td className="p-3">
                        <select
                          value={prod.category}
                          aria-label={`Đổi danh mục cho ${prod.name}`}
                          onChange={(e) => {
                            const nextCat = categoryMap.get(e.target.value);
                            if (!nextCat) return;
                            onUpdateProduct({
                              ...prod,
                              category: nextCat.id,
                              categoryLabel: nextCat.label,
                            });
                            showToast(`Đã chuyển "${prod.name}" vào "${nextCat.label}"!`);
                          }}
                          className="px-2 py-1 text-xs font-medium bg-[#F2F5EE] border border-[#E2E7DB] rounded-md cursor-pointer focus:outline-none focus:border-[#2B4B15]"
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3 tabular-nums font-medium">
                        {prod.priceMin === prod.priceMax
                          ? formatVND(prod.priceMin)
                          : `${formatVND(prod.priceMin)} - ${formatVND(prod.priceMax)}`}
                      </td>
                      <td className="p-3 tabular-nums">{prod.stock}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-medium ${
                            prod.status === 'Hoạt động'
                              ? 'bg-[#ECF3E1] text-[#3F6212]'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {prod.status}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(prod)}
                          aria-label={`Sửa ${prod.name}`}
                          className="p-1.5 text-[#555D4E] hover:text-[#2B4B15] bg-[#F2F5EE] rounded cursor-pointer inline-block"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(prod.id)}
                          aria-label={`Xóa ${prod.name}`}
                          className="p-1.5 text-[#555D4E] hover:text-red-600 bg-[#F2F5EE] rounded cursor-pointer inline-block"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DANH MỤC SẢN PHẨM (Tạo, xem sản phẩm bên trong, chuyển/gộp sản phẩm) */}
      {activeMainTab === 'categories' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#1A1E17]">
                QUẢN LÝ DANH MỤC SẢN PHẨM
              </h1>
              <p className="text-xs text-[#555D4E] mt-1">
                Bấm trực tiếp vào từng danh mục để xem các sản phẩm bên trong, thêm/chuyển sản phẩm qua lại hoặc gộp danh mục.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateCategoryForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer shrink-0"
            >
              <FolderPlus className="w-4 h-4" />
              <span>{showCreateCategoryForm ? 'Đóng khung tạo mới' : '+ Tạo danh mục mới'}</span>
            </button>
          </div>

          {/* Create Category Inline Card */}
          {showCreateCategoryForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanName = newCatName.trim();
                const cleanLabel = newCatLabel.trim() || cleanName.toUpperCase();
                if (!cleanName) {
                  showToast('Vui lòng nhập tên danh mục!');
                  return;
                }
                let candidateId = slugifyCategory(cleanLabel || cleanName);
                if (candidateId === 'all' || categoryMap.has(candidateId)) {
                  candidateId = `${candidateId}-${Date.now().toString().slice(-4)}`;
                }
                const nextCat: CategoryRecord = {
                  id: candidateId,
                  name: cleanName,
                  label: cleanLabel,
                  description: newCatDesc.trim(),
                  active: true,
                };
                const nextCategories = [...categories, nextCat];
                if (onSaveCategories) {
                  await onSaveCategories(nextCategories);
                }
                setNewCatName('');
                setNewCatLabel('');
                setNewCatDesc('');
                setShowCreateCategoryForm(false);
                setExpandedCategoryId(nextCat.id);
                showToast(`Đã tạo danh mục "${nextCat.name}"!`);
              }}
              className="bg-white rounded-xl border border-[#cde0ba] p-5 shadow-xs space-y-4 text-xs"
            >
              <h2 className="font-display text-sm font-bold text-[#1A1E17]">
                Tạo danh mục sản phẩm mới
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tên danh mục (Tiêu đề lớn) *</label>
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="VD: TABA SILICONE MỀM"
                    className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nhãn nút lọc ngoài web *</label>
                  <input
                    type="text"
                    required
                    value={newCatLabel}
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    placeholder="VD: TABA"
                    className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mô tả ngắn (tuỳ chọn)</label>
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="VD: Các mẫu squishy silicon siêu mềm..."
                    className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateCategoryForm(false)}
                  className="px-4 py-2 bg-[#F2F5EE] hover:bg-[#E2E7DB] rounded-lg font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#2B4B15] hover:bg-[#3F6212] text-white rounded-lg font-semibold cursor-pointer"
                >
                  Lưu danh mục mới
                </button>
              </div>
            </form>
          )}

          {/* Category Cards List */}
          <div className="space-y-4">
            {categories.map((cat) => {
              const catProducts = products.filter((p) => p.category === cat.id);
              const otherProducts = products.filter((p) => p.category !== cat.id);
              const totalStockInCat = catProducts.reduce((sum, p) => sum + (p.stock || 0), 0);
              const isExpanded = expandedCategoryId === cat.id;
              const isEditingThis = editingCategoryId === cat.id && editCatDraft;
              const isMergingThis = mergeSourceCatId === cat.id;
              const otherCategories = categories.filter((c) => c.id !== cat.id);

              return (
                <div
                  key={cat.id}
                  className="bg-white rounded-xl border border-[#E2E7DB] shadow-xs overflow-hidden"
                >
                  {/* Clickable Category Header */}
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-[#FAFBF8] transition-colors">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCategoryId((curr) => (curr === cat.id ? null : cat.id))
                      }
                      className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <span className="mt-0.5 w-7 h-7 rounded-lg bg-[#F2F5EE] flex items-center justify-center text-[#2B4B15] shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-[#1A1E17]">
                            {cat.name}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#F2F5EE] text-[#2B4B15] rounded">
                            Nhãn: {cat.label}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                              cat.active
                                ? 'text-[#3F6212] bg-[#ECF3E1]'
                                : 'text-gray-600 bg-gray-100'
                            }`}
                          >
                            {cat.active ? 'Đang hiển thị' : 'Đang ẩn'}
                          </span>
                        </div>
                        <p className="text-xs text-[#555D4E] mt-1">
                          {cat.description ? `${cat.description} · ` : ''}
                          <strong className="text-[#1A1E17]">{catProducts.length} sản phẩm</strong>
                          {' · '}
                          Tổng tồn kho: {totalStockInCat}
                        </p>
                      </div>
                    </button>

                    {/* Category Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCategoryId((curr) => (curr === cat.id ? null : cat.id))
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#ECF3E1] hover:bg-[#d9ebc2] text-[#2B4B15] font-semibold rounded-lg cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>{isExpanded ? 'Thu gọn' : `Xem ${catProducts.length} SP`}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategoryId(cat.id);
                          setEditCatDraft({ ...cat });
                          setMergeSourceCatId(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#1A1E17] font-semibold rounded-lg cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>

                      {otherCategories.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMergeSourceCatId((curr) => (curr === cat.id ? null : cat.id));
                            setMergeTargetCatId(otherCategories[0].id);
                            setEditingCategoryId(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#2B4B15] font-semibold rounded-lg cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Gộp / Chuyển cả nhóm</span>
                        </button>
                      )}

                      {categories.length > 1 &&
                        (confirmDeleteCatId === cat.id ? (
                          <div className="flex items-center gap-1 bg-red-50 px-2 py-1 rounded-lg border border-red-200">
                            <button
                              type="button"
                              onClick={async () => {
                                const fallbackCat = otherCategories[0];
                                const nextCats = categories.filter((c) => c.id !== cat.id);
                                const nextProducts =
                                  catProducts.length > 0 && fallbackCat
                                    ? products.map((p) =>
                                        p.category === cat.id
                                          ? {
                                              ...p,
                                              category: fallbackCat.id,
                                              categoryLabel: fallbackCat.label,
                                            }
                                          : p
                                      )
                                    : products;
                                if (onSaveCategories) {
                                  await onSaveCategories(nextCats, nextProducts);
                                }
                                setConfirmDeleteCatId(null);
                                showToast(
                                  catProducts.length > 0 && fallbackCat
                                    ? `Đã xóa "${cat.name}" và chuyển ${catProducts.length} SP sang "${fallbackCat.label}".`
                                    : `Đã xóa danh mục "${cat.name}".`
                                );
                              }}
                              className="px-2 py-0.5 bg-red-600 text-white font-bold rounded cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(null)}
                              className="px-2 py-0.5 text-gray-700 hover:bg-gray-200 rounded cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(cat.id)}
                            className="p-1.5 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                            title="Xóa danh mục"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Inline Edit Category Panel */}
                  {isEditingThis && editCatDraft && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const nextCats = categories.map((c) =>
                          c.id === cat.id ? editCatDraft : c
                        );
                        const nextProds = products.map((p) =>
                          p.category === cat.id
                            ? { ...p, categoryLabel: editCatDraft.label }
                            : p
                        );
                        if (onSaveCategories) {
                          await onSaveCategories(nextCats, nextProds);
                        }
                        setEditingCategoryId(null);
                        setEditCatDraft(null);
                        showToast(`Đã cập nhật danh mục "${editCatDraft.name}"!`);
                      }}
                      className="p-4 bg-[#FAFBF8] border-t border-[#E2E7DB] space-y-3 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">Tên danh mục</label>
                          <input
                            type="text"
                            required
                            value={editCatDraft.name}
                            onChange={(e) =>
                              setEditCatDraft({ ...editCatDraft, name: e.target.value })
                            }
                            className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Nhãn nút lọc</label>
                          <input
                            type="text"
                            required
                            value={editCatDraft.label}
                            onChange={(e) =>
                              setEditCatDraft({ ...editCatDraft, label: e.target.value })
                            }
                            className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Mô tả</label>
                          <input
                            type="text"
                            value={editCatDraft.description || ''}
                            onChange={(e) =>
                              setEditCatDraft({ ...editCatDraft, description: e.target.value })
                            }
                            className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                          <input
                            type="checkbox"
                            checked={editCatDraft.active}
                            onChange={(e) =>
                              setEditCatDraft({ ...editCatDraft, active: e.target.checked })
                            }
                            className="accent-[#2B4B15]"
                          />
                          <span>Hiển thị danh mục này ngoài trang bán hàng</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryId(null);
                              setEditCatDraft(null);
                            }}
                            className="px-3 py-1.5 bg-white border border-[#E2E7DB] rounded-lg font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 bg-[#2B4B15] text-white rounded-lg font-semibold cursor-pointer"
                          >
                            Lưu danh mục
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Inline Merge / Move Entire Category Panel */}
                  {isMergingThis && otherCategories.length > 0 && (
                    <div className="p-4 bg-amber-50/70 border-t border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <p className="font-bold text-[#1A1E17]">
                          Gộp toàn bộ {catProducts.length} sản phẩm từ &ldquo;{cat.name}&rdquo; sang danh mục khác:
                        </p>
                        <label className="inline-flex items-center gap-1.5 text-[#555D4E] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mergeDeleteSource}
                            onChange={(e) => setMergeDeleteSource(e.target.checked)}
                            className="accent-[#2B4B15]"
                          />
                          <span>Xóa luôn danh mục &ldquo;{cat.label}&rdquo; sau khi chuyển hết sản phẩm</span>
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={mergeTargetCatId || otherCategories[0].id}
                          onChange={(e) => setMergeTargetCatId(e.target.value)}
                          className="px-3 py-1.5 bg-white border border-[#E2E7DB] rounded-lg font-semibold"
                        >
                          {otherCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.label})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const targetId = mergeTargetCatId || otherCategories[0].id;
                            const targetCat = categoryMap.get(targetId);
                            if (!targetCat) return;
                            const nextProds = products.map((p) =>
                              p.category === cat.id
                                ? { ...p, category: targetCat.id, categoryLabel: targetCat.label }
                                : p
                            );
                            const nextCats = mergeDeleteSource
                              ? categories.filter((c) => c.id !== cat.id)
                              : categories;
                            if (onSaveCategories) {
                              await onSaveCategories(nextCats, nextProds);
                            }
                            setMergeSourceCatId(null);
                            setExpandedCategoryId(targetCat.id);
                            showToast(
                              `Đã gộp ${catProducts.length} sản phẩm vào "${targetCat.name}"!`
                            );
                          }}
                          className="px-4 py-1.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-bold rounded-lg cursor-pointer"
                        >
                          Xác nhận gộp
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Expanded Products Inside Category */}
                  {isExpanded && (
                    <div className="border-t border-[#E2E7DB] bg-[#FAFBF8] p-4 sm:p-5 space-y-4">
                      {/* Quick Add/Pull Product From Another Category */}
                      {otherProducts.length > 0 && (
                        <div className="p-3 bg-white rounded-xl border border-[#E2E7DB] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#1A1E17]">
                            + Chuyển thêm sản phẩm từ danh mục khác vào &ldquo;{cat.label}&rdquo;:
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={addProdPickByCat[cat.id] || otherProducts[0].id}
                              onChange={(e) =>
                                setAddProdPickByCat((prev) => ({
                                  ...prev,
                                  [cat.id]: e.target.value,
                                }))
                              }
                              className="px-3 py-1.5 bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg max-w-xs"
                            >
                              {otherProducts.map((op) => (
                                <option key={op.id} value={op.id}>
                                  [{op.code}] {op.name} (Hiện tại: {op.categoryLabel})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                const pickId = addProdPickByCat[cat.id] || otherProducts[0].id;
                                const picked = productMap.get(pickId);
                                if (!picked) return;
                                onUpdateProduct({
                                  ...picked,
                                  category: cat.id,
                                  categoryLabel: cat.label,
                                });
                                showToast(`Đã đưa "${picked.name}" vào "${cat.label}"!`);
                              }}
                              className="px-3.5 py-1.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-semibold rounded-lg cursor-pointer"
                            >
                              Đưa vào danh mục này
                            </button>
                          </div>
                        </div>
                      )}

                      {catProducts.length === 0 ? (
                        <div className="p-6 text-center bg-white rounded-xl border border-[#E2E7DB] text-xs text-[#555D4E]">
                          Danh mục này chưa có sản phẩm nào. Bạn có thể chọn sản phẩm từ danh mục khác ở khung phía trên hoặc tạo sản phẩm mới trong tab &ldquo;Sản phẩm&rdquo;.
                        </div>
                      ) : (
                        <div className="bg-white rounded-xl border border-[#E2E7DB] overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#F2F5EE] border-b border-[#E2E7DB] text-[#555D4E]">
                              <tr>
                                <th className="p-3">Mã SP</th>
                                <th className="p-3">Sản phẩm trong danh mục</th>
                                <th className="p-3">Giá bán</th>
                                <th className="p-3">Tồn kho</th>
                                <th className="p-3">Trạng thái</th>
                                <th className="p-3 text-right">Chuyển danh mục / Sửa</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E7DB]">
                              {catProducts.map((prod) => (
                                <tr key={prod.id} className="hover:bg-[#FAFBF8]">
                                  <td className="p-3 font-mono font-bold text-[#1A1E17]">
                                    {prod.code}
                                  </td>
                                  <td className="p-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB] shrink-0">
                                        <StudioImage
                                          src={prod.image}
                                          alt={prod.name}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                      <span className="font-semibold text-[#1A1E17]">
                                        {prod.name}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="p-3 tabular-nums">
                                    {prod.priceMin === prod.priceMax
                                      ? formatVND(prod.priceMin)
                                      : `${formatVND(prod.priceMin)} - ${formatVND(prod.priceMax)}`}
                                  </td>
                                  <td className="p-3 tabular-nums">{prod.stock}</td>
                                  <td className="p-3">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                        prod.status === 'Hoạt động'
                                          ? 'bg-[#ECF3E1] text-[#3F6212]'
                                          : 'bg-red-50 text-red-700'
                                      }`}
                                    >
                                      {prod.status}
                                    </span>
                                  </td>
                                  <td className="p-3 text-right">
                                    <div className="inline-flex items-center gap-2">
                                      {otherCategories.length > 0 && (
                                        <select
                                          value={prod.category}
                                          aria-label={`Chuyển danh mục cho ${prod.name}`}
                                          onChange={(e) => {
                                            const dest = categoryMap.get(e.target.value);
                                            if (!dest) return;
                                            onUpdateProduct({
                                              ...prod,
                                              category: dest.id,
                                              categoryLabel: dest.label,
                                            });
                                            showToast(
                                              `Đã chuyển "${prod.name}" sang "${dest.name}"!`
                                            );
                                          }}
                                          className="px-2 py-1 text-[11px] font-semibold bg-[#F2F5EE] border border-[#E2E7DB] rounded-md cursor-pointer"
                                        >
                                          <option value={cat.id}>Đang ở: {cat.label}</option>
                                          {otherCategories.map((oc) => (
                                            <option key={oc.id} value={oc.id}>
                                              → Chuyển sang {oc.label}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setEditingProduct(prod)}
                                        className="px-2.5 py-1 bg-[#F2F5EE] hover:bg-[#E2E7DB] rounded-md font-semibold cursor-pointer"
                                      >
                                        Sửa SP
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: ĐƠN TIẾP NHẬN */}
      {activeMainTab === 'orders' && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#1A1E17]">ĐƠN HÀNG TIẾP NHẬN</h1>
              <p className="text-xs text-[#555D4E] mt-0.5">
                Tự động đồng bộ trực tiếp từ Firebase · Sắp xếp theo tên khách hàng (khách trùng tên xếp cạnh nhau) &amp; toàn quyền chỉnh sửa đơn.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onRefreshOrders && (
                <button
                  type="button"
                  disabled={isRefreshingOrders}
                  onClick={() => {
                    onRefreshOrders();
                    showToast('Đã đồng bộ danh sách đơn mới nhất từ Firebase!');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#E2E7DB] hover:bg-[#F2F5EE] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingOrders ? 'animate-spin' : ''}`} />
                  <span>Đồng bộ đơn</span>
                </button>
              )}

              <div className="relative flex items-center">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#555D4E] absolute left-2.5 pointer-events-none" />
                <select
                  value={orderSort}
                  onChange={(e) => setOrderSort(e.target.value as 'name-asc' | 'given-asc' | 'newest')}
                  aria-label="Sắp xếp đơn hàng"
                  className="pl-8 pr-3 py-2 text-xs font-semibold bg-white border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15] cursor-pointer"
                >
                  <option value="name-asc">Tên A → Z (Gom khách trùng tên)</option>
                  <option value="given-asc">Tên gọi cuối A → Z</option>
                  <option value="newest">Mới nhất trước</option>
                </select>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-[#555D4E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Tìm mã đơn, tên, SĐT..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15]"
                />
              </div>
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 grid grid-cols-3 gap-3 sm:gap-4">
              <div className="p-4 bg-white rounded-xl border border-[#E2E7DB] shadow-xs flex flex-col justify-between">
                <p className="text-xs text-[#555D4E]">Chờ xác nhận (Mới)</p>
                <p className="text-2xl font-bold text-amber-700 font-mono mt-1">{pendingCount}</p>
              </div>
              <div className="p-4 bg-white rounded-xl border border-[#E2E7DB] shadow-xs flex flex-col justify-between">
                <p className="text-xs text-[#555D4E]">Đang giao hàng</p>
                <p className="text-2xl font-bold text-blue-700 font-mono mt-1">{shippingCount}</p>
              </div>
              <div className="p-4 bg-white rounded-xl border border-[#E2E7DB] shadow-xs flex flex-col justify-between">
                <p className="text-xs text-[#555D4E]">Đã giao thành công</p>
                <p className="text-2xl font-bold text-[#2B4B15] font-mono mt-1">{completedCount}</p>
              </div>
            </div>

            {/* Interactive Revenue Card: Auto vs Manual Date Range */}
            <div className="lg:col-span-6 p-4 bg-white rounded-xl border border-[#E2E7DB] shadow-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-[#1A1E17]">Tổng doanh thu</p>
                  <span className="text-[11px] text-[#555D4E]">
                    · {revenueSummary.count} đơn hợp lệ
                  </span>
                </div>

                {/* Mode Switch: Tự động / Thủ công */}
                <div className="inline-flex rounded-lg bg-[#F2F5EE] p-0.5 border border-[#E2E7DB]">
                  <button
                    type="button"
                    onClick={() => setRevenueMode('auto')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      revenueMode === 'auto'
                        ? 'bg-[#2B4B15] text-white shadow-xs'
                        : 'text-[#555D4E] hover:text-[#1A1E17]'
                    }`}
                  >
                    Tự động
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevenueMode('manual')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      revenueMode === 'manual'
                        ? 'bg-[#2B4B15] text-white shadow-xs'
                        : 'text-[#555D4E] hover:text-[#1A1E17]'
                    }`}
                  >
                    Chọn thủ công
                  </button>
                </div>
              </div>

              {revenueMode === 'auto' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xl font-bold text-[#1A1E17] font-mono">
                      {formatVND(revenueSummary.amount)}
                    </p>
                    <p className="text-[11px] text-[#555D4E] mt-0.5">
                      Chế độ tự động ({revenueSummary.label}) · Không tính đơn đã hủy
                    </p>
                  </div>
                  <select
                    value={autoRevenuePeriod}
                    onChange={(e) =>
                      setAutoRevenuePeriod(
                        e.target.value as 'all' | 'today' | '7d' | 'month'
                      )
                    }
                    aria-label="Khoảng thời gian tự động"
                    className="px-2.5 py-1.5 text-xs font-semibold bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15] cursor-pointer"
                  >
                    <option value="all">Tất cả thời gian</option>
                    <option value="today">Hôm nay ({formatDateKeyVN(todayDateKey)})</option>
                    <option value="7d">7 ngày gần nhất</option>
                    <option value="month">Tháng này</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xl font-bold text-[#2B4B15] font-mono">
                      {formatVND(revenueSummary.amount)}
                    </p>
                    <span className="text-[11px] font-medium text-[#555D4E]">
                      {revenueSummary.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="flex items-center gap-1.5 text-[11px] text-[#555D4E]">
                      <span>Từ</span>
                      <input
                        type="date"
                        value={manualRevFrom}
                        onChange={(e) => setManualRevFrom(e.target.value)}
                        className="px-2 py-1 text-xs bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg text-[#1A1E17] focus:outline-none focus:border-[#2B4B15]"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#555D4E]">
                      <span>Đến</span>
                      <input
                        type="date"
                        value={manualRevTo}
                        onChange={(e) => setManualRevTo(e.target.value)}
                        className="px-2 py-1 text-xs bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg text-[#1A1E17] focus:outline-none focus:border-[#2B4B15]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setManualRevFrom(todayDateKey);
                        setManualRevTo(todayDateKey);
                      }}
                      className="px-2 py-1 text-[11px] font-semibold text-[#2B4B15] bg-[#ECF3E1] hover:bg-[#dceac8] rounded-md cursor-pointer"
                    >
                      Hôm nay
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Filter Status Tabs & Batch Select Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 pb-2">
            <div className="flex items-center gap-2 pb-1 overflow-x-auto">
              <button
                type="button"
                onClick={() => setOrderFilter('all')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === 'all'
                    ? 'bg-[#2B4B15] text-white border-[#2B4B15]'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Tất cả ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('pending')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === 'pending'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Chờ nhận đơn ({pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('shipping')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === 'shipping'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Đang giao ({shippingCount})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('completed')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === 'completed'
                    ? 'bg-[#2B4B15] text-white border-[#2B4B15]'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Đã giao xong ({completedCount})
              </button>
              <button
                type="button"
                onClick={() => setOrderFilter('cancelled')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === 'cancelled'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Đã hủy ({cancelledCount})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const visibleCodes = groupedOrdersByDay.flatMap((g) => g.orders.map((o) => o.orderCode));
                  const allSelected = visibleCodes.length > 0 && visibleCodes.every((code) => selectedOrderCodes.includes(code));
                  if (allSelected) {
                    setSelectedOrderCodes((prev) => prev.filter((c) => !visibleCodes.includes(c)));
                  } else {
                    const merged = Array.from(new Set([...selectedOrderCodes, ...visibleCodes]));
                    setSelectedOrderCodes(merged);
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-[#FAFBF8] hover:bg-[#F2F5EE] border border-[#E2E7DB] text-[#2B4B15] rounded-lg cursor-pointer shadow-xs"
              >
                {groupedOrdersByDay.length > 0 &&
                groupedOrdersByDay.flatMap((g) => g.orders.map((o) => o.orderCode)).every((c) => selectedOrderCodes.includes(c))
                  ? 'Bỏ chọn tất cả hiển thị'
                  : 'Chọn tất cả hiển thị'}
              </button>
            </div>
          </div>

          {/* Orders List Grouped by Day with Horizontal Divider Bars */}
          {groupedOrdersByDay.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E7DB] p-12 text-center text-[#555D4E] text-xs">
              <PackageCheck className="w-8 h-8 mx-auto mb-2 text-[#555D4E]/50" />
              <p className="font-semibold text-sm text-[#1A1E17]">Không có đơn hàng nào trong mục này</p>
              <p className="mt-1">Khi khách bấm đặt hàng trên website, đơn sẽ tự động xuất hiện tại đây.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedOrdersByDay.map((dayGroup) => {
                const isCollapsed = Boolean(collapsedOrderDays[dayGroup.dateKey]);
                return (
                  <div key={dayGroup.dateKey} className="space-y-4">
                    <div className="w-full flex items-center justify-between gap-2.5 py-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedOrderDays((prev) => ({
                            ...prev,
                            [dayGroup.dateKey]: !prev[dayGroup.dateKey],
                          }))
                        }
                        className="flex-1 flex items-center gap-3 group cursor-pointer text-left min-w-0"
                      >
                        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#2B4B15] text-white text-xs font-bold shrink-0 shadow-xs">
                          <Calendar className="w-3.5 h-3.5 text-[#D9E9B0]" />
                          <span>
                            Ngày {dayGroup.displayDate}
                            {dayGroup.isToday ? ' (Hôm nay)' : ''}
                          </span>
                        </span>

                        <div className="flex-1 h-px bg-[#D4DEC6] group-hover:bg-[#2B4B15]/40 transition-colors" />

                        <span className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-lg bg-[#F2F5EE] border border-[#E2E7DB] text-[11px] font-semibold text-[#1A1E17] shrink-0">
                          <span className="font-mono font-bold text-[#2B4B15]">
                            {dayGroup.orders.length} đơn
                          </span>
                          {dayGroup.pendingCount > 0 && (
                            <span className="text-amber-700">
                              · {dayGroup.pendingCount} chờ nhận
                            </span>
                          )}
                          <span className="text-[#555D4E]">
                            · {formatVND(dayGroup.dayRevenue)}
                          </span>
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-[#555D4E]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[#555D4E]" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const dayCodes = dayGroup.orders.map((o) => o.orderCode);
                          const allInDaySelected = dayCodes.length > 0 && dayCodes.every((c) => selectedOrderCodes.includes(c));
                          if (allInDaySelected) {
                            setSelectedOrderCodes((prev) => prev.filter((c) => !dayCodes.includes(c)));
                          } else {
                            setSelectedOrderCodes((prev) => Array.from(new Set([...prev, ...dayCodes])));
                          }
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#cde0ba] bg-[#ECF3E1] hover:bg-[#d9ebc2] text-[#2B4B15] cursor-pointer shrink-0 transition-colors"
                      >
                        {dayGroup.orders.length > 0 && dayGroup.orders.map((o) => o.orderCode).every((c) => selectedOrderCodes.includes(c))
                          ? 'Bỏ chọn ngày'
                          : 'Chọn cả ngày'}
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="space-y-4">
                        {dayGroup.orders.map((ord) => {
                          const isPending = ord.status === 'Đang chuẩn bị hàng';
                          const isShipping = ord.status === 'Đang giao hàng';
                          const isCancelled = ord.status === 'Đã hủy';
                          const sameNameCount =
                            customerNameCounts.get(ord.customer.fullName.trim().toLowerCase()) || 1;
                          const siblingOrders =
                            sameNameCount > 1
                              ? orders.filter(
                                  (other) =>
                                    other.orderCode !== ord.orderCode &&
                                    other.customer.fullName.trim().toLowerCase() ===
                                      ord.customer.fullName.trim().toLowerCase()
                                )
                              : [];

                          return (
                  <div
                    key={ord.orderCode}
                    className={`bg-white rounded-xl border p-5 transition-all shadow-xs ${
                      isCancelled
                        ? 'border-red-200 bg-red-50/20 opacity-85'
                        : isPending
                        ? 'border-amber-300 ring-1 ring-amber-100'
                        : sameNameCount > 1
                        ? 'border-indigo-200 ring-1 ring-indigo-50'
                        : 'border-[#E2E7DB]'
                    }`}
                  >
                    {/* Duplicate / Same-Name Grouping Banner */}
                    {sameNameCount > 1 && (
                      <div className="mb-3 px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px] flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                          Khách &ldquo;{ord.customer.fullName}&rdquo; hiện có {sameNameCount} đơn (đã xếp cạnh nhau)
                        </span>
                        {siblingOrders.length > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              const donor = siblingOrders[0];
                              try {
                                if (onMergeOrders) {
                                  await onMergeOrders(ord.orderCode, donor.orderCode);
                                } else {
                                  const mergedItemsMap = new Map<string, CartItem>();
                                  for (const item of [...ord.items, ...donor.items]) {
                                    const key = `${item.productId}__${item.variantId}`;
                                    const prev = mergedItemsMap.get(key);
                                    if (prev) {
                                      mergedItemsMap.set(key, {
                                        ...prev,
                                        quantity: prev.quantity + item.quantity,
                                      });
                                    } else {
                                      mergedItemsMap.set(key, { ...item, cartKey: key });
                                    }
                                  }
                                  const mergedItems = Array.from(mergedItemsMap.values());
                                  const newSubtotal = mergedItems.reduce(
                                    (s, it) => s + it.unitPrice * it.quantity,
                                    0
                                  );
                                  const mergedNote = [ord.customer.note, donor.customer.note]
                                    .filter(Boolean)
                                    .join(' | ');
                                  await onUpdateOrder({
                                    ...ord,
                                    items: mergedItems,
                                    subtotal: newSubtotal,
                                    total: Math.max(0, newSubtotal - ord.discount + ord.shippingFee),
                                    customer: { ...ord.customer, note: mergedNote },
                                  });
                                  await onDeleteOrder(donor.orderCode);
                                }
                                showToast(
                                  `Đã gộp đơn #${donor.orderCode} vào đơn #${ord.orderCode}!`
                                );
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Không thể gộp đơn.'
                                );
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
                          >
                            Gộp đơn #{siblingOrders[0].orderCode} vào đơn này
                          </button>
                        )}
                      </div>
                    )}

                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E7DB]">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedOrderCodes.includes(ord.orderCode)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedOrderCodes((prev) => [...prev, ord.orderCode]);
                            } else {
                              setSelectedOrderCodes((prev) => prev.filter((c) => c !== ord.orderCode));
                            }
                          }}
                          title="Chọn đơn này để thao tác hàng loạt"
                          aria-label={`Chọn đơn ${ord.orderCode}`}
                          className="w-4 h-4 text-[#2B4B15] rounded cursor-pointer"
                        />

                        {/* Checkbox: Admin clicks to quickly confirm received */}
                        <label
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            isPending
                              ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                              : 'bg-[#ECF3E1] text-[#3F6212]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={!isPending}
                            onChange={(e) => {
                              const nextStatus = e.target.checked
                                ? 'Đang giao hàng'
                                : 'Đang chuẩn bị hàng';
                              onUpdateOrderStatus(ord.orderCode, nextStatus);
                              showToast(
                                e.target.checked
                                  ? `Đã tích nhận đơn #${ord.orderCode}!`
                                  : `Đã đưa đơn #${ord.orderCode} về trạng thái chờ.`
                              );
                            }}
                            className="w-4 h-4 text-[#2B4B15] rounded cursor-pointer"
                          />
                          <span>{isPending ? 'Chưa nhận (Bấm để nhận)' : '✓ Đã nhận đơn'}</span>
                        </label>

                        <div>
                          <span className="font-mono font-bold text-sm text-[#1A1E17]">
                            #{ord.orderCode}
                          </span>
                          <span className="text-xs text-[#555D4E] ml-2">{ord.createdAt}</span>
                          {ord.updatedAt && (
                            <span className="text-[11px] text-[#2B4B15] ml-2 font-medium">
                              (Đã sửa: {ord.updatedAt})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions & Status Selector */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOrder({
                              ...ord,
                              customer: { ...ord.customer },
                              items: ord.items.map((it) => ({ ...it })),
                            });
                            if (products[0]) {
                              setOrderAddProdId(products[0].id);
                              setOrderAddVarId(products[0].variants[0]?.id || '');
                            }
                            setOrderAddQty(1);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#2B4B15] border border-[#cde0ba] rounded-lg cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa đơn / Thêm SP</span>
                        </button>

                        {localSheetUrl.trim() && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await sendOrderToGoogleSheet(localSheetUrl, ord);
                              showToast(
                                ok
                                  ? `Đã đẩy đơn #${ord.orderCode} sang Google Sheet!`
                                  : 'Lỗi đẩy sang Google Sheet.'
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-[#F2F5EE] text-[#1A1E17] border border-[#E2E7DB] rounded-lg cursor-pointer"
                          >
                            <Table className="w-3.5 h-3.5 text-[#2B4B15]" />
                            <span>Gửi Sheet</span>
                          </button>
                        )}

                        <select
                          value={ord.status}
                          onChange={async (e) => {
                            const newSt = e.target.value as OrderRecord['status'];
                            try {
                              await onUpdateOrderStatus(ord.orderCode, newSt);
                              showToast(
                                newSt === 'Đã hủy'
                                  ? `Đã hủy đơn #${ord.orderCode} và tự động hoàn lại số lượng tồn kho!`
                                  : `Đã chuyển đơn #${ord.orderCode} sang "${newSt}"`
                              );
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'Không thể đổi trạng thái đơn.'
                              );
                            }
                          }}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer focus:outline-none ${
                            isCancelled
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : isPending
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : isShipping
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          <option value="Đang chuẩn bị hàng">⏳ Đang chuẩn bị hàng (Chờ nhận)</option>
                          <option value="Đang giao hàng">🚚 Đang giao hàng</option>
                          <option value="Đã giao thành công">🎉 Đã giao thành công</option>
                          <option value="Đã hủy">❌ Đã hủy đơn (Hoàn tồn kho)</option>
                        </select>

                        {confirmDeleteOrderCode === ord.orderCode ? (
                          <div className="flex flex-wrap items-center gap-1 bg-red-50 p-1 rounded border border-red-200">
                            {!isCancelled && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteOrder(ord.orderCode, { restoreStock: true });
                                  setConfirmDeleteOrderCode(null);
                                  showToast(
                                    `Đã hủy đơn #${ord.orderCode} và hoàn trả tồn kho!`
                                  );
                                }}
                                title="Xóa đơn và cộng lại số lượng hàng vào kho"
                                className="px-2 py-1 text-[10px] font-bold text-amber-900 bg-amber-200 hover:bg-amber-300 rounded cursor-pointer"
                              >
                                Hủy &amp; Hoàn kho
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteOrder(ord.orderCode, { restoreStock: false });
                                setConfirmDeleteOrderCode(null);
                                showToast(
                                  `Đã xóa luôn đơn #${ord.orderCode} (giữ nguyên tồn kho).`
                                );
                              }}
                              title="Xóa hẳn đơn khỏi danh sách mà không hoàn lại kho"
                              className="px-2 py-1 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                            >
                              Xóa luôn
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOrderCode(null)}
                              className="px-2 py-1 text-[10px] text-gray-700 hover:bg-gray-200 rounded cursor-pointer"
                            >
                              Đóng
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOrderCode(ord.orderCode)}
                            title="Hủy & hoàn kho hoặc Xóa luôn đơn hàng"
                            aria-label={`Hủy hoặc xóa đơn ${ord.orderCode}`}
                            className="p-1.5 text-[#555D4E] hover:text-red-600 bg-[#F2F5EE] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Content Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-3 text-xs">
                      {/* Customer Column */}
                      <div className="md:col-span-5 space-y-1.5 bg-[#FAFBF8] p-3.5 rounded-lg border border-[#E2E7DB]">
                        <p className="font-semibold text-sm text-[#1A1E17]">
                          {ord.customer.fullName}
                        </p>

                        <div className="flex items-center gap-3">
                          <a
                            href={`tel:${ord.customer.phone}`}
                            className="inline-flex items-center gap-1 font-mono font-bold text-[#2B4B15] hover:underline"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{ord.customer.phone}</span>
                          </a>
                          <a
                            href={`https://zalo.me/${ord.customer.phone.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded font-medium hover:bg-blue-100"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Chat Zalo</span>
                          </a>
                        </div>

                        <p className="text-[#555D4E]">
                          <strong className="text-[#1A1E17]">Địa chỉ:</strong>{' '}
                          {[ord.customer.address, ord.customer.city].filter(Boolean).join(', ')}
                        </p>

                        {ord.shippingMethod && (
                          <p className="text-[#2B4B15] bg-[#F2F5EE] px-2.5 py-1.5 rounded border border-[#cde0ba] font-medium">
                            <strong className="text-[#1A1E17]">Vận chuyển:</strong>{' '}
                            {ord.shippingMethod}
                          </p>
                        )}

                        {ord.customer.extraFields &&
                          Object.entries(ord.customer.extraFields).map(([k, val]) => {
                            if (!val || !val.trim()) return null;
                            const label =
                              checkoutFormConfig.fields.find((f) => f.key === k)?.label || k;
                            return (
                              <p key={k} className="text-[#555D4E]">
                                <strong className="text-[#1A1E17]">{label}:</strong> {val}
                              </p>
                            );
                          })}

                        {ord.customer.note && (
                          <p className="text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                            <strong>Ghi chú:</strong> {ord.customer.note}
                          </p>
                        )}
                      </div>

                      {/* Items Column */}
                      <div className="md:col-span-7 flex flex-col justify-between">
                        <ul className="space-y-2">
                          {ord.items.map((it, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-8 h-8 rounded bg-[#F2F5EE] border overflow-hidden shrink-0">
                                  <StudioImage src={it.image} alt={it.name} className="w-full h-full object-cover" />
                                </div>
                                <span className="font-medium text-[#1A1E17] truncate">
                                  {it.quantity}× {it.name} <span className="text-[#555D4E]">({it.variantLabel})</span>
                                </span>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-[#1A1E17] shrink-0">
                                {formatVND(it.unitPrice * it.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="pt-3 mt-3 border-t border-[#E2E7DB] space-y-1">
                          {ord.shippingFee > 0 && (
                            <div className="flex items-center justify-between text-[11px] text-[#555D4E]">
                              <span>Phí vận chuyển</span>
                              <span className="font-mono tabular-nums">
                                {formatVND(ord.shippingFee)}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-[#555D4E]">Tổng đơn hàng</span>
                            <span className="font-bold text-base text-[#1A1E17] font-mono tabular-nums">
                              {formatVND(ord.total)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Floating Batch Action Bar */}
          {selectedOrderCodes.length > 0 && (
            <div className="sticky bottom-4 z-40 bg-[#1A1E17] text-white p-3.5 rounded-xl shadow-xl flex flex-wrap items-center justify-between gap-3 border border-[#2B4B15]">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="px-2 py-0.5 bg-[#2B4B15] text-[#D9E9B0] rounded-md font-mono font-bold">
                  {selectedOrderCodes.length} đơn
                </span>
                <span>đang được chọn</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Bạn có chắc muốn chuyển ${selectedOrderCodes.length} đơn sang trạng thái "Đang giao hàng"?`)) return;
                    try {
                      if (onUpdateOrderStatusBulk) {
                        await onUpdateOrderStatusBulk(selectedOrderCodes, 'Đang giao hàng');
                      } else {
                        for (const code of selectedOrderCodes) {
                          await onUpdateOrderStatus(code, 'Đang giao hàng');
                        }
                      }
                      showToast(`Đã chuyển ${selectedOrderCodes.length} đơn sang Đang giao hàng!`);
                      setSelectedOrderCodes([]);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật hàng loạt.');
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                >
                  🚚 Giao hàng loạt
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Bạn có chắc muốn hoàn tất ${selectedOrderCodes.length} đơn hàng đã chọn?`)) return;
                    try {
                      if (onUpdateOrderStatusBulk) {
                        await onUpdateOrderStatusBulk(selectedOrderCodes, 'Đã giao thành công');
                      } else {
                        for (const code of selectedOrderCodes) {
                          await onUpdateOrderStatus(code, 'Đã giao thành công');
                        }
                      }
                      showToast(`Đã hoàn tất ${selectedOrderCodes.length} đơn hàng!`);
                      setSelectedOrderCodes([]);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật hàng loạt.');
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                >
                  🎉 Hoàn thành loạt
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Bạn có chắc muốn HỦY & HOÀN KHO cho ${selectedOrderCodes.length} đơn đã chọn?`)) return;
                    try {
                      if (onDeleteOrdersBulk) {
                        await onDeleteOrdersBulk(selectedOrderCodes, { restoreStock: true });
                      } else {
                        for (const code of selectedOrderCodes) {
                          await onDeleteOrder(code, { restoreStock: true });
                        }
                      }
                      showToast(`Đã hủy & hoàn kho ${selectedOrderCodes.length} đơn!`);
                      setSelectedOrderCodes([]);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Lỗi hủy đơn hàng loạt.');
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black rounded-lg cursor-pointer"
                >
                  📦 Hủy & Hoàn kho loạt
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`CẢNH BÁO: XÓA VĨNH VIỄN ${selectedOrderCodes.length} đơn đã chọn (Không hoàn kho)? Hành động này không thể hoàn tác!`)) return;
                    try {
                      if (onDeleteOrdersBulk) {
                        await onDeleteOrdersBulk(selectedOrderCodes, { restoreStock: false });
                      } else {
                        for (const code of selectedOrderCodes) {
                          await onDeleteOrder(code, { restoreStock: false });
                        }
                      }
                      showToast(`Đã xóa vĩnh viễn ${selectedOrderCodes.length} đơn!`);
                      setSelectedOrderCodes([]);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'Lỗi xóa đơn hàng loạt.');
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs font-bold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
                >
                  🗑️ Xóa vĩnh viễn loạt
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedOrderCodes([])}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg cursor-pointer"
                >
                  Bỏ chọn ({selectedOrderCodes.length})
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TÙY CHỈNH TOÀN BỘ BIỂU MẪU ĐẶT ĐƠN */}
      {activeMainTab === 'form' && (
        <div className="space-y-6 max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-xl font-bold text-[#1A1E17]">
                ĐIỀU CHỈNH BIỂU MẪU ĐẶT ĐƠN
              </h1>
              <p className="text-xs text-[#555D4E] mt-1">
                Tùy chỉnh toàn bộ tiêu đề, các ô thông tin khách nhập, lựa chọn phí ship (SPX / Hỏa tốc) và nút đặt đơn hiển thị cho khách.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLocalFormConfig(DEFAULT_CHECKOUT_FORM_CONFIG);
                  onSaveCheckoutForm(DEFAULT_CHECKOUT_FORM_CONFIG);
                  showToast('Đã khôi phục biểu mẫu mặc định!');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#555D4E] bg-[#F2F5EE] hover:bg-[#E2E7DB] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi phục mặc định</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveCheckoutForm(localFormConfig);
                  showToast('Đã lưu và đồng bộ biểu mẫu đặt đơn lên toàn shop!');
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>Lưu biểu mẫu</span>
              </button>
            </div>
          </div>

          {/* 1. Tiêu đề & Nút bấm */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] p-5 space-y-4 text-xs shadow-xs">
            <h2 className="font-display text-sm font-bold text-[#1A1E17] border-b border-[#E2E7DB] pb-2">
              1. Tiêu đề, thông báo &amp; nút bấm
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">Tiêu đề khung thông tin</label>
                <input
                  type="text"
                  value={localFormConfig.formTitle}
                  onChange={(e) =>
                    setLocalFormConfig({ ...localFormConfig, formTitle: e.target.value })
                  }
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Tiêu đề mục chọn vận chuyển</label>
                <input
                  type="text"
                  value={localFormConfig.shippingSectionTitle}
                  onChange={(e) =>
                    setLocalFormConfig({
                      ...localFormConfig,
                      shippingSectionTitle: e.target.value,
                    })
                  }
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Chữ trên nút đặt hàng</label>
                <input
                  type="text"
                  value={localFormConfig.submitButtonText}
                  onChange={(e) =>
                    setLocalFormConfig({ ...localFormConfig, submitButtonText: e.target.value })
                  }
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Ghi chú hướng dẫn nhỏ (để trống để ẩn)</label>
                <input
                  type="text"
                  value={localFormConfig.helperNotice}
                  onChange={(e) =>
                    setLocalFormConfig({ ...localFormConfig, helperNotice: e.target.value })
                  }
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* 2. Phương thức vận chuyển */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] p-5 space-y-4 text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-[#E2E7DB] pb-2">
              <h2 className="font-display text-sm font-bold text-[#1A1E17]">
                2. Tùy chọn vận chuyển (Ship)
              </h2>
              <button
                type="button"
                onClick={() => {
                  const newShip: ShippingOptionConfig = {
                    id: `ship_${Date.now()}`,
                    label: 'Đơn vị vận chuyển mới',
                    fee: 20000,
                    inboxPrice: false,
                    note: '',
                    enabled: true,
                  };
                  setLocalFormConfig({
                    ...localFormConfig,
                    shippingOptions: [...localFormConfig.shippingOptions, newShip],
                  });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm mục ship</span>
              </button>
            </div>

            <div className="space-y-3">
              {localFormConfig.shippingOptions.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`p-3.5 rounded-xl border space-y-3 ${
                    opt.enabled ? 'bg-[#FAFBF8] border-[#E2E7DB]' : 'bg-gray-50 border-gray-200 opacity-70'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block font-semibold mb-1">Tên phương thức ship</label>
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            shippingOptions: localFormConfig.shippingOptions.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            ),
                          })
                        }
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-semibold mb-1">Phí ship (VNĐ)</label>
                      <input
                        type="number"
                        min={0}
                        disabled={Boolean(opt.inboxPrice)}
                        value={opt.inboxPrice ? 0 : opt.fee}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            shippingOptions: localFormConfig.shippingOptions.map((item, i) =>
                              i === idx
                                ? { ...item, fee: Math.max(0, Number(e.target.value) || 0) }
                                : item
                            ),
                          })
                        }
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg font-mono disabled:bg-gray-100"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block font-semibold mb-1">Mô tả ngắn dưới tên ship</label>
                      <input
                        type="text"
                        value={opt.note || ''}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            shippingOptions: localFormConfig.shippingOptions.map((item, i) =>
                              i === idx ? { ...item, note: e.target.value } : item
                            ),
                          })
                        }
                        placeholder="VD: Đồng giá 14.000₫ toàn quốc"
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={Boolean(opt.inboxPrice)}
                          onChange={(e) =>
                            setLocalFormConfig({
                              ...localFormConfig,
                              shippingOptions: localFormConfig.shippingOptions.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      inboxPrice: e.target.checked,
                                      fee: e.target.checked ? 0 : item.fee,
                                    }
                                  : item
                              ),
                            })
                          }
                          className="accent-[#2B4B15]"
                        />
                        <span>Hiển thị &ldquo;Inbox Zalo shop&rdquo; thay cho giá tiền</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={opt.enabled}
                          onChange={(e) =>
                            setLocalFormConfig({
                              ...localFormConfig,
                              shippingOptions: localFormConfig.shippingOptions.map((item, i) =>
                                i === idx ? { ...item, enabled: e.target.checked } : item
                              ),
                            })
                          }
                          className="accent-[#2B4B15]"
                        />
                        <span>Hiển thị lựa chọn này</span>
                      </label>
                    </div>

                    {localFormConfig.shippingOptions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            shippingOptions: localFormConfig.shippingOptions.filter(
                              (_, i) => i !== idx
                            ),
                          })
                        }
                        className="inline-flex items-center gap-1 text-red-600 hover:bg-red-50 px-2 py-1 rounded cursor-pointer font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Các trường nhập liệu trên biểu mẫu */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] p-5 space-y-4 text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-[#E2E7DB] pb-2">
              <h2 className="font-display text-sm font-bold text-[#1A1E17]">
                3. Các ô thông tin khách hàng cần điền
              </h2>
              <button
                type="button"
                onClick={() => {
                  const newField: CheckoutFormFieldConfig = {
                    key: `custom_${Date.now()}`,
                    label: 'Thông tin bổ sung',
                    placeholder: 'Nhập nội dung...',
                    type: 'text',
                    required: false,
                    enabled: true,
                    isSystem: false,
                  };
                  setLocalFormConfig({
                    ...localFormConfig,
                    fields: [...localFormConfig.fields, newField],
                  });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm ô nhập mới</span>
              </button>
            </div>

            <div className="space-y-3">
              {localFormConfig.fields.map((field, idx) => (
                <div
                  key={field.key}
                  className={`p-3.5 rounded-xl border space-y-3 ${
                    field.enabled ? 'bg-[#FAFBF8] border-[#E2E7DB]' : 'bg-gray-50 border-gray-200 opacity-70'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block font-semibold mb-1">Tên hiển thị (Label)</label>
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            fields: localFormConfig.fields.map((f, i) =>
                              i === idx ? { ...f, label: e.target.value } : f
                            ),
                          })
                        }
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block font-semibold mb-1">Chữ gợi ý bên trong (Placeholder)</label>
                      <input
                        type="text"
                        value={field.placeholder}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            fields: localFormConfig.fields.map((f, i) =>
                              i === idx ? { ...f, placeholder: e.target.value } : f
                            ),
                          })
                        }
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-semibold mb-1">Kiểu ô nhập</label>
                      <select
                        value={field.type}
                        onChange={(e) =>
                          setLocalFormConfig({
                            ...localFormConfig,
                            fields: localFormConfig.fields.map((f, i) =>
                              i === idx
                                ? {
                                    ...f,
                                    type: e.target.value as CheckoutFormFieldConfig['type'],
                                  }
                                : f
                            ),
                          })
                        }
                        className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      >
                        <option value="text">Chữ 1 dòng</option>
                        <option value="tel">Số điện thoại</option>
                        <option value="textarea">Nhiều dòng (Ghi chú)</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={field.enabled}
                          onChange={(e) =>
                            setLocalFormConfig({
                              ...localFormConfig,
                              fields: localFormConfig.fields.map((f, i) =>
                                i === idx ? { ...f, enabled: e.target.checked } : f
                              ),
                            })
                          }
                          className="accent-[#2B4B15]"
                        />
                        <span>Hiển thị ô này</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) =>
                            setLocalFormConfig({
                              ...localFormConfig,
                              fields: localFormConfig.fields.map((f, i) =>
                                i === idx ? { ...f, required: e.target.checked } : f
                              ),
                            })
                          }
                          className="accent-[#2B4B15]"
                        />
                        <span>Bắt buộc điền (*)</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          if (idx === 0) return;
                          const copy = [...localFormConfig.fields];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setLocalFormConfig({ ...localFormConfig, fields: copy });
                        }}
                        title="Đưa lên trên"
                        className="p-1.5 rounded border border-[#E2E7DB] bg-white hover:bg-[#F2F5EE] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === localFormConfig.fields.length - 1}
                        onClick={() => {
                          if (idx === localFormConfig.fields.length - 1) return;
                          const copy = [...localFormConfig.fields];
                          [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                          setLocalFormConfig({ ...localFormConfig, fields: copy });
                        }}
                        title="Đưa xuống dưới"
                        className="p-1.5 rounded border border-[#E2E7DB] bg-white hover:bg-[#F2F5EE] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      {!field.isSystem && (
                        <button
                          type="button"
                          onClick={() =>
                            setLocalFormConfig({
                              ...localFormConfig,
                              fields: localFormConfig.fields.filter((_, i) => i !== idx),
                            })
                          }
                          className="inline-flex items-center gap-1 text-red-600 hover:bg-red-50 px-2 py-1 rounded cursor-pointer font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onSaveCheckoutForm(localFormConfig);
                showToast('Đã lưu và đồng bộ biểu mẫu đặt đơn lên toàn shop!');
              }}
              className="px-6 py-3 text-xs font-bold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-xl cursor-pointer shadow-sm"
            >
              Lưu toàn bộ biểu mẫu đặt đơn
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: CÀI ĐẶT & GOOGLE SHEETS */}
      {activeMainTab === 'settings' && (
        <div className="space-y-8 max-w-3xl">
          {/* Zalo Section */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] p-6 shadow-xs space-y-4">
            <h2 className="font-display text-lg font-bold text-[#1A1E17]">
              1. Cài đặt số điện thoại Zalo nhận đơn
            </h2>
            <p className="text-xs text-[#555D4E]">
              Khi khách bấm <strong>Đặt hàng</strong>, trình duyệt sẽ tự động mở ứng dụng Zalo chat tới số này với tin nhắn soạn sẵn toàn bộ thông tin đơn hàng.
            </p>
            <div className="flex gap-3 max-w-md">
              <input
                type="text"
                value={localZalo}
                onChange={(e) => setLocalZalo(e.target.value)}
                placeholder="VD: 0768418568"
                className="flex-1 px-3 py-2 text-sm border border-[#E2E7DB] rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveZaloPhone(localZalo);
                  showToast('Đã lưu số điện thoại Zalo!');
                }}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer"
              >
                Lưu Zalo
              </button>
            </div>
          </div>

          {/* Google Sheets Sync Section */}
          <div className="bg-white rounded-xl border border-[#E2E7DB] p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-2 text-[#2B4B15]">
              <Table className="w-5 h-5" />
              <h2 className="font-display text-lg font-bold text-[#1A1E17]">
                2. Tự động đồng bộ đơn hàng qua Google Sheets (Khuyên dùng)
              </h2>
            </div>

            <p className="text-xs text-[#555D4E] leading-relaxed">
              Đây là giải pháp <strong>hoàn toàn miễn phí, dễ nhất và tự động 100%</strong>. Mỗi khi có khách đặt hàng trên web, đơn sẽ ngay lập tức được ghi thêm 1 dòng mới vào Google Trang Tính của bạn.
            </p>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#1A1E17]">
                Google Apps Script Webhook URL
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={localSheetUrl}
                  onChange={(e) => setLocalSheetUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 px-3 py-2 text-xs border border-[#E2E7DB] rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveGoogleSheetUrl(localSheetUrl);
                    showToast('Đã lưu link Webhook Google Sheet!');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-lg cursor-pointer"
                >
                  Lưu link
                </button>
                <button
                  type="button"
                  disabled={isTestingSheet}
                  onClick={handleTestGoogleSheet}
                  className="px-4 py-2 text-xs font-semibold text-[#2B4B15] bg-[#F2F5EE] hover:bg-[#E2E7DB] border border-[#E2E7DB] rounded-lg cursor-pointer"
                >
                  {isTestingSheet ? 'Đang gửi...' : 'Gửi thử đơn mẫu'}
                </button>
              </div>
            </div>

            {/* Step-by-Step Instructions */}
            <div className="p-5 rounded-xl bg-[#F2F5EE] border border-[#E2E7DB] space-y-3 text-xs">
              <p className="font-bold text-[#1A1E17] text-sm">
                Cách kết nối vào Google Sheet của bạn (khớp sẵn tab &ldquo;ĐƠN TỪ TRANG WEB&rdquo;):
              </p>
              <ol className="list-decimal pl-4 space-y-1.5 text-[#555D4E]">
                <li>
                  Mở file Google Sheet của bạn (hoặc tạo trang tính mới tại{' '}
                  <a
                    href="https://sheets.new"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#2B4B15] hover:underline inline-flex items-center gap-0.5"
                  >
                    sheets.new <ExternalLink className="w-3 h-3 inline" />
                  </a>
                  ).
                </li>
                <li>
                  Trên thanh menu phía trên, bấm <strong>Tiện ích</strong> (hoặc <i>Extensions</i>) →{' '}
                  <strong>Apps Script</strong>.
                </li>
                <li>
                  Xóa hết chữ cũ trong khung soạn thảo, bấm nút <strong>Chép mã</strong> bên dưới rồi dán vào và bấm biểu tượng <strong>Lưu (Ctrl+S)</strong>.
                </li>
                <li>
                  Bấm nút <strong>Triển khai (Deploy)</strong> ở góc trên phải → <strong>Tùy chọn triển khai mới</strong> → Chọn biểu tượng bánh răng chọn <strong>Ứng dụng web (Web app)</strong>. Ở mục <i>Ai có quyền truy cập</i>, chọn <strong>Bất kỳ ai (Anyone)</strong> → Bấm <strong>Triển khai</strong> và cấp quyền cho Google.
                </li>
                <li>
                  Sao chép đường dẫn Ứng dụng web (kết thúc bằng <code>/exec</code>), dán vào ô bên trên rồi bấm <strong>Lưu link</strong> → bấm <strong>Gửi thử đơn mẫu</strong> để kiểm tra!
                </li>
              </ol>

              <div className="pt-2">
                <div className="flex items-center justify-between pb-1.5">
                  <span className="font-semibold text-[#1A1E17]">Đoạn mã Google Apps Script:</span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#E2E7DB] rounded-md hover:bg-[#FAFBF8] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedScript ? 'Đã chép!' : 'Chép mã'}</span>
                  </button>
                </div>
                <pre className="p-3 bg-[#1A1E17] text-white rounded-lg text-[11px] overflow-x-auto font-mono max-h-48">
                  {GOOGLE_APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PRODUCT MODAL (UNCHANGED) */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1E17]/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-[#FAFBF8] rounded-2xl border border-[#E2E7DB] max-w-5xl w-full p-6 sm:p-8 shadow-2xl my-8 relative">
            <button
              type="button"
              onClick={() => setEditingProduct(null)}
              aria-label="Đóng"
              className="absolute top-6 right-6 w-9 h-9 rounded-full bg-white border border-[#E2E7DB] flex items-center justify-center text-[#1A1E17] hover:bg-[#F2F5EE] cursor-pointer z-10"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#E2E7DB]">
              <h2 className="font-display text-xl font-bold text-[#1A1E17]">
                Cập nhật sản phẩm {editingProduct.name}
              </h2>
            </div>

            {/* Inner Tabs */}
            <div className="flex items-center gap-2 mb-6">
              <button
                type="button"
                onClick={() => setEditTab('info')}
                className={`px-5 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
                  editTab === 'info'
                    ? 'bg-[#2B4B15] text-white border-[#2B4B15]'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Thông tin cơ bản
              </button>
              <button
                type="button"
                onClick={() => setEditTab('variants')}
                className={`px-5 py-2 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
                  editTab === 'variants'
                    ? 'bg-[#2B4B15] text-white border-[#2B4B15]'
                    : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                }`}
              >
                Phân loại hàng ({editingProduct.variants.length})
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-6">
              {editTab === 'info' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-[#E2E7DB] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1A1E17]">
                        Hình ảnh ({editingProduct.galleryImages.length}/20)
                      </p>
                      <span className="text-[11px] text-[#555D4E]">
                        Ảnh tải lên tự nén gọn để lưu đồng bộ lên Firebase
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {editingProduct.galleryImages.map((img, idx) => (
                        <div
                          key={idx}
                          className="relative aspect-square bg-[#F2F5EE] rounded-lg overflow-hidden border border-[#E2E7DB] group"
                        >
                          <StudioImage src={img} alt="product" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              if (idx === 0) return;
                              const next = [
                                img,
                                ...editingProduct.galleryImages.filter((_, i) => i !== idx),
                              ];
                              setEditingProduct({
                                ...editingProduct,
                                galleryImages: next,
                                image: next[0],
                              });
                            }}
                            className={`absolute inset-x-0 bottom-0 text-white text-[10px] text-center py-1 ${
                              idx === 0
                                ? 'bg-[#2B4B15]/85 font-bold cursor-default'
                                : 'bg-black/60 hover:bg-black/80 cursor-pointer'
                            }`}
                          >
                            {idx === 0 ? 'Đại diện' : 'Đặt đại diện'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const newImgs = editingProduct.galleryImages.filter((_, i) => i !== idx);
                              setEditingProduct({
                                ...editingProduct,
                                galleryImages: newImgs,
                                image: newImgs[0] || '/assets/products/sp1_img_0.jpg',
                              });
                            }}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-white text-red-600 flex items-center justify-center text-xs shadow cursor-pointer opacity-80 hover:opacity-100"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {editingProduct.galleryImages.length < 20 && (
                        <label className="aspect-square bg-[#F2F5EE] rounded-xl border-2 border-dashed border-[#E2E7DB] flex flex-col items-center justify-center text-xs text-[#555D4E] hover:border-[#2B4B15] cursor-pointer">
                          <Plus className="w-5 h-5 mb-1 text-[#2B4B15]" />
                          <span>+ Tải ảnh lên</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const compressed = await compressImageToDataUrl(f);
                                const newImgs = [...editingProduct.galleryImages, compressed].slice(0, 20);
                                setEditingProduct({
                                  ...editingProduct,
                                  galleryImages: newImgs,
                                  image: newImgs[0],
                                });
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Không thể xử lý ảnh vừa chọn.'
                                );
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {editingProduct.galleryImages.length < 20 && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="url"
                          value={galleryImageUrlInput}
                          onChange={(e) => setGalleryImageUrlInput(e.target.value)}
                          placeholder="Hoặc dán link ảnh (https://...) rồi bấm Thêm link"
                          className="flex-1 px-3 py-2 text-xs bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = galleryImageUrlInput.trim();
                            if (!cleaned) return;
                            const newImgs = [...editingProduct.galleryImages, cleaned].slice(0, 20);
                            setEditingProduct({
                              ...editingProduct,
                              galleryImages: newImgs,
                              image: newImgs[0],
                            });
                            setGalleryImageUrlInput('');
                          }}
                          className="px-3 py-2 text-xs font-semibold bg-[#F2F5EE] hover:bg-[#E2E7DB] border border-[#E2E7DB] rounded-lg cursor-pointer shrink-0"
                        >
                          + Thêm link
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white p-5 rounded-xl border border-[#E2E7DB] space-y-3 text-xs">
                      <p className="font-semibold text-sm text-[#1A1E17] mb-2">Mã sản phẩm</p>
                      <input
                        type="text"
                        value={editingProduct.code}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, code: e.target.value })
                        }
                        className="w-full p-2.5 border border-[#E2E7DB] rounded-lg font-mono font-bold"
                        required
                      />
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-[#E2E7DB] space-y-3 text-xs">
                      <p className="font-semibold text-sm text-[#1A1E17] mb-2">Trạng thái</p>
                      <label className="flex items-center gap-2 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingProduct.status === 'Hoạt động'}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              status: e.target.checked ? 'Hoạt động' : 'Hết hàng',
                            })
                          }
                          className="w-4 h-4 text-[#2B4B15] rounded"
                        />
                        <span>Đang hoạt động</span>
                      </label>
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-[#E2E7DB] space-y-3 text-xs">
                      <p className="font-semibold text-sm text-[#1A1E17] mb-2">Tên sản phẩm *</p>
                      <input
                        type="text"
                        value={editingProduct.name}
                        onChange={(e) =>
                          setEditingProduct({ ...editingProduct, name: e.target.value })
                        }
                        className="w-full p-2.5 border border-[#E2E7DB] rounded-lg font-semibold"
                        required
                      />
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-[#E2E7DB] space-y-3 text-xs">
                      <p className="font-semibold text-sm text-[#1A1E17] mb-2">Danh mục sản phẩm</p>
                      <select
                        value={editingProduct.category}
                        onChange={(e) => {
                          const selected = categoryMap.get(e.target.value);
                          setEditingProduct({
                            ...editingProduct,
                            category: e.target.value,
                            categoryLabel: selected?.label || editingProduct.categoryLabel,
                          });
                        }}
                        className="w-full p-2.5 border border-[#E2E7DB] rounded-lg font-semibold bg-white"
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name} ({cat.label})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Variant Table */}
                  <div className="bg-white rounded-xl border border-[#E2E7DB] overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-[#F2F5EE] border-b border-[#E2E7DB] text-[#555D4E]">
                        <tr>
                          <th className="p-3">Loại hàng</th>
                          <th className="p-3">Phân loại</th>
                          <th className="p-3">Giá bán</th>
                          <th className="p-3">Tồn kho</th>
                          <th className="p-3">Trạng thái</th>
                          <th className="p-3 text-right">Hành động</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E7DB]">
                        {editingProduct.variants.map((v) => (
                          <tr key={v.id} className="hover:bg-[#FAFBF8]">
                            <td className="p-3 font-semibold text-[#1A1E17] flex items-center gap-2">
                              <div className="w-8 h-8 rounded bg-[#F2F5EE] border overflow-hidden shrink-0">
                                <StudioImage
                                  src={v.image || editingProduct.image}
                                  alt={v.label}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <span>{v.label}</span>
                            </td>
                            <td className="p-3">Quy cách: {v.label}</td>
                            <td className="p-3 tabular-nums font-semibold">{formatVND(v.price)}</td>
                            <td className="p-3 tabular-nums">{v.stock}</td>
                            <td className="p-3">
                              <span className="px-2 py-0.5 bg-[#ECF3E1] text-[#3F6212] rounded font-medium">
                                Hoạt động
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => setEditingVariant(v)}
                                className="px-2.5 py-1 bg-[#F2F5EE] hover:bg-[#E2E7DB] rounded font-semibold cursor-pointer"
                              >
                                Chỉnh sửa
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-6 border-t border-[#E2E7DB]">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-6 py-2.5 bg-white border border-[#E2E7DB] text-[#1A1E17] rounded-xl font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#2B4B15] text-white rounded-xl font-semibold cursor-pointer hover:bg-[#3F6212]"
                >
                  Cập nhật
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT INDIVIDUAL VARIANT SLIDE-OVER */}
      {editingVariant && editingProduct && (
        <div
          className="fixed inset-0 z-60 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setEditingVariant(null)}
        >
          <div
            className="w-full max-w-md h-full bg-white border-l border-[#E2E7DB] p-6 shadow-2xl flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E7DB]">
                <h3 className="font-display text-base font-bold text-[#1A1E17]">Chi tiết loại hàng</h3>
                <button
                  type="button"
                  onClick={() => setEditingVariant(null)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-full bg-[#F2F5EE] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <p className="font-semibold mb-2">Hình ảnh riêng của loại hàng này</p>
                <div className="w-24 h-24 rounded-xl bg-[#F2F5EE] border border-[#E2E7DB] overflow-hidden relative mb-2">
                  <StudioImage
                    src={editingVariant.image || editingProduct.image}
                    alt={editingVariant.label}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 border border-[#E2E7DB] rounded-lg font-semibold hover:bg-[#F2F5EE] cursor-pointer inline-flex items-center">
                    <span>Thay ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const compressed = await compressImageToDataUrl(f);
                          const updated = editingProduct.variants.map((v) =>
                            v.id === editingVariant.id ? { ...v, image: compressed } : v
                          );
                          setEditingVariant({ ...editingVariant, image: compressed });
                          setEditingProduct({ ...editingProduct, variants: updated });
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Không thể xử lý ảnh vừa chọn.'
                          );
                        }
                      }}
                    />
                  </label>
                  {editingVariant.image && (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = editingProduct.variants.map((v) =>
                          v.id === editingVariant.id ? { ...v, image: undefined } : v
                        );
                        setEditingVariant({ ...editingVariant, image: undefined });
                        setEditingProduct({ ...editingProduct, variants: updated });
                      }}
                      className="px-3 py-1.5 border border-red-200 text-red-600 rounded-lg font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5 mt-2">
                  <input
                    type="url"
                    value={variantImageUrlInput}
                    onChange={(e) => setVariantImageUrlInput(e.target.value)}
                    placeholder="Hoặc dán link ảnh (https://...)"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-[#FAFBF8] border border-[#E2E7DB] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = variantImageUrlInput.trim();
                      if (!cleaned) return;
                      const updated = editingProduct.variants.map((v) =>
                        v.id === editingVariant.id ? { ...v, image: cleaned } : v
                      );
                      setEditingVariant({ ...editingVariant, image: cleaned });
                      setEditingProduct({ ...editingProduct, variants: updated });
                      setVariantImageUrlInput('');
                    }}
                    className="px-2.5 py-1.5 border border-[#E2E7DB] rounded-lg font-semibold bg-[#F2F5EE] hover:bg-[#E2E7DB] cursor-pointer"
                  >
                    Dùng link
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Tên loại hàng *</label>
                <input
                  type="text"
                  value={editingVariant.label}
                  onChange={(e) => {
                    const updatedLabel = e.target.value;
                    const updatedVariants = editingProduct.variants.map((v) =>
                      v.id === editingVariant.id ? { ...v, label: updatedLabel } : v
                    );
                    setEditingVariant({ ...editingVariant, label: updatedLabel });
                    setEditingProduct({ ...editingProduct, variants: updatedVariants });
                  }}
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Giá bán *</label>
                <input
                  type="number"
                  value={editingVariant.price}
                  onChange={(e) => {
                    const p = Number(e.target.value);
                    const updatedVariants = editingProduct.variants.map((v) =>
                      v.id === editingVariant.id ? { ...v, price: p } : v
                    );
                    setEditingVariant({ ...editingVariant, price: p });
                    const prices = updatedVariants.map((item) => item.price);
                    setEditingProduct({
                      ...editingProduct,
                      variants: updatedVariants,
                      priceMin: Math.min(...prices),
                      priceMax: Math.max(...prices),
                    });
                  }}
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Tồn kho *</label>
                <input
                  type="number"
                  value={editingVariant.stock}
                  onChange={(e) => {
                    const st = Number(e.target.value);
                    const updatedVariants = editingProduct.variants.map((v) =>
                      v.id === editingVariant.id ? { ...v, stock: st } : v
                    );
                    setEditingVariant({ ...editingVariant, stock: st });
                    const totalStock = updatedVariants.reduce((sum, item) => sum + item.stock, 0);
                    setEditingProduct({
                      ...editingProduct,
                      variants: updatedVariants,
                      stock: totalStock,
                    });
                  }}
                  className="w-full p-2.5 border border-[#E2E7DB] rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E7DB]">
              <button
                type="button"
                onClick={() => setEditingVariant(null)}
                className="w-full py-3 bg-[#2B4B15] text-white font-semibold rounded-xl cursor-pointer hover:bg-[#3F6212]"
              >
                Xong
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN FULL ORDER EDIT MODAL */}
      {editingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1E17]/60 backdrop-blur-xs"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E7DB] max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E2E7DB] flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1A1E17]">
                  Chỉnh sửa đơn #{editingOrder.orderCode}
                </h3>
                <p className="text-xs text-[#555D4E]">
                  Sửa thông tin khách hàng, đổi phân loại/số lượng hoặc thêm sản phẩm mới vào đơn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="w-8 h-8 rounded-full bg-[#F2F5EE] flex items-center justify-center text-[#1A1E17] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (editingOrder.items.length === 0) {
                  showToast('Đơn hàng phải có ít nhất 1 sản phẩm!');
                  return;
                }
                setIsSavingOrderEdit(true);
                try {
                  const newSubtotal = editingOrder.items.reduce(
                    (s, it) => s + it.unitPrice * it.quantity,
                    0
                  );
                  const finalOrder: OrderRecord = {
                    ...editingOrder,
                    subtotal: newSubtotal,
                    total: Math.max(0, newSubtotal - editingOrder.discount + editingOrder.shippingFee),
                  };
                  await onUpdateOrder(finalOrder);
                  setEditingOrder(null);
                  showToast(`Đã lưu chỉnh sửa đơn #${finalOrder.orderCode}!`);
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : 'Không thể lưu chỉnh sửa đơn hàng.'
                  );
                } finally {
                  setIsSavingOrderEdit(false);
                }
              }}
              className="flex-1 overflow-y-auto p-6 space-y-5 text-xs"
            >
              {/* Customer Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAFBF8] p-4 rounded-xl border border-[#E2E7DB]">
                <div>
                  <label className="block font-semibold mb-1">Họ tên khách *</label>
                  <input
                    type="text"
                    required
                    value={editingOrder.customer.fullName}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        customer: { ...editingOrder.customer, fullName: e.target.value },
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Số điện thoại *</label>
                  <input
                    type="text"
                    required
                    value={editingOrder.customer.phone}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        customer: { ...editingOrder.customer, phone: e.target.value },
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Địa chỉ *</label>
                  <input
                    type="text"
                    required
                    value={editingOrder.customer.address}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        customer: { ...editingOrder.customer, address: e.target.value },
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tỉnh / Thành phố *</label>
                  <input
                    type="text"
                    required
                    value={editingOrder.customer.city}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        customer: { ...editingOrder.customer, city: e.target.value },
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Hình thức vận chuyển</label>
                  <input
                    type="text"
                    value={editingOrder.shippingMethod || ''}
                    onChange={(e) =>
                      setEditingOrder({ ...editingOrder, shippingMethod: e.target.value })
                    }
                    placeholder="VD: SPX toàn quốc (14.000₫)"
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phí vận chuyển (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingOrder.shippingFee}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        shippingFee: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Trạng thái đơn</label>
                  <select
                    value={editingOrder.status}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        status: e.target.value as OrderRecord['status'],
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  >
                    <option value="Đang chuẩn bị hàng">Đang chuẩn bị hàng</option>
                    <option value="Đang giao hàng">Đang giao hàng</option>
                    <option value="Đã giao thành công">Đã giao thành công</option>
                    <option value="Đã hủy">Đã hủy (Hoàn tồn kho)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Giảm giá (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingOrder.discount}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        discount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Ghi chú đơn</label>
                  <input
                    type="text"
                    value={editingOrder.customer.note || ''}
                    onChange={(e) =>
                      setEditingOrder({
                        ...editingOrder,
                        customer: { ...editingOrder.customer, note: e.target.value },
                      })
                    }
                    placeholder="Ghi chú giao hàng..."
                    className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                  />
                </div>
                {editingOrder.customer.extraFields &&
                  Object.entries(editingOrder.customer.extraFields).map(([k, val]) => {
                    const label =
                      checkoutFormConfig.fields.find((f) => f.key === k)?.label || k;
                    return (
                      <div key={k} className="sm:col-span-2">
                        <label className="block font-semibold mb-1">{label}</label>
                        <input
                          type="text"
                          value={val || ''}
                          onChange={(e) =>
                            setEditingOrder({
                              ...editingOrder,
                              customer: {
                                ...editingOrder.customer,
                                extraFields: {
                                  ...(editingOrder.customer.extraFields || {}),
                                  [k]: e.target.value,
                                },
                              },
                            })
                          }
                          className="w-full p-2 bg-white border border-[#E2E7DB] rounded-lg"
                        />
                      </div>
                    );
                  })}
              </div>

              {/* Existing Items in Order */}
              <div className="space-y-2.5">
                <p className="font-bold text-sm text-[#1A1E17]">
                  Sản phẩm trong đơn ({editingOrder.items.length})
                </p>
                <div className="space-y-2">
                  {editingOrder.items.map((it, idx) => {
                    const catalogProd = productMap.get(it.productId);
                    return (
                      <div
                        key={`${it.cartKey}_${idx}`}
                        className="p-3 rounded-xl border border-[#E2E7DB] bg-white flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-lg bg-[#F2F5EE] border overflow-hidden shrink-0">
                            <StudioImage src={it.image} alt={it.name} className="w-full h-full object-cover" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#1A1E17] truncate">{it.name}</p>
                            {catalogProd && catalogProd.variants.length > 0 ? (
                              <select
                                value={it.variantId}
                                onChange={(e) => {
                                  const nextVar = catalogProd.variants.find(
                                    (v) => v.id === e.target.value
                                  );
                                  if (!nextVar) return;
                                  setEditingOrder({
                                    ...editingOrder,
                                    items: editingOrder.items.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            variantId: nextVar.id,
                                            variantLabel: nextVar.label,
                                            unitPrice: nextVar.price,
                                            image: nextVar.image || row.image,
                                            cartKey: `${row.productId}__${nextVar.id}`,
                                          }
                                        : row
                                    ),
                                  });
                                }}
                                className="mt-1 p-1 text-[11px] bg-[#F2F5EE] border border-[#E2E7DB] rounded"
                              >
                                {catalogProd.variants.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.label} ({formatVND(v.price)})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-[11px] text-[#555D4E]">{it.variantLabel}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <input
                            type="number"
                            min={0}
                            value={it.unitPrice}
                            onChange={(e) => {
                              const p = Math.max(0, Number(e.target.value) || 0);
                              setEditingOrder({
                                ...editingOrder,
                                items: editingOrder.items.map((row, rIdx) =>
                                  rIdx === idx ? { ...row, unitPrice: p } : row
                                ),
                              });
                            }}
                            title="Đơn giá"
                            className="w-24 p-1.5 text-right font-mono border border-[#E2E7DB] rounded-lg"
                          />

                          <div className="inline-flex items-center border border-[#E2E7DB] rounded-lg">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingOrder({
                                  ...editingOrder,
                                  items: editingOrder.items
                                    .map((row, rIdx) =>
                                      rIdx === idx ? { ...row, quantity: row.quantity - 1 } : row
                                    )
                                    .filter((row) => row.quantity > 0),
                                })
                              }
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F5EE] cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center font-semibold tabular-nums">
                              {it.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingOrder({
                                  ...editingOrder,
                                  items: editingOrder.items.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, quantity: row.quantity + 1 } : row
                                  ),
                                })
                              }
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F5EE] cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingOrder({
                                ...editingOrder,
                                items: editingOrder.items.filter((_, rIdx) => rIdx !== idx),
                              })
                            }
                            aria-label="Xóa sản phẩm khỏi đơn"
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add Product into Order */}
                {products.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#F2F5EE] border border-[#E2E7DB] space-y-2.5">
                    <p className="font-bold text-[#2B4B15]">+ Thêm sản phẩm vào đơn này</p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <select
                        value={orderAddProdId}
                        onChange={(e) => {
                          const nextProd = productMap.get(e.target.value);
                          setOrderAddProdId(e.target.value);
                          setOrderAddVarId(nextProd?.variants[0]?.id || '');
                        }}
                        className="sm:col-span-5 p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={orderAddVarId}
                        onChange={(e) => setOrderAddVarId(e.target.value)}
                        className="sm:col-span-4 p-2 bg-white border border-[#E2E7DB] rounded-lg"
                      >
                        {(productMap.get(orderAddProdId)?.variants || []).map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} ({formatVND(v.price)} · Còn {v.stock})
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min={1}
                        value={orderAddQty}
                        onChange={(e) => setOrderAddQty(Math.max(1, Number(e.target.value) || 1))}
                        className="sm:col-span-1 p-2 bg-white border border-[#E2E7DB] rounded-lg text-center font-mono"
                      />

                      <button
                        type="button"
                        onClick={() => {
                          const prod = productMap.get(orderAddProdId) || products[0];
                          if (!prod) return;
                          const variant =
                            prod.variants.find((v) => v.id === orderAddVarId) || prod.variants[0];
                          if (!variant) return;
                          const cartKey = `${prod.id}__${variant.id}`;
                          const existingIdx = editingOrder.items.findIndex(
                            (it) => it.productId === prod.id && it.variantId === variant.id
                          );
                          if (existingIdx !== -1) {
                            setEditingOrder({
                              ...editingOrder,
                              items: editingOrder.items.map((it, i) =>
                                i === existingIdx
                                  ? { ...it, quantity: it.quantity + orderAddQty }
                                  : it
                              ),
                            });
                          } else {
                            setEditingOrder({
                              ...editingOrder,
                              items: [
                                ...editingOrder.items,
                                {
                                  cartKey,
                                  productId: prod.id,
                                  name: prod.name,
                                  image: variant.image || prod.image,
                                  variantId: variant.id,
                                  variantLabel: variant.label,
                                  unitPrice: variant.price,
                                  quantity: orderAddQty,
                                },
                              ],
                            });
                          }
                        }}
                        className="sm:col-span-2 py-2 px-3 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-semibold rounded-lg cursor-pointer"
                      >
                        + Thêm
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Total Summary */}
              <div className="p-4 rounded-xl bg-[#FAFBF8] border border-[#E2E7DB] flex items-center justify-between">
                <span className="font-semibold text-[#555D4E]">Tổng đơn hàng sau chỉnh sửa:</span>
                <span className="text-lg font-bold text-[#2B4B15] font-mono tabular-nums">
                  {formatVND(
                    Math.max(
                      0,
                      editingOrder.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0) -
                        editingOrder.discount +
                        editingOrder.shippingFee
                    )
                  )}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E7DB]">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-5 py-2.5 bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#1A1E17] font-semibold rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingOrderEdit}
                  className="px-6 py-2.5 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {isSavingOrderEdit ? 'Đang lưu...' : 'Lưu thay đổi đơn hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
