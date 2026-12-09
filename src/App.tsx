import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Receipt,
  FileBarChart2,
  ShieldCheck,
  Bell,
  Globe,
  LogOut,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  Lock,
  Menu,
} from 'lucide-react';
import {
  StockBridgeProvider,
  useStockBridge,
} from './context/StockBridgeContext';
import { PublicStorefront } from './features/public/PublicStorefront';
import { OnboardingView } from './features/onboarding/OnboardingView';
import { PointOfSaleView } from './features/pos/PointOfSaleView';
import { ProductsAndInventoryView } from './features/inventory/ProductsAndInventoryView';
import { SalesOrdersCreditView } from './features/operations/SalesOrdersCreditView';
import { DashboardAndReportsView } from './features/reports/DashboardAndReportsView';
import { PWAInstallButton } from './components/pwa/PWAInstallButton';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { t } from './locales/translations';
import type { UserRole } from './types/stockbridge';

type WorkspaceSection =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'operations'
  | 'reports'
  | 'audit'
  | 'platform';

const StockBridgeShell: React.FC = () => {
  const {
    firebaseUser,
    userProfile,
    effectiveProfile,
    roleOverride,
    setRoleOverride,
    authReady,
    activeBusiness,
    activeStore,
    notifications,
    markNotificationRead,
    offlineQueue,
    syncOfflineQueue,
    isSyncingOffline,
    lang,
    setLang,
    signInWithGoogle,
    signOut,
    toasts,
    dismissToast,
  } = useStockBridge();

  const [viewMode, setViewMode] = useState<'public' | 'workspace'>('public');
  const [activeSection, setActiveSection] =
    useState<WorkspaceSection>('dashboard');
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadNotifs = notifications.filter((n) => !n.read);
  const pendingOfflineCount = offlineQueue.filter(
    (q) => q.syncStatus === 'pending'
  ).length;

  const renderToastOverlay = () => (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg text-xs"
        >
          <div className="flex items-start gap-2.5">
            {toast.type === 'success' && (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            )}
            {toast.type === 'info' && (
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-semibold text-slate-900">{toast.title}</div>
              {toast.message && (
                <div className="text-slate-600 mt-0.5">{toast.message}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );

  if (viewMode === 'public') {
    return (
      <>
        {renderToastOverlay()}
        <PublicStorefront
          onOpenBusinessWorkspace={() => setViewMode('workspace')}
        />
        <OfflineIndicator
          pendingCount={pendingOfflineCount}
          onSyncNow={syncOfflineQueue}
          isSyncing={isSyncingOffline}
        />
      </>
    );
  }

  // Workspace Mode: Check Auth
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Initializing StockBridge Security & Ledger...
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        {renderToastOverlay()}
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                StockBridge Merchant Portal
              </h1>
              <p className="text-xs text-slate-600">
                Sign in with your verified Google account to access POS checkout, inventory ledger, and business reporting.
              </p>
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full rounded-lg bg-slate-900 py-2.5 px-4 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
            >
              {t(lang, 'signInGoogle')}
            </button>

            <div className="border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={() => setViewMode('public')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                ← Return to Public Customer Catalogue
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // If Authenticated but no Business configured yet -> Onboarding
  if (!activeBusiness || !activeStore) {
    return (
      <>
        {renderToastOverlay()}
        <OnboardingView
          onComplete={() => setActiveSection('dashboard')}
          onBackToCatalogue={() => setViewMode('public')}
        />
      </>
    );
  }

  const navItems: Array<{
    id: WorkspaceSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t(lang, 'navDashboard'), icon: LayoutDashboard },
    { id: 'pos', label: t(lang, 'navPos'), icon: ShoppingCart },
    { id: 'inventory', label: t(lang, 'navInventory'), icon: Package },
    { id: 'operations', label: 'Sales, Orders & Credit', icon: Receipt },
    { id: 'reports', label: t(lang, 'navReports'), icon: FileBarChart2 },
    { id: 'audit', label: t(lang, 'navAudit'), icon: ShieldCheck },
    { id: 'platform', label: t(lang, 'navPlatform'), icon: Globe },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {renderToastOverlay()}

      {/* Sidebar Navigation (260px Desktop) */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-200 z-30 no-print`}
      >
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800">
          <span className="text-base font-bold tracking-tight text-white">
            StockBridge
          </span>
          <span className="text-[11px] font-mono text-amber-400">
            {activeStore.code}
          </span>
        </div>

        <div className="px-5 py-3 border-b border-slate-800/80 text-xs">
          <div className="font-semibold text-white truncate">
            {activeBusiness.name}
          </div>
          <div className="text-slate-400 truncate">{activeStore.name}</div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
          {/* Role Simulator for RBAC Testing */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Test RBAC Role View:
            </label>
            <select
              value={roleOverride || userProfile.role}
              onChange={(e) => setRoleOverride(e.target.value as UserRole)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-white focus:outline-none"
            >
              <option value="owner">Business Owner (Full Access)</option>
              <option value="manager">Store Manager</option>
              <option value="cashier">Cashier (POS Only)</option>
              <option value="inventory_clerk">Inventory Clerk (Stock Only)</option>
              <option value="platform_admin">Platform Super Admin</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setViewMode('public')}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <ExternalLink className="h-3.5 w-3.5 text-amber-400" />
            <span>View Public Catalogue</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs text-slate-400 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t(lang, 'signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Workspace Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                {activeBusiness.name}
              </span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-slate-900 capitalize">
                {activeSection}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-700 hover:bg-slate-50"
            >
              {lang.toUpperCase()}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs.length > 0 && (
                  <span className="ml-1 font-mono text-[11px] font-bold text-amber-700">
                    ({unreadNotifs.length})
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-slate-900">
                      Notifications ({unreadNotifs.length} unread)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {notifications.length === 0 ? (
                      <div className="py-4 text-center text-slate-500">
                        No alerts yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markNotificationRead(n.id)}
                          className={`py-2.5 cursor-pointer ${
                            n.read ? 'opacity-60' : 'font-medium text-slate-900'
                          }`}
                        >
                          <div className="font-semibold text-slate-900">
                            {n.title}
                          </div>
                          <div className="text-slate-600 mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:block text-right text-xs">
              <div className="font-semibold text-slate-900">
                {effectiveProfile?.displayName}
              </div>
              <div className="text-[11px] font-mono text-slate-500 uppercase">
                {effectiveProfile?.role}
              </div>
            </div>
          </div>
        </header>

        {/* Active Section Body */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeSection === 'pos' && <PointOfSaleView />}
          {activeSection === 'inventory' && <ProductsAndInventoryView />}
          {activeSection === 'operations' && <SalesOrdersCreditView />}
          {(activeSection === 'dashboard' ||
            activeSection === 'reports' ||
            activeSection === 'audit' ||
            activeSection === 'platform') && (
            <DashboardAndReportsView
              mode={activeSection}
              onNavigateToPos={() => setActiveSection('pos')}
              onNavigateToInventory={() => setActiveSection('inventory')}
            />
          )}
        </main>
      </div>

      <OfflineIndicator
        pendingCount={pendingOfflineCount}
        onSyncNow={syncOfflineQueue}
        isSyncing={isSyncingOffline}
      />
    </div>
  );
};

export default function App() {
  return (
    <StockBridgeProvider>
      <StockBridgeShell />
    </StockBridgeProvider>
  );
}
