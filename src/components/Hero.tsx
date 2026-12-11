import { ArrowRight } from 'lucide-react';
import { HERO_IMAGE } from '../data/products';
import { StudioImage } from './StudioImage';

export function Hero() {
  return (
    <section
      id="top"
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-12 lg:pb-16"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* Left Editorial Column */}
        <div className="lg:col-span-6 flex flex-col justify-between py-2 lg:py-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#555D4E] mb-4">
              Bộ sưu tập thủ công · Giao toàn quốc từ TP.HCM
            </p>

            <h1
              className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.1] tracking-tight text-[#1A1E17] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Squishy mềm mịn, đàn hồi chậm chuẩn studio
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#555D4E] max-w-[52ch] mb-8">
              Tuyển chọn các mẫu squishy trái cây Kiwi, bánh ngọt Nhật Bản và Taba Silicone
              thực phẩm không mùi độc hại. Từng sản phẩm được kiểm tra độ hồi phục chậm trước
              khi đóng gói chống sốc.
            </p>

            <div className="flex flex-wrap items-center gap-4 mb-10">
              <a
                href="#shop"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-[#4D7C0F] hover:bg-[#3F6212] rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4D7C0F]"
              >
                <span>Khám phá sản phẩm</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              <a
                href="#tracking"
                className="inline-flex items-center px-4 py-3.5 text-sm font-semibold text-[#1A1E17] hover:text-[#4D7C0F] underline underline-offset-4 decoration-[#E2E7DB] hover:decoration-[#4D7C0F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4D7C0F]"
              >
                Tra cứu đơn hàng
              </a>
            </div>
          </div>

          {/* 3-Column Claim-to-Proof Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#E2E7DB]">
            <div>
              <p className="font-display text-lg font-bold text-[#1A1E17] tabular-nums">
                8–12 giây
              </p>
              <p className="text-xs text-[#555D4E] mt-1">
                Độ hồi phục chậm tiêu chuẩn studio
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-[#1A1E17]">
                An toàn 100%
              </p>
              <p className="text-xs text-[#555D4E] mt-1">
                PU Foam &amp; Silicone thực phẩm
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-[#1A1E17] tabular-nums">
                2–3 ngày
              </p>
              <p className="text-xs text-[#555D4E] mt-1">
                Giao nhanh COD &amp; tặng túi zip
              </p>
            </div>
          </div>
        </div>

        {/* Right Studio Image Column */}
        <div className="lg:col-span-6">
          <div className="w-full h-full min-h-[280px] sm:min-h-[380px] lg:min-h-[480px] rounded-2xl overflow-hidden bg-[#F2F5EE] border border-[#E2E7DB]">
            <StudioImage
              src={HERO_IMAGE}
              alt="Bộ sưu tập Kiwi Squishy: Kiwi xanh cắt lát, bánh matcha kem tươi và taba chân mèo bơ sữa"
              className="w-full h-full object-cover"
              fallbackLabel="KIWI SQUISHY Studio Collection"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
