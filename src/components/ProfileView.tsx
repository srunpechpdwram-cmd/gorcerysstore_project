import { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { KeyRound, Save, UserCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { t } from '../lib/i18n';
import { clampStr, FIELD_LIMITS } from '../types/store';

export function ProfileView() {
  const { user, currentStaff, storeId, lang, setLang, darkMode, setDarkMode, effectiveRole, logAction } =
    useStore();
  const [displayName, setDisplayName] = useState(
    currentStaff?.displayName || user?.displayName || ''
  );
  const [phone, setPhone] = useState(currentStaff?.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !storeId || !currentStaff) return;
    setSaving(true);
    setSavedMsg(null);
    const path = `stores/${storeId}/staff/${user.uid}`;
    try {
      await updateDoc(doc(db, path), {
        displayName: clampStr(displayName, 100) || 'Staff Member',
        phone: clampStr(phone, FIELD_LIMITS.PHONE_MAX),
        updatedAt: serverTimestamp(),
      });
      await logAction('Updated personal profile', 'profile', `Name: ${displayName}`);
      setSavedMsg(lang === 'km' ? 'បានរក្សាទុកព័ត៌មានផ្ទាល់ខ្លួន' : 'Profile updated successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
          {t(lang, 'profile')}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {lang === 'km'
            ? 'គ្រប់គ្រងព័ត៌មានគណនី តួនាទី និងភាសាប្រើប្រាស់'
            : 'Manage your staff identity, active role permissions, and workspace preferences.'}
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-bold text-lg">
              {(currentStaff?.displayName || user?.displayName || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {currentStaff?.displayName || user?.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user?.email} · {effectiveRole}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <UserCheck className="w-4 h-4" />
            <span>{lang === 'km' ? 'គណនីបានផ្ទៀងផ្ទាត់' : 'Verified Google Account'}</span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'km' ? 'ឈ្មោះបង្ហាញ' : 'Display Name'}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'km' ? 'លេខទូរស័ព្ទ' : 'Phone Number'}
              </label>
              <input
                type="text"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'km' ? 'ភាសា (Language)' : 'Interface Language'}
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setLang('km')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    lang === 'km'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  ភាសាខ្មែរ
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {lang === 'km' ? 'រូបរាងអេក្រង់ (Theme)' : 'Display Mode'}
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setDarkMode(false)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    !darkMode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setDarkMode(true)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>
          </div>

          {savedMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{savedMsg}</p>
          )}

          <div className="pt-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'km'
                  ? 'ពាក្យសម្ងាត់ត្រូវបានគ្រប់គ្រងដោយ Google Account Security'
                  : 'Password & 2FA are secured via your Google Account.'}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? '...' : t(lang, 'save')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
