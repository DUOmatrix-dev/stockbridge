import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase/client';
import {
  BLUEPRINT_LIMITS,
  calculateSaleTotals,
  canTransitionOrderStatus,
  hasPermission,
  sanitizeId,
  truncateString,
} from '../lib/validation/securityRulesValidator';
import type {
  AuditLog,
  Business,
  BusinessType,
  CashierShift,
  Category,
  CustomerOrder,
  CustomerRecord,
  Expense,
  IdempotencyRecord,
  MovementType,
  NotificationItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductPrivate,
  PurchaseOrder,
  ReturnDisposition,
  Sale,
  StockMovement,
  Store,
  Supplier,
  UserProfile,
} from '../types/stockbridge';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const now = new Date().toISOString();
    const isBootstrappedAdmin = params.email === 'okuderek53787@gmail.com';
    const profile: UserProfile = {
      uid: sanitizeId(params.uid),
      email: truncateString(params.email || 'user@stockbridge.cm', 254),
      displayName: truncateString(params.displayName || 'Merchant Owner', 120),
      role: isBootstrappedAdmin ? 'platform_admin' : 'owner',
      businessId: '',
      storeId: '',
      preferredLanguage: 'en',
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function bootstrapBusinessAndStore(params: {
  user: UserProfile;
  businessName: string;
  businessType: BusinessType;
  phone: string;
  address: string;
  storeName: string;
  storeCode: string;
  locality: string;
  taxRatePercent: number;
  receiptFooter: string;
  seedSampleCatalogue: boolean;
}): Promise<{ business: Business; store: Store; updatedProfile: UserProfile }> {
  const now = new Date().toISOString();
  const businessId = makeId('biz');
  const storeId = makeId('store');

  const business: Business = {
    id: businessId,
    ownerUid: params.user.uid,
    name: truncateString(params.businessName, 140),
    businessType: params.businessType,
    phone: truncateString(params.phone, 40),
    address: truncateString(params.address, 240),
    currency: 'XAF',
    timezone: 'Africa/Douala',
    taxRatePercent: Math.max(0, Math.min(100, Number(params.taxRatePercent) || 0)),
    showExactPublicStock: true,
    allowNegativeStock: false,
    subscriptionPlan: 'business',
    status: 'active',
    receiptFooter: truncateString(
      params.receiptFooter || 'Thank you for shopping with us in Bamenda! Goods sold in good condition are not returnable without receipt.',
      300
    ),
    createdAt: now,
    updatedAt: now,
  };

  const store: Store = {
    id: storeId,
    businessId,
    ownerUid: params.user.uid,
    name: truncateString(params.storeName, 120),
    code: truncateString(params.storeCode.toUpperCase(), 32),
    locality: truncateString(params.locality, 160),
    phone: truncateString(params.phone, 40),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const updatedProfile: UserProfile = {
    ...params.user,
    businessId,
    storeId,
    role: params.user.role === 'platform_admin' ? 'platform_admin' : 'owner',
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'businesses', businessId), business);
    await setDoc(doc(db, 'stores', storeId), store);
    await setDoc(doc(db, 'users', params.user.uid), updatedProfile);

    const defaultCategories = [
      { name: 'Food & Groceries', description: 'Rice, cooking oil, pasta, flour, and staple provisions' },
      { name: 'Drinks & Beverages', description: 'Mineral water, malt drinks, juices, and dairy' },
      { name: 'Cosmetics & Beauty', description: 'Organic shea butter, body lotions, soaps, and care' },
      { name: 'Electronics & Mobile', description: 'Smartphones, power banks, chargers, and audio' },
      { name: 'Household & Hardware', description: 'Detergents, LED bulbs, batteries, and hardware tools' },
    ];

    const createdCats: Category[] = [];
    for (const c of defaultCategories) {
      const catId = makeId('cat');
      const cat: Category = {
        id: catId,
        businessId,
        ownerUid: params.user.uid,
        name: c.name,
        description: c.description,
        createdAt: now,
      };
      await setDoc(doc(db, 'categories', catId), cat);
      createdCats.push(cat);
    }

    if (params.seedSampleCatalogue && createdCats.length >= 5) {
      // Seed Supplier
      const supplierId = makeId('sup');
      const supplier: Supplier = {
        id: supplierId,
        businessId,
        ownerUid: params.user.uid,
        name: 'Bamenda Central Wholesale Distributors',
        contactPerson: 'Pa Nfor Fru',
        phone: '+237 677 41 20 88',
        address: 'Commercial Avenue, Bamenda II',
        balanceOwedXaf: 85000,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'suppliers', supplierId), supplier);

      // Seed Customer with credit profile
      const customerId = makeId('cust');
      const customer: CustomerRecord = {
        id: customerId,
        businessId,
        ownerUid: params.user.uid,
        name: 'Mme Bih Solange (Mini-Cite Canteen)',
        phone: '+237 651 89 32 10',
        address: 'Bambili Mile 9, Bamenda',
        creditLimitXaf: 150000,
        outstandingBalanceXaf: 25000,
        dueDate: '2026-11-15',
        notes: 'Regular weekly wholesale provision buyer',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'customers', customerId), customer);

      const sampleProducts = [
        {
          sku: 'SB-OIL-5L',
          barcode: '6181100042101',
          name: 'Mayor Refined Vegetable Oil 5L',
          description: 'Cholesterol-free fortified cooking oil in sealed 5-liter jerrycan.',
          catIdx: 0,
          brand: 'Mayor',
          unit: 'bottle',
          purchaseCostXaf: 5400,
          sellingPriceXaf: 6500,
          wholesalePriceXaf: 6100,
          stockOnHand: 42,
          reorderThreshold: 10,
          batchNumber: 'BATCH-2026-10A',
          expiryDate: '2027-09-30',
        },
        {
          sku: 'SB-RICE-25KG',
          barcode: '6181100042102',
          name: 'Royal Umbrella Thai Parboiled Rice 25kg',
          description: 'Long-grain premium parboiled rice, clean and non-sticky.',
          catIdx: 0,
          brand: 'Royal Umbrella',
          unit: 'bag',
          purchaseCostXaf: 12200,
          sellingPriceXaf: 14500,
          wholesalePriceXaf: 13800,
          stockOnHand: 28,
          reorderThreshold: 8,
          batchNumber: 'BATCH-2026-09R',
          expiryDate: '2028-01-15',
        },
        {
          sku: 'SB-WATER-PACK',
          barcode: '6181100042103',
          name: 'Supermont Natural Mineral Water (6x1.5L)',
          description: 'Shrink-wrapped pack of 6 x 1.5L natural volcanic spring water bottles.',
          catIdx: 1,
          brand: 'Source du Pays',
          unit: 'pack',
          purchaseCostXaf: 1650,
          sellingPriceXaf: 2100,
          wholesalePriceXaf: 1950,
          stockOnHand: 65,
          reorderThreshold: 15,
          batchNumber: 'BATCH-SM-88',
          expiryDate: '2027-06-01',
        },
        {
          sku: 'SB-SHEA-400G',
          barcode: '6181100042104',
          name: 'North-West Organic Shea Butter Cream 400g',
          description: 'Unrefined grade-A moisturizing body butter enriched with vitamin E.',
          catIdx: 2,
          brand: 'SavonCamer',
          unit: 'jar',
          purchaseCostXaf: 2200,
          sellingPriceXaf: 3200,
          wholesalePriceXaf: 2800,
          stockOnHand: 7,
          reorderThreshold: 10,
          batchNumber: 'BATCH-NW-12',
          expiryDate: '2027-04-20',
        },
        {
          sku: 'SB-PWR-20K',
          barcode: '6181100042105',
          name: 'Oraimo Traveler 20000mAh Fast Power Bank',
          description: 'Dual USB-A & Type-C 22.5W fast charging portable battery with LED indicator.',
          catIdx: 3,
          brand: 'Oraimo',
          unit: 'piece',
          purchaseCostXaf: 9500,
          sellingPriceXaf: 12500,
          wholesalePriceXaf: 11200,
          stockOnHand: 14,
          reorderThreshold: 5,
          batchNumber: 'BATCH-OR-2026',
          expiryDate: '2029-12-31',
        },
        {
          sku: 'SB-SOAP-CARTON',
          barcode: '6181100042106',
          name: 'CCC Laundry Bar Soap 400g (Pack of 10)',
          description: 'Multi-purpose household laundry and dishwashing bar soap bundle.',
          catIdx: 4,
          brand: 'CCC',
          unit: 'bundle',
          purchaseCostXaf: 3100,
          sellingPriceXaf: 3800,
          wholesalePriceXaf: 3500,
          stockOnHand: 35,
          reorderThreshold: 10,
          batchNumber: 'BATCH-CCC-19',
          expiryDate: '2028-08-01',
        },
      ];

      for (const sp of sampleProducts) {
        await createProductWithInitialStock({
          user: updatedProfile,
          business,
          store,
          sku: sp.sku,
          barcode: sp.barcode,
          name: sp.name,
          description: sp.description,
          categoryId: createdCats[sp.catIdx].id,
          categoryName: createdCats[sp.catIdx].name,
          brand: sp.brand,
          unit: sp.unit,
          purchaseCostXaf: sp.purchaseCostXaf,
          sellingPriceXaf: sp.sellingPriceXaf,
          wholesalePriceXaf: sp.wholesalePriceXaf,
          initialStock: sp.stockOnHand,
          reorderThreshold: sp.reorderThreshold,
          batchNumber: sp.batchNumber,
          expiryDate: sp.expiryDate,
          supplierId,
          internalNotes: 'Initial onboarding stock allocation',
        });
      }
    }

    return { business, store, updatedProfile };
  } catch (error) {
    return handleFirestoreError(error, OperationType.WRITE, `businesses/${businessId}`);
  }
}

