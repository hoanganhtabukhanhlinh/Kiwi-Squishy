import { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { Product, ProductVariant } from '../data/products';
import { formatVND } from '../utils/format';
import { StudioImage } from './StudioImage';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, quantity: number) => void;
  onBuyNow: (product: Product, variant: ProductVariant, quantity: number) => void;
}

export function ProductModal({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
}: ProductModalProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState<string>('');

  useEffect(() => {
    if (product) {
      const firstGroup = product.groups && product.groups.length > 1 ? product.groups[0].name : '';
      setSelectedGroupId(firstGroup);

      const groupVariants = product.variants.filter((v) => !firstGroup || v.group === firstGroup);
      const firstVar = groupVariants.find((v) => v.stock > 0) || groupVariants[0] || product.variants[0];
      setSelectedVariantId(firstVar?.id ?? '');
      setQuantity(1);
      setActiveImage(firstVar?.image || product.image);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  // Filter variants by selected group if groups exist and > 1
  const displayedVariants =
    product.groups && product.groups.length > 1 && selectedGroupId
      ? product.variants.filter((v) => v.group === selectedGroupId)
      : product.variants;

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? displayedVariants[0] ?? product.variants[0];
  const unitPrice = selectedVariant?.price ?? product.priceMin;
  const maxStock = selectedVariant?.stock ?? product.stock;

  const handleSelectGroup = (groupName: string) => {
    setSelectedGroupId(groupName);
    const firstInGroup = product.variants.find((v) => v.group === groupName);
    if (firstInGroup) {
      setSelectedVariantId(firstInGroup.id);
      setQuantity(1);
      if (firstInGroup.image) {
        setActiveImage(firstInGroup.image);
      }
    }
  };

  const handleSelectVariant = (v: ProductVariant) => {
    setSelectedVariantId(v.id);
    setQuantity(1);
    if (v.image) {
      setActiveImage(v.image);
    }
  };

  const handleAdd = () => {
    if (!selectedVariant) return;
    onAddToCart(product, selectedVariant, quantity);
    onClose();
  };

  const handleBuy = () => {
    if (!selectedVariant) return;
    onBuyNow(product, selectedVariant, quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1E17]/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#E2E7DB] shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#F2F5EE] flex items-center justify-center text-[#1A1E17] hover:bg-[#E2E7DB] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-[#555D4E] mb-6">
          <button type="button" onClick={onClose} className="hover:text-[#1A1E17] cursor-pointer">
            ← Về trang chủ
          </button>
          <span>/</span>
          <span className="text-[#1A1E17] font-medium">{product.name}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Left Gallery */}
          <div className="md:col-span-6 flex flex-col gap-4">
            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB]">
              <StudioImage src={activeImage || product.image} alt={product.name} className="w-full h-full object-cover" />
            </div>

            {product.galleryImages && product.galleryImages.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {product.galleryImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImage(img)}
                    className={`w-16 h-12 rounded-lg overflow-hidden border transition-all cursor-pointer ${
                      activeImage === img ? 'border-[#2B4B15] ring-2 ring-[#2B4B15]/20' : 'border-[#E2E7DB]'
                    }`}
                  >
                    <StudioImage src={img} alt="thumbnail" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Product Details */}
          <div className="md:col-span-6 flex flex-col gap-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#1A1E17] mb-1">{product.name}</h1>
              <p className="text-xs font-mono text-[#555D4E]">Mã sản phẩm: {product.code}</p>
            </div>

            <div className="py-3.5 border-y border-[#E2E7DB] space-y-2">
              {(() => {
                const positivePrices = product.variants
                  .map((v) => v.price)
                  .filter((p) => Number.isFinite(p) && p > 0);
                const effectiveMin =
                  positivePrices.length > 0 ? Math.min(...positivePrices) : product.priceMin;
                const effectiveMax =
                  positivePrices.length > 0 ? Math.max(...positivePrices) : product.priceMax;

                return (
                  <>
                    <div className="flex flex-wrap items-baseline gap-1.5 text-sm text-[#555D4E]">
                      <span>Giá sản phẩm:</span>
                      <span className="font-semibold text-[#1A1E17] tabular-nums">
                        {effectiveMin === effectiveMax
                          ? formatVND(effectiveMin)
                          : `Dao động từ ${formatVND(effectiveMin)} - ${formatVND(effectiveMax)}`}
                      </span>
                    </div>

                    <div className="pt-0.5 flex flex-wrap items-baseline gap-2">
                      <span className="text-base sm:text-lg font-bold text-[#2B4B15]">
                        Loại đang chọn:
                      </span>
                      <span className="text-2xl sm:text-[26px] font-extrabold text-[#2B4B15] tabular-nums tracking-tight">
                        {formatVND(unitPrice)}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Groups (if more than 1) */}
            {product.groups && product.groups.length > 1 && (
              <div>
                <p className="text-xs font-semibold text-[#1A1E17] mb-2">{product.attributeName || 'Nhóm phân loại'}</p>
                <div className="flex flex-wrap gap-2">
                  {product.groups.map((g) => {
                    const isSelected = selectedGroupId === g.name;
                    return (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => handleSelectGroup(g.name)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#2B4B15] text-white border-[#2B4B15]'
                            : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                        }`}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-[#1A1E17] mb-1.5 tabular-nums">
                Còn {maxStock} sản phẩm
              </p>
              <p className="text-xs font-semibold text-[#1A1E17] mb-2.5">Chọn loại hàng</p>
              <div className="flex flex-wrap gap-2">
                {displayedVariants.map((v) => {
                  const isSelected = v.id === selectedVariant?.id;
                  const isOut = v.stock === 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => handleSelectVariant(v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        isOut
                          ? 'bg-gray-100 text-gray-400 border-gray-200 line-through cursor-not-allowed'
                          : isSelected
                          ? 'bg-[#1A1E17] text-white border-[#1A1E17]'
                          : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
                      }`}
                    >
                      {v.label} {isOut && '- hết'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper */}
            <div>
              <p className="text-xs font-semibold text-[#1A1E17] mb-2">Số lượng</p>
              <div className="inline-flex items-center border border-[#E2E7DB] rounded-xl bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Giảm"
                  className="w-9 h-10 flex items-center justify-center hover:bg-[#F2F5EE] rounded-l-xl cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-xs font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxStock || 99, q + 1))}
                  aria-label="Tăng"
                  className="w-9 h-10 flex items-center justify-center hover:bg-[#F2F5EE] rounded-r-xl cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-4 border-t border-[#E2E7DB]">
              <button
                type="button"
                disabled={maxStock === 0}
                onClick={handleBuy}
                className={`flex-1 py-3 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                  maxStock === 0
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : 'text-white bg-[#2B4B15] hover:bg-[#3F6212]'
                }`}
              >
                {maxStock === 0 ? 'Tạm hết hàng' : 'Mua ngay'}
              </button>
              <button
                type="button"
                disabled={maxStock === 0}
                onClick={handleAdd}
                className={`flex-1 py-3 text-xs font-semibold rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  maxStock === 0
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : 'text-[#1A1E17] bg-[#F2F5EE] hover:bg-[#E2E7DB]'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Thêm vào giỏ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
