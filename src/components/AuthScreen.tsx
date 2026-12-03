import { useState } from 'react';
import { HelpCircle, Languages, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { t } from '../lib/i18n';
import { STORE_ASSETS } from '../lib/seedData';

export function AuthScreen() {
  const { signIn, lang, setLang } = useStore();
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between p-6">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={STORE_ASSETS.logo}
            alt="PhsarPro"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
          />
          <span className="text-lg font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {t(lang, 'appName')}
          </span>
        </div>

        <button
          onClick={() => setLang(lang === 'km' ? 'en' : 'km')}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Languages className="w-4 h-4" />
          {lang === 'km' ? 'English' : 'ភាសាខ្មែរ'}
        </button>
      </div>

      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch my-8">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-between">
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
              {t(lang, 'appSubtitle')}
            </p>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {t(lang, 'loginTitle')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              {t(lang, 'loginDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 mt-8 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'posSection')}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                Barcode · KHQR · Thermal Receipt
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'inventory')}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                Stocktake · Expiry · Transfers
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'finance')}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                USD/KHR · P&L · Audit Log
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 flex flex-col justify-center space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-sm font-semibold">
              <ShieldCheck className="w-5 h-5" />
              <span>{lang === 'km' ? 'ការចូលប្រព័ន្ធសុវត្ថិភាព' : 'Secure Staff Sign-In'}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'km'
                ? 'ប្រើប្រាស់គណនី Google របស់អ្នកដើម្បីចូលដំណើរការហាង និងបញ្ជីលក់។'
                : 'Sign in with your verified Google account to open your grocery store workspace.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={loading}
            className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-3 cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{loading ? '...' : t(lang, 'signInWithGoogle')}</span>
          </button>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowForgot((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{t(lang, 'forgotPasswordTitle')}</span>
            </button>

            {showForgot && (
              <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p>{t(lang, 'forgotPasswordDesc')}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl w-full mx-auto text-xs text-slate-500 dark:text-slate-500 flex items-center justify-between">
        <span>PhsarPro Grocery Management</span>
        <span>Khmer · English · USD / KHR</span>
      </div>
    </div>
  );
}
