import { useMemo, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ArrowLeftRight, ClipboardCheck, History, PackageMinus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { t } from '../lib/i18n';
import type { MovementType } from '../types/store';

type InvTab = 'stock' | 'adjust' | 'transfer' | 'stocktake' | 'history';

export function InventoryView() {
  const { user, store, storeId, currentStaff, lang, products, movements, logAction } = useStore();
  const [tab, setTab] = useState<InvTab>('stock');
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState<'adjustment_lost' | 'adjustment_damaged' | 'adjustment_expired'>('adjustment_damaged');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('');

  const [txProductId, setTxProductId] = useState('');
  const [fromBranch, setFromBranch] = useState('branch_main');
  const [toBranch, setToBranch] = useState('branch_wh');
  const [txQty, setTxQty] = useState('5');

  const [countMap, setCountMap] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const branches = store?.branches || [
    { id: 'branch_main', name: 'Main Store', address: '', isMain: true },
    { id: 'branch_wh', name: 'Warehouse', address: '', isMain: false },
  ];

  const sortedMovements = useMemo(() => [...movements].reverse(), [movements]);

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId) return;
    const prod = products.find((p) => p.id === adjProductId) || products[0];
    if (!prod) return;
    const deltaAbs = Math.max(1, Number(adjQty) || 1);
    const newQty = Math.max(0, prod.stockQty - deltaAbs);
    const movId = `mov_adj_${Date.now()}`;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'products', prod.id), {
        stockQty: newQty,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
        id: movId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        productId: prod.id,
        productName: prod.name,
        type: adjType as MovementType,
        qtyDelta: -(prod.stockQty - newQty),
        previousQty: prod.stockQty,
        newQty,
        reason: adjReason.slice(0, 240) || adjType,
        performedBy: user.uid,
        performedByName: currentStaff?.displayName || user.displayName || 'Staff',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await logAction(`Stock adjustment (${adjType}) on ${prod.name}`, 'inventory', `Qty: -${deltaAbs}`);
      setFeedback(lang === 'km' ? 'បានកែតម្រូវស្តុករួចរាល់' : 'Stock adjustment saved.');
      setAdjReason('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `stores/${storeId}/inventoryMovements/${movId}`);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId) return;
    const prod = products.find((p) => p.id === txProductId) || products[0];
    if (!prod) return;
    const qty = Math.max(1, Number(txQty) || 1);
    const movId = `mov_tx_${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'stores', storeId, 'products', prod.id), {
        branchId: toBranch,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
        id: movId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        productId: prod.id,
        productName: prod.name,
        type: 'transfer',
        qtyDelta: 0,
        previousQty: prod.stockQty,
        newQty: prod.stockQty,
        fromBranch,
        toBranch,
        reason: `Transferred ${qty} ${prod.unit}`,
        performedBy: user.uid,
        performedByName: currentStaff?.displayName || user.displayName || 'Staff',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      await logAction(`Transferred ${prod.name}`, 'inventory', `${fromBranch} -> ${toBranch}`);
      setFeedback(lang === 'km' ? 'បានផ្ទេរស្តុករួចរាល់' : 'Branch stock transfer recorded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `stores/${storeId}/inventoryMovements/${movId}`);
    }
  };

  const handleStocktakeCommit = async () => {
    if (!user || !store || !storeId) return;
    const batch = writeBatch(db);
    let changes = 0;

    for (const p of products) {
      const raw = countMap[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const counted = Math.max(0, Number(raw));
      if (Number.isNaN(counted) || counted === p.stockQty) continue;

      batch.update(doc(db, 'stores', storeId, 'products', p.id), {
        stockQty: counted,
        updatedAt: serverTimestamp(),
      });
      const movId = `mov_st_${Date.now()}_${p.id.slice(0, 6)}`;
      batch.set(doc(db, 'stores', storeId, 'inventoryMovements', movId), {
        id: movId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        productId: p.id,
        productName: p.name,
        type: 'stocktake',
        qtyDelta: counted - p.stockQty,
        previousQty: p.stockQty,
        newQty: counted,
        reason: 'Physical Stocktake Reconciliation',
        performedBy: user.uid,
        performedByName: currentStaff?.displayName || user.displayName || 'Staff',
        createdAt: serverTimestamp(),
      });
      changes++;
    }

    if (changes > 0) {
      await batch.commit();
      await logAction('Completed physical stocktake', 'inventory', `${changes} products reconciled`);
      setCountMap({});
      setFeedback(
        lang === 'km'
          ? `បានផ្ទៀងផ្ទាត់រាប់ស្តុក ${changes} មុខរួចរាល់`
          : `Reconciled ${changes} product counts.`
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'inventory')}
        </h2>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'stock', label: lang === 'km' ? 'ស្តុកបច្ចុប្បន្ន' : 'Current Stock', icon: ClipboardCheck },
              { id: 'adjust', label: t(lang, 'stockAdjustment'), icon: PackageMinus },
              { id: 'transfer', label: t(lang, 'stockTransfer'), icon: ArrowLeftRight },
              { id: 'stocktake', label: t(lang, 'stocktake'), icon: ClipboardCheck },
              { id: 'history', label: t(lang, 'movementHistory'), icon: History },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {tab === 'stock' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4 font-medium">{lang === 'km' ? 'ផលិតផល' : 'Product'}</th>
                <th className="py-3 px-4 font-medium">{lang === 'km' ? 'សាខា/ឃ្លាំង' : 'Branch'}</th>
                <th className="py-3 px-4 font-medium text-right">{lang === 'km' ? 'ស្តុកបច្ចុប្បន្ន' : 'In Stock'}</th>
                <th className="py-3 px-4 font-medium text-right">{t(lang, 'reorderLevel')}</th>
                <th className="py-3 px-4 font-medium">{t(lang, 'status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => {
                const isLow = p.stockQty <= p.reorderLevel;
                return (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {lang === 'km' && p.nameKm ? p.nameKm : p.name}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {branches.find((b) => b.id === p.branchId)?.name || p.branchId || 'Main Store'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                      {p.stockQty} {p.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-500">
                      {p.reorderLevel} {p.unit}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          isLow
                            ? 'text-red-600 dark:text-red-400 font-medium'
                            : 'text-emerald-700 dark:text-emerald-400 font-medium'
                        }
                      >
                        {isLow
                          ? lang === 'km'
                            ? 'ជិតអស់ស្តុក'
                            : 'Low Stock'
                          : lang === 'km'
                            ? 'ស្តុកគ្រប់គ្រាន់'
                            : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'adjust' && (
        <form
          onSubmit={handleAdjustment}
          className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'stockAdjustment')}
          </h3>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Product</label>
            <select
              value={adjProductId || products[0]?.id || ''}
              onChange={(e) => setAdjProductId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty} {p.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Reason Type</label>
              <select
                value={adjType}
                onChange={(e) =>
                  setAdjType(
                    e.target.value as 'adjustment_lost' | 'adjustment_damaged' | 'adjustment_expired'
                  )
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <option value="adjustment_lost">{lang === 'km' ? 'បាត់ (Lost)' : 'Lost'}</option>
                <option value="adjustment_damaged">{lang === 'km' ? 'ខូច (Damaged)' : 'Damaged'}</option>
                <option value="adjustment_expired">{lang === 'km' ? 'ផុតកំណត់ (Expired)' : 'Expired'}</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Quantity Deducted</label>
              <input
                type="number"
                min={1}
                required
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Notes</label>
            <input
              type="text"
              maxLength={240}
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Optional explanation..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            {t(lang, 'save')}
          </button>
        </form>
      )}

      {tab === 'transfer' && (
        <form
          onSubmit={handleTransfer}
          className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'stockTransfer')}
          </h3>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Product</label>
            <select
              value={txProductId || products[0]?.id || ''}
              onChange={(e) => setTxProductId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty} {p.unit})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">From Branch</label>
              <select
                value={fromBranch}
                onChange={(e) => setFromBranch(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">To Branch</label>
              <select
                value={toBranch}
                onChange={(e) => setToBranch(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Qty</label>
              <input
                type="number"
                min={1}
                value={txQty}
                onChange={(e) => setTxQty(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            {t(lang, 'save')}
          </button>
        </form>
      )}

      {tab === 'stocktake' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t(lang, 'stocktake')}
            </h3>
            <button
              onClick={handleStocktakeCommit}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              {lang === 'km' ? 'រក្សាទុកការរាប់ស្តុក' : 'Apply Stocktake Counts'}
            </button>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-3 font-medium">Product</th>
                <th className="py-2.5 px-3 font-medium text-right">System Qty</th>
                <th className="py-2.5 px-3 font-medium text-right">Physical Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3 font-medium">{p.name}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular">
                    {p.stockQty} {p.unit}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <input
                      type="number"
                      min={0}
                      placeholder={String(p.stockQty)}
                      value={countMap[p.id] ?? ''}
                      onChange={(e) => setCountMap({ ...countMap, [p.id]: e.target.value })}
                      className="w-24 px-2 py-1 text-right bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono-tabular"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium text-right">Change</th>
                <th className="py-3 px-4 font-medium text-right">New Qty</th>
                <th className="py-3 px-4 font-medium">Staff / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedMovements.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-4 font-medium">{m.productName}</td>
                  <td className="py-3 px-4 text-slate-500">{m.type}</td>
                  <td
                    className={`py-3 px-4 text-right font-mono-tabular font-semibold ${
                      m.qtyDelta < 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">{m.newQty}</td>
                  <td className="py-3 px-4 text-slate-500">
                    {m.performedByName} · {m.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sortedMovements.length === 0 && (
            <div className="py-10 text-center text-xs text-slate-500">{t(lang, 'noData')}</div>
          )}
        </div>
      )}
    </div>
  );
}
