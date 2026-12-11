# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **PII Isolation**: Private customer shipping details (`phone`, `address`, `note`) live strictly inside `/orders/{orderCode}` which only verified admins (`Hoanganhtabu1@gmail.com` with `email_verified == true` or `/admins/{uid}`) can `get` or `list`. `/order_tracking/{orderCode}` contains zero phone numbers, street addresses, or emails.
3. **Order Edit Authorization**: Customers without Google login can only edit an order while its status is `'Đang chuẩn bị hàng'` AND if they hold the secret `editToken` whose doc exists at `/orders/{orderCode}/secrets/{editToken}` AND the matching `order_tracking/{orderCode}` and `orders/{orderCode}` update in the same atomic batch (`updatedAt == request.time`).
4. **Atomic Stock Mutation**: Non-admin updates to `/products/{productId}` are strictly restricted to `['variants', 'stock', 'status', 'lastOrderCode', 'updatedAt']` and MUST reference an order (`lastOrderCode`) created or updated in the exact same batch (`getAfter(...).data.updatedAt == request.time`).
5. **Terminal State Lock**: Non-admins cannot edit orders once `status` transitions to `'Đang giao hàng'`, `'Đã giao thành công'`, or `'Đã hủy'`.
6. **Temporal & ID Integrity**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), `createdAt` is immutable, and `createdAt`/`updatedAt` strictly equal `request.time`.
7. **Category Governance**: Public `get`/`list` on `/categories/{categoryId}` for storefront filtering; `create`, `update`, and `delete` strictly restricted to verified admins (`isAdmin()`) with `isValidCategory(incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated PII Get**: Guest tries `get(/orders/KS-1042)` -> DENIED (`!isAdmin()`).
2. **Unauthenticated PII List**: Guest tries `list(/orders)` -> DENIED (`!isAdmin()`).
3. **Secret Enumeration**: Guest tries `get` or `list` on `/orders/KS-1042/secrets` -> DENIED (`!isAdmin()`).
4. **Forged Order Edit Token**: Guest tries `update(/orders/KS-1042, { editTokenCheck: 'guessed-token', ... })` -> DENIED (`secrets/guessed-token` does not exist).
5. **Admin Email Spoofing**: Signed-in user with `email: "Hoanganhtabu1@gmail.com"` and `email_verified: false` tries `list(/orders)` -> DENIED (`email_verified == true` required).
6. **Self-Assigned Admin Escalation**: Non-admin creates `/admins/{uid}` -> DENIED (`allow write: if false`).
7. **Shadow Field Injection on Order Create**: Guest creates `/orders/KS-9999` with extra ghost field `isVerified: true` -> DENIED (`hasOnly` schema check).
8. **Product Tampering Without Order**: Guest tries `update(/products/sp-1, { stock: 999, updatedAt: serverTimestamp() })` without an atomic order batch -> DENIED (`getAfter` order check fails).
9. **Product Price/Name Hijack**: Guest tries `update(/products/sp-1, { priceMin: 1, name: 'Hacked', ... })` even inside a batch -> DENIED (`affectedKeys().hasOnly` blocks non-stock fields).
10. **Terminal Order Modification**: Guest with valid `editToken` tries to update an order whose `status` is `'Đã hủy'` or `'Đã giao thành công'` -> DENIED.
11. **Order Status Escalation**: Guest tries to create or update an order setting `status: 'Đã giao thành công'` or changing `discount` -> DENIED.
12. **Client-Forged Timestamp / Oversized ID**: Guest creates `/orders/${'a'.repeat(200)}` or sets `createdAt` to past timestamp -> DENIED (`isValidId` and `request.time`).
