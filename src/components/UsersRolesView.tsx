import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Shield, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { t } from '../lib/i18n';
import type { ModuleKey, StaffMember, UserRole } from '../types/store';
import { clampStr, ROLE_DEFAULT_PERMISSIONS, sanitizeId } from '../types/store';

const ROLES: UserRole[] = ['Owner', 'Manager', 'Cashier', 'Stock keeper'];

export function UsersRolesView() {
  const {
    store,
    storeId,
    lang,
    staff,
    auditLogs,
    previewRole,
    setPreviewRole,
    logAction,
  } = useStore();
  const [tab, setTab] = useState<'staff' | 'audit'>('staff');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    phone: '',
    role: 'Cashier' as UserRole,
  });

  const sortedLogs = useMemo(() => [...auditLogs].reverse().slice(0, 60), [auditLogs]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !storeId) return;
    const uid = sanitizeId(`staff_${Date.now()}`);
    const path = `stores/${storeId}/staff/${uid}`;
    try {
      await setDoc(doc(db, path), {
        uid,
        ownerId: store.ownerId,
        staffUids: store.staffUids,
        displayName: clampStr(form.displayName, 100),
        email: clampStr(form.email, 160),
        phone: clampStr(form.phone, 40),
        role: form.role,
        branchId: store.branches?.[0]?.id || 'branch_main',
        status: 'active',
        permissions: ROLE_DEFAULT_PERMISSIONS[form.role],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAction(`Added staff ${form.displayName}`, 'users', `Role: ${form.role}`);
      setForm({ displayName: '', email: '', phone: '', role: 'Cashier' });
      setShowAdd(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleRoleChange = async (member: StaffMember, nextRole: UserRole) => {
    if (!storeId) return;
    const path = `stores/${storeId}/staff/${member.uid}`;
    try {
      await updateDoc(doc(db, path), {
        role: nextRole,
        permissions: ROLE_DEFAULT_PERMISSIONS[nextRole],
        updatedAt: serverTimestamp(),
      });
      await logAction(`Changed role for ${member.displayName}`, 'users', `New role: ${nextRole}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const togglePermission = async (member: StaffMember, mod: ModuleKey) => {
    if (!storeId) return;
    const current = member.permissions || ROLE_DEFAULT_PERMISSIONS[member.role];
    const next = current.includes(mod) ? current.filter((m) => m !== mod) : [...current, mod];
    const path = `stores/${storeId}/staff/${member.uid}`;
    try {
      await updateDoc(doc(db, path), {
        permissions: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
            {t(lang, 'users')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'km'
              ? 'គ្រប់គ្រងតួនាទី Owner, Manager, Cashier, Stock keeper និងកំណត់ត្រាសកម្មភាព'
              : 'Manage Owner, Manager, Cashier, and Stock keeper roles, permissions, and audit history.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              onClick={() => setTab('staff')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'staff'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {lang === 'km' ? 'បញ្ជីបុគ្គលិក' : 'Staff & Roles'}
            </button>
            <button
              onClick={() => setTab('audit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === 'audit'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t(lang, 'auditLog')}
            </button>
          </div>

          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addStaff')}</span>
          </button>
        </div>
      </div>

      {/* Role View Switcher for testing RBAC navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span className="font-medium">
            {lang === 'km' ? 'សាកល្បងទិដ្ឋភាពតាមតួនាទី:' : 'Preview Workspace As Role:'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            onClick={() => setPreviewRole(null)}
            className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
              previewRole === null
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Actual (Owner)
          </button>
          {ROLES.map((r) => (
            <button
              key={r}
              onClick={() => setPreviewRole(r)}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                previewRole === r
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {tab === 'staff' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4 font-medium">Staff Member</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Module Permissions</th>
                <th className="py-3 px-4 font-medium">{t(lang, 'status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((m) => {
                const perms = m.permissions || ROLE_DEFAULT_PERMISSIONS[m.role];
                return (
                  <tr key={m.uid}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{m.displayName}</p>
                      <p className="text-[11px] text-slate-500">
                        {m.email} {m.phone ? `· ${m.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {(['pos', 'products', 'inventory', 'purchases', 'finance', 'reports', 'settings'] as ModuleKey[]).map(
                          (mod) => {
                            const active = perms.includes(mod);
                            return (
                              <button
                                key={mod}
                                onClick={() => togglePermission(m, mod)}
                                className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer border ${
                                  active
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400'
                                }`}
                              >
                                {mod}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-emerald-700 dark:text-emerald-400">
                      {m.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-3 px-4 font-medium">Actor</th>
                <th className="py-3 px-4 font-medium">Module</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-4 font-medium">
                    {log.actorName} ({log.actorRole || 'Staff'})
                  </td>
                  <td className="py-3 px-4 text-slate-500">{log.module}</td>
                  <td className="py-3 px-4 text-slate-900 dark:text-slate-100">{log.action}</td>
                  <td className="py-3 px-4 text-slate-500">{log.details || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddStaff}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{t(lang, 'addStaff')}</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              maxLength={100}
              placeholder="Staff Full Name *"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <input
              required
              type="email"
              maxLength={160}
              placeholder="Email *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <input
              maxLength={40}
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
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
