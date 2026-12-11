import { Product } from '../data/products';
import { formatVND } from '../utils/format';
import { StudioImage } from './StudioImage';

interface ProductCardProps {
  product: Product;
  onOpenDetail: (product: Product) => void;
}

export function ProductCard({ product, onOpenDetail }: ProductCardProps) {
  const isSoldOut = product.status === 'Hết hàng' || product.stock === 0;

  const positivePrices = product.variants
    .map((v) => v.price)
    .filter((p) => Number.isFinite(p) && p > 0);
  const effectiveMin =
    positivePrices.length > 0 ? Math.min(...positivePrices) : product.priceMin;
  const effectiveMax =
    positivePrices.length > 0 ? Math.max(...positivePrices) : product.priceMax;

  const priceText =
    effectiveMin === effectiveMax
      ? formatVND(effectiveMin)
      : `${formatVND(effectiveMin)} - ${formatVND(effectiveMax)}`;

  return (
    <article
      onClick={() => onOpenDetail(product)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Space') {
          e.preventDefault();
          onOpenDetail(product);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Xem chi tiết ${product.name}`}
      className="group flex flex-col bg-white rounded-xl border border-[#E2E7DB] overflow-hidden cursor-pointer transition-all hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full bg-[#F2F5EE] overflow-hidden">
        <StudioImage
          src={product.image}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {product.featuredTag && (
          <span className="absolute top-2.5 left-2.5 bg-[#2B4B15] text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
            {product.featuredTag}
          </span>
        )}
      </div>

      <div className="p-4 flex flex-col justify-between flex-1">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1A1E17] group-hover:text-[#2B4B15] transition-colors mb-1">
            {product.name}
          </h3>
          <p className="text-xs font-semibold text-[#1A1E17] tabular-nums mb-3">{priceText}</p>
        </div>

        <div className="pt-3 border-t border-[#E2E7DB] flex items-center justify-between text-xs">
          {isSoldOut ? (
            <span className="text-red-600 font-semibold">Hết hàng</span>
          ) : (
            <span className="text-[#555D4E] group-hover:text-[#2B4B15] font-medium flex items-center gap-1">
              <span>Chọn sản phẩm</span>
              <span>›</span>
            </span>
          )}
          <span className="font-mono text-[10px] text-[#555D4E]">{product.code}</span>
        </div>
      </div>
    </article>
  );
}
