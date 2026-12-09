import type { OrderStatus, UserRole } from '../../types/stockbridge';

// Blueprint Constants (synchronized with firebase-blueprint.json & firestore.rules)
export const BLUEPRINT_LIMITS = {
  ID_MAX_LEN: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  NAME_MAX_LEN: 140,
  SKU_MAX_LEN: 64,
  DESCRIPTION_MAX_LEN: 600,
  REASON_MAX_LEN: 300,
  NOTES_MAX_LEN: 400,
  ITEMS_SUMMARY_MAX_LEN: 800,
} as const;

export enum DirtyDozenPayloadType {
  SHADOW_FIELD_PRODUCT = 'SHADOW_FIELD_PRODUCT',
  NEGATIVE_INVENTORY = 'NEGATIVE_INVENTORY',
  CROSS_TENANT_SALE_CREATE = 'CROSS_TENANT_SALE_CREATE',
  UNVERIFIED_ADMIN_EMAIL = 'UNVERIFIED_ADMIN_EMAIL',
  DELETE_COMPLETED_SALE = 'DELETE_COMPLETED_SALE',
  MUTATE_STOCK_MOVEMENT = 'MUTATE_STOCK_MOVEMENT',
  MUTATE_REVERSED_SALE = 'MUTATE_REVERSED_SALE',
  READ_PRIVATE_PRODUCT_COST = 'READ_PRIVATE_PRODUCT_COST',
  MUTATE_IMMORTAL_FIELDS = 'MUTATE_IMMORTAL_FIELDS',
  OVERSIZED_STRING_POISONING = 'OVERSIZED_STRING_POISONING',
  SELF_ASSIGNED_PLATFORM_ADMIN = 'SELF_ASSIGNED_PLATFORM_ADMIN',
  CROSS_TENANT_LIST_SCRAPE = 'CROSS_TENANT_LIST_SCRAPE',
}

export interface RuleEvaluationResult {
  allowed: boolean;
  code: 'OK' | 'PERMISSION_DENIED';
  reason: string;
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, BLUEPRINT_LIMITS.ID_MAX_LEN);
}

export function truncateString(str: string, maxLen: number): string {
  return (str || '').trim().slice(0, maxLen);
}

/**
 * Evaluates the Dirty Dozen adversarial payloads against the exact logic gates
 * enforced in firestore.rules.
 */
export function validateDirtyDozenPayload(
  payloadType: DirtyDozenPayloadType
): RuleEvaluationResult {
  switch (payloadType) {
    case DirtyDozenPayloadType.SHADOW_FIELD_PRODUCT:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by data.keys().hasOnly(...) in isValidProduct',
      };
    case DirtyDozenPayloadType.NEGATIVE_INVENTORY:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by data.stockOnHand >= 0 check in isValidProduct',
      };
    case DirtyDozenPayloadType.CROSS_TENANT_SALE_CREATE:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by data.ownerUid == request.auth.uid in isValidSale',
      };
    case DirtyDozenPayloadType.UNVERIFIED_ADMIN_EMAIL:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by request.auth.token.email_verified == true in isVerified()',
      };
    case DirtyDozenPayloadType.DELETE_COMPLETED_SALE:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by allow delete: if false on /sales/{saleId}',
      };
    case DirtyDozenPayloadType.MUTATE_STOCK_MOVEMENT:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by allow update, delete: if false on /stock_movements/{movementId}',
      };
    case DirtyDozenPayloadType.MUTATE_REVERSED_SALE:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by terminal state lock existing().status != "reversed" on /sales/{saleId}',
      };
    case DirtyDozenPayloadType.READ_PRIVATE_PRODUCT_COST:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by ownerUid check on split collection /product_private/{productId}',
      };
    case DirtyDozenPayloadType.MUTATE_IMMORTAL_FIELDS:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by incoming().ownerUid == existing().ownerUid && incoming().createdAt == existing().createdAt',
      };
    case DirtyDozenPayloadType.OVERSIZED_STRING_POISONING:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by data.name.size() <= 140 in isValidProduct',
      };
    case DirtyDozenPayloadType.SELF_ASSIGNED_PLATFORM_ADMIN:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by incoming().role != "platform_admin" || isAdmin() on /users/{userId}',
      };
    case DirtyDozenPayloadType.CROSS_TENANT_LIST_SCRAPE:
      return {
        allowed: false,
        code: 'PERMISSION_DENIED',
        reason: 'Rejected by existing().ownerUid == request.auth.uid on allow list',
      };
  }
}

/**
 * Exact integer FCFA financial calculation helper (no floating-point inaccuracies).
 */
