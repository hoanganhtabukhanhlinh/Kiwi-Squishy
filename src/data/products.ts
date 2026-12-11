export type CategoryId = "all" | "chiboki" | "taba" | "gift";

export interface CategoryRecord {
  id: string;
  name: string;
  label: string;
  description?: string;
  active: boolean;
}

export const DEFAULT_CATEGORIES: CategoryRecord[] = [
  {
    id: "chiboki",
    name: "CHIBOKI SERIES",
    label: "CHIBOKI",
    description: "Bộ sưu tập squishy Chiboki chính thức",
    active: true,
  },
];

export interface ProductVariant {
  id: string;
  label: string;
  group?: string;
  price: number;
  stock: number;
  active?: boolean;
  image?: string;
}

export interface ProductGroup {
  name: string;
  active: boolean;
}

export interface Product {
  id: string;
  code: string;
  slug: string;
  name: string;
  category: string;
  categoryLabel: string;
  scent: string;
  material: string;
  reboundSeconds: string;
  softnessRating: number;
  dimensions: string;
  priceMin: number;
  priceMax: number;
  stock: number;
  status: "Hoạt động" | "Hết hàng" | "Ngừng bán";
  featuredTag?: string;
  image: string;
  galleryImages: string[];
  description: string;
  careNote: string;
  attributeName?: string;
  groups?: ProductGroup[];
  variants: ProductVariant[];
}

export interface CartItem {
  cartKey: string;
  productId: string;
  name: string;
  image: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  selected?: boolean;
}

export interface OrderCustomer {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  note?: string;
  extraFields?: Record<string, string>;
}

export interface ShippingOptionConfig {
  id: string;
  label: string;
  fee: number;
  inboxPrice?: boolean;
  note?: string;
  enabled: boolean;
}

export interface CheckoutFormFieldConfig {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'tel' | 'textarea';
  required: boolean;
  enabled: boolean;
  isSystem?: boolean;
}

export interface CheckoutFormConfig {
  formTitle: string;
  shippingSectionTitle: string;
  helperNotice: string;
  submitButtonText: string;
  fields: CheckoutFormFieldConfig[];
  shippingOptions: ShippingOptionConfig[];
}

export const DEFAULT_CHECKOUT_FORM_CONFIG: CheckoutFormConfig = {
  formTitle: 'Thông tin giao hàng',
  shippingSectionTitle: 'Phương thức vận chuyển',
  helperNotice:
    'Thông tin được lưu tự động cho lần mua sau và bạn luôn có thể chỉnh sửa lại bất cứ lúc nào.',
  submitButtonText: 'Đặt hàng qua Zalo',
  fields: [
    {
      key: 'fullName',
      label: 'Họ tên',
      placeholder: 'Nguyễn Văn A',
      type: 'text',
      required: true,
      enabled: true,
      isSystem: true,
    },
    {
      key: 'phone',
      label: 'Số điện thoại / Zalo',
      placeholder: '0909123456',
      type: 'tel',
      required: true,
      enabled: true,
      isSystem: true,
    },
    {
      key: 'address',
      label: 'Địa chỉ giao hàng',
      placeholder: 'Số nhà, tên đường, phường/xã',
      type: 'text',
      required: true,
      enabled: true,
      isSystem: true,
    },
    {
      key: 'city',
      label: 'Tỉnh / Thành phố',
      placeholder: 'TP. Hồ Chí Minh',
      type: 'text',
      required: true,
      enabled: true,
      isSystem: true,
    },
    {
      key: 'note',
      label: 'Ghi chú',
      placeholder: 'Giao giờ hành chính...',
      type: 'textarea',
      required: false,
      enabled: true,
      isSystem: true,
    },
  ],
  shippingOptions: [
    {
      id: 'spx',
      label: 'SPX toàn quốc',
      fee: 14000,
      inboxPrice: false,
      note: 'Đồng giá 14.000₫ toàn quốc',
      enabled: true,
    },
    {
      id: 'hoatoc',
      label: 'Hỏa tốc (TP.HCM)',
      fee: 0,
      inboxPrice: true,
      note: 'Inbox Zalo shop để báo phí hỏa tốc',
      enabled: true,
    },
  ],
};

