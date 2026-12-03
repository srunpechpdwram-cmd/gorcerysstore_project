import { useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Barcode,
  Clock,
  CreditCard,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import type { PaymentMethod, Product, Sale, SaleLineItem } from '../types/store';
import { ReceiptModal } from './ReceiptModal';

interface CartItem {
  product: Product;
  qty: number;
  discountPct: number;
}

export function PosView() {
  const {
    user,
    store,
    storeId,
    currentStaff,
    lang,
    products,
    customers,
    promotions,
    sales,
    activeShift,
    logAction,
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderDiscountPct, setOrderDiscountPct] = useState<number>(0);
  const [couponInput, setCouponInput] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [resumedSaleId, setResumedSaleId] = useState<string | null>(null);

  // Modals: shift open/close, held sales, quick refund
  const [showShiftModal, setShowShiftModal] = useState<'open' | 'close' | null>(null);
  const [shiftCashInput, setShiftCashInput] = useState<string>('100');
  const [shiftNote, setShiftNote] = useState<string>('');
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const rate = store?.exchangeRateKhr || 4100;
  const vatRate = store?.vatRate ?? 10;

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.isActive) set.add(p.category);
    });
    return ['all', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nameKm || '').toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, searchTerm, selectedCategory]);

  const heldSales = useMemo(() => sales.filter((s) => s.status === 'held'), [sales]);
  const recentCompletedSales = useMemo(
    () => sales.filter((s) => s.status === 'completed').slice(0, 15),
    [sales]
  );

  const addToCart = (product: Product) => {
    if (product.stockQty <= 0) {
      setStatusMessage(
        lang === 'km' ? `${product.nameKm || product.name} អស់ស្តុក!` : `${product.name} is out of stock.`
      );
      return;
    }
    setStatusMessage(null);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].qty < product.stockQty) {
          next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        }
        return next;
      }
      return [...prev, { product, qty: 1, discountPct: 0 }];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = searchTerm.trim().toLowerCase();
    if (!code) return;
    const exact = products.find((p) => p.isActive && p.barcode.toLowerCase() === code);
    if (exact) {
      addToCart(exact);
      setSearchTerm('');
    } else if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0]);
      setSearchTerm('');
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Math.min(item.product.stockQty, item.qty + delta);
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  };

  const activeCoupon = useMemo(() => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return null;
    return promotions.find(
      (pr) => pr.isActive && pr.type === 'coupon' && (pr.code || '').toUpperCase() === code
    );
  }, [couponInput, promotions]);

  const b2g1Promo = useMemo(
    () => promotions.find((pr) => pr.isActive && pr.type === 'buy_x_get_y'),
    [promotions]
  );

  const totals = useMemo(() => {
    let subtotal = 0;
    let costTotal = 0;
    const lineItems: SaleLineItem[] = cart.map((item) => {
      const unitPrice = item.product.sellPrice;
      const lineBeforeDisc = unitPrice * item.qty;
      const lineDisc = lineBeforeDisc * (item.discountPct / 100);
      const lineTotal = Math.max(0, Number((lineBeforeDisc - lineDisc).toFixed(2)));
      subtotal += lineTotal;

      // Apply Buy X Get Y free units if eligible
      let freeQty = 0;
      if (
        b2g1Promo &&
        b2g1Promo.buyQty &&
        b2g1Promo.getQty &&
        item.product.category === 'Beverages' &&
        item.qty >= b2g1Promo.buyQty
      ) {
        freeQty = Math.floor(item.qty / b2g1Promo.buyQty) * b2g1Promo.getQty;
      }
      costTotal += item.product.costPrice * (item.qty + freeQty);

      return {
        productId: item.product.id,
        productName: lang === 'km' && item.product.nameKm ? item.product.nameKm : item.product.name,
        nameKm: item.product.nameKm,
        barcode: item.product.barcode,
        unit: item.product.unit,
        qty: item.qty,
        freeQty,
        unitPrice,
        unitCost: item.product.costPrice,
        discountPct: item.discountPct,
        lineTotal,
      };
    });

    let discountAmount = subtotal * (orderDiscountPct / 100);
    if (activeCoupon && subtotal >= (activeCoupon.minSpend || 0)) {
      discountAmount += subtotal * (activeCoupon.value / 100);
    }
    discountAmount = Math.min(subtotal, Number(discountAmount.toFixed(2)));

    const taxable = Math.max(0, subtotal - discountAmount);
    const taxAmount = Number(((taxable * vatRate) / 100).toFixed(2));
    const total = Number((taxable + taxAmount).toFixed(2));

    return {
      lineItems,
      subtotal: Number(subtotal.toFixed(2)),
      discountAmount,
      taxAmount,
      total,
      costTotal: Number(costTotal.toFixed(2)),
    };
  }, [cart, orderDiscountPct, activeCoupon, b2g1Promo, vatRate, lang]);

  const paidNumeric =
    paymentMethod === 'Credit'
      ? 0
      : paidAmountInput.trim() === ''
        ? totals.total
        : Math.max(0, Number(paidAmountInput) || 0);
  const changeDue = Math.max(0, Number((paidNumeric - totals.total).toFixed(2)));

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId) return;
    const openingCash = Math.max(0, Number(shiftCashInput) || 0);
    const shiftId = `shift_${Date.now()}`;
    const path = `stores/${storeId}/shifts/${shiftId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, path), {
        id: shiftId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        cashierId: user.uid,
        cashierName: currentStaff?.displayName || user.displayName || 'Cashier',
        openingCash,
        expectedCash: openingCash,
        totalSales: 0,
        status: 'open',
        openedAt: serverTimestamp(),
      });
      await batch.commit();
      await logAction('Opened POS shift', 'pos', `Opening float: ${formatUsd(openingCash)}`);
      setShowShiftModal(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || !storeId) return;
    const closingCash = Math.max(0, Number(shiftCashInput) || 0);
    const path = `stores/${storeId}/shifts/${activeShift.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, path), {
        closingCash,
        status: 'closed',
        closedAt: new Date().toISOString(),
        note: shiftNote.slice(0, 240),
      });
      await batch.commit();
      await logAction(
        'Closed POS shift',
        'pos',
        `Expected: ${formatUsd(activeShift.expectedCash)}, Counted: ${formatUsd(closingCash)}`
      );
      setShowShiftModal(null);
      setShiftNote('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCheckout = async (mode: 'completed' | 'held') => {
    if (!user || !store || !storeId || cart.length === 0) return;
    if (mode === 'completed' && paymentMethod === 'Credit' && !selectedCustomerId) {
      setStatusMessage(
        lang === 'km'
          ? 'សូមជ្រើសរើសអតិថិជនសម្រាប់ការទូទាត់ជំពាក់!'
          : 'Select a customer account when checking out on Credit / Debt.'
      );
      return;
    }

    setProcessing(true);
    setStatusMessage(null);

    const saleId = resumedSaleId || `sale_${Date.now()}`;
    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
    const customer = customers.find((c) => c.id === selectedCustomerId);

    const saleDocPayload: Sale = {
      id: saleId,
      ownerId: store.ownerId,
      staffUids: store.staffUids,
      invoiceNumber,
      items: totals.lineItems,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      total: totals.total,
      costTotal: totals.costTotal,
      paymentMethod,
      paidAmount: mode === 'held' ? 0 : paidNumeric,
      changeAmount: mode === 'held' ? 0 : changeDue,
      status: mode,
      customerId: customer?.id || '',
      customerName: customer?.name || '',
      couponCode: activeCoupon?.code || '',
      cashierId: user.uid,
      cashierName: currentStaff?.displayName || user.displayName || 'Cashier',
      shiftId: activeShift?.id || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      const saleRef = doc(db, 'stores', storeId, 'sales', saleId);

      if (resumedSaleId) {
        batch.update(saleRef, {
          items: totals.lineItems,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxAmount: totals.taxAmount,
          total: totals.total,
          costTotal: totals.costTotal,
          paymentMethod,
          paidAmount: mode === 'held' ? 0 : paidNumeric,
          changeAmount: mode === 'held' ? 0 : changeDue,
          status: mode,
          customerId: customer?.id || '',
          customerName: customer?.name || '',
          couponCode: activeCoupon?.code || '',
          shiftId: activeShift?.id || '',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(saleRef, saleDocPayload);
      }

      if (mode === 'completed') {
        for (const item of cart) {
          const freeQty =
            b2g1Promo &&
            b2g1Promo.buyQty &&
            b2g1Promo.getQty &&
            item.product.category === 'Beverages' &&
            item.qty >= b2g1Promo.buyQty
              ? Math.floor(item.qty / b2g1Promo.buyQty) * b2g1Promo.getQty
              : 0;
          const deduct = item.qty + freeQty;
          const prevQty = item.product.stockQty;
          const newQty = Math.max(0, prevQty - deduct);

          batch.update(doc(db, 'stores', storeId, 'products', item.product.id), {
            stockQty: newQty,
            updatedAt: serverTimestamp(),
          });

          const movId = `mov_${Date.now()}_${item.product.id.slice(0, 8)}`;
          batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
            id: movId,
            ownerId: store.ownerId,
            staffUids: store.staffUids,
            productId: item.product.id,
            productName: item.product.name,
            type: 'sale',
            qtyDelta: -deduct,
            previousQty: prevQty,
            newQty,
            reason: `POS Sale ${invoiceNumber}`,
            performedBy: user.uid,
            performedByName: currentStaff?.displayName || user.displayName || 'Cashier',
            createdAt: serverTimestamp(),
          });
        }

        if (activeShift) {
          const cashDelta = paymentMethod === 'Cash' ? totals.total : 0;
          batch.update(doc(db, 'stores', storeId, 'shifts', activeShift.id), {
            expectedCash: Number((activeShift.expectedCash + cashDelta).toFixed(2)),
            totalSales: Number((activeShift.totalSales + totals.total).toFixed(2)),
          });
        }

        if (customer) {
          const earnedPoints = Math.floor(totals.total);
          const nextPoints = customer.loyaltyPoints + earnedPoints;
          const nextTier = nextPoints >= 300 ? 'Gold' : nextPoints >= 100 ? 'Silver' : 'Regular';
          const nextDebt =
            paymentMethod === 'Credit'
              ? Number((customer.debtBalance + totals.total).toFixed(2))
              : customer.debtBalance;
          batch.update(doc(db, 'stores', storeId, 'customers', customer.id), {
            loyaltyPoints: nextPoints,
            tier: nextTier,
            debtBalance: nextDebt,
            totalSpent: Number((customer.totalSpent + totals.total).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      await logAction(
        mode === 'held' ? `Held sale ${invoiceNumber}` : `Completed sale ${invoiceNumber}`,
        'pos',
        `${formatUsd(totals.total)} (${paymentMethod})`
      );

      if (mode === 'completed') {
        setReceiptSale(saleDocPayload);
      } else {
        setStatusMessage(lang === 'km' ? 'បានផ្អាកការលក់រួចរាល់' : 'Sale placed on hold.');
      }

      setCart([]);
      setOrderDiscountPct(0);
      setCouponInput('');
      setPaidAmountInput('');
      setSelectedCustomerId('');
      setResumedSaleId(null);
      searchInputRef.current?.focus();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `stores/${storeId}/sales/${saleId}`);
    } finally {
      setProcessing(false);
    }
  };

  const handleResumeHeld = (held: Sale) => {
    const restored: CartItem[] = [];
    for (const line of held.items) {
      const prod = products.find((p) => p.id === line.productId);
      if (prod) {
        restored.push({ product: prod, qty: line.qty, discountPct: line.discountPct });
      }
    }
    setCart(restored);
    setResumedSaleId(held.id);
    setSelectedCustomerId(held.customerId || '');
    setCouponInput(held.couponCode || '');
    setShowHeldModal(false);
  };

  const handleReturnSale = async (sale: Sale) => {
    if (!user || !store || !storeId) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'sales', sale.id), {
        status: 'returned',
        updatedAt: serverTimestamp(),
      });

      for (const item of sale.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const restoreQty = item.qty + (item.freeQty || 0);
        const newQty = prod.stockQty + restoreQty;
        batch.update(doc(db, 'stores', storeId, 'products', prod.id), {
          stockQty: newQty,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov_ret_${Date.now()}_${prod.id.slice(0, 6)}`;
        batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
          id: movId,
          ownerId: store.ownerId,
          staffUids: store.staffUids,
          productId: prod.id,
          productName: prod.name,
          type: 'return_sale',
          qtyDelta: restoreQty,
          previousQty: prod.stockQty,
          newQty,
          reason: `Refund ${sale.invoiceNumber}`,
          performedBy: user.uid,
          performedByName: currentStaff?.displayName || user.displayName || 'Staff',
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await logAction(`Refunded invoice ${sale.invoiceNumber}`, 'pos', formatUsd(sale.total));
      setShowRefundModal(false);
      setStatusMessage(
        lang === 'km'
          ? `បានប្រគល់ទំនិញវិក្កយបត្រ ${sale.invoiceNumber} រួចរាល់`
          : `Refund processed for ${sale.invoiceNumber}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/sales/${sale.id}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* POS Shift & Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs">
          <Clock className="w-4 h-4 text-slate-500" />
          {activeShift ? (
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              {t(lang, 'shiftOpen')} · {activeShift.cashierName} ·{' '}
              <span className="font-mono-tabular">{formatUsd(activeShift.totalSales)}</span>
            </span>
          ) : (
            <span className="font-medium text-amber-700 dark:text-amber-400">
              {t(lang, 'shiftClosed')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShiftCashInput(activeShift ? String(activeShift.expectedCash) : '100');
              setShowShiftModal(activeShift ? 'close' : 'open');
            }}
            className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {activeShift ? t(lang, 'closeShift') : t(lang, 'openShift')}
          </button>

          <button
            onClick={() => setShowHeldModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>
              {t(lang, 'resumeHeld')} ({heldSales.length})
            </span>
          </button>

          <button
            onClick={() => setShowRefundModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'km' ? 'ប្រគល់ទំនិញវិញ' : 'Return / Refund'}</span>
          </button>
        </div>
      </div>

      {/* Main Split POS Terminal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Product Picker + Barcode Scanner */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="relative">
              <Barcode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder={t(lang, 'scanBarcode')}
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat === 'all' ? t(lang, 'all') : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((p) => {
              const outOfStock = p.stockQty <= 0;
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={outOfStock}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 rounded-xl overflow-hidden transition-colors flex flex-col disabled:opacity-50 cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ShoppingBag className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2 w-full">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                        {lang === 'km' && p.nameKm ? p.nameKm : p.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                        {p.stockQty} {p.unit} · {p.barcode.slice(-4)}
                      </p>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                        {formatUsd(p.sellPrice)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {formatKhr(p.sellPrice, rate)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Cart & Payment */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 lg:sticky lg:top-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'cart')} ({cart.reduce((s, i) => s + i.qty, 0)})
            </h3>
            {cart.length > 0 && (
              <button
                onClick={() => {
                  setCart([]);
                  setResumedSaleId(null);
                }}
                className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                {lang === 'km' ? 'សម្អាត' : 'Clear'}
              </button>
            )}
          </div>

          {statusMessage && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
              {statusMessage}
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t(lang, 'emptyCart')}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
              {cart.map((item) => (
                <div key={item.product.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {lang === 'km' && item.product.nameKm ? item.product.nameKm : item.product.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {formatUsd(item.product.sellPrice)} / {item.product.unit}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => updateCartQty(item.product.id, -1)}
                      className="w-7 h-7 flex items-center justify-center rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-semibold font-mono-tabular">
                      {item.qty}
                    </span>
                    <button
                      onClick={() => updateCartQty(item.product.id, 1)}
                      className="w-7 h-7 flex items-center justify-center rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        setCart((prev) => prev.filter((c) => c.product.id !== item.product.id))
                      }
                      className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer, Coupon, Discount */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="">
                {lang === 'km' ? 'អតិថិជនទូទៅ (Walk-in)' : 'Walk-in Customer'}
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.tier} · {c.loyaltyPoints} pts)
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon (e.g. PHSAR10)"
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={orderDiscountPct || ''}
                onChange={(e) =>
                  setOrderDiscountPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                placeholder={`${t(lang, 'discount')} %`}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
          </div>

          {/* Totals */}
          <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800 font-mono-tabular">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t(lang, 'subtotal')}</span>
              <span>{formatUsd(totals.subtotal)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>{t(lang, 'discount')}</span>
                <span>-{formatUsd(totals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>
                {t(lang, 'vat')} ({vatRate}%)
              </span>
              <span>{formatUsd(totals.taxAmount)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-100 dark:border-slate-800">
              <span>{t(lang, 'total')}</span>
              <div className="text-right">
                <div>{formatUsd(totals.total)}</div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {formatKhr(totals.total, rate)}
                </div>
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'Cash', label: t(lang, 'cash'), icon: Wallet },
                  { id: 'ABA/KHQR', label: t(lang, 'khqr'), icon: QrCode },
                  { id: 'Card', label: t(lang, 'card'), icon: CreditCard },
                  { id: 'Credit', label: t(lang, 'creditDebt'), icon: Clock },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      paymentMethod === m.id
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'Cash' && cart.length > 0 && (
              <div className="space-y-1.5">
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder={`${t(lang, 'receivedAmount')} (${formatUsd(totals.total)})`}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
                {changeDue > 0 && (
                  <div className="flex justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                    <span>{t(lang, 'changeDue')}</span>
                    <span>
                      {formatUsd(changeDue)} · {formatKhr(changeDue, rate)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'ABA/KHQR' && cart.length > 0 && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                <div className="w-12 h-12 rounded bg-white border border-slate-200 flex items-center justify-center shrink-0">
                  <QrCode className="w-8 h-8 text-slate-900" />
                </div>
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {store?.name} KHQR
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {formatUsd(totals.total)} / {formatKhr(totals.total, rate)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Checkout Actions */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              disabled={cart.length === 0 || processing}
              onClick={() => handleCheckout('held')}
              className="col-span-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              <PauseCircle className="w-4 h-4" />
              <span className="truncate">{t(lang, 'holdSale')}</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0 || processing}
              onClick={() => handleCheckout('completed')}
              className="col-span-2 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-50 transition-colors cursor-pointer"
            >
              {processing ? '...' : t(lang, 'payNow')}
            </button>
          </div>
        </div>
      </div>

      {/* Shift Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={showShiftModal === 'open' ? handleOpenShift : handleCloseShift}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {showShiftModal === 'open' ? t(lang, 'openShift') : t(lang, 'closeShift')}
            </h3>
            {showShiftModal === 'close' && activeShift && (
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 font-mono-tabular">
                <p>Opening Cash: {formatUsd(activeShift.openingCash)}</p>
                <p>Total Shift Sales: {formatUsd(activeShift.totalSales)}</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Expected Cash Drawer: {formatUsd(activeShift.expectedCash)}
                </p>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {showShiftModal === 'open'
                  ? lang === 'km'
                    ? 'ប្រាក់ដើមគ្រាក្នុងថត (USD)'
                    : 'Opening Cash Float (USD)'
                  : lang === 'km'
                    ? 'រាប់សាច់ប្រាក់ជាក់ស្តែង (USD)'
                    : 'Actual Counted Cash (USD)'}
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={shiftCashInput}
                onChange={(e) => setShiftCashInput(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
              />
            </div>
            {showShiftModal === 'close' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'km' ? 'កំណត់ចំណាំ' : 'Closing Note'}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowShiftModal(null)}
                className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Held Sales Modal */}
      {showHeldModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t(lang, 'resumeHeld')}
            </h3>
            {heldSales.length === 0 ? (
              <p className="text-sm text-slate-500">{t(lang, 'noData')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {heldSales.map((h) => (
                  <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold font-mono-tabular">{h.invoiceNumber}</p>
                      <p className="text-xs text-slate-500">
                        {h.items.length} items · {formatUsd(h.total)}
                      </p>
                    </div>
                    <button
                      onClick={() => handleResumeHeld(h)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      {lang === 'km' ? 'បន្តលក់' : 'Resume'}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => setShowHeldModal(false)}
                className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Refund Modal */}
      {showRefundModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'km' ? 'ប្រគល់ទំនិញវិញ (Return/Refund)' : 'Process Return / Refund'}
            </h3>
            {recentCompletedSales.length === 0 ? (
              <p className="text-sm text-slate-500">{t(lang, 'noData')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {recentCompletedSales.map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold font-mono-tabular">{s.invoiceNumber}</p>
                      <p className="text-xs text-slate-500">
                        {s.paymentMethod} · {formatUsd(s.total)} · {s.items.length} items
                      </p>
                    </div>
                    <button
                      onClick={() => handleReturnSale(s)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                    >
                      {lang === 'km' ? 'ប្រគល់វិញ' : 'Refund'}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button
                onClick={() => setShowRefundModal(false)}
                className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptSale && <ReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />}
    </div>
  );
}
