import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { navigateTo } from '../lib/router';
import {
  buildInitialOwnerStaff,
  buildInitialStore,
  buildSeedCustomers,
  buildSeedExpenses,
  buildSeedProducts,
  buildSeedPromotions,
  buildSeedSuppliers,
} from '../lib/seedData';
import type {
  AuditLog,
  Customer,
  Expense,
  InventoryMovement,
  LanguageCode,
  ModuleKey,
  Product,
  Promotion,
  PurchaseOrder,
  Sale,
  Shift,
  StaffMember,
  StoreConfig,
  Supplier,
  UserRole,
} from '../types/store';
import { ROLE_DEFAULT_PERMISSIONS, sanitizeId } from '../types/store';

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  storeReady: boolean;
  store: StoreConfig | null;
  storeId: string | null;
  currentStaff: StaffMember | null;
  effectiveRole: UserRole;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  staff: StaffMember[];
  products: Product[];
  movements: InventoryMovement[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  customers: Customer[];
  sales: Sale[];
  shifts: Shift[];
  promotions: Promotion[];
  expenses: Expense[];
  auditLogs: AuditLog[];
  activeShift: Shift | null;
  /** True once a verified user is signed in. */
  isAuthenticated: boolean;
  signIn: (remember?: boolean) => Promise<void>;
  signInWithEmail: (email: string, password: string, remember: boolean) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  hasPermission: (module: ModuleKey) => boolean;
  logAction: (action: string, module: string, details?: string) => Promise<void>;
  refreshError: string | null;
  clearError: () => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [storeReady, setStoreReady] = useState(false);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [store, setStore] = useState<StoreConfig | null>(null);
  const [lang, setLangState] = useState<LanguageCode>('km');
  const [darkMode, setDarkModeState] = useState<boolean>(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('phsarpro_theme');
    if (savedTheme === 'dark') {
      setDarkModeState(true);
      document.documentElement.classList.add('dark');
    }
    const savedLang = localStorage.getItem('phsarpro_lang');
    if (savedLang === 'en' || savedLang === 'km') {
      setLangState(savedLang);
    }
  }, []);

  const setDarkMode = (dark: boolean) => {
    setDarkModeState(dark);
    localStorage.setItem('phsarpro_theme', dark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', dark);
  };

  const setLang = (next: LanguageCode) => {
    setLangState(next);
    localStorage.setItem('phsarpro_lang', next);
  };

  useEffect(() => {
    // Fires on login, logout, page refresh (session restore) and when Firebase can no longer
    // refresh the ID token (account disabled/deleted, session revoked) -> user becomes null.
    const unsub = onAuthStateChanged(auth, (rawUser) => {
      // Firestore rules require email_verified, so an unverified password account is treated
      // as signed out instead of letting it hit permission errors.
      const firebaseUser = rawUser && rawUser.emailVerified ? rawUser : null;
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setStoreId(null);
        setStore(null);
        setStoreReady(false);
        setStaff([]);
        setProducts([]);
        setMovements([]);
        setSuppliers([]);
        setPurchases([]);
        setCustomers([]);
        setSales([]);
        setShifts([]);
        setPromotions([]);
        setExpenses([]);
        setAuditLogs([]);
      }
    });
    return unsub;
  }, []);

  // Discover or bootstrap store for authenticated user
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    async function resolveOrCreateStore(currentUser: User) {
      setStoreReady(false);
      try {
        const storesRef = collection(db, 'stores');
        const q = query(storesRef, where('staffUids', 'array-contains', currentUser.uid));
        const snap = await getDocs(q);

        if (!snap.empty) {
          if (!cancelled) {
            const foundDoc = snap.docs[0];
            setStoreId(foundDoc.id);
            setStore(foundDoc.data() as StoreConfig);
            setStoreReady(true);
          }
          return;
        }

        // Bootstrap personal store workspace for this user
        const newStoreId = `store_${sanitizeId(currentUser.uid)}`;
        const storePayload = buildInitialStore(
          newStoreId,
          currentUser.uid,
          currentUser.email || 'owner@phsarpro.local'
        );

        await setDoc(doc(db, 'stores', newStoreId), storePayload);

        // Seed owner staff record + initial catalog, suppliers, customers, promos, expenses
        const batch = writeBatch(db);
        const ownerStaff = buildInitialOwnerStaff(
          currentUser.uid,
          currentUser.displayName || 'Store Owner',
          currentUser.email || 'owner@phsarpro.local'
        );
        batch.set(doc(db, 'stores', newStoreId, 'staff', currentUser.uid), ownerStaff);

        for (const p of buildSeedProducts(currentUser.uid)) {
          batch.set(doc(db, 'stores', newStoreId, 'products', p.id), p);
        }
        for (const s of buildSeedSuppliers(currentUser.uid)) {
          batch.set(doc(db, 'stores', newStoreId, 'suppliers', s.id), s);
        }
        for (const c of buildSeedCustomers(currentUser.uid)) {
          batch.set(doc(db, 'stores', newStoreId, 'customers', c.id), c);
        }
        for (const pr of buildSeedPromotions(currentUser.uid)) {
          batch.set(doc(db, 'stores', newStoreId, 'promotions', pr.id), pr);
        }
        for (const ex of buildSeedExpenses(currentUser.uid)) {
          batch.set(doc(db, 'stores', newStoreId, 'expenses', ex.id), ex);
        }

        const bootLogId = `log_boot_${Date.now()}`;
        batch.set(doc(db, 'stores', newStoreId, 'auditLogs', bootLogId), {
          id: bootLogId,
          ownerId: currentUser.uid,
          staffUids: [currentUser.uid],
          actorId: currentUser.uid,
          actorName: currentUser.displayName || 'Store Owner',
          actorRole: 'Owner',
          action: 'Store Initialized',
          module: 'settings',
          details: 'Created initial grocery catalog, suppliers, customers, and POS settings.',
          createdAt: serverTimestamp(),
        });

        await batch.commit();

        if (!cancelled) {
          setStoreId(newStoreId);
          setStoreReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setRefreshError(err instanceof Error ? err.message : String(err));
          setStoreReady(true);
        }
      }
    }

    void resolveOrCreateStore(user);
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Attach real-time Firestore listeners once storeId and auth are ready
  useEffect(() => {
    if (!authReady || !user || !storeId) return;

    const uid = user.uid;
    const isAdminEmail = user.email === 'srunpechtube@gmail.com' && user.emailVerified;

    const unsubStore = onSnapshot(
      doc(db, 'stores', storeId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as StoreConfig;
          setStore(data);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `stores/${storeId}`)
    );

    function subscribeSubcollection<T>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      useOwnerFilter = false
    ) {
      const colPath = `stores/${storeId}/${subName}`;
      const colRef = collection(db, colPath);
      const q = isAdminEmail
        ? colRef
        : useOwnerFilter
          ? query(colRef, where('ownerId', '==', uid))
          : query(colRef, where('staffUids', 'array-contains', uid));

      return onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => d.data() as T);
          setter(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colPath)
      );
    }

    const unsubs = [
      unsubStore,
      subscribeSubcollection<StaffMember>('staff', setStaff, true),
      subscribeSubcollection<Product>('products', setProducts),
      subscribeSubcollection<InventoryMovement>('inventoryMovements', setMovements),
      subscribeSubcollection<Supplier>('suppliers', setSuppliers),
      subscribeSubcollection<PurchaseOrder>('purchases', setPurchases),
      subscribeSubcollection<Customer>('customers', setCustomers),
      subscribeSubcollection<Sale>('sales', setSales),
      subscribeSubcollection<Shift>('shifts', setShifts),
      subscribeSubcollection<Promotion>('promotions', setPromotions),
      subscribeSubcollection<Expense>('expenses', setExpenses),
      subscribeSubcollection<AuditLog>('auditLogs', setAuditLogs),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, storeId]);

  const currentStaff = useMemo(() => {
    if (!user) return null;
    return staff.find((s) => s.uid === user.uid) ?? null;
  }, [staff, user]);

  const actualRole: UserRole = currentStaff?.role ?? 'Owner';
  const effectiveRole: UserRole = previewRole ?? actualRole;

  const hasPermission = (module: ModuleKey): boolean => {
    if (previewRole) {
      return ROLE_DEFAULT_PERMISSIONS[previewRole].includes(module);
    }
    if (currentStaff?.permissions && currentStaff.permissions.length > 0) {
      return currentStaff.permissions.includes(module) || module === 'profile';
    }
    return ROLE_DEFAULT_PERMISSIONS[actualRole].includes(module);
  };

  const activeShift = useMemo(() => {
    if (!user) return null;
    return (
      shifts.find((s) => s.status === 'open' && s.cashierId === user.uid) ||
      shifts.find((s) => s.status === 'open') ||
      null
    );
  }, [shifts, user]);

  const logAction = async (action: string, module: string, details?: string) => {
    if (!user || !store || !storeId) return;
    const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'stores', storeId, 'auditLogs', logId), {
        id: logId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        actorId: user.uid,
        actorName: user.displayName || currentStaff?.displayName || 'Staff',
        actorRole: actualRole,
        action: action.slice(0, 120),
        module: module.slice(0, 60),
        details: (details || '').slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${storeId}/auditLogs/${logId}`);
    }
  };

  // "Remember me": keep the session across browser restarts (local) or only for this tab (session).
  const applyPersistence = (remember: boolean) =>
    setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);

  const signIn = async (remember = true) => {
    setRefreshError(null);
    await applyPersistence(remember);
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string, remember: boolean) => {
    setRefreshError(null);
    await applyPersistence(remember);
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (!cred.user.emailVerified) {
      // Send (or re-send) the verification link, then end the session until it is confirmed.
      await sendEmailVerification(cred.user).catch(() => undefined);
      await firebaseSignOut(auth);
      const err = new Error('Email not verified');
      (err as Error & { code: string }).code = 'auth/email-not-verified';
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const signOut = async () => {
    setPreviewRole(null);
    await firebaseSignOut(auth);
    // Replace (not push) so Back cannot return to a protected page entry.
    navigateTo('/login', true);
  };

  return (
    <StoreContext.Provider
      value={{
        user,
        authReady,
        storeReady,
        store,
        storeId,
        currentStaff,
        effectiveRole,
        previewRole,
        setPreviewRole,
        lang,
        setLang,
        darkMode,
        setDarkMode,
        staff,
        products,
        movements,
        suppliers,
        purchases,
        customers,
        sales,
        shifts,
        promotions,
        expenses,
        auditLogs,
        activeShift,
        isAuthenticated: !!user,
        signIn,
        signInWithEmail,
        resetPassword,
        signOut,
        hasPermission,
        logAction,
        refreshError,
        clearError: () => setRefreshError(null),
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}

export { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch };
