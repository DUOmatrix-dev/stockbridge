import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  Package,
  AlertTriangle,
  Receipt,
  Printer,
  Download,
  Shield,
  ArrowRight,
} from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { formatDateTime, formatXaf } from '../../lib/formatting/currency';
import {
  calculateFinancialSummary,
  classifyStockStatus,
  hasPermission,
} from '../../lib/validation/securityRulesValidator';

interface DashboardAndReportsViewProps {
  mode: 'dashboard' | 'reports' | 'audit' | 'platform';
  onNavigateToPos: () => void;
  onNavigateToInventory: () => void;
}

export const DashboardAndReportsView: React.FC<DashboardAndReportsViewProps> = ({
  mode,
  onNavigateToPos,
  onNavigateToInventory,
}) => {
  const {
    effectiveProfile,
    activeBusiness,
    activeStore,
    businesses,
    businessProducts,
    productPrivateMap,
    sales,
    orders,
    customers,
    suppliers,
    expenses,
    stockMovements,
    auditLogs,
    lang,
  } = useStockBridge();

  const canViewFinancials = effectiveProfile
    ? hasPermission(effectiveProfile.role, 'reports:financial')
    : false;

  const metrics = useMemo(() => {
    const grossSalesXaf = sales.reduce((sum, s) => sum + s.subtotalXaf, 0);
    const discountsXaf = sales.reduce((sum, s) => sum + s.discountXaf, 0);
    const refundsXaf = sales.reduce((sum, s) => sum + s.refundedAmountXaf, 0);
    const cogsXaf = sales
      .filter((s) => s.status !== 'reversed')
      .reduce((sum, s) => sum + s.cogsXaf, 0);
    const operatingExpensesXaf = expenses
      .filter((e) => e.status === 'approved')
      .reduce((sum, e) => sum + e.amountXaf, 0);

    const fin = calculateFinancialSummary({
      grossSalesXaf,
      discountsXaf,
      refundsXaf,
      cogsXaf,
      operatingExpensesXaf,
    });

    const stockValuationCostXaf = businessProducts.reduce((sum, p) => {
      const cost = productPrivateMap[p.id]?.purchaseCostXaf || 0;
      return sum + Math.round(p.stockOnHand * cost);
    }, 0);

    const stockRetailValueXaf = businessProducts.reduce(
      (sum, p) => sum + Math.round(p.stockOnHand * p.sellingPriceXaf),
      0
    );

    const lowStockProducts = businessProducts.filter(
      (p) =>
        classifyStockStatus({
          stockOnHand: p.stockOnHand,
          reservedStock: p.reservedStock,
          reorderThreshold: p.reorderThreshold,
          status: p.status,
        }) === 'low_stock'
    );

    const outOfStockProducts = businessProducts.filter(
      (p) =>
        classifyStockStatus({
          stockOnHand: p.stockOnHand,
          reservedStock: p.reservedStock,
          reorderThreshold: p.reorderThreshold,
          status: p.status,
        }) === 'out_of_stock'
    );

    const totalReceivablesXaf = customers.reduce(
      (sum, c) => sum + c.outstandingBalanceXaf,
      0
    );
    const totalPayablesXaf = suppliers.reduce(
      (sum, s) => sum + s.balanceOwedXaf,
      0
    );

    return {
      grossSalesXaf,
      discountsXaf,
      refundsXaf,
      cogsXaf,
      operatingExpensesXaf,
      ...fin,
      stockValuationCostXaf,
      stockRetailValueXaf,
      lowStockProducts,
      outOfStockProducts,
      totalReceivablesXaf,
      totalPayablesXaf,
      avgTransactionXaf:
        sales.length > 0 ? Math.round(fin.netSalesXaf / sales.length) : 0,
    };
  }, [sales, expenses, businessProducts, productPrivateMap, customers, suppliers]);

  const paymentBreakdownData = useMemo(() => {
    const map: Record<string, number> = {
      Cash: 0,
      'MTN MoMo': 0,
      'Orange Money': 0,
      'Bank Transfer': 0,
      Credit: 0,
    };
    for (const s of sales) {
      if (s.status === 'reversed') continue;
      if (s.paymentMethod === 'cash') map['Cash'] += s.totalXaf;
      else if (s.paymentMethod === 'mtn_momo') map['MTN MoMo'] += s.totalXaf;
      else if (s.paymentMethod === 'orange_money') map['Orange Money'] += s.totalXaf;
      else if (s.paymentMethod === 'bank_transfer') map['Bank Transfer'] += s.totalXaf;
      else if (s.paymentMethod === 'credit') map['Credit'] += s.totalXaf;
    }
    return Object.entries(map).map(([name, amount]) => ({ name, amount }));
  }, [sales]);

  const handleExportReportCsv = () => {
    const csv = [
      'Metric,Amount_FCFA',
      `Gross Sales,${metrics.grossSalesXaf}`,
      `Discounts,${metrics.discountsXaf}`,
      `Refunds & Returns,${metrics.refundsXaf}`,
      `Net Sales,${metrics.netSalesXaf}`,
      `Historical Cost of Goods Sold (COGS),${metrics.cogsXaf}`,
      `Estimated Gross Profit,${metrics.grossProfitXaf}`,
      `Recorded Operating Expenses,${metrics.operatingExpensesXaf}`,
      `Estimated Operating Profit,${metrics.estimatedOperatingProfitXaf}`,
      `Inventory Valuation (At Cost),${metrics.stockValuationCostXaf}`,
      `Outstanding Customer Credit,${metrics.totalReceivablesXaf}`,
      `Supplier Balances Owed,${metrics.totalPayablesXaf}`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockbridge_financial_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'audit') {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Business Profile & Security Configuration
              </h2>
              <p className="text-xs text-slate-500">
                Active Tenant: {activeBusiness?.name} · Branch: {activeStore?.name} ({activeStore?.code})
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600">
              Plan: {activeBusiness?.subscriptionPlan.toUpperCase()}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-slate-500">Negative Stock Protection</div>
              <div className="mt-1 font-semibold text-slate-900">
                Strictly Prohibited (Enforced in Firestore Rules & Transactions)
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-slate-500">Cost & Margin Isolation</div>
              <div className="mt-1 font-semibold text-slate-900">
                Split Collection (`/product_private`) — Hidden from Public
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-slate-500">Audit & Movement Immutability</div>
              <div className="mt-1 font-semibold text-slate-900">
                Append-Only (`allow update, delete: if false`)
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-blue-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Immutable Security & Operational Audit Trail ({auditLogs.length})
              </h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt, lang)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-blue-800">
                      {log.action}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">
                      {log.entityType}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{log.details}</td>
                    <td className="py-2.5 px-4 text-slate-600">{log.actorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'platform') {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            StockBridge Platform Super Administration
          </h2>
          <p className="text-xs text-slate-600">
            Platform operational overview, subscription tier governance, and tenant health across Cameroon.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Active Businesses</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {businesses.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Published Catalogue SKUs</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {businessProducts.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Default Region & Currency</div>
              <div className="mt-1 text-lg font-bold font-mono text-blue-800">
                Africa/Douala · XAF
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Role Context Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="space-y-0.5">
          <div className="text-xs text-slate-500">
            Active Role View:{' '}
            <strong className="uppercase text-blue-800">
              {effectiveProfile?.role}
            </strong>{' '}
            · Store: <strong className="text-slate-900">{activeStore?.name}</strong>
          </div>
          <p className="text-xs text-slate-600">
            {canViewFinancials
              ? 'Full financial & operational metrics enabled for your role.'
              : 'Restricted Operational View: Financial cost and profit reports are hidden for Cashier / Inventory Clerk roles.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNavigateToPos}
            className="flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <span>Open POS Checkout</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onNavigateToInventory}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Stock
          </button>
          {canViewFinancials && (
            <>
              <button
                type="button"
                onClick={handleExportReportCsv}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Net Sales ({sales.length} txns)</span>
            <Receipt className="h-4 w-4 text-blue-700" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatXaf(metrics.netSalesXaf, lang)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Gross: {formatXaf(metrics.grossSalesXaf, lang)} · Avg: {formatXaf(metrics.avgTransactionXaf, lang)}
          </div>
        </div>

        {canViewFinancials ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Estimated Gross Profit</span>
              <TrendingUp className="h-4 w-4 text-emerald-700" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-800">
              {formatXaf(metrics.grossProfitXaf, lang)}
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Historical COGS: {formatXaf(metrics.cogsXaf, lang)}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending Customer Orders</span>
              <Receipt className="h-4 w-4 text-blue-700" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {orders.filter((o) => o.orderStatus === 'submitted').length}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Total Orders: {orders.length}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Inventory Stock Health</span>
            <Package className="h-4 w-4 text-slate-700" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {businessProducts.length} SKUs
          </div>
          <div className="mt-1 text-xs text-slate-600">
            <span className="text-amber-700 font-semibold">
              {metrics.lowStockProducts.length} Low
            </span>{' '}
            ·{' '}
            <span className="text-red-700 font-semibold">
              {metrics.outOfStockProducts.length} Out
            </span>
          </div>
        </div>

        {canViewFinancials ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Est. Operating Profit</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatXaf(metrics.estimatedOperatingProfitXaf, lang)}
            </div>
            <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              Expenses: {formatXaf(metrics.operatingExpensesXaf, lang)}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Stock Movements Today</span>
              <Package className="h-4 w-4 text-blue-700" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {stockMovements.length}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Verified Ledger Entries
            </div>
          </div>
        )}
      </div>

      {/* Accounting Formula Statement & Payment Chart (Authorized Roles Only) */}
      {canViewFinancials && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Income & Valuation Statement (XAF)
              </h3>
              <p className="text-xs text-slate-500">
                Calculated from historical sale cost snapshots (`Sale.cogsXaf`), not current catalogue purchase cost.
              </p>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">Gross Sales Revenue</span>
                <span className="font-mono tabular-nums font-semibold">
                  {formatXaf(metrics.grossSalesXaf, lang)}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">Less: Authorized Discounts</span>
                <span className="font-mono tabular-nums text-slate-600">
                  -{formatXaf(metrics.discountsXaf, lang)}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">Less: Sales Returns & Refunds</span>
                <span className="font-mono tabular-nums text-amber-800">
                  -{formatXaf(metrics.refundsXaf, lang)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between font-bold text-slate-900 bg-slate-50 px-2 rounded">
                <span>Net Sales (Gross − Discounts − Refunds)</span>
                <span className="font-mono tabular-nums">
                  {formatXaf(metrics.netSalesXaf, lang)}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">Less: Historical Cost of Goods Sold (COGS)</span>
                <span className="font-mono tabular-nums text-slate-600">
                  -{formatXaf(metrics.cogsXaf, lang)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between font-bold text-emerald-900 bg-emerald-50/60 px-2 rounded">
                <span>Gross Profit (Net Sales − COGS)</span>
                <span className="font-mono tabular-nums">
                  {formatXaf(metrics.grossProfitXaf, lang)}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">Less: Recorded Operating Expenses</span>
                <span className="font-mono tabular-nums text-slate-600">
                  -{formatXaf(metrics.operatingExpensesXaf, lang)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between font-bold text-blue-900 bg-blue-50/60 px-2 rounded">
                <span>Estimated Operating Profit</span>
                <span className="font-mono tabular-nums">
                  {formatXaf(metrics.estimatedOperatingProfitXaf, lang)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div>
                <div className="text-slate-500">Stock Valuation (Cost)</div>
                <div className="font-mono tabular-nums font-bold text-slate-900">
                  {formatXaf(metrics.stockValuationCostXaf, lang)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Customer Receivables</div>
                <div className="font-mono tabular-nums font-bold text-amber-800">
                  {formatXaf(metrics.totalReceivablesXaf, lang)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Supplier Payables</div>
                <div className="font-mono tabular-nums font-bold text-slate-900">
                  {formatXaf(metrics.totalPayablesXaf, lang)}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Revenue by Payment Channel (XAF)
              </h3>
              <p className="text-xs text-slate-500">
                Separates Cash, MTN Mobile Money, Orange Money, Bank Transfer, and Unpaid Credit.
              </p>
            </div>
            <div className="h-64 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentBreakdownData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) => [
                      `${Number(val).toLocaleString()} FCFA`,
                      'Amount',
                    ]}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {paymentBreakdownData.map((_, i) => (
                      <Cell
                        key={i}
                        fill={i === 0 ? '#0f172a' : i === 1 ? '#d97706' : '#1d4ed8'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Low Stock Alerts & Recent Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Low-Stock & Out-of-Stock Reorder Alerts
          </h3>
          {metrics.lowStockProducts.length === 0 &&
          metrics.outOfStockProducts.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              All active products are currently above their reorder thresholds.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {[...metrics.outOfStockProducts, ...metrics.lowStockProducts].map(
                (p) => (
                  <div
                    key={p.id}
                    className="py-2.5 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="font-mono text-slate-500">
                        {p.sku} · Reorder threshold: {p.reorderThreshold} {p.unit}
                      </div>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        p.stockOnHand <= 0 ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {p.stockOnHand} {p.unit} left
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Recent Inventory Ledger Movements
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {stockMovements.slice(0, 6).map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{m.productName}</div>
                  <div className="text-slate-500">
                    {m.movementType} · {m.reason}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div
                    className={`font-bold ${
                      m.quantityDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Bal: {m.quantityAfter}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
