import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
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
  ProductVariant,
} from './data/products';
import { Header } from './components/Header';
import { CatalogSection } from './components/CatalogSection';
import { ProductModal } from './components/ProductModal';
import { CartDrawer } from './components/CartDrawer';
import { AdminView } from './components/AdminView';
import { formatVND, generateOrderCode } from './utils/format';
import {
  auth,
  checkUserIsAdmin,
  formatFirestoreErrorForUser,
  googleProvider,
  PRIMARY_ADMIN_EMAIL,
  testConnection,
} from './firebase';
import {
  adminBatchDeleteOrdersInFirebase,
  adminBatchUpdateOrderStatusInFirebase,
  adminDeleteOrderInFirebase,
  adminDeleteProductInFirebase,
  adminMergeOrdersInFirebase,
  adminSaveCategoriesInFirebase,
  adminSaveProductInFirebase,
  adminSaveSettingsInFirebase,
  adminUpdateOrderInFirebase,
  customerEditOrderInFirebase,
  forceSyncProductsToFirebase,
  loadSettingsFromFirebase,
  placeOrderInFirebase,
  seedInitialCatalogIfNeeded,
  subscribeAdminOrders,
  subscribeCategories,
  subscribeProducts,
  subscribeStoreSettings,
} from './services/firebaseStore';

