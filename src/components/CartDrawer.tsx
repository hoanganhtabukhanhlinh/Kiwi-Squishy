import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartItem,
  CheckoutFormConfig,
  DEFAULT_CHECKOUT_FORM_CONFIG,
  OrderCustomer,
  OrderRecord,
  Product,
  ProductVariant,
  ShippingOptionConfig,
} from '../data/products';
import { formatVND } from '../utils/format';
import { sendOrderToGoogleSheet } from '../utils/syncGoogleSheet';
import { StudioImage } from './StudioImage';

const DRAFT_CUSTOMER_KEY = 'chiboki_customer_draft_v1';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  products: Product[];
  checkoutFormConfig?: CheckoutFormConfig;
  onClose: () => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onRemoveSelectedItems: () => void;
  onToggleSelectItem: (cartKey: string) => void;
  onToggleSelectAll: (selected: boolean) => void;
  onChangeItemVariant: (cartKey: string, newVariant: ProductVariant) => void;
  onCreateOrder: (payload: {
    items: CartItem[];
    customer: OrderCustomer;
    subtotal: number;
    shippingFee: number;
    shippingMethod: string;
    total: number;
  }) => Promise<{ order: OrderRecord; editToken: string | null }>;
  onUpdatePlacedOrder: (
    orderCode: string,
    editToken: string | null,
    payload: {
      customer: OrderCustomer;
      items: CartItem[];
      shippingFee?: number;
      shippingMethod?: string;
    }
  ) => Promise<OrderRecord | null>;
  googleSheetUrl?: string;
  zaloPhone?: string;
}

function readDraftCustomer(): OrderCustomer {
  try {
    const raw = window.localStorage.getItem(DRAFT_CUSTOMER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OrderCustomer>;
      return {
        fullName: parsed.fullName || '',
        phone: parsed.phone || '',
        address: parsed.address || '',
        city: parsed.city || '',
        note: parsed.note || '',
        extraFields:
          parsed.extraFields && typeof parsed.extraFields === 'object'
            ? parsed.extraFields
            : {},
      };
    }
  } catch {}
  return { fullName: '', phone: '', address: '', city: '', note: '', extraFields: {} };
}

function formatShippingLabel(opt: ShippingOptionConfig): string {
  return opt.inboxPrice
    ? `${opt.label} (Inbox Zalo shop)`
    : `${opt.label} (${formatVND(Math.max(0, opt.fee || 0))})`;
}

