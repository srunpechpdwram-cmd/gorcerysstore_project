import { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUsd, t } from '../lib/i18n';
import type { Supplier } from '../types/store';
import { clampStr, FIELD_LIMITS } from '../types/store';

export function SuppliersView() {
  const { store, storeId, lang, suppliers, purchases, logAction } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !storeId) return;
    const supId = `sup_${Date.now()}`;
    const path = `stores/${storeId}/suppliers/${supId}`;
    try {
      await setDoc(doc(db, path), {
        id: supId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        name: clampStr(form.name, 140),
        contactPerson: clampStr(form.contactPerson, 100),
        phone: clampStr(form.phone, FIELD_LIMITS.PHONE_MAX),
        email: clampStr(form.email, FIELD_LIMITS.EMAIL_MAX),
        address: clampStr(form.address, FIELD_LIMITS.ADDRESS_MAX),
        payableBalance: 0,
        totalPurchased: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAction(`Added supplier ${form.name}`, 'suppliers');
      setForm({ name: '', contactPerson: '', phone: '', email: '', address: '' });
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleSettleBalance = async (sup: Supplier) => {
    if (!storeId || sup.payableBalance <= 0) return;
    const path = `stores/${storeId}/suppliers/${sup.id}`;
    try {
      await updateDoc(doc(db, path), {
        payableBalance: 0,
        updatedAt: serverTimestamp(),
      });
      await logAction(`Settled accounts payable for ${sup.name}`, 'suppliers', formatUsd(sup.payableBalance));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'suppliers')}
        </h2>
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'addSupplier')}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">Supplier</th>
              <th className="py-3 px-4 font-medium">Contact & Phone</th>
              <th className="py-3 px-4 font-medium text-right">PO Count</th>
              <th className="py-3 px-4 font-medium text-right">Total Purchased</th>
              <th className="py-3 px-4 font-medium text-right">Accounts Payable</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {suppliers.map((sup) => {
              const poCount = purchases.filter((p) => p.supplierId === sup.id).length;
              return (
                <tr key={sup.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 dark:text-white">{sup.name}</p>
                    <p className="text-[11px] text-slate-500">{sup.address}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {sup.contactPerson} · {sup.phone}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">{poCount}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {formatUsd(sup.totalPurchased)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                    {formatUsd(sup.payableBalance)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {sup.payableBalance > 0 && (
                      <button
                        onClick={() => handleSettleBalance(sup)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded cursor-pointer"
                      >
                        {t(lang, 'paySupplier')}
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
              <h3 className="text-base font-semibold">{t(lang, 'addSupplier')}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              maxLength={140}
              placeholder="Supplier Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <input
              maxLength={100}
              placeholder="Contact Person"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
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
              maxLength={160}
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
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
