import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import type { Sale, SaleStatus } from '../types/store';
import { ReceiptModal } from './ReceiptModal';

export function SalesView() {
  const { lang, store, sales } = useStore();
  const [filter, setFilter] = useState<'all' | SaleStatus>('all');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const rate = store?.exchangeRateKhr || 4100;

  const filtered = useMemo(() => {
    return sales
      .filter((s) => (filter === 'all' ? true : s.status === filter))
      .reverse();
  }, [sales, filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'sales')}
        </h2>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['all', 'completed', 'held', 'returned'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize ${
                filter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st === 'all' ? t(lang, 'all') : st}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-3 px-4 font-medium">Invoice #</th>
              <th className="py-3 px-4 font-medium">Cashier / Customer</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'paymentMethod')}</th>
              <th className="py-3 px-4 font-medium text-right">Total (USD / KHR)</th>
              <th className="py-3 px-4 font-medium">{t(lang, 'status')}</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4 font-mono-tabular font-semibold">{s.invoiceNumber}</td>
                <td className="py-3 px-4">
                  {s.cashierName || 'Staff'} {s.customerName ? `· ${s.customerName}` : ''}
                </td>
                <td className="py-3 px-4">{s.paymentMethod}</td>
                <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                  <div>{formatUsd(s.total)}</div>
                  <div className="text-[11px] text-slate-500 font-normal">
                    {formatKhr(s.total, rate)}
                  </div>
                </td>
                <td className="py-3 px-4 font-medium capitalize">{s.status}</td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => setSelectedSale(s)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-[11px] font-medium cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t(lang, 'printReceipt')}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500">{t(lang, 'noData')}</div>
        )}
      </div>

      {selectedSale && <ReceiptModal sale={selectedSale} onClose={() => setSelectedSale(null)} />}
    </div>
  );
}
