/**
 * refresh-apis — runs every night (see supabase/sql/refresh_apis_cron.sql) and refreshes the data API
 * values each site's screens use, e.g. prayer times. No browser needed.
 *
 * For every row of moments_published it reads payload.apis (the APIs that site's cards use) and
 * payload.site_vars (the site's city, country, lat, lng, tz), calls each API for today and the days ahead,
 * keeps the chosen variables in payload.api_values[apiId][YYYY-MM-DD], and tells the site's screens to
 * fetch again (Realtime "sync" on careinn-moments:<site>). A failed call leaves the stored days as they were.
 *
 * Deploy:  supabase functions deploy refresh-apis
 * It uses the project's SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, which Supabase provides to functions.
 */
type Api = { id: string; url: string; days: number; variables: string[] };
type Row = { site: string; payload: Record<string, any> };

const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

const pad = (n: number) => String(n).padStart(2, '0');
/** The date in the site's own time zone, so each site's "today" starts at its own midnight. */
function dayIn(tz: string, plus: number) {
  const d = new Date(Date.now() + plus * 86_400_000);
  const [y, m, dd] = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).split('-');
  return { ymd: `${y}-${m}-${dd}`, dmy: `${dd}-${m}-${y}`, year: y, month: String(Number(m)) };
}
const fill = (url: string, vars: Record<string, string>) => url.replace(/\{([\w.]+)\}/g, (s, k) => (k in vars ? encodeURIComponent(vars[k]) : s));
const at = (o: unknown, path: string) => path.split('.').reduce<any>((x, k) => (x != null && typeof x === 'object' ? x[k] : undefined), o);

Deno.serve(async () => {
  const r = await fetch(`${URL_}/rest/v1/moments_published?select=site,payload`, { headers: H });
  if (!r.ok) return new Response(`read failed ${r.status}`, { status: 500 });
  const rows: Row[] = await r.json();
  const report: string[] = [];

  for (const row of rows) {
    const p = row.payload ?? {};
    const apis: Api[] = p.apis ?? [];
    const site: Record<string, string> | null = p.site_vars ?? null;
    if (!apis.length || !site) continue;
    const values: Record<string, Record<string, Record<string, string>>> = p.api_values ?? {};
    const tz = site['site.tz'] || 'UTC';
    const today = dayIn(tz, 0).ymd;
    let changed = false;

    for (const api of apis) {
      const per = (values[api.id] ??= {});
      for (let i = 0; i < Math.max(1, api.days ?? 7); i++) {
        const d = dayIn(tz, i);
        try {
          const res = await fetch(fill(api.url, { ...site, date: d.dmy, year: d.year, month: d.month }));
          if (!res.ok) throw new Error(String(res.status));
          const json = await res.json();
          per[d.ymd] = Object.fromEntries(api.variables.map(v => [v, String(at(json, v) ?? '')]));
          changed = true;
        } catch (e) {
          report.push(`${row.site} ${api.id}: ${(e as Error).message}`);
          break;
        }
      }
      for (const k of Object.keys(per)) if (k < today) delete per[k];
    }

    if (!changed) continue;
    const up = await fetch(`${URL_}/rest/v1/moments_published?site=eq.${encodeURIComponent(row.site)}`, {
      method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' },
      body: JSON.stringify({ payload: { ...p, api_values: values }, updated_at: new Date().toISOString() }),
    });
    if (!up.ok) { report.push(`${row.site}: save failed ${up.status}`); continue; }
    await fetch(`${URL_}/realtime/v1/api/broadcast`, {
      method: 'POST', headers: H,
      body: JSON.stringify({ messages: [{ topic: `careinn-moments:${row.site}`, event: 'sync', payload: { at: new Date().toISOString() }, private: false }] }),
    }).catch(() => {});
  }
  return new Response(JSON.stringify({ ok: report.length === 0, problems: report }), { headers: { 'Content-Type': 'application/json' } });
});