const STORAGE_KEYS = {
  CATEGORIES: 'chiboki_categories_v1',
  PRODUCTS: 'chiboki_products_v3',
  CART: 'chiboki_cart_v3',
  ORDERS: 'chiboki_orders_v3',
  RECENT_CODES: 'chiboki_recent_order_codes_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [categories, setCategories] = useState<CategoryRecord[]>(() => {
    const stored = readStorage<CategoryRecord[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_CATEGORIES;
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const stored = readStorage<Product[]>(STORAGE_KEYS.PRODUCTS, CHIBOKI_PRODUCTS);
    return Array.isArray(stored) && stored.length >= CHIBOKI_PRODUCTS.length
      ? stored
      : CHIBOKI_PRODUCTS;
  });
  const [cart, setCart] = useState<CartItem[]>(() => readStorage(STORAGE_KEYS.CART, []));
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStorage(STORAGE_KEYS.ORDERS, INITIAL_ORDERS)
  );
  const [googleSheetUrl, setGoogleSheetUrl] = useState<string>(() =>
    readStorage('kiwi_google_sheet_url', '')
  );
  const [zaloPhone, setZaloPhone] = useState<string>(() =>
    readStorage('kiwi_zalo_phone', '0768418568')
  );
  const [checkoutFormConfig, setCheckoutFormConfig] = useState<CheckoutFormConfig>(() =>
    readStorage('kiwi_checkout_form_v1', DEFAULT_CHECKOUT_FORM_CONFIG)
  );

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  // Firebase Auth & Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [isAdminViewOpen, setIsAdminViewOpen] = useState<boolean>(false);
  const [isRefreshingOrders, setIsRefreshingOrders] = useState<boolean>(false);

  const [firebaseProductCount, setFirebaseProductCount] = useState<number>(0);
  const [isCatalogSyncedToFirebase, setIsCatalogSyncedToFirebase] = useState<boolean>(true);
  const [isSyncingFirebase, setIsSyncingFirebase] = useState<boolean>(false);
  const [adminSaveError, setAdminSaveError] = useState<string>('');

  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const [showPromoBar, setShowPromoBar] = useState(true);
  const [cartToast, setCartToast] = useState<string | null>(null);

  const settingsRef = useRef({ zaloPhone, googleSheetUrl, checkoutFormConfig });
  useEffect(() => {
    settingsRef.current = { zaloPhone, googleSheetUrl, checkoutFormConfig };
  }, [zaloPhone, googleSheetUrl, checkoutFormConfig]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  // 1. Test Firebase connectivity & subscribe realtime to Categories, Products, and Settings
  useEffect(() => {
    void testConnection().then((res) => {
      if (!res.ok && res.error) {
        setAdminSaveError(res.error);
      }
    });

    const unsubCategories = subscribeCategories((fbCategories) => {
      if (fbCategories.length > 0) {
        setCategories(fbCategories);
      }
    });

    const unsubProducts = subscribeProducts((fbProducts) => {
      setFirebaseProductCount(fbProducts.length);
      if (fbProducts.length > 0) {
        setProducts(fbProducts);
        setIsCatalogSyncedToFirebase(true);
      } else {
        setIsCatalogSyncedToFirebase(false);
      }
    });

    const unsubSettings = subscribeStoreSettings((settings) => {
      setZaloPhone(settings.zaloPhone || '0768418568');
      setGoogleSheetUrl(settings.googleSheetUrl || '');
      if (settings.checkoutForm) {
        setCheckoutFormConfig(settings.checkoutForm);
      }
    });

    return () => {
      unsubCategories();
      unsubProducts();
      unsubSettings();
    };
  }, []);

  // 2. Listen to Firebase Auth -> Seed initial catalog if admin & subscribe realtime to Orders
  useEffect(() => {
    let active = true;
    let unsubOrders: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);

      if (unsubOrders) {
        unsubOrders();
        unsubOrders = null;
      }

      if (!user) {
        setIsAdminLoggedIn(false);
        setIsAdminViewOpen(false);
        return;
      }

      const allowed = await checkUserIsAdmin(user);
      if (!active) return;

      if (!allowed) {
        setIsAdminLoggedIn(false);
        setIsAdminViewOpen(false);
        return;
      }

      setIsAdminLoggedIn(true);
      setIsRefreshingOrders(true);

      // Seed missing categories/products/settings on first Admin login
      seedInitialCatalogIfNeeded({
        zaloPhone: settingsRef.current.zaloPhone,
        googleSheetUrl: settingsRef.current.googleSheetUrl,
        checkoutForm: settingsRef.current.checkoutFormConfig,
      })
        .then(() => {
          if (active) setAdminSaveError('');
        })
        .catch((err) => {
          if (active) setAdminSaveError(formatFirestoreErrorForUser(err));
        });

      unsubOrders = subscribeAdminOrders(true, (fbOrders) => {
        if (!active) return;
        setOrders(fbOrders);
        setIsRefreshingOrders(false);
        setAdminSaveError('');
      });
    });

    return () => {
      active = false;
      if (unsubOrders) unsubOrders();
      unsubAuth();
    };
  }, []);

  const openAdminLoginPrompt = useCallback(() => {
    setAdminLoginError('');
    setShowAdminLoginModal(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        if (isAdminLoggedIn) {
          setIsAdminViewOpen(true);
        } else {
          openAdminLoginPrompt();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdminLoggedIn, openAdminLoginPrompt]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
    } catch {}
  }, [categories]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch {}
  }, [products]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch {}
  }, [orders]);

  useEffect(() => {
    try {
      window.localStorage.setItem('kiwi_google_sheet_url', JSON.stringify(googleSheetUrl));
    } catch {}
  }, [googleSheetUrl]);

  useEffect(() => {
    try {
      window.localStorage.setItem('kiwi_zalo_phone', JSON.stringify(zaloPhone));
    } catch {}
  }, [zaloPhone]);

  useEffect(() => {
    try {
      window.localStorage.setItem('kiwi_checkout_form_v1', JSON.stringify(checkoutFormConfig));
    } catch {}
  }, [checkoutFormConfig]);

  const filteredProducts = useMemo(() => {
    const q = submittedSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.variants.some((v) => v.label.toLowerCase().includes(q))
      );
    });
  }, [products, activeCategory, submittedSearch]);

  const accumulateCartItem = (product: Product, variant: ProductVariant, quantity: number) => {
    const cartKey = `${product.id}__${variant.id}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.cartKey === cartKey);
      if (existing) {
        return prev.map((i) =>
          i.cartKey === cartKey
            ? { ...i, quantity: i.quantity + quantity, selected: true }
            : i
        );
      }
      return [
        ...prev,
        {
          cartKey,
          productId: product.id,
          name: product.name,
          image: variant.image || product.image,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice: variant.price,
          quantity,
          selected: true,
        },
      ];
    });
  };

  const handleAddToCart = (product: Product, variant: ProductVariant, quantity: number) => {
    accumulateCartItem(product, variant, quantity);
    setCartToast(`Đã thêm ${quantity}× ${product.name} (${variant.label}) vào giỏ hàng!`);
    window.setTimeout(() => {
      setCartToast((curr) => (curr && curr.includes(product.name) ? null : curr));
    }, 4000);
  };

  const handleBuyNow = (product: Product, variant: ProductVariant, quantity: number) => {
    accumulateCartItem(product, variant, quantity);
    setCartDrawerOpen(true);
  };

  const handleUpdateCartQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.cartKey === cartKey ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((i) => i.cartKey !== cartKey));
  };

  const handleRemoveSelectedItems = () => {
    setCart((prev) => prev.filter((i) => i.selected === false));
  };

  const handleToggleSelectItem = (cartKey: string) => {
    setCart((prev) =>
      prev.map((i) =>
        i.cartKey === cartKey ? { ...i, selected: i.selected === false } : i
      )
    );
  };

  const handleToggleSelectAll = (selected: boolean) => {
    setCart((prev) => prev.map((i) => ({ ...i, selected })));
  };

  const handleChangeItemVariant = (cartKey: string, newVariant: ProductVariant) => {
    setCart((prev) => {
      const target = prev.find((i) => i.cartKey === cartKey);
      if (!target) return prev;
      const newKey = `${target.productId}__${newVariant.id}`;
      if (newKey === cartKey) return prev;

      const duplicate = prev.find((i) => i.cartKey === newKey);
      if (duplicate) {
        return prev
          .filter((i) => i.cartKey !== cartKey)
          .map((i) =>
            i.cartKey === newKey
              ? {
                  ...i,
                  quantity: i.quantity + target.quantity,
                  selected: target.selected ?? true,
                }
              : i
          );
      }

      return prev.map((i) =>
        i.cartKey === cartKey
          ? {
              ...i,
              cartKey: newKey,
              variantId: newVariant.id,
              variantLabel: newVariant.label,
              unitPrice: newVariant.price,
              image: newVariant.image || i.image,
            }
          : i
      );
    });
  };

  const handleCreateOrder = async (payload: {
    items: CartItem[];
    customer: OrderCustomer;
    subtotal: number;
    shippingFee: number;
    shippingMethod: string;
    total: number;
  }): Promise<{ order: OrderRecord; editToken: string | null }> => {
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(
      now.getMonth() + 1
    ).padStart(2, '0')}/${now.getFullYear()} · ${String(now.getHours()).padStart(
      2,
      '0'
    )}:${String(now.getMinutes()).padStart(2, '0')}`;

    const cleanItems = payload.items.map(({ selected: _sel, ...rest }) => rest);
    const draftOrder: OrderRecord = {
      orderCode: generateOrderCode(),
      createdAt: formattedDate,
      status: 'Đang chuẩn bị hàng',
      paymentMethod: 'zalo',
      shippingMethod: payload.shippingMethod,
      items: cleanItems,
      subtotal: payload.subtotal,
      discount: 0,
      shippingFee: payload.shippingFee,
      total: payload.total,
      customer: { ...payload.customer },
    };

    try {
      const result = await placeOrderInFirebase(draftOrder, products);
      setProducts(result.products);
      setOrders((prev) => [
        result.order,
        ...prev.filter((o) => o.orderCode !== result.order.orderCode),
      ]);

      try {
        const prevCodes = readStorage<string[]>(STORAGE_KEYS.RECENT_CODES, []);
        const nextCodes = [
          result.order.orderCode,
          ...prevCodes.filter((c) => c !== result.order.orderCode),
        ].slice(0, 6);
        window.localStorage.setItem(STORAGE_KEYS.RECENT_CODES, JSON.stringify(nextCodes));
      } catch {}

      const orderedKeys = new Set(payload.items.map((i) => i.cartKey));
      setCart((prev) => prev.filter((i) => !orderedKeys.has(i.cartKey)));

      return { order: result.order, editToken: result.editToken };
    } catch (err) {
      throw new Error(formatFirestoreErrorForUser(err));
    }
  };

  const handleUpdatePlacedOrder = async (
    orderCode: string,
    editToken: string | null,
    payload: {
      customer: OrderCustomer;
      items: CartItem[];
      shippingFee?: number;
      shippingMethod?: string;
    }
  ): Promise<OrderRecord | null> => {
    if (!editToken) {
      throw new Error('Phiên chỉnh sửa đơn hàng đã hết hạn.');
    }
    const prevOrder = orders.find((o) => o.orderCode === orderCode);
    if (!prevOrder) {
      throw new Error('Không tìm thấy đơn hàng để cập nhật.');
    }
    const cleanItems = payload.items.map(({ selected: _sel, ...rest }) => rest);

    try {
      const result = await customerEditOrderInFirebase(
        orderCode,
        editToken,
        prevOrder,
        payload.customer,
        cleanItems,
        products,
        payload.shippingFee !== undefined
          ? { shippingFee: payload.shippingFee, shippingMethod: payload.shippingMethod }
          : undefined
      );

      setProducts(result.products);
      setOrders((prev) =>
        prev.map((o) => (o.orderCode === result.order.orderCode ? result.order : o))
      );
      return result.order;
    } catch (err) {
      throw new Error(formatFirestoreErrorForUser(err));
    }
  };

  const handleSaveCategories = async (
    nextCategories: CategoryRecord[],
    nextProducts?: Product[]
  ) => {
    setCategories(nextCategories);
    if (nextProducts) {
      setProducts(nextProducts);
    }
    if (!isAdminLoggedIn) return;
    try {
      await adminSaveCategoriesInFirebase(nextCategories, nextProducts);
      setAdminSaveError('');
    } catch (err) {
      setAdminSaveError(formatFirestoreErrorForUser(err));
    }
  };

  const handleUpdateOrderStatus = async (orderCode: string, newStatus: OrderRecord['status']) => {
    if (!isAdminLoggedIn) return;
    const prevOrder = orders.find((o) => o.orderCode === orderCode);
    if (!prevOrder) return;
    try {
      await adminUpdateOrderInFirebase(prevOrder, { ...prevOrder, status: newStatus }, products);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleAdminUpdateOrder = async (updated: OrderRecord) => {
    if (!isAdminLoggedIn) return;
    const prevOrder = orders.find((o) => o.orderCode === updated.orderCode);
    if (!prevOrder) return;
    try {
      await adminUpdateOrderInFirebase(prevOrder, updated, products);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleMergeOrders = async (targetOrderCode: string, sourceOrderCode: string) => {
    if (!isAdminLoggedIn) return;
    const target = orders.find((o) => o.orderCode === targetOrderCode);
    const source = orders.find((o) => o.orderCode === sourceOrderCode);
    if (!target || !source) return;
    try {
      await adminMergeOrdersInFirebase(target, source, products);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleDeleteOrder = async (
    orderCode: string,
    options?: { restoreStock?: boolean }
  ) => {
    if (!isAdminLoggedIn) return;
    const existing = orders.find((o) => o.orderCode === orderCode);
    if (!existing) return;
    try {
      await adminDeleteOrderInFirebase(existing, products, options);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleDeleteOrdersBulk = async (
    orderCodes: string[],
    options?: { restoreStock?: boolean }
  ) => {
    if (!isAdminLoggedIn) return;
    const targets = orders.filter((o) => orderCodes.includes(o.orderCode));
    if (targets.length === 0) return;
    try {
      await adminBatchDeleteOrdersInFirebase(targets, products, options);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleUpdateOrderStatusBulk = async (
    orderCodes: string[],
    newStatus: OrderRecord['status']
  ) => {
    if (!isAdminLoggedIn) return;
    if (orderCodes.length === 0) return;
    try {
      await adminBatchUpdateOrderStatusInFirebase(orderCodes, newStatus);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    }
  };

  const handleForceSyncFirebase = async () => {
    if (!isAdminLoggedIn) return;
    setIsSyncingFirebase(true);
    try {
      await adminSaveCategoriesInFirebase(categories);
      await forceSyncProductsToFirebase(products);
      await adminSaveSettingsInFirebase(zaloPhone, googleSheetUrl, checkoutFormConfig);
      setIsCatalogSyncedToFirebase(true);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingFirebase(false);
    }
  };

  const handleRestoreDefaultProducts = async () => {
    if (!isAdminLoggedIn) return;
    setIsSyncingFirebase(true);
    try {
      const mergedMap = new Map<string, Product>();
      for (const p of products) mergedMap.set(p.id, p);
      for (const defP of CHIBOKI_PRODUCTS) {
        if (!mergedMap.has(defP.id)) {
          mergedMap.set(defP.id, defP);
        }
      }
      const nextProducts = Array.from(mergedMap.values());
      const nextCategories = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
      setCategories(nextCategories);
      setProducts(nextProducts);
      await adminSaveCategoriesInFirebase(nextCategories);
      await forceSyncProductsToFirebase(nextProducts);
      setIsCatalogSyncedToFirebase(true);
      setAdminSaveError('');
    } catch (err) {
      const msg = formatFirestoreErrorForUser(err);
      setAdminSaveError(msg);
      throw new Error(msg);
    } finally {
      setIsSyncingFirebase(false);
    }
  };

  const handleRefreshFirebaseWorkspace = async () => {
    if (!isAdminLoggedIn) return;
    setIsRefreshingOrders(true);
    try {
      const conn = await testConnection();
      if (!conn.ok && conn.error) {
        setAdminSaveError(conn.error);
        return;
      }
      const latestSettings = await loadSettingsFromFirebase();
      if (latestSettings) {
        setZaloPhone(latestSettings.zaloPhone || '0768418568');
        setGoogleSheetUrl(latestSettings.googleSheetUrl || '');
        if (latestSettings.checkoutForm) {
          setCheckoutFormConfig(latestSettings.checkoutForm);
        }
      }
      setAdminSaveError('');
    } catch (err) {
      setAdminSaveError(formatFirestoreErrorForUser(err));
    } finally {
      setIsRefreshingOrders(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAdminLoginError('');
    setIsAuthLoading(true);
    try {
      let user = auth.currentUser;
      if (!user || !(await checkUserIsAdmin(user))) {
        const cred = await signInWithPopup(auth, googleProvider);
        user = cred.user;
      }
      const allowed = await checkUserIsAdmin(user);
      if (!allowed) {
        await signOut(auth);
        setAdminLoginError(
          `Tài khoản Google "${user.email || 'không xác định'}" không có quyền quản trị. Vui lòng dùng ${PRIMARY_ADMIN_EMAIL}.`
        );
        return;
      }
      setIsAdminLoggedIn(true);
      setIsAdminViewOpen(true);
      setShowAdminLoginModal(false);
      setAdminLoginError('');
    } catch (err) {
      const errCode =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      const combined = `${errCode} ${rawMsg}`.toLowerCase();

      if (combined.includes('unauthorized-domain')) {
        setAdminLoginError(
          'Tên miền trang web hiện tại chưa được cấp phép trong Firebase. Hãy vào Firebase Console → Authentication → Settings → Authorized domains và thêm tên miền của bạn (ví dụ: ten-web.netlify.app).'
        );
      } else if (
        combined.includes('popup-closed-by-user') ||
        combined.includes('cancelled-popup-request')
      ) {
        setAdminLoginError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else if (combined.includes('popup-blocked')) {
        setAdminLoginError(
          'Trình duyệt đã chặn cửa sổ bật lên (Popup). Vui lòng cho phép popup cho trang web này rồi bấm thử lại.'
        );
      } else {
        setAdminLoginError(rawMsg || 'Không thể đăng nhập bằng Google lúc này.');
      }
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleLogoutAdmin = async () => {
    setIsAdminViewOpen(false);
    setIsAdminLoggedIn(false);
    try {
      await signOut(auth);
    } catch {}
  };

  const totalCartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const selectedCartTotal = cart
    .filter((i) => i.selected !== false)
    .reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF8] text-[#1A1E17]">
      <Header
        cartCount={totalCartCount}
        onOpenCart={() => setCartDrawerOpen(true)}
        showPromoBar={showPromoBar}
        onDismissPromoBar={() => setShowPromoBar(false)}
        onOpenAdmin={() => {
          if (isAdminLoggedIn) {
            setIsAdminViewOpen(true);
          } else {
            openAdminLoginPrompt();
          }
        }}
        onGoHome={() => setIsAdminViewOpen(false)}
        isAdminLoggedIn={isAdminLoggedIn}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={() => setSubmittedSearch(searchQuery)}
        onLogoAdminTrigger={() => {
          if (isAdminLoggedIn) {
            setIsAdminViewOpen(true);
          } else {
            openAdminLoginPrompt();
          }
        }}
      />

      <main className="flex-1">
        {isAdminLoggedIn && isAdminViewOpen ? (
          <AdminView
            products={products}
            categories={categories}
            orders={orders}
            onUpdateProduct={(updated) => {
              setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              if (!isAdminLoggedIn) return;
              void adminSaveProductInFirebase(updated)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            onUpdateProductsBulk={(nextProducts) => {
              setProducts(nextProducts);
              if (!isAdminLoggedIn) return;
              void forceSyncProductsToFirebase(nextProducts)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            onSaveCategories={handleSaveCategories}
            onAddProduct={(newProd) => {
              setProducts((prev) => [newProd, ...prev]);
              if (!isAdminLoggedIn) return;
              void adminSaveProductInFirebase(newProd)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            onDeleteProduct={(id) => {
              setProducts((prev) => prev.filter((p) => p.id !== id));
              if (!isAdminLoggedIn) return;
              void adminDeleteProductInFirebase(id)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onUpdateOrderStatusBulk={handleUpdateOrderStatusBulk}
            onUpdateOrder={handleAdminUpdateOrder}
            onMergeOrders={handleMergeOrders}
            onDeleteOrder={handleDeleteOrder}
            onDeleteOrdersBulk={handleDeleteOrdersBulk}
            onRefreshOrders={handleRefreshFirebaseWorkspace}
            isRefreshingOrders={isRefreshingOrders}
            onCloseAdmin={() => setIsAdminViewOpen(false)}
            onLogoutAdmin={handleLogoutAdmin}
            googleSheetUrl={googleSheetUrl}
            onSaveGoogleSheetUrl={(url) => {
              setGoogleSheetUrl(url);
              if (!isAdminLoggedIn) return;
              void adminSaveSettingsInFirebase(zaloPhone, url, checkoutFormConfig)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            zaloPhone={zaloPhone}
            onSaveZaloPhone={(phone) => {
              setZaloPhone(phone);
              if (!isAdminLoggedIn) return;
              void adminSaveSettingsInFirebase(phone, googleSheetUrl, checkoutFormConfig)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            checkoutFormConfig={checkoutFormConfig}
            onSaveCheckoutForm={(cfg) => {
              setCheckoutFormConfig(cfg);
              if (!isAdminLoggedIn) return;
              void adminSaveSettingsInFirebase(zaloPhone, googleSheetUrl, cfg)
                .then(() => setAdminSaveError(''))
                .catch((err) => setAdminSaveError(formatFirestoreErrorForUser(err)));
            }}
            isCatalogSyncedToFirebase={isCatalogSyncedToFirebase}
            firebaseProductCount={firebaseProductCount}
            defaultProductCount={CHIBOKI_PRODUCTS.length}
            firebaseSyncError={adminSaveError}
            isSyncingFirebase={isSyncingFirebase}
            onForceSyncFirebase={handleForceSyncFirebase}
            onRestoreDefaultProducts={handleRestoreDefaultProducts}
          />
        ) : (
          <CatalogSection
            products={filteredProducts}
            categories={categories}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
            onOpenDetail={(p) => setSelectedProductId(p.id)}
          />
        )}
      </main>

      {/* Floating Cart Toast when adding to cart without leaving catalog */}
      {cartToast && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-40 max-w-sm bg-[#1A1E17] text-white px-4 py-3 rounded-xl shadow-2xl border border-white/10 flex items-center justify-between gap-3 text-xs">
          <span className="font-medium truncate">✓ {cartToast}</span>
          <button
            type="button"
            onClick={() => {
              setCartToast(null);
              setCartDrawerOpen(true);
            }}
            className="px-2.5 py-1 rounded-lg bg-[#D9E9B0] text-[#1A1E17] font-bold shrink-0 cursor-pointer hover:bg-[#cde09d]"
          >
            Xem giỏ ({totalCartCount})
          </button>
        </div>
      )}

      {/* Persistent Saved Cart Floating Pill */}
      {!cartDrawerOpen && !isAdminViewOpen && totalCartCount > 0 && (
        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          className="fixed bottom-5 right-4 sm:right-6 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#2B4B15] hover:bg-[#3F6212] text-white shadow-xl text-xs font-bold cursor-pointer transition-all"
        >
          <ShoppingBag className="w-4 h-4 text-[#D9E9B0]" />
          <span>Giỏ hàng ({totalCartCount})</span>
          <span className="px-2 py-0.5 rounded-full bg-white/15 tabular-nums">
            {formatVND(selectedCartTotal)}
          </span>
        </button>
      )}

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProductId(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />

      <CartDrawer
        isOpen={cartDrawerOpen}
        items={cart}
        products={products}
        checkoutFormConfig={checkoutFormConfig}
        onClose={() => setCartDrawerOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onRemoveSelectedItems={handleRemoveSelectedItems}
        onToggleSelectItem={handleToggleSelectItem}
        onToggleSelectAll={handleToggleSelectAll}
        onChangeItemVariant={handleChangeItemVariant}
        onCreateOrder={handleCreateOrder}
        onUpdatePlacedOrder={handleUpdatePlacedOrder}
        googleSheetUrl={googleSheetUrl}
        zaloPhone={zaloPhone}
      />

      {/* Admin Login Modal via Firebase Google Auth (Triggered by Ctrl + Shift + A) */}
      {showAdminLoginModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1E17]/60 backdrop-blur-xs"
          onClick={() => setShowAdminLoginModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E7DB] max-w-sm w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1A1E17]">
                Đăng nhập Quản trị viên
              </h3>
              <button
                type="button"
                onClick={() => setShowAdminLoginModal(false)}
                className="w-8 h-8 rounded-full bg-[#F2F5EE] flex items-center justify-center text-[#1A1E17] hover:bg-[#E2E7DB] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#555D4E] leading-relaxed">
              Khu vực này dùng để quản lý sản phẩm, danh mục, tồn kho và xem đơn hàng trực tiếp trên Firebase. Chỉ tài khoản quản trị được cấp phép mới có quyền truy cập.
            </p>

            {firebaseUser && (
              <p className="text-[11px] text-[#555D4E] bg-[#FAFBF8] p-2.5 rounded-lg border border-[#E2E7DB]">
                Tài khoản Google đang đăng nhập: <strong>{firebaseUser.email}</strong>
              </p>
            )}

            {adminLoginError && (
              <p className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold leading-relaxed">
                {adminLoginError}
              </p>
            )}

            <button
              type="button"
              disabled={isAuthLoading}
              onClick={handleGoogleAdminLogin}
              className="w-full py-3 px-4 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-semibold rounded-xl cursor-pointer transition-colors text-xs disabled:opacity-60"
            >
              {isAuthLoading
                ? 'Đang xác thực với Firebase...'
                : `Đăng nhập bằng Google (${PRIMARY_ADMIN_EMAIL})`}
            </button>

            <p className="text-[11px] text-[#555D4E] text-center">
              Phím tắt mở nhanh: <kbd className="px-1.5 py-0.5 bg-[#F2F5EE] border border-[#E2E7DB] rounded">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 bg-[#F2F5EE] border border-[#E2E7DB] rounded">Shift</kbd> + <kbd className="px-1.5 py-0.5 bg-[#F2F5EE] border border-[#E2E7DB] rounded">A</kbd>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
