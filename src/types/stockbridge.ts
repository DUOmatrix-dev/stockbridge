export type UserRole =
  | 'owner'
  | 'manager'
  | 'cashier'
  | 'inventory_clerk'
  | 'customer'
  | 'platform_admin';

export type LanguageCode = 'en' | 'fr';

export type BusinessType =
  | 'provision_store'
  | 'supermarket'
  | 'cosmetics'
  | 'electronics'
  | 'hardware'
  | 'fashion'
  | 'general';

export type SubscriptionPlan = 'starter' | 'basic' | 'business' | 'multi_store';

export type MovementType =
  | 'initial_stock'
  | 'receive'
  | 'sale'
  | 'customer_return'
  | 'supplier_return'
  | 'damage'
  | 'expiry'
  | 'adjustment'
  | 'transfer_out'
  | 'transfer_in'
  | 'reservation'
  | 'reservation_release';

export type PaymentMethod =
  | 'cash'
  | 'mtn_momo'
  | 'orange_money'
  | 'bank_transfer'
  | 'credit'
  | 'split';

export type PaymentStatus =
  | 'paid'
  | 'pending_verification'
  | 'credit_unpaid'
  | 'partially_paid'
  | 'refunded';

export type SaleStatus = 'completed' | 'partially_returned' | 'reversed';

export type OrderStatus =
  | 'submitted'
  | 'confirmed'
  | 'processing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

export type OrderPaymentStatus = 'awaiting_payment' | 'paid' | 'refunded';

export type OrderFulfilmentStatus =
  | 'unfulfilled'
  | 'reserved'
  | 'fulfilled'
  | 'released';

export type ReturnDisposition = 'restock' | 'quarantine' | 'damaged' | 'discard';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  businessId: string;
  storeId: string;
  preferredLanguage: LanguageCode;
  createdAt: string;
  updatedAt: string;
}

export interface Business {
  id: string;
  ownerUid: string;
  name: string;
  businessType: BusinessType;
  phone: string;
  address: string;
  currency: 'XAF';
  timezone: string;
  taxRatePercent: number;
  showExactPublicStock: boolean;
  allowNegativeStock: boolean;
  subscriptionPlan: SubscriptionPlan;
  status: 'active' | 'suspended';
  receiptFooter: string;
  createdAt: string;
  updatedAt: string;
}

export interface Store {
  id: string;
  businessId: string;
  ownerUid: string;
  name: string;
  code: string;
  locality: string;
  phone: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  businessId: string;
  ownerUid: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface Product {
  id: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  unit: string;
  sellingPriceXaf: number;
  stockOnHand: number;
  reservedStock: number;
  reorderThreshold: number;
  status: 'active' | 'archived';
  batchNumber: string;
  expiryDate: string;
  businessName: string;
  storeName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductPrivate {
  productId: string;
  businessId: string;
  ownerUid: string;
  purchaseCostXaf: number;
  wholesalePriceXaf: number;
  supplierId: string;
  internalNotes: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  productId: string;
  productName: string;
  sku: string;
  movementType: MovementType;
  quantityDelta: number;
  quantityBefore: number;
  quantityAfter: number;
  unitCostXaf: number;
  referenceId: string;
  reason: string;
  actorUid: string;
  actorName: string;
  createdAt: string;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  cashierUid: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  itemsSummary: string;
  itemCount: number;
  subtotalXaf: number;
  discountXaf: number;
  taxXaf: number;
  totalXaf: number;
  cogsXaf: number;
  paidAmountXaf: number;
  refundedAmountXaf: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: SaleStatus;
  idempotencyKey: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: 'pickup' | 'delivery';
  deliveryAddress: string;
  itemsSummary: string;
  totalXaf: number;
  orderStatus: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  fulfilmentStatus: OrderFulfilmentStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  businessId: string;
  ownerUid: string;
  name: string;
  phone: string;
  address: string;
  creditLimitXaf: number;
  outstandingBalanceXaf: number;
  dueDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  businessId: string;
  ownerUid: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  balanceOwedXaf: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  orderedQty: number;
  receivedQty: number;
  unitCostXaf: number;
  totalCostXaf: number;
  status: 'ordered' | 'partially_received' | 'received' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  category:
    | 'rent'
    | 'transport'
    | 'electricity'
    | 'internet'
    | 'salaries'
    | 'packaging'
    | 'maintenance'
    | 'other';
  amountXaf: number;
  paymentMethod: 'cash' | 'mtn_momo' | 'orange_money' | 'bank_transfer';
  description: string;
  expenseDate: string;
  status: 'approved' | 'pending';
  createdAt: string;
}

export interface CashierShift {
  id: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  cashierUid: string;
  cashierName: string;
  openingFloatXaf: number;
  closingCashXaf: number;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string;
}

export interface AuditLog {
  id: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  actorUid: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  businessId: string;
  ownerUid: string;
  type:
    | 'low_stock'
    | 'out_of_stock'
    | 'expiring'
    | 'pending_order'
    | 'sync_issue'
    | 'refund_request'
    | 'delivery';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface IdempotencyRecord {
  key: string;
  businessId: string;
  ownerUid: string;
  operation: string;
  resultId: string;
  createdAt: string;
}

export interface OfflineSaleQueueItem {
  idempotencyKey: string;
  businessId: string;
  storeId: string;
  ownerUid: string;
  cashierUid: string;
  cashierName: string;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPriceXaf: number;
  }>;
  discountXaf: number;
  taxRatePercent: number;
  paymentMethod: PaymentMethod;
  customerId: string;
  customerName: string;
  notes: string;
  createdAt: string;
  syncStatus: 'pending' | 'synced' | 'failed';
  errorReason?: string;
}
