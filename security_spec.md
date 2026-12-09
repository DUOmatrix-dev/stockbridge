# StockBridge Security Specification (Phase 0: Payload-First Security TDD)

## 1. Core Data Invariants

1. **Tenant Ownership & Identity Integrity**: Every business-scoped document (`Business`, `Store`, `Category`, `Product`, `ProductPrivate`, `StockMovement`, `Sale`, `CustomerRecord`, `Supplier`, `PurchaseOrder`, `Expense`, `CashierShift`, `AuditLog`, `NotificationItem`, `IdempotencyRecord`) must have `ownerUid == request.auth.uid` on creation and `ownerUid` must remain immutable across updates.
2. **PII & Confidential Cost Isolation (Split Collection Pattern)**: Public product catalogue documents (`/products/{productId}`) never contain purchase cost, wholesale cost, or supplier notes. Those fields reside strictly in `/product_private/{productId}`, which denies all public/customer reads.
3. **Non-Negative Stock Invariant**: `Product.stockOnHand` must always satisfy `stockOnHand >= 0` and `reservedStock >= 0`.
4. **Immutable Financial & Ledger Records**:
   - `StockMovement` documents (`/stock_movements/{movementId}`) are append-only: `allow update, delete: if false;`.
   - `AuditLog` documents (`/audit_logs/{logId}`) are append-only: `allow update, delete: if false;`.
   - `IdempotencyRecord` documents (`/idempotency_records/{keyId}`) are append-only: `allow update, delete: if false;`.
   - `Sale` documents (`/sales/{saleId}`) cannot be deleted (`allow delete: if false;`) and once `status == 'reversed'` (terminal state), no further non-admin updates are permitted.
5. **Verified Email Requirement**: All standard authenticated writes require `request.auth.token.email_verified == true`.
6. **Strict Schema & Key Allowlisting**: Every `create` and `update` validates exact keys (`hasAll` + `hasOnly`), field types, string `.size()` bounds, and numeric invariants.

---

## 2. The "Dirty Dozen" Adversarial Payloads

### Payload 1: Shadow Field Injection on Product Creation
Attempts to inject an undeclared field `isFeaturedHack: true` into `/products/prod_1`.
```json
{
  "id": "prod_1",
  "businessId": "biz_1",
  "storeId": "store_1",
  "ownerUid": "user_owner_1",
  "sku": "SB-001",
  "barcode": "123456",
  "name": "Golden Oil 5L",
  "description": "Pure vegetable oil",
  "categoryId": "cat_1",
  "categoryName": "Groceries",
  "brand": "Mayor",
  "unit": "bottle",
  "sellingPriceXaf": 6500,
  "stockOnHand": 20,
  "reservedStock": 0,
  "reorderThreshold": 5,
  "status": "active",
  "batchNumber": "B-01",
  "expiryDate": "2027-12-01",
  "businessName": "Bamenda Provisions",
  "storeName": "Main Commercial Ave",
  "createdAt": "2026-10-30T10:00:00Z",
  "updatedAt": "2026-10-30T10:00:00Z",
  "isFeaturedHack": true
}
```

### Payload 2: Negative Inventory Injection
Attempts to set `stockOnHand: -5` during product update.
```json
{
  "stockOnHand": -5,
  "updatedAt": "2026-10-30T10:05:00Z"
}
```

### Payload 3: Cross-Tenant Identity Spoofing
Authenticated as `attacker_uid`, attempts to create a `Sale` with `ownerUid: "victim_owner_uid"`.
```json
{
  "id": "sale_spoof",
  "ownerUid": "victim_owner_uid",
  "businessId": "biz_victim"
}
```

### Payload 4: Unverified Email Admin Spoofing
Authenticated with `email: "okuderek53787@gmail.com"` but `email_verified: false`.
```json
{
  "auth": {
    "uid": "spoof_admin",
    "token": {
      "email": "okuderek53787@gmail.com",
      "email_verified": false
    }
  }
}
```

### Payload 5: Deleting a Completed Financial Sale
Attempts `DELETE /sales/sale_101` to erase transaction history.
```json
{
  "operation": "delete",
  "path": "/sales/sale_101"
}
```

### Payload 6: Mutating an Immutable Stock Movement Ledger Entry
Attempts `UPDATE /stock_movements/mov_101` to hide a stock deduction.
```json
{
  "quantityDelta": 0,
  "quantityAfter": 100
}
```

### Payload 7: Mutating Terminal Reversed Sale
Attempts to update `/sales/sale_reversed` after `status` has already reached `'reversed'`.
```json
{
  "status": "completed",
  "updatedAt": "2026-10-30T11:00:00Z"
}
```

### Payload 8: Unauthorized Read of Private Product Costs (`ProductPrivate`)
Unauthenticated or customer user attempts `GET /product_private/prod_1` to see supplier purchase cost.
```json
{
  "operation": "get",
  "path": "/product_private/prod_1",
  "auth": { "uid": "customer_user_99" }
}
```

### Payload 9: Ownership Takeover on Update (`Immortal Field Violation`)
Owner attempts to change `ownerUid` or `createdAt` on an existing `/businesses/biz_1` document.
```json
{
  "ownerUid": "new_hacker_uid",
  "createdAt": "2099-01-01T00:00:00Z"
}
```

### Payload 10: Resource Exhaustion / Value Poisoning (Oversized String)
Attempts to write a 5,000-character string into `Product.name` (limit: 140 chars).
```json
{
  "name": "A...[5000 chars]...A"
}
```

### Payload 11: Privilege Escalation on User Profile Creation
User attempts to self-assign `role: "platform_admin"` when creating `/users/regular_uid`.
```json
{
  "uid": "regular_uid",
  "email": "user@example.com",
  "displayName": "Regular User",
  "role": "platform_admin",
  "businessId": "biz_1",
  "storeId": "store_1",
  "preferredLanguage": "en",
  "createdAt": "2026-10-30T10:00:00Z",
  "updatedAt": "2026-10-30T10:00:00Z"
}
```

### Payload 12: Cross-Tenant Blanket List Query Scraping
Authenticated user `attacker_uid` attempts `LIST /sales` without filtering by `resource.data.ownerUid == request.auth.uid`.
```json
{
  "operation": "list",
  "path": "/sales",
  "auth": { "uid": "attacker_uid" }
}
```
