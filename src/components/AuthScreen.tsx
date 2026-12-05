import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, HelpCircle, Languages, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { t } from '../lib/i18n';
import { STORE_ASSETS } from '../lib/seedData';
import type { LanguageCode } from '../types/store';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

/** Turn Firebase error codes into short, generic messages (never reveal whether an email exists). */
function authErrorMessage(err: unknown, lang: LanguageCode): string {
  const code = (err as { code?: string })?.code || '';
  const km = lang === 'km';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return km ? 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ។' : 'Wrong email or password.';
    case 'auth/too-many-requests':
      return km
        ? 'ព្យាយាមច្រើនដងពេក។ សូមរង់ចាំបន្តិច ហើយសាកម្តងទៀត។'
        : 'Too many attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return km ? 'គណនីនេះត្រូវបានបិទ។ សូមទាក់ទងម្ចាស់ហាង។' : 'This account is disabled. Contact your store owner.';
    case 'auth/email-not-verified':
      return km
        ? 'សូមបញ្ជាក់អ៊ីមែលរបស់អ្នកជាមុនសិន។ យើងបានផ្ញើតំណបញ្ជាក់ទៅប្រអប់សំបុត្ររបស់អ្នក។'
        : 'Please verify your email first. We sent a verification link to your inbox.';
    case 'auth/operation-not-allowed':
      return km
        ? 'ការចូលដោយអ៊ីមែល/ពាក្យសម្ងាត់មិនទាន់បានបើកនៅក្នុង Firebase ទេ។'
        : 'Email/password sign-in is not enabled in Firebase yet.';
    case 'auth/unauthorized-domain':
      return km
        ? `ដែន ${window.location.hostname} មិនទាន់បានអនុញ្ញាតនៅក្នុង Firebase ទេ។ ម្ចាស់ប្រព័ន្ធត្រូវបន្ថែមវានៅ Authentication → Settings → Authorized domains។`
        : `${window.location.hostname} is not an authorized domain in Firebase. The owner must add it under Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return km ? 'ផ្ទាំងចូលប្រព័ន្ធត្រូវបានបិទ។' : 'The sign-in window was closed.';
    case 'auth/popup-blocked':
      return km ? 'Browser បានរារាំងផ្ទាំងចូល។ សូមអនុញ្ញាត pop-up។' : 'The browser blocked the sign-in popup. Allow pop-ups and retry.';
    case 'auth/network-request-failed':
      return km ? 'មិនអាចភ្ជាប់អ៊ីនធឺណិតបានទេ។' : 'Network error. Check your connection.';
    default:
      return km ? 'មិនអាចចូលប្រព័ន្ធបានទេ។ សូមសាកម្តងទៀត។' : 'Unable to sign in. Please try again.';
  }
}

export function AuthScreen() {
  const { signIn, signInWithEmail, resetPassword, lang, setLang } = useStore();
  const km = lang === 'km';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState<'email' | 'google' | null>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Client-side validation before anything is sent.
  const validate = (checkPassword = true) => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = km ? 'សូមបញ្ចូលអ៊ីមែល។' : 'Email is required.';
    else if (!EMAIL_RE.test(email.trim())) next.email = km ? 'អ៊ីមែលមិនត្រឹមត្រូវ។' : 'Enter a valid email address.';
    if (checkPassword) {
      if (!password) next.password = km ? 'សូមបញ្ចូលពាក្យសម្ងាត់។' : 'Password is required.';
      else if (password.length < MIN_PASSWORD)
        next.password = km
          ? `ពាក្យសម្ងាត់ត្រូវមានយ៉ាងហោចណាស់ ${MIN_PASSWORD} តួ។`
          : `Password must be at least ${MIN_PASSWORD} characters.`;
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!validate()) return;
    setLoading('email');
    try {
      await signInWithEmail(email.trim(), password, remember);
      // ProtectedRoute redirects to ?next or /dashboard once the session is set.
    } catch (err) {
      setError(authErrorMessage(err, lang));
    } finally {
      setPassword(''); // never keep the password around after an attempt
      setLoading(null);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setLoading('google');
    try {
      await signIn(remember);
    } catch (err) {
      setError(authErrorMessage(err, lang));
    } finally {
      setLoading(null);
    }
  };

  const handleReset = async () => {
    setError(null);
    setNotice(null);
    if (!validate(false)) return;
    try {
      await resetPassword(email.trim());
    } catch {
      // Same message whether or not the account exists.
    }
    setNotice(
      km
        ? 'ប្រសិនបើមានគណនីសម្រាប់អ៊ីមែលនេះ យើងបានផ្ញើតំណប្តូរពាក្យសម្ងាត់ទៅហើយ។'
        : 'If an account exists for this email, a password reset link has been sent.'
    );
  };

  const inputCls =
    'w-full px-3 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40';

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
                ? 'ចូលដោយអ៊ីមែល និងពាក្យសម្ងាត់ ឬគណនី Google របស់អ្នក។'
                : 'Sign in with your email and password, or your Google account.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300"
            >
              {notice}
            </div>
          )}

          <form onSubmit={handleEmailLogin} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {km ? 'អ៊ីមែល' : 'Email'}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!fieldErrors.email}
                className={`${inputCls} ${fieldErrors.email ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'}`}
                placeholder="you@example.com"
              />
              {fieldErrors.email && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.email}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {km ? 'ពាក្យសម្ងាត់' : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!fieldErrors.password}
                  className={`${inputCls} pr-10 ${fieldErrors.password ? 'border-red-400' : 'border-slate-200 dark:border-slate-700'}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.password}</p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-700"
                />
                {km ? 'ចងចាំខ្ញុំ' : 'Remember me'}
              </label>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {km ? 'ភ្លេចពាក្យសម្ងាត់?' : 'Forgot password?'}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading !== null}
              className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading === 'email' && (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              )}
              <span>{loading === 'email' ? (km ? 'កំពុងចូល...' : 'Signing in...') : km ? 'ចូលប្រព័ន្ធ' : 'Sign in'}</span>
            </button>
          </form>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            {km ? 'ឬ' : 'or'}
            <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading !== null}
            className="w-full py-3 px-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-800 dark:text-slate-100 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-3 cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{loading === 'google' ? '...' : t(lang, 'signInWithGoogle')}</span>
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
