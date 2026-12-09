import React, { useMemo, useState } from 'react';
import {
  Barcode,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  Clock,
  WifiOff,
  RefreshCw,
  X,
} from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { formatDateTime, formatXaf } from '../../lib/formatting/currency';
import {
  calculateSaleTotals,
  hasPermission,
} from '../../lib/validation/securityRulesValidator';
import {
  closeCashierShiftRecord,
  makeId,
  openCashierShiftRecord,
  processSaleTransaction,
} from '../../services/stockbridgeEngine';
import type { CartItem, PaymentMethod, Product, Sale } from '../../types/stockbridge';

export const PointOfSaleView: React.FC = () => {
  const {
    effectiveProfile,
    activeBusiness,
    activeStore,
    businessProducts,
    customers,
    shifts,
    offlineQueue,
    queueOfflineSale,
    syncOfflineQueue,
    isSyncingOffline,
    lang,
    showToast,
  } = useStockBridge();

  const [searchQuery, setSearchQuery] = useState('');
  const [skuInput, setSkuInput] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [posCart, setPosCart] = useState<CartItem[]>([]);
  const [discountXaf, setDiscountXaf] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [currentIdempotencyKey, setCurrentIdempotencyKey] = useState(() =>
    makeId('idem')
  );

  // Shift state
  const [openingFloatInput, setOpeningFloatInput] = useState(25000);
  const [closingCashInput, setClosingCashInput] = useState(0);
  const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);

  const activeShift = useMemo(() => {
    return shifts.find((s) => s.status === 'open') || null;
  }, [shifts]);

  const activeProducts = useMemo(() => {
    return businessProducts.filter((p) => p.status === 'active');
  }, [businessProducts]);

  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    activeProducts.forEach((p) => {
      if (p.categoryName) set.add(p.categoryName);
    });
    return Array.from(set);
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    return activeProducts.filter((p) => {
      if (selectedCat !== 'all' && p.categoryName !== selectedCat) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeProducts, selectedCat, searchQuery]);

  const addProductToCart = (product: Product, qty = 1) => {
    const available = product.stockOnHand - product.reservedStock;
    if (available <= 0) {
      showToast('error', 'Out of Stock', `${product.name} has 0 available stock.`);
      return;
    }

    setPosCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      const nextQty = (existing ? existing.quantity : 0) + qty;
      if (nextQty > available) {
        showToast(
          'error',
          'Insufficient Stock',
          `Cannot add ${nextQty} ${product.unit}. Only ${available} available.`
        );
        return prev;
      }
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const handleBarcodeScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = skuInput.trim().toLowerCase();
    if (!code) return;
    const match = activeProducts.find(
      (p) =>
        p.sku.toLowerCase() === code ||
        (p.barcode && p.barcode.toLowerCase() === code)
    );
    if (!match) {
      showToast('error', 'SKU / Barcode Not Found', `No active product matches "${skuInput}".`);
      return;
    }
    addProductToCart(match, 1);
    setSkuInput('');
  };

  const updateCartItemQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setPosCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    const target = posCart.find((i) => i.product.id === productId);
    if (!target) return;
    const available = target.product.stockOnHand - target.product.reservedStock;
    if (nextQty > available) {
      showToast(
        'error',
        'Stock Limit Exceeded',
        `Maximum available for ${target.product.name} is ${available}.`
      );
      return;
    }
    setPosCart((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, quantity: nextQty } : i
      )
    );
  };

  const totals = useMemo(() => {
    return calculateSaleTotals({
      items: posCart.map((i) => ({
        unitPriceXaf: i.product.sellingPriceXaf,
        quantity: i.quantity,
      })),
      discountXaf,
      taxRatePercent: activeBusiness?.taxRatePercent || 0,
    });
  }, [posCart, discountXaf, activeBusiness]);

  const handleOpenShift = async () => {
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    try {
      await openCashierShiftRecord({
        user: effectiveProfile,
        businessId: activeBusiness.id,
        storeId: activeStore.id,
        openingFloatXaf: openingFloatInput,
      });
      showToast('success', 'Cashier Shift Opened', `Opening float: ${formatXaf(openingFloatInput, lang)}`);
    } catch (err) {
      showToast('error', 'Shift Error', err instanceof Error ? err.message : 'Failed to open shift');
    }
  };

  const handleCloseShift = async () => {
    if (!activeShift) return;
    try {
      await closeCashierShiftRecord({
        shift: activeShift,
        closingCashXaf: closingCashInput,
      });
      setShowCloseShiftModal(false);
      showToast('success', 'Shift Closed', `Closing cash recorded: ${formatXaf(closingCashInput, lang)}`);
    } catch (err) {
      showToast('error', 'Shift Error', err instanceof Error ? err.message : 'Failed to close shift');
    }
  };

  const handleCheckout = async () => {
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    if (!hasPermission(effectiveProfile.role, 'pos:checkout')) {
      showToast('error', 'Permission Denied', `Role "${effectiveProfile.role}" is not permitted to process POS sales.`);
      return;
    }
    if (posCart.length === 0) {
      showToast('error', 'Empty Cart', 'Scan or select at least one item before checkout.');
      return;
    }

    const selectedCust = customers.find((c) => c.id === selectedCustomerId);
    if (paymentMethod === 'credit' && !selectedCust) {
      showToast('error', 'Customer Required', 'Please select a registered customer for a credit sale.');
      return;
    }

    setIsProcessing(true);
    try {
      const isOfflineNow = simulateOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
      if (isOfflineNow) {
        await queueOfflineSale({
          idempotencyKey: currentIdempotencyKey,
          businessId: activeBusiness.id,
          storeId: activeStore.id,
          ownerUid: effectiveProfile.uid,
          cashierUid: effectiveProfile.uid,
          cashierName: effectiveProfile.displayName,
          items: posCart.map((i) => ({
            productId: i.product.id,
            productName: i.product.name,
            sku: i.product.sku,
            quantity: i.quantity,
            unitPriceXaf: i.product.sellingPriceXaf,
          })),
          discountXaf: totals.discountXaf,
          taxRatePercent: activeBusiness.taxRatePercent,
          paymentMethod,
          customerId: selectedCust?.id || '',
          customerName: selectedCust?.name || 'Walk-in Customer',
          notes: saleNotes,
          createdAt: new Date().toISOString(),
          syncStatus: 'pending',
        });
        setPosCart([]);
        setDiscountXaf(0);
        setSaleNotes('');
        setCurrentIdempotencyKey(makeId('idem'));
        return;
      }

      const sale = await processSaleTransaction({
        user: effectiveProfile,
        business: activeBusiness,
        store: activeStore,
        items: posCart.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
        })),
        discountXaf: totals.discountXaf,
        paymentMethod,
        customerId: selectedCust?.id || '',
        customerName: selectedCust?.name || 'Walk-in Customer',
        notes: saleNotes,
        idempotencyKey: currentIdempotencyKey,
      });

      setCompletedSale(sale);
      setPosCart([]);
      setDiscountXaf(0);
      setSaleNotes('');
      setCurrentIdempotencyKey(makeId('idem'));
      showToast(
        'success',
        `Receipt ${sale.receiptNumber} Completed`,
        `Stock deducted atomically · Total ${formatXaf(sale.totalXaf, lang)}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transaction failed';
      showToast('error', 'Checkout Rejected', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Shift & Connectivity Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-700" />
            {activeShift ? (
              <span className="text-slate-700">
                Active Shift: <strong className="text-slate-900">{activeShift.cashierName}</strong> · Float:{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {formatXaf(activeShift.openingFloatXaf, lang)}
                </span>
              </span>
            ) : (
              <span className="text-amber-800 font-medium">
                No active cashier shift open
              </span>
            )}
          </div>

          {!activeShift ? (
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="500"
                value={openingFloatInput}
                onChange={(e) => setOpeningFloatInput(Number(e.target.value))}
                className="w-28 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-mono"
                placeholder="Opening Float"
              />
              <button
                type="button"
                onClick={handleOpenShift}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Open Shift
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCloseShiftModal(true)}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close Shift
            </button>
          )}
        </div>

        {/* Offline POS Mode Simulator & Sync Controls */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={simulateOffline}
              onChange={(e) => setSimulateOffline(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600"
            />
            <WifiOff className="h-3.5 w-3.5 text-amber-600" />
            <span>Queue Offline Mode</span>
          </label>

          {offlineQueue.length > 0 && (
            <button
              type="button"
              disabled={isSyncingOffline || simulateOffline}
              onClick={syncOfflineQueue}
              className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`} />
              <span>Sync Offline Queue ({offlineQueue.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Main POS Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Barcode Scanner + Product Selection Grid */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Barcode / Manual SKU Fast Entry */}
              <form onSubmit={handleBarcodeScanSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={skuInput}
                    onChange={(e) => setSkuInput(e.target.value)}
                    placeholder="Scan barcode or enter SKU + Enter..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Add SKU
                </button>
              </form>

              {/* Live Name Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter products by name..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Category Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCat === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                All Items ({activeProducts.length})
              </button>
              {categoriesList.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCat === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Touch Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredProducts.map((p) => {
              const available = Math.max(0, p.stockOnHand - p.reservedStock);
              const isOut = available <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={isOut}
                  onClick={() => addProductToCart(p, 1)}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-blue-700 disabled:opacity-50 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-500 font-mono">
                      {p.sku} · {p.categoryName}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 line-clamp-1">
                      {p.name}
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between w-full">
                    <span className="text-sm font-bold font-mono tabular-nums text-blue-800">
                      {formatXaf(p.sellingPriceXaf, lang)}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isOut
                          ? 'text-red-700 font-semibold'
                          : available <= p.reorderThreshold
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      Stock: {available} {p.unit}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 5 Columns: Checkout Register & Payment Panel */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                POS Register Cart
              </h2>
              <p className="text-xs text-slate-500 font-mono">
                Idempotency Key: {currentIdempotencyKey.slice(0, 18)}
              </p>
            </div>
            {posCart.length > 0 && (
              <button
                type="button"
                onClick={() => setPosCart([])}
                className="text-xs text-red-600 hover:underline font-medium"
              >
                Clear Cart
              </button>
            )}
          </div>

          {posCart.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Tap a product card or scan a barcode/SKU to begin a sale.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
              {posCart.map((item) => (
                <div
                  key={item.product.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {item.product.name}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatXaf(item.product.sellingPriceXaf, lang)} × {item.quantity} ={' '}
                      <strong className="text-slate-800">
                        {formatXaf(item.product.sellingPriceXaf * item.quantity, lang)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartItemQty(item.product.id, item.quantity - 1)}
                      className="rounded border border-slate-300 p-1 text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateCartItemQty(item.product.id, Number(e.target.value))
                      }
                      className="w-12 rounded border border-slate-300 py-0.5 text-center text-xs font-mono tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => updateCartItemQty(item.product.id, item.quantity + 1)}
                      className="rounded border border-slate-300 p-1 text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartItemQty(item.product.id, 0)}
                      className="ml-1 rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Discount, Payment Method, and Totals */}
          <div className="space-y-3 border-t border-slate-200 pt-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Authorized Discount (FCFA)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={discountXaf}
                  onChange={(e) => setDiscountXaf(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium"
                >
                  <option value="cash">Cash (FCFA)</option>
                  <option value="mtn_momo">MTN Mobile Money</option>
                  <option value="orange_money">Orange Money</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit">Customer Credit Account</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Customer {paymentMethod === 'credit' ? '(Required for Credit) *' : '(Optional)'}
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — Credit Available:{' '}
                    {formatXaf(Math.max(0, c.creditLimitXaf - c.outstandingBalanceXaf), lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Receipt / Payment Reference Notes
              </label>
              <input
                type="text"
                value={saleNotes}
                onChange={(e) => setSaleNotes(e.target.value)}
                placeholder="e.g. MoMo TxID or cashier note"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>

            {/* Financial Breakdown */}
            <div className="rounded-lg bg-slate-50 p-3.5 space-y-1.5 border border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatXaf(totals.subtotalXaf, lang)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatXaf(totals.discountXaf, lang)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax ({activeBusiness?.taxRatePercent || 0}%)</span>
                <span className="font-mono tabular-nums">{formatXaf(totals.taxXaf, lang)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-200 pt-2">
                <span>Total Due</span>
                <span className="font-mono tabular-nums text-blue-800">
                  {formatXaf(totals.totalXaf, lang)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing || posCart.length === 0}
              onClick={handleCheckout}
              className="w-full rounded-lg bg-blue-700 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-40 transition-colors"
            >
              {isProcessing
                ? 'Validating & Locking Inventory...'
                : simulateOffline
                  ? `Record Offline Sale (${formatXaf(totals.totalXaf, lang)})`
                  : `Complete Atomic Sale (${formatXaf(totals.totalXaf, lang)})`}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Modal */}
      {completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                <CheckCircle2 className="h-5 w-5" />
                <span>Sale Confirmed & Stock Updated</span>
              </div>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 space-y-3 text-xs font-mono">
              <div className="text-center border-b border-dashed border-slate-300 pb-3 space-y-0.5">
                <div className="text-sm font-bold text-slate-900 font-sans">
                  {activeBusiness?.name}
                </div>
                <div className="text-slate-600">{activeStore?.name}</div>
                <div className="text-slate-500">{activeBusiness?.address}</div>
                <div className="text-slate-500">Tel: {activeBusiness?.phone}</div>
              </div>

              <div className="space-y-1 text-slate-700 border-b border-dashed border-slate-300 pb-2">
                <div>Receipt #: <strong>{completedSale.receiptNumber}</strong></div>
                <div>Date: {formatDateTime(completedSale.createdAt, lang)}</div>
                <div>Cashier: {completedSale.cashierName}</div>
                <div>Customer: {completedSale.customerName}</div>
                <div>Payment: {completedSale.paymentMethod.toUpperCase()} ({completedSale.paymentStatus})</div>
              </div>

              <div className="py-1 text-slate-800 leading-relaxed">
                {completedSale.itemsSummary}
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatXaf(completedSale.subtotalXaf, lang)}</span>
                </div>
                {completedSale.discountXaf > 0 && (
                  <div className="flex justify-between">
                    <span>Discount:</span>
                    <span>-{formatXaf(completedSale.discountXaf, lang)}</span>
                  </div>
                )}
                {completedSale.taxXaf > 0 && (
                  <div className="flex justify-between">
                    <span>Tax:</span>
                    <span>{formatXaf(completedSale.taxXaf, lang)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                  <span>TOTAL:</span>
                  <span>{formatXaf(completedSale.totalXaf, lang)}</span>
                </div>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 text-center text-[11px] text-slate-500 font-sans">
                {activeBusiness?.receiptFooter}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                New Sale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift Modal */}
      {showCloseShiftModal && activeShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Close Cashier Shift
            </h3>
            <p className="text-xs text-slate-600">
              Enter the counted physical cash in drawer (FCFA) to close shift for {activeShift.cashierName}.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Counted Closing Cash (FCFA)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={closingCashInput}
                onChange={(e) => setClosingCashInput(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloseShiftModal(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCloseShift}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Confirm Close Shift
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
