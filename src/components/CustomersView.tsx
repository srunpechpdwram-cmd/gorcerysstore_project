import { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd, t } from '../lib/i18n';
import type { Customer } from '../types/store';
import { clampStr, FIELD_LIMITS } from '../types/store';

export function CustomersView() {
  const { store, storeId, lang, customers, sales, logAction } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', address: '' });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !storeId) return;
    const custId = `cust_${Date.now()}`;
    const path = `stores/${storeId}/customers/${custId}`;
    try {
      await setDoc(doc(db, path), {
        id: custId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        name: clampStr(form.name, 120),
        phone: clampStr(form.phone, FIELD_LIMITS.PHONE_MAX),
        address: clampStr(form.address, FIELD_LIMITS.ADDRESS_MAX),
        loyaltyPoints: 0,
        tier: 'Regular',
        debtBalance: 0,
        totalSpent: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAction(`Added customer ${form.name}`, 'customers');
      setForm({ name: '', phone: '', address: '' });
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleCollectDebt = async (c: Customer) => {
    if (!storeId || c.debtBalance <= 0) return;
    const path = `stores/${storeId}/customers/${c.id}`;
    try {
      await updateDoc(doc(db, path), {
        debtBalance: 0,
        updatedAt: serverTimestamp(),
      });
      await logAction(`Collected debt from ${c.name}`, 'customers', formatUsd(c.debtBalance));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'customers')}
        </h2>
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addCustomer')}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">Customer</th>
              <th className="py-3 px-4 font-medium">Phone</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'loyaltyPoints')}</th>
              <th className="py-3 px-4 font-medium text-right">Orders / Spent</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'debtBalance')}</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {customers.map((c) => {
              const ordersCount = sales.filter((s) => s.customerId === c.id && s.status === 'completed').length;
              return (
                <tr key={c.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                    <p className="text-[11px] text-slate-500">{c.address}</p>
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-slate-600 dark:text-slate-300">
                    {c.phone}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular">
                    {c.tier} · {c.loyaltyPoints} pts
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {ordersCount} · {formatUsd(c.totalSpent)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-red-600 dark:text-red-400">
                    {formatUsd(c.debtBalance)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {c.debtBalance > 0 && (
                      <button
                        onClick={() => handleCollectDebt(c)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded cursor-pointer"
                      >
                        {t(lang, 'repayDebt')}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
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
              <h3 className="text-base font-semibold">{t(lang, 'addCustomer')}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              maxLength={120}
              placeholder="Customer Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <input
              maxLength={40}
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <input
              maxLength={240}
              placeholder="Address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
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
