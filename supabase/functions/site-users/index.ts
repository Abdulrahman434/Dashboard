/**
 * site-users — the dashboard logins of a site (admin → Sites → a site → Users), kept in Supabase Auth.
 * Creating accounts needs the project's secret key, so the admin portal asks this function to do it.
 *
 * POST { action, site, … } with the signed-in person's token. Only a full-access (super-admin) account may call it:
 *   list                                → { users: [{ id, email, name, lastSignIn }] }
 *   create   { email, name, password }  → a login that opens this site only, ready at once (no e-mail is sent)
 *   password { id, password }           → a new password for one of this site's logins
 *   remove   { id }                     → deletes one of this site's logins
 * It never reads or changes a full-access account or another site's login, and never returns a password.
 *
 * Deploy:  supabase functions deploy site-users
 * It uses the project's own URL and secret key, which Supabase provides to functions.
 */
export {};
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

type AuthUser = {
  id: string; email?: string; last_sign_in_at?: string | null;
  app_metadata?: { role?: string; org_id?: string }; user_metadata?: { name?: string };
};

const AUTH = `${Deno.env.get('SUPABASE_URL')}/auth/v1`;
const SECRET: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const PER_PAGE = 200;

class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** One call to Supabase Auth with the project's secret key. */
async function auth(path: string, method = 'GET', body?: unknown): Promise<any> {
  const r = await fetch(`${AUTH}/admin/users${path}`, {
    method, headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Refused(r.status === 422 ? 422 : 502, data.msg ?? data.message ?? `Supabase answered ${r.status}`);
  return data;
}

async function allUsers(): Promise<AuthUser[]> {
  const out: AuthUser[] = [];
  for (let page = 1; ; page++) {
    const { users = [] } = await auth(`?page=${page}&per_page=${PER_PAGE}`);
    out.push(...users);
    if (users.length < PER_PAGE) return out;
  }
}

const isOfSite = (u: AuthUser, site: string) => u.app_metadata?.role === 'site-admin' && u.app_metadata.org_id === site;
const shown = (u: AuthUser) => ({ id: u.id, email: u.email ?? '', name: u.user_metadata?.name ?? '', lastSignIn: u.last_sign_in_at ?? null });

function goodPassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 8) throw new Refused(400, 'Password must be at least 8 characters.');
  return p;
}

/** The login with this id, only if it belongs to the site. */
async function loginOf(site: string, id: unknown): Promise<AuthUser> {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new Refused(400, 'Unknown user.');
  const u: AuthUser = await auth(`/${id}`);
  if (!isOfSite(u, site)) throw new Refused(403, 'This login does not belong to this site.');
  return u;
}

async function answer(req: Request): Promise<unknown> {
  // Ask Supabase who is calling: the role as it is now, not as it was when they signed in.
  const who = await fetch(`${AUTH}/user`, { headers: { apikey: SECRET, Authorization: req.headers.get('Authorization') ?? '' } });
  if (!who.ok) throw new Refused(401, 'Sign in again.');
  const me: AuthUser = await who.json();
  if (me.app_metadata?.role !== 'super-admin') throw new Refused(403, 'Only CareInn administrators can manage site logins.');

  const { action, site, id, email, name, password } = await req.json().catch(() => ({}));
  if (typeof site !== 'string' || !/^[a-z0-9-]{2,60}$/i.test(site)) throw new Refused(400, 'Unknown site.');

  if (action === 'list') return { users: (await allUsers()).filter(u => isOfSite(u, site)).map(shown) };

  if (action === 'create') {
    const mail = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new Refused(400, 'Enter a valid email address.');
    const account = {
      email: mail, password: goodPassword(password), email_confirm: true,
      user_metadata: { name: String(name ?? '').trim() }, app_metadata: { role: 'site-admin', org_id: site },
    };
    const have = (await allUsers()).find(u => u.email?.toLowerCase() === mail);
    if (have?.app_metadata?.role) throw new Refused(409, 'This email already has a login.');
    // An account made by hand in Supabase opens nothing yet: link it to this site instead of refusing it.
    return { user: shown(have ? await auth(`/${have.id}`, 'PUT', account) : await auth('', 'POST', account)) };
  }

  if (action === 'password') {
    const next = goodPassword(password);
    const u = await loginOf(site, id);
    await auth(`/${u.id}`, 'PUT', { password: next });
    return { ok: true };
  }

  if (action === 'remove') {
    const u = await loginOf(site, id);
    await auth(`/${u.id}`, 'DELETE');
    return { ok: true };
  }

  throw new Refused(400, 'Unknown action.');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try { return reply(200, await answer(req)); }
  catch (e) {
    if (e instanceof Refused) return reply(e.status, { error: e.message });
    console.error(e);
    return reply(500, { error: 'Something went wrong on the server.' });
  }
});
