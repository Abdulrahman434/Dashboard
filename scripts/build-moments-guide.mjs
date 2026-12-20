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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'docs', 'moments-spec');
const DIAGRAMS = join(DIR, 'diagrams');
const md = readFileSync(join(DIR, 'GUIDE.md'), 'utf8').replace(/\r\n/g, '\n');
const updates = JSON.parse(readFileSync(join(DIR, 'updates.json'), 'utf8'));
const FILES = ['GUIDE.md', 'moments.schema.json', 'openapi.yaml', 'asyncapi.yaml', 'tables.sql', 'api.html', 'updates.json', 'guide.html'];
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

// ── specimens: drawn mock-ups that replace the ASCII sketches in GUIDE.md ─────
const card = (fmt, { badge = 'Care team', title = 'Welcome, Sara', sub = 'Your care team today: Dr. Ahmed · Nurse Huda', btn = 'Meet your team' } = {}) =>
  `<div class="mc ${fmt === '3:1' ? 'r31' : 'r169'}"><span class="fmt">${fmt}</span><div class="mc-in">` +
  `<span class="mc-b">${badge}</span><b class="mc-t">${title}</b>${fmt === '3:1' ? '' : `<span class="mc-s">${sub}</span>`}<span class="mc-btn">${btn}</span></div></div>`;