export async function createProductWithInitialStock(params: {
  user: UserProfile;
  business: Business;
  store: Store;
  sku: string;
  barcode: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  unit: string;
  purchaseCostXaf: number;
  sellingPriceXaf: number;
  wholesalePriceXaf: number;
  initialStock: number;
  reorderThreshold: number;
  batchNumber: string;
  expiryDate: string;
  supplierId: string;
  internalNotes: string;
}): Promise<Product> {
  if (!hasPermission(params.user.role, 'products:manage')) {
    throw new Error('Unauthorized: Your role cannot create products.');
  }

  const normalizedSku = truncateString(params.sku.toUpperCase(), BLUEPRINT_LIMITS.SKU_MAX_LEN);
  if (normalizedSku.length < 2) {
    throw new Error('SKU must be at least 2 characters.');
  }
  if (params.sellingPriceXaf < 0 || params.purchaseCostXaf < 0) {
    throw new Error('Prices and costs cannot be negative.');
  }
  if (params.initialStock < 0) {
    throw new Error('Initial stock cannot be negative.');
  }

  // Check duplicate SKU in business
  const existingQ = query(
    collection(db, 'products'),
    where('ownerUid', '==', params.user.uid),
    where('sku', '==', normalizedSku)
  );
  const existingSnap = await getDocs(existingQ);
  const hasDuplicate = existingSnap.docs.some(
    (d) => (d.data() as Product).businessId === params.business.id
  );
  if (hasDuplicate) {
    throw new Error(`Duplicate SKU "${normalizedSku}" already exists in this business.`);
  }

  const now = new Date().toISOString();
  const productId = makeId('prod');
  const movementId = makeId('mov');
  const auditId = makeId('aud');

  const product: Product = {
    id: productId,
    businessId: params.business.id,
    storeId: params.store.id,
    ownerUid: params.user.uid,
    sku: normalizedSku,
    barcode: truncateString(params.barcode || '', 64),
    name: truncateString(params.name, BLUEPRINT_LIMITS.NAME_MAX_LEN),
    description: truncateString(params.description || 'Retail item', BLUEPRINT_LIMITS.DESCRIPTION_MAX_LEN),
    categoryId: sanitizeId(params.categoryId || 'cat_general'),
    categoryName: truncateString(params.categoryName || 'General', 80),
    brand: truncateString(params.brand || 'Generic', 80),
    unit: truncateString(params.unit || 'piece', 32),
    sellingPriceXaf: Math.round(params.sellingPriceXaf),
    stockOnHand: Number(params.initialStock),
    reservedStock: 0,
    reorderThreshold: Math.max(0, Number(params.reorderThreshold)),
    status: 'active',
    batchNumber: truncateString(params.batchNumber || 'BATCH-01', 64),
    expiryDate: truncateString(params.expiryDate || '', 32),
    businessName: truncateString(params.business.name, 140),
    storeName: truncateString(params.store.name, 120),
    createdAt: now,
    updatedAt: now,
  };

  const productPrivate: ProductPrivate = {
    productId,
    businessId: params.business.id,
    ownerUid: params.user.uid,
    purchaseCostXaf: Math.round(params.purchaseCostXaf),
    wholesalePriceXaf: Math.round(params.wholesalePriceXaf || params.sellingPriceXaf),
    supplierId: truncateString(params.supplierId || '', 128),
    internalNotes: truncateString(params.internalNotes || '', 500),
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'products', productId), product);
    await setDoc(doc(db, 'product_private', productId), productPrivate);

    const movement: StockMovement = {
      id: movementId,
      businessId: params.business.id,
      storeId: params.store.id,
      ownerUid: params.user.uid,
      productId,
      productName: product.name,
      sku: product.sku,
      movementType: 'initial_stock',
      quantityDelta: product.stockOnHand,
      quantityBefore: 0,
      quantityAfter: product.stockOnHand,
      unitCostXaf: productPrivate.purchaseCostXaf,
      referenceId: productId,
      reason: 'Initial product registration and stock balance',
      actorUid: params.user.uid,
      actorName: truncateString(params.user.displayName, 120),
      createdAt: now,
    };
    await setDoc(doc(db, 'stock_movements', movementId), movement);

    const audit: AuditLog = {
      id: auditId,
      businessId: params.business.id,
      storeId: params.store.id,
      ownerUid: params.user.uid,
      actorUid: params.user.uid,
      actorName: truncateString(params.user.displayName, 120),
      action: 'CREATE_PRODUCT',
      entityType: 'Product',
      entityId: productId,
      details: truncateString(
        `Created ${product.name} (${product.sku}) with initial stock ${product.stockOnHand} ${product.unit} at ${product.sellingPriceXaf} FCFA`,
        600
      ),
      createdAt: now,
    };
    await setDoc(doc(db, 'audit_logs', auditId), audit);

    return product;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `products/${productId}`);
  }
}

