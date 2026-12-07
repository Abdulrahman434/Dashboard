/**
 * Minimal path router for /admin/* (the hospital dashboard keeps its own hash routing).
 * Vercel already rewrites every non-asset path to index.html, so deep links work.
 */
import { useEffect, useState } from 'react';

const listeners = new Set<() => void>();

export function navigate(path: string) {
  if (window.location.pathname !== path) window.history.pushState(null, '', path);
  listeners.forEach(l => l());
}

export function useAdminPath(): string[] {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    listeners.add(update);
    window.addEventListener('popstate', update);
    return () => { listeners.delete(update); window.removeEventListener('popstate', update); };
  }, []);
  // "/admin/organizations/org-demo/devices" → ["organizations", "org-demo", "devices"]
  return path.replace(/^\/admin\/?/, '').split('/').filter(Boolean);
}

export const isAdminPath = () => /^\/admin(\/|$)/.test(window.location.pathname);
