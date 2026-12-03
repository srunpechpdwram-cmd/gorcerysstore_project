import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, TrendingUp } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import type { ModuleKey } from '../types/store';

function getDateFromTs(ts: unknown): Date {
  if (!ts) return new Date();
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    return new Date(ts);
  }
  return new Date();
}

export function DashboardView({ onNavigate }: { onNavigate: (m: ModuleKey) => void }) {
  const { lang, store, products, sales } = useStore();
  const [chartRange, setChartRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const rate = store?.exchangeRateKhr || 4100;

  const completedSales = useMemo(
    () => sales.filter((s) => s.status === 'completed'),
    [sales]
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const kpis = useMemo(() => {
    const todaySalesList = completedSales.filter(
      (s) => getDateFromTs(s.createdAt).toISOString().slice(0, 10) === todayStr
    );
    const todayRevenue = todaySalesList.reduce((sum, s) => sum + s.total, 0);
    const todayCost = todaySalesList.reduce((sum, s) => sum + s.costTotal, 0);
    const todayProfit = Math.max(0, todayRevenue - todayCost);
    const stockValue = products.reduce((sum, p) => sum + p.stockQty * p.costPrice, 0);

    return {
      todayRevenue,
      todayProfit,
      todayOrders: todaySalesList.length,
      stockValue,
    };
  }, [completedSales, products, todayStr]);

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.isActive && p.stockQty <= p.reorderLevel)
        .sort((a, b) => a.stockQty - b.stockQty),
    [products]
  );

  const expiringProducts = useMemo(() => {
    const now = Date.now();
    const limit30 = now + 30 * 86400000;
    return products
      .filter((p) => {
        if (!p.expiryDate) return false;
        const expMs = new Date(p.expiryDate).getTime();
        return !Number.isNaN(expMs) && expMs <= limit30;
      })
      .sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || ''));
  }, [products]);

  const topSellers = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const s of completedSales) {
      for (const item of s.items) {
        const cur = map.get(item.productId) || {
          name: lang === 'km' && item.nameKm ? item.nameKm : item.productName,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.qty;
        cur.revenue += item.lineTotal;
        map.set(item.productId, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [completedSales, lang]);

  const chartSeries = useMemo(() => {
    const buckets: { label: string; value: number }[] = [];
    const now = new Date();

    if (chartRange === 'daily') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 86400000);
        const key = d.toISOString().slice(0, 10);
        const total = completedSales
          .filter((s) => getDateFromTs(s.createdAt).toISOString().slice(0, 10) === key)
          .reduce((sum, s) => sum + s.total, 0);
        buckets.push({ label: key.slice(5), value: total });
      }
    } else if (chartRange === 'weekly') {
      for (let w = 3; w >= 0; w--) {
        const start = now.getTime() - (w + 1) * 7 * 86400000;
        const end = now.getTime() - w * 7 * 86400000;
        const total = completedSales
          .filter((s) => {
            const ms = getDateFromTs(s.createdAt).getTime();
            return ms >= start && ms < end;
          })
          .reduce((sum, s) => sum + s.total, 0);
        buckets.push({ label: `W-${w + 1}`, value: total });
      }
    } else {
      for (let m = 5; m >= 0; m--) {
        const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const ym = d.toISOString().slice(0, 7);
        const total = completedSales
          .filter((s) => getDateFromTs(s.createdAt).toISOString().slice(0, 7) === ym)
          .reduce((sum, s) => sum + s.total, 0);
        buckets.push({ label: ym, value: total });
      }
    }
    return buckets;
  }, [chartRange, completedSales]);

  const maxChartVal = Math.max(10, ...chartSeries.map((b) => b.value));

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'todaySales')}
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono-tabular mt-2">
            {formatUsd(kpis.todayRevenue)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-1">
            {formatKhr(kpis.todayRevenue, rate)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'todayProfit')}
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular mt-2">
            {formatUsd(kpis.todayProfit)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-1">
            {formatKhr(kpis.todayProfit, rate)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'ordersCount')}
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono-tabular mt-2">
            {kpis.todayOrders}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {completedSales.length} {lang === 'km' ? 'វិក្កយបត្រសរុប' : 'total invoices'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'inventoryValue')}
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono-tabular mt-2">
            {formatUsd(kpis.stockValue)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {products.length} {lang === 'km' ? 'មុខទំនិញ' : 'active SKUs'}
          </p>
        </div>
      </div>

      {/* Main Chart + Top Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'salesChart')}
              </h3>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setChartRange(r)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartRange === r
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t(lang, r)}
                </button>
              ))}
            </div>
          </div>

          <div className="h-56 flex items-end gap-3 pt-4 border-b border-slate-100 dark:border-slate-800">
            {chartSeries.map((bar) => {
              const pct = Math.max(4, Math.round((bar.value / maxChartVal) * 100));
              return (
                <div key={bar.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 opacity-80 group-hover:opacity-100">
                    {formatUsd(bar.value)}
                  </span>
                  <div className="w-full max-w-[48px] bg-slate-100 dark:bg-slate-800 rounded-t-md h-40 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-emerald-600 dark:bg-emerald-500 rounded-t-md transition-all duration-200"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 pb-2">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            {t(lang, 'topSellers')}
          </h3>
          {topSellers.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t(lang, 'noData')}</p>
              <button
                onClick={() => onNavigate('pos')}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
              >
                {t(lang, 'pos')}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {topSellers.map((item, idx) => (
                <div key={item.name} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {item.qty} {lang === 'km' ? 'ឯកតា' : 'units sold'}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white font-mono-tabular shrink-0">
                    {formatUsd(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock & Expiry Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-4 h-4" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'lowStockAlert')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {t(lang, 'inventory')}
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              {lang === 'km' ? 'ស្តុកទំនិញទាំងអស់មានគ្រប់គ្រាន់។' : 'All products are above reorder levels.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowStockProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {lang === 'km' && p.nameKm ? p.nameKm : p.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.category} · Min {p.reorderLevel} {p.unit}
                    </p>
                  </div>
                  <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-400 shrink-0">
                    {p.stockQty} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <CalendarClock className="w-4 h-4" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {t(lang, 'expiryAlert')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {t(lang, 'products')}
            </button>
          </div>

          {expiringProducts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              {lang === 'km' ? 'មិនមានទំនិញជិតផុតកំណត់ក្នុងរយៈពេល ៣០ថ្ងៃទេ។' : 'No products expiring within 30 days.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {expiringProducts.slice(0, 6).map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {lang === 'km' && p.nameKm ? p.nameKm : p.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {p.stockQty} {p.unit}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                    {p.expiryDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
