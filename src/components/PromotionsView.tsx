import { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { t } from '../lib/i18n';
import type { Promotion } from '../types/store';
import { clampStr } from '../types/store';

export function PromotionsView() {
  const { store, storeId, lang, promotions, logAction } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    type: 'coupon' as Promotion['type'],
    code: '',
    value: '10',
    minSpend: '10',
    buyQty: '2',
    getQty: '1',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !storeId) return;
    const promoId = `promo_${Date.now()}`;
    const path = `stores/${storeId}/promotions/${promoId}`;
    try {
      await setDoc(doc(db, path), {
        id: promoId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        name: clampStr(form.name, 120),
        type: form.type,
        code: clampStr(form.code.toUpperCase(), 40),
        value: Math.max(0, Number(form.value) || 0),
        minSpend: Math.max(0, Number(form.minSpend) || 0),
        buyQty: Math.max(0, Number(form.buyQty) || 0),
        getQty: Math.max(0, Number(form.getQty) || 0),
        startDate: form.startDate,
        endDate: form.endDate,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAction(`Created promotion ${form.name}`, 'promotions', form.type);
      setForm({ ...form, name: '', code: '' });
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const toggleActive = async (pr: Promotion) => {
    if (!storeId) return;
    const path = `stores/${storeId}/promotions/${pr.id}`;
    try {
      await updateDoc(doc(db, path), {
        isActive: !pr.isActive,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDelete = async (pr: Promotion) => {
    if (!storeId) return;
    const path = `stores/${storeId}/promotions/${pr.id}`;
    try {
      await deleteDoc(doc(db, path));
      await logAction(`Deleted promotion ${pr.name}`, 'promotions');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'promotions')}
        </h2>
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addPromotion')}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">Promotion</th>
              <th className="py-3 px-4 font-medium">Type / Code</th>
              <th className="py-3 px-4 font-medium">Offer Rule</th>
              <th className="py-3 px-4 font-medium">Period</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'status')}</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {promotions.map((pr) => (
              <tr key={pr.id}>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{pr.name}</td>
                <td className="py-3 px-4 font-mono-tabular">
                  {pr.type} {pr.code ? `· ${pr.code}` : ''}
                </td>
                <td className="py-3 px-4 font-mono-tabular">
                  {pr.type === 'buy_x_get_y'
                    ? `Buy ${pr.buyQty} Get ${pr.getQty}`
                    : pr.type === 'fixed'
                      ? `$${pr.value} off`
                      : `${pr.value}% off (Min $${pr.minSpend || 0})`}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-slate-500">
                  {pr.startDate} → {pr.endDate}
                </td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => toggleActive(pr)}
                    className={`text-xs font-medium cursor-pointer ${
                      pr.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {pr.isActive ? 'Active' : 'Paused'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => handleDelete(pr)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{t(lang, 'addPromotion')}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              maxLength={120}
              placeholder="Promotion Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as Promotion['type'] })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="coupon">Coupon Code (%)</option>
              <option value="percentage">Percentage Discount (%)</option>
              <option value="fixed">Fixed Dollar Discount ($)</option>
              <option value="buy_x_get_y">Buy X Get Y (e.g. ទិញ ២ ថែម ១)</option>
            </select>
            {form.type === 'coupon' && (
              <input
                maxLength={40}
                placeholder="Coupon Code (e.g. KHMER20)"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular uppercase"
              />
            )}
            {form.type === 'buy_x_get_y' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Buy Qty"
                  value={form.buyQty}
                  onChange={(e) => setForm({ ...form, buyQty: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Free Qty"
                  value={form.getQty}
                  onChange={(e) => setForm({ ...form, getQty: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Value (% or $)"
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Min Spend $"
                  value={form.minSpend}
                  onChange={(e) => setForm({ ...form, minSpend: e.target.value })}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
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
