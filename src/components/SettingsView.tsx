import { useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Download, Plus, Save, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { t } from '../lib/i18n';
import type { BranchItem, LanguageCode, PaymentMethod } from '../types/store';
import { clampStr, FIELD_LIMITS } from '../types/store';

export function SettingsView() {
  const {
    store,
    storeId,
    lang,
    setLang,
    products,
    suppliers,
    customers,
    promotions,
    expenses,
    logAction,
  } = useStore();

  const [name, setName] = useState(store?.name || '');
  const [nameKm, setNameKm] = useState(store?.nameKm || '');
  const [address, setAddress] = useState(store?.address || '');
  const [phone, setPhone] = useState(store?.phone || '');
  const [vatRate, setVatRate] = useState(String(store?.vatRate ?? 10));
  const [exchangeRateKhr, setExchangeRateKhr] = useState(String(store?.exchangeRateKhr ?? 4100));
  const [receiptPaperWidth, setReceiptPaperWidth] = useState<'58mm' | '80mm'>(
    store?.receiptPaperWidth || '80mm'
  );
  const [receiptFooter, setReceiptFooter] = useState(store?.receiptFooter || '');
  const [branches, setBranches] = useState<BranchItem[]>(store?.branches || []);
  const [newBranchName, setNewBranchName] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!store) return;
    setName(store.name);
    setNameKm(store.nameKm || '');
    setAddress(store.address || '');
    setPhone(store.phone || '');
    setVatRate(String(store.vatRate));
    setExchangeRateKhr(String(store.exchangeRateKhr));
    setReceiptPaperWidth(store.receiptPaperWidth || '80mm');
    setReceiptFooter(store.receiptFooter || '');
    setBranches(store.branches || []);
  }, [store]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !storeId) return;
    const path = `stores/${storeId}`;
    try {
      await updateDoc(doc(db, path), {
        name: clampStr(name, FIELD_LIMITS.STORE_NAME_MAX) || 'PhsarPro Market',
        nameKm: clampStr(nameKm, FIELD_LIMITS.STORE_NAME_MAX),
        address: clampStr(address, FIELD_LIMITS.ADDRESS_MAX),
        phone: clampStr(phone, FIELD_LIMITS.PHONE_MAX),
        vatRate: Math.min(100, Math.max(0, Number(vatRate) || 0)),
        exchangeRateKhr: Math.min(100000, Math.max(100, Number(exchangeRateKhr) || 4100)),
        receiptPaperWidth,
        receiptFooter: clampStr(receiptFooter, 300),
        defaultLanguage: lang,
        branches: branches.slice(0, 10),
        paymentMethods: ['Cash', 'ABA/KHQR', 'Card', 'Credit'] as PaymentMethod[],
        updatedAt: serverTimestamp(),
      });
      await logAction('Updated store settings', 'settings', `VAT: ${vatRate}%, KHR: ${exchangeRateKhr}`);
      setSavedMsg(lang === 'km' ? 'បានរក្សាទុកការកំណត់ហាង' : 'Store settings saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addBranch = () => {
    if (!newBranchName.trim() || branches.length >= 10) return;
    setBranches((prev) => [
      ...prev,
      { id: `branch_${Date.now()}`, name: newBranchName.trim(), address: '', isMain: false },
    ]);
    setNewBranchName('');
  };

  const handleBackup = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      store,
      products,
      suppliers,
      customers,
      promotions,
      expenses,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phsarpro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !store || !storeId) return;
    try {
      const parsed = JSON.parse(await file.text());
      const batch = writeBatch(db);
      if (Array.isArray(parsed.products)) {
        for (const p of parsed.products.slice(0, 50)) {
          if (!p.id) continue;
          batch.set(doc(db, 'stores', storeId, 'products', p.id), {
            ...p,
            ownerId: store.ownerId,
            staffUids: store.staffUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      await logAction('Restored backup snapshot', 'settings');
      setSavedMsg(lang === 'km' ? 'បានស្តារទិន្នន័យរួចរាល់' : 'Backup restored successfully.');
    } catch {
      setSavedMsg('Invalid backup JSON file.');
    }
    e.target.value = '';
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'settings')}
        </h2>
        <div className="flex items-center gap-2">
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json"
            onChange={handleRestore}
            className="hidden"
          />
          <button
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t(lang, 'restoreJson')}</span>
          </button>
          <button
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'backupJson')}</span>
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Store Name (EN) *</label>
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">ឈ្មោះហាង (KH)</label>
            <input
              maxLength={120}
              value={nameKm}
              onChange={(e) => setNameKm(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Phone</label>
            <input
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Address</label>
            <input
              maxLength={240}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">VAT Tax Rate (%)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={vatRate}
              onChange={(e) => setVatRate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              Exchange Rate (1 USD = KHR)
            </label>
            <input
              type="number"
              min={100}
              max={100000}
              value={exchangeRateKhr}
              onChange={(e) => setExchangeRateKhr(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Receipt Width</label>
            <select
              value={receiptPaperWidth}
              onChange={(e) => setReceiptPaperWidth(e.target.value as '58mm' | '80mm')}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="80mm">80mm Thermal Printer</option>
              <option value="58mm">58mm Mini Thermal</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">Language (ភាសា)</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="km">ភាសាខ្មែរ (Khmer)</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-slate-600 dark:text-slate-400 mb-1">Receipt Footer Message</label>
          <input
            maxLength={300}
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>

        {/* Branches */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <p className="font-semibold text-slate-900 dark:text-white">
            {lang === 'km' ? 'សាខា និងឃ្លាំង (Branches / Warehouses)' : 'Branches & Warehouses'}
          </p>
          <div className="space-y-1.5">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <span>{b.name}</span>
                <span className="text-[11px] text-slate-400 font-mono-tabular">{b.id}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              placeholder="New branch or warehouse name..."
              className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <button
              type="button"
              onClick={addBranch}
              className="inline-flex items-center gap-1 px-3 py-2 bg-slate-800 text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {savedMsg && <p className="text-emerald-700 dark:text-emerald-400 font-medium">{savedMsg}</p>}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{t(lang, 'saveSettings')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
