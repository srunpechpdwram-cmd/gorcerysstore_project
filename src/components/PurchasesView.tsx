import { useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, DollarSign, Plus, RotateCcw, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd, t } from '../lib/i18n';
import type { PurchaseLineItem, PurchaseOrder } from '../types/store';

export function PurchasesView() {
  const { user, store, storeId, currentStaff, lang, suppliers, products, purchases, logAction } =
    useStore();
  const [showCreate, setShowCreate] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qty, setQty] = useState('10');
  const [unitCost, setUnitCost] = useState('1.50');
  const [draftItems, setDraftItems] = useState<PurchaseLineItem[]>([]);
  const [note, setNote] = useState('');

  const addDraftLine = () => {
    const prod = products.find((p) => p.id === (selectedProdId || products[0]?.id));
    if (!prod) return;
    const q = Math.max(1, Number(qty) || 1);
    const c = Math.max(0, Number(unitCost) || prod.costPrice);
    setDraftItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        qty: q,
        unitCost: c,
        lineTotal: Number((q * c).toFixed(2)),
      },
    ]);
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId || draftItems.length === 0) return;
    const sup = suppliers.find((s) => s.id === (supplierId || suppliers[0]?.id));
    if (!sup) return;

    const poId = `po_${Date.now()}`;
    const poNumber = `PO-${Date.now().toString().slice(-6)}`;
    const totalAmount = Number(draftItems.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
    const path = `stores/${storeId}/purchases/${poId}`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, path), {
        id: poId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        poNumber,
        supplierId: sup.id,
        supplierName: sup.name,
        items: draftItems,
        totalAmount,
        paidAmount: 0,
        status: 'pending',
        note: note.slice(0, 300),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await logAction(`Created PO ${poNumber}`, 'purchases', `${sup.name} · ${formatUsd(totalAmount)}`);
      setDraftItems([]);
      setNote('');
      setShowCreate(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleReceivePo = async (po: PurchaseOrder) => {
    if (!user || !store || !storeId || po.status !== 'pending') return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'purchases', po.id), {
        status: 'received',
        updatedAt: serverTimestamp(),
      });

      for (const item of po.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const newQty = prod.stockQty + item.qty;
        batch.update(doc(db, 'stores', storeId, 'products', prod.id), {
          stockQty: newQty,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov_po_${Date.now()}_${prod.id.slice(0, 6)}`;
        batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
          id: movId,
          ownerId: store.ownerId,
          staffUids: store.staffUids,
          productId: prod.id,
          productName: prod.name,
          type: 'purchase',
          qtyDelta: item.qty,
          previousQty: prod.stockQty,
          newQty,
          reason: `Received ${po.poNumber}`,
          performedBy: user.uid,
          performedByName: currentStaff?.displayName || user.displayName || 'Staff',
          createdAt: serverTimestamp(),
        });
      }

      const sup = suppliers.find((s) => s.id === po.supplierId);
      if (sup) {
        batch.update(doc(db, 'stores', storeId, 'suppliers', sup.id), {
          payableBalance: Number((sup.payableBalance + po.totalAmount).toFixed(2)),
          totalPurchased: Number((sup.totalPurchased + po.totalAmount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await logAction(`Received goods for ${po.poNumber}`, 'purchases', formatUsd(po.totalAmount));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/purchases/${po.id}`);
    }
  };

  const handlePayPo = async (po: PurchaseOrder) => {
    if (!storeId) return;
    const due = Math.max(0, Number((po.totalAmount - po.paidAmount).toFixed(2)));
    if (due <= 0) return;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'purchases', po.id), {
        paidAmount: po.totalAmount,
        updatedAt: serverTimestamp(),
      });
      const sup = suppliers.find((s) => s.id === po.supplierId);
      if (sup) {
        batch.update(doc(db, 'stores', storeId, 'suppliers', sup.id), {
          payableBalance: Math.max(0, Number((sup.payableBalance - due).toFixed(2))),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await logAction(`Paid supplier for ${po.poNumber}`, 'purchases', formatUsd(due));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/purchases/${po.id}`);
    }
  };

  const handleReturnToSupplier = async (po: PurchaseOrder) => {
    if (!user || !store || !storeId || po.status !== 'received') return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'purchases', po.id), {
        status: 'returned',
        updatedAt: serverTimestamp(),
      });
      for (const item of po.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const newQty = Math.max(0, prod.stockQty - item.qty);
        batch.update(doc(db, 'stores', storeId, 'products', prod.id), {
          stockQty: newQty,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov_pret_${Date.now()}_${prod.id.slice(0, 6)}`;
        batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
          id: movId,
          ownerId: store.ownerId,
          staffUids: store.staffUids,
          productId: prod.id,
          productName: prod.name,
          type: 'return_supplier',
          qtyDelta: -(prod.stockQty - newQty),
          previousQty: prod.stockQty,
          newQty,
          reason: `Returned ${po.poNumber} to supplier`,
          performedBy: user.uid,
          performedByName: currentStaff?.displayName || user.displayName || 'Staff',
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await logAction(`Returned ${po.poNumber} to supplier`, 'purchases');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${storeId}/purchases/${po.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'purchases')}
        </h2>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'createPurchase')}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">PO #</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'suppliers')}</th>
              <th className="py-3 px-4 font-medium text-right">Total</th>
              <th className="py-3 px-4 font-medium text-right">Paid</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'status')}</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {purchases.map((po) => (
              <tr key={po.id}>
                <td className="py-3 px-4 font-mono-tabular font-semibold">{po.poNumber}</td>
                <td className="py-3 px-4">{po.supplierName}</td>
                <td className="py-3 px-4 text-right font-mono-tabular">{formatUsd(po.totalAmount)}</td>
                <td className="py-3 px-4 text-right font-mono-tabular">{formatUsd(po.paidAmount)}</td>
                <td className="py-3 px-4 font-medium">{po.status}</td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    {po.status === 'pending' && (
                      <button
                        onClick={() => handleReceivePo(po)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{t(lang, 'receiveGoods')}</span>
                      </button>
                    )}
                    {po.paidAmount < po.totalAmount && (
                      <button
                        onClick={() => handlePayPo(po)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded text-[11px] font-medium cursor-pointer"
                      >
                        <DollarSign className="w-3 h-3" />
                        <span>{t(lang, 'paySupplier')}</span>
                      </button>
                    )}
                    {po.status === 'received' && (
                      <button
                        onClick={() => handleReturnToSupplier(po)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-red-600 rounded text-[11px] font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{t(lang, 'returnToSupplier')}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {purchases.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500">{t(lang, 'noData')}</div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePo}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'createPurchase')}
              </h3>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Supplier</label>
              <select
                value={supplierId || suppliers[0]?.id || ''}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-6">
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Product</label>
                <select
                  value={selectedProdId || products[0]?.id || ''}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Cost $</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div className="col-span-2">
                <button
                  type="button"
                  onClick={addDraftLine}
                  className="w-full py-2 bg-slate-800 text-white rounded-lg font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {draftItems.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
                {draftItems.map((line, i) => (
                  <div key={i} className="flex justify-between font-mono-tabular">
                    <span>
                      {line.productName} × {line.qty}
                    </span>
                    <span>{formatUsd(line.lineTotal)}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between font-bold">
                  <span>Total</span>
                  <span>
                    {formatUsd(draftItems.reduce((s, i) => s + i.lineTotal, 0))}
                  </span>
                </div>
              </div>
            )}

            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Purchase note..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                disabled={draftItems.length === 0}
                className="px-4 py-2 font-semibold text-white bg-emerald-700 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
