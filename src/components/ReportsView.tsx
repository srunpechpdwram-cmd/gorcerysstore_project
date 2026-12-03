import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatUsd, t } from '../lib/i18n';

type ReportTab = 'sales' | 'stock' | 'purchases' | 'profit' | 'alerts';

export function ReportsView() {
  const { lang, products, sales, purchases, expenses } = useStore();
  const [tab, setTab] = useState<ReportTab>('sales');

  const completedSales = useMemo(() => sales.filter((s) => s.status === 'completed'), [sales]);

  const byProduct = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; cost: number }>();
    for (const s of completedSales) {
      for (const item of s.items) {
        const cur = map.get(item.productId) || {
          name: item.productName,
          qty: 0,
          revenue: 0,
          cost: 0,
        };
        cur.qty += item.qty;
        cur.revenue += item.lineTotal;
        cur.cost += item.unitCost * item.qty;
        map.set(item.productId, cur);
      }
    }
    return Array.from(map.values());
  }, [completedSales]);

  const byCashier = useMemo(() => {
    const map = new Map<string, { cashier: string; orders: number; revenue: number }>();
    for (const s of completedSales) {
      const key = s.cashierName || s.cashierId;
      const cur = map.get(key) || { cashier: key, orders: 0, revenue: 0 };
      cur.orders += 1;
      cur.revenue += s.total;
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [completedSales]);

  const exportCsv = () => {
    let rows: string[] = [];
    if (tab === 'sales') {
      rows = [
        'Invoice,Cashier,Payment,Total,Cost,Profit',
        ...completedSales.map(
          (s) =>
            `${s.invoiceNumber},"${s.cashierName || ''}",${s.paymentMethod},${s.total},${s.costTotal},${(
              s.total - s.costTotal
            ).toFixed(2)}`
        ),
      ];
    } else if (tab === 'stock') {
      rows = [
        'Product,Barcode,StockQty,Unit,CostPrice,StockValue',
        ...products.map(
          (p) =>
            `"${p.name}",${p.barcode},${p.stockQty},${p.unit},${p.costPrice},${(
              p.stockQty * p.costPrice
            ).toFixed(2)}`
        ),
      ];
    } else if (tab === 'purchases') {
      rows = [
        'PONumber,Supplier,Status,Total,Paid',
        ...purchases.map(
          (po) => `${po.poNumber},"${po.supplierName}",${po.status},${po.totalAmount},${po.paidAmount}`
        ),
      ];
    } else if (tab === 'profit') {
      rows = [
        'Product,UnitsSold,Revenue,COGS,Profit',
        ...byProduct.map(
          (b) => `"${b.name}",${b.qty},${b.revenue.toFixed(2)},${b.cost.toFixed(2)},${(b.revenue - b.cost).toFixed(2)}`
        ),
      ];
    } else {
      rows = [
        'Product,StockQty,ReorderLevel,ExpiryDate',
        ...products
          .filter((p) => p.stockQty <= p.reorderLevel || Boolean(p.expiryDate))
          .map((p) => `"${p.name}",${p.stockQty},${p.reorderLevel},${p.expiryDate || ''}`),
      ];
    }

    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phsarpro-report-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'reports')}
        </h2>
        <div className="no-print flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportPdf')}</span>
          </button>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'sales', label: lang === 'km' ? 'របាយការណ៍លក់' : 'Sales Report' },
            { id: 'stock', label: lang === 'km' ? 'ស្តុក & តម្លៃស្តុក' : 'Stock Value' },
            { id: 'purchases', label: lang === 'km' ? 'របាយការណ៍ទិញ' : 'Purchases' },
            { id: 'profit', label: lang === 'km' ? 'របាយការណ៍ចំណេញ' : 'Profit' },
            { id: 'alerts', label: lang === 'km' ? 'ផុតកំណត់ / ដាច់ស្តុក' : 'Expired & Out of Stock' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold mb-3">
              {lang === 'km' ? 'លក់តាមផលិតផល' : 'Sales by Product'}
            </h3>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {byProduct.map((r) => (
                  <tr key={r.name}>
                    <td className="py-2 font-medium">{r.name}</td>
                    <td className="py-2 text-right font-mono-tabular">{r.qty}</td>
                    <td className="py-2 text-right font-mono-tabular">{formatUsd(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold mb-3">
              {lang === 'km' ? 'លក់តាមអ្នកលក់ (Cashier)' : 'Sales by Cashier'}
            </h3>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2">Cashier</th>
                  <th className="py-2 text-right">Orders</th>
                  <th className="py-2 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {byCashier.map((c) => (
                  <tr key={c.cashier}>
                    <td className="py-2 font-medium">{c.cashier}</td>
                    <td className="py-2 text-right font-mono-tabular">{c.orders}</td>
                    <td className="py-2 text-right font-mono-tabular">{formatUsd(c.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stock' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Cost Price</th>
                <th className="py-3 px-4 text-right">Valuation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-medium">{p.name}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {p.stockQty} {p.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">{formatUsd(p.costPrice)}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                    {formatUsd(p.stockQty * p.costPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'purchases' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4">PO #</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {purchases.map((po) => (
                <tr key={po.id}>
                  <td className="py-3 px-4 font-mono-tabular">{po.poNumber}</td>
                  <td className="py-3 px-4">{po.supplierName}</td>
                  <td className="py-3 px-4">{po.status}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular">{formatUsd(po.totalAmount)}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular">{formatUsd(po.paidAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'profit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono-tabular">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500">Gross Sales</p>
              <p className="text-lg font-bold mt-1">
                {formatUsd(completedSales.reduce((s, o) => s + o.total, 0))}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500">Total Expenses</p>
              <p className="text-lg font-bold mt-1 text-red-600">
                {formatUsd(expenses.reduce((s, e) => s + e.amount, 0))}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500">Net Profit</p>
              <p className="text-lg font-bold mt-1 text-emerald-700 dark:text-emerald-400">
                {formatUsd(
                  completedSales.reduce((s, o) => s + (o.total - o.costTotal), 0) -
                    expenses.reduce((s, e) => s + e.amount, 0)
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4 text-right">Stock Qty</th>
                <th className="py-3 px-4 text-right">Reorder Level</th>
                <th className="py-3 px-4">Expiry Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products
                .filter((p) => p.stockQty <= p.reorderLevel || Boolean(p.expiryDate))
                .map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-medium">{p.name}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{p.stockQty}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{p.reorderLevel}</td>
                    <td className="py-3 px-4 font-mono-tabular">{p.expiryDate || '-'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
