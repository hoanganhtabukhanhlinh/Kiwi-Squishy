import { CategoryRecord, DEFAULT_CATEGORIES, Product } from '../data/products';
import { ProductCard } from './ProductCard';

interface CatalogSectionProps {
  products: Product[];
  categories?: CategoryRecord[];
  activeCategory: string;
  onCategoryChange: (cat: string) => void;
  onOpenDetail: (product: Product) => void;
}

export function CatalogSection({
  products,
  categories = DEFAULT_CATEGORIES,
  activeCategory,
  onCategoryChange,
  onOpenDetail,
}: CatalogSectionProps) {
  const activeCategories = categories.filter((c) => c.active !== false);
  const currentCat =
    activeCategory === 'all'
      ? null
      : activeCategories.find((c) => c.id === activeCategory) || null;

  const headingTitle = currentCat
    ? currentCat.name
    : activeCategories.length === 1
    ? activeCategories[0].name
    : 'TẤT CẢ SẢN PHẨM';

  const headingSubtitle = currentCat
    ? currentCat.description || `Sản phẩm ${currentCat.label}`
    : activeCategories.length === 1
    ? `Sản phẩm ${activeCategories[0].label}`
    : `${products.length} sản phẩm đang bán`;

  return (
    <section id="shop" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1A1E17] tracking-tight">
            {headingTitle}
          </h2>
          <p className="text-xs text-[#555D4E] mt-1">{headingSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onCategoryChange('all')}
          className="text-xs font-semibold text-[#2B4B15] hover:underline cursor-pointer"
        >
          Xem tất cả
        </button>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-8">
        <button
          type="button"
          onClick={() => onCategoryChange('all')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
            activeCategory === 'all'
              ? 'bg-[#1A1E17] text-white border-[#1A1E17]'
              : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
          }`}
        >
          Tất cả
        </button>
        {activeCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onCategoryChange(cat.id)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full border transition-colors cursor-pointer ${
              activeCategory === cat.id
                ? 'bg-[#1A1E17] text-white border-[#1A1E17]'
                : 'bg-white text-[#1A1E17] border-[#E2E7DB] hover:bg-[#F2F5EE]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      {products.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-[#E2E7DB] text-xs text-[#555D4E]">
          Chưa có sản phẩm nào trong danh mục này.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} onOpenDetail={onOpenDetail} />
          ))}
        </div>
      )}
    </section>
  );
}
