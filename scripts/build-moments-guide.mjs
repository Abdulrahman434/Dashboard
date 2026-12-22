#!/usr/bin/env node
/**
 * Builds docs/moments-spec/guide.html — the Moments developer guide as one self-contained page —
 * from GUIDE.md (the text) and updates.json (what changed in each version).
 *
 *   node scripts/build-moments-guide.mjs
 *
 * Run it after every change to GUIDE.md or updates.json and commit guide.html with them.
 * Mermaid diagrams are drawn once with @mermaid-js/mermaid-cli (needs Chrome or Edge; set
 * CHROME_PATH if it is not found) and kept in docs/moments-spec/diagrams/<hash>.svg, so later
 * builds need no browser unless a diagram changes.
 * The admin portal shows guide.html under Documentation → Moments Developer Guide.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { bundle } from './guide-bundle.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'docs', 'moments-spec');
const DIAGRAMS = join(DIR, 'diagrams');
const md = readFileSync(join(DIR, 'GUIDE.md'), 'utf8').replace(/\r\n/g, '\n');
const updates = JSON.parse(readFileSync(join(DIR, 'updates.json'), 'utf8'));
const FILES = ['GUIDE.md', 'moments.schema.json', 'openapi.yaml', 'asyncapi.yaml', 'tables.sql', 'tables.mysql.sql', 'seed.json', 'api.html', 'updates.json', 'guide.html'];
const TAGS = { new: 'New', changed: 'Changed', open: 'Still open', issue: 'Issue' };
const TAG_RANK = { issue: 0, changed: 1, new: 2, open: 3 };

// ── helpers ──────────────────────────────────────────────────────────────────
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fileLink = name => `<a class="file" href="${name}" data-file="${name}"><code>${esc(name)}</code></a>`;
const idOf = num => 's' + String(num).replace('.', '-');
const headingIds = new Set();

function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![\w*])/g, '$1<i>$2</i>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u}">${t}</a>`);
  // "section 6.5" and "(6.2)" become links to that part of the guide
  s = s.replace(/\bsection (\d+(?:\.\d+)?)/g, (m, n) => headingIds.has(idOf(n)) ? `<a href="#${idOf(n)}">${m}</a>` : m);
  s = s.replace(/\((\d+\.\d+(?:, \d+\.\d+)*)\)/g, (m, list) => '(' + list.split(', ').map(n => headingIds.has(idOf(n)) ? `<a href="#${idOf(n)}">${n}</a>` : n).join(', ') + ')');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => FILES.includes(codes[+i]) ? fileLink(codes[+i]) : `<code>${esc(codes[+i])}</code>`);
  return s;
}

// ── mermaid → inline SVG (cached by content hash) ────────────────────────────
const usedDiagrams = new Set();
function browserPath() {
  const c = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return c.find(p => p && existsSync(p));
}
function diagram(src) {
  const hash = createHash('sha1').update(src).digest('hex').slice(0, 10);
  const file = join(DIAGRAMS, `${hash}.svg`);
  if (!existsSync(file)) {
    mkdirSync(DIAGRAMS, { recursive: true });
    const tmp = join(tmpdir(), `moments-guide-${hash}`);
    mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, 'in.mmd'), src);
    writeFileSync(join(tmp, 'config.json'), JSON.stringify({
      theme: 'base',
      themeVariables: {
        fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: '15px',
        primaryColor: '#E7EBF3', primaryBorderColor: '#1B2F5B', primaryTextColor: '#17212B',
        secondaryColor: '#E3F4FA', tertiaryColor: '#F4F6F9', lineColor: '#6F7C88',
        clusterBkg: '#F7F9FB', clusterBorder: '#C9D2DC', actorBkg: '#E7EBF3', actorBorder: '#1B2F5B',
        signalColor: '#4A5764', noteBkgColor: '#FFF3DC', noteBorderColor: '#E5C483',
      },
      flowchart: { curve: 'basis', padding: 12 },
    }));
    const b = browserPath();
    if (b) writeFileSync(join(tmp, 'p.json'), JSON.stringify({ executablePath: b, args: ['--no-sandbox'] }));
    const q = p => `"${p}"`;
    console.log(`Drawing diagram ${hash} with mermaid-cli…`);
    execSync(`npx -y @mermaid-js/mermaid-cli@11 -i ${q(join(tmp, 'in.mmd'))} -o ${q(file)} -c ${q(join(tmp, 'config.json'))}`
      + (b ? ` -p ${q(join(tmp, 'p.json'))}` : '') + ` -b white -I d-${hash}`,
      { stdio: 'inherit', env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' } });
  }
  usedDiagrams.add(`${hash}.svg`);
  const svg = readFileSync(file, 'utf8').replace(/^<\?xml[^>]*>\s*/, '');
  return `<figure class="diagram">${svg}</figure>`;
}

// ── specimens: cards and screens drawn by the dashboard's own components ─────
// scripts/guide-cards.tsx runs MomentCard and ScreenPreview with the dashboard's card types, so every card
// and screen below is exactly what the dashboard shows. Only the dashboard chrome around them is drawn here,
// following the real pages (Moments, Moments Creator, Third-Party Services → APIs). "Planned" marks what the
// app does not have yet.
const CARDS_CJS = join(ROOT, 'node_modules', '.cache', 'guide', 'cards.cjs');
await bundle(join(ROOT, 'scripts', 'guide-cards.tsx'), CARDS_CJS);
const R = createRequire(import.meta.url)(CARDS_CJS);
writeFileSync(join(DIR, 'seed.json'), JSON.stringify(R.seed(), null, 2) + '\n');
const ROSE = '#B83B6E';
const PLANNED = '<span class="tagp">Planned</span>';
const fig = (inner, title, cap) => `<figure class="dev">${inner}<figcaption><b>${title}</b>${cap}</figcaption></figure>`;
const popup = (title, sub, body, wide = false) => `<div class="mdl${wide ? ' wide' : ''}"><div class="m-head"><div><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div><i class="x">×</i></div>${body}
  <div class="m-foot"><span class="btn ghost">Cancel</span><span class="btn pri">Save</span></div></div>`;
const sec = (title, open, body = '', right = '') => `<div class="sec"><div class="sec-h"><i>${open ? '▾' : '▸'}</i>${title}${right ? `<small>${right}</small>` : ''}</div>${open ? `<div class="sec-b">${body}</div>` : ''}</div>`;
const fld = (label, inner) => `<div class="fld"><label>${label}</label>${inner}</div>`;
const seg = (opts, on) => `<span class="segm">${opts.map(o => `<i${o === on ? ' class="on"' : ''}>${o}</i>`).join('')}</span>`;
const chips = (opts, on = []) => `<span class="chp">${opts.map(o => `<i${on.includes(o) ? ' class="on"' : ''}>${o}</i>`).join('')}</span>`;
const tog = on => `<span class="tog${on ? ' on' : ''}"></span>`;
const tri = (en, ar) => `<div class="tri"><span><em>EN</em>${en}</span><span dir="rtl"><em>AR</em>${ar}</span></div>`;
const sel = t => `<b class="sel">${t} ▾</b>`;
const colours = on => `<span class="cpk">${[['brand', R.BRAND, 'Brand'], ['accent', R.ACCENT, 'Accent']].map(([k, c, l]) => `<i class="${on === k ? 'on' : ''}"><s style="background:${c}"></s>${l}</i>`).join('')}${['#E21F26', '#0E7C66', '#8A5CF6', '#F59E0B'].map(c => `<i class="dot${on === c ? ' on' : ''}"><s style="background:${c}"></s></i>`).join('')}<i class="${on.startsWith('#') && on !== '#E21F26' ? 'on' : ''}"><s style="background:${on.startsWith('#') ? on : '#16274D'}"></s>Custom</i></span>`;
const previewBar = (lang, platform, platforms = ['CareInn15', 'TV']) => `<div class="pbar">${seg(['EN', 'AR'], lang)}${seg(platforms, platform)}${seg(['Screen', 'Card'], 'Screen')}</div>`;
const ANN = { title: { en: 'Visiting hours change today', ar: 'تغيير مواعيد الزيارة اليوم' }, subtitle: { en: 'Visitors are welcome from 4 pm to 8 pm', ar: 'الزيارة من ٤ عصرًا حتى ٨ مساءً' } };
const PINK = { title: { en: 'Free breast screening', ar: 'فحص الثدي المجاني' }, subtitle: { en: 'All of October. Ask your nurse to book.', ar: 'طوال أكتوبر. اطلبي من ممرضتك الحجز.' }, brand: ROSE };
const FEMALE = { title: { en: 'Meet your care team', ar: 'تعرّفي على فريق رعايتكِ' }, subtitle: { en: 'With you step by step on your way to recovery', ar: 'يرافقانكِ خطوة بخطوة في رحلة تعافيكِ' }, brand: ROSE };
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const pct = n => (Math.max(0, Math.min(1440, n)) / 1440 * 100).toFixed(2);
const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => `<span style="left:${(h / 24 * 100).toFixed(2)}%">${String(h).padStart(2, '0')}</span>`).join('');
const quiet = `<div class="tl-quiet"><i style="left:0;width:${pct(360)}%"></i><i style="left:${pct(1320)}%;width:${(100 - pct(1320)).toFixed(2)}%"></i></div>`;

