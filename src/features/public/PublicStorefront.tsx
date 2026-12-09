import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  PackageSearch,
  ArrowRight,
  Store as StoreIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { formatDateTime, formatXaf } from '../../lib/formatting/currency';
import { classifyStockStatus } from '../../lib/validation/securityRulesValidator';
import { t } from '../../locales/translations';
import { submitCustomerOrderTransaction } from '../../services/stockbridgeEngine';
import { ProductVisual } from '../../components/ui/ProductVisual';
import { PWAInstallButton } from '../../components/pwa/PWAInstallButton';
import type { CustomerOrder, Product } from '../../types/stockbridge';

interface PublicStorefrontProps {
  onOpenBusinessWorkspace: () => void;
}

export const PublicStorefront: React.FC<PublicStorefrontProps> = ({
  onOpenBusinessWorkspace,
}) => {
  const {
    publicProducts,
    categories,
    customerCart,
    addToCustomerCart,
    updateCustomerCartQty,
    clearCustomerCart,
    firebaseUser,
    signInWithGoogle,
    orders,
    lang,
    setLang,
    showToast,
  } = useStockBridge();

  const [activeTab, setActiveTab] = useState<'catalogue' | 'categories' | 'track'>('catalogue');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Checkout form state
  const [customerName, setCustomerName] = useState(firebaseUser?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('+237 6');
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('Commercial Avenue, Bamenda');
  const [orderNotes, setOrderNotes] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<CustomerOrder | null>(null);
  const [trackOrderNumber, setTrackOrderNumber] = useState('');

  const uniqueCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.name, c.name);
    }
    for (const p of publicProducts) {
      if (p.categoryName) map.set(p.categoryName, p.categoryName);
    }
    return Array.from(map.values());
  }, [categories, publicProducts]);

  const filteredProducts = useMemo(() => {
    return publicProducts
      .filter((p) => {
        if (selectedCategory !== 'all' && p.categoryName !== selectedCategory) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q) ||
            p.categoryName.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.sellingPriceXaf - b.sellingPriceXaf;
        if (sortBy === 'price_desc') return b.sellingPriceXaf - a.sellingPriceXaf;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [publicProducts, selectedCategory, searchQuery, sortBy]);

  const cartSubtotalXaf = useMemo(() => {
    return customerCart.reduce(
      (sum, item) => sum + Math.round(item.product.sellingPriceXaf * item.quantity),
      0
    );
  }, [customerCart]);

  const totalCartItems = useMemo(() => {
    return customerCart.reduce((sum, item) => sum + item.quantity, 0);
  }, [customerCart]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      showToast('info', 'Sign In Required', 'Please sign in with Google to place and track your order.');
      await signInWithGoogle();
      return;
    }
    if (customerName.trim().length < 2 || customerPhone.trim().length < 6) {
      showToast('error', 'Missing Contact Details', 'Please enter your name and telephone number.');
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const created = await submitCustomerOrderTransaction({
        customerUid: firebaseUser.uid,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryMethod,
        deliveryAddress: deliveryAddress.trim(),
        notes: orderNotes.trim(),
        items: customerCart,
      });
      setConfirmedOrder(created);
      clearCustomerCart();
      showToast(
        'success',
        `Order ${created.orderNumber} Submitted`,
        'Stock availability was verified. Your order is awaiting merchant confirmation.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not submit order.';
      showToast('error', 'Order Submission Failed', msg);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const renderStockLabel = (product: Product) => {
    const status = classifyStockStatus({
      stockOnHand: product.stockOnHand,
      reservedStock: product.reservedStock,
      reorderThreshold: product.reorderThreshold,
      status: product.status,
    });
    const available = Math.max(0, product.stockOnHand - product.reservedStock);

    if (status === 'out_of_stock') {
      return <span className="text-red-700 font-medium">{t(lang, 'outOfStock')}</span>;
    }
    if (status === 'low_stock') {
      return (
        <span className="text-amber-700 font-medium">
          {t(lang, 'lowStock')} ({available} {product.unit})
        </span>
      );
    }
    return (
      <span className="text-emerald-700 font-medium">
        {t(lang, 'inStock')} ({available} {product.unit})
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 py-4">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('catalogue');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          StockBridge
        </a>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('catalogue')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'catalogue' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            {t(lang, 'navCatalogue')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'categories' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            {t(lang, 'navCategories')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'track' ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700' : ''
            }`}
          >
            {t(lang, 'navTrackOrder')}
          </button>
          <button
            type="button"
            onClick={onOpenBusinessWorkspace}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            {t(lang, 'navBusinessPortal')}
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums"
          >
            Order Bag ({totalCartItems})
          </button>
        </div>
      </header>

      {/* Storefront Hero Section (Section 1 of 3) */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-10 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Bamenda Retail & Provision Network</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Inventory Verification</span>
                  <span aria-hidden="true">·</span>
                  <span>Currency: XAF (FCFA)</span>
                </div>
                <h1
                  className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900"
                  style={{ textWrap: 'balance' }}
                >
                  {t(lang, 'brandTagline')}
                </h1>
                <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
                  Browse verified stock availability across provision stores, supermarkets, electronics, and cosmetics dealers. Place pickup or delivery orders with real-time stock reservation or open the merchant POS workspace.
                </p>
              </div>

              {/* Workspace & Language Controls placed in Hero toolbar per Top Bar Contract */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onOpenBusinessWorkspace}
                  className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <StoreIcon className="h-4 w-4" />
                  <span>Open Merchant POS & Inventory</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('fr')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'fr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Français
                  </button>
                </div>

                <PWAInstallButton />
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full rounded-xl border border-slate-200 bg-slate-900 p-6 text-white flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs text-amber-400 font-medium">
                    Verified Storefront Guarantees
                  </div>
                  <h2 className="text-xl font-semibold text-white">
                    Authoritative Stock & Fair Pricing
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Every quantity shown in the public catalogue is synchronized directly from the store's transactional inventory ledger.
                  </p>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
                  <div>
                    <div className="text-xs text-slate-400">Published Products</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-white">
                      {publicProducts.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Active Categories</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-400">
                      {uniqueCategories.length}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Navigation Bar */}
      <div className="flex md:hidden items-center justify-around border-b border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('catalogue')}
          className={activeTab === 'catalogue' ? 'text-blue-700' : 'text-slate-600'}
        >
          Catalogue
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={activeTab === 'categories' ? 'text-blue-700' : 'text-slate-600'}
        >
          Categories
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('track')}
          className={activeTab === 'track' ? 'text-blue-700' : 'text-slate-600'}
        >
          Track Order
        </button>
        <button
          type="button"
          onClick={onOpenBusinessWorkspace}
          className="text-slate-900 underline"
        >
          Merchant POS
        </button>
      </div>

      {/* Main Content Area (Section 2 of 3) */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
        {activeTab === 'track' ? (
          <div className="mx-auto max-w-2xl space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Customer Order Tracking
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Enter your Order Reference (e.g. ORD-123456) or sign in to view your live order and fulfilment status.
              </p>
              <div className="mt-4 flex gap-3">
                <input
                  type="text"
                  value={trackOrderNumber}
                  onChange={(e) => setTrackOrderNumber(e.target.value)}
                  placeholder="Enter Order Reference (e.g. ORD-...)"
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none font-mono"
                />
              </div>

              {confirmedOrder && (
                <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>Latest Submitted Order: {confirmedOrder.orderNumber}</span>
                  </div>
                  <div className="text-xs text-slate-600">
                    <span>Order Status: {confirmedOrder.orderStatus}</span>
                    <span className="mx-2">·</span>
                    <span>Payment: {confirmedOrder.paymentStatus}</span>
                    <span className="mx-2">·</span>
                    <span>Fulfilment: {confirmedOrder.fulfilmentStatus}</span>
                  </div>
                  <p className="text-xs font-mono text-slate-700">{confirmedOrder.itemsSummary}</p>
                  <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    Total: {formatXaf(confirmedOrder.totalXaf, lang)}
                  </div>
                </div>
              )}

              <div className="mt-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent Orders in Current Session
                </h3>
                {orders.filter((o) =>
                  trackOrderNumber.trim()
                    ? o.orderNumber.toLowerCase().includes(trackOrderNumber.trim().toLowerCase())
                    : true
                ).length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    No matching orders found. Place an order from the catalogue or sign in to view your history.
                  </p>
                ) : (
                  orders
                    .filter((o) =>
                      trackOrderNumber.trim()
                        ? o.orderNumber.toLowerCase().includes(trackOrderNumber.trim().toLowerCase())
                        : true
                    )
                    .map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-sm font-semibold font-mono text-slate-900">
                            {ord.orderNumber}
                          </div>
                          <div className="text-xs text-slate-500">
                            <span>{ord.customerName}</span>
                            <span className="mx-1.5">·</span>
                            <span>{ord.deliveryMethod}</span>
                            <span className="mx-1.5">·</span>
                            <span>{formatDateTime(ord.createdAt, lang)}</span>
                          </div>
                          <div className="text-xs text-slate-700">{ord.itemsSummary}</div>
                        </div>
                        <div className="text-right space-y-1 shrink-0">
                          <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                            {formatXaf(ord.totalXaf, lang)}
                          </div>
                          <div className="text-xs text-slate-600">
                            Status: <strong className="text-slate-900">{ord.orderStatus}</strong> ·{' '}
                            <span>{ord.paymentStatus}</span>
                          </div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Search, Interactive Category Filter Controls, and Sorting */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by product name, brand, or SKU..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Interactive Segmented Category Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/75 p-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Categories
                  </button>
                  {uniqueCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === cat
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Sort products"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc')
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
                >
                  <option value="newest">Sort: Featured & Recent</option>
                  <option value="price_asc">Price: Low to High (FCFA)</option>
                  <option value="price_desc">Price: High to Low (FCFA)</option>
                </select>
              </div>
            </div>

            {/* Product Grid (3-column desktop, 2-column tablet) */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-4">
                <PackageSearch className="mx-auto h-10 w-10 text-slate-400" />
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-slate-900">
                    No Products Published Yet
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    {publicProducts.length === 0
                      ? 'Open the Merchant POS & Inventory Workspace to initialize your Bamenda store with sample products or add your first inventory items.'
                      : 'No products matched your current search or category filter.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onOpenBusinessWorkspace}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <span>Setup Store & Add Products</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((product) => {
                  const available = Math.max(0, product.stockOnHand - product.reservedStock);
                  const isOutOfStock = available <= 0;

                  return (
                    <div
                      key={product.id}
                      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="w-full text-left block focus:outline-none"
                        >
                          <ProductVisual
                            categoryName={product.categoryName}
                            sku={product.sku}
                            name={product.name}
                            className="h-44 w-full"
                          />
                        </button>

                        <div className="p-5 space-y-2">
                          {/* Zero-Pill Metadata Discipline: Clean unboxed inline text with · separators */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>{product.categoryName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{product.brand}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{product.sku}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className="text-left block"
                          >
                            <h3 className="text-base font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                              {product.name}
                            </h3>
                          </button>

                          <p className="text-xs text-slate-600 line-clamp-2">
                            {product.description}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                            {formatXaf(product.sellingPriceXaf, lang)}
                          </div>
                          <div className="text-xs mt-0.5">
                            {renderStockLabel(product)}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => addToCustomerCart(product, 1)}
                          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0"
                        >
                          {isOutOfStock ? t(lang, 'outOfStock') : t(lang, 'addToCart')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Product Detail Contiguous Purchase Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xl">
            <div className="grid grid-cols-1 md:grid-cols-2">
              <ProductVisual
                categoryName={selectedProduct.categoryName}
                sku={selectedProduct.sku}
                name={selectedProduct.name}
                className="h-64 md:h-full w-full"
              />
              <div className="p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-slate-500">
                      <span>{selectedProduct.categoryName}</span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono">{selectedProduct.sku}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <h3 className="text-xl font-bold text-slate-900">
                    {selectedProduct.name}
                  </h3>

                  <div className="text-2xl font-bold font-mono tabular-nums text-blue-800">
                    {formatXaf(selectedProduct.sellingPriceXaf, lang)}
                  </div>

                  <div className="text-xs text-slate-600">
                    {renderStockLabel(selectedProduct)} · Sold by{' '}
                    <strong className="text-slate-900">{selectedProduct.businessName}</strong> ({selectedProduct.storeName})
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                    {selectedProduct.description}
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-4">
                  <button
                    type="button"
                    disabled={selectedProduct.stockOnHand - selectedProduct.reservedStock <= 0}
                    onClick={() => {
                      addToCustomerCart(selectedProduct, 1);
                      setSelectedProduct(null);
                      setIsCartOpen(true);
                    }}
                    className="flex-1 rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                  >
                    Add to Order & Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Order Cart & Checkout Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between border-l border-slate-200 p-6 overflow-y-auto">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-blue-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Customer Order Bag ({totalCartItems})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {customerCart.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700">
                    Your order bag is empty.
                  </p>
                  <p className="text-xs text-slate-500">
                    Add items from the catalogue to place a pickup or delivery order.
                  </p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-slate-100">
                    {customerCart.map((item) => (
                      <div key={item.product.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {item.product.name}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500">
                            {formatXaf(item.product.sellingPriceXaf, lang)} / {item.product.unit}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateCustomerCartQty(item.product.id, item.quantity - 1)
                            }
                            className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-7 text-center text-xs font-mono font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCustomerCart(item.product, 1)}
                            className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCustomerCartQty(item.product.id, 0)}
                            className="ml-1 rounded p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleCheckoutSubmit} className="space-y-4 border-t border-slate-200 pt-4">
                    <div className="flex items-center justify-between text-base font-bold text-slate-900">
                      <span>Order Total</span>
                      <span className="font-mono tabular-nums">
                        {formatXaf(cartSubtotalXaf, lang)}
                      </span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="e.g. Ndifor Emmanuel"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Telephone (MTN / Orange Cameroon)
                        </label>
                        <input
                          type="text"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+237 677 00 00 00"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Fulfilment Option
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setDeliveryMethod('pickup')}
                            className={`rounded-lg border py-2 text-xs font-semibold ${
                              deliveryMethod === 'pickup'
                                ? 'border-blue-700 bg-blue-50 text-blue-900'
                                : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            Store Pickup
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryMethod('delivery')}
                            className={`rounded-lg border py-2 text-xs font-semibold ${
                              deliveryMethod === 'delivery'
                                ? 'border-blue-700 bg-blue-50 text-blue-900'
                                : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            Local Delivery
                          </button>
                        </div>
                      </div>

                      {deliveryMethod === 'delivery' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Delivery Quarter / Locality (Bamenda)
                          </label>
                          <input
                            type="text"
                            required
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="e.g. Nkwen Mile 3, Opposite Total"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Order Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                          placeholder="Preferred pickup time or landmarks"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingOrder}
                      className="w-full rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {isSubmittingOrder
                        ? 'Validating Stock & Submitting...'
                        : firebaseUser
                          ? 'Submit Order for Confirmation'
                          : 'Sign In & Submit Order'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer (Section 3 of 3) */}
      <footer className="border-t border-slate-200 bg-white px-6 py-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-700" />
            <span className="font-semibold text-slate-900">StockBridge</span>
            <span>·</span>
            <span>Retail Inventory, Point of Sale & Catalogue Platform</span>
            <span>·</span>
            <span>Bamenda, Cameroon (Africa/Douala)</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenBusinessWorkspace}
              className="hover:text-slate-900 underline"
            >
              Merchant Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
