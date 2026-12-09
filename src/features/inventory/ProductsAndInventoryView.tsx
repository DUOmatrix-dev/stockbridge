import React, { useMemo, useState } from 'react';
import {
  Plus,
  ArrowDownToLine,
  SlidersHorizontal,
  History,
  CheckCheck,
  FileSpreadsheet,
  Edit3,
  Download,
  X,
} from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { formatDateTime, formatXaf } from '../../lib/formatting/currency';
import {
  classifyStockStatus,
  hasPermission,
} from '../../lib/validation/securityRulesValidator';
import {
  adjustStockTransaction,
  createProductWithInitialStock,
  receiveStockTransaction,
  reconcileInventoryBalances,
  updateProductDetails,
} from '../../services/stockbridgeEngine';
import type { Product } from '../../types/stockbridge';

export const ProductsAndInventoryView: React.FC = () => {
  const {
    effectiveProfile,
    activeBusiness,
    activeStore,
    businessProducts,
    productPrivateMap,
    categories,
    stockMovements,
    suppliers,
    purchaseOrders,
    lang,
    showToast,
  } = useStockBridge();

  const [subTab, setSubTab] = useState<
    'products' | 'receive' | 'adjust' | 'movements' | 'reconcile' | 'csv'
  >('products');
  const [search, setSearch] = useState('');

  // Create Product Modal state
  const [showNewModal, setShowNewModal] = useState(false);
  const [sku, setSku] = useState('SB-NEW-01');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brand, setBrand] = useState('');
  const [unit, setUnit] = useState('piece');
  const [purchaseCostXaf, setPurchaseCostXaf] = useState(2000);
  const [sellingPriceXaf, setSellingPriceXaf] = useState(2800);
  const [wholesalePriceXaf, setWholesalePriceXaf] = useState(2500);
  const [initialStock, setInitialStock] = useState(25);
  const [reorderThreshold, setReorderThreshold] = useState(5);
  const [batchNumber, setBatchNumber] = useState('BATCH-2026');
  const [expiryDate, setExpiryDate] = useState('2027-12-31');
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Edit Product Modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSellPrice, setEditSellPrice] = useState(0);
  const [editCostPrice, setEditCostPrice] = useState(0);
  const [editReorder, setEditReorder] = useState(5);
  const [editStatus, setEditStatus] = useState<'active' | 'archived'>('active');

  // Receive Stock state
  const [recProductId, setRecProductId] = useState('');
  const [recQty, setRecQty] = useState(20);
  const [recUnitCost, setRecUnitCost] = useState(5000);
  const [recBatch, setRecBatch] = useState('BATCH-DELIV-01');
  const [recExpiry, setRecExpiry] = useState('2027-12-31');
  const [recReason, setRecReason] = useState('Supplier wholesale delivery');
  const [recPoId, setRecPoId] = useState('');
  const [isReceiving, setIsReceiving] = useState(false);

  // Adjust Stock state
  const [adjProductId, setAdjProductId] = useState('');
  const [adjDelta, setAdjDelta] = useState(-1);
  const [adjType, setAdjType] = useState<
    'adjustment' | 'damage' | 'expiry' | 'transfer_out' | 'transfer_in'
  >('adjustment');
  const [adjReason, setAdjReason] = useState('Physical stock count correction');
  const [isAdjusting, setIsAdjusting] = useState(false);

  // CSV Bulk Import state
  const [csvText, setCsvText] = useState(
    'sku,name,category,brand,unit,purchaseCostXaf,sellingPriceXaf,initialStock,reorderThreshold\nSB-MILK-400G,Nido Fortified Milk Powder 400g,Food & Groceries,Nestle,tin,2600,3200,30,8\nSB-SUGAR-1KG,SOSUCAM Refined Sugar Cubes 1kg,Food & Groceries,SOSUCAM,box,950,1200,45,10'
  );
  const [importSummary, setImportSummary] = useState<{
    created: number;
    rejected: Array<{ row: number; reason: string }>;
  } | null>(null);
  const [isImportingCsv, setIsImportingCsv] = useState(false);

  const canManageProducts = effectiveProfile
    ? hasPermission(effectiveProfile.role, 'products:manage')
    : false;

  const filteredProducts = useMemo(() => {
    return businessProducts.filter((p) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [businessProducts, search]);

  const reconciliationRows = useMemo(() => {
    return reconcileInventoryBalances(businessProducts, stockMovements);
  }, [businessProducts, stockMovements]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !activeBusiness || !activeStore) return;

    const chosenCat =
      categories.find((c) => c.id === categoryId) || categories[0];

    setIsSavingProduct(true);
    try {
      await createProductWithInitialStock({
        user: effectiveProfile,
        business: activeBusiness,
        store: activeStore,
        sku,
        barcode,
        name,
        description,
        categoryId: chosenCat?.id || 'cat_general',
        categoryName: chosenCat?.name || 'Food & Groceries',
        brand,
        unit,
        purchaseCostXaf,
        sellingPriceXaf,
        wholesalePriceXaf,
        initialStock,
        reorderThreshold,
        batchNumber,
        expiryDate,
        supplierId: suppliers[0]?.id || '',
        internalNotes: 'Created via Product Management',
      });
      setShowNewModal(false);
      setName('');
      setSku(`SB-${Math.floor(100 + Math.random() * 900)}`);
      showToast('success', 'Product & Initial Ledger Created', `${name} added to inventory.`);
    } catch (err) {
      showToast('error', 'Product Creation Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const openEditModal = (product: Product) => {
    const priv = productPrivateMap[product.id];
    setEditingProduct(product);
    setEditName(product.name);
    setEditDesc(product.description);
    setEditSellPrice(product.sellingPriceXaf);
    setEditCostPrice(priv ? priv.purchaseCostXaf : 0);
    setEditReorder(product.reorderThreshold);
    setEditStatus(product.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile || !editingProduct) return;
    try {
      await updateProductDetails({
        user: effectiveProfile,
        product: editingProduct,
        name: editName,
        description: editDesc,
        sellingPriceXaf: editSellPrice,
        purchaseCostXaf: editCostPrice,
        reorderThreshold: editReorder,
        status: editStatus,
      });
      setEditingProduct(null);
      showToast('success', 'Product Metadata Updated', 'Inventory quantities were preserved.');
    } catch (err) {
      showToast('error', 'Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReceiveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile) return;
    const targetId = recProductId || businessProducts[0]?.id;
    if (!targetId) {
      showToast('error', 'Select a Product', 'Please select a product to receive stock.');
      return;
    }
    setIsReceiving(true);
    try {
      const res = await receiveStockTransaction({
        user: effectiveProfile,
        productId: targetId,
        quantityReceived: recQty,
        unitCostXaf: recUnitCost,
        batchNumber: recBatch,
        expiryDate: recExpiry,
        reason: recReason,
        purchaseOrderId: recPoId || undefined,
      });
      showToast(
        'success',
        'Stock Received Atomically',
        `New stock balance: ${res.newStock} · Weighted cost: ${formatXaf(res.newWeightedCostXaf, lang)}`
      );
    } catch (err) {
      showToast('error', 'Receive Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setIsReceiving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProfile) return;
    const targetId = adjProductId || businessProducts[0]?.id;
    if (!targetId) return;

    setIsAdjusting(true);
    try {
      const res = await adjustStockTransaction({
        user: effectiveProfile,
        productId: targetId,
        quantityDelta: adjDelta,
        movementType: adjType,
        reason: adjReason,
      });
      showToast('success', 'Inventory Adjusted', `Updated stock balance: ${res.newStock}`);
    } catch (err) {
      showToast('error', 'Adjustment Rejected', err instanceof Error ? err.message : 'Error');
    } finally {
      setIsAdjusting(false);
    }
  };

  const handleCsvImport = async () => {
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    setIsImportingCsv(true);
    let created = 0;
    const rejected: Array<{ row: number; reason: string }> = [];

    try {
      const lines = csvText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        showToast('error', 'Invalid CSV', 'Provide header row and at least 1 data row.');
        return;
      }

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        if (cols.length < 9) {
          rejected.push({ row: i + 1, reason: 'Expected 9 columns' });
          continue;
        }
        const [
          rowSku,
          rowName,
          rowCat,
          rowBrand,
          rowUnit,
          rowCost,
          rowPrice,
          rowStock,
          rowReorder,
        ] = cols;

        try {
          await createProductWithInitialStock({
            user: effectiveProfile,
            business: activeBusiness,
            store: activeStore,
            sku: rowSku,
            barcode: '',
            name: rowName,
            description: `${rowName} (${rowBrand})`,
            categoryId: categories[0]?.id || 'cat_general',
            categoryName: rowCat || 'Food & Groceries',
            brand: rowBrand || 'Generic',
            unit: rowUnit || 'piece',
            purchaseCostXaf: Number(rowCost),
            sellingPriceXaf: Number(rowPrice),
            wholesalePriceXaf: Number(rowPrice),
            initialStock: Number(rowStock),
            reorderThreshold: Number(rowReorder),
            batchNumber: 'BATCH-CSV',
            expiryDate: '',
            supplierId: '',
            internalNotes: 'Imported via validated CSV',
          });
          created++;
        } catch (err) {
          rejected.push({
            row: i + 1,
            reason: err instanceof Error ? err.message : 'Validation error',
          });
        }
      }

      setImportSummary({ created, rejected });
      showToast('info', 'CSV Import Processed', `Imported ${created} product(s), rejected ${rejected.length}.`);
    } finally {
      setIsImportingCsv(false);
    }
  };

  const handleExportProductsCsv = () => {
    const header = 'sku,name,category,brand,unit,sellingPriceXaf,stockOnHand,reservedStock,status\n';
    const rows = businessProducts
      .map(
        (p) =>
          `"${p.sku}","${p.name}","${p.categoryName}","${p.brand}","${p.unit}",${p.sellingPriceXaf},${p.stockOnHand},${p.reservedStock},${p.status}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockbridge_inventory_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'products' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Products ({businessProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('receive')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'receive' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            <span>Receive Stock</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('adjust')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'adjust' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Adjust / Transfer</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('movements')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'movements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Movement Ledger ({stockMovements.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reconcile')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'reconcile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Reconciliation</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('csv')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              subTab === 'csv' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV Import / Export</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportProductsCsv}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          {canManageProducts && (
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab 1: Products Table */}
      {subTab === 'products' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by SKU, name, or category..."
              className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
            />
            <span className="text-xs text-slate-500">
              Inventory quantities can only be changed via Receive, Adjust, or POS transactions.
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">SKU & Product</th>
                  <th className="py-3 px-4">Category · Unit</th>
                  {canManageProducts && <th className="py-3 px-4 text-right">Purchase Cost</th>}
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">Stock on Hand</th>
                  <th className="py-3 px-4">Status</th>
                  {canManageProducts && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const priv = productPrivateMap[p.id];
                  const status = classifyStockStatus({
                    stockOnHand: p.stockOnHand,
                    reservedStock: p.reservedStock,
                    reorderThreshold: p.reorderThreshold,
                    status: p.status,
                  });
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {p.sku} {p.batchNumber ? `· ${p.batchNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {p.categoryName} · {p.unit}
                      </td>
                      {canManageProducts && (
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {priv ? formatXaf(priv.purchaseCostXaf, lang) : '—'}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatXaf(p.sellingPriceXaf, lang)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {p.stockOnHand} {p.unit}
                      </td>
                      <td className="py-3 px-4">
                        {status === 'out_of_stock' ? (
                          <span className="text-red-700 font-semibold">Out of Stock</span>
                        ) : status === 'low_stock' ? (
                          <span className="text-amber-700 font-semibold">
                            Low Stock (≤{p.reorderThreshold})
                          </span>
                        ) : status === 'unavailable' ? (
                          <span className="text-slate-400">Archived</span>
                        ) : (
                          <span className="text-emerald-700 font-medium">In Stock</span>
                        )}
                      </td>
                      {canManageProducts && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Receive Stock */}
      {subTab === 'receive' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Receive Stock & Update Weighted-Average Cost
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Atomically increases stock balance, updates weighted-average purchase cost, and appends an immutable `receive` movement to the stock ledger.
            </p>
          </div>

          <form onSubmit={handleReceiveStock} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product *
                </label>
                <select
                  value={recProductId || businessProducts[0]?.id || ''}
                  onChange={(e) => setRecProductId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {businessProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (Current: {p.stockOnHand} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Link to Open Purchase Order (Optional)
                </label>
                <select
                  value={recPoId}
                  onChange={(e) => setRecPoId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Direct Supplier Delivery (No PO)</option>
                  {purchaseOrders
                    .filter((po) => po.status !== 'received' && po.status !== 'cancelled')
                    .map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.poNumber} — {po.productName} ({po.receivedQty}/{po.orderedQty})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Quantity Received *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={recQty}
                  onChange={(e) => setRecQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier Unit Purchase Cost (FCFA) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={recUnitCost}
                  onChange={(e) => setRecUnitCost(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Batch Number
                </label>
                <input
                  type="text"
                  value={recBatch}
                  onChange={(e) => setRecBatch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Expiry Date
                </label>
                <input
                  type="date"
                  value={recExpiry}
                  onChange={(e) => setRecExpiry(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Delivery Note / Supplier Invoice Reference *
              </label>
              <input
                type="text"
                required
                value={recReason}
                onChange={(e) => setRecReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={isReceiving || businessProducts.length === 0}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isReceiving ? 'Recording Goods Receipt...' : 'Confirm Goods Received'}
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Stock Adjustments / Damage / Expiry */}
      {subTab === 'adjust' && (
        <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Authorized Stock Adjustment, Damage & Transfer
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Every adjustment enforces non-negative stock invariants and creates a permanent audit trail.
            </p>
          </div>

          <form onSubmit={handleAdjustStock} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product *
                </label>
                <select
                  value={adjProductId || businessProducts[0]?.id || ''}
                  onChange={(e) => setAdjProductId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {businessProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (Stock: {p.stockOnHand} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Movement Classification *
                </label>
                <select
                  value={adjType}
                  onChange={(e) =>
                    setAdjType(
                      e.target.value as
                        | 'adjustment'
                        | 'damage'
                        | 'expiry'
                        | 'transfer_out'
                        | 'transfer_in'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="adjustment">Physical Stock Count Adjustment (+/-)</option>
                  <option value="damage">Damaged Goods Write-Off (-)</option>
                  <option value="expiry">Expired Batch Write-Off (-)</option>
                  <option value="transfer_out">Branch Transfer Out (-)</option>
                  <option value="transfer_in">Branch Transfer In (+)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Quantity Change (Use negative e.g. -2 for deduction) *
                </label>
                <input
                  type="number"
                  required
                  value={adjDelta}
                  onChange={(e) => setAdjDelta(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mandatory Audit Reason *
                </label>
                <input
                  type="text"
                  required
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isAdjusting || businessProducts.length === 0}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isAdjusting ? 'Recording Movement...' : 'Execute Stock Adjustment'}
            </button>
          </form>
        </div>
      )}

      {/* Tab 4: Immutable Stock Movement Ledger */}
      {subTab === 'movements' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Immutable Stock Movement Ledger
            </h3>
            <span className="text-xs text-slate-500">
              Append-only ledger enforced by Firestore security rules (`allow update, delete: if false`)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Product & SKU</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Change</th>
                  <th className="py-3 px-4 text-right">Before → After</th>
                  <th className="py-3 px-4">Reference & Reason</th>
                  <th className="py-3 px-4">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTime(m.createdAt, lang)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{m.productName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{m.sku}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">
                      {m.movementType}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                        m.quantityDelta > 0
                          ? 'text-emerald-700'
                          : m.quantityDelta < 0
                            ? 'text-red-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {m.quantityBefore} → <strong className="text-slate-900">{m.quantityAfter}</strong>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      <span className="font-mono text-slate-800">{m.referenceId}</span> · {m.reason}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{m.actorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Ledger Reconciliation */}
      {subTab === 'reconcile' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Inventory Balance vs. Movement Ledger Reconciliation
              </h3>
              <p className="text-xs text-slate-500">
                Verifies that every product's authoritative `stockOnHand` equals the exact sum of all recorded `StockMovement` deltas.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">SKU & Product</th>
                  <th className="py-3 px-4 text-right">Sum of Ledger Movements</th>
                  <th className="py-3 px-4 text-right">Current Stock Balance</th>
                  <th className="py-3 px-4 text-right">Discrepancy</th>
                  <th className="py-3 px-4">Audit Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconciliationRows.map((row) => (
                  <tr key={row.product.id}>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <span className="font-mono text-slate-500 mr-2">{row.product.sku}</span>
                      {row.product.name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.ledgerSum} {row.product.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                      {row.currentBalance} {row.product.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {row.discrepancy}
                    </td>
                    <td className="py-3 px-4">
                      {row.discrepancy === 0 ? (
                        <span className="text-emerald-700 font-semibold">
                          Verified In-Sync
                        </span>
                      ) : (
                        <span className="text-red-700 font-semibold">
                          Discrepancy Detected ({row.discrepancy})
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 6: CSV Bulk Import */}
      {subTab === 'csv' && (
        <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            Validated CSV Bulk Product Import
          </h3>
          <p className="text-xs text-slate-600">
            Paste CSV rows with columns: <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">sku,name,category,brand,unit,purchaseCostXaf,sellingPriceXaf,initialStock,reorderThreshold</code>. Duplicate SKUs or negative values are automatically rejected with row-level reporting.
          </p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 text-xs font-mono focus:border-blue-700 focus:outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isImportingCsv || !canManageProducts}
              onClick={handleCsvImport}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isImportingCsv ? 'Validating & Importing...' : 'Validate & Import CSV Rows'}
            </button>
          </div>

          {importSummary && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
              <div className="font-semibold text-slate-900">
                Import Summary: {importSummary.created} succeeded · {importSummary.rejected.length} rejected
              </div>
              {importSummary.rejected.map((r, idx) => (
                <div key={idx} className="text-red-700 font-mono">
                  Row {r.row}: {r.reason}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Product Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Register New Product & Initial Stock
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SKU *</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Barcode (Optional)</label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Mayor Vegetable Oil 1L"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Mayor"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Purchase Cost (FCFA) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={purchaseCostXaf}
                    onChange={(e) => setPurchaseCostXaf(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selling Price (FCFA) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={sellingPriceXaf}
                    onChange={(e) => setSellingPriceXaf(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial Stock Quantity *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={initialStock}
                    onChange={(e) => setInitialStock(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit of Measure</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="piece, bottle, bag, kg"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Low-Stock Reorder Threshold</label>
                  <input
                    type="number"
                    min="0"
                    value={reorderThreshold}
                    onChange={(e) => setReorderThreshold(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="rounded-lg bg-slate-900 px-5 py-2 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {isSavingProduct ? 'Creating...' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Metadata Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Edit Product ({editingProduct.sku})
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Purchase Cost (FCFA)</label>
                  <input
                    type="number"
                    min="0"
                    value={editCostPrice}
                    onChange={(e) => setEditCostPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selling Price (FCFA)</label>
                  <input
                    type="number"
                    min="0"
                    value={editSellPrice}
                    onChange={(e) => setEditSellPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reorder Threshold</label>
                  <input
                    type="number"
                    min="0"
                    value={editReorder}
                    onChange={(e) => setEditReorder(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Catalogue Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'archived')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="active">Active (Visible)</option>
                    <option value="archived">Archived (Discontinued)</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