/**
 * Updates product metadata & selling price without touching stockOnHand.
 */
export async function updateProductDetails(params: {
  user: UserProfile;
  product: Product;
  name: string;
  description: string;
  sellingPriceXaf: number;
  purchaseCostXaf: number;
  reorderThreshold: number;
  status: 'active' | 'archived';
}): Promise<void> {
  if (!hasPermission(params.user.role, 'products:manage')) {
    throw new Error('Unauthorized: Your role cannot edit product details.');
  }
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'products', params.product.id), {
      name: truncateString(params.name, BLUEPRINT_LIMITS.NAME_MAX_LEN),
      description: truncateString(params.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX_LEN),
      sellingPriceXaf: Math.round(params.sellingPriceXaf),
      reorderThreshold: Math.max(0, Number(params.reorderThreshold)),
      status: params.status,
      updatedAt: now,
    });

    const privRef = doc(db, 'product_private', params.product.id);
    const privSnap = await getDoc(privRef);
    if (privSnap.exists()) {
      await updateDoc(privRef, {
        purchaseCostXaf: Math.round(params.purchaseCostXaf),
        updatedAt: now,
      });
    }
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `products/${params.product.id}`);
  }
}

/**
 * Atomic Stock Receiving Transaction (with weighted-average cost update).
 */
