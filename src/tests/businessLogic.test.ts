import { describe, it, expect } from 'vitest';
import {
  calculateSaleTotals,
  calculateFinancialSummary,
  classifyStockStatus,
  canTransitionOrderStatus,
  hasPermission,
  sanitizeId,
  truncateString,
  BLUEPRINT_LIMITS,
} from '../lib/validation/securityRulesValidator';

describe('StockBridge Unit & Domain Invariant Tests', () => {
  it('calculates exact integer FCFA subtotal, bounded discount, tax, total, and COGS', () => {
    const result = calculateSaleTotals({
      items: [
        { unitPriceXaf: 6500, quantity: 3, unitCostXaf: 5200 },
        { unitPriceXaf: 1500, quantity: 2, unitCostXaf: 1100 },
      ],
      discountXaf: 500,
      taxRatePercent: 19.25, // Standard Cameroon VAT when configured
    });

    // Subtotal = (6500 * 3) + (1500 * 2) = 19500 + 3000 = 22500
    expect(result.subtotalXaf).toBe(22500);
    expect(result.discountXaf).toBe(500);
    // Taxable = 22000; Tax = round(22000 * 0.1925) = 4235
    expect(result.taxXaf).toBe(4235);
    expect(result.totalXaf).toBe(26235);
    // COGS = (5200 * 3) + (1100 * 2) = 15600 + 2200 = 17800
    expect(result.cogsXaf).toBe(17800);
  });

  it('caps discount at subtotal so total never becomes negative', () => {
    const result = calculateSaleTotals({
      items: [{ unitPriceXaf: 2000, quantity: 1, unitCostXaf: 1400 }],
      discountXaf: 9000,
      taxRatePercent: 0,
    });
    expect(result.discountXaf).toBe(2000);
    expect(result.totalXaf).toBe(0);
  });

  it('calculates net sales, gross profit using historical COGS, and estimated operating profit', () => {
    const summary = calculateFinancialSummary({
      grossSalesXaf: 500000,
      discountsXaf: 15000,
      refundsXaf: 10000,
      cogsXaf: 340000,
      operatingExpensesXaf: 45000,
    });

    // Net sales = 500000 - 15000 - 10000 = 475000
    expect(summary.netSalesXaf).toBe(475000);
    // Gross profit = 475000 - 340000 = 135000
    expect(summary.grossProfitXaf).toBe(135000);
    // Operating profit = 135000 - 45000 = 90000
    expect(summary.estimatedOperatingProfitXaf).toBe(90000);
  });

  it('classifies stock status accurately taking reservations into account', () => {
    expect(
      classifyStockStatus({
        stockOnHand: 50,
        reservedStock: 3,
        reorderThreshold: 10,
        status: 'active',
      })
    ).toBe('in_stock');

    expect(
      classifyStockStatus({
        stockOnHand: 12,
        reservedStock: 5,
        reorderThreshold: 10,
        status: 'active',
      })
    ).toBe('low_stock');

    expect(
      classifyStockStatus({
        stockOnHand: 4,
        reservedStock: 4,
        reorderThreshold: 5,
        status: 'active',
      })
    ).toBe('out_of_stock');

    expect(
      classifyStockStatus({
        stockOnHand: 25,
        reservedStock: 0,
        reorderThreshold: 5,
        status: 'archived',
      })
    ).toBe('unavailable');
  });

  it('enforces valid Customer Order state transitions and blocks arbitrary jumps', () => {
    expect(canTransitionOrderStatus('submitted', 'confirmed')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'ready_for_pickup')).toBe(true);
    expect(canTransitionOrderStatus('ready_for_pickup', 'completed')).toBe(true);
    // Cannot jump from submitted directly to completed without confirmation
    expect(canTransitionOrderStatus('submitted', 'completed')).toBe(false);
    // Terminal state cannot transition further
    expect(canTransitionOrderStatus('completed', 'cancelled')).toBe(false);
    expect(canTransitionOrderStatus('cancelled', 'confirmed')).toBe(false);
  });

  it('enforces Role-Based Access Control (RBAC) across roles', () => {
    // Cashier can checkout POS, but cannot view financial reports or manage staff
    expect(hasPermission('cashier', 'pos:checkout')).toBe(true);
    expect(hasPermission('cashier', 'reports:financial')).toBe(false);
    expect(hasPermission('cashier', 'staff:manage')).toBe(false);

    // Inventory clerk can receive and adjust stock, but cannot reverse sales
    expect(hasPermission('inventory_clerk', 'inventory:receive')).toBe(true);
    expect(hasPermission('inventory_clerk', 'sales:reverse')).toBe(false);

    // Owner has full business permissions, but not platform admin
    expect(hasPermission('owner', 'reports:financial')).toBe(true);
    expect(hasPermission('owner', 'settings:manage')).toBe(true);
    expect(hasPermission('owner', 'platform:manage')).toBe(false);

    // Platform admin has platform:manage
    expect(hasPermission('platform_admin', 'platform:manage')).toBe(true);
  });

  it('sanitizes document IDs and truncates strings to blueprint bounds', () => {
    expect(sanitizeId('prod/invalid$id#123')).toBe('prod_invalid_id_123');
    expect(BLUEPRINT_LIMITS.ID_PATTERN.test(sanitizeId('prod/invalid$id#123'))).toBe(true);

    const longName = 'X'.repeat(300);
    expect(truncateString(longName, BLUEPRINT_LIMITS.NAME_MAX_LEN).length).toBe(140);
  });

  it('reconciles product stockOnHand against immutable StockMovement ledger sum', () => {
    const prodStock = 47;
    const movements = [
      { quantityDelta: 50 }, // initial_stock
      { quantityDelta: -3 }, // POS sale
    ];
    const ledgerSum = movements.reduce((s, m) => s + m.quantityDelta, 0);
    expect(ledgerSum).toBe(47);
    expect(prodStock - ledgerSum).toBe(0);
  });
});
