import { Printer, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import type { Sale } from '../types/store';

export function ReceiptModal({
  sale,
  onClose,
}: {
  sale: Sale;
  onClose: () => void;
}) {
  const { store, lang } = useStore();
  const rate = store?.exchangeRateKhr || 4100;
  const widthClass = store?.receiptPaperWidth === '58mm' ? 'max-w-[280px]' : 'max-w-[360px]';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t(lang, 'printReceipt')} — {sale.invoiceNumber}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto bg-slate-50 dark:bg-slate-950">
          <div
            className={`${widthClass} mx-auto bg-white text-slate-900 p-5 rounded border border-slate-200 font-mono-tabular text-xs space-y-3`}
          >
            <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-3">
              {store?.logoUrl && (
                <img
                  src={store.logoUrl}
                  alt={store.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 mx-auto rounded object-cover"
                />
              )}
              <p className="text-sm font-bold">{store?.name || 'PhsarPro Market'}</p>
              {store?.nameKm && <p className="text-xs font-semibold">{store.nameKm}</p>}
              <p className="text-[11px] text-slate-600">{store?.address}</p>
              <p className="text-[11px] text-slate-600">Tel: {store?.phone}</p>
            </div>

            <div className="space-y-0.5 text-[11px] border-b border-dashed border-slate-300 pb-2">
              <div className="flex justify-between">
                <span>Invoice:</span>
                <span className="font-semibold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span>Cashier:</span>
                <span>{sale.cashierName || 'Staff'}</span>
              </div>
              {sale.customerName && (
                <div className="flex justify-between">
                  <span>Customer:</span>
                  <span>{sale.customerName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Method:</span>
                <span>{sale.paymentMethod}</span>
              </div>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2">
              <div className="flex justify-between font-semibold text-[11px] text-slate-600">
                <span>Item</span>
                <span>Total</span>
              </div>
              {sale.items.map((item, i) => (
                <div key={`${item.productId}_${i}`} className="space-y-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{item.productName}</span>
                    <span className="shrink-0">{formatUsd(item.lineTotal)}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {item.qty} {item.unit} × {formatUsd(item.unitPrice)}
                    {item.freeQty ? ` (+${item.freeQty} free)` : ''}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{formatUsd(sale.subtotal)}</span>
              </div>
              {sale.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount:</span>
                  <span>-{formatUsd(sale.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>VAT ({store?.vatRate ?? 10}%):</span>
                <span>{formatUsd(sale.taxAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-300">
                <span>TOTAL (USD):</span>
                <span>{formatUsd(sale.total)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold">
                <span>TOTAL (KHR):</span>
                <span>{formatKhr(sale.total, rate)}</span>
              </div>
              <div className="flex justify-between text-[11px] pt-1">
                <span>Paid:</span>
                <span>{formatUsd(sale.paidAmount)}</span>
              </div>
              {typeof sale.changeAmount === 'number' && sale.changeAmount > 0 && (
                <div className="flex justify-between text-[11px]">
                  <span>Change:</span>
                  <span>{formatUsd(sale.changeAmount)}</span>
                </div>
              )}
            </div>

            <div className="text-center text-[10px] text-slate-500 pt-3 border-t border-dashed border-slate-300 space-y-1">
              <p>1 USD = {rate.toLocaleString()} KHR</p>
              <p>{store?.receiptFooter}</p>
            </div>
          </div>
        </div>

        <div className="no-print px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t(lang, 'printReceipt')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