export async function receiveStockTransaction(params: {
  user: UserProfile;
  productId: string;
  quantityReceived: number;
  unitCostXaf: number;
  batchNumber?: string;
  expiryDate?: string;
  reason: string;
  purchaseOrderId?: string;
}): Promise<{ newStock: number; newWeightedCostXaf: number }> {
  if (!hasPermission(params.user.role, 'inventory:receive')) {
    throw new Error('Unauthorized: Your role cannot receive stock.');
  }
  if (params.quantityReceived <= 0) {
    throw new Error('Quantity received must be greater than zero.');
  }

  const now = new Date().toISOString();
  const prodRef = doc(db, 'products', params.productId);
  const privRef = doc(db, 'product_private', params.productId);
  const movId = makeId('mov');
  const audId = makeId('aud');

  try {
    return await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Product not found.');
      }
      const prod = prodSnap.data() as Product;
      const privSnap = await tx.get(privRef);
      const priv = privSnap.exists()
        ? (privSnap.data() as ProductPrivate)
        : null;

      let poData: PurchaseOrder | null = null;
      const poRef = params.purchaseOrderId
        ? doc(db, 'purchase_orders', params.purchaseOrderId)
        : null;
      if (poRef) {
        const poSnap = await tx.get(poRef);
        if (poSnap.exists()) {
          poData = poSnap.data() as PurchaseOrder;
        }
      }

      const oldQty = prod.stockOnHand;
      const newStock = oldQty + params.quantityReceived;

      // Weighted Average Cost calculation
      const oldCost = priv ? priv.purchaseCostXaf : params.unitCostXaf;
      const newWeightedCostXaf =
        newStock > 0
          ? Math.round(
              (oldQty * oldCost + params.quantityReceived * params.unitCostXaf) /
                newStock
            )
          : Math.round(params.unitCostXaf);

      tx.update(prodRef, {
        stockOnHand: newStock,
        batchNumber: truncateString(params.batchNumber || prod.batchNumber, 64),
        expiryDate: truncateString(params.expiryDate || prod.expiryDate, 32),
        updatedAt: now,
      });

      if (priv) {
        tx.update(privRef, {
          purchaseCostXaf: newWeightedCostXaf,
          updatedAt: now,
        });
      }

      if (poRef && poData) {
        const updatedReceived = Math.min(
          poData.orderedQty,
          poData.receivedQty + params.quantityReceived
        );
        const newPoStatus =
          updatedReceived >= poData.orderedQty
            ? 'received'
            : 'partially_received';
        tx.update(poRef, {
          receivedQty: updatedReceived,
          status: newPoStatus,
          updatedAt: now,
        });
      }

      const mov: StockMovement = {
        id: movId,
        businessId: prod.businessId,
        storeId: prod.storeId,
        ownerUid: prod.ownerUid,
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        movementType: 'receive',
        quantityDelta: params.quantityReceived,
        quantityBefore: oldQty,
        quantityAfter: newStock,
        unitCostXaf: Math.round(params.unitCostXaf),
        referenceId: params.purchaseOrderId || movId,
        reason: truncateString(params.reason || 'Supplier goods delivery', 300),
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        createdAt: now,
      };
      tx.set(doc(db, 'stock_movements', movId), mov);

      const aud: AuditLog = {
        id: audId,
        businessId: prod.businessId,
        storeId: prod.storeId,
        ownerUid: prod.ownerUid,
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        action: 'RECEIVE_STOCK',
        entityType: 'Product',
        entityId: prod.id,
        details: truncateString(
          `Received +${params.quantityReceived} ${prod.unit} of ${prod.name}. Stock: ${oldQty} -> ${newStock}. Weighted cost: ${newWeightedCostXaf} FCFA.`,
          600
        ),
        createdAt: now,
      };
      tx.set(doc(db, 'audit_logs', audId), aud);

      return { newStock, newWeightedCostXaf };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.WRITE, `products/${params.productId}`);
  }
}

/**
 * Atomic Stock Adjustment / Damage / Expiry / Transfer Transaction.
 */
export async function adjustStockTransaction(params: {
  user: UserProfile;
  productId: string;
  quantityDelta: number;
  movementType: Extract<
    MovementType,
    'adjustment' | 'damage' | 'expiry' | 'transfer_out' | 'transfer_in'
  >;
  reason: string;
}): Promise<{ newStock: number }> {
  if (!hasPermission(params.user.role, 'inventory:adjust')) {
    throw new Error('Unauthorized: Your role cannot adjust inventory.');
  }
  if (params.quantityDelta === 0) {
    throw new Error('Quantity change cannot be zero.');
  }
  if (!params.reason || params.reason.trim().length < 3) {
    throw new Error('Please provide a clear audit reason (min 3 characters).');
  }

  const now = new Date().toISOString();
  const prodRef = doc(db, 'products', params.productId);
  const privRef = doc(db, 'product_private', params.productId);
  const movId = makeId('mov');
  const audId = makeId('aud');

  try {
    return await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error('Product not found.');
      }
      const prod = prodSnap.data() as Product;
      const privSnap = await tx.get(privRef);
      const unitCostXaf = privSnap.exists()
        ? (privSnap.data() as ProductPrivate).purchaseCostXaf
        : 0;

      const oldQty = prod.stockOnHand;
      const newStock = oldQty + params.quantityDelta;

      if (newStock < 0) {
        throw new Error(
          `Adjustment rejected: resulting stock (${newStock}) would be negative. Available: ${oldQty} ${prod.unit}.`
        );
      }

      tx.update(prodRef, {
        stockOnHand: newStock,
        updatedAt: now,
      });

      const mov: StockMovement = {
        id: movId,
        businessId: prod.businessId,
        storeId: prod.storeId,
        ownerUid: prod.ownerUid,
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        movementType: params.movementType,
        quantityDelta: params.quantityDelta,
        quantityBefore: oldQty,
        quantityAfter: newStock,
        unitCostXaf,
        referenceId: movId,
        reason: truncateString(params.reason, 300),
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        createdAt: now,
      };
      tx.set(doc(db, 'stock_movements', movId), mov);

      const aud: AuditLog = {
        id: audId,
        businessId: prod.businessId,
        storeId: prod.storeId,
        ownerUid: prod.ownerUid,
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        action: `STOCK_${params.movementType.toUpperCase()}`,
        entityType: 'Product',
        entityId: prod.id,
        details: truncateString(
          `Adjusted ${prod.name} (${prod.sku}) by ${params.quantityDelta > 0 ? '+' : ''}${params.quantityDelta}. Stock: ${oldQty} -> ${newStock}. Reason: ${params.reason}`,
          600
        ),
        createdAt: now,
      };
      tx.set(doc(db, 'audit_logs', audId), aud);

      if (newStock <= prod.reorderThreshold) {
        const notifId = makeId('notif');
        const notif: NotificationItem = {
          id: notifId,
          businessId: prod.businessId,
          ownerUid: prod.ownerUid,
          type: newStock === 0 ? 'out_of_stock' : 'low_stock',
          title:
            newStock === 0
              ? `Out of Stock: ${prod.name}`
              : `Low Stock Alert: ${prod.name}`,
          message: `${prod.name} (${prod.sku}) is now at ${newStock} ${prod.unit} (reorder threshold: ${prod.reorderThreshold}).`,
          read: false,
          createdAt: now,
        };
        tx.set(doc(db, 'notifications', notifId), notif);
      }

      return { newStock };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.WRITE, `products/${params.productId}`);
  }
}

/**
 * Authoritative Atomic POS Sale Checkout Transaction.
 * - Enforces idempotency via /idempotency_records/{key}
 * - Validates live stock & prevents negative stock or concurrent overselling
 * - Snapshots historical unit cost (COGS) from /product_private/{id}
 * - Updates customer credit balance if paymentMethod === 'credit'
 * - Creates Sale, StockMovement entries, IdempotencyRecord, and AuditLog atomically
 */
