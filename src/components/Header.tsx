import { useState } from 'react';
import { Menu, ShoppingBag, X, Settings } from 'lucide-react';

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
  showPromoBar: boolean;
  onDismissPromoBar: () => void;
  onOpenAdmin: () => void;
  onGoHome: () => void;
  isAdminLoggedIn?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  onLogoAdminTrigger?: () => void;
}

export function Header({
  cartCount,
  onOpenCart,
  showPromoBar,
  onDismissPromoBar,
  onOpenAdmin,
  onGoHome,
  isAdminLoggedIn,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogoAdminTrigger,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E7DB]">
      {showPromoBar && (
        <div className="bg-[#D9E9B0] text-[#1A1E17] px-4 h-9 flex items-center justify-between text-xs font-medium">
          <div className="w-6 shrink-0 hidden sm:block" aria-hidden="true" />
          <p className="truncate text-center tracking-wide">
            Kiwi Squishy – Bóp bóp xả xí trét · Giao hàng toàn quốc · Zalo hỗ trợ: 0768418568
          </p>
          <button
            type="button"
            onClick={onDismissPromoBar}
            aria-label="Đóng thông báo"
            className="w-6 h-6 flex items-center justify-center rounded text-[#1A1E17]/70 hover:text-[#1A1E17] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4 sm:gap-6">
        {/* Logo & Cat Avatar */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onLogoAdminTrigger}
            title="Bấm để vào Quản trị"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4D7C0F] shrink-0 cursor-pointer hover:scale-105 transition-transform"
          >
            <img
              src="/assets/aistudio/KIWI_PNG_72f3c1d8.png"
              alt="Kiwi Squishy Logo"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </button>
          <a
            href="#top"
            onClick={onGoHome}
            className="font-display text-lg font-bold text-[#1A1E17] whitespace-nowrap hidden sm:block"
          >
            Kiwi Squishy
          </a>
        </div>

        {/* Search Bar */}
        <div className="flex-1 max-w-md hidden md:flex items-center">
          <div className="relative w-full flex items-center">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onGoHome();
                  onSearchSubmit();
                }
              }}
              placeholder="Tìm squishy bạn thích..."
              className="w-full pl-4 pr-24 py-2.5 text-xs bg-[#F2F5EE] border border-[#E2E7DB] rounded-full text-[#1A1E17] placeholder:text-[#555D4E]/70 focus:outline-none focus:border-[#4D7C0F]"
            />
            <button
              type="button"
              onClick={() => {
                onGoHome();
                onSearchSubmit();
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-4 py-1.5 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-full transition-colors cursor-pointer"
            >
              Tìm kiếm
            </button>
          </div>
        </div>

        {/* Right Nav Links & Actions */}
        <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#1A1E17] shrink-0">
          <a
            href="#top"
            onClick={onGoHome}
            className="hover:text-[#4D7C0F] transition-colors whitespace-nowrap"
          >
            Trang chủ
          </a>
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#2B4B15] bg-[#ECF3E1] hover:bg-[#d9ebc2] rounded-lg transition-colors cursor-pointer border border-[#cde0ba] whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Quản lý sản phẩm</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCart}
            className="hover:text-[#4D7C0F] transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Giỏ hàng</span>
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#2B4B15] text-white text-xs tabular-nums">
              {cartCount}
            </span>
          </button>
        </nav>

        {/* Mobile toggles */}
        <div className="flex items-center gap-2 lg:hidden">
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold text-[#2B4B15] bg-[#ECF3E1] border border-[#cde0ba] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Quản lý SP</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCart}
            className="relative inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#F2F5EE] rounded-lg cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">({cartCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-2 rounded-lg bg-[#F2F5EE] cursor-pointer"
            aria-label="Mở menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#E2E7DB] bg-white px-4 py-3 flex flex-col gap-2 text-sm">
          <a
            href="#top"
            onClick={() => {
              setMobileMenuOpen(false);
              onGoHome();
            }}
            className="py-2 px-3 hover:bg-[#F2F5EE] rounded-lg"
          >
            Trang chủ
          </a>
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin();
              }}
              className="py-2 px-3 text-left bg-[#ECF3E1] hover:bg-[#d9ebc2] rounded-lg font-bold text-[#2B4B15] flex items-center gap-2 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Quản lý sản phẩm</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
