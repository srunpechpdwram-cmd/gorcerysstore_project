import { useState } from 'react';
import {
  BarChart3,
  Boxes,
  Calculator,
  ClipboardList,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Tag,
  Truck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinanceView } from './components/FinanceView';
import { InventoryView } from './components/InventoryView';
import { PosView } from './components/PosView';
import { ProductsView } from './components/ProductsView';
import { ProfileView } from './components/ProfileView';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PromotionsView } from './components/PromotionsView';
import { PurchasesView } from './components/PurchasesView';
import { ReportsView } from './components/ReportsView';
import { SalesView } from './components/SalesView';
import { SettingsView } from './components/SettingsView';
import { SuppliersView } from './components/SuppliersView';
import { UsersRolesView } from './components/UsersRolesView';
import { StoreProvider, useStore } from './context/StoreContext';
import { t } from './lib/i18n';
import { navigateTo, useLocation } from './lib/router';
import { STORE_ASSETS } from './lib/seedData';
import type { ModuleKey } from './types/store';

const MODULE_KEYS: ModuleKey[] = [
  'dashboard', 'pos', 'products', 'inventory', 'purchases', 'suppliers', 'customers',
  'sales', 'promotions', 'finance', 'reports', 'users', 'settings', 'profile',
];

// Rendered only inside <ProtectedRoute>, so a signed-in user is guaranteed here.
function MainShell() {
  const {
    storeReady,
    store,
    lang,
    setLang,
    darkMode,
    setDarkMode,
    effectiveRole,
    hasPermission,
    signOut,
    refreshError,
  } = useStore();

  // The URL is the source of truth for the open module: /dashboard, /pos, ...
  const { pathname } = useLocation();
  const pathKey = pathname.slice(1) as ModuleKey;
  const activeModule: ModuleKey = MODULE_KEYS.includes(pathKey) ? pathKey : 'dashboard';
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!storeReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        {t(lang, 'loadingStore')}
      </div>
    );
  }

  const posNavItems: { key: ModuleKey; label: string; icon: typeof ShoppingCart }[] = [
    { key: 'pos', label: t(lang, 'pos'), icon: ShoppingCart },
    { key: 'sales', label: t(lang, 'sales'), icon: Receipt },
  ];

  const adminNavItems: { key: ModuleKey; label: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dashboard', label: t(lang, 'dashboard'), icon: LayoutDashboard },
    { key: 'products', label: t(lang, 'products'), icon: Package },
    { key: 'inventory', label: t(lang, 'inventory'), icon: Boxes },
    { key: 'purchases', label: t(lang, 'purchases'), icon: ClipboardList },
    { key: 'suppliers', label: t(lang, 'suppliers'), icon: Truck },
    { key: 'customers', label: t(lang, 'customers'), icon: Users },
    { key: 'promotions', label: t(lang, 'promotions'), icon: Tag },
    { key: 'finance', label: t(lang, 'finance'), icon: Calculator },
    { key: 'reports', label: t(lang, 'reports'), icon: BarChart3 },
    { key: 'users', label: t(lang, 'users'), icon: ShieldCheck },
    { key: 'settings', label: t(lang, 'settings'), icon: Settings },
    { key: 'profile', label: t(lang, 'profile'), icon: UserCircle },
  ];

  const visiblePos = posNavItems.filter((i) => hasPermission(i.key));
  const visibleAdmin = adminNavItems.filter((i) => hasPermission(i.key));

  const currentMod: ModuleKey = hasPermission(activeModule)
    ? activeModule
    : visiblePos[0]?.key || visibleAdmin[0]?.key || 'profile';

  const navigate = (m: ModuleKey) => {
    navigateTo(`/${m}`);
    setMobileNavOpen(false);
  };

  const renderModule = () => {
    switch (currentMod) {
      case 'dashboard':
        return <DashboardView onNavigate={navigate} />;
      case 'pos':
        return <PosView />;
      case 'products':
        return <ProductsView />;
      case 'inventory':
        return <InventoryView />;
      case 'purchases':
        return <PurchasesView />;
      case 'suppliers':
        return <SuppliersView />;
      case 'customers':
        return <CustomersView />;
      case 'sales':
        return <SalesView />;
      case 'promotions':
        return <PromotionsView />;
      case 'finance':
        return <FinanceView />;
      case 'reports':
        return <ReportsView />;
      case 'users':
        return <UsersRolesView />;
      case 'settings':
        return <SettingsView />;
      case 'profile':
        return <ProfileView />;
      default:
        return <DashboardView onNavigate={navigate} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="flex items-center gap-3 px-3 pt-1">
          <img
            src={store?.logoUrl || STORE_ASSETS.logo}
            alt={store?.name || 'PhsarPro'}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {lang === 'km' && store?.nameKm ? store.nameKm : store?.name || 'PhsarPro'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">{effectiveRole}</p>
          </div>
        </div>

        {visiblePos.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {t(lang, 'posSection')}
            </p>
            {visiblePos.map((item) => {
              const Icon = item.icon;
              const active = currentMod === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(item.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {visibleAdmin.length > 0 && (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {t(lang, 'adminSection')}
            </p>
            {visibleAdmin.map((item) => {
              const Icon = item.icon;
              const active = currentMod === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(item.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
        <button
          onClick={() => signOut()}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{t(lang, 'signOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex w-64 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-white dark:bg-slate-900 h-full p-4 border-r border-slate-200 dark:border-slate-800 overflow-y-auto">
            <div className="flex justify-end mb-2">
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="no-print h-14 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {t(lang, currentMod)}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setLang(lang === 'km' ? 'en' : 'km')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'km' ? 'EN' : 'ខ្មែរ'}</span>
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {hasPermission('pos') && currentMod !== 'pos' && (
              <button
                onClick={() => navigate('pos')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{t(lang, 'pos')}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {refreshError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {refreshError}
            </div>
          )}
          {renderModule()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <ProtectedRoute>
          <MainShell />
        </ProtectedRoute>
      </StoreProvider>
    </ErrorBoundary>
  );
}