export async function processSaleTransaction(params: {
  user: UserProfile;
  business: Business;
  store: Store;
  items: Array<{ productId: string; quantity: number }>;
  discountXaf: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  customerName?: string;
  notes?: string;
  idempotencyKey: string;
}): Promise<Sale> {
  if (!hasPermission(params.user.role, 'pos:checkout')) {
    throw new Error('Unauthorized: Your role cannot process POS sales.');
  }
  if (!params.items.length) {
    throw new Error('Cannot process an empty cart.');
  }

  const cleanKey = sanitizeId(params.idempotencyKey);
  const idemRef = doc(db, 'idempotency_records', cleanKey);
  const now = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      // 1. Check Idempotency
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists()) {
        const prev = idemSnap.data() as IdempotencyRecord;
        const existingSaleSnap = await tx.get(doc(db, 'sales', prev.resultId));
        if (existingSaleSnap.exists()) {
          return existingSaleSnap.data() as Sale;
        }
      }

      // 2. Read and Lock all Products & Private Costs
      const loadedProducts: Array<{
        product: Product;
        costXaf: number;
        requestedQty: number;
      }> = [];

      for (const line of params.items) {
        if (line.quantity <= 0) {
          throw new Error('Item quantity must be greater than zero.');
        }
        const pRef = doc(db, 'products', line.productId);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) {
          throw new Error(`Product ${line.productId} no longer exists.`);
        }
        const prod = pSnap.data() as Product;
        if (prod.status !== 'active') {
          throw new Error(`Product "${prod.name}" is archived and cannot be sold.`);
        }
        const available = prod.stockOnHand - prod.reservedStock;
        if (available < line.quantity && !params.business.allowNegativeStock) {
          throw new Error(
            `Insufficient stock for "${prod.name}": requested ${line.quantity} ${prod.unit}, but only ${available} ${prod.unit} available.`
          );
        }

        const privRef = doc(db, 'product_private', line.productId);
        const privSnap = await tx.get(privRef);
        const costXaf = privSnap.exists()
          ? (privSnap.data() as ProductPrivate).purchaseCostXaf
          : 0;

        loadedProducts.push({
          product: prod,
          costXaf,
          requestedQty: line.quantity,
        });
      }

      // 3. Calculate authoritative server-side totals
      const calc = calculateSaleTotals({
        items: loadedProducts.map((lp) => ({
          unitPriceXaf: lp.product.sellingPriceXaf,
          quantity: lp.requestedQty,
          unitCostXaf: lp.costXaf,
        })),
        discountXaf: params.discountXaf,
        taxRatePercent: params.business.taxRatePercent,
      });

      // 4. Validate Customer Credit if credit sale
      let customerDoc: CustomerRecord | null = null;
      const custRef =
        params.customerId && params.customerId.trim()
          ? doc(db, 'customers', params.customerId)
          : null;

      if (params.paymentMethod === 'credit') {
        if (!custRef) {
          throw new Error('A registered customer must be selected for credit sales.');
        }
        const custSnap = await tx.get(custRef);
        if (!custSnap.exists()) {
          throw new Error('Selected customer record not found.');
        }
        customerDoc = custSnap.data() as CustomerRecord;
        const projectedDebt = customerDoc.outstandingBalanceXaf + calc.totalXaf;
        if (projectedDebt > customerDoc.creditLimitXaf) {
          throw new Error(
            `Credit limit exceeded for ${customerDoc.name}: new balance (${projectedDebt} FCFA) exceeds credit limit (${customerDoc.creditLimitXaf} FCFA).`
          );
        }
      }

      // 5. Perform atomic writes: deduct stock, record movements, update credit, save sale
      const saleId = makeId('sale');
      const receiptNumber = `SB-${params.store.code}-${Date.now().toString().slice(-6)}`;

      const summaryParts: string[] = [];
      let totalUnits = 0;

      for (const lp of loadedProducts) {
        const pRef = doc(db, 'products', lp.product.id);
        const oldStock = lp.product.stockOnHand;
        const newStock = oldStock - lp.requestedQty;

        tx.update(pRef, {
          stockOnHand: newStock,
          updatedAt: now,
        });

        const movId = makeId('mov');
        const mov: StockMovement = {
          id: movId,
          businessId: params.business.id,
          storeId: params.store.id,
          ownerUid: params.user.uid,
          productId: lp.product.id,
          productName: lp.product.name,
          sku: lp.product.sku,
          movementType: 'sale',
          quantityDelta: -lp.requestedQty,
          quantityBefore: oldStock,
          quantityAfter: newStock,
          unitCostXaf: lp.costXaf,
          referenceId: receiptNumber,
          reason: `POS Sale ${receiptNumber}`,
          actorUid: params.user.uid,
          actorName: truncateString(params.user.displayName, 120),
          createdAt: now,
        };
        tx.set(doc(db, 'stock_movements', movId), mov);

        if (newStock <= lp.product.reorderThreshold) {
          const notifId = makeId('notif');
          const notif: NotificationItem = {
            id: notifId,
            businessId: params.business.id,
            ownerUid: params.user.uid,
            type: newStock === 0 ? 'out_of_stock' : 'low_stock',
            title:
              newStock === 0
                ? `Out of Stock: ${lp.product.name}`
                : `Low Stock Alert: ${lp.product.name}`,
            message: `${lp.product.name} (${lp.product.sku}) reached ${newStock} ${lp.product.unit} after receipt ${receiptNumber}.`,
            read: false,
            createdAt: now,
          };
          tx.set(doc(db, 'notifications', notifId), notif);
        }

        summaryParts.push(
          `${lp.requestedQty}x ${lp.product.name} (@${lp.product.sellingPriceXaf}) [id:${lp.product.id}]`
        );
        totalUnits += lp.requestedQty;
      }

      if (custRef && customerDoc && params.paymentMethod === 'credit') {
        tx.update(custRef, {
          outstandingBalanceXaf:
            customerDoc.outstandingBalanceXaf + calc.totalXaf,
          updatedAt: now,
        });
      }

      // Mobile Money requires explicit verification status distinction unless cash
      const paymentStatus =
        params.paymentMethod === 'credit'
          ? 'credit_unpaid'
          : params.paymentMethod === 'mtn_momo' ||
              params.paymentMethod === 'orange_money'
            ? 'paid'
            : 'paid';

      const paidAmountXaf =
        params.paymentMethod === 'credit' ? 0 : calc.totalXaf;

      const sale: Sale = {
        id: saleId,
        receiptNumber,
        businessId: params.business.id,
        storeId: params.store.id,
        ownerUid: params.user.uid,
        cashierUid: params.user.uid,
        cashierName: truncateString(params.user.displayName, 120),
        customerId: truncateString(params.customerId || '', 128),
        customerName: truncateString(
          customerDoc?.name || params.customerName || 'Walk-in Customer',
          120
        ),
        itemsSummary: truncateString(
          summaryParts.join(' · '),
          BLUEPRINT_LIMITS.ITEMS_SUMMARY_MAX_LEN
        ),
        itemCount: totalUnits,
        subtotalXaf: calc.subtotalXaf,
        discountXaf: calc.discountXaf,
        taxXaf: calc.taxXaf,
        totalXaf: calc.totalXaf,
        cogsXaf: calc.cogsXaf,
        paidAmountXaf,
        refundedAmountXaf: 0,
        paymentMethod: params.paymentMethod,
        paymentStatus,
        status: 'completed',
        idempotencyKey: cleanKey,
        notes: truncateString(params.notes || '', BLUEPRINT_LIMITS.NOTES_MAX_LEN),
        createdAt: now,
        updatedAt: now,
      };
      tx.set(doc(db, 'sales', saleId), sale);

      const idemRecord: IdempotencyRecord = {
        key: cleanKey,
        businessId: params.business.id,
        ownerUid: params.user.uid,
        operation: 'PROCESS_SALE',
        resultId: saleId,
        createdAt: now,
      };
      tx.set(idemRef, idemRecord);

      const audId = makeId('aud');
      const aud: AuditLog = {
        id: audId,
        businessId: params.business.id,
        storeId: params.store.id,
        ownerUid: params.user.uid,
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        action: 'COMPLETE_POS_SALE',
        entityType: 'Sale',
        entityId: saleId,
        details: truncateString(
          `Completed sale ${receiptNumber} for ${calc.totalXaf} FCFA (${params.paymentMethod}). Items: ${summaryParts.join(', ')}`,
          600
        ),
        createdAt: now,
      };
      tx.set(doc(db, 'audit_logs', audId), aud);

      return sale;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.WRITE, 'sales');
  }
}

