/** The dashboard logins of a site, kept in Supabase Auth and managed by supabase/functions/site-users. */
import { supabase } from './sync';

export interface SiteUser { id: string; email: string; name: string; lastSignIn: string | null }

async function call<T>(action: string, site: string, more: Record<string, string> = {}): Promise<T> {
  const { data, error } = await supabase().functions.invoke('site-users', { body: { action, site, ...more } });
  if (!error) return data as T;
  const res = (error as { context?: unknown }).context;
  if (!(res instanceof Response)) throw new Error('Could not reach the server. Check the connection and try again.');
  const said = await res.json().then(b => b?.error as string | undefined, () => undefined);
  throw new Error(said ?? (res.status === 404 ? 'The site logins service is not installed on the server yet.' : `The server answered ${res.status}.`));
}

export const listSiteUsers = (site: string) => call<{ users: SiteUser[] }>('list', site).then(r => r.users);
export const createSiteUser = (site: string, v: { name: string; email: string; password: string }) => call('create', site, v);
export const setSiteUserPassword = (site: string, id: string, password: string) => call('password', site, { id, password });
export const removeSiteUser = (site: string, id: string) => call('remove', site, { id });
