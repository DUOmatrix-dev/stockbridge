import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase/client';
import {
  enqueueOfflineSale,
  getOfflineSalesQueue,
  removeSyncedOfflineSales,
  updateOfflineSaleStatus,
} from '../lib/offline/offlineQueue';
import {
  ensureUserProfile,
  processSaleTransaction,
} from '../services/stockbridgeEngine';
import type {
  AuditLog,
  Business,
  CartItem,
  CashierShift,
  Category,
  CustomerOrder,
  CustomerRecord,
  Expense,
  LanguageCode,
  NotificationItem,
  OfflineSaleQueueItem,
  Product,
  ProductPrivate,
  PurchaseOrder,
  Sale,
  StockMovement,
  Store,
  Supplier,
  UserProfile,
  UserRole,
} from '../types/stockbridge';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface StockBridgeContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  effectiveProfile: UserProfile | null;
  roleOverride: UserRole | null;
  setRoleOverride: (role: UserRole | null) => void;
  authReady: boolean;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  // Active Tenant
  businesses: Business[];
  activeBusiness: Business | null;
  stores: Store[];
  activeStore: Store | null;
  setActiveStoreId: (storeId: string) => void;
  // Domain Data
  publicProducts: Product[];
  businessProducts: Product[];
  productPrivateMap: Record<string, ProductPrivate>;
  categories: Category[];
  stockMovements: StockMovement[];
  sales: Sale[];
  orders: CustomerOrder[];
  customers: CustomerRecord[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: Expense[];
  shifts: CashierShift[];
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => Promise<void>;
  // Public Customer Cart
  customerCart: CartItem[];
  addToCustomerCart: (product: Product, qty?: number) => void;
  updateCustomerCartQty: (productId: string, qty: number) => void;
  clearCustomerCart: () => void;
  // Offline Queue
  offlineQueue: OfflineSaleQueueItem[];
  queueOfflineSale: (item: OfflineSaleQueueItem) => Promise<void>;
  syncOfflineQueue: () => Promise<void>;
  isSyncingOffline: boolean;
  // Toasts
  toasts: ToastMessage[];
  showToast: (type: ToastMessage['type'], title: string, message?: string) => void;
  dismissToast: (id: string) => void;
  refreshProfile: (updated: UserProfile) => void;
}

const StockBridgeContext = createContext<StockBridgeContextValue | undefined>(
  undefined
);