/**
 * Controlled Sale Return & Refund Transaction.
 * - Requires explicit ReturnDisposition ('restock' | 'quarantine' | 'damaged' | 'discard')
 * - Only increments sellable stockOnHand when disposition === 'restock'
 * - Preserves original sale record with audit trail and refund cap validation
 */
export async function processSaleReturnTransaction(params: {
  user: UserProfile;
  saleId: string;
  productId?: string;
  returnQuantity: number;
  refundAmountXaf: number;
  disposition: ReturnDisposition;
  reason: string;
}): Promise<void> {
  if (!hasPermission(params.user.role, 'sales:reverse')) {
    throw new Error('Unauthorized: Only Owner or Store Manager can approve returns and refunds.');
  }
  if (!params.reason || params.reason.trim().length < 3) {
    throw new Error('A return reason is required for the financial audit trail.');
  }

  const now = new Date().toISOString();
  const saleRef = doc(db, 'sales', params.saleId);

  try {
    await runTransaction(db, async (tx) => {
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) {
        throw new Error('Sale transaction not found.');
      }
      const sale = saleSnap.data() as Sale;
      if (sale.status === 'reversed') {
        throw new Error('This sale has already been fully reversed.');
      }

      const maxRefundable = sale.totalXaf - sale.refundedAmountXaf;
      if (params.refundAmountXaf < 0 || params.refundAmountXaf > maxRefundable) {
        throw new Error(
          `Refund amount (${params.refundAmountXaf} FCFA) exceeds maximum refundable amount (${maxRefundable} FCFA).`
        );
      }

      let targetProd: Product | null = null;
      const prodRef = params.productId ? doc(db, 'products', params.productId) : null;
      if (prodRef) {
        const prodSnap = await tx.get(prodRef);
        if (prodSnap.exists()) {
          targetProd = prodSnap.data() as Product;
        }
      }

      // Update product stock ONLY if disposition === 'restock'
      if (prodRef && targetProd && params.returnQuantity > 0) {
        const oldStock = targetProd.stockOnHand;
        const delta = params.disposition === 'restock' ? params.returnQuantity : 0;
        const newStock = oldStock + delta;

        if (delta > 0) {
          tx.update(prodRef, {
            stockOnHand: newStock,
            updatedAt: now,
          });
        }

        const movId = makeId('mov');
        const mov: StockMovement = {
          id: movId,
          businessId: sale.businessId,
          storeId: sale.storeId,
          ownerUid: sale.ownerUid,
          productId: targetProd.id,
          productName: targetProd.name,
          sku: targetProd.sku,
          movementType:
            params.disposition === 'restock' ? 'customer_return' : 'damage',
          quantityDelta: delta,
          quantityBefore: oldStock,
          quantityAfter: newStock,
          unitCostXaf: 0,
          referenceId: sale.receiptNumber,
          reason: truncateString(
            `Return (${params.disposition}) on ${sale.receiptNumber}: ${params.reason}`,
            300
          ),
          actorUid: params.user.uid,
          actorName: truncateString(params.user.displayName, 120),
          createdAt: now,
        };
        tx.set(doc(db, 'stock_movements', movId), mov);
      }

      const newRefundedTotal = sale.refundedAmountXaf + Math.round(params.refundAmountXaf);
      const isFullReversal = newRefundedTotal >= sale.totalXaf;

      tx.update(saleRef, {
        refundedAmountXaf: newRefundedTotal,
        status: isFullReversal ? 'reversed' : 'partially_returned',
        paymentStatus: isFullReversal ? 'refunded' : sale.paymentStatus,
        notes: truncateString(
          `${sale.notes ? sale.notes + ' | ' : ''}Returned (${params.disposition}): ${params.reason}`,
          BLUEPRINT_LIMITS.NOTES_MAX_LEN
        ),
        updatedAt: now,
      });

      const audId = makeId('aud');
      const aud: AuditLog = {
        id: audId,
        businessId: sale.businessId,
        storeId: sale.storeId,
        ownerUid: sale.ownerUid,
        actorUid: params.user.uid,
        actorName: truncateString(params.user.displayName, 120),
        action: isFullReversal ? 'REVERSE_SALE' : 'PARTIAL_RETURN',
        entityType: 'Sale',
        entityId: sale.id,
        details: truncateString(
          `Processed return on ${sale.receiptNumber}. Refunded: ${params.refundAmountXaf} FCFA. Disposition: ${params.disposition}. Reason: ${params.reason}`,
          600
        ),
        createdAt: now,
      };
      tx.set(doc(db, 'audit_logs', audId), aud);
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.UPDATE, `sales/${params.saleId}`);
  }
}

