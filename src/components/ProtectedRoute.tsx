import { useEffect, type ReactNode } from 'react';
import { useStore } from '../context/StoreContext';
import { auth } from '../lib/firebase';
import { t } from '../lib/i18n';
import { navigateTo, safeNext, useLocation } from '../lib/router';
import { AuthScreen } from './AuthScreen';

/**
 * Guards every private page.
 * - Signed out on any page   -> /login?next=<page> (shows the login screen, never the page)
 * - Signed in on /login      -> back to ?next or /dashboard
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, authReady, lang } = useStore();
  const { pathname, search } = useLocation();
  const onLogin = pathname === '/login';

  useEffect(() => {
    if (!authReady) return;
    if (!user && !onLogin) {
      const target = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
      navigateTo(`/login${target}`, true);
    } else if (user && onLogin) {
      navigateTo(safeNext(new URLSearchParams(search).get('next')), true);
    }
  }, [authReady, user, onLogin, pathname, search]);

  // If the browser restores this page from its back/forward cache after logout, reload it
  // so the guard runs again instead of showing a frozen snapshot of a private page.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && !auth.currentUser) window.location.reload();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  if (!authReady || (user && onLogin)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        {t(lang, 'loadingStore')}
      </div>
    );
  }

  if (!user) return <AuthScreen />;

  return <>{children}</>;
}