export const StockBridgeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [roleOverride, setRoleOverride] = useState<UserRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [lang, setLang] = useState<LanguageCode>('en');

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');

  const [publicProducts, setPublicProducts] = useState<Product[]>([]);
  const [businessProducts, setBusinessProducts] = useState<Product[]>([]);
  const [productPrivateMap, setProductPrivateMap] = useState<
    Record<string, ProductPrivate>
  >({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [customerCart, setCustomerCart] = useState<CartItem[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineSaleQueueItem[]>([]);
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (type: ToastMessage['type'], title: string, message?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Test Firestore connection on boot
  useEffect(() => {
    void testFirestoreConnection();
    void getOfflineSalesQueue().then(setOfflineQueue);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        try {
          const prof = await ensureUserProfile({
            uid: u.uid,
            email: u.email || 'merchant@stockbridge.cm',
            displayName: u.displayName || 'Merchant Owner',
          });
          setUserProfile(prof);
          if (prof.preferredLanguage) {
            setLang(prof.preferredLanguage);
          }
          if (prof.storeId) {
            setActiveStoreId(prof.storeId);
          }
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
        }
      } else {
        setUserProfile(null);
        setRoleOverride(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public Catalogue Real-time Listener (active products)
  useEffect(() => {
    if (!authReady) return;
    const qProducts = query(
      collection(db, 'products'),
      where('status', '==', 'active')
    );
    const unsubProd = onSnapshot(
      qProducts,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Product)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setPublicProducts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    return () => {
      unsubProd();
    };
  }, [authReady]);

  // Authenticated Tenant Listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile) {
      setBusinesses([]);
      setStores([]);
      setCategories([]);
      setBusinessProducts([]);
      setProductPrivateMap({});
      setStockMovements([]);
      setSales([]);
      setOrders([]);
      setCustomers([]);
      setSuppliers([]);
      setPurchaseOrders([]);
      setExpenses([]);
      setShifts([]);
      setAuditLogs([]);
      setNotifications([]);
      return;
    }

    const uid = firebaseUser.uid;
    const unsubs: Array<() => void> = [];

    const qBiz = query(
      collection(db, 'businesses'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qBiz,
        (snap) => {
          setBusinesses(snap.docs.map((d) => d.data() as Business));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'businesses')
      )
    );

    const qStores = query(
      collection(db, 'stores'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qStores,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as Store);
          setStores(list);
          if (list.length > 0 && !activeStoreId) {
            setActiveStoreId(list[0].id);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stores')
      )
    );

    const qCats = query(
      collection(db, 'categories'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qCats,
        (snap) => {
          setCategories(snap.docs.map((d) => d.data() as Category));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
      )
    );

    const qProds = query(
      collection(db, 'products'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qProds,
        (snap) => {
          setBusinessProducts(
            snap.docs
              .map((d) => d.data() as Product)
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    const qPriv = query(
      collection(db, 'product_private'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qPriv,
        (snap) => {
          const map: Record<string, ProductPrivate> = {};
          for (const d of snap.docs) {
            const data = d.data() as ProductPrivate;
            map[data.productId] = data;
          }
          setProductPrivateMap(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'product_private')
      )
    );

    const qMov = query(
      collection(db, 'stock_movements'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qMov,
        (snap) => {
          setStockMovements(
            snap.docs
              .map((d) => d.data() as StockMovement)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stock_movements')
      )
    );

    const qSales = query(collection(db, 'sales'), where('ownerUid', '==', uid));
    unsubs.push(
      onSnapshot(
        qSales,
        (snap) => {
          setSales(
            snap.docs
              .map((d) => d.data() as Sale)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'sales')
      )
    );

    const qOrders = query(
      collection(db, 'orders'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qOrders,
        (snap) => {
          setOrders(
            snap.docs
              .map((d) => d.data() as CustomerOrder)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    const qCust = query(
      collection(db, 'customers'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qCust,
        (snap) => {
          setCustomers(
            snap.docs
              .map((d) => d.data() as CustomerRecord)
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
      )
    );

    const qSup = query(
      collection(db, 'suppliers'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qSup,
        (snap) => {
          setSuppliers(snap.docs.map((d) => d.data() as Supplier));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
      )
    );

    const qPo = query(
      collection(db, 'purchase_orders'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qPo,
        (snap) => {
          setPurchaseOrders(
            snap.docs
              .map((d) => d.data() as PurchaseOrder)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'purchase_orders')
      )
    );

    const qExp = query(
      collection(db, 'expenses'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qExp,
        (snap) => {
          setExpenses(
            snap.docs
              .map((d) => d.data() as Expense)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
      )
    );

    const qShifts = query(
      collection(db, 'cashier_shifts'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qShifts,
        (snap) => {
          setShifts(
            snap.docs
              .map((d) => d.data() as CashierShift)
              .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'cashier_shifts')
      )
    );

    const qAud = query(
      collection(db, 'audit_logs'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qAud,
        (snap) => {
          setAuditLogs(
            snap.docs
              .map((d) => d.data() as AuditLog)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
      )
    );

    const qNotif = query(
      collection(db, 'notifications'),
      where('ownerUid', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        qNotif,
        (snap) => {
          setNotifications(
            snap.docs
              .map((d) => d.data() as NotificationItem)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, userProfile, activeStoreId]);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      showToast('success', 'Signed in successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      showToast('error', 'Authentication Error', msg);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    showToast('info', 'Signed out');
  };

  const activeBusiness =
    businesses.find((b) => b.id === userProfile?.businessId) ||
    businesses[0] ||
    null;

  const activeStore =
    stores.find((s) => s.id === activeStoreId) ||
    stores.find((s) => s.id === userProfile?.storeId) ||
    stores[0] ||
    null;

  const effectiveProfile: UserProfile | null = userProfile
    ? {
        ...userProfile,
        role: roleOverride || userProfile.role,
      }
    : null;

  const addToCustomerCart = (product: Product, qty = 1) => {
    const available = product.stockOnHand - product.reservedStock;
    setCustomerCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      const nextQty = (existing ? existing.quantity : 0) + qty;
      if (nextQty > available) {
        showToast(
          'error',
          'Stock Limit Reached',
          `Only ${available} ${product.unit} available for ${product.name}.`
        );
        return prev;
      }
      showToast('success', 'Added to Order Bag', `${product.name}`);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const updateCustomerCartQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCustomerCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCustomerCart((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, quantity: qty } : i
      )
    );
  };

  const clearCustomerCart = () => setCustomerCart([]);

  const queueOfflineSale = async (item: OfflineSaleQueueItem) => {
    await enqueueOfflineSale(item);
    const updated = await getOfflineSalesQueue();
    setOfflineQueue(updated);
    showToast(
      'info',
      'Offline Sale Recorded Locally',
      `Key ${item.idempotencyKey} queued for synchronization.`
    );
  };

  const syncOfflineQueue = async () => {
    if (!effectiveProfile || !activeBusiness || !activeStore) return;
    setIsSyncingOffline(true);
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const queue = await getOfflineSalesQueue();
      const pending = queue.filter((q) => q.syncStatus === 'pending');

      for (const item of pending) {
        try {
          await processSaleTransaction({
            user: effectiveProfile,
            business: activeBusiness,
            store: activeStore,
            items: item.items.map((x) => ({
              productId: x.productId,
              quantity: x.quantity,
            })),
            discountXaf: item.discountXaf,
            paymentMethod: item.paymentMethod,
            customerId: item.customerId,
            customerName: item.customerName,
            notes: `[Offline Sync] ${item.notes || ''}`,
            idempotencyKey: item.idempotencyKey,
          });
          await updateOfflineSaleStatus(item.idempotencyKey, 'synced');
          syncedCount++;
        } catch (err) {
          const reason =
            err instanceof Error ? err.message : 'Stock conflict during sync';
          await updateOfflineSaleStatus(item.idempotencyKey, 'failed', reason);
          failedCount++;
        }
      }

      await removeSyncedOfflineSales();
      const remaining = await getOfflineSalesQueue();
      setOfflineQueue(remaining);

      if (syncedCount > 0) {
        showToast(
          'success',
          'Offline Synchronization Complete',
          `${syncedCount} offline sale(s) verified and committed to Firestore.`
        );
      }
      if (failedCount > 0) {
        showToast(
          'error',
          'Offline Sync Conflict Detected',
          `${failedCount} sale(s) rejected to prevent negative inventory.`
        );
      }
    } finally {
      setIsSyncingOffline(false);
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const refreshProfile = (updated: UserProfile) => {
    setUserProfile(updated);
    if (updated.storeId) setActiveStoreId(updated.storeId);
  };

  return (
    <StockBridgeContext.Provider
      value={{
        firebaseUser,
        userProfile,
        effectiveProfile,
        roleOverride,
        setRoleOverride,
        authReady,
        lang,
        setLang,
        signInWithGoogle,
        signOut,
        businesses,
        activeBusiness,
        stores,
        activeStore,
        setActiveStoreId,
        publicProducts,
        businessProducts,
        productPrivateMap,
        categories,
        stockMovements,
        sales,
        orders,
        customers,
        suppliers,
        purchaseOrders,
        expenses,
        shifts,
        auditLogs,
        notifications,
        markNotificationRead,
        customerCart,
        addToCustomerCart,
        updateCustomerCartQty,
        clearCustomerCart,
        offlineQueue,
        queueOfflineSale,
        syncOfflineQueue,
        isSyncingOffline,
        toasts,
        showToast,
        dismissToast,
        refreshProfile,
      }}
    >
      {children}
    </StockBridgeContext.Provider>
  );
};

export function useStockBridge() {
  const ctx = useContext(StockBridgeContext);
  if (!ctx) {
    throw new Error('useStockBridge must be used within StockBridgeProvider');
  }
  return ctx;
}