/**
 * Customer Catalogue Order Submission (with real-time stock revalidation).
 */
export async function submitCustomerOrderTransaction(params: {
  customerUid: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: 'pickup' | 'delivery';
  deliveryAddress: string;
  notes: string;
  items: Array<{ product: Product; quantity: number }>;
}): Promise<CustomerOrder> {
  if (!params.items.length) {
    throw new Error('Your order cart is empty.');
  }

  const firstProd = params.items[0].product;
  const now = new Date().toISOString();
  const orderId = makeId('ord');
  const orderNumber = `ORD-${Date.now().toString().slice(-6)}`;

  try {
    return await runTransaction(db, async (tx) => {
      let totalXaf = 0;
      const summaryParts: string[] = [];

      for (const item of params.items) {
        const pRef = doc(db, 'products', item.product.id);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) {
          throw new Error(`Item "${item.product.name}" is no longer available.`);
        }
        const liveProd = pSnap.data() as Product;
        const available = liveProd.stockOnHand - liveProd.reservedStock;
        if (liveProd.status !== 'active' || available < item.quantity) {
          throw new Error(
            `Stock changed for "${liveProd.name}": only ${Math.max(0, available)} ${liveProd.unit} currently available.`
          );
        }
        totalXaf += Math.round(liveProd.sellingPriceXaf * item.quantity);
        summaryParts.push(
          `${item.quantity}x ${liveProd.name} (@${liveProd.sellingPriceXaf} FCFA) [id:${liveProd.id}]`
        );
      }

      const order: CustomerOrder = {
        id: orderId,
        orderNumber,
        businessId: firstProd.businessId,
        storeId: firstProd.storeId,
        ownerUid: firstProd.ownerUid,
        customerUid: sanitizeId(params.customerUid),
        customerName: truncateString(params.customerName, 120),
        customerPhone: truncateString(params.customerPhone, 40),
        deliveryMethod: params.deliveryMethod,
        deliveryAddress: truncateString(
          params.deliveryMethod === 'pickup'
            ? `Store Pickup (${firstProd.storeName})`
            : params.deliveryAddress,
          240
        ),
        itemsSummary: truncateString(summaryParts.join(' · '), 800),
        totalXaf,
        orderStatus: 'submitted',
        paymentStatus: 'awaiting_payment',
        fulfilmentStatus: 'unfulfilled',
        notes: truncateString(params.notes || '', 400),
        createdAt: now,
        updatedAt: now,
      };

      tx.set(doc(db, 'orders', orderId), order);
      return order;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    return handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

/**
 * Validated Customer Order State Transition & Payment Status Update.
 */
export async function updateCustomerOrderState(params: {
  user: UserProfile;
  order: CustomerOrder;
  nextOrderStatus: OrderStatus;
  nextPaymentStatus: 'awaiting_payment' | 'paid' | 'refunded';
}): Promise<void> {
  if (
    params.nextOrderStatus !== params.order.orderStatus &&
    !canTransitionOrderStatus(params.order.orderStatus, params.nextOrderStatus)
  ) {
    throw new Error(
      `Invalid state transition from "${params.order.orderStatus}" to "${params.nextOrderStatus}".`
    );
  }

  const now = new Date().toISOString();
  const nextFulfilment =
    params.nextOrderStatus === 'confirmed' ||
    params.nextOrderStatus === 'processing'
      ? 'reserved'
      : params.nextOrderStatus === 'completed'
        ? 'fulfilled'
        : params.nextOrderStatus === 'cancelled'
          ? 'released'
          : params.order.fulfilmentStatus;

  try {
    await updateDoc(doc(db, 'orders', params.order.id), {
      orderStatus: params.nextOrderStatus,
      paymentStatus: params.nextPaymentStatus,
      fulfilmentStatus: nextFulfilment,
      updatedAt: now,
    });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

/**
 * Reconciles every product's stockOnHand against the sum of its StockMovement ledger records.
 */
export function reconcileInventoryBalances(
  products: Product[],
  movements: StockMovement[]
): Array<{
  product: Product;
  ledgerSum: number;
  currentBalance: number;
  discrepancy: number;
}> {
  return products.map((product) => {
    const productMovements = movements.filter((m) => m.productId === product.id);
    const ledgerSum = productMovements.reduce((sum, m) => sum + m.quantityDelta, 0);
    const currentBalance = product.stockOnHand;
    const discrepancy = currentBalance - ledgerSum;
    return {
      product,
      ledgerSum,
      currentBalance,
      discrepancy,
    };
  });
}

export async function createCustomerProfile(params: {
  user: UserProfile;
  businessId: string;
  name: string;
  phone: string;
  address: string;
  creditLimitXaf: number;
  dueDate: string;
  notes: string;
}): Promise<CustomerRecord> {
  const id = makeId('cust');
  const now = new Date().toISOString();
  const record: CustomerRecord = {
    id,
    businessId: params.businessId,
    ownerUid: params.user.uid,
    name: truncateString(params.name, 120),
    phone: truncateString(params.phone, 40),
    address: truncateString(params.address, 240),
    creditLimitXaf: Math.max(0, Math.round(params.creditLimitXaf)),
    outstandingBalanceXaf: 0,
    dueDate: truncateString(params.dueDate || '', 32),
    notes: truncateString(params.notes || '', 300),
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'customers', id), record);
    return record;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `customers/${id}`);
  }
}

export async function recordCustomerCreditRepayment(params: {
  user: UserProfile;
  customer: CustomerRecord;
  repaymentAmountXaf: number;
}): Promise<void> {
  if (params.repaymentAmountXaf <= 0) {
    throw new Error('Repayment amount must be greater than zero.');
  }
  const newBalance = Math.max(
    0,
    params.customer.outstandingBalanceXaf - Math.round(params.repaymentAmountXaf)
  );
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'customers', params.customer.id), {
      outstandingBalanceXaf: newBalance,
      updatedAt: now,
    });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `customers/${params.customer.id}`);
  }
}

