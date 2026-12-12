/**
 * Creates (or updates) one admin account per site in Supabase Auth.
 * Run it yourself; it needs the service-role key, which must never be committed or put in the app.
 *
 *   PowerShell:
 *   $env:SUPABASE_URL="https://<project-ref>.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="<service-role key>"
 *   $env:SITE_ADMIN_PASSWORD="<password>"
 *   node scripts/create-site-accounts.mjs
 *
 * Accounts are admin@<site>.com, confirmed straight away (no e-mail is sent).
 * Running it again resets the password and the access to what is listed here.
 */
const SITES = [
  { email: 'admin@careinn.com', role: 'super-admin' },                 // full access, all sites + admin portal
  { email: 'admin@burjeel.com', role: 'site-admin', org_id: 'burjeel' },
  { email: 'admin@dallah.com', role: 'site-admin', org_id: 'dallah' },
  { email: 'admin@slh.com', role: 'site-admin', org_id: 'slh' },
  { email: 'admin@caremed.com', role: 'site-admin', org_id: 'caremed' },
  { email: 'admin@fakeeh.com', role: 'site-admin', org_id: 'dsfh' },
  { email: 'admin@imc.com', role: 'site-admin', org_id: 'imc' },
];

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, password = process.env.SITE_ADMIN_PASSWORD;
if (!url || !key || !password) { console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SITE_ADMIN_PASSWORD first.'); process.exit(1); }
const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

const existing = new Map();
for (let page = 1; ; page++) {
  const r = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: h });
  if (!r.ok) { console.error('Could not list users:', r.status, await r.text()); process.exit(1); }
  const { users } = await r.json();
  users.forEach(u => existing.set(u.email, u.id));
  if (users.length < 200) break;
}

for (const s of SITES) {
  const body = { email: s.email, password, email_confirm: true, app_metadata: { role: s.role, ...(s.org_id ? { org_id: s.org_id } : {}) } };
  const id = existing.get(s.email);
  const r = await fetch(id ? `${url}/auth/v1/admin/users/${id}` : `${url}/auth/v1/admin/users`, { method: id ? 'PUT' : 'POST', headers: h, body: JSON.stringify(body) });
  console.log(r.ok ? `${id ? 'updated' : 'created'}  ${s.email}  (${s.org_id ?? 'all sites'})` : `FAILED   ${s.email}: ${r.status} ${await r.text()}`);
}
