import React, { useState } from 'react';
import { Building2, Store as StoreIcon, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useStockBridge } from '../../context/StockBridgeContext';
import { bootstrapBusinessAndStore } from '../../services/stockbridgeEngine';
import type { BusinessType } from '../../types/stockbridge';

interface OnboardingViewProps {
  onComplete: () => void;
  onBackToCatalogue: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  onComplete,
  onBackToCatalogue,
}) => {
  const { userProfile, refreshProfile, showToast } = useStockBridge();

  const [businessName, setBusinessName] = useState('Bamenda Pride Provisions & Superette');
  const [businessType, setBusinessType] = useState<BusinessType>('provision_store');
  const [phone, setPhone] = useState('+237 677 55 82 10');
  const [address, setAddress] = useState('Commercial Avenue, Bamenda II, North-West Region');
  const [storeName, setStoreName] = useState('Main Commercial Ave Branch');
  const [storeCode, setStoreCode] = useState('BMD01');
  const [locality, setLocality] = useState('Bamenda Commercial Avenue');
  const [taxRatePercent, setTaxRatePercent] = useState(0);
  const [receiptFooter, setReceiptFooter] = useState(
    'Thank you for shopping at Bamenda Pride! Please keep your receipt for warranty and return inquiries.'
  );
  const [seedSampleCatalogue, setSeedSampleCatalogue] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    setIsSubmitting(true);
    try {
      const { updatedProfile } = await bootstrapBusinessAndStore({
        user: userProfile,
        businessName,
        businessType,
        phone,
        address,
        storeName,
        storeCode,
        locality,
        taxRatePercent,
        receiptFooter,
        seedSampleCatalogue,
      });
      refreshProfile(updatedProfile);
      showToast(
        'success',
        'Business & Store Initialized',
        `${businessName} (${storeName}) is ready for POS & inventory operations.`
      );
      onComplete();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize business';
      showToast('error', 'Onboarding Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToCatalogue}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Public Catalogue</span>
          </button>
          <span className="text-xs font-mono text-slate-500">
            Currency: XAF (FCFA) · Timezone: Africa/Douala
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="border-b border-slate-200 pb-5">
            <div className="flex items-center gap-2.5 text-blue-800">
              <Building2 className="h-5 w-5" />
              <span className="text-xs font-semibold">Merchant Tenant Onboarding</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Configure Your Business & Primary Store
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Every record in StockBridge is isolated to your business and store with strict inventory ledger tracking.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Retail Category / Business Type *
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  <option value="provision_store">Provision Store & General Groceries</option>
                  <option value="supermarket">Supermarket & Mini-Mart</option>
                  <option value="cosmetics">Cosmetics & Beauty Shop</option>
                  <option value="electronics">Electronics & Mobile Phone Shop</option>
                  <option value="hardware">Hardware & Building Materials</option>
                  <option value="fashion">Fashion & General Merchandise</option>
                  <option value="general">Other Physical Inventory Business</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Telephone *
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Physical Address *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-3">
                <StoreIcon className="h-4 w-4 text-blue-700" />
                <span>Primary Store / Branch Setup</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Store Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Receipt Branch Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeCode}
                    onChange={(e) => setStoreCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono uppercase focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Sales Tax / VAT (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={taxRatePercent}
                    onChange={(e) => setTaxRatePercent(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custom POS Receipt Footer
              </label>
              <input
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 flex items-start gap-3">
              <input
                id="seed-sample"
                type="checkbox"
                checked={seedSampleCatalogue}
                onChange={(e) => setSeedSampleCatalogue(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <label htmlFor="seed-sample" className="text-xs text-slate-700 space-y-1 cursor-pointer">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-700" />
                  <span>Initialize with Bamenda Retail Sample Inventory (Recommended for Pilot)</span>
                </div>
                <p className="text-slate-600">
                  Creates 5 categories, 6 realistic products (Mayor Oil 5L, Royal Umbrella Rice 25kg, Supermont Water Pack, Shea Butter, Oraimo Power Bank, CCC Soap) with initial stock ledger movements, 1 wholesale supplier, and 1 credit customer.
                </p>
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {isSubmitting
                  ? 'Provisioning Store & Inventory Ledger...'
                  : 'Complete Setup & Launch StockBridge'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