const SPECIMENS = {
  formats: () => `<div class="specimens">
  ${fig(R.screen('bedside', 'ct-care-team'), 'CareInn15 · screen saver', 'The 675 × 380 card (16:9) next to the clock. Upload 1920 × 1080.')}
  ${fig(R.screen('tv', 'ct-discharge', { lang: 'ar' }), 'TV · home screen', '16:9 only. The TV layout follows tv.careinn.com.')}
  ${fig(R.screen('signage', 'ct-prayer-dhuhr', { at: '11:37', countdown: 0 }), 'Signage · home screen', '16:9 only; no patient, so no patient moments.')}
  ${fig(`<div class="ns r31">3:1 home card (Layout 5)<br>upload 1800 × 600</div>`, 'CareInn15 · home', 'The 3:1 card on the home screen. With no moment due it shows the background photo and message.')}
</div>`,

  data_api: () => `<div class="mock"><div class="mdl wide list">
  <div class="pg-h"><div><b>Third-Party Services</b><span>APIs</span></div><span class="btn pri">+ Add API</span></div>
  <div class="dt-h api"><span>Name</span><span>Variables</span><span>Cards</span><span>Last fetched</span><span></span></div>
  <div class="dt-r api"><span><b>Prayer times (Aladhan)</b></span><span class="mono">{data.timings.Fajr} {data.timings.Sunrise} {data.timings.Dhuhr} {data.timings.Asr} {data.timings.Maghrib} {data.timings.Isha}</span><span>5</span><span><i class="okb">2 h ago</i></span><span class="ico">✎ 🗑</span></div>
</div>
${popup('Prayer times (Aladhan)', '', `<div class="m-pad">
  ${fld('Name', '<div class="inp">Prayer times (Aladhan)</div>')}
  ${fld('Endpoint (GET)', '<div class="inp mono">https://api.aladhan.com/v1/timings/{date}?latitude={site.lat}&amp;longitude={site.lng}&amp;method=4</div>' + chips(['{site.city}', '{site.country}', '{site.lat}', '{site.lng}', '{site.tz}', '{date}', '{year}', '{month}']))}
  <div class="row3">${fld('Test with site', sel('CareInn Demo · Riyadh'))}${fld('Days ahead', '<div class="inp num">7</div>')}<span class="btn out">▸ Test</span></div>
  <div class="hint">Riyadh, Saudi Arabia · 24.71, 46.68 · Asia/Riyadh</div>
  ${fld('Variables', `<span class="vars">${['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(v => `<i>{data.timings.${v}} ×</i>`).join('')}</span>`)}
</div>`, true)}</div>`,

  prayer_day: () => {
    const rows = [['Fajr prayer', '05:10', true], ['Dhuhr prayer', '11:37'], ['Asr prayer', '14:43'], ['Maghrib prayer', '17:05'], ['Isha prayer', '18:35']]
      .map(([n, t, hid]) => `<div class="tl-row"><span>${n}</span><div class="trk"><i class="${hid ? 'hid' : ''}" style="left:${pct(mins(t) - 10)}%;width:${(pct(mins(t) + 20) - pct(mins(t) - 10)).toFixed(2)}%"></i><b class="tt" style="left:${pct(mins(t))}%">${t}</b></div></div>`).join('\n    ');
    return `<div class="mock"><div class="mdl wide">
  <div class="m-head"><div><b>Five prayer cards, one day</b><span>CareInn Demo · Riyadh · Sun 3 Jan 2027 · Sunrise 06:31 is kept too, for any card that needs it</span></div></div>
  <div class="tl pr">
    <div class="tl-row axis"><span></span><div class="trk">${ticks}</div></div>
    ${rows}
    ${quiet}
  </div>
  <div class="pkey"><span><i class="k1"></i>10 min before to 20 min after (offset −10, shows for 20)</span><span><i class="k2"></i>hidden: Fajr is in quiet hours</span></div>
  <div class="specimens in">
    ${fig(R.screen('bedside', 'ct-prayer-dhuhr', { at: '11:29', countdown: 8 }), '11:29 · CareInn15', 'The Dhuhr card counts down: the screen fills {countdown} from the item\'s countdown_to.')}
    ${fig(R.screen('tv', 'ct-prayer-dhuhr', { at: '11:37', countdown: 0, lang: 'ar' }), '11:37 · TV in Arabic', 'Same card at the prayer time. No athan from Moments on any screen.')}
  </div>
</div></div>`;
  },

  cond_example: () => {
    const ns = txt => `<div class="ns r169">${txt}</div>`;
    const MEN = { title: { en: 'Free men\'s health check', ar: 'فحص صحة الرجل المجاني' }, subtitle: { en: 'Today until 8 pm. Ask your nurse to book.', ar: 'اليوم حتى ٨ مساءً. اطلب من ممرضك الحجز.' } };
    const row = (where, vals, out) => `<span class="bd"><b>${where}</b><small>${vals}</small></span><div>${out}</div>`;
    const tok = s => `<code class="tk">${s}</code>`;
    return `<div class="mock"><div class="mdl wide cgrid">
  <div class="cg-h"><b>Free men's health check</b><span>Daily 09:00–20:00 · 1–31 Oct 2027 · Only when ${tok('{gender} = M')} · Where: all bedside screens</span></div>
  <span class="h">Screen · its values (server only)</span><span class="h">What it shows</span>
  ${row('Screen A · 10:00', `${tok('{gender}')} = M`, R.card('ct-announcement', { ...MEN }))}
  ${row('Screen B · 10:00', `${tok('{gender}')} = F`, ns(`Not shown: ${tok('{gender} = M')} is false`))}
  ${row('Screen A · 21:00', `${tok('{gender}')} = M`, ns('Not shown: outside its time, 09:00–20:00'))}
  ${row('Screen A · 3 Nov, 10:00', `${tok('{gender}')} = M`, ns('Not shown: outside its dates, 1–31 Oct'))}
  ${row('Screen C · 10:00', `${tok('{gender}')} missing (no patient)`, ns('Not shown: a missing value counts as false'))}
  <div class="cg-h sep"><b>Discharge tomorrow</b><span>Daily 00:00–11:59 · 1 Jan – 31 Dec 2027 · Only when ${tok('{dischargeInDays} = 1')}</span></div>
  ${row('Screen A · 09:00', `${tok('{dischargeInDays}')} = 1`, R.card('ct-discharge', {}))}
  ${row('Screen A · 14:00', `${tok('{dischargeInDays}')} = 1`, ns('Not shown: outside its time, 00:00–11:59'))}
  ${row('Screen A · 10:00, after A13', `discharge cancelled, ${tok('{dischargeInDays}')} empty`, ns('Gone at once: the condition turned false'))}
</div></div>`;
  },

  list: () => {
    const r = (id, en, ar, when, groups, screens, pr, on, o = {}) => `<div class="dt-r ml"><span class="ck"></span><span class="thumb">${R.card(id, o)}</span><span><b>${en}</b><small>${ar}</small></span><span>${when}</span><span>${groups}</span><span>${screens}</span><span>${pr === '—' ? 'Medium' : sel(pr)}</span><span>${tog(on)}</span></div>`;
    return `<div class="mock"><div class="mdl wide list">
  <div class="pg-h"><div><b>Moments</b><span>7 of 8 automatic on · 4 scheduled · Screens updated 19:37</span></div><span class="btn out">Rotation</span></div>
  <div class="ptabs"><i class="on">Automatic moments</i><i>Schedule moments</i><i>Preview</i></div>
  <div class="tbar"><span class="inp srch">🔍 Search moments by name…</span>${sel('Source')}${sel('Screen')}${sel('Status')}</div>
  <div class="dt-h ml"><span></span><span>Preview</span><span>Moment</span><span>When it shows</span><span>Groups</span><span>Screens</span><span>Priority</span><span>On</span></div>
  ${r('ct-care-team', 'Care team', 'فريق الرعاية', 'Every day 10:00–22:00; hidden discharge', 'All screens', 'CareInn15, TV', 'Medium', true, { lang: 'ar' })}
  ${r('ct-discharge', 'Discharge tomorrow', 'الخروج غدًا', 'The day before a planned discharge, for 24 h', 'All screens', 'CareInn15, TV', 'High', true, { lang: 'ar' })}
  ${r('ct-prayer-dhuhr', 'Dhuhr prayer', 'صلاة الظهر', '10 min before Dhuhr, for 20 min', 'All screens', 'CareInn15, TV, Signage', 'High', true, { lang: 'ar' })}
</div></div>`;
  },

  editor: () => `<div class="mock">${popup('Announcement', 'Daily, 10:00 – 11:00', `<div class="ed">
  <div class="ed-l">
    <div class="onrow">${tog(true)}On — shows on screens</div>
    ${sec('Content', true, fld('Title', tri(ANN.title.en, ANN.title.ar)) + fld('Subtitle', tri(ANN.subtitle.en, ANN.subtitle.ar)) + fld('Badge', seg(['None', 'Card name', 'Today', 'Event date', 'Time'], 'Today')) + fld('Action', sel('None')), 'Type { to add a value')}
    ${sec('Images', false)}${sec('Schedule', false)}${sec('Where', false)}
  </div>
  <div class="ed-r">
    ${fld('Card colour', colours('brand'))}
    ${previewBar('AR', 'TV', ['CareInn15', 'TV', 'Signage'])}
    ${R.screen('tv', 'ct-announcement', { lang: 'ar', ...ANN })}
  </div>
</div>`, true)}</div>`,

  image_set: () => {
    const t = Object.fromEntries(R.prayers.map(p => [p.key, mins(p.at)])); const sunrise = mins('06:32');
    const rows = [['Night', 'Isha', 'Fajr', t.isha, 1440, '#16274D'], ['', '', '', 0, t.fajr, '#16274D'], ['Dawn', 'Fajr', 'Sunrise', t.fajr, sunrise, '#7C6BA8'], ['Morning', 'Sunrise', 'Dhuhr', sunrise, t.dhuhr, '#F2B84B'],
      ['Midday', 'Dhuhr', 'Maghrib', t.dhuhr, t.maghrib, '#4EBEE3'], ['Sunset', 'Maghrib', 'Isha', t.maghrib, t.isha, '#E07A4F']];
    const row = ([n, a, b, , , c], msg) => `<div class="ims"><i style="background:${c}">${n}</i><div><span>Start ${sel(a)}</span><span>End ${sel(b)}</span></div>${msg ?? ''}</div>`;
    return `<div class="mock">${popup('Backgrounds', '5 images through the day', `<div class="m-pad">
  <div class="imstrip">${rows.map(([, , , f, e, c]) => `<i style="left:${pct(f)}%;width:${(pct(e) - pct(f)).toFixed(2)}%;background:${c}"></i>`).join('')}</div>
  <div class="tl-row axis imax"><div class="trk">${ticks}</div></div>
  ${row(rows[3], `<div class="immsg">${fld('Message (optional)', tri('Good morning, {patientName}', 'صباح الخير {patientName}'))}${fld('Second line (optional)', tri('Wishing you a full recovery', 'طهور إن شاء الله'))}</div>`)}
  ${row(rows[4])}${row(rows[5])}
  <div class="frow">Transition ${sel('Fade')} <span class="inp num">5</span> min</div>
  <div class="frow"><span class="ck on"></span> Also use as the screen saver</div>
  <div class="row3">${fld('Start date', '<div class="inp ph">None</div>')}${fld('End date', '<div class="inp ph">None</div>')}${fld('Screens', chips(['CareInn15', 'TV', 'Signage'], ['TV']))}</div>
</div>`, true)}</div>`;
  },

  conditions: () => `<div class="mock">${popup('Pink October — free screening', '1–31 Oct, 09:00 – 20:00', `<div class="ed">
  <div class="ed-l">
    <div class="onrow">${tog(true)}On — shows on screens</div>
    ${sec('Content', false)}${sec('Images', false)}
    ${sec('Schedule', true, fld('Time', '<div class="frow"><span class="inp">09:00</span>–<span class="inp">20:00</span></div>') + fld('Start / End date', '<div class="frow"><span class="inp">1 Oct</span>–<span class="inp">31 Oct</span></div>')
      + `<div class="ckrow"><span class="ck on"></span>Only when</div><div class="boxck">
        ${fld('Condition', '<span class="inp mono">{gender} = F &amp; {age} &gt;= 40</span>')}
        <small class="hint">Shows only while this is true, inside the time, days and dates above · Type { for a value · &amp; and · | or · = != &gt; &lt; · ( ) to group</small></div>`)}
    ${sec('Where', false)}
  </div>
  <div class="ed-r">
    ${fld('Card colour', colours(ROSE))}
    ${previewBar('AR', 'CareInn15', ['CareInn15'])}
    ${R.screen('bedside', 'ct-announcement', { lang: 'ar', ...PINK })}
  </div>
</div>`, true)}</div>`,

  variants: () => `<div class="mock">${popup('Care team', 'Every day 10:00–22:00', `<div class="ed">
  <div class="ed-l">
    <div class="onrow">${tog(true)}On — shows on screens</div>
    ${sec('Content', true, `<div class="vtabs"><span>Everyone</span><span class="on">Female patients</span><span class="lnk">+ Add version</span>${PLANNED}</div>`
      + fld('Applies when', '<span class="inp mono">{gender} = F</span>')
      + fld('Title', tri('<em class="ph">Meet your care team</em>', FEMALE.title.ar)) + fld('Subtitle', tri('<em class="ph">With you step by step…</em>', FEMALE.subtitle.ar)), 'Type { to add a value')}
    ${sec('Where', false)}
  </div>
  <div class="ed-r">
    ${fld('Card colour', colours(ROSE))}
    ${previewBar('AR', 'CareInn15')}
    <div class="two"><div><small>Everyone</small>${R.card('ct-care-team', { lang: 'ar' })}</div><div><small>Female patients</small>${R.card('ct-care-team', { lang: 'ar', ...FEMALE })}</div></div>
  </div>
</div>`, true)}</div>`,

  preview: () => `<div class="mock"><div class="mdl wide list">
  <div class="pg-h"><div><b>Moments</b><span>7 of 8 automatic on · 4 scheduled</span></div><span class="btn out">Rotation</span></div>
  <div class="ptabs"><i>Automatic moments</i><i>Schedule moments</i><i>Screen schedule</i><i class="on">Preview</i></div>
  <div class="m-pad">
    ${sec('Screen', true, `<div class="frow">${seg(['CareInn15', 'TV', 'Signage'], 'TV')}${seg(['English', 'Arabic'], 'Arabic')}</div><div class="row3">${fld('Time', '<div class="inp">07:38 PM</div>')}${fld('Day', sel('Sun'))}${fld('Ward', sel('Ward 4A'))}</div>`)}
    ${sec('Patient', true, fld('Situation', chips(['Admitted', 'Discharge planned', 'Discharge cancelled', 'Discharged'], ['Admitted', 'Discharge planned'])) + `<div class="frow pl">${fld('Gender', seg(['M', 'F'], 'M'))}${fld('Age', '<span class="inp num">52</span>')}</div>` + fld('Surgery journey', sel('Not on a journey')))}
    ${R.screen('tv', 'ct-discharge', { lang: 'ar', at: '19:38' })}
    <div class="dt-h out"><span>Moment</span><span>On screen</span><span>Why</span></div>
    <div class="dt-r out"><span><b>Discharge tomorrow</b><small>HIS event</small></span><span><i class="okb">Showing</i></span><span>Hospital system event received</span></div>
    <div class="dt-r out"><span><b>Care team</b><small>HIS event</small></span><span><i class="okb">Queued</i></span><span>Hospital system event received</span></div>
    <div class="dt-r out"><span><b>Pink October</b><small>One-time schedule</small></span><span><i class="nob">Not shown</i></span><span>Only when {gender} = F &amp; {age} &gt;= 40</span></div>
  </div>
</div></div>`,

  bulk: () => `<div class="mock duo"><div class="mdl">
  <div class="bb"><span class="ck on"></span><b>12 selected</b><span class="btn pri">Add moments ▾</span><span class="btn out">Remove moments</span><span class="btn out">Move to group</span></div>
  <div class="dt">
    <div class="dt-h"><span></span><span>Device</span><span>Location</span><span>Group</span><span>Moments</span></div>
    <div class="dt-r"><span class="ck on"></span><span>R58N12A7 · CareInn15</span><span>Room 301-B</span><span>Ward 4A</span><span class="lnk">14 · Preview</span></div>
    <div class="dt-r"><span class="ck on"></span><span>R58N12B2 · CareInn15</span><span>Room 302-A</span><span>Ward 4A</span><span class="lnk">14 · Preview</span></div>
    <div class="dt-r"><span class="ck on"></span><span>TV-4A-302 · TV</span><span>Room 302-A</span><span>Ward 4A</span><span class="lnk">9 · Preview</span></div>
  </div>
  </div>
  <div class="pop">
    <div class="m-head"><div><b>Add moments ${PLANNED}</b><span>12 devices</span></div><i class="x">×</i></div>
    <div class="ch"><label class="on"><i class="rd on"></i><b>Add existing moments</b><span>Pick from the hospital's moments for these screens.</span></label>
      <label><i class="rd"></i><b>New moment for these devices</b><span>Opens the moment editor with these 12 devices in Where.</span></label></div>
  </div>
</div>`,
};