export interface OrderRecord {
  orderCode: string;
  createdAt: string;
  updatedAt?: string;
  status: "Đang chuẩn bị hàng" | "Đang giao hàng" | "Đã giao thành công" | "Đã hủy";
  paymentMethod: "zalo" | "cod" | "bank";
  shippingMethod?: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  promoCode?: string;
  customer: OrderCustomer;
}

export interface CustomerReview {
  id: string;
  author: string;
  roleOrCity: string;
  productName: string;
  quote: string;
  verifiedDate: string;
}

export const HERO_IMAGE = "/assets/products/sp1_img_0.jpg";

export const CUSTOMER_REVIEWS: CustomerReview[] = [
  {
    id: "rev-1",
    author: "Nguyễn Minh Thư",
    roleOrCity: "Quận 1, TP.HCM",
    productName: "Chiboki Tuýp Kem Đánh răng",
    quote: "Chiboki bóp cực êm, taba trong suốt lấp lánh kim tuyến đúng mẫu mình tìm kiếm từ lâu!",
    verifiedDate: "Tháng 12/2026",
  },
  {
    id: "rev-2",
    author: "Trần Hoàng Bảo",
    roleOrCity: "Cầu Giấy, Hà Nội",
    productName: "Chiboki Phô Mai",
    quote: "Giao hàng nhanh, đóng gói chống sốc kỹ càng. Đặt hàng qua Zalo rất tiện lợi.",
    verifiedDate: "Tháng 12/2026",
  },
];