const SPECIMENS = {
  formats: () => `<div class="specimens">
  <figure class="dev"><div class="scr home"><i class="bar"></i><div class="slot-31">${card('3:1')}</div><i class="wdg"></i><div class="tiles"><i></i><i></i><i></i><i></i></div></div>
    <figcaption><b>CareInn15 · home screen</b>3:1 banner · upload 1800 × 600</figcaption></figure>
  <figure class="dev"><div class="scr saver"><div class="clock"><b>12:06</b><span>Thursday 1 January</span></div><div class="slot-169">${card('16:9')}</div></div>
    <figcaption><b>CareInn15 · screen saver</b>16:9 card next to the clock · upload 1920 × 1080</figcaption></figure>
  <figure class="dev"><div class="scr tv"><span class="live">LIVE</span><div class="slot-tv">${card('16:9')}</div></div>
    <figcaption><b>TV</b>16:9 only · corner card or full-screen slot (open question 1)</figcaption></figure>
</div>`,

  editor: () => `<div class="mock"><div class="mdl">
  <div class="m-head"><div><b>New moment</b><span>Announcement</span></div><i class="x">×</i></div>
  <div class="m-tabs"><span class="on">Content</span><span>Schedule</span><span>Audience</span><span>Screens &amp; images</span></div>
  <div class="m-body">
    <div class="m-form">
      <label>Title <small>EN</small></label><div class="inp">Visiting hours change today</div>
      <label>Title <small>AR</small></label><div class="inp rtl" dir="rtl">تغيير مواعيد الزيارة اليوم</div>
      <label>Subtitle <small>EN</small></label><div class="inp">Visitors are welcome from 4 pm to 8 pm</div>
      <label>Button <small>EN</small></label><div class="inp">See details</div>
      <label>Badge <small>from the card type · read-only</small></label><div class="inp ro">Announcement</div>
    </div>
    <div class="m-prev">
      <div class="pv-h">Live preview</div>
      <div class="pv-row"><span>CareInn15</span><div class="pv-cards"><div class="w31">${card('3:1', { badge: 'Announcement', title: 'Visiting hours change today', btn: 'See details' })}</div><div class="w169">${card('16:9', { badge: 'Announcement', title: 'Visiting hours change today', sub: 'Visitors are welcome from 4 pm to 8 pm', btn: 'See details' })}</div></div></div>
      <div class="pv-row"><span>TV</span><div class="pv-cards"><div class="w169">${card('16:9', { badge: 'Announcement', title: 'Visiting hours change today', sub: 'Visitors are welcome from 4 pm to 8 pm', btn: 'See details' })}</div></div></div>
      <div class="pv-foot"><span class="seg"><b>EN</b><i>AR</i><i>UR</i></span><span class="lnk">Preview day ▸</span></div>
    </div>
  </div>
  <div class="m-foot"><span class="btn ghost">Cancel</span><span class="btn out">Save as draft</span><span class="btn pri">Save and activate</span></div>
</div></div>`,

  preview: () => {
    const pct = t => { const [h, m] = t.split(':').map(Number); return ((h * 60 + m) / 1440 * 100).toFixed(2); };
    const bar = (a, b, cls = '') => `<i class="${cls}" style="left:${pct(a)}%;width:${(pct(b) - pct(a)).toFixed(2)}%"></i>`;
    const rows = [
      ['Care team', bar('09:00', '15:30')],
      ['Lunch', bar('12:30', '13:30')],
      ['Prayer', ['05:10', '12:06', '15:20', '17:45', '19:05'].map(t => { const [h, m] = t.split(':').map(Number); const e = `${String(h).padStart(2, '0')}:${String(m + 20).padStart(2, '0')}`; return bar(t, e, t === '05:10' ? 'hid' : ''); }).join('')],
      ['Visiting hours', bar('16:00', '20:00')],
    ];
    const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => `<span style="left:${(h / 24 * 100).toFixed(2)}%">${String(h).padStart(2, '0')}</span>`).join('');
    return `<div class="mock"><div class="mdl wide">
  <div class="m-head"><div><b>Preview a day</b></div><i class="x">×</i></div>
  <div class="pd-opts"><span><em>For</em> <b class="sel">Device R58N12… ▾</b></span><span><em>Date</em> <b class="sel">Thu 1 Jan 2027 ▾</b></span><span><em>Sample patient</em> <b class="tog on"></b> admitted yesterday 10:00</span></div>
  <div class="pd-frames"><div class="w31">${card('3:1', { badge: 'Prayer', title: 'Dhuhr · 12:06', btn: 'Qibla' })}</div><div class="w169">${card('16:9', { badge: 'Prayer', title: 'Dhuhr · 12:06', sub: 'Time for prayer. Qibla is to your right.', btn: 'Qibla' })}</div></div>
  <div class="pd-ctl"><span class="play">▶</span><span class="play">❚❚</span><span><em>Speed</em> <b class="sel">1 h = 1 s ▾</b></span><b class="now-t">12:06</b></div>
  <div class="tl">
    <div class="tl-row axis"><span></span><div class="trk">${ticks}</div></div>
    ${rows.map(([n, b]) => `<div class="tl-row"><span>${n}</span><div class="trk">${b}</div></div>`).join('\n    ')}
    <div class="tl-quiet"><i style="left:0;width:${pct('06:00')}%"></i><i style="left:${pct('22:00')}%;width:${(100 - pct('22:00')).toFixed(2)}%"></i></div>
    <div class="tl-now" style="--x:${(pct('12:06') / 100).toFixed(4)}"></div>
  </div>
  <div class="pd-warn"><span>⚠ 15:30–16:00 nothing to show</span><span>⚠ 05:10 Fajr falls in quiet hours and is not critical, so it is hidden</span></div>
</div></div>`;
  },

  bulk: () => `<div class="mock duo"><div class="mdl">
  <div class="bb"><span class="ck on"></span><b>12 selected</b><span class="btn pri">Add moments ▾</span><span class="btn out">Remove moments</span><span class="btn out">Move to group</span></div>
  <div class="dt">
    <div class="dt-h"><span></span><span>Device</span><span>Bed</span><span>Group</span><span>Moments</span></div>
    <div class="dt-r"><span class="ck on"></span><span>R58N12A7 · CareInn15</span><span>301-B</span><span>Ward 3A</span><span class="lnk">14 · Preview day</span></div>
    <div class="dt-r"><span class="ck on"></span><span>R58N12B2 · CareInn15</span><span>302-A</span><span>Ward 3A</span><span class="lnk">14 · Preview day</span></div>
    <div class="dt-r"><span class="ck on"></span><span>TV-3A-302 · TV</span><span>302-A</span><span>Ward 3A</span><span class="lnk">9 · Preview day</span></div>
  </div>
  </div>
  <div class="pop">
    <div class="m-head"><div><b>Add moments</b><span>12 devices</span></div><i class="x">×</i></div>
    <div class="ch"><label class="on"><i class="rd on"></i><b>Add existing moments</b><span>Pick from the hospital's active moments for CareInn15 and TV.</span></label>
      <label><i class="rd"></i><b>New moment for these devices</b><span>Opens the moment editor with these 12 devices as its audience.</span></label></div>
    <div class="beds"><span class="ck on"></span>Target their beds instead <small>(all 12 have a bed)</small></div>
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
  ['Delivery', ['10', '11', '12', '13', '14']],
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
.sel { font-weight:600; border:2px solid #E5E7EB; border-radius:8px; padding:4px 10px; }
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
      <div><dt>Screens</dt><dd>CareInn15 · TV</dd></div>
      <div><dt>Card formats</dt><dd>3:1 · 16:9</dd></div>
      <div><dt>API</dt><dd>OpenAPI 3.1 · AsyncAPI 3.1</dd></div>
      <div><dt>Data shapes</dt><dd>JSON Schema 2020-12</dd></div>
    </dl>
    <div class="files">
      <a class="main" href="api.html" data-file="api.html">API reference</a>
      ${['moments.schema.json', 'openapi.yaml', 'asyncapi.yaml', 'tables.sql', 'GUIDE.md'].map(f => `<a href="${f}" data-file="${f}"><code>${f}</code></a>`).join('\n      ')}
    </div>
  </header>

${updatesCard}

${body}

  <footer><p>${esc(title)} · v${esc(latest.version)} · ${fmtDate(latest.date)} · built from GUIDE.md and updates.json by scripts/build-moments-guide.mjs. When this page and a machine file disagree, the machine file wins.</p></footer>
</main>
</div>
<script>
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

writeFileSync(join(DIR, 'guide.html'), page);
if (existsSync(DIAGRAMS)) for (const f of readdirSync(DIAGRAMS)) if (f.endsWith('.svg') && !usedDiagrams.has(f)) unlinkSync(join(DIAGRAMS, f));
console.log(`guide.html written: ${sections.length} sections, ${usedDiagrams.size} diagrams, v${latest.version}`);