// ── markdown → html (the subset GUIDE.md uses) ───────────────────────────────
function renderBlocks(lines) {
  const out = [];
  let i = 0, para = [], pendingSpecimen = null;
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  while (i < lines.length) {
    const line = lines[i];
    const spec = line.match(/^<!-- specimen:(\w+) -->$/);
    if (spec) {
      flush();
      out.push(SPECIMENS[spec[1]]());
      let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
      pendingSpecimen = lines[j]?.startsWith('```') && !lines[j].startsWith('```mermaid') ? j : null; // the ASCII sketch it replaces
      i++; continue;
    }
    if (!line.trim() || line.trim() === '---') { flush(); i++; continue; }
    if (line.startsWith('```')) {
      flush();
      const lang = line.slice(3).trim(); const body = [];
      const skip = pendingSpecimen === i; pendingSpecimen = null;
      i++; while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++]); i++;
      if (skip) continue;
      if (lang === 'mermaid') out.push(diagram(body.join('\n')));
      else out.push(`<div class="code"><button type="button" data-copy>Copy</button><pre>${esc(body.join('\n'))}</pre></div>`);
      continue;
    }
    if (line.startsWith('### ')) {
      flush();
      const m = line.slice(4).match(/^(\d+\.\d+)\s+(.*)$/);
      out.push(m ? `<h3 id="${idOf(m[1])}"><span class="h-n">${m[1]}</span>${inline(m[2])}</h3>` : `<h3>${inline(line.slice(4))}</h3>`);
      i++; continue;
    }
    if (line.startsWith('|')) {
      flush();
      const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = r => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const head = cells(rows[0]), body = rows.slice(2).map(cells);
      out.push(`<div class="tbl"><table><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>` +
        body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>');
      continue;
    }
    if (line.startsWith('> ')) {
      flush();
      const q = []; while (i < lines.length && lines[i].startsWith('>')) q.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<div class="note">${q.join(' ').split(/\s{2,}|\n/).map(inline).join(' ')}</div>`);
      continue;
    }
    if (/^(- |\d+\. )/.test(line)) {
      flush();
      const ordered = /^\d+\. /.test(line), items = [];
      while (i < lines.length && lines[i].trim() && (/^(- |\d+\. )/.test(lines[i]) || /^\s+/.test(lines[i]))) {
        const l = lines[i++];
        const top = l.match(/^(- |\d+\. )(.*)$/);
        const sub = l.match(/^(\s+)(- |\d+\. )(.*)$/);
        const cur = items[items.length - 1];
        if (top) items.push({ text: top[2], kids: [], kidOrdered: false });
        else if (sub) { cur.kidOrdered = /\d/.test(sub[2]); cur.kids.push({ text: sub[3], indent: sub[1].length }); }
        else if (cur.kids.length && l.match(/^\s*/)[0].length >= cur.kids[0].indent + 2) cur.kids[cur.kids.length - 1].text += ' ' + l.trim();
        else cur.text += ' ' + l.trim();
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag} class="tight">` + items.map(it => `<li>${inline(it.text)}` +
        (it.kids.length ? `<${it.kidOrdered ? 'ol' : 'ul'} class="tight">${it.kids.map(k => `<li>${inline(k.text)}</li>`).join('')}</${it.kidOrdered ? 'ol' : 'ul'}>` : '') + '</li>').join('') + `</${tag}>`);
      continue;
    }
    para.push(line.trim()); i++;
  }
  flush();
  return out.join('\n');
}

