import { useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { Barcode, Download, Edit2, Plus, Printer, Search, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatKhr, formatUsd, t } from '../lib/i18n';
import { STORE_ASSETS } from '../lib/seedData';
import type { Product, ProductUnit } from '../types/store';
import { clampStr, FIELD_LIMITS, sanitizeId } from '../types/store';

const UNITS: ProductUnit[] = ['kg', 'pack', 'bottle', 'case', 'piece'];

export function ProductsView() {
  const { user, store, storeId, lang, products, logAction } = useStore();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    name: '',
    nameKm: '',
    barcode: '',
    category: 'Grains & Rice',
    brand: '',
    unit: 'piece' as ProductUnit,
    costPrice: '1.00',
    sellPrice: '1.50',
    stockQty: '20',
    reorderLevel: '10',
    branchId: 'branch_main',
    expiryDate: '',
    imageUrl: STORE_ASSETS.rice,
  });

  const rate = store?.exchangeRateKhr || 4100;

  const categories = useMemo(() => {
    const set = new Set<string>(['Grains & Rice', 'Beverages', 'Fresh Produce', 'Pantry & Oils', 'Household']);
    products.forEach((p) => set.add(p.category));
    return ['all', ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nameKm || '').toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, catFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      nameKm: '',
      barcode: `8850${Math.floor(100000000 + Math.random() * 899999999)}`,
      category: 'Grains & Rice',
      brand: '',
      unit: 'piece',
      costPrice: '1.00',
      sellPrice: '1.50',
      stockQty: '20',
      reorderLevel: '10',
      branchId: store?.branches?.[0]?.id || 'branch_main',
      expiryDate: '',
      imageUrl: STORE_ASSETS.rice,
    });
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      nameKm: p.nameKm || '',
      barcode: p.barcode,
      category: p.category,
      brand: p.brand || '',
      unit: p.unit,
      costPrice: String(p.costPrice),
      sellPrice: String(p.sellPrice),
      stockQty: String(p.stockQty),
      reorderLevel: String(p.reorderLevel),
      branchId: p.branchId || 'branch_main',
      expiryDate: p.expiryDate || '',
      imageUrl: p.imageUrl || STORE_ASSETS.rice,
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !store || !storeId) return;
    const prodId = editing?.id || `prod_${Date.now()}`;
    const path = `stores/${storeId}/products/${prodId}`;

    const payload = {
      id: prodId,
      ownerId: store.ownerId,
      staffUids: store.staffUids,
      name: clampStr(form.name, FIELD_LIMITS.PRODUCT_NAME_MAX) || 'Unnamed Item',
      nameKm: clampStr(form.nameKm, FIELD_LIMITS.PRODUCT_NAME_MAX),
      barcode: clampStr(form.barcode, FIELD_LIMITS.BARCODE_MAX) || String(Date.now()),
      category: clampStr(form.category, FIELD_LIMITS.CATEGORY_MAX) || 'General',
      brand: clampStr(form.brand, FIELD_LIMITS.BRAND_MAX),
      unit: form.unit,
      costPrice: Math.max(0, Number(form.costPrice) || 0),
      sellPrice: Math.max(0, Number(form.sellPrice) || 0),
      stockQty: Math.max(0, Number(form.stockQty) || 0),
      reorderLevel: Math.max(0, Number(form.reorderLevel) || 0),
      branchId: clampStr(form.branchId, 64),
      expiryDate: clampStr(form.expiryDate, 32),
      imageUrl: clampStr(form.imageUrl, FIELD_LIMITS.URL_MAX),
      isActive: true,
    };

    try {
      if (editing) {
        await updateDoc(doc(db, path), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        await logAction(`Updated product ${payload.name}`, 'products', payload.barcode);
      } else {
        await setDoc(doc(db, path), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logAction(`Added product ${payload.name}`, 'products', payload.barcode);
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!storeId) return;
    const path = `stores/${storeId}/products/${p.id}`;
    try {
      await deleteDoc(doc(db, path));
      await logAction(`Deleted product ${p.name}`, 'products', p.barcode);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleExportCsv = () => {
    const headers = ['name', 'nameKm', 'barcode', 'category', 'brand', 'unit', 'costPrice', 'sellPrice', 'stockQty', 'reorderLevel', 'expiryDate'];
    const rows = products.map((p) =>
      [
        p.name,
        p.nameKm || '',
        p.barcode,
        p.category,
        p.brand || '',
        p.unit,
        p.costPrice,
        p.sellPrice,
        p.stockQty,
        p.reorderLevel,
        p.expiryDate || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phsarpro-products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !store || !storeId) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;

    const batch = writeBatch(db);
    let importedCount = 0;
    for (let i = 1; i < lines.length && importedCount < 50; i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      if (!cols[0]) continue;
      const prodId = sanitizeId(`prod_imp_${Date.now()}_${i}`);
      const unitVal = UNITS.includes(cols[5] as ProductUnit) ? (cols[5] as ProductUnit) : 'piece';
      batch.set(doc(db, 'stores', storeId, 'products', prodId), {
        id: prodId,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        name: clampStr(cols[0], FIELD_LIMITS.PRODUCT_NAME_MAX),
        nameKm: clampStr(cols[1], FIELD_LIMITS.PRODUCT_NAME_MAX),
        barcode: clampStr(cols[2], FIELD_LIMITS.BARCODE_MAX) || `8850${Date.now()}${i}`,
        category: clampStr(cols[3], FIELD_LIMITS.CATEGORY_MAX) || 'General',
        brand: clampStr(cols[4], FIELD_LIMITS.BRAND_MAX),
        unit: unitVal,
        costPrice: Math.max(0, Number(cols[6]) || 0),
        sellPrice: Math.max(0, Number(cols[7]) || 0),
        stockQty: Math.max(0, Number(cols[8]) || 0),
        reorderLevel: Math.max(0, Number(cols[9]) || 5),
        expiryDate: clampStr(cols[10], 32),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCount++;
    }
    if (importedCount > 0) {
      await batch.commit();
      await logAction(`Imported ${importedCount} products from CSV`, 'products');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {t(lang, 'products')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {products.length} {lang === 'km' ? 'មុខទំនិញក្នុងប្រព័ន្ធ' : 'products in catalog'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t(lang, 'importCsv')}</span>
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
          <button
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addProduct')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'search')}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? t(lang, 'all') : c}
            </option>
          ))}
        </select>
      </div>

      {/* Products Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-medium">{lang === 'km' ? 'ទំនិញ' : 'Product'}</th>
              <th className="py-3 px-4 font-medium">Barcode</th>
              <th className="py-3 px-4 font-medium">{lang === 'km' ? 'ប្រភេទ / ម៉ាក' : 'Category / Brand'}</th>
              <th className="py-3 px-4 font-medium text-right">{lang === 'km' ? 'តម្លៃទិញ' : 'Cost'}</th>
              <th className="py-3 px-4 font-medium text-right">{lang === 'km' ? 'តម្លៃលក់' : 'Sell Price'}</th>
              <th className="py-3 px-4 font-medium text-right">{lang === 'km' ? 'ស្តុក' : 'Stock'}</th>
              <th className="py-3 px-4 font-medium text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    {p.imageUrl && (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {lang === 'km' && p.nameKm ? p.nameKm : p.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {lang === 'km' ? p.name : p.nameKm}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4 font-mono-tabular text-slate-600 dark:text-slate-300">
                  {p.barcode}
                </td>
                <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                  {p.category} {p.brand ? `· ${p.brand}` : ''}
                </td>
                <td className="py-3 px-4 text-right font-mono-tabular text-slate-600 dark:text-slate-300">
                  {formatUsd(p.costPrice)}
                </td>
                <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                  {formatUsd(p.sellPrice)}
                </td>
                <td className="py-3 px-4 text-right font-mono-tabular">
                  <span
                    className={
                      p.stockQty <= p.reorderLevel
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-slate-700 dark:text-slate-200'
                    }
                  >
                    {p.stockQty} {p.unit}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => setLabelProduct(p)}
                      title={t(lang, 'barcodeLabel')}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <Barcode className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEdit(p)}
                      title={t(lang, 'editProduct')}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-emerald-700 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      title={t(lang, 'delete')}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-500">{t(lang, 'noData')}</div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? t(lang, 'editProduct') : t(lang, 'addProduct')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  Product Name (English) *
                </label>
                <input
                  required
                  maxLength={140}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  ឈ្មោះផលិតផល (ភាសាខ្មែរ)
                </label>
                <input
                  maxLength={140}
                  value={form.nameKm}
                  onChange={(e) => setForm({ ...form, nameKm: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Barcode *</label>
                <input
                  required
                  maxLength={64}
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Category *</label>
                <input
                  required
                  maxLength={80}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Brand</label>
                <input
                  maxLength={80}
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Unit *</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value as ProductUnit })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Cost Price (USD) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Sell Price (USD) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={form.sellPrice}
                  onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Stock Qty *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.stockQty}
                  onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Reorder Level *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.reorderLevel}
                  onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Studio Image Preset</label>
                <select
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value={STORE_ASSETS.rice}>Jasmine Rice / Grains</option>
                  <option value={STORE_ASSETS.beverage}>Beverages & Drinks</option>
                  <option value={STORE_ASSETS.produce}>Fresh Produce</option>
                  <option value={STORE_ASSETS.oil}>Cooking Oil & Pantry</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Barcode / Price Label Modal */}
      {labelProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-6 space-y-4">
            <div className="no-print flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t(lang, 'barcodeLabel')}
              </h3>
              <button
                onClick={() => setLabelProduct(null)}
                className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border border-dashed border-slate-300 rounded-lg bg-white text-slate-900 text-center space-y-2">
              <p className="text-xs font-bold truncate">
                {lang === 'km' && labelProduct.nameKm ? labelProduct.nameKm : labelProduct.name}
              </p>
              <svg viewBox="0 0 180 44" className="w-44 h-11 mx-auto" aria-label="Barcode">
                {Array.from(labelProduct.barcode).map((ch, idx) => {
                  const code = ch.charCodeAt(0);
                  const w = (code % 3) + 1;
                  const x = 10 + idx * 12;
                  return (
                    <g key={idx}>
                      <rect x={x} y={2} width={w} height={34} fill="#0f172a" />
                      <rect x={x + w + 2} y={2} width={(code % 2) + 1} height={34} fill="#0f172a" />
                    </g>
                  );
                })}
              </svg>
              <p className="text-[11px] font-mono-tabular tracking-widest">{labelProduct.barcode}</p>
              <p className="text-base font-bold font-mono-tabular">
                {formatUsd(labelProduct.sellPrice)} · {formatKhr(labelProduct.sellPrice, rate)}
              </p>
            </div>

            <div className="no-print flex justify-end gap-2">
              <button
                onClick={() => setLabelProduct(null)}
                className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t(lang, 'printReceipt')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
