import { OrderRecord } from '../data/products';

export async function sendOrderToGoogleSheet(
  sheetUrl: string,
  order: OrderRecord
): Promise<boolean> {
  if (!sheetUrl || !sheetUrl.trim()) return false;

  try {
    const formattedTotal = `${order.total.toLocaleString('vi-VN')}đ`;

    const extraText = order.customer.extraFields
      ? Object.entries(order.customer.extraFields)
          .filter(([, v]) => Boolean(v && String(v).trim()))
          .map(([k, v]) => `${k}: ${v}`)
          .join('; ')
      : '';

    const noteParts = [
      order.shippingMethod ? `Ship: ${order.shippingMethod}` : '',
      order.customer.note || '',
      extraText,
    ].filter(Boolean);

    const payload = {
      orderCode: order.orderCode,
      createdAt: order.createdAt,
      customerName: order.customer.fullName,
      phone: order.customer.phone,
      address: [order.customer.address, order.customer.city].filter(Boolean).join(', '),
      items: order.items
        .map((i) => `${i.quantity}x ${i.name} [${i.variantLabel}]`)
        .join('; '),
      total: order.total,
      shippingFee: order.shippingFee,
      shippingMethod: order.shippingMethod || '',
      formattedTotal,
      paymentMethod:
        order.paymentMethod === 'zalo'
          ? 'Zalo'
          : order.paymentMethod === 'cod'
          ? 'COD'
          : 'Chuyển khoản',
      note: noteParts.join(' | '),
      status: order.status,
    };

    await fetch(sheetUrl.trim(), {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    return true;
  } catch (err) {
    console.error('Lỗi gửi dữ liệu Google Sheet:', err);
    return false;
  }
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    // Tự động tìm đúng tab "ĐƠN TỪ TRANG WEB", nếu không thấy sẽ dùng tab đầu tiên
    var sheet = ss.getSheetByName("ĐƠN TỪ TRANG WEB") || ss.getActiveSheet();

    // Nếu sheet mới chưa có tiêu đề cột thì tự động tạo đủ 8 cột A -> H
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "NGÀY THÁNG",
        "HỌ TÊN",
        "SỐ ĐIỆN THOẠI",
        "ĐỊA CHỈ",
        "MẪU MÃ / SỐ LƯỢNG",
        "TRẠNG THÁI",
        "CHUẨN BỊ HÀNG",
        "NOTE"
      ]);
      sheet.getRange(1, 1, 1, 8).setFontWeight("bold");
    }

    var data = JSON.parse(e.postData.contents);
    var nowStr = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm");
    var itemsText = (data.items || "") + (data.formattedTotal ? " | Tổng: " + data.formattedTotal : "");

    var noteParts = [];
    if (data.orderCode) noteParts.push("Mã: " + data.orderCode);
    if (data.paymentMethod) noteParts.push(data.paymentMethod);
    if (data.note) noteParts.push(data.note);

    sheet.appendRow([
      data.createdAt || nowStr,
      data.customerName || "",
      data.phone ? "'" + data.phone : "",
      data.address || "",
      itemsText,
      "XÁC NHẬN THÀNH CÔNG", // Cột F: TRẠNG THÁI (có thể đổi chữ theo dropdown của bạn)
      "CHỜ",                 // Cột G: CHUẨN BỊ HÀNG (có thể đổi chữ theo dropdown của bạn)
      noteParts.join(" - ")
    ]);

    return ContentService.createTextOutput(JSON.stringify({ result: "success" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ result: "error", message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
