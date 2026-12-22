import { test } from 'node:test';
import assert from 'node:assert/strict';

/** The site-users function (supabase/functions/site-users) against a stand-in for Supabase Auth. */
const SECRET = 'sb_secret_test';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
type U = { id: string; email: string; password?: string; app_metadata: Record<string, string>; user_metadata: Record<string, string>; last_sign_in_at?: string };
let users: U[] = [];
const tokens: Record<string, string> = { boss: 'admin@careinn.com', dallah: 'admin@dallah.com' };

function reset(extra: U[] = []) {
  users = [
    { id: uuid(1), email: 'admin@careinn.com', app_metadata: { role: 'super-admin' }, user_metadata: {} },
    { id: uuid(2), email: 'admin@dallah.com', app_metadata: { role: 'site-admin', org_id: 'dallah' }, user_metadata: {} },
    ...extra,
  ];
}

globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const h = init.headers as Record<string, string>, u = new URL(url), method = init.method ?? 'GET';
  const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  if (u.pathname === '/auth/v1/user') {
    const me = users.find(x => x.email === tokens[(h.Authorization ?? '').replace('Bearer ', '')]);
    return me ? send(200, me) : send(401, { msg: 'invalid token' });
  }
  if (h.apikey !== SECRET) return send(401, { msg: 'no key' });
  const id = u.pathname.split('/admin/users/')[1], body = init.body ? JSON.parse(String(init.body)) : {};
  if (!id && method === 'GET') { const p = Number(u.searchParams.get('page')), n = Number(u.searchParams.get('per_page')); return send(200, { users: users.slice((p - 1) * n, p * n) }); }
  if (!id) { const made = { id: uuid(users.length + 1), ...body }; users.push(made); return send(200, made); }
  const found = users.find(x => x.id === id);
  if (!found) return send(404, { msg: 'User not found' });
  if (method === 'DELETE') { users = users.filter(x => x !== found); return send(200, {}); }
  if (method === 'PUT') Object.assign(found, body);
  return send(200, found);
}) as typeof fetch;

let handler: (r: Request) => Promise<Response>;
(globalThis as Record<string, unknown>).Deno = {
  env: { get: (n: string) => ({ SUPABASE_URL: 'https://x.test', SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET }) } as Record<string, string>)[n] },
  serve: (f: typeof handler) => { handler = f; },
};
await import('../../supabase/functions/site-users/index.ts');

async function call(token: string | null, body: unknown) {
  const r = await handler(new Request('https://x.test/functions/v1/site-users', {
    method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body),
  }));
  return { status: r.status, body: await r.json() };
}
const add = (over = {}) => ({ action: 'create', site: 'bits-arabia', email: ' New@Bits.test ', name: 'New person', password: 'long-enough', ...over });

test('a new login opens its site only and is ready at once', async () => {
  reset();
  const r = await call('boss', add());
  assert.equal(r.status, 200);
  const made = users.at(-1) as U & { email_confirm: boolean };
  assert.equal(made.email, 'new@bits.test');
  assert.deepEqual(made.app_metadata, { role: 'site-admin', org_id: 'bits-arabia' });
  assert.equal(made.email_confirm, true);
  assert.ok(!JSON.stringify(r.body).includes('long-enough'), 'the password is never sent back');
  assert.deepEqual((await call('boss', { action: 'list', site: 'bits-arabia' })).body.users.map((u: U) => u.email), ['new@bits.test']);
});

test('only a full-access account may use it', async () => {
  reset();
  for (const action of ['list', 'create', 'password', 'remove']) {
    assert.equal((await call('dallah', add({ action, site: 'dallah', id: uuid(2) }))).status, 403);
    assert.equal((await call(null, add({ action, id: uuid(2) }))).status, 401);
    assert.equal((await call('made-up', add({ action, id: uuid(2) }))).status, 401);
  }
  assert.equal(users.length, 2);
  assert.equal(users[1].password, undefined);
});

test('full-access accounts and other sites cannot be changed or removed', async () => {
  reset();
  for (const id of [uuid(1), uuid(2)]) {
    assert.equal((await call('boss', { action: 'password', site: 'bits-arabia', id, password: 'long-enough' })).status, 403);
    assert.equal((await call('boss', { action: 'remove', site: 'bits-arabia', id })).status, 403);
  }
  assert.equal((await call('boss', { action: 'remove', site: 'dallah', id: '../users' })).status, 400);
  assert.equal(users.length, 2);
  assert.ok(users.every(u => u.password === undefined));
});

test('an email with a login is refused, one made by hand is linked', async () => {
  reset([{ id: uuid(3), email: 'hand@bits.test', app_metadata: {}, user_metadata: {} }]);
  assert.equal((await call('boss', add({ email: 'admin@careinn.com' }))).status, 409);
  assert.equal((await call('boss', add({ email: 'Admin@Dallah.com' }))).status, 409);
  assert.deepEqual(users[1].app_metadata, { role: 'site-admin', org_id: 'dallah' });
  assert.equal((await call('boss', add({ email: 'hand@bits.test' }))).status, 200);
  assert.equal(users.length, 3);
  assert.deepEqual(users[2].app_metadata, { role: 'site-admin', org_id: 'bits-arabia' });
});

test('bad input is refused before anything is saved', async () => {
  reset();
  for (const over of [{ email: 'nope' }, { password: 'short' }, { password: undefined }, { site: '' }, { site: '../x' }, { action: 'other' }])
    assert.equal((await call('boss', add(over))).status, 400);
  assert.equal(users.length, 2);
});

test('password change and removal work on the site\'s own login', async () => {
  reset();
  assert.equal((await call('boss', { action: 'password', site: 'dallah', id: uuid(2), password: 'brand-new-one' })).status, 200);
  assert.equal(users[1].password, 'brand-new-one');
  assert.equal((await call('boss', { action: 'remove', site: 'dallah', id: uuid(2) })).status, 200);
  assert.deepEqual(users.map(u => u.email), ['admin@careinn.com']);
});

test('logins past the first page are found', async () => {
  reset(Array.from({ length: 205 }, (_, i) => ({ id: uuid(10 + i), email: `u${i}@bits.test`, app_metadata: { role: 'site-admin', org_id: 'bits-arabia' }, user_metadata: {} })));
  assert.equal((await call('boss', { action: 'list', site: 'bits-arabia' })).body.users.length, 205);
  assert.equal((await call('boss', add({ email: 'u204@bits.test' }))).status, 409);
});

test('the browser may call it from the dashboard', async () => {
  const r = await handler(new Request('https://x.test/functions/v1/site-users', { method: 'OPTIONS' }));
  assert.equal(r.status, 204);
  assert.match(r.headers.get('Access-Control-Allow-Headers') ?? '', /authorization/);
});
