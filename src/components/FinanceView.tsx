import { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import type { Expense, ExpenseCategory } from '../types/store';
import { clampStr } from '../types/store';

const EXPENSE_CATS: ExpenseCategory[] = ['Electricity', 'Water', 'Rent', 'Salary', 'Supplies', 'Other'];

export function FinanceView() {
  const { user, store, storeId, lang, sales, purchases, expenses, logAction } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    category: 'Electricity' as ExpenseCategory,
    description: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
  });
  const rate = store?.exchangeRateKhr || 4100;

  const summary = useMemo(() => {
    const completed = sales.filter((s) => s.status === 'completed');
    const revenue = completed.reduce((s, o) => s + o.total, 0);
    const cogs = completed.reduce((s, o) => s + o.costTotal, 0);
    const grossProfit = revenue - cogs;
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;

    const cashIn = completed
      .filter((s) => s.paymentMethod !== 'Credit')
      .reduce((s, o) => s + o.total, 0);
    const cashOutPurchases = purchases.reduce((s, p) => s + p.paidAmount, 0);
    const netCashFlow = cashIn - cashOutPurchases - totalExpenses;

    return { revenue, cogs, grossProfit, totalExpenses, netProfit, cashIn, cashOutPurchases, netCashFlow };
  }, [sales, expenses, purchases]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId) return;
    const expId = `exp_${Date.now()}`;
    const path = `stores/${storeId}/expenses/${expId}`;
    const amt = Math.max(0, Number(form.amount) || 0);
    try {
      await setDoc(doc(db, path), {
        id: expId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        category: form.category,
        description: clampStr(form.description, 240),
        amount: amt,
        date: form.date,
        recordedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      await logAction(`Recorded expense (${form.category})`, 'finance', formatUsd(amt));
      setForm({ ...form, description: '', amount: '' });
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleDelete = async (ex: Expense) => {
    if (!storeId) return;
    const path = `stores/${storeId}/expenses/${ex.id}`;
    try {
      await deleteDoc(doc(db, path));
      await logAction(`Deleted expense ${ex.description}`, 'finance');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'finance')}
        </h2>
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'recordExpense')}</span>
        </button>
      </div>

      {/* P&L and Cash Flow Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'profitLoss')}
          </h3>
          <div className="space-y-2 text-xs font-mono-tabular">
            <div className="flex justify-between">
              <span className="text-slate-500">Sales Revenue</span>
              <span className="font-semibold">{formatUsd(summary.revenue)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Cost of Goods Sold (COGS)</span>
              <span className="text-red-600">-{formatUsd(summary.cogs)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="font-medium">Gross Profit</span>
              <span className="font-semibold">{formatUsd(summary.grossProfit)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Operating Expenses</span>
              <span className="text-red-600">-{formatUsd(summary.totalExpenses)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
              <span>Net Profit</span>
              <span className={summary.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                {formatUsd(summary.netProfit)} ({formatKhr(summary.netProfit, rate)})
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'cashFlow')}
          </h3>
          <div className="space-y-2 text-xs font-mono-tabular">
            <div className="flex justify-between">
              <span className="text-slate-500">Cash / Bank Inflows (Sales)</span>
              <span className="text-emerald-700 font-semibold">+{formatUsd(summary.cashIn)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Supplier Payments Outflow</span>
              <span className="text-red-600">-{formatUsd(summary.cashOutPurchases)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Expense Outflows</span>
              <span className="text-red-600">-{formatUsd(summary.totalExpenses)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold">
              <span>Net Cash Flow</span>
              <span>{formatUsd(summary.netCashFlow)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Expenses Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">Date</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium">Description</th>
              <th className="py-3 px-4 font-medium text-right">Amount</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenses.map((ex) => (
              <tr key={ex.id}>
                <td className="py-3 px-4 font-mono-tabular text-slate-500">{ex.date}</td>
                <td className="py-3 px-4 font-medium">{ex.category}</td>
                <td className="py-3 px-4">{ex.description}</td>
                <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                  {formatUsd(ex.amount)}
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => handleDelete(ex)}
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
              <h3 className="text-base font-semibold">{t(lang, 'recordExpense')}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {EXPENSE_CATS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              required
              maxLength={240}
              placeholder="Description (e.g. Water bill, Staff salary) *"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                min={0}
                required
                placeholder="Amount (USD) *"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
              />
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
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