// ── split GUIDE.md into its title, intro and numbered sections ───────────────
const all = md.split('\n');
const title = (all.find(l => l.startsWith('# ')) || '# CareInn Moments').slice(2).replace(/\s+v\d+$/, '');
const sections = []; const intro = [];
for (const l of all) {
  if (l.startsWith('# ')) continue;
  const h = l.match(/^## (\d+)\.\s+(.*)$/);
  if (h) { sections.push({ num: h[1], title: h[2], lines: [] }); headingIds.add(idOf(h[1])); continue; }
  const h3 = l.match(/^### (\d+\.\d+)\s/); if (h3) headingIds.add(idOf(h3[1]));
  (sections.length ? sections[sections.length - 1].lines : intro).push(l);
}

// ── updates ──────────────────────────────────────────────────────────────────
const latest = updates.releases[0];
const topSection = s => String(s).split('.')[0];
const tagsFor = num => [...new Set(latest.items.filter(it => topSection(it.section) === num).map(it => it.tag))].sort((a, b) => TAG_RANK[a] - TAG_RANK[b]);
const tagChip = t => `<span class="tag ${t}">${TAGS[t]}</span>`;
const secLink = s => headingIds.has(idOf(s)) ? `<a href="#${idOf(s)}">§${s} →</a>` : `§${s}`;
const releaseTable = rel => `<div class="tbl"><table class="revlist"><thead><tr><th>#</th><th>Tag</th><th>What changed</th><th>Where</th></tr></thead><tbody>` +
  rel.items.map((it, n) => `<tr><td class="v">${n + 1}</td><td>${tagChip(it.tag)}</td><td>${inline(it.text)}</td><td class="go">${secLink(it.section)}</td></tr>`).join('') + '</tbody></table></div>';

const groups = [
  ['Basics', ['0', '1', '2', '3']],
  ['Data and rules', ['4', '5', '6', '7']],
  ['Screens', ['8', '9']],
  ['Delivery', ['10', '11', '12', '13', '14', '15']],
];
const toc = `<nav class="toc" aria-label="Contents">
  <h2>Contents</h2>
  <ol>
    <li class="grp">Updates · v${esc(latest.version)} · ${fmtDate(latest.date)}</li>
    <li><a href="#updates" class="top active"><span class="n">U</span>What changed</a></li>
${groups.map(([g, nums]) => `    <li class="grp">${g}</li>\n` + nums.map(n => {
  const s = sections.find(x => x.num === n); if (!s) return '';
  const t = tagsFor(n)[0];
  return `    <li><a href="#${idOf(n)}"><span class="n">${n}</span>${esc(s.title)}${t ? `<span class="rt ${t}" title="${TAGS[t]}"></span>` : ''}</a></li>`;
}).join('\n')).join('\n')}
  </ol>
</nav>`;

const introText = renderBlocks(intro);
const body = sections.map((s, k) => {
  const prev = sections[k - 1], next = sections[k + 1];
  return `<section class="card" id="${idOf(s.num)}">
  <div class="sec-head"><span class="sec-num">§${s.num}</span><h2>${inline(s.title)}</h2>${tagsFor(s.num).map(tagChip).join('')}</div>
${renderBlocks(s.lines)}
  <nav class="sec-nav" aria-label="Section ${s.num}">${prev ? `<a href="#${idOf(prev.num)}">← ${prev.num} ${esc(prev.title)}</a>` : '<span></span>'}<a href="#updates">↑ Updates</a>${next ? `<a href="#${idOf(next.num)}">${next.num} ${esc(next.title)} →</a>` : '<span></span>'}</nav>
</section>`;
}).join('\n\n');

const older = updates.releases.slice(1);
const updatesCard = `<section class="card rev-top" id="updates">
  <div class="sec-head"><span class="sec-num">U</span><h2>What changed in v${esc(latest.version)}</h2><span class="rev-date">${fmtDate(latest.date)}</span></div>
  <p class="sum">${inline(latest.summary)}</p>
  <div class="legend">${Object.keys(TAGS).map(t => `<span>${tagChip(t)} ${{ new: 'not in the guide before', changed: 'an earlier rule changed', open: 'still to decide', issue: 'a problem to fix' }[t]}</span>`).join('')}</div>
  ${releaseTable(latest)}
  ${older.map(r => `<details class="older"><summary>v${esc(r.version)} · ${fmtDate(r.date)} — ${inline(r.summary)}</summary>${releaseTable(r)}</details>`).join('\n  ')}
</section>`;

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root {
  --bg:#F4F6F9; --paper:#FFFFFF; --ink:#17212B; --ink-2:#4A5764; --ink-3:#6F7C88; --rule:#DDE3EA; --rule-soft:#EBEFF3;
  --accent:#16274D; --accent-soft:#E7EBF3; --cyan:#4EBEE3; --code-bg:#F0F3F7;
  --warn:#B4232F; --warn-soft:#FBECEE; --ok:#1A7F4B; --ok-soft:#E8F5EE; --star:#9A5B00; --star-soft:#FFF3DC;
  --new:#1D5FBF; --new-soft:#E6EEFA; --chg:#6B3FC4; --chg-soft:#EFE9FB;
  --f-display:"Poppins","Segoe UI",Arial,sans-serif; --f-body:"Segoe UI","Public Sans",Arial,sans-serif; --f-mono:"Cascadia Mono",Consolas,ui-monospace,Menlo,monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg:#0F141A; --paper:#161D25; --ink:#E6ECF1; --ink-2:#B3BFCA; --ink-3:#8E9BA7; --rule:#2A3540; --rule-soft:#212B35; --accent:#9DB4E8; --accent-soft:#1F2A3D;
  --code-bg:#1C2530; --warn:#FF8A93; --warn-soft:#3A1F24; --ok:#6FD49E; --ok-soft:#173126; --star:#F2B85B; --star-soft:#3A2C14; --new:#8DB4F5; --new-soft:#1C2A40; --chg:#B79AF2; --chg-soft:#2A2140; color-scheme:dark; } }
* { box-sizing:border-box; }
html { scroll-behavior:smooth; } @media (prefers-reduced-motion: reduce) { html { scroll-behavior:auto; } }
body { margin:0; background:var(--bg); color:var(--ink); font-family:var(--f-body); font-size:16px; line-height:1.6; }
a { color:var(--accent); }
.wrap { max-width:1480px; margin:0 auto; padding:32px max(16px, env(safe-area-inset-right, 0px)) 80px max(16px, env(safe-area-inset-left, 0px)); display:grid; grid-template-columns:240px minmax(0,1fr); gap:40px; }
@media (max-width: 960px) { .wrap { grid-template-columns:minmax(0,1fr); gap:16px; } }
.toc { position:sticky; top:20px; align-self:start; font-size:14px; }
@media (min-width: 961px) { .toc { max-height:calc(100vh - 40px); overflow-y:auto; } }
.toc h2 { font:600 12px var(--f-display); letter-spacing:.12em; text-transform:uppercase; color:var(--ink-3); margin:0 0 10px; }
.toc ol { list-style:none; margin:0; padding:0; display:grid; gap:2px; }
.toc a { display:flex; gap:10px; padding:6px 10px; border-radius:8px; color:var(--ink-2); text-decoration:none; }
.toc a:hover { background:var(--accent-soft); }
.toc .n { font:12px var(--f-mono); color:var(--ink-3); min-width:18px; padding-top:2px; }
.toc .top { color:var(--star); font-weight:600; }
.toc a.active { background:var(--accent); color:var(--paper); font-weight:700; } .toc a.active .n { color:var(--paper); opacity:.75; }
.toc a.active.top { background:var(--star); }
.toc .grp { font:600 11px var(--f-display); letter-spacing:.12em; text-transform:uppercase; color:var(--ink-3); margin:14px 10px 4px; }
.toc .grp:first-child { margin-top:0; }
.toc .rt { margin-inline-start:auto; width:8px; height:8px; border-radius:50%; flex:none; align-self:center; }
.rt.new { background:var(--new); } .rt.open { background:var(--star); } .rt.changed { background:var(--chg); } .rt.issue { background:var(--warn); }
@media (max-width: 960px) { .toc { position:static; background:var(--paper); border:1px solid var(--rule); border-radius:14px; padding:14px; } .toc ol { grid-template-columns:repeat(auto-fill, minmax(210px,1fr)); } .toc .grp { grid-column:1/-1; } }
main { min-width:0; display:grid; grid-template-columns:minmax(0,1fr); gap:28px; }
header.doc, section.card { background:var(--paper); border:1px solid var(--rule); border-radius:18px; padding:28px; scroll-margin-top:20px; }
@media (max-width: 600px) { header.doc, section.card { padding:20px 16px; } }
.eyebrow { font:700 12px var(--f-display); letter-spacing:.14em; text-transform:uppercase; color:var(--cyan); margin:0 0 8px; }
h1 { font:800 clamp(28px,4vw,40px)/1.15 var(--f-display); margin:0 0 12px; letter-spacing:-.01em; text-wrap:balance; }
.lede p { font-size:17px; color:var(--ink-2); max-width:72ch; }
.facts { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px,1fr)); gap:10px; margin:18px 0 0; }
.facts div { background:var(--bg); border-radius:10px; padding:10px 12px; }
.facts dt { font-size:12px; color:var(--ink-3); text-transform:uppercase; letter-spacing:.08em; }
.facts dd { margin:2px 0 0; font-weight:600; }
.files { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px; }
.files a { display:inline-flex; align-items:center; gap:6px; min-height:40px; padding:0 14px; border-radius:10px; border:1px solid var(--rule); background:var(--bg); color:var(--ink); text-decoration:none; font:600 14px var(--f-body); }
.files a:hover { border-color:var(--cyan); } .files a.main { background:var(--accent); color:var(--paper); border-color:var(--accent); }
.files a code { background:none; padding:0; }
.sec-head { display:flex; align-items:baseline; gap:12px; flex-wrap:wrap; margin-bottom:10px; }
.sec-num { font:14px var(--f-mono); color:var(--ink-3); }
h2 { font:800 clamp(21px,2.6vw,26px)/1.25 var(--f-display); margin:0; text-wrap:balance; }
h3 { font:700 17px var(--f-display); margin:28px 0 10px; scroll-margin-top:20px; }
h3 .h-n { font:13px var(--f-mono); color:var(--ink-3); margin-inline-end:10px; }
p { margin:0 0 12px; max-width:78ch; }
.sum { color:var(--ink-2); font-size:16.5px; }
code { font-family:var(--f-mono); font-size:.86em; background:var(--code-bg); padding:1px 6px; border-radius:5px; overflow-wrap:anywhere; }
a.file { text-decoration:none; } a.file code { color:var(--accent); }
ul.tight, ol.tight { margin:0 0 12px; padding-inline-start:22px; max-width:78ch; } .tight li { margin:4px 0; } .tight .tight { margin:4px 0 0; }
.note { border-inline-start:3px solid var(--cyan); background:var(--accent-soft); padding:12px 16px; border-radius:0 12px 12px 0; margin:14px 0 0; font-size:15px; max-width:80ch; }
.tbl { overflow-x:auto; margin:10px 0 16px; border:1px solid var(--rule); border-radius:12px; }
table { border-collapse:collapse; width:100%; font-size:14.5px; min-width:560px; }
th, td { text-align:start; padding:9px 12px; border-bottom:1px solid var(--rule-soft); vertical-align:top; }
th { background:var(--bg); font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--ink-3); font-weight:700; }
tr:last-child td { border-bottom:0; }
td.v { font:13px var(--f-mono); color:var(--ink-3); white-space:nowrap; }
td.go a { display:inline-flex; align-items:center; min-height:28px; padding:0 10px; border-radius:8px; background:var(--accent-soft); color:var(--accent); font-weight:700; text-decoration:none; white-space:nowrap; }
.code { position:relative; margin:10px 0 16px; }
.code pre { margin:0; background:var(--code-bg); border-radius:12px; padding:14px 16px; overflow-x:auto; font:13px/1.6 var(--f-mono); color:var(--ink); }
.code button { position:absolute; top:6px; inset-inline-end:8px; font:600 12px var(--f-body); color:var(--ink-2); background:var(--paper); border:1px solid var(--rule); border-radius:7px; padding:3px 9px; cursor:pointer; }
.diagram { margin:12px 0 18px; padding:16px; background:#fff; border:1px solid var(--rule); border-radius:12px; overflow-x:auto; }
.diagram svg { display:block; margin:0 auto; height:auto; }
.diagram { position:relative; cursor:zoom-in; }
.diagram::after { content:"Click to enlarge"; position:absolute; top:8px; inset-inline-end:10px; font:600 11px var(--f-body); color:#6F7C88; background:#F4F6F9; padding:2px 8px; border-radius:6px; }
.diagram.zoom { position:fixed; inset:12px; z-index:50; margin:0; overflow:auto; cursor:zoom-out; box-shadow:0 20px 60px rgba(0,0,0,.35); }
.diagram.zoom::after { content:"Click or Esc to close"; position:fixed; top:20px; inset-inline-end:28px; }
.diagram.zoom svg { max-width:none !important; width:var(--w) !important; }
.tag { display:inline-flex; align-items:center; font:700 11.5px/1 var(--f-body); letter-spacing:.07em; text-transform:uppercase; padding:5px 9px; border-radius:999px; white-space:nowrap; }
.tag.new { background:var(--new-soft); color:var(--new); } .tag.open { background:var(--star-soft); color:var(--star); }
.tag.changed { background:var(--chg-soft); color:var(--chg); } .tag.issue { background:var(--warn-soft); color:var(--warn); }
.rev-top { border:2px solid var(--accent); }
.rev-date { font:13px var(--f-mono); color:var(--ink-3); margin-inline-start:auto; }
.legend { display:flex; flex-wrap:wrap; gap:8px 22px; font-size:14px; color:var(--ink-2); margin:4px 0 6px; }
.legend > span { display:inline-flex; align-items:center; gap:8px; }
details.older { margin-top:10px; } details.older summary { cursor:pointer; font-weight:600; color:var(--ink-2); }
.sec-nav { display:flex; flex-wrap:wrap; gap:10px; justify-content:space-between; border-top:1px solid var(--rule); margin-top:22px; padding-top:14px; }
.sec-nav a { display:inline-flex; align-items:center; min-height:44px; padding:0 16px; border-radius:10px; border:1px solid var(--rule); color:var(--ink); text-decoration:none; font-weight:600; font-size:15px; background:var(--bg); }
.sec-nav a:last-child { background:var(--accent); color:var(--paper); border-color:var(--accent); }
footer { color:var(--ink-3); font-size:13.5px; text-align:center; }

/* ── specimens: drawn mock-ups in CareInn's own colours (fixed on purpose) ── */
.specimens { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px,1fr)); gap:18px; padding:20px; background:#E9EDF1; border-radius:14px; margin:12px 0 18px; }
.dev { margin:0; display:grid; gap:10px; align-content:start; }
.dev figcaption { font-size:13px; color:#4A5764; line-height:1.45; } .dev figcaption b { display:block; color:#17212B; font-size:14px; }
.scr { position:relative; aspect-ratio:16/9; border-radius:10px; overflow:hidden; background:#F3F6FA; border:6px solid #1F2933; box-shadow:0 6px 18px rgba(0,0,0,.18); }
.scr .bar { position:absolute; inset:0 0 auto 0; height:9%; background:#16274D; }
.scr .slot-31 { position:absolute; left:5%; top:15%; width:60%; }
.scr .wdg { position:absolute; left:68%; right:5%; top:15%; aspect-ratio:1.4; background:#fff; border-radius:6px; box-shadow:0 1px 3px rgba(0,0,0,.08); }
.scr .tiles { position:absolute; left:5%; right:5%; bottom:7%; height:24%; display:grid; grid-template-columns:repeat(4,1fr); gap:3%; }
.scr .tiles i { background:#fff; border-radius:6px; box-shadow:0 1px 3px rgba(0,0,0,.08); }
.scr.saver { background:radial-gradient(120% 120% at 0% 100%, #1E3A66 0%, #0E1A2B 60%); }
.scr .clock { position:absolute; left:7%; top:50%; transform:translateY(-50%); color:#fff; display:grid; container-type:inline-size; width:36%; }
.scr .clock b { font:700 22cqw/1 var(--f-display); } .scr .clock span { font-size:8cqw; opacity:.75; margin-top:4%; }
.scr .slot-169 { position:absolute; right:6%; top:50%; transform:translateY(-50%); width:48%; }
.scr.tv { border-width:5px; border-color:#111; background:linear-gradient(160deg,#0B1A2E 0%,#1B3A5C 55%,#2C5F8A 100%); }
.scr .live { position:absolute; left:4%; top:6%; font:700 10px var(--f-body); color:#fff; background:#D7263D; padding:2px 6px; border-radius:4px; letter-spacing:.08em; }
.scr .slot-tv { position:absolute; right:4%; bottom:6%; width:36%; }
.mc { position:relative; overflow:hidden; border-radius:8px; color:#fff; container-type:inline-size; background:
  radial-gradient(60% 90% at 85% 20%, rgba(78,190,227,.85) 0%, rgba(78,190,227,0) 70%),
  radial-gradient(50% 70% at 65% 95%, rgba(78,190,227,.35) 0%, rgba(78,190,227,0) 70%),
  linear-gradient(135deg,#16274D 0%,#1F3A6E 60%,#2A5C93 100%); box-shadow:0 2px 8px rgba(0,0,0,.18); }
.mc.r31 { aspect-ratio:3/1; } .mc.r169 { aspect-ratio:16/9; }
.mc .fmt { position:absolute; top:6px; inset-inline-end:6px; font:700 10px/1 var(--f-mono); background:rgba(10,16,24,.75); padding:3px 6px; border-radius:4px; }
.mc-in { position:absolute; inset-inline-start:6%; bottom:9%; right:30%; display:grid; justify-items:start; gap:2cqw; }
.mc.r31 .mc-in { right:38%; gap:1.6cqw; bottom:12%; }
.mc-b { font:700 4.2cqw/1 var(--f-body); background:rgba(255,255,255,.18); padding:1.2cqw 2.4cqw; border-radius:99px; letter-spacing:.04em; }
.mc-t { font:700 7.4cqw/1.12 var(--f-display); } .mc.r31 .mc-t { font-size:5.2cqw; white-space:nowrap; }
.mc-s { font-size:4.4cqw; line-height:1.3; opacity:.85; }
.mc-btn { font:700 4.2cqw/1 var(--f-body); background:#fff; color:#16274D; padding:2cqw 4cqw; border-radius:99px; } .mc.r31 .mc-btn { font-size:2.8cqw; padding:1.3cqw 2.8cqw; }
.mc.r31 .mc-b { font-size:2.8cqw; padding:.8cqw 1.6cqw; }
.mock { padding:22px; background:#E9EDF1; border-radius:14px; margin:12px 0 18px; overflow-x:auto; }
.mdl { background:#fff; color:#16274D; border-radius:16px; box-shadow:0 12px 32px rgba(22,39,77,.16); max-width:940px; min-width:640px; margin:0 auto; font:14px/1.45 "Poppins","Segoe UI",Arial,sans-serif; position:relative; }
.mdl.wide { max-width:1000px; }
.inp.mono { font-family:var(--f-mono); font-size:12.5px; display:block; } .boxck .hint { display:block; font-size:11px; color:#6B7280; margin-top:4px; }
.cgrid { display:grid; grid-template-columns:minmax(150px,.8fr) minmax(0,1.4fr); gap:14px 22px; padding:20px 24px; align-items:center; }
.cgrid .h { font:700 11px/1.3 var(--f-body); letter-spacing:.06em; text-transform:uppercase; color:#6B7280; }
.cg-h { grid-column:1/-1; } .cg-h b { font-size:15px; } .cg-h span:not(.tagp) { display:block; font-size:12.5px; color:#6B7280; margin-top:2px; } .cg-h.sep { border-top:1px solid #E5E7EB; padding-top:14px; margin-top:4px; }
.cgrid .bd b { display:block; font-size:13.5px; } .cgrid .bd small { font-size:12px; color:#6B7280; }
code.tk { font:12px var(--f-mono); background:#E6F6FB; color:#16274D; padding:1px 5px; border-radius:5px; }
.cgrid > div { max-width:420px; }
.mdl:not(.list) { min-width:0; }
@media (max-width:1100px) { .ed { grid-template-columns:minmax(0,1fr); } .mock.duo.duo { grid-template-columns:minmax(0,1fr); } .mock.duo .bb { flex-wrap:wrap; } .mock.duo .dt { overflow-x:auto; } .tl-row { grid-template-columns:110px 1fr; } }
@media (max-width:1400px) { .mock.duo.duo { grid-template-columns:minmax(0,1fr); } .mock.duo .bb { flex-wrap:wrap; } }
.m-head { display:flex; align-items:center; justify-content:space-between; padding:16px 22px; border-bottom:1px solid #EEF1F4; }
.m-head b { font-size:17px; } .m-head span { margin-inline-start:10px; color:#6B7280; font-size:13px; }
.x { font-style:normal; font-size:22px; color:#9CA3AF; }
.m-tabs { display:flex; gap:4px; padding:10px 18px 0; border-bottom:2px solid #E5E7EB; }
.m-tabs span { padding:9px 18px; border-radius:8px 8px 0 0; font-weight:500; } .m-tabs .on { background:#4EBEE3; color:#fff; }
.m-body { display:grid; grid-template-columns:1fr 1.15fr; }
.m-form { padding:18px 22px; display:grid; gap:4px; align-content:start; border-inline-end:1px solid #EEF1F4; }
.m-form label { font-size:12.5px; font-weight:600; margin-top:8px; } .m-form small { color:#9CA3AF; font-weight:500; margin-inline-start:4px; }
.inp { height:38px; display:flex; align-items:center; padding:0 12px; border:2px solid #E5E7EB; border-radius:8px; font-size:13.5px; }
.inp.ro { background:#F9FAFB; color:#6B7280; } .inp.rtl { font-family:"Segoe UI",Tahoma,sans-serif; }
.m-prev { padding:18px 22px; background:#F8FAFC; display:grid; gap:12px; align-content:start; }
.pv-h { font-size:12px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:#6B7280; }
.pv-row { display:grid; grid-template-columns:78px 1fr; gap:10px; align-items:start; } .pv-row > span { font-size:12.5px; font-weight:600; padding-top:4px; }
.pv-cards { display:flex; flex-wrap:wrap; gap:10px; align-items:flex-start; } .pv-cards .w31 { width:100%; } .pv-cards .w169 { width:62%; }
.pv-foot { display:flex; justify-content:space-between; align-items:center; }
.seg { display:inline-flex; border:2px solid #E5E7EB; border-radius:8px; overflow:hidden; } .seg b, .seg i { font-style:normal; padding:4px 12px; font-size:12.5px; } .seg b { background:#16274D; color:#fff; }
.lnk { color:#4EBEE3; font-weight:600; font-size:13px; }
.m-foot { display:flex; justify-content:flex-end; gap:10px; padding:14px 22px; border-top:1px solid #EEF1F4; }
.btn { display:inline-flex; align-items:center; height:36px; padding:0 16px; border-radius:8px; font-weight:600; font-size:13.5px; white-space:nowrap; }
.btn.pri { background:#4EBEE3; color:#fff; } .btn.out { border:2px solid #4EBEE3; color:#16274D; } .btn.ghost { color:#6B7280; }
.pd-opts { display:flex; flex-wrap:wrap; gap:10px 26px; padding:14px 22px 6px; align-items:center; font-size:13px; }
.pd-opts em, .pd-ctl em { font-style:normal; color:#6B7280; margin-inline-end:6px; }
.sel { font-weight:600; border:2px solid #E5E7EB; border-radius:8px; padding:4px 10px; white-space:nowrap; display:inline-block; }
.tog { display:inline-block; width:34px; height:20px; border-radius:99px; background:#D1D5DB; vertical-align:-5px; position:relative; margin:0 6px; }
.tog.on { background:#4EBEE3; } .tog.on::after { content:""; position:absolute; right:3px; top:3px; width:14px; height:14px; border-radius:50%; background:#fff; }
.pd-frames { display:flex; gap:16px; padding:12px 22px; align-items:center; background:#0E1A2B; margin:8px 22px; border-radius:12px; padding:18px; }
.pd-frames .w31 { width:52%; } .pd-frames .w169 { width:30%; }
.pd-ctl { display:flex; align-items:center; gap:14px; padding:6px 22px; font-size:13px; }
.play { width:34px; height:34px; border-radius:50%; background:#16274D; color:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:12px; }
.now-t { margin-inline-start:auto; font:700 20px var(--f-mono); color:#16274D; }
.tl { position:relative; margin:6px 22px 8px; }
.tl-row { display:grid; grid-template-columns:120px 1fr; align-items:center; height:30px; } .tl-row > span { font-size:12.5px; font-weight:600; }
.tl-row .trk { position:relative; height:16px; background:#F1F4F7; border-radius:4px; }
.tl-row .trk i { position:absolute; top:0; bottom:0; background:#4EBEE3; border-radius:3px; min-width:3px; }
.tl-row .trk i.hid { background:#C9D2DC; }
.tl-row.axis .trk { background:none; height:18px; } .tl-row.axis .trk span { position:absolute; transform:translateX(-50%); font:11px var(--f-mono); color:#6B7280; }
.tl-quiet { position:absolute; top:22px; bottom:0; left:120px; right:0; pointer-events:none; }
.tl-quiet i { position:absolute; top:0; bottom:0; background:repeating-linear-gradient(135deg, rgba(22,39,77,.10) 0 4px, rgba(22,39,77,0) 4px 8px); }
.tl-now { position:absolute; top:18px; bottom:-4px; width:2px; background:#D7263D; left:calc(120px + (100% - 120px) * var(--x, 0)); }
.pd-warn { display:flex; flex-wrap:wrap; gap:8px; padding:8px 22px 18px; } .pd-warn span { background:#FFF3DC; color:#7A4800; border-radius:8px; padding:6px 10px; font-size:12.5px; font-weight:600; }
.bb { display:flex; align-items:center; gap:10px; padding:12px 18px; background:#EAF7FC; border-radius:16px 16px 0 0; border-bottom:1px solid #D5EEF7; }
.bb b { margin-inline-end:8px; }
.ck { width:18px; height:18px; border:2px solid #9CA3AF; border-radius:4px; display:inline-block; flex:none; }
.ck.on { background:#4EBEE3; border-color:#4EBEE3; box-shadow:inset 0 0 0 2px #fff; }
.dt-h, .dt-r { display:grid; grid-template-columns:36px 1.7fr .6fr .8fr 1.1fr; align-items:center; padding:10px 18px; border-bottom:1px solid #F1F4F7; font-size:13.5px; }
.dt-h { font-size:12px; color:#6B7280; text-transform:uppercase; letter-spacing:.05em; font-weight:700; background:#F8FAFC; }
.mock.duo { display:grid; grid-template-columns:minmax(600px,1fr) 340px; gap:18px; align-items:start; }
.mock.duo .mdl { min-width:0; margin:0; }
.pop { background:#fff; font:14px/1.45 "Poppins","Segoe UI",Arial,sans-serif; color:#16274D; border-radius:14px; box-shadow:0 16px 40px rgba(22,39,77,.25); border:1px solid #E5E7EB; }
.pop .m-head { padding:12px 16px; }
.ch { display:grid; gap:8px; padding:12px 16px; }
.ch label { display:grid; grid-template-columns:22px 1fr; gap:2px 8px; padding:10px; border:2px solid #E5E7EB; border-radius:10px; }
.ch label.on { border-color:#4EBEE3; background:#F3FBFE; } .ch label span { grid-column:2; font-size:12.5px; color:#6B7280; }
.rd { width:16px; height:16px; border-radius:50%; border:2px solid #9CA3AF; margin-top:3px; } .rd.on { border:5px solid #4EBEE3; }
.beds { display:flex; align-items:center; gap:8px; padding:4px 16px 16px; font-size:13px; } .beds small { color:#6B7280; }
/* custom card colour, Arabic cards, conditions, versions, prayer times */
.mc.cust { background:radial-gradient(60% 90% at 85% 20%, rgba(255,255,255,.26) 0%, rgba(255,255,255,0) 70%), linear-gradient(135deg, var(--cbg) 0%, color-mix(in srgb, var(--cbg) 72%, #000) 100%); }
.mc.cust .mc-btn { color:var(--cbg); }
.mc[dir=rtl] .mc-in { right:6%; left:30%; } .mc.r31[dir=rtl] .mc-in { left:38%; }
.mc[dir=rtl] .mc-t, .mc[dir=rtl] .mc-s, .mc[dir=rtl] .mc-b, .mc[dir=rtl] .mc-btn { font-family:"Segoe UI",Tahoma,Arial,sans-serif; }
.ns { display:flex; align-items:center; justify-content:center; text-align:center; padding:6px 10px; border:2px dashed #C9D2DC; border-radius:8px; color:#6B7280; font-size:12px; line-height:1.35; background:#FAFBFC; }
.ns.r31 { aspect-ratio:3/1; } .ns.r169 { aspect-ratio:16/9; }
.frow { display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:13px; } .frow em { font-style:normal; color:#6B7280; min-width:118px; }
.sel.blk { display:block; } .m-form .sel { font-size:13px; }
.ckrow { display:flex; align-items:center; gap:8px; font-weight:600; font-size:13px; margin-top:12px; }
.boxck { border:2px solid rgba(78,190,227,.4); border-radius:8px; padding:12px; display:grid; gap:8px; margin-top:4px; }
.x.sm { font-size:16px; margin-inline-start:2px; }
.inp.num { height:30px; width:46px; justify-content:center; padding:0 6px; } .inp.num.w { width:auto; font:12.5px var(--f-mono); }
.inp.ph { color:#9CA3AF; }
.imstrip { position:relative; height:22px; border-radius:6px; overflow:hidden; background:#F1F4F7; } .imstrip i { position:absolute; top:0; bottom:0; }
.tl-row.imax { grid-template-columns:1fr; margin:0 0 8px; }
.ims { display:grid; grid-template-columns:120px minmax(0,1fr); gap:12px; align-items:center; border:2px solid #E5E7EB; border-radius:8px; padding:10px; margin-bottom:10px; }
.ims > i { height:66px; border-radius:6px; color:#fff; font-style:normal; font-weight:600; font-size:13px; display:grid; place-items:center; } .ims > div:not(.immsg) { display:flex; flex-wrap:wrap; gap:8px 18px; font-size:13px; }
.ims .immsg { grid-column:1/-1; }
.sw { width:24px; height:24px; border-radius:6px; display:inline-block; }
.lnk.add { font-size:12.5px; }
.vtabs { display:flex; gap:6px; align-items:center; margin-bottom:6px; } .vtabs span:not(.lnk) { padding:6px 14px; border-radius:99px; background:#F1F4F7; font-size:12.5px; font-weight:600; } .vtabs .on { background:#4EBEE3 !important; color:#fff; }
.pv-row small { font-weight:500; color:#6B7280; }
.adj { display:flex; gap:6px; } .adj span { display:grid; justify-items:center; gap:2px; } .adj em { font-style:normal; font-size:11px; color:#6B7280; } .adj i { font-style:normal; width:44px; height:30px; display:flex; align-items:center; justify-content:center; border:2px solid #E5E7EB; border-radius:8px; font-size:13px; }
.play.sm { width:26px; height:26px; font-size:10px; }
.ptab { display:grid; grid-template-columns:1.3fr repeat(5,1fr); background:#fff; border-radius:10px; overflow:hidden; border:1px solid #E5E7EB; } .ptab span { padding:7px 8px; font:12.5px var(--f-mono); border-top:1px solid #F1F4F7; } .ptab .h { font:700 11px var(--f-body); text-transform:uppercase; letter-spacing:.05em; color:#6B7280; background:#F8FAFC; border-top:0; }
.pmeta { font-size:12.5px; color:#4A5764; }
.tl.pr { margin:16px 22px 6px; }
.tl-row .trk b.ath { position:absolute; top:-15px; transform:translateX(-50%); font-size:12px; color:#16274D; }
.tl-row.lbls { height:34px; } .tl-row.lbls .trk { background:none; } .tl-row.lbls .trk span { position:absolute; transform:translateX(-50%); font:10.5px/1.2 var(--f-mono); color:#4A5764; text-align:center; top:2px; }
.pkey { display:flex; flex-wrap:wrap; gap:6px 18px; padding:4px 22px 8px; font-size:12.5px; color:#4A5764; } .pkey i { display:inline-block; width:16px; height:10px; border-radius:2px; margin-inline-end:6px; vertical-align:0; } .pkey .k1 { background:#4EBEE3; } .pkey .k2 { background:#C9D2DC; }
.specimens.in { margin:8px 22px 22px; }
.bedgrid { display:grid; grid-template-columns:150px 1fr 1.3fr; gap:14px 18px; padding:18px 22px; align-items:center; }
.bedgrid .h { font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:#6B7280; } .bedgrid .h small { text-transform:none; letter-spacing:0; font-weight:500; }
.bedgrid .bd { display:grid; } .bedgrid .bd small { color:#6B7280; font-size:12.5px; }
.bedgrid > div:nth-child(3n+2) { max-width:300px; }
.mdl.list { margin-top:16px; }
.dt-h.l, .dt-r.l { grid-template-columns:36px 1.5fr 1.1fr 1.7fr .7fr .5fr; column-gap:12px; }
.chip { font-style:normal; display:inline-block; font:600 11px var(--f-mono); padding:2px 7px; border-radius:6px; background:#4EBEE3; color:#fff; margin-inline-end:4px; } .chip.o { background:#EAF7FC; color:#16274D; font-family:var(--f-body); }
/* real cards and screens (drawn by the dashboard's components at full size, scaled to their box) */
.fx { position:relative; overflow:hidden; width:100%; } .fx-in { position:absolute; left:0; top:0; transform-origin:top left; }
.fx[data-w="1920"] { border-radius:10px; box-shadow:0 6px 18px rgba(0,0,0,.18); }
.fx[data-w="675"] { border-radius:12px; }
.tagp { display:inline-block; font:700 10.5px/1 var(--f-body); letter-spacing:.04em; text-transform:uppercase; color:#7A4800; background:#FFF3DC; border:1px solid #F5D9A8; padding:3px 7px; border-radius:6px; margin-inline-start:6px; vertical-align:2px; }
.specimens .dev .ns { margin:0; }
.m-pad { padding:16px 22px; display:grid; gap:12px; }
.pg-h { display:flex; justify-content:space-between; align-items:center; padding:16px 22px 10px; } .pg-h b { font-size:20px; } .pg-h span:not(.btn) { display:block; font-size:12.5px; color:#6B7280; }
.ptabs { display:flex; gap:4px; padding:0 18px; border-bottom:2px solid #E5E7EB; } .ptabs i { font-style:normal; padding:9px 18px; border-radius:8px 8px 0 0; font-weight:500; font-size:13.5px; } .ptabs .on { background:#4EBEE3; color:#fff; }
.tbar { display:flex; gap:8px; padding:12px 18px; align-items:center; } .tbar .srch { flex:1; color:#9CA3AF; height:36px; } .tbar .sel { font-weight:500; color:#6B7280; }
.dt-h.ml, .dt-r.ml { grid-template-columns:28px 132px 1.1fr 1.3fr .8fr .8fr .8fr 48px; column-gap:10px; }
.dt-r small, .dt-r.out small { display:block; color:#6B7280; font-size:12px; }
.thumb .fx { border-radius:8px; border:2px solid #9DB3CF; }
.dt-h.api, .dt-r.api { grid-template-columns:1.2fr 2.6fr .5fr .9fr 60px; column-gap:12px; } .mono { font:12px/1.5 var(--f-mono); color:#5d6678; }
.okb, .nob { font-style:normal; display:inline-block; padding:2px 10px; border-radius:99px; font-size:12px; font-weight:600; background:#E7F8EE; color:#11733F; border:1px solid #BDE8CE; } .nob { background:#F1F4F7; color:#4A5764; border-color:#E0E5EA; }
.ico { color:#6B7280; letter-spacing:6px; }
.dt-h.out, .dt-r.out { grid-template-columns:1.3fr .7fr 2fr; column-gap:12px; padding-inline:4px; }
.fld { display:grid; gap:5px; } .fld > label { font-size:12.5px; font-weight:600; }
.row3 { display:flex; gap:12px; align-items:end; flex-wrap:wrap; } .row3 .fld { flex:1; min-width:120px; }
.hint { font-size:12px; color:#6B7280; }
.vars { display:flex; flex-wrap:wrap; gap:6px; } .vars i { font:12px var(--f-mono); font-style:normal; background:#E6F6FB; padding:4px 8px; border-radius:6px; }
.chp { display:flex; flex-wrap:wrap; gap:6px; } .chp i { font-style:normal; font-size:12.5px; padding:4px 10px; border-radius:8px; border:2px solid #E5E7EB; color:#4A5764; } .chp .on { border-color:#4EBEE3; background:#EAF7FC; color:#16274D; font-weight:600; }
.fld .chp i { font-family:var(--f-mono); font-size:11.5px; border-width:0; background:#F1F5F9; } .sec .chp i, .m-pad .sec .chp i { font-family:inherit; font-size:12.5px; border-width:2px; background:none; } .sec .chp .on { background:#EAF7FC; }
.segm { display:inline-flex; background:#F1F4F7; border-radius:9px; padding:3px; gap:2px; } .segm i { font-style:normal; font-size:12.5px; padding:4px 11px; border-radius:7px; color:#4A5764; } .segm .on { background:#fff; color:#16274D; font-weight:600; box-shadow:0 1px 3px rgba(0,0,0,.12); }
.tri { display:grid; gap:6px; } .tri span { display:flex; align-items:center; gap:8px; min-height:36px; padding:0 10px; border:2px solid #E5E7EB; border-radius:8px; font-size:13px; } .tri em { font:700 10.5px var(--f-mono); font-style:normal; color:#9CA3AF; } .tri .ph { color:#9CA3AF; font-style:normal; }
.cpk { display:flex; flex-wrap:wrap; gap:6px; } .cpk i { font-style:normal; display:inline-flex; align-items:center; gap:6px; height:30px; padding:0 8px; border-radius:8px; border:2px solid #E5E7EB; font-size:12px; color:#6B7280; } .cpk i.dot { width:30px; padding:0; justify-content:center; } .cpk .on { border-color:#4EBEE3; color:#16274D; } .cpk s { width:16px; height:16px; border-radius:50%; box-shadow:0 0 0 1px rgba(0,0,0,.1); }
.ed { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.1fr); gap:22px; padding:18px 22px; align-items:start; }
.ed-l, .ed-r { display:grid; gap:12px; align-content:start; }
.onrow { display:flex; align-items:center; gap:10px; font-size:13.5px; } .onrow .tog { margin:0; }
.sec { border:1px solid #E5E7EB; border-radius:12px; background:#fff; } .sec-h { display:flex; align-items:center; gap:8px; padding:11px 14px; font-weight:600; font-size:14px; } .sec-h i { font-style:normal; color:#6B7280; width:12px; } .sec-h small { margin-inline-start:auto; font-weight:400; font-size:11.5px; color:#6B7280; }
.sec-b { padding:2px 14px 14px; display:grid; gap:12px; }
.pbar { display:flex; gap:8px; flex-wrap:wrap; }
.two { display:grid; grid-template-columns:1fr 1fr; gap:10px; } .two small { display:block; font-size:12px; font-weight:600; color:#6B7280; margin-bottom:4px; }
.frow.pl { align-items:end; gap:14px; }
.tl-row .trk b.tt { position:absolute; top:-1px; transform:translateX(-50%); font:10px/16px var(--f-mono); color:#16274D; margin-left:28px; white-space:nowrap; }
</style>
</head>
<body>
<div class="wrap">
${toc}

<main>
  <header class="doc">
    <p class="eyebrow">For the development team · dashboard, admin, backend and screen apps</p>
    <h1>${esc(title)}</h1>
    <div class="lede">${introText}</div>
    <dl class="facts">
      <div><dt>Version</dt><dd>v${esc(latest.version)}</dd></div>
      <div><dt>Updated</dt><dd>${fmtDate(latest.date)}</dd></div>
      <div><dt>Screens</dt><dd>CareInn15 · TV · Signage</dd></div>
      <div><dt>Card formats</dt><dd>16:9 and 3:1</dd></div>
      <div><dt>API</dt><dd>OpenAPI 3.1 · AsyncAPI 3.1</dd></div>
      <div><dt>Data shapes</dt><dd>JSON Schema 2020-12</dd></div>
    </dl>
    <div class="files">
      <a class="main" href="api.html" data-file="api.html">API reference</a>
      ${['moments.schema.json', 'openapi.yaml', 'asyncapi.yaml', 'tables.mysql.sql', 'tables.sql', 'seed.json', 'GUIDE.md'].map(f => `<a href="${f}" data-file="${f}"><code>${f}</code></a>`).join('\n      ')}
    </div>
  </header>

${updatesCard}

${body}

  <footer><p>${esc(title)} · v${esc(latest.version)} · ${fmtDate(latest.date)} · built from GUIDE.md and updates.json by scripts/build-moments-guide.mjs. When this page and a machine file disagree, the machine file wins.</p></footer>
</main>
</div>
<script>
__GIMG__function fitAll() { document.querySelectorAll('.fx').forEach(function (el) { var s = el.clientWidth / +el.dataset.w; if (s > 0) el.firstElementChild.style.transform = 'scale(' + s + ')'; }); }
document.querySelectorAll('img[data-gimg]').forEach(function (i) { i.src = GIMG[+i.dataset.gimg]; });
fitAll(); window.addEventListener('resize', fitAll); window.addEventListener('load', fitAll);
if (window.ResizeObserver) new ResizeObserver(fitAll).observe(document.body);
(function () {
  var embedded = window.parent !== window;
  var links = [].slice.call(document.querySelectorAll('.toc a'));
  var byId = {}; links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
  var setActive = function (id) { links.forEach(function (a) { a.classList.toggle('active', a === byId[id]); }); };
  var sections = [].slice.call(document.querySelectorAll('main section[id]'));
  var pick = function () {
    var line = window.innerHeight * 0.3, current = sections[0] && sections[0].id;
    sections.forEach(function (s) { if (s.getBoundingClientRect().top <= line) current = s.id; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = sections[sections.length - 1].id;
    setActive(current);
  };
  window.addEventListener('scroll', pick, { passive: true }); window.addEventListener('resize', pick); pick();
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a'); if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) === '#') {              // stay inside this page, also when it is shown in the dashboard
      var el = document.getElementById(href.slice(1)); if (!el) return;
      e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (byId[href.slice(1)]) setActive(href.slice(1));
      if (!embedded) history.replaceState(null, '', href);
    } else if (a.dataset.file && embedded) {   // the dashboard serves the files itself
      e.preventDefault(); window.parent.postMessage({ type: 'careinn-guide:file', name: a.dataset.file }, '*');
    }
  });
  if (location.hash && document.getElementById(location.hash.slice(1))) document.getElementById(location.hash.slice(1)).scrollIntoView();
})();
document.querySelectorAll('.diagram').forEach(function (f) {
  var svg = f.querySelector('svg'); if (svg) f.style.setProperty('--w', svg.style.maxWidth || 'auto');
  f.addEventListener('click', function () { f.classList.toggle('zoom'); });
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') document.querySelectorAll('.diagram.zoom').forEach(function (f) { f.classList.remove('zoom'); }); });
document.querySelectorAll('[data-copy]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var pre = btn.parentElement.querySelector('pre');
    var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = 'Copy'; }, 1400); };
    var select = function () { var r = document.createRange(); r.selectNodeContents(pre); var s = getSelection(); s.removeAllRanges(); s.addRange(r); done('Selected'); };
    try { navigator.clipboard.writeText(pre.innerText).then(function () { done('Copied'); }, select); } catch (e) { select(); }
  });
});
</script>
</body>
</html>
`;

// Each photo once: the cards repeat the same pictures, so <img> tags point into one list.
const gimg = [];
const pageOut = page.replace(/src="(data:image\/[^"]+)"/g, (_, d) => { let k = gimg.indexOf(d); if (k < 0) k = gimg.push(d) - 1; return `data-gimg="${k}" alt=""`; })
  .replace('__GIMG__', `var GIMG = ${JSON.stringify(gimg)};\n`);
writeFileSync(join(DIR, 'guide.html'), pageOut);

// ── Standalone copy: `node scripts/build-moments-guide.mjs --standalone <file.html>` ──────────────
// One HTML file to share outside the dashboard. Every spec file is packed inside it: its file links
// download the file, and "Download all" gives a .zip. Project skills are never packed.
const sa = process.argv.indexOf('--standalone');
if (sa > 0) {
  const out = process.argv[sa + 1];
  if (!out) throw new Error('--standalone needs an output file');
  const names = ['GUIDE.md', 'moments.schema.json', 'openapi.yaml', 'asyncapi.yaml', 'tables.mysql.sql', 'tables.sql', 'seed.json', 'updates.json', 'api.html'];
  const files = names.map(n => ({ name: n, data: n === 'guide.html' ? Buffer.from(pageOut) : readFileSync(join(DIR, n)) }));
  // A plain (stored, not compressed) zip: enough for text files, no library needed.
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcTable[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const parts = [], central = []; let offset = 0;
  const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = Buffer.from('careinn-moments-spec/' + f.name), crc = crc32(f.data), size = f.data.length;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(size, 18); h.writeUInt32LE(size, 22); h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(size, 20); c.writeUInt32LE(size, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
    parts.push(h, name, f.data); central.push(c, name); offset += 30 + name.length + size;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([...parts, cd, end]);
  const packed = Object.fromEntries(files.map(f => [f.name, f.data.toString('base64')]));
  packed['careinn-moments-spec.zip'] = zip.toString('base64');
  const TYPES = { md: 'text/markdown', json: 'application/json', yaml: 'application/yaml', sql: 'application/sql', html: 'text/html', zip: 'application/zip' };
  const script = `<script>
var PACKED = ${JSON.stringify(packed)};
function saveFile(name) {
  var b = atob(PACKED[name]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  var url = URL.createObjectURL(new Blob([a], { type: ${JSON.stringify(TYPES)}[name.split('.').pop()] || 'application/octet-stream' }));
  var l = document.createElement('a'); l.href = url; l.download = name === 'guide.html' ? 'careinn-moments-guide.html' : name; document.body.appendChild(l); l.click(); l.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[data-file]'); if (!a || !PACKED[a.dataset.file]) return;
  e.preventDefault(); e.stopPropagation(); saveFile(a.dataset.file);
}, true);
(function () {
  var bar = document.querySelector('a.main[data-file="api.html"]'); if (!bar) return;
  var all = document.createElement('a'); all.href = '#'; all.className = 'main'; all.dataset.file = 'careinn-moments-spec.zip';
  all.textContent = 'Download all (.zip)'; bar.parentElement.insertBefore(all, bar);
  bar.textContent = 'Download API reference';
})();
</script>`;
  const standalone = pageOut.replace(/<\/body>\s*<\/html>\s*$/, script + '\n</body>\n</html>\n');
  if (standalone === pageOut) throw new Error('guide.html has no closing </body></html>');
  writeFileSync(out, standalone);
  console.log(`standalone written: ${out} (${(standalone.length / 1048576).toFixed(1)} MB, ${files.length} files + zip)`);
}
if (existsSync(DIAGRAMS)) for (const f of readdirSync(DIAGRAMS)) if (f.endsWith('.svg') && !usedDiagrams.has(f)) unlinkSync(join(DIAGRAMS, f));
console.log(`guide.html written: ${sections.length} sections, ${usedDiagrams.size} diagrams, v${latest.version}`);