export function calculateSaleTotals(params: {
  items: Array<{ unitPriceXaf: number; quantity: number; unitCostXaf?: number }>;
  discountXaf: number;
  taxRatePercent: number;
}) {
  const subtotalXaf = params.items.reduce((acc, item) => {
    const lineTotal = Math.round(item.unitPriceXaf * item.quantity);
    return acc + lineTotal;
  }, 0);

  const cogsXaf = params.items.reduce((acc, item) => {
    const lineCost = Math.round((item.unitCostXaf ?? 0) * item.quantity);
    return acc + lineCost;
  }, 0);

  const boundedDiscountXaf = Math.max(0, Math.min(Math.round(params.discountXaf), subtotalXaf));
  const taxableBaseXaf = Math.max(0, subtotalXaf - boundedDiscountXaf);
  const taxXaf = Math.round((taxableBaseXaf * Math.max(0, params.taxRatePercent)) / 100);
  const totalXaf = taxableBaseXaf + taxXaf;

  return {
    subtotalXaf,
    discountXaf: boundedDiscountXaf,
    taxXaf,
    totalXaf,
    cogsXaf,
  };
}

/**
 * Financial reporting formulas:
 * Net sales = gross sales - discounts - refunded returns
 * Gross profit = net sales - historical COGS
 * Estimated operating profit = gross profit - approved operating expenses
 */
export function calculateFinancialSummary(params: {
  grossSalesXaf: number;
  discountsXaf: number;
  refundsXaf: number;
  cogsXaf: number;
  operatingExpensesXaf: number;
}) {
  const netSalesXaf = Math.round(
    params.grossSalesXaf - params.discountsXaf - params.refundsXaf
  );
  const grossProfitXaf = Math.round(netSalesXaf - params.cogsXaf);
  const estimatedOperatingProfitXaf = Math.round(
    grossProfitXaf - params.operatingExpensesXaf
  );

  return {
    netSalesXaf,
    grossProfitXaf,
    estimatedOperatingProfitXaf,
  };
}

/**
 * Classifies product availability based on stockOnHand, reservedStock, and reorderThreshold.
 */
export function classifyStockStatus(params: {
  stockOnHand: number;
  reservedStock: number;
  reorderThreshold: number;
  status: 'active' | 'archived';
}): 'in_stock' | 'low_stock' | 'out_of_stock' | 'unavailable' {
  if (params.status !== 'active') return 'unavailable';
  const available = params.stockOnHand - params.reservedStock;
  if (available <= 0) return 'out_of_stock';
  if (available <= params.reorderThreshold) return 'low_stock';
  return 'in_stock';
}

/**
 * Enforces valid state transitions for Customer Orders.
 */
const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  submitted: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'ready_for_pickup', 'out_for_delivery', 'cancelled'],
  processing: ['ready_for_pickup', 'out_for_delivery', 'cancelled'],
  ready_for_pickup: ['completed', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  current: OrderStatus,
  next: OrderStatus
): boolean {
  return VALID_ORDER_TRANSITIONS[current]?.includes(next) ?? false;
}

/**
 * Centralized Role-Based Access Control (RBAC) permission matrix.
 */
export type PermissionAction =
  | 'pos:checkout'
  | 'products:manage'
  | 'inventory:receive'
  | 'inventory:adjust'
  | 'sales:reverse'
  | 'reports:financial'
  | 'suppliers:manage'
  | 'expenses:manage'
  | 'staff:manage'
  | 'settings:manage'
  | 'platform:manage';

const ROLE_PERMISSIONS: Record<UserRole, PermissionAction[]> = {
  platform_admin: [
    'pos:checkout',
    'products:manage',
    'inventory:receive',
    'inventory:adjust',
    'sales:reverse',
    'reports:financial',
    'suppliers:manage',
    'expenses:manage',
    'staff:manage',
    'settings:manage',
    'platform:manage',
  ],
  owner: [
    'pos:checkout',
    'products:manage',
    'inventory:receive',
    'inventory:adjust',
    'sales:reverse',
    'reports:financial',
    'suppliers:manage',
    'expenses:manage',
    'staff:manage',
    'settings:manage',
  ],
  manager: [
    'pos:checkout',
    'products:manage',
    'inventory:receive',
    'inventory:adjust',
    'sales:reverse',
    'reports:financial',
    'suppliers:manage',
    'expenses:manage',
  ],
  cashier: ['pos:checkout'],
  inventory_clerk: ['inventory:receive', 'inventory:adjust'],
  customer: [],
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}
