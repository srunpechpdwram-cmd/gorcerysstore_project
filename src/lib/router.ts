import { useEffect, useState } from 'react';

// Tiny history-based router: the app has one shell, so a full router library is not needed.
// Paths: /login and /<moduleKey> (e.g. /dashboard, /pos). vercel.json rewrites all paths to index.html.

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', emit);
}

/** Navigate to a path. `replace` swaps the current history entry (used for redirects and logout). */
export function navigateTo(path: string, replace = false) {
  const current = window.location.pathname + window.location.search;
  if (current === path) return;
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  emit();
}

/** Current pathname + search, re-rendering on navigation and Back/Forward. */
export function useLocation() {
  const read = () => ({ pathname: window.location.pathname, search: window.location.search });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const fn = () => setLoc(read());
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return loc;
}

/** Only allow same-site relative paths as a post-login return target (prevents open redirects). */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) {
    return '/dashboard';
  }
  return raw;
}
