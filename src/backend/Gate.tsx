/**
 * Starts the dashboard with the backend: sign in with Supabase, load the saved data, then load the app.
 * The app is imported only after the data is in place, because its stores read localStorage when they load.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Toaster } from '../components/ui/sonner';
import DashboardLogin from '../imports/DashboardLogin';
import { accessFrom, startSync, supabase, type Access } from './sync';

const App = lazy(() => import('../App'));

function enter(a: Access) {
  localStorage.setItem('careinn-logged-in', 'true');
  const name = a.name || (a.email.split('@')[0] === 'admin' ? `${(a.orgId ?? 'CareInn').toUpperCase()} Admin` : a.email.split('@')[0]);
  localStorage.setItem('careinn-user-info', JSON.stringify({ email: a.email, name }));
  if (a.orgId) localStorage.setItem('careinn-hospital-id', a.orgId);
  localStorage.setItem('careinn_admin_session', JSON.stringify({ email: a.email, role: a.role === 'super-admin' ? 'super-admin' : 'org-admin' }));
  // The Central Administration portal is for CareInn's own (full access) account only.
  if (a.role !== 'super-admin' && location.pathname.startsWith('/admin')) history.replaceState(null, '', '/');
}

export default function Gate() {
  const [state, setState] = useState<'checking' | 'login' | 'loading' | 'ready' | { error: string }>('checking');

  const open = async (a: Access) => {
    setState('loading');
    try { enter(a); await startSync(a); setState('ready'); }
    catch (e) { setState({ error: e instanceof Error ? e.message : String(e) }); }
  };

  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => data.session ? open(accessFrom(data.session)) : setState('login'));
    const saveErr = (e: Event) => {
      const d = (e as CustomEvent).detail as { ok: boolean; error?: string };
      if (d.ok) toast.success('Saved to the server again'); else toast.error(`Not saved to the server: ${d.error}. Retrying…`);
    };
    let shown = false;
    const remote = (e: Event) => {
      const { by, tell } = (e as CustomEvent).detail as { by?: string; tell?: boolean };
      if (!tell || shown) return; shown = true;
      // Stays until it is answered: a page that still shows the old content would save it over the new one.
      toast(`${by ?? 'Someone'} changed this ${location.pathname.startsWith('/admin') ? 'page' : 'hospital'}'s content`, {
        duration: Infinity, closeButton: true, onDismiss: () => { shown = false; }, action: { label: 'Reload', onClick: () => location.reload() },
      });
    };
    window.addEventListener('careinn-backend', saveErr);
    window.addEventListener('careinn-backend-remote', remote);
    return () => { window.removeEventListener('careinn-backend', saveErr); window.removeEventListener('careinn-backend-remote', remote); };
  }, []);

  const authenticate = async (email: string, password: string) => {
    const { data, error } = await supabase().auth.signInWithPassword({ email, password });
    if (error || !data.session) return error?.message === 'Invalid login credentials' ? 'Wrong email or password.' : error?.message ?? 'Could not sign in.';
    const a = accessFrom(data.session);
    if (a.role !== 'super-admin' && !a.orgId) { await supabase().auth.signOut(); return 'This account is not linked to a site yet.'; }
    void open(a);
    return null;
  };

  if (state === 'login') return <><DashboardLogin onLogin={() => {}} authenticate={authenticate} /><Toaster /></>;
  if (typeof state === 'object') return (
    <div className="h-screen flex flex-col items-center justify-center gap-3 font-['Poppins',sans-serif] text-[#16274D]">
      <p className="text-[18px] font-semibold">Could not load the saved data</p>
      <p className="text-[14px] text-[#6B7280] max-w-md text-center">{state.error}</p>
      <button className="px-5 py-2.5 rounded-lg bg-[#4EBEE3] text-white" onClick={() => location.reload()}>Try again</button>
    </div>
  );
  if (state !== 'ready') return <div className="h-screen flex items-center justify-center font-['Poppins',sans-serif] text-[#6B7280]">Loading…</div>;
  return <Suspense fallback={null}><App /></Suspense>;
}