export const CHIBOKI_PRODUCTS: Product[] = [
  {
    "id": "sp-1",
    "code": "SP1",
    "slug": "chiboki-tu-p-kem---nh-r-ng",
    "name": "Chiboki Tuýp Kem Đánh răng",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 145000,
    "priceMax": 160000,
    "stock": 10,
    "status": "Hoạt động",
    "featuredTag": "Bán chạy nhất",
    "image": "/assets/products/sp1_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp1_img_0.jpg",
      "/assets/products/sp1_img_1.jpg",
      "/assets/products/sp1_img_2.jpg",
      "/assets/products/sp1_img_3.jpg",
      "/assets/products/sp1_img_4.jpg",
      "/assets/products/sp1_img_5.jpg",
      "/assets/products/sp1_img_6.jpg",
      "/assets/products/sp1_img_7.jpg",
      "/assets/products/sp1_img_8.jpg",
      "/assets/products/sp1_img_9.jpg"
    ],
    "description": "Squishy tuýp kem đánh răng mềm mịn, bóp đã tay.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Tuýp Kem Đánh răng",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp1_var_0",
        "label": "Cham Việt Quất",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_0.jpg"
      },
      {
        "id": "sp1_var_1",
        "label": "Charm Dâu",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_1.jpg"
      },
      {
        "id": "sp1_var_2",
        "label": "Cherry (Màu Đỏ)",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 155000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_2.jpg"
      },
      {
        "id": "sp1_var_3",
        "label": "Mứt Đào",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_3.jpg"
      },
      {
        "id": "sp1_var_4",
        "label": "Mint",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 155000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_4.jpg"
      },
      {
        "id": "sp1_var_5",
        "label": "Nhũ Đỏ",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 150000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_5.jpg"
      },
      {
        "id": "sp1_var_6",
        "label": "Nhũ Xanh",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_6.jpg"
      },
      {
        "id": "sp1_var_7",
        "label": "Nước Lọc",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_7.jpg"
      },
      {
        "id": "sp1_var_8",
        "label": "Táo",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_8.jpg"
      },
      {
        "id": "sp1_var_9",
        "label": "Xanh Khổng Tước",
        "group": "Chiboki Tuýp Kem Đánh răng",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp1_var_9.jpg"
      }
    ]
  },
  {
    "id": "sp-2",
    "code": "SP2",
    "slug": "chiboki-chai",
    "name": "Chiboki Chai",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 140000,
    "priceMax": 175000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp2_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp2_img_0.jpg",
      "/assets/products/sp2_img_1.jpg",
      "/assets/products/sp2_img_2.jpg",
      "/assets/products/sp2_img_3.jpg",
      "/assets/products/sp2_img_4.jpg",
      "/assets/products/sp2_img_5.jpg",
      "/assets/products/sp2_img_6.jpg",
      "/assets/products/sp2_img_7.jpg",
      "/assets/products/sp2_img_8.jpg",
      "/assets/products/sp2_img_9.jpg"
    ],
    "description": "Chai dâu trong veo, bên trong là những quả dâu mềm.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Vaseline",
        "active": true
      },
      {
        "name": "Màu trong có charm",
        "active": true
      },
      {
        "name": "Khác ( Chất Liệu )",
        "active": true
      },
      {
        "name": "Sữa / Trà Sữa",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp2_var_0",
        "label": "Chiboki Chai Cà Chua",
        "group": "Vaseline",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_0.jpg"
      },
      {
        "id": "sp2_var_1",
        "label": "Chiboki Chai Việt Quất",
        "group": "Vaseline",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_1.jpg"
      },
      {
        "id": "sp2_var_2",
        "label": "Chiboki Chai Kiwi",
        "group": "Vaseline",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_2.jpg"
      },
      {
        "id": "sp2_var_3",
        "label": "Dòng chảy thời gian",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_3.jpg"
      },
      {
        "id": "sp2_var_4",
        "label": "Hạt Xanh Ngọc",
        "group": "Màu trong có charm",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_4.jpg"
      },
      {
        "id": "sp2_var_5",
        "label": "Hoa Xuân",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_5.jpg"
      },
      {
        "id": "sp2_var_6",
        "label": "Pha Lê",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_6.jpg"
      },
      {
        "id": "sp2_var_7",
        "label": "Soda Bạc Hà",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_7.jpg"
      },
      {
        "id": "sp2_var_8",
        "label": "Soda Muối Biển",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_8.jpg"
      },
      {
        "id": "sp2_var_9",
        "label": "Sữa 2 Lớp",
        "group": "Màu trong có charm",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_9.jpg"
      },
      {
        "id": "sp2_var_10",
        "label": "Trà Đào",
        "group": "Màu trong có charm",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_10.jpg"
      },
      {
        "id": "sp2_var_11",
        "label": "Trà Hoa Hồng",
        "group": "Màu trong có charm",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_11.jpg"
      },
      {
        "id": "sp2_var_12",
        "label": "Trời Sao Rực Rỡ",
        "group": "Màu trong có charm",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_12.jpg"
      },
      {
        "id": "sp2_var_13",
        "label": "Tuyết",
        "group": "Màu trong có charm",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_13.jpg"
      },
      {
        "id": "sp2_var_14",
        "label": "Mật Ong",
        "group": "Khác ( Chất Liệu )",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_14.jpg"
      },
      {
        "id": "sp2_var_15",
        "label": "Sữa Đá Bào",
        "group": "Khác ( Chất Liệu )",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_15.jpg"
      },
      {
        "id": "sp2_var_16",
        "label": "Vườn Sông băng",
        "group": "Sữa / Trà Sữa",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_16.jpg"
      },
      {
        "id": "sp2_var_17",
        "label": "Sữa Muối Biển 2 Lớp",
        "group": "Sữa / Trà Sữa",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_17.jpg"
      },
      {
        "id": "sp2_var_18",
        "label": "Sữa Tươi",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_18.jpg"
      },
      {
        "id": "sp2_var_19",
        "label": "Sữa Chuối",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_19.jpg"
      },
      {
        "id": "sp2_var_20",
        "label": "Sữa Chocomint",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_20.jpg"
      },
      {
        "id": "sp2_var_21",
        "label": "Trân Châu Truyền Thống",
        "group": "Sữa / Trà Sữa",
        "price": 150000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_21.jpg"
      },
      {
        "id": "sp2_var_24",
        "label": "Trân Châu Hồng",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_24.jpg"
      },
      {
        "id": "sp2_var_25",
        "label": "Trân Châu Tím",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_25.jpg"
      },
      {
        "id": "sp2_var_26",
        "label": "Trân Châu Trắng",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_26.jpg"
      },
      {
        "id": "sp2_var_27",
        "label": "Trân Châu Xanh",
        "group": "Sữa / Trà Sữa",
        "price": 145000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_27.jpg"
      }
    ]
  },
  {
    "id": "sp-3",
    "code": "SP3",
    "slug": "chiboki-h-p-s-a",
    "name": "Chiboki Hộp Sữa",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 100000,
    "priceMax": 100000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp3_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp3_img_0.jpg",
      "/assets/products/sp3_img_1.jpg",
      "/assets/products/sp3_img_2.jpg",
      "/assets/products/sp3_img_3.jpg"
    ],
    "description": "Hộp sữa hồng cherry dễ thương.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Hộp Sữa",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp3_var_0",
        "label": "Sữa Dâu",
        "group": "Chiboki Hộp Sữa",
        "price": 100000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp3_var_0.jpg"
      },
      {
        "id": "sp3_var_1",
        "label": "Sữa Mint",
        "group": "Chiboki Hộp Sữa",
        "price": 100000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp3_var_1.jpg"
      },
      {
        "id": "sp3_var_2",
        "label": "Sữa Tươi",
        "group": "Chiboki Hộp Sữa",
        "price": 100000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp3_var_2.jpg"
      },
      {
        "id": "sp3_var_3",
        "label": "Sữa Chuối",
        "group": "Chiboki Hộp Sữa",
        "price": 100000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp3_var_3.jpg"
      }
    ]
  },
  {
    "id": "sp-4",
    "code": "SP4",
    "slug": "chiboki-t-o",
    "name": "Chiboki Táo",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 160000,
    "priceMax": 175000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp4_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp4_img_0.jpg",
      "/assets/products/sp4_img_1.jpg",
      "/assets/products/sp4_img_2.jpg",
      "/assets/products/sp4_img_3.jpg",
      "/assets/products/sp4_img_4.jpg",
      "/assets/products/sp4_img_5.jpg",
      "/assets/products/sp4_img_6.jpg",
      "/assets/products/sp4_img_7.jpg",
      "/assets/products/sp4_img_8.jpg",
      "/assets/products/sp4_img_9.jpg",
      "/assets/products/sp4_img_10.jpg",
      "/assets/products/sp4_img_11.jpg",
      "/assets/products/sp4_img_12.jpg"
    ],
    "description": "Quả táo trong suốt có charm bên trong.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Táo",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp4_var_0",
        "label": "Chiboki Táo Băng",
        "group": "Chiboki Táo",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_0.jpg"
      },
      {
        "id": "sp4_var_1",
        "label": "Táo Hồng Đào 2 Lớp",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_1.jpg"
      },
      {
        "id": "sp4_var_2",
        "label": "Táo Đá Bào",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_2.jpg"
      },
      {
        "id": "sp4_var_3",
        "label": "Táo Mật Ong",
        "group": "Chiboki Táo",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_3.jpg"
      },
      {
        "id": "sp4_var_4",
        "label": "Táo Cánh Cụt",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_4.jpg"
      },
      {
        "id": "sp4_var_5",
        "label": "Táo Pha Lê Xanh",
        "group": "Chiboki Táo",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_5.jpg"
      },
      {
        "id": "sp4_var_6",
        "label": "Táo Xanh Nhũ",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_6.jpg"
      },
      {
        "id": "sp4_var_7",
        "label": "Táo Rượu Vang",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_7.jpg"
      },
      {
        "id": "sp4_var_8",
        "label": "Táo Cây Thông",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_8.jpg"
      },
      {
        "id": "sp4_var_9",
        "label": "Táo Hồng Sao",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_9.jpg"
      },
      {
        "id": "sp4_var_10",
        "label": "Táo Phù Thủy",
        "group": "Chiboki Táo",
        "price": 170000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_10.jpg"
      },
      {
        "id": "sp4_var_11",
        "label": "Táo Mint Đá",
        "group": "Chiboki Táo",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_11.jpg"
      },
      {
        "id": "sp4_var_12",
        "label": "Táo Ocean",
        "group": "Chiboki Táo",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp4_var_12.jpg"
      }
    ]
  },
  {
    "id": "sp-5",
    "code": "SP5",
    "slug": "chiboki-chu-i",
    "name": "Chiboki Chuối",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 155000,
    "priceMax": 155000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp5_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp5_img_0.jpg",
      "/assets/products/sp5_img_1.jpg",
      "/assets/products/sp5_img_2.jpg"
    ],
    "description": "Chuối nhũ sao lấp lánh.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Chuối",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp5_var_0",
        "label": "Chuối Sao",
        "group": "Chiboki Chuối",
        "price": 155000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp5_var_0.jpg"
      },
      {
        "id": "sp5_var_1",
        "label": "Chuối 2 Lớp",
        "group": "Chiboki Chuối",
        "price": 155000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp5_var_1.jpg"
      },
      {
        "id": "sp5_var_2",
        "label": "Chuối Đá Bào",
        "group": "Chiboki Chuối",
        "price": 155000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp5_var_2.jpg"
      }
    ]
  },
  {
    "id": "sp-6",
    "code": "SP6",
    "slug": "chiboki-tr-n",
    "name": "Chiboki Tròn",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 105000,
    "priceMax": 150000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp6_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp6_img_0.jpg",
      "/assets/products/sp6_img_1.jpg",
      "/assets/products/sp6_img_2.jpg",
      "/assets/products/sp6_img_3.jpg",
      "/assets/products/sp6_img_4.jpg",
      "/assets/products/sp6_img_5.jpg",
      "/assets/products/sp6_img_6.jpg",
      "/assets/products/sp6_img_7.jpg",
      "/assets/products/sp6_img_8.jpg",
      "/assets/products/sp6_img_9.jpg",
      "/assets/products/sp6_img_10.jpg",
      "/assets/products/sp6_img_11.jpg",
      "/assets/products/sp6_img_12.jpg",
      "/assets/products/sp6_img_13.jpg",
      "/assets/products/sp6_img_14.jpg",
      "/assets/products/sp2_var_22.jpg",
      "/assets/products/sp2_var_23.jpg"
    ],
    "description": "Những viên dâu tròn mềm mại.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Tròn",
        "active": true
      },
      {
        "name": "Chiboki Trái Cây",
        "active": true
      },
      {
        "name": "Kẹo Cứng",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp6_var_0",
        "label": "Mochi Vỏ Lì - Xanh",
        "group": "Chiboki Tròn",
        "price": 125000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_0.jpg"
      },
      {
        "id": "sp6_var_1",
        "label": "Mochi Vỏ Lì - Trắng",
        "group": "Chiboki Tròn",
        "price": 125000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_1.jpg"
      },
      {
        "id": "sp6_var_2",
        "label": "Mochi Giấc Mơ Cực Quang",
        "group": "Chiboki Tròn",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_2.jpg"
      },
      {
        "id": "sp6_var_3",
        "label": "Khoai Tây",
        "group": "Chiboki Tròn",
        "price": 150000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_3.jpg"
      },
      {
        "id": "sp6_var_4",
        "label": "Bóng Băng Slushy - Xanh Dương",
        "group": "Chiboki Tròn",
        "price": 105000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_4.jpg"
      },
      {
        "id": "sp6_var_5",
        "label": "Thanh Mai",
        "group": "Chiboki Tròn",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_5.jpg"
      },
      {
        "id": "sp6_var_6",
        "label": "Chiboki Người Cá ( Mỹ Nhân Ngư )",
        "group": "Chiboki Tròn",
        "price": 130000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_6.jpg"
      },
      {
        "id": "sp6_var_7",
        "label": "Quả Cầu Băng Tuyết",
        "group": "Chiboki Tròn",
        "price": 130000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_7.jpg"
      },
      {
        "id": "sp6_var_8",
        "label": "Bóng Trái Cây - Cà Chua",
        "group": "Chiboki Trái Cây",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_8.jpg"
      },
      {
        "id": "sp6_var_9",
        "label": "Bóng Trái Cây - Vải",
        "group": "Chiboki Trái Cây",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_9.jpg"
      },
      {
        "id": "sp6_var_10",
        "label": "Bóng Trái Cây - Việt Quất",
        "group": "Chiboki Trái Cây",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_10.jpg"
      },
      {
        "id": "sp6_var_11",
        "label": "Bóng Trái Cây - Trái Chanh",
        "group": "Chiboki Trái Cây",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_11.jpg"
      },
      {
        "id": "sp6_var_12",
        "label": "Mochi Vàng",
        "group": "Chiboki Tròn",
        "price": 125000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_12.jpg"
      },
      {
        "id": "sp6_var_13",
        "label": "Mochi vỏ lì - Hồng",
        "group": "Chiboki Tròn",
        "price": 125000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_13.jpg"
      },
      {
        "id": "sp6_var_14",
        "label": "Kẹo cứng LEGO",
        "group": "Kẹo Cứng",
        "price": 0,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_14.jpg"
      },
      {
        "id": "sp6_var_15",
        "label": "Kẹo Cứng Vải",
        "group": "Kẹo Cứng",
        "price": 0,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp6_var_15.jpg"
      },
      {
        "id": "sp2_var_22",
        "label": "Chiboki sữa slushy ( Trắng )",
        "group": "Chiboki Tròn",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_22.jpg"
      },
      {
        "id": "sp2_var_23",
        "label": "Chiboki sữa slushy ( Hồng )",
        "group": "Chiboki Tròn",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp2_var_23.jpg"
      }
    ]
  },
  {
    "id": "sp-7",
    "code": "SP7",
    "slug": "chiboki-ph--mai",
    "name": "Chiboki Phô Mai",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 160000,
    "priceMax": 175000,
    "stock": 10,
    "status": "Hoạt động",
    "featuredTag": "Độc quyền",
    "image": "/assets/products/sp7_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp7_img_0.jpg",
      "/assets/products/sp7_img_1.jpg",
      "/assets/products/sp7_img_2.jpg",
      "/assets/products/sp7_img_3.jpg",
      "/assets/products/sp7_img_4.jpg",
      "/assets/products/sp7_img_5.jpg",
      "/assets/products/sp7_img_6.jpg"
    ],
    "description": "Khối phô mai lỗ to, bóp chậm cực đã.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Phô Mai Khổng Lồ",
        "active": true
      },
      {
        "name": "Chiboki Phô Mai Thạch Trong",
        "active": true
      },
      {
        "name": "Chiboki Phô Mai Kẹo Dẻo",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp7_var_0",
        "label": "Phô Mai Khổng Lồ - Vàng",
        "group": "Chiboki Phô Mai Khổng Lồ",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_0.jpg"
      },
      {
        "id": "sp7_var_1",
        "label": "Phô Mai Khổng Lồ - Hồng",
        "group": "Chiboki Phô Mai Khổng Lồ",
        "price": 160000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_1.jpg"
      },
      {
        "id": "sp7_var_2",
        "label": "Phô Mai Thạch Trong - Xanh",
        "group": "Chiboki Phô Mai Thạch Trong",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_2.jpg"
      },
      {
        "id": "sp7_var_3",
        "label": "Phô Mai Thạch Trong - Đỏ",
        "group": "Chiboki Phô Mai Thạch Trong",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_3.jpg"
      },
      {
        "id": "sp7_var_4",
        "label": "Phô Mai Kẹo Dẻo Vỏ Lì",
        "group": "Chiboki Phô Mai Kẹo Dẻo",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_4.jpg"
      },
      {
        "id": "sp7_var_5",
        "label": "Phô Mai Thạch Trong - Trắng",
        "group": "Chiboki Phô Mai Thạch Trong",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_5.jpg"
      },
      {
        "id": "sp7_var_6",
        "label": "Phô Mai Vỏ Lì - Trắng",
        "group": "Chiboki Phô Mai Khổng Lồ",
        "price": 175000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp7_var_6.jpg"
      }
    ]
  },
  {
    "id": "sp-8",
    "code": "SP8",
    "slug": "chiboki----b-o-vu-ngg",
    "name": "Chiboki Đá Bào Vuôngg",
    "category": "chiboki",
    "categoryLabel": "CHIBOKI",
    "scent": "Hương thơm tự nhiên",
    "material": "Silicone Taba / PU Foam",
    "reboundSeconds": "Đàn hồi chậm 10s",
    "softnessRating": 9,
    "dimensions": "Chuẩn Chiboki",
    "priceMin": 140000,
    "priceMax": 140000,
    "stock": 10,
    "status": "Hoạt động",
    "image": "/assets/products/sp8_img_0.jpg",
    "galleryImages": [
      "/assets/products/sp8_img_0.jpg",
      "/assets/products/sp8_img_1.jpg",
      "/assets/products/sp8_img_2.jpg"
    ],
    "description": "Khối đá bào hồng nhũ.",
    "careNote": "Tránh vật sắc nhọn. Rửa sạch bằng nước khi dính bụi và phủ phấn rôm.",
    "attributeName": "Quy cách",
    "groups": [
      {
        "name": "Chiboki Đá Bào Vuông",
        "active": true
      }
    ],
    "variants": [
      {
        "id": "sp8_var_0",
        "label": "Đá bào Chocomint",
        "group": "Chiboki Đá Bào Vuông",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp8_var_0.jpg"
      },
      {
        "id": "sp8_var_1",
        "label": "Đá Bào Dâu",
        "group": "Chiboki Đá Bào Vuông",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp8_var_1.jpg"
      },
      {
        "id": "sp8_var_2",
        "label": "Đá Bào Chanh Dây",
        "group": "Chiboki Đá Bào Vuông",
        "price": 140000,
        "stock": 10,
        "active": true,
        "image": "/assets/products/sp8_var_2.jpg"
      }
    ]
  }
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    orderCode: "KS-1042",
    createdAt: "06/12/2026 · 14:20",
    status: "Đang giao hàng",
    paymentMethod: "zalo",
    items: [
      {
        cartKey: "sp-1__sp1_var_0",
        productId: "sp-1",
        name: "Chiboki Tuýp Kem Đánh răng",
        image: "/assets/products/sp1_var_0.jpg",
        variantId: "sp1_var_0",
        variantLabel: "Cham Việt Quất",
        unitPrice: 160000,
        quantity: 1,
      },
    ],
    subtotal: 160000,
    discount: 0,
    shippingFee: 0,
    total: 160000,
    customer: {
      fullName: "Lê Thảo Vy",
      phone: "0908 456 789",
      address: "214 Nguyễn Đình Chiểu, Phường Võ Thị Sáu",
      city: "Quận 3, TP. Hồ Chí Minh",
      note: "Giao qua Zalo 0768418568",
    },
  },
];