export function CartDrawer({
  isOpen,
  items,
  products,
  checkoutFormConfig = DEFAULT_CHECKOUT_FORM_CONFIG,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onRemoveSelectedItems,
  onToggleSelectItem,
  onToggleSelectAll,
  onChangeItemVariant,
  onCreateOrder,
  onUpdatePlacedOrder,
  googleSheetUrl,
  zaloPhone = '0768418568',
}: CartDrawerProps) {
  const enabledShippingOptions = useMemo(() => {
    const list = (checkoutFormConfig.shippingOptions || []).filter((s) => s.enabled);
    return list.length > 0 ? list : DEFAULT_CHECKOUT_FORM_CONFIG.shippingOptions;
  }, [checkoutFormConfig.shippingOptions]);

  const enabledFields = useMemo(() => {
    const list = (checkoutFormConfig.fields || []).filter((f) => f.enabled);
    return list.length > 0 ? list : DEFAULT_CHECKOUT_FORM_CONFIG.fields;
  }, [checkoutFormConfig.fields]);

  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [isManageMode, setIsManageMode] = useState(false);
  const [customer, setCustomer] = useState<OrderCustomer>(() => readDraftCustomer());
  const [selectedShippingId, setSelectedShippingId] = useState<string>(
    () => enabledShippingOptions[0]?.id || 'spx'
  );
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [orderEditToken, setOrderEditToken] = useState<string | null>(null);
  const [copiedOrder, setCopiedOrder] = useState(false);

  // Post-purchase edit state
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [editCustomer, setEditCustomer] = useState<OrderCustomer>({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    note: '',
    extraFields: {},
  });
  const [editShippingId, setEditShippingId] = useState<string>(
    () => enabledShippingOptions[0]?.id || 'spx'
  );
  const [editItems, setEditItems] = useState<CartItem[]>([]);
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editSuccessMsg, setEditSuccessMsg] = useState('');

  // Quick-add product inside post-order edit
  const [addProdId, setAddProdId] = useState<string>(products[0]?.id || '');
  const [addVarId, setAddVarId] = useState<string>(products[0]?.variants[0]?.id || '');

  const prevOpenRef = useRef(false);

  // Save draft customer form whenever edited
  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_CUSTOMER_KEY, JSON.stringify(customer));
    } catch {}
  }, [customer]);

  // Reset to cart cleanly when drawer opens with items (so user is never stuck on old success screen)
  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      if (items.length > 0 && step === 'success') {
        setStep('cart');
        setIsEditingOrder(false);
      } else if (items.length > 0 && step === 'checkout') {
        // Keep checkout if items exist or go to cart if they want to verify
        setStep('cart');
      } else if (items.length === 0 && !confirmedOrder) {
        setStep('cart');
      }
      setIsManageMode(false);
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, items.length, step, confirmedOrder]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const selectedAddProduct = productMap.get(addProdId) || products[0];

  if (!isOpen) return null;

  const activeShipping =
    enabledShippingOptions.find((o) => o.id === selectedShippingId) || enabledShippingOptions[0];
  const shippingFee = activeShipping && !activeShipping.inboxPrice ? Math.max(0, activeShipping.fee || 0) : 0;
  const shippingMethodLabel = activeShipping ? formatShippingLabel(activeShipping) : '';

  const totalCartQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
  const selectedItems = items.filter((i) => i.selected !== false);
  const allSelected = items.length > 0 && selectedItems.length === items.length;
  const selectedQtyCount = selectedItems.reduce((sum, i) => sum + i.quantity, 0);
  const selectedSubtotal = selectedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const finalCheckoutTotal = selectedSubtotal + shippingFee;

  const getFieldValue = (cust: OrderCustomer, key: string): string => {
    if (key === 'fullName') return cust.fullName || '';
    if (key === 'phone') return cust.phone || '';
    if (key === 'address') return cust.address || '';
    if (key === 'city') return cust.city || '';
    if (key === 'note') return cust.note || '';
    return cust.extraFields?.[key] || '';
  };

  const setFieldValue = (
    setter: React.Dispatch<React.SetStateAction<OrderCustomer>>,
    key: string,
    value: string
  ) => {
    setter((prev) => {
      if (key === 'fullName' || key === 'phone' || key === 'address' || key === 'city' || key === 'note') {
        return { ...prev, [key]: value };
      }
      return {
        ...prev,
        extraFields: { ...(prev.extraFields || {}), [key]: value },
      };
    });
  };

  const getOrderCopyText = (order: OrderRecord) => {
    const itemsText = order.items
      .map(
        (i, idx) =>
          `${idx + 1}. ${i.name} (${i.variantLabel}) x${i.quantity} = ${formatVND(
            i.unitPrice * i.quantity
          )}`
      )
      .join('\n');

    const extraLines = order.customer.extraFields
      ? Object.entries(order.customer.extraFields)
          .filter(([, val]) => val && val.trim())
          .map(([k, val]) => {
            const fieldMeta = checkoutFormConfig.fields.find((f) => f.key === k);
            return `${fieldMeta?.label || k}: ${val}`;
          })
          .join('\n')
      : '';

    const shipLine = order.shippingMethod
      ? `Vận chuyển: ${order.shippingMethod}\n`
      : order.shippingFee > 0
      ? `Phí ship: ${formatVND(order.shippingFee)}\n`
      : '';

    return `🌸 ĐƠN ĐẶT HÀNG KIWI SQUISHY
━━━━━━━━━━━━━━━━━━━━
Mã đơn: #${order.orderCode}
Họ tên khách: ${order.customer.fullName || '(Chưa nhập)'}
Số điện thoại: ${order.customer.phone || '(Chưa nhập)'}
Địa chỉ nhận: ${[order.customer.address, order.customer.city].filter(Boolean).join(', ') || '(Chưa nhập)'}
${extraLines ? `${extraLines}\n` : ''}${order.customer.note ? `Ghi chú: ${order.customer.note}\n` : ''}${shipLine}━━━━━━━━━━━━━━━━━━━━
Danh sách sản phẩm:
${itemsText}
━━━━━━━━━━━━━━━━━━━━
TỔNG THANH TOÁN: ${formatVND(order.total)}
━━━━━━━━━━━━━━━━━━━━
(Shop kiểm tra và xác nhận đơn giúp mình với nhé!)`;
  };

  const copyOrderContent = (order: OrderRecord) => {
    const textToCopy = getOrderCopyText(order);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = textToCopy;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
    } catch {
      // fallback
    }
    setCopiedOrder(true);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 sản phẩm trong giỏ hàng.');
      return;
    }

    for (const f of enabledFields) {
      if (f.required && !getFieldValue(customer, f.key).trim()) {
        setFormError(`Vui lòng nhập đầy đủ "${f.label}".`);
        return;
      }
    }

    setFormError('');
    setIsSubmitting(true);

    try {
      const result = await onCreateOrder({
        items: selectedItems,
        customer: {
          ...customer,
          extraFields: customer.extraFields ? { ...customer.extraFields } : undefined,
        },
        subtotal: selectedSubtotal,
        shippingFee,
        shippingMethod: shippingMethodLabel,
        total: finalCheckoutTotal,
      });

      setConfirmedOrder(result.order);
      setOrderEditToken(result.editToken);
      setCopiedOrder(false);
      setIsEditingOrder(false);
      setEditSuccessMsg('');
      setStep('success');

      if (googleSheetUrl && googleSheetUrl.trim()) {
        sendOrderToGoogleSheet(googleSheetUrl, result.order);
      }
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi đơn lên máy chủ. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditingConfirmedOrder = () => {
    if (!confirmedOrder) return;
    setEditCustomer({
      fullName: confirmedOrder.customer.fullName,
      phone: confirmedOrder.customer.phone,
      address: confirmedOrder.customer.address,
      city: confirmedOrder.customer.city,
      note: confirmedOrder.customer.note || '',
      extraFields: confirmedOrder.customer.extraFields
        ? { ...confirmedOrder.customer.extraFields }
        : {},
    });
    const matchedShip = enabledShippingOptions.find(
      (opt) =>
        confirmedOrder.shippingMethod &&
        confirmedOrder.shippingMethod.toLowerCase().includes(opt.label.toLowerCase())
    );
    setEditShippingId(matchedShip?.id || enabledShippingOptions[0]?.id || 'spx');
    setEditItems(confirmedOrder.items.map((it) => ({ ...it })));
    setEditError('');
    setEditSuccessMsg('');
    if (products[0]) {
      setAddProdId(products[0].id);
      setAddVarId(products[0].variants[0]?.id || '');
    }
    setIsEditingOrder(true);
  };

  const handleSaveEditedOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedOrder) return;
    for (const f of enabledFields) {
      if (f.required && !getFieldValue(editCustomer, f.key).trim()) {
        setEditError(`Vui lòng nhập đầy đủ "${f.label}".`);
        return;
      }
    }
    if (editItems.length === 0) {
      setEditError('Đơn hàng phải có ít nhất 1 sản phẩm.');
      return;
    }

    const chosenShip =
      enabledShippingOptions.find((o) => o.id === editShippingId) || enabledShippingOptions[0];
    const nextShipFee =
      chosenShip && !chosenShip.inboxPrice ? Math.max(0, chosenShip.fee || 0) : 0;
    const nextShipLabel = chosenShip ? formatShippingLabel(chosenShip) : '';

    setEditError('');
    setIsSavingEdit(true);
    try {
      const updated = await onUpdatePlacedOrder(confirmedOrder.orderCode, orderEditToken, {
        customer: {
          ...editCustomer,
          extraFields: editCustomer.extraFields ? { ...editCustomer.extraFields } : undefined,
        },
        items: editItems,
        shippingFee: nextShipFee,
        shippingMethod: nextShipLabel,
      });
      if (updated) {
        setConfirmedOrder(updated);
        setCustomer({
          ...editCustomer,
          extraFields: editCustomer.extraFields ? { ...editCustomer.extraFields } : {},
        });
        setIsEditingOrder(false);
        setCopiedOrder(false);
        setEditSuccessMsg('Đã cập nhật thông tin & sản phẩm trong đơn!');
        if (googleSheetUrl && googleSheetUrl.trim()) {
          sendOrderToGoogleSheet(googleSheetUrl, updated);
        }
      } else {
        setEditError('Không thể lưu chỉnh sửa đơn hàng lúc này.');
      }
    } catch (err) {
      setEditError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu chỉnh sửa đơn hàng lúc này.'
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleAddProductToEditOrder = () => {
    if (!selectedAddProduct) return;
    const variant =
      selectedAddProduct.variants.find((v) => v.id === addVarId) ||
      selectedAddProduct.variants[0];
    if (!variant) return;

    const cartKey = `${selectedAddProduct.id}__${variant.id}`;
    setEditItems((prev) => {
      const existing = prev.find((i) => i.cartKey === cartKey);
      if (existing) {
        return prev.map((i) =>
          i.cartKey === cartKey ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          cartKey,
          productId: selectedAddProduct.id,
          name: selectedAddProduct.name,
          image: variant.image || selectedAddProduct.image,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice: variant.price,
          quantity: 1,
        },
      ];
    });
  };

  const editSubtotal = editItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const editActiveShip =
    enabledShippingOptions.find((o) => o.id === editShippingId) || enabledShippingOptions[0];
  const editShipFee =
    editActiveShip && !editActiveShip.inboxPrice ? Math.max(0, editActiveShip.fee || 0) : 0;
  const editFinalTotal = Math.max(
    0,
    editSubtotal - (confirmedOrder?.discount || 0) + editShipFee
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1A1E17]/50 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <aside
        className="w-full max-w-md h-full bg-[#F6F7F4] border-l border-[#E2E7DB] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-[#E2E7DB] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Quay lại giỏ hàng"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#F2F5EE] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-base font-bold text-[#1A1E17] whitespace-nowrap">
              {step === 'cart' && `Giỏ hàng (${totalCartQuantity})`}
              {step === 'checkout' && 'Thông tin nhận hàng'}
              {step === 'success' && (isEditingOrder ? 'Chỉnh sửa đơn vừa đặt' : 'Đặt hàng thành công')}
            </h2>

            {step === 'cart' && items.length > 0 && (
              <button
                type="button"
                disabled={selectedQtyCount === 0}
                onClick={() => setStep('checkout')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  selectedQtyCount === 0
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-[#EE4D2D] hover:bg-[#d73d1f] text-white cursor-pointer shadow-xs'
                }`}
              >
                Thanh toán ({selectedQtyCount})
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {step === 'cart' && items.length > 0 && (
              <button
                type="button"
                onClick={() => setIsManageMode((m) => !m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isManageMode
                    ? 'bg-[#2B4B15] text-white'
                    : 'text-[#555D4E] hover:bg-[#F2F5EE] hover:text-[#1A1E17]'
                }`}
              >
                {isManageMode ? 'Xong' : 'Sửa'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#555D4E] hover:bg-[#F2F5EE] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 pb-16 space-y-3">
          {/* STEP 1: SHOPEE-STYLE CART */}
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 bg-white rounded-2xl border border-[#E2E7DB] p-6">
                  <div className="w-14 h-14 rounded-2xl bg-[#F2F5EE] flex items-center justify-center text-[#2B4B15] mb-3">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <p className="font-display text-base font-semibold text-[#1A1E17] mb-1">
                    Giỏ hàng trống
                  </p>
                  <p className="text-xs text-[#555D4E] mb-5 max-w-[260px]">
                    Bạn có thể thêm nhiều mẫu squishy vào giỏ, app sẽ tự lưu tiến trình để bạn chọn mua gộp một lần.
                  </p>
                  <div className="flex flex-col gap-2 w-full max-w-[220px]">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2.5 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-xl cursor-pointer"
                    >
                      Chọn sản phẩm ngay
                    </button>
                    {confirmedOrder && (
                      <button
                        type="button"
                        onClick={() => setStep('success')}
                        className="px-5 py-2 text-xs font-semibold text-[#2B4B15] bg-[#F2F5EE] hover:bg-[#E2E7DB] rounded-xl cursor-pointer"
                      >
                        Xem / Sửa đơn #{confirmedOrder.orderCode}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-[#E2E7DB] overflow-hidden shadow-xs">
                  {/* Shop Header inside Cart (Shopee style) */}
                  <div className="px-4 py-3 border-b border-[#E2E7DB] flex items-center justify-between gap-2 bg-[#FAFBF8]">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) => onToggleSelectAll(e.target.checked)}
                        className="w-4 h-4 accent-[#EE4D2D] rounded cursor-pointer"
                      />
                      <span className="text-xs font-medium text-[#555D4E]">Tất cả</span>
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#EE4D2D] text-white rounded">
                        Shop
                      </span>
                      <span className="text-xs font-bold text-[#1A1E17]">Kiwi Squishy</span>
                    </label>
                    <div className="text-right shrink-0">
                      <span className="text-[11px] text-[#555D4E] mr-1">Tổng:</span>
                      <span className="text-xs font-bold tabular-nums text-[#EE4D2D]">
                        {formatVND(selectedSubtotal)}
                      </span>
                    </div>
                  </div>

                  {/* Items List */}
                  <ul className="divide-y divide-[#E2E7DB]">
                    {items.map((item) => {
                      const isChecked = item.selected !== false;
                      const prod = productMap.get(item.productId);
                      const variants = prod?.variants || [];
                      const activeVar = variants.find((v) => v.id === item.variantId);
                      const variantStock = activeVar?.stock ?? prod?.stock ?? 99;

                      return (
                        <li
                          key={item.cartKey}
                          className={`p-3.5 flex items-start gap-2.5 transition-colors ${
                            isChecked ? 'bg-white' : 'bg-[#FAFBF8]/70 opacity-85'
                          }`}
                        >
                          {/* Item Checkbox */}
                          <div className="pt-6 shrink-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => onToggleSelectItem(item.cartKey)}
                              aria-label={`Chọn ${item.name}`}
                              className="w-4 h-4 accent-[#EE4D2D] rounded cursor-pointer"
                            />
                          </div>

                          {/* Thumbnail + Low stock tag (like Shopee) */}
                          <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB] shrink-0">
                            <StudioImage
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                            {variantStock > 0 && variantStock <= 5 && (
                              <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[10px] text-center py-0.5 font-medium">
                                Chỉ còn {variantStock}
                              </span>
                            )}
                          </div>

                          {/* Details */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#1A1E17] line-clamp-2 leading-snug">
                                {item.name}
                              </p>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(item.cartKey)}
                                aria-label="Xóa sản phẩm"
                                className="text-gray-400 hover:text-red-600 p-0.5 shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Interactive Variant Dropdown (like Shopee's "Có hộp ▾") */}
                            {variants.length > 1 ? (
                              <div className="mt-1.5">
                                <select
                                  value={item.variantId}
                                  onChange={(e) => {
                                    const nextVar = variants.find((v) => v.id === e.target.value);
                                    if (nextVar) onChangeItemVariant(item.cartKey, nextVar);
                                  }}
                                  aria-label={`Đổi phân loại cho ${item.name}`}
                                  className="max-w-full text-[11px] font-medium text-[#555D4E] bg-[#F2F5EE] hover:bg-[#E2E7DB]/60 border border-[#E2E7DB] rounded-md px-2 py-1 pr-5 cursor-pointer focus:outline-none focus:border-[#2B4B15]"
                                >
                                  {variants.map((v) => (
                                    <option key={v.id} value={v.id} disabled={v.stock === 0}>
                                      {v.label} {v.stock === 0 ? '(Hết)' : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <p className="text-[11px] text-[#555D4E] mt-1 bg-[#F2F5EE] inline-block px-2 py-0.5 rounded">
                                {item.variantLabel}
                              </p>
                            )}

                            {/* Price & Quantity Stepper */}
                            <div className="flex items-center justify-between gap-2 mt-2.5">
                              <div>
                                <span className="text-sm font-bold text-[#EE4D2D] tabular-nums">
                                  {formatVND(item.unitPrice)}
                                </span>
                                {item.quantity > 1 && (
                                  <span className="block text-[10px] text-[#555D4E] tabular-nums">
                                    Thành tiền: {formatVND(item.unitPrice * item.quantity)}
                                  </span>
                                )}
                              </div>

                              <div className="inline-flex items-center border border-[#E2E7DB] rounded-lg bg-white">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQuantity(item.cartKey, -1)}
                                  aria-label="Giảm số lượng"
                                  className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F5EE] rounded-l-lg cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-7 text-center text-xs font-semibold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={item.quantity >= variantStock}
                                  onClick={() => onUpdateQuantity(item.cartKey, 1)}
                                  aria-label="Tăng số lượng"
                                  className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F5EE] rounded-r-lg disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Add more products CTA */}
                  <div className="p-3 bg-[#FAFBF8] border-t border-[#E2E7DB] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-xs font-semibold text-[#2B4B15] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Chọn thêm sản phẩm khác</span>
                    </button>

                    {isManageMode && selectedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={onRemoveSelectedItems}
                        className="px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                      >
                        Xóa đã chọn ({selectedItems.length})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {confirmedOrder && items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStep('success')}
                  className="w-full py-2 px-3 rounded-xl bg-white border border-[#E2E7DB] text-xs font-medium text-[#2B4B15] hover:bg-[#F2F5EE] flex items-center justify-between cursor-pointer"
                >
                  <span>Đơn vừa đặt #{confirmedOrder.orderCode}</span>
                  <span className="font-bold underline">Xem / Sửa đơn →</span>
                </button>
              )}
            </>
          )}

          {/* STEP 2: EDITABLE CHECKOUT FORM */}
          {step === 'checkout' && (
            <div className="space-y-3">
              {/* Compact Selected Items Preview */}
              <div className="bg-white rounded-xl border border-[#E2E7DB] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1A1E17]">
                    Sản phẩm đặt mua ({selectedQtyCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep('cart')}
                    className="text-[#2B4B15] font-semibold hover:underline cursor-pointer"
                  >
                    Sửa giỏ hàng
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto divide-y divide-[#E2E7DB]/60 text-[11px]">
                  {selectedItems.map((it) => (
                    <div key={it.cartKey} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[#1A1E17]">
                        {it.quantity}× {it.name}{' '}
                        <span className="text-[#555D4E]">({it.variantLabel})</span>
                      </span>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatVND(it.unitPrice * it.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <form
                id="checkout-form"
                onSubmit={handlePlaceOrder}
                className="bg-white rounded-xl border border-[#E2E7DB] p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between border-b border-[#E2E7DB] pb-2">
                  <span className="font-bold text-[#1A1E17]">
                    {checkoutFormConfig.formTitle || 'Thông tin giao hàng'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomer({
                        fullName: '',
                        phone: '',
                        address: '',
                        city: '',
                        note: '',
                        extraFields: {},
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#555D4E] hover:text-[#1A1E17] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Nhập lại mới</span>
                  </button>
                </div>

                {formError && (
                  <div className="p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
                    {formError}
                  </div>
                )}

                {enabledFields.map((field) => {
                  const val = getFieldValue(customer, field.key);
                  return (
                    <div key={field.key}>
                      <label className="block font-semibold mb-1">
                        {field.label} {field.required ? '*' : ''}
                      </label>
                      {field.type === 'textarea' ? (
                        <textarea
                          rows={2}
                          required={field.required}
                          value={val}
                          onChange={(e) => setFieldValue(setCustomer, field.key, e.target.value)}
                          placeholder={field.placeholder}
                          className="w-full p-2.5 border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15]"
                        />
                      ) : (
                        <input
                          type={field.type === 'tel' ? 'tel' : 'text'}
                          required={field.required}
                          value={val}
                          onChange={(e) => setFieldValue(setCustomer, field.key, e.target.value)}
                          placeholder={field.placeholder}
                          className="w-full p-2.5 border border-[#E2E7DB] rounded-lg focus:outline-none focus:border-[#2B4B15]"
                        />
                      )}
                    </div>
                  );
                })}

                {/* Shipping Method Selector */}
                <div className="pt-2 border-t border-[#E2E7DB] space-y-2">
                  <p className="font-bold text-[#1A1E17]">
                    {checkoutFormConfig.shippingSectionTitle || 'Phương thức vận chuyển'}
                  </p>
                  <div className="space-y-2">
                    {enabledShippingOptions.map((opt) => {
                      const isSelected = activeShipping?.id === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                            isSelected
                              ? 'border-[#2B4B15] bg-[#F2F8EC] ring-1 ring-[#2B4B15]/20'
                              : 'border-[#E2E7DB] bg-[#FAFBF8] hover:bg-[#F2F5EE]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="radio"
                              name="checkout-shipping"
                              checked={isSelected}
                              onChange={() => setSelectedShippingId(opt.id)}
                              className="mt-0.5 w-4 h-4 accent-[#2B4B15] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="block font-semibold text-[#1A1E17]">
                                {opt.label}
                              </span>
                              {opt.note && (
                                <span className="block text-[11px] text-[#555D4E] mt-0.5">
                                  {opt.note}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-xs font-bold tabular-nums px-2 py-0.5 rounded-md ${
                              opt.inboxPrice
                                ? 'bg-amber-100 text-amber-900'
                                : 'text-[#2B4B15]'
                            }`}
                          >
                            {opt.inboxPrice ? 'Inbox Zalo shop' : formatVND(opt.fee)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {checkoutFormConfig.helperNotice?.trim() && (
                  <div className="p-2.5 rounded-lg bg-[#F2F5EE] text-[#2B4B15] text-[11px] flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{checkoutFormConfig.helperNotice}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-[#E2E7DB] space-y-1.5">
                  <div className="flex justify-between text-xs text-[#555D4E]">
                    <span>Tạm tính ({selectedQtyCount} SP)</span>
                    <span className="tabular-nums font-medium text-[#1A1E17]">
                      {formatVND(selectedSubtotal)}
                    </span>
                  </div>
                  {activeShipping && (
                    <div className="flex justify-between text-xs text-[#555D4E]">
                      <span>Phí ship ({activeShipping.label})</span>
                      <span className="tabular-nums font-semibold text-[#2B4B15]">
                        {activeShipping.inboxPrice ? 'Inbox Zalo shop' : formatVND(shippingFee)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline text-xs pt-1 border-t border-[#E2E7DB]/70">
                    <span className="font-bold text-[#1A1E17]">Tổng thanh toán</span>
                    <div className="text-right">
                      <span className="font-bold tabular-nums text-sm text-[#EE4D2D]">
                        {formatVND(finalCheckoutTotal)}
                      </span>
                      {activeShipping?.inboxPrice && (
                        <span className="block text-[10px] text-amber-800">
                          (Chưa gồm phí ship hỏa tốc)
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full mt-2 py-3 text-xs font-bold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-xl cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Đang gửi đơn...'
                        : `${checkoutFormConfig.submitButtonText || 'Đặt hàng qua Zalo'} · ${formatVND(
                            finalCheckoutTotal
                          )}`}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: SUCCESS + POST-ORDER EDIT */}
          {step === 'success' && confirmedOrder && (
            <div className="space-y-3.5 text-xs">
              {editSuccessMsg && (
                <div className="p-2.5 rounded-xl bg-[#ECF3E1] text-[#2B4B15] border border-[#cde0ba] font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{editSuccessMsg}</span>
                </div>
              )}

              {!isEditingOrder ? (
                <>
                  <div className="p-3.5 rounded-xl bg-[#ECF3E1] text-[#3F6212] flex items-center gap-2.5 border border-[#cde0ba]">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <div>
                      <span className="font-bold block text-sm">
                        Đặt hàng thành công! (#{confirmedOrder.orderCode})
                      </span>
                      <span className="text-[11px] text-[#3F6212]/85">
                        Đơn đã đồng bộ về hệ thống tiếp nhận của Kiwi Squishy.
                      </span>
                    </div>
                  </div>

                  {/* Order Info Card + Edit Button */}
                  <div className="p-3.5 rounded-xl border border-[#E2E7DB] bg-white space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-[#E2E7DB] pb-2">
                      <p className="font-semibold text-[#1A1E17] text-[13px]">Thông tin đơn:</p>
                      <button
                        type="button"
                        onClick={startEditingConfirmedOrder}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2F5EE] hover:bg-[#E2E7DB] text-[#2B4B15] font-semibold text-[11px] cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Sửa thông tin / Sửa đơn</span>
                      </button>
                    </div>
                    <p className="text-[#555D4E]">
                      <strong className="text-[#1A1E17]">Người nhận:</strong>{' '}
                      {confirmedOrder.customer.fullName} ({confirmedOrder.customer.phone})
                    </p>
                    <p className="text-[#555D4E]">
                      <strong className="text-[#1A1E17]">Địa chỉ:</strong>{' '}
                      {[confirmedOrder.customer.address, confirmedOrder.customer.city]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    {confirmedOrder.shippingMethod && (
                      <p className="text-[#555D4E]">
                        <strong className="text-[#1A1E17]">Vận chuyển:</strong>{' '}
                        {confirmedOrder.shippingMethod}
                      </p>
                    )}
                    {confirmedOrder.customer.extraFields &&
                      Object.entries(confirmedOrder.customer.extraFields).map(([k, val]) => {
                        if (!val || !val.trim()) return null;
                        const label =
                          checkoutFormConfig.fields.find((f) => f.key === k)?.label || k;
                        return (
                          <p key={k} className="text-[#555D4E]">
                            <strong className="text-[#1A1E17]">{label}:</strong> {val}
                          </p>
                        );
                      })}
                    {confirmedOrder.customer.note && (
                      <p className="text-[#555D4E]">
                        <strong className="text-[#1A1E17]">Ghi chú:</strong>{' '}
                        {confirmedOrder.customer.note}
                      </p>
                    )}
                    <div className="pt-1 border-t border-[#E2E7DB]/60 space-y-1">
                      {confirmedOrder.items.map((it) => (
                        <div key={it.cartKey} className="flex justify-between gap-2 text-[11px]">
                          <span className="truncate text-[#1A1E17]">
                            • {it.quantity}× {it.name} ({it.variantLabel})
                          </span>
                          <span className="tabular-nums font-medium shrink-0">
                            {formatVND(it.unitPrice * it.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {confirmedOrder.shippingFee > 0 && (
                      <p className="text-[#555D4E] pt-1 border-t border-[#E2E7DB]/60 flex justify-between items-center text-[11px]">
                        <span>Phí vận chuyển:</span>
                        <span className="font-semibold tabular-nums">
                          {formatVND(confirmedOrder.shippingFee)}
                        </span>
                      </p>
                    )}
                    <p className="text-[#555D4E] pt-1 border-t border-[#E2E7DB]/60 flex justify-between items-center">
                      <strong className="text-[#1A1E17]">Tổng tiền:</strong>
                      <span className="font-bold text-[#2B4B15] text-sm tabular-nums">
                        {formatVND(confirmedOrder.total)}
                      </span>
                    </p>
                  </div>

                  {/* Mandatory Copy Box */}
                  <div
                    onClick={() => copyOrderContent(confirmedOrder)}
                    className={`group rounded-xl border-2 p-3.5 cursor-pointer transition-all ${
                      copiedOrder
                        ? 'bg-[#F2F8EC] border-[#2B4B15] ring-2 ring-[#2B4B15]/20'
                        : 'bg-amber-50/90 border-amber-400 hover:border-amber-500 hover:bg-amber-100/60 shadow-xs'
                    }`}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        copyOrderContent(confirmedOrder);
                      }
                    }}
                    aria-label="Click vào để sao chép nội dung đơn hàng"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-500 text-white">
                        Bước 1 · Bắt buộc
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          copiedOrder
                            ? 'bg-[#2B4B15] text-white'
                            : 'bg-white border border-amber-300 text-amber-900 group-hover:bg-amber-500 group-hover:text-white transition-colors'
                        }`}
                      >
                        {copiedOrder ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Đã sao chép!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Click để chép
                          </>
                        )}
                      </span>
                    </div>

                    <div
                      className={`p-2.5 rounded-lg text-center font-bold text-xs transition-colors ${
                        copiedOrder
                          ? 'bg-white text-[#2B4B15] border border-[#2B4B15]/30'
                          : 'bg-amber-400 text-amber-950 shadow-xs'
                      }`}
                    >
                      <p className="flex items-center justify-center gap-1.5 text-xs sm:text-[13px]">
                        <Copy className="w-4 h-4 shrink-0" />
                        <span>
                          {copiedOrder
                            ? '✓ ĐÃ SAO CHÉP NỘI DUNG THÀNH CÔNG!'
                            : '( Click vào để sao chép nội dung ) - Bắt Buộc phải làm'}
                        </span>
                      </p>
                    </div>

                    <p className="text-[11px] text-[#555D4E] text-center mt-2 leading-tight">
                      {copiedOrder
                        ? 'Đã sao chép vào bộ nhớ tạm! Tiếp theo bạn bấm nút Zalo bên dưới để gửi cho shop nhé.'
                        : 'Nhấn vào đây để copy toàn bộ nội dung đơn hàng trước khi gửi qua Zalo xác nhận.'}
                    </p>

                    <div className="mt-2.5 p-2 rounded-lg bg-white border border-[#E2E7DB] text-[11px] font-mono text-[#555D4E] leading-relaxed max-h-24 overflow-y-auto">
                      <p className="font-semibold text-[#1A1E17]">Đơn: #{confirmedOrder.orderCode}</p>
                      <p className="truncate">
                        Khách: {confirmedOrder.customer.fullName} - {confirmedOrder.customer.phone}
                      </p>
                      <p className="truncate">
                        Đ/c: {confirmedOrder.customer.address}, {confirmedOrder.customer.city}
                      </p>
                      {confirmedOrder.shippingMethod && (
                        <p className="truncate">Ship: {confirmedOrder.shippingMethod}</p>
                      )}
                      {confirmedOrder.items.map((it) => (
                        <p key={it.cartKey} className="truncate">
                          • {it.quantity}x {it.name} ({it.variantLabel})
                        </p>
                      ))}
                      <p className="font-bold text-[#2B4B15]">Tổng: {formatVND(confirmedOrder.total)}</p>
                    </div>
                  </div>

                  {/* STEP 2: ZALO */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1E17]">
                      <span className="w-4 h-4 rounded-full bg-[#0068FF] text-white flex items-center justify-center text-[10px]">
                        2
                      </span>
                      <span>Và sau đó gửi qua zalo để shop xác nhận đơn:</span>
                    </div>

                    {(() => {
                      const targetZalo = zaloPhone.trim() || '0768418568';
                      const zaloMsg = encodeURIComponent(getOrderCopyText(confirmedOrder));
                      return (
                        <a
                          href={`https://zalo.me/${targetZalo}?text=${zaloMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (!copiedOrder) {
                              copyOrderContent(confirmedOrder);
                            }
                          }}
                          className="w-full py-3.5 bg-[#0068FF] hover:bg-[#0055d4] text-white font-bold rounded-xl inline-flex items-center justify-center gap-2 text-center transition-all shadow-md cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5 shrink-0" />
                          <span className="text-xs sm:text-sm">
                            Gửi qua Zalo để shop xác nhận đơn ({targetZalo})
                          </span>
                        </a>
                      );
                    })()}

                    <p className="text-[11px] text-[#555D4E] text-center leading-relaxed">
                      💡 Sau khi bấm, nếu Zalo không tự hiện nội dung, bạn chỉ cần{' '}
                      <strong>Nhấn giữ ô chat và chọn &ldquo;Dán&rdquo; (Paste)</strong> rồi bấm Gửi!
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-3 bg-white hover:bg-[#F2F5EE] border border-[#E2E7DB] text-[#1A1E17] font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    Tiếp tục mua sắm
                  </button>
                </>
              ) : (
                /* INLINE CUSTOMER ORDER EDITOR */
                <form
                  onSubmit={handleSaveEditedOrder}
                  className="bg-white rounded-xl border border-[#E2E7DB] p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[#E2E7DB] pb-2">
                    <span className="font-bold text-[#1A1E17]">
                      Sửa đơn #{confirmedOrder.orderCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingOrder(false)}
                      className="text-[#555D4E] hover:text-[#1A1E17] font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>

                  {editError && (
                    <div className="p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
                      {editError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5">
                    {enabledFields.map((field) => {
                      const val = getFieldValue(editCustomer, field.key);
                      return (
                        <div key={field.key}>
                          <label className="block font-semibold mb-1">
                            {field.label} {field.required ? '*' : ''}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              required={field.required}
                              value={val}
                              onChange={(e) =>
                                setFieldValue(setEditCustomer, field.key, e.target.value)
                              }
                              placeholder={field.placeholder}
                              className="w-full p-2 border border-[#E2E7DB] rounded-lg"
                            />
                          ) : (
                            <input
                              type={field.type === 'tel' ? 'tel' : 'text'}
                              required={field.required}
                              value={val}
                              onChange={(e) =>
                                setFieldValue(setEditCustomer, field.key, e.target.value)
                              }
                              placeholder={field.placeholder}
                              className="w-full p-2 border border-[#E2E7DB] rounded-lg"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Shipping option in post-order editor */}
                  <div className="pt-2 border-t border-[#E2E7DB] space-y-1.5">
                    <label className="block font-bold text-[#1A1E17]">
                      {checkoutFormConfig.shippingSectionTitle || 'Phương thức vận chuyển'}
                    </label>
                    <div className="space-y-1.5">
                      {enabledShippingOptions.map((opt) => {
                        const checked = editActiveShip?.id === opt.id;
                        return (
                          <label
                            key={opt.id}
                            className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer ${
                              checked
                                ? 'border-[#2B4B15] bg-[#F2F8EC]'
                                : 'border-[#E2E7DB] bg-[#FAFBF8]'
                            }`}
                          >
                            <span className="flex items-center gap-2 font-medium text-[#1A1E17]">
                              <input
                                type="radio"
                                name="edit-order-shipping"
                                checked={checked}
                                onChange={() => setEditShippingId(opt.id)}
                                className="accent-[#2B4B15]"
                              />
                              {opt.label}
                            </span>
                            <span className="font-bold text-[#2B4B15] text-[11px]">
                              {opt.inboxPrice ? 'Inbox Zalo shop' : formatVND(opt.fee)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Items inside Order Editor */}
                  <div className="pt-2 border-t border-[#E2E7DB] space-y-2">
                    <p className="font-bold text-[#1A1E17]">Sản phẩm trong đơn</p>
                    <ul className="space-y-2">
                      {editItems.map((it) => (
                        <li
                          key={it.cartKey}
                          className="p-2 rounded-lg bg-[#FAFBF8] border border-[#E2E7DB] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#1A1E17] truncate">{it.name}</p>
                            <p className="text-[11px] text-[#555D4E] truncate">
                              {it.variantLabel} · {formatVND(it.unitPrice)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEditItems((prev) =>
                                  prev
                                    .map((row) =>
                                      row.cartKey === it.cartKey
                                        ? { ...row, quantity: row.quantity - 1 }
                                        : row
                                    )
                                    .filter((row) => row.quantity > 0)
                                )
                              }
                              className="w-6 h-6 border border-[#E2E7DB] bg-white rounded flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center font-semibold tabular-nums">
                              {it.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditItems((prev) =>
                                  prev.map((row) =>
                                    row.cartKey === it.cartKey
                                      ? { ...row, quantity: row.quantity + 1 }
                                      : row
                                  )
                                )
                              }
                              className="w-6 h-6 border border-[#E2E7DB] bg-white rounded flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {/* Quick Add Product to Order */}
                    {products.length > 0 && (
                      <div className="p-2.5 rounded-lg bg-[#F2F5EE] border border-[#E2E7DB] space-y-2">
                        <p className="text-[11px] font-bold text-[#2B4B15]">
                          + Thêm sản phẩm khác vào đơn
                        </p>
                        <select
                          value={selectedAddProduct?.id || ''}
                          onChange={(e) => {
                            const nextProd = productMap.get(e.target.value);
                            setAddProdId(e.target.value);
                            setAddVarId(nextProd?.variants[0]?.id || '');
                          }}
                          className="w-full p-1.5 text-[11px] bg-white border border-[#E2E7DB] rounded-md"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-1.5">
                          <select
                            value={addVarId}
                            onChange={(e) => setAddVarId(e.target.value)}
                            className="flex-1 p-1.5 text-[11px] bg-white border border-[#E2E7DB] rounded-md"
                          >
                            {(selectedAddProduct?.variants || []).map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label} ({formatVND(v.price)})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleAddProductToEditOrder}
                            className="px-3 py-1.5 bg-[#2B4B15] text-white font-semibold text-[11px] rounded-md cursor-pointer shrink-0"
                          >
                            + Thêm
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E2E7DB] space-y-1 text-xs">
                    {editShipFee > 0 && (
                      <div className="flex items-center justify-between text-[#555D4E]">
                        <span>Phí ship:</span>
                        <span className="tabular-nums font-medium">{formatVND(editShipFee)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between font-bold">
                      <span>Tổng sau khi sửa:</span>
                      <span className="text-sm text-[#2B4B15] tabular-nums">
                        {formatVND(editFinalTotal)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="w-full py-3 bg-[#2B4B15] hover:bg-[#3F6212] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {isSavingEdit ? 'Đang lưu thay đổi...' : 'Lưu cập nhật đơn hàng'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
