import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { CHIBOKI_PRODUCTS, OrderRecord } from '../data/products';

const VIETNAMESE_NAMES = [
  'Nguyễn Văn An', 'Trần Thị Bình', 'Lê Hoài Nam', 'Phạm Minh Thư', 'Hoàng Bảo Long',
  'Vũ Quỳnh Nga', 'Đặng Thành Đạt', 'Bùi Thu Hà', 'Hồ Hải Nam', 'Phan Thanh Trúc',
  'Ngô Văn Kiên', 'Dương Thị Mai', 'Lý Quốc Bảo', 'Trịnh Thảo Nguyên', 'Đỗ Minh Quân',
  'Hà Phương Linh', 'Vương Gia Hân', 'Tạ Quang Huy', 'Phùng Thanh Hà', 'Lương Tuấn Kiệt'
];

const CITIES = [
  'Quận 1, TP.HCM', 'Quận 3, TP.HCM', 'Quận 7, TP.HCM', 'Thủ Đức, TP.HCM',
  'Cầu Giấy, Hà Nội', 'Đống Đa, Hà Nội', 'Hải Châu, Đà Nẵng', 'Ninh Kiều, Cần Thơ',
  'Biên Hòa, Đồng Nai', 'Dĩ An, Bình Dương'
];

const DEVICES = ['PC (Chrome)', 'Mobile (iPhone Safari)', 'Mobile (Android Chrome)', 'PC (Firefox)'];

export async function runLoadTestSeed40Orders(): Promise<{ createdCount: number }> {
  const batchSize = 10;
  let createdCount = 0;

  for (let batchIdx = 0; batchIdx < 4; batchIdx++) {
    const batch = writeBatch(db);
    for (let i = 0; i < batchSize; i++) {
      const idx = batchIdx * batchSize + i;
      const orderCode = `KS-${Math.floor(1000 + Math.random() * 9000)}`;
      const name = VIETNAMESE_NAMES[idx % VIETNAMESE_NAMES.length];
      const city = CITIES[idx % CITIES.length];
      const device = DEVICES[idx % DEVICES.length];

      const product = CHIBOKI_PRODUCTS[idx % CHIBOKI_PRODUCTS.length];
      const variant = product.variants[idx % product.variants.length] || product.variants[0];
      const qty = (idx % 3) + 1;
      const unitPrice = variant.price || product.priceMin;
      const subtotal = unitPrice * qty;
      const shippingFee = 14000;
      const total = subtotal + shippingFee;

      const now = new Date();
      now.setMinutes(now.getMinutes() - idx * 5); // Spread across recent times
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yyyy = now.getFullYear();
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const createdAtText = `${dd}/${mm}/${yyyy} · ${hh}:${min}`;

      const item = {
        cartKey: `${product.id}__${variant.id}`,
        productId: product.id,
        name: product.name,
        image: variant.image || product.image,
        variantId: variant.id,
        variantLabel: variant.label,
        unitPrice,
        quantity: qty,
      };

      const orderPayload = {
        orderCode,
        createdAtText,
        status: idx % 4 === 0 ? 'Đang giao hàng' : idx % 5 === 0 ? 'Đã giao thành công' : 'Đang chuẩn bị hàng',
        paymentMethod: idx % 2 === 0 ? 'zalo' : 'cod',
        shippingMethod: 'SPX toàn quốc (14.000₫)',
        items: [item],
        subtotal,
        discount: 0,
        shippingFee,
        total,
        customer: {
          fullName: `${name} (${device})`,
          phone: `09${Math.floor(10000000 + Math.random() * 90000000)}`,
          address: `Số ${idx + 10} Đường Test Tải`,
          city,
          note: `Đơn test tải tự động số #${idx + 1} từ ${device}`,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const trackingPayload = {
        orderCode,
        createdAtText,
        status: orderPayload.status,
        paymentMethod: orderPayload.paymentMethod,
        shippingMethod: orderPayload.shippingMethod,
        items: [item],
        subtotal,
        discount: 0,
        shippingFee,
        total,
        customerName: `${name} (${device})`,
        customerCity: city,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(doc(db, 'orders', orderCode), orderPayload);
      batch.set(doc(db, 'order_tracking', orderCode), trackingPayload);
      createdCount++;
    }
    await batch.commit();
  }

  return { createdCount };
}