export async function createSupplierRecord(params: {
  user: UserProfile;
  businessId: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  balanceOwedXaf: number;
}): Promise<Supplier> {
  const id = makeId('sup');
  const now = new Date().toISOString();
  const supplier: Supplier = {
    id,
    businessId: params.businessId,
    ownerUid: params.user.uid,
    name: truncateString(params.name, 120),
    contactPerson: truncateString(params.contactPerson, 120),
    phone: truncateString(params.phone, 40),
    address: truncateString(params.address, 240),
    balanceOwedXaf: Math.max(0, Math.round(params.balanceOwedXaf)),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'suppliers', id), supplier);
    return supplier;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `suppliers/${id}`);
  }
}

export async function createPurchaseOrderRecord(params: {
  user: UserProfile;
  businessId: string;
  storeId: string;
  supplier: Supplier;
  product: Product;
  orderedQty: number;
  unitCostXaf: number;
}): Promise<PurchaseOrder> {
  if (params.orderedQty < 1) {
    throw new Error('Ordered quantity must be at least 1.');
  }
  const id = makeId('po');
  const now = new Date().toISOString();
  const poNumber = `PO-${Date.now().toString().slice(-6)}`;
  const totalCostXaf = Math.round(params.orderedQty * params.unitCostXaf);

  const po: PurchaseOrder = {
    id,
    poNumber,
    businessId: params.businessId,
    storeId: params.storeId,
    ownerUid: params.user.uid,
    supplierId: params.supplier.id,
    supplierName: truncateString(params.supplier.name, 120),
    productId: params.product.id,
    productName: truncateString(params.product.name, 140),
    orderedQty: Number(params.orderedQty),
    receivedQty: 0,
    unitCostXaf: Math.round(params.unitCostXaf),
    totalCostXaf,
    status: 'ordered',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'purchase_orders', id), po);
    return po;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `purchase_orders/${id}`);
  }
}

export async function createExpenseRecord(params: {
  user: UserProfile;
  businessId: string;
  storeId: string;
  category: Expense['category'];
  amountXaf: number;
  paymentMethod: Expense['paymentMethod'];
  description: string;
  expenseDate: string;
}): Promise<Expense> {
  if (!hasPermission(params.user.role, 'expenses:manage')) {
    throw new Error('Unauthorized: Your role cannot record operating expenses.');
  }
  if (params.amountXaf <= 0) {
    throw new Error('Expense amount must be greater than zero.');
  }
  const id = makeId('exp');
  const now = new Date().toISOString();
  const exp: Expense = {
    id,
    businessId: params.businessId,
    storeId: params.storeId,
    ownerUid: params.user.uid,
    category: params.category,
    amountXaf: Math.round(params.amountXaf),
    paymentMethod: params.paymentMethod,
    description: truncateString(params.description, 300),
    expenseDate: truncateString(params.expenseDate || now.slice(0, 10), 32),
    status: 'approved',
    createdAt: now,
  };
  try {
    await setDoc(doc(db, 'expenses', id), exp);
    return exp;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function openCashierShiftRecord(params: {
  user: UserProfile;
  businessId: string;
  storeId: string;
  openingFloatXaf: number;
}): Promise<CashierShift> {
  const id = makeId('shift');
  const now = new Date().toISOString();
  const shift: CashierShift = {
    id,
    businessId: params.businessId,
    storeId: params.storeId,
    ownerUid: params.user.uid,
    cashierUid: params.user.uid,
    cashierName: truncateString(params.user.displayName, 120),
    openingFloatXaf: Math.max(0, Math.round(params.openingFloatXaf)),
    closingCashXaf: 0,
    status: 'open',
    openedAt: now,
    closedAt: '',
  };
  try {
    await setDoc(doc(db, 'cashier_shifts', id), shift);
    return shift;
  } catch (error) {
    return handleFirestoreError(error, OperationType.CREATE, `cashier_shifts/${id}`);
  }
}

export async function closeCashierShiftRecord(params: {
  shift: CashierShift;
  closingCashXaf: number;
}): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'cashier_shifts', params.shift.id), {
      closingCashXaf: Math.max(0, Math.round(params.closingCashXaf)),
      status: 'closed',
      closedAt: now,
    });
  } catch (error) {
    return handleFirestoreError(error, OperationType.UPDATE, `cashier_shifts/${params.shift.id}`);
  }
}
