import { useEffect, useState } from 'react';
import { PackageCheck, Search, ShieldCheck, Truck } from 'lucide-react';
import { OrderRecord } from '../data/products';
import { formatVND } from '../utils/format';

interface CraftAndTrackingSectionProps {
  orders: OrderRecord[];
  highlightedOrderCode?: string;
  onLookupOrder?: (orderCode: string) => Promise<OrderRecord | null>;
}

export function CraftAndTrackingSection({
  orders,
  highlightedOrderCode,
  onLookupOrder,
}: CraftAndTrackingSectionProps) {
  const [queryCode, setQueryCode] = useState(highlightedOrderCode || 'KS-1042');
  const [matchedOrder, setMatchedOrder] = useState<OrderRecord | null>(() => {
    const initial = highlightedOrderCode || 'KS-1042';
    return orders.find((o) => o.orderCode.toUpperCase() === initial.toUpperCase()) ?? null;
  });
  const [searchedOnce, setSearchedOnce] = useState(true);
  const [isLookingUp, setIsLookingUp] = useState(false);

  useEffect(() => {
    if (highlightedOrderCode) {
      setQueryCode(highlightedOrderCode);
      const found =
        orders.find((o) => o.orderCode.toUpperCase() === highlightedOrderCode.toUpperCase()) ??
        null;
      setMatchedOrder(found);
      setSearchedOnce(true);
    }
  }, [highlightedOrderCode, orders]);

  const performLookup = async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase().replace('#', '');
    if (!cleaned) return;
    const localFound = orders.find((o) => o.orderCode.toUpperCase() === cleaned) ?? null;
    if (localFound) {
      setMatchedOrder(localFound);
      setSearchedOnce(true);
    }
    if (onLookupOrder) {
      setIsLookingUp(true);
      try {
        const remote = await onLookupOrder(cleaned);
        if (remote) {
          setMatchedOrder(remote);
        } else if (!localFound) {
          setMatchedOrder(null);
        }
      } catch {
        if (!localFound) setMatchedOrder(null);
      } finally {
        setIsLookingUp(false);
        setSearchedOnce(true);
      }
    } else {
      setSearchedOnce(true);
    }
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(queryCode);
  };

  const handleQuickSelect = (code: string) => {
    setQueryCode(code);
    void performLookup(code);
  };

  return (
    <section
      id="tracking"
      className="max-w-[800px] mx-auto px-4 sm:px-6 lg:px-8 py-10"
    >
      <div className="bg-white rounded-2xl border border-[#E2E7DB] p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-2.5 mb-2">
          <PackageCheck className="w-5 h-5 text-[#2B4B15]" />
          <h3 className="font-display text-xl font-bold text-[#1A1E17]">
            Tra cứu đơn hàng nhanh
          </h3>
        </div>
        <p className="text-xs text-[#555D4E] leading-relaxed mb-6">
          Nhập mã đơn hàng (ví dụ <span className="font-mono text-[#1A1E17]">KS-1042</span> hoặc mã đơn bạn vừa đặt) để kiểm tra tình trạng đóng gói và vận chuyển.
        </p>

        <form onSubmit={handleLookup} className="flex gap-2 mb-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#555D4E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryCode}
              onChange={(e) => setQueryCode(e.target.value)}
              placeholder="Nhập mã đơn (VD: KS-1042)"
              aria-label="Mã đơn hàng cần tra cứu"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase bg-[#FAFBF8] border border-[#E2E7DB] rounded-xl text-[#1A1E17] focus:outline-none focus:border-[#2B4B15]"
            />
          </div>
          <button
            type="submit"
            disabled={isLookingUp}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#2B4B15] hover:bg-[#3F6212] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isLookingUp ? 'Đang tìm...' : 'Kiểm tra'}
          </button>
        </form>

        {/* Recent local order chips */}
        {orders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <span className="text-xs text-[#555D4E]">Đơn gần đây:</span>
            {orders.slice(0, 4).map((ord) => (
              <button
                key={ord.orderCode}
                type="button"
                onClick={() => handleQuickSelect(ord.orderCode)}
                className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                  matchedOrder?.orderCode === ord.orderCode
                    ? 'bg-[#1A1E17] text-white border-[#1A1E17]'
                    : 'bg-[#F2F5EE] text-[#1A1E17] border-[#E2E7DB] hover:bg-[#E2E7DB]'
                }`}
              >
                {ord.orderCode}
              </button>
            ))}
          </div>
        )}

        {/* Tracking Result */}
        {searchedOnce && matchedOrder ? (
          <div className="rounded-xl bg-[#FAFBF8] border border-[#E2E7DB] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E7DB]">
              <div>
                <p className="font-mono font-bold text-sm text-[#1A1E17]">
                  #{matchedOrder.orderCode}
                </p>
                <p className="text-[#555D4E] mt-0.5">{matchedOrder.createdAt}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#3F6212]">
                <Truck className="w-3.5 h-3.5" />
                <span>{matchedOrder.status}</span>
              </span>
            </div>

            <ul className="space-y-1.5">
              {matchedOrder.items.map((it) => (
                <li key={it.cartKey} className="flex justify-between gap-2">
                  <span className="text-[#1A1E17] truncate">
                    {it.quantity}× {it.name} ({it.variantLabel})
                  </span>
                  <span className="tabular-nums font-medium text-[#1A1E17] shrink-0">
                    {formatVND(it.unitPrice * it.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-[#E2E7DB] space-y-1">
              <div className="flex justify-between text-[#555D4E]">
                <span>Người nhận</span>
                <span className="text-[#1A1E17] font-medium">
                  {matchedOrder.customer.fullName}
                </span>
              </div>
              <div className="flex justify-between text-[#555D4E]">
                <span>Khu vực</span>
                <span className="text-[#1A1E17]">{matchedOrder.customer.city}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#1A1E17] pt-1">
                <span>Tổng thanh toán</span>
                <span className="tabular-nums">{formatVND(matchedOrder.total)}</span>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2 text-[11px] text-[#555D4E]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2B4B15] shrink-0" />
              <span>Đã kiểm định độ đàn hồi &amp; đóng gói kèm túi zip bảo quản.</span>
            </div>
          </div>
        ) : searchedOnce ? (
          <div className="rounded-xl bg-[#F2F5EE] border border-[#E2E7DB] p-4 text-xs text-[#555D4E]">
            Không tìm thấy mã đơn <span className="font-mono font-semibold">{queryCode}</span>. Vui lòng kiểm tra lại.
          </div>
        ) : null}
      </div>
    </section>
  );
}
