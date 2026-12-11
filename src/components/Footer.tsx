export function Footer() {
  return (
    <footer className="border-t border-[#E2E7DB] bg-[#F2F5EE] mt-8">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-[#E2E7DB]">
          <div>
            <p className="font-display text-lg font-bold text-[#1A1E17] mb-2">
              KIWI SQUISHY
            </p>
            <p className="text-xs leading-relaxed text-[#555D4E] max-w-xs">
              Cửa hàng squishy thủ công đàn hồi chậm, bánh ngọt Nhật Bản và taba silicone
              an toàn tại TP. Hồ Chí Minh.
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1A1E17] mb-3">
              Mua sắm
            </p>
            <ul className="space-y-2 text-xs text-[#555D4E]">
              <li>
                <a href="#shop" className="hover:text-[#1A1E17] transition-colors">
                  Tất cả sản phẩm
                </a>
              </li>
              <li>
                <a href="#collections" className="hover:text-[#1A1E17] transition-colors">
                  Bộ sưu tập Kiwi &amp; Bánh ngọt
                </a>
              </li>
              <li>
                <a href="#tracking" className="hover:text-[#1A1E17] transition-colors">
                  Tra cứu đơn hàng
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1A1E17] mb-3">
              Chính sách &amp; Hỗ trợ
            </p>
            <ul className="space-y-2 text-xs text-[#555D4E]">
              <li>Miễn phí giao hàng đơn từ 300.000₫</li>
              <li>Đổi mới trong 48h nếu lỗi sản xuất</li>
              <li>Tặng kèm túi zip giữ hương cho mỗi món</li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1A1E17] mb-3">
              Liên hệ Studio
            </p>
            <ul className="space-y-2 text-xs text-[#555D4E]">
              <li>214 Nguyễn Đình Chiểu, Quận 3, TP.HCM</li>
              <li className="tabular-nums">Hotline: 0908 886 688</li>
              <li>Email: studio@kiwisquishy.vn</li>
              <li>Mở cửa: 09:00 – 21:00 hằng ngày</li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#555D4E]">
          <p>© 2026 KIWI SQUISHY. Bảo lưu mọi quyền.</p>
          <p>Thanh toán COD &amp; VietQR · Giao hàng toàn quốc</p>
        </div>
      </div>
    </footer>
  );
}
