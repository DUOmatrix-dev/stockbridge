import React, { useState } from 'react';
import {
  RotateCcw,
  ShoppingBag,
  Users,
  Truck,
  Wallet,
  Plus,
  Printer,
  X,
} from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { formatDateTime, formatXaf } from '../../lib/formatting/currency';
import {
  canTransitionOrderStatus,
  hasPermission,
} from '../../lib/validation/securityRulesValidator';
import {
  createCustomerProfile,
  createExpenseRecord,
  createPurchaseOrderRecord,
  createSupplierRecord,
  processSaleReturnTransaction,
  receiveStockTransaction,
  recordCustomerCreditRepayment,
  updateCustomerOrderState,
} from '../../services/stockbridgeEngine';
import type {
  CustomerRecord,
  Expense,
  OrderStatus,
  ReturnDisposition,
  Sale,
} from '../../types/stockbridge';

interface SalesOrdersCreditViewProps {
  initialSection?: 'sales' | 'orders' | 'customers' | 'suppliers' | 'expenses';
}

export const SalesOrdersCreditView: React.FC<SalesOrdersCreditViewProps> = ({
  initialSection = 'sales',
}) => {
  const {
    effectiveProfile,
    activeBusiness,
    activeStore,
    sales,
    orders,
    customers,
    suppliers,
    purchaseOrders,
    expenses,
    businessProducts,
    lang,
    showToast,
  } = useStockBridge();

  const [section, setSection] = useState<
    'sales' | 'orders' | 'customers' | 'suppliers' | 'expenses'
  >(initialSection);

  // Return / Refund modal state
  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const [returnProductId, setReturnProductId] = useState('');
  const [returnQty, setReturnQty] = useState(1);
  const [refundAmountXaf, setRefundAmountXaf] = useState(0);
  const [disposition, setDisposition] = useState<ReturnDisposition>('restock');
  const [returnReason, setReturnReason] = useState('Customer returned unopened item');
  const [isReturning, setIsReturning] = useState(false);

  // Customer creation & repayment state
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('+237 6');
  const [custAddress, setCustAddress] = useState('Bamenda');
  const [custLimit, setCustLimit] = useState(100000);
  const [custDueDate, setCustDueDate] = useState('2026-12-01');
  const [repayCustomer, setRepayCustomer] = useState<CustomerRecord | null>(null);
  const [repayAmount, setRepayAmount] = useState(5000);

  // Supplier & PO creation state
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('+237 6');
  const [supAddress, setSupAddress] = useState('Bamenda');
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poProductId, setPoProductId] = useState('');
  const [poQty, setPoQty] = useState(25);
  const [poUnitCost, setPoUnitCost] = useState(4800);

  // Expense creation state
  const [expCategory, setExpCategory] = useState<Expense['category']>('electricity');
  const [expAmount, setExpAmount] = useState(15000);
  const [expMethod, setExpMethod] = useState<Expense['paymentMethod']>('cash');
  const [expDesc, setExpDesc] = useState('ENEO Prepaid Meter Recharge');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));

  const canReverseSale = effectiveProfile
    ? hasPermission(effectiveProfile.role, 'sales:reverse')
    : false;

  const openReturnModal = (sale: Sale) => {
    setReturnSale(sale);
    const maxRefund = sale.totalXaf - sale.refundedAmountXaf;
    setRefundAmountXaf(maxRefund);
    // Extract first product ID if present in itemsSummary [id:...]
    const match = sale.itemsSummary.match(/\[id:([a-zA-Z0-9_\-]+)\]/);
    setReturnProductId(match ? match[1] : businessProducts[0]?.id || '');
    setReturnQty(1);
    setDisposition('restock');
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !returnSale) return;
    setIsReturning(true);
    try {
      await processSaleReturnTransaction({
        user: effectiveProfile,
        saleId: returnSale.id,
        productId: returnProductId || undefined,
        returnQuantity: returnQty,
        refundAmountXaf,
        disposition,
        reason: returnReason,
      });
      setReturnSale(null);
      showToast(
        'success',
        'Return & Refund Recorded',
        `Disposition "${disposition}" processed with compensating audit trail.`
      );
    } catch (err) {
      showToast('error', 'Return Rejected', err instanceof Error ? err.message : 'Error');
    } finally {
      setIsReturning(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !activeBusiness) return;
    try {
      await createCustomerProfile({
        user: effectiveProfile,
        businessId: activeBusiness.id,
        name: custName,
        phone: custPhone,
        address: custAddress,
        creditLimitXaf: custLimit,
        dueDate: custDueDate,
        notes: 'Registered credit customer',
      });
      setCustName('');
      showToast('success', 'Customer Profile Created');
    } catch (err) {
      showToast('error', 'Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleConfirmRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !repayCustomer) return;
    try {
      await recordCustomerCreditRepayment({
        user: effectiveProfile,
        customer: repayCustomer,
        repaymentAmountXaf: repayAmount,
      });
      setRepayCustomer(null);
      showToast('success', 'Credit Repayment Recorded');
    } catch (err) {
      showToast('error', 'Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !activeBusiness) return;
    try {
      await createSupplierRecord({
        user: effectiveProfile,
        businessId: activeBusiness.id,
        name: supName,
        contactPerson: supContact,
        phone: supPhone,
        address: supAddress,
        balanceOwedXaf: 0,
      });
      setSupName('');
      setSupContact('');
      showToast('success', 'Supplier Added');
    } catch (err) {
      showToast('error', 'Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    const sup = suppliers.find((s) => s.id === poSupplierId) || suppliers[0];
    const prod = businessProducts.find((p) => p.id === poProductId) || businessProducts[0];
    if (!sup || !prod) {
      showToast('error', 'Missing Supplier or Product', 'Create at least 1 supplier and 1 product first.');
      return;
    }
    try {
      const po = await createPurchaseOrderRecord({
        user: effectiveProfile,
        businessId: activeBusiness.id,
        storeId: activeStore.id,
        supplier: sup,
        product: prod,
        orderedQty: poQty,
        unitCostXaf: poUnitCost,
      });
      showToast(
        'success',
        `Purchase Order ${po.poNumber} Created`,
        'Note: Stock only increases when goods receipt is confirmed.'
      );
    } catch (err) {
      showToast('error', 'Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReceivePoDelivery = async (poId: string) => {
    if (!effectiveProfile) return;
    const po = purchaseOrders.find((p) => p.id === poId);
    if (!po) return;
    const remaining = po.orderedQty - po.receivedQty;
    if (remaining <= 0) return;

    try {
      await receiveStockTransaction({
        user: effectiveProfile,
        productId: po.productId,
        quantityReceived: remaining,
        unitCostXaf: po.unitCostXaf,
        reason: `Goods received for Purchase Order ${po.poNumber}`,
        purchaseOrderId: po.id,
      });
      showToast(
        'success',
        `PO ${po.poNumber} Goods Received`,
        `Added +${remaining} units to inventory and updated weighted cost.`
      );
    } catch (err) {
      showToast('error', 'Receipt Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    try {
      await createExpenseRecord({
        user: effectiveProfile,
        businessId: activeBusiness.id,
        storeId: activeStore.id,
        category: expCategory,
        amountXaf: expAmount,
        paymentMethod: expMethod,
        description: expDesc,
        expenseDate: expDate,
      });
      setExpDesc('');
      showToast('success', 'Operating Expense Recorded');
    } catch (err) {
      showToast('error', 'Expense Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/80 p-1 w-fit">
        <button
          type="button"
          onClick={() => setSection('sales')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            section === 'sales' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Sales & Returns ({sales.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('orders')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            section === 'orders' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          <span>Customer Orders ({orders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('customers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            section === 'customers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Customer Credit ({customers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('suppliers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            section === 'suppliers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Truck className="h-3.5 w-3.5" />
          <span>Suppliers & POs ({purchaseOrders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('expenses')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
            section === 'expenses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Wallet className="h-3.5 w-3.5" />
          <span>Operating Expenses ({expenses.length})</span>
        </button>
      </div>

      {/* Section 1: Sales & Controlled Returns */}
      {section === 'sales' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                POS Sales History & Controlled Reversals
              </h3>
              <p className="text-xs text-slate-500">
                Completed sales cannot be deleted. Use authorized Returns to specify whether goods are restocked, damaged, or quarantined.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 no-print"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Sales Register</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Receipt & Date</th>
                  <th className="py-3 px-4">Customer & Cashier</th>
                  <th className="py-3 px-4">Items Sold</th>
                  <th className="py-3 px-4 text-right">Total (FCFA)</th>
                  <th className="py-3 px-4 text-right">Refunded</th>
                  <th className="py-3 px-4">Payment · Status</th>
                  <th className="py-3 px-4 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">{s.receiptNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatDateTime(s.createdAt, lang)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.customerName}</div>
                      <div className="text-slate-500">Cashier: {s.cashierName}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-slate-600">
                      {s.itemsSummary}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatXaf(s.totalXaf, lang)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-800">
                      {s.refundedAmountXaf > 0 ? formatXaf(s.refundedAmountXaf, lang) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono uppercase">{s.paymentMethod}</span> ·{' '}
                      <strong
                        className={
                          s.status === 'reversed'
                            ? 'text-red-700'
                            : s.status === 'partially_returned'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }
                      >
                        {s.status}
                      </strong>
                    </td>
                    <td className="py-3 px-4 text-right no-print">
                      {canReverseSale && s.status !== 'reversed' && (
                        <button
                          type="button"
                          onClick={() => openReturnModal(s)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Process Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 2: Customer Orders Management */}
      {section === 'orders' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              Customer Catalogue Orders & Fulfilment State Machine
            </h3>
            <p className="text-xs text-slate-500">
              Order Status, Payment Status, and Fulfilment Status are tracked independently with enforced state transitions.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Order #</th>
                  <th className="py-3 px-4">Customer & Contact</th>
                  <th className="py-3 px-4">Items & Delivery</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Order · Payment · Fulfilment</th>
                  <th className="py-3 px-4 text-right">Transition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const possibleNext: OrderStatus[] = (
                    [
                      'confirmed',
                      'processing',
                      'ready_for_pickup',
                      'out_for_delivery',
                      'completed',
                      'cancelled',
                    ] as OrderStatus[]
                  ).filter((st) => canTransitionOrderStatus(o.orderStatus, st));

                  return (
                    <tr key={o.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div>{o.orderNumber}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {formatDateTime(o.createdAt, lang)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{o.customerName}</div>
                        <div className="font-mono text-slate-500">{o.customerPhone}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="text-slate-800">{o.itemsSummary}</div>
                        <div className="text-slate-500">
                          {o.deliveryMethod}: {o.deliveryAddress}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                        {formatXaf(o.totalXaf, lang)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-blue-800">{o.orderStatus}</span> ·{' '}
                        <span>{o.paymentStatus}</span> · <span>{o.fulfilmentStatus}</span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {o.paymentStatus === 'awaiting_payment' &&
                          o.orderStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                effectiveProfile &&
                                updateCustomerOrderState({
                                  user: effectiveProfile,
                                  order: o,
                                  nextOrderStatus: o.orderStatus,
                                  nextPaymentStatus: 'paid',
                                })
                              }
                              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800"
                            >
                              Mark Paid
                            </button>
                          )}
                        {possibleNext.map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            onClick={() =>
                              effectiveProfile &&
                              updateCustomerOrderState({
                                user: effectiveProfile,
                                order: o,
                                nextOrderStatus: nextSt,
                                nextPaymentStatus: o.paymentStatus,
                              })
                            }
                            className="rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            → {nextSt}
                          </button>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 3: Customer Credit & Accounts Receivable */}
      {section === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Register Credit Customer
            </h3>
            <form onSubmit={handleAddCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="e.g. Chefor Provision Retailer"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                <input
                  type="text"
                  required
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Credit Limit (FCFA) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={custLimit}
                  onChange={(e) => setCustLimit(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Due Date</label>
                <input
                  type="date"
                  value={custDueDate}
                  onChange={(e) => setCustDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 py-2 font-semibold text-white hover:bg-blue-800"
              >
                Create Credit Profile
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Customer Credit Accounts & Receivables
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4 text-right">Credit Limit</th>
                    <th className="py-3 px-4 text-right">Outstanding Balance</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Repayment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="font-mono text-slate-500">{c.phone}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatXaf(c.creditLimitXaf, lang)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-amber-800">
                        {formatXaf(c.outstandingBalanceXaf, lang)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {c.dueDate || '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {c.outstandingBalanceXaf > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRepayCustomer(c);
                              setRepayAmount(c.outstandingBalanceXaf);
                            }}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                          >
                            Record Repayment
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Suppliers & Purchase Orders */}
      {section === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Add Supplier</h3>
              <form onSubmit={handleAddSupplier} className="space-y-3 text-xs">
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Supplier Company Name *"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={supContact}
                    onChange={(e) => setSupContact(e.target.value)}
                    placeholder="Contact Person"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    placeholder="Phone *"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-slate-900 py-2 font-semibold text-white"
                >
                  Save Supplier
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Create Purchase Order (PO)
              </h3>
              <p className="text-xs text-slate-500">
                Creating a PO does not increase stock until goods receipt is confirmed.
              </p>
              <form onSubmit={handleCreatePo} className="space-y-3 text-xs">
                <select
                  value={poSupplierId || suppliers[0]?.id || ''}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={poProductId || businessProducts[0]?.id || ''}
                  onChange={(e) => setPoProductId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {businessProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Ordered Qty</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={poQty}
                      onChange={(e) => setPoQty(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Unit Cost (FCFA)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={poUnitCost}
                      onChange={(e) => setPoUnitCost(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-blue-700 py-2 font-semibold text-white hover:bg-blue-800"
                >
                  Issue Purchase Order
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Purchase Orders & Goods Receipts
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">PO # · Supplier</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Received / Ordered</th>
                    <th className="py-3 px-4 text-right">Total Cost</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">{po.poNumber}</div>
                        <div className="text-slate-500">{po.supplierName}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{po.productName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {po.receivedQty} / <strong>{po.orderedQty}</strong>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatXaf(po.totalCostXaf, lang)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{po.status}</td>
                      <td className="py-3 px-4 text-right">
                        {po.status !== 'received' && po.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleReceivePoDelivery(po.id)}
                            className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Confirm Goods Received
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Operating Expenses */}
      {section === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Record Operating Expense
            </h3>
            <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as Expense['category'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="rent">Shop Rent</option>
                  <option value="electricity">Electricity (ENEO / Fuel)</option>
                  <option value="transport">Transport & Carriage</option>
                  <option value="salaries">Staff Salaries & Wages</option>
                  <option value="internet">Internet & Mobile Data</option>
                  <option value="packaging">Packaging & Bags</option>
                  <option value="maintenance">Maintenance & Repairs</option>
                  <option value="other">Other Operating Expense</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount (FCFA) *</label>
                <input
                  type="number"
                  min="100"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={expMethod}
                  onChange={(e) => setExpMethod(e.target.value as Expense['paymentMethod'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="cash">Cash</option>
                  <option value="mtn_momo">MTN Mobile Money</option>
                  <option value="orange_money">Orange Money</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Log Expense</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Recorded Operating Expenses
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-3 px-4 font-mono text-slate-600">{ex.expenseDate}</td>
                      <td className="py-3 px-4 font-semibold uppercase text-slate-800">
                        {ex.category}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{ex.description}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">{ex.paymentMethod}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatXaf(ex.amountXaf, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Controlled Sale Return Modal */}
      {returnSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Authorized Return & Refund ({returnSale.receiptNumber})
              </h3>
              <button
                type="button"
                onClick={() => setReturnSale(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReturn} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Returned Product
                </label>
                <select
                  value={returnProductId}
                  onChange={(e) => setReturnProductId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {businessProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Return Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={returnQty}
                    onChange={(e) => setReturnQty(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Refund Amount (Max {returnSale.totalXaf - returnSale.refundedAmountXaf})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={returnSale.totalXaf - returnSale.refundedAmountXaf}
                    value={refundAmountXaf}
                    onChange={(e) => setRefundAmountXaf(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Physical Goods Disposition *
                </label>
                <select
                  value={disposition}
                  onChange={(e) => setDisposition(e.target.value as ReturnDisposition)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="restock">Restock to Sellable Inventory (+Stock)</option>
                  <option value="damaged">Damaged Goods (Do NOT add to sellable stock)</option>
                  <option value="quarantine">Quarantine for Inspection (0 sellable change)</option>
                  <option value="discard">Discard / Spoiled (0 sellable change)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Audit Reason *
                </label>
                <input
                  type="text"
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnSale(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReturning}
                  className="rounded-lg bg-red-700 px-4 py-1.5 font-semibold text-white hover:bg-red-800"
                >
                  {isReturning ? 'Processing...' : 'Confirm Return & Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Repayment Modal */}
      {repayCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Record Credit Repayment ({repayCustomer.name})
            </h3>
            <form onSubmit={handleConfirmRepayment} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Repayment Amount (FCFA)
                </label>
                <input
                  type="number"
                  min="100"
                  max={repayCustomer.outstandingBalanceXaf}
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRepayCustomer(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
