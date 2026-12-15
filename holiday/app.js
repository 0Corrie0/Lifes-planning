/* Away — holidays from Dubai, for a South African and a Syrian passport. */
'use strict';

/* ───────── basics ───────── */
const MONS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const CUR_M = new Date().getMonth() + 1;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const aed = n => 'AED ' + Math.round(n).toLocaleString('en-US');
const flagOf = iso => iso.length === 2 ? String.fromCodePoint(...[...iso].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🏳️';

/* ───────── visas ───────── */
const VCODE = {F:'free', V:'voa', E:'evisa', T:'eta', R:'req'};
const VLABEL = {free:'No visa needed', voa:'Visa on arrival', evisa:'e-Visa', eta:'e-Visa (travel authorisation)', req:'Visa needed: embassy', unk:'Not recorded'};
const VSHORT = {free:'No visa', voa:'On arrival', evisa:'e-Visa', eta:'e-Visa', req:'Embassy', unk:'Check'};
const VHOW = {
  free:'Just book. Passport valid for 6 months or more, return ticket, hotel booking.',
  voa:'Pay on landing. Carry cash (USD), the hotel booking and the return ticket.',
  evisa:'Apply online before you fly. Usually 3–10 days. Print it as well.',
  eta:'Online travel authorisation before you fly. Usually 1–3 days.',
  req:'Apply through the embassy or VFS before booking anything you cannot refund. Allow 3–8 weeks. They usually want bank statements, an Emirates ID copy and an NOC letter from work.',
  unk:'Not recorded. Check with the embassy or the airline.'
};
const RANK = {free:0, voa:1, eta:2, evisa:2, unk:3, req:4};
const isEasy = code => code !== 'req' && code !== 'unk';
const VGROUPS = [['free','No visa'],['voa','On arrival'],['evisa','e-Visa'],['req','Embassy']];
const grp = code => code === 'eta' ? 'evisa' : code === 'unk' ? 'req' : code;

/* ───────── countries ───────── */
const C = DEST_RAW.map((r, i) => {
  const g = GEO[r[0]].split('|');
  let region = REGION_FIX[r[0]] || r[1];
  if (region === 'Americas') region = CARIBBEAN.includes(r[0]) ? 'Caribbean' : SOUTH_AMERICA.includes(r[0]) ? 'South America' : 'North & Central America';
  return { i, name:r[0], region, hours:r[2], best:r[3], lo:r[4], hi:r[5],
    v:{ c:VCODE[r[6][0]] || 'unk', l:VCODE[r[6][1]] || 'unk' }, note:r[7],
    iso:g[0], city:g[1], lat:+g[2], lng:+g[3], direct:g[4] === '1' };
}).sort((a, b) => a.name.localeCompare(b.name));
const byIdx = i => C.find(c => c.i === +i);

const FLY = [
  {id:'5',   label:'Up to 5h', t:h => h <= 5},
  {id:'8',   label:'5–8h',     t:h => h > 5 && h <= 8},
  {id:'12',  label:'8–12h',    t:h => h > 8 && h <= 12},
  {id:'15',  label:'12–15h',   t:h => h > 12 && h <= 15},
  {id:'15+', label:'15h+',     t:h => h > 15}
];
const flyBucket = h => FLY.find(f => f.t(h));

/* ───────── saved state ───────── */
const KEY = 'away.v1';
const DEF = {
  names:{c:'Corrie', l:'Layla'}, eid:true, keyVisa:false, theme:'auto',
  favs:{}, notes:{}, leave:{allowance:30, picks:{}},
  tab:'explore',
  f:{q:'', easy:'any', vwho:'l', vtype:'any', fly:'any', region:'All', month:0, direct:false, sort:'az'},
  now:{month:CUR_M, easyOnly:true},
  plan:{kind:'week', month:CUR_M, who:'both', budget:0, embassy:false}
};
let S;
try { S = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}')); }
catch (e) { S = structuredClone(DEF); }
for (const k of ['f','now','plan','leave','names']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {});
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const N = who => esc(S.names[who] || (who === 'c' ? 'Corrie' : 'Layla'));

/* What each of you actually faces, after the Emirates ID and any US/UK/Schengen visa she holds. */
function visa(c, who) {
  const base = c.v[who]; let eff = base, via = null, maybe = null;
  if (who === 'l') {
    const r = RESIDENCY[c.name];
    if (r && S.eid && r.SY && RANK[r.SY] < RANK[eff]) { if (r.sure) { eff = r.SY; via = 'eid'; } else maybe = r.SY; }
    const k = KEY_VISA[c.name];
    if (S.keyVisa && k && RANK[k] < RANK[eff]) { eff = k; via = 'key'; }
  }
  return {base, eff, via, maybe};
}
const eff = (c, who) => visa(c, who).eff;
function easyFor(c) {
  const a = isEasy(eff(c, 'c')), b = isEasy(eff(c, 'l'));
  return a && b ? 'both' : b ? 'l' : a ? 'c' : 'none';
}
const okFor = (c, who) => who === 'both' ? easyFor(c) === 'both' : isEasy(eff(c, who));

function season(c, m) {
  if (c.best.includes(m)) return 'good';
  const p = m === 1 ? 12 : m - 1, n = m === 12 ? 1 : m + 1;
  return (c.best.includes(p) || c.best.includes(n)) ? 'ok' : 'off';
}
const fareIn = (c, m) => season(c, m) === 'good' ? c.hi * 0.8 : season(c, m) === 'ok' ? (c.lo + c.hi) / 2 * 0.8 : c.lo * 1.1;
const monthsText = a => [...a].sort((x, y) => x - y).map(m => MONS[m - 1]).join(', ');

/* ───────── icons ───────── */
const I = {
  explore:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  now:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  days:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/></svg>',
  plan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 13.5l19-8-6.5 15-3-6.5z"/><path d="M12 14l3.5-3.5"/></svg>',
  saved:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
  heart:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
  heartO:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  share:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  plane:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 13.5l19-8-6.5 15-3-6.5z"/></svg>',
  dice:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>'
};

/* ───────── shared bits ───────── */
const chip = (on, act, val, text, extra = '') => `<button class="chip ${on ? 'on' : ''} ${extra}" data-act="${act}" data-v="${esc(val)}">${text}</button>`;
const pill = (code, who) => `<span class="pill v-${code}">${who ? `<span class="who">${who}</span>` : ''}${VSHORT[code]}</span>`;
const isFav = c => !!S.favs[c.name];

function row(c, opts = {}) {
  const m = opts.month || CUR_M;
  const s = season(c, m);
  const meta = [`${c.hours}h${c.direct ? ' direct' : ''}`, opts.metaExtra || `best ${monthsText(c.best)}`, `from ${aed(c.lo)}`];
  return `<div class="row" data-open="${c.i}" role="button" tabindex="0">
    <div class="flag">${flagOf(c.iso)}</div>
    <div class="rmain"><div class="rname">${esc(c.name)}${s === 'good' ? '<span class="season" title="Good weather this month"></span>' : ''}</div>
      <div class="rmeta">${meta.join(' · ')}</div></div>
    <div class="rvis">${pill(eff(c, 'c'), N('c')[0])}${pill(eff(c, 'l'), N('l')[0])}</div>
    <button class="heart ${isFav(c) ? 'on' : ''}" data-fav="${c.i}" aria-label="Favourite">${isFav(c) ? I.heart : I.heartO}</button>
  </div>`;
}
const list = arr => arr.length ? `<div class="list">${arr.join('')}</div>` : `<div class="card empty">Nothing matches. Loosen a filter.</div>`;

function header(kicker, title, sub) {
  return `<header class="top wrap"><div class="toprow"><div class="brand">${I.plane.replace('<svg', '<svg width="16" height="16"')} AWAY</div><div class="sp"></div>
    <button class="iconbtn" data-act="settings" aria-label="Settings">${I.gear}</button></div>
    <h1 class="title">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</header>`;
}

/* ───────── EXPLORE ───────── */
function filtered(skipType) {
  const f = S.f, q = f.q.trim().toLowerCase();
  return C.filter(c => {
    if (q && !(c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) || c.region.toLowerCase().includes(q))) return false;
    if (f.region !== 'All' && c.region !== f.region) return false;
    if (f.fly !== 'any' && flyBucket(c.hours).id !== f.fly) return false;
    if (f.direct && !c.direct) return false;
    if (f.month && season(c, f.month) !== 'good') return false;
    if (f.easy !== 'any' && !okFor(c, f.easy)) return false;
    if (!skipType && f.vtype !== 'any' && grp(eff(c, f.vwho)) !== f.vtype) return false;
    return true;
  });
}
function sorted(arr) {
  const s = S.f.sort;
  const by = {
    az:(a, b) => a.name.localeCompare(b.name),
    fly:(a, b) => a.hours - b.hours,
    price:(a, b) => a.lo - b.lo,
    easy:(a, b) => (RANK[eff(a, 'l')] + RANK[eff(a, 'c')]) - (RANK[eff(b, 'l')] + RANK[eff(b, 'c')]) || a.hours - b.hours
  }[s];
  return arr.slice().sort(by);
}
function viewExplore() {
  const f = S.f;
  const base = filtered(true);
  const counts = {free:0, voa:0, evisa:0, req:0};
  base.forEach(c => counts[grp(eff(c, f.vwho))]++);
  const res = sorted(filtered(false));
  return header('', `Where can we <em>go?</em>`, `${C.length} countries · visas for both passports · flight times from DXB`) + `<main class="wrap">
    <label class="search">${I.search}<input id="q" type="search" placeholder="Search a country or city" value="${esc(f.q)}" autocomplete="off"></label>

    <div class="label">Visas for</div>
    <div class="chips">${chip(f.vwho === 'l', 'vwho', 'l', `${N('l')} · Syrian`)}${chip(f.vwho === 'c', 'vwho', 'c', `${N('c')} · South African`)}</div>
    <div class="stats">${VGROUPS.map(([k, t]) => `<button class="stat ${f.vtype === k ? 'on' : ''}" style="--c:var(--${k})" data-act="vtype" data-v="${k}"><b>${counts[k]}</b><span>${t}</span></button>`).join('')}</div>

    <div class="label">Easy for</div>
    <div class="chips">${chip(f.easy === 'any', 'easy', 'any', 'Anyone')}${chip(f.easy === 'both', 'easy', 'both', 'Both of us')}${chip(f.easy === 'l', 'easy', 'l', `${N('l')}`)}${chip(f.easy === 'c', 'easy', 'c', `${N('c')}`)}</div>

    <div class="label">Flight from Dubai</div>
    <div class="chips">${chip(f.fly === 'any', 'fly', 'any', 'Any')}${FLY.map(x => chip(f.fly === x.id, 'fly', x.id, x.label, '')).join('')}${chip(f.direct, 'direct', '1', 'Direct only')}</div>

    <div class="label">Region</div>
    <div class="chips">${chip(f.region === 'All', 'region', 'All', 'All')}${REGIONS.map(r => chip(f.region === r, 'region', r, r)).join('')}</div>

    <div class="label">Good weather in</div>
    <div class="chips">${chip(!f.month, 'fmonth', 0, 'Any month')}${MONS.map((m, i) => chip(f.month === i + 1, 'fmonth', i + 1, m + (i + 1 === CUR_M ? ' · now' : ''))).join('')}</div>

    <div class="toolbar"><span>${res.length} ${res.length === 1 ? 'country' : 'countries'}</span><span class="sp"></span>
      ${hasFilters() ? `<button class="chip" data-act="clear">Clear</button>` : ''}
      <select class="sel" id="sort"><option value="az">A–Z</option><option value="fly">Shortest flight</option><option value="price">Cheapest</option><option value="easy">Easiest visas</option></select></div>
    ${list(res.map(c => row(c, {month:f.month || CUR_M})))}
    <p class="small">Green dot: good weather this month. Pills: <b>${N('c')[0]}</b> ${N('c')}, <b>${N('l')[0]}</b> ${N('l')}. Visa rules last checked ${VISA_CHECKED}. Always confirm with the embassy or airline before booking.</p>
  </main>`;
}
const hasFilters = () => { const f = S.f, d = DEF.f; return f.q || f.easy !== d.easy || f.vtype !== d.vtype || f.fly !== d.fly || f.region !== d.region || f.month || f.direct; };

/* ───────── GOOD RIGHT NOW ───────── */
function viewNow() {
  const m = S.now.month;
  let good = C.filter(c => season(c, m) === 'good');
  if (S.now.easyOnly) good = good.filter(c => easyFor(c) === 'both');
  const sect = FLY.map(fb => {
    const arr = good.filter(c => fb.t(c.hours)).sort((a, b) => a.hours - b.hours);
    return arr.length ? `<div class="label">${fb.label} · ${arr.length}</div>${list(arr.map(c => row(c, {month:m, metaExtra:fareLine(c, m)})))}` : '';
  }).join('');
  return header('', `Good <em>${m === CUR_M ? 'right now' : 'in ' + MONTHS[m - 1]}</em>`, `Where the weather is at its best in ${MONTHS[m - 1]}, shortest flights first.`) + `<main class="wrap">
    <div class="chips">${MONS.map((x, i) => chip(m === i + 1, 'nmonth', i + 1, x + (i + 1 === CUR_M ? ' · now' : ''))).join('')}</div>
    <div class="hero">
      <div class="big">${good.length}</div>
      <h2>${good.length === 1 ? 'place is' : 'places are'} at their best${S.now.easyOnly ? ', easy for both of you' : ''}</h2>
      <p>${MONTHS[m - 1]} weather. ${S.now.easyOnly ? `No embassy visa for ${N('c')} or ${N('l')}.` : 'Visas of every kind included.'}</p>
      <button class="btn" data-act="surprise" data-v="${m}">${I.dice} Surprise us</button>
    </div>
    <div class="toggle" data-act="easyOnly"><div class="switch ${S.now.easyOnly ? 'on' : ''}"></div><div>Only places that are easy for both of us</div></div>
    ${sect || `<div class="card empty">Nothing in season with easy visas. Switch off the filter above.</div>`}
  </main>`;
}
const fareLine = (c, m) => `≈ ${aed(fareIn(c, m))} pp`;

/* ───────── DAYS OFF ───────── */
const D = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isWeekend = d => d.getDay() === 0 || d.getDay() === 6;
const isHoliday = d => { const k = ymd(d); return UAE_HOLIDAYS.some(h => k >= h.s && k <= h.e); };
const isOff = d => isWeekend(d) || isHoliday(d);
const span = (a, b) => Math.round((b - a) / 864e5) + 1;
const fmt = d => `${DAYS[d.getDay()]} ${d.getDate()} ${MONS[d.getMonth()]}`;

function breakOptions(h) {
  let a = D(h.s), b = D(h.e);
  while (isOff(add(a, -1))) a = add(a, -1);
  while (isOff(add(b, 1))) b = add(b, 1);
  const opts = [{a, b, leave:[]}];
  const reach = (from, dir) => {
    const leave = []; let d = add(from, dir);
    while (!isOff(d) && leave.length < 5) { leave.push(d); d = add(d, dir); }
    if (!isOff(d)) return null;
    while (isOff(add(d, dir))) d = add(d, dir);
    return {edge:d, leave};
  };
  const L = reach(a, -1), R = reach(b, 1);
  if (R) opts.push({a, b:R.edge, leave:R.leave});
  if (L) opts.push({a:L.edge, b, leave:L.leave});
  if (L && R) opts.push({a:L.edge, b:R.edge, leave:[...L.leave, ...R.leave]});
  const seen = new Set();
  return opts.filter(o => { const k = ymd(o.a) + ymd(o.b); if (seen.has(k)) return false; seen.add(k); return true; })
    .map(o => ({...o, days:span(o.a, o.b), key:h.s + '|' + ymd(o.a) + '|' + ymd(o.b)}))
    .filter(o => o.leave.length <= 5)
    .sort((x, y) => x.leave.length - y.leave.length)
    .filter((o, i, arr) => i === 0 || o.days / o.leave.length >= 2 || arr.length <= 2)
    .slice(0, 3);
}
function leaveText(o) {
  if (!o.leave.length) return 'No leave needed';
  const ds = o.leave.slice().sort((x, y) => x - y);
  return `Take ${ds.length} day${ds.length > 1 ? 's' : ''}: ${ds.length > 2 ? `${fmt(ds[0])} – ${fmt(ds[ds.length - 1])}` : ds.map(fmt).join(', ')}`;
}
function stripFor(o) {
  const lv = new Set(o.leave.map(ymd)); let out = '';
  for (let d = new Date(o.a); d <= o.b; d = add(d, 1)) {
    const cls = isHoliday(d) ? 'ph' : lv.has(ymd(d)) ? 'lv' : isWeekend(d) ? 'we' : '';
    out += `<i class="${cls}" title="${fmt(d)}">${DAYS[d.getDay()][0]}</i>`;
  }
  return `<div class="strip">${out}</div>`;
}
function kindFor(days) { return days <= 5 ? 'weekend' : days <= 10 ? 'week' : 'long'; }
function viewDays() {
  const t = today();
  const up = UAE_HOLIDAYS.filter(h => D(h.e) >= t);
  const next = up[0];
  const used = Object.values(S.leave.picks).reduce((s, n) => s + n, 0);
  const left = S.leave.allowance - used;
  const cards = up.map(h => {
    const opts = breakOptions(h);
    const s = D(h.s), e = D(h.e), inDays = Math.round((s - t) / 864e5);
    const best = opts[opts.length - 1];
    return `<div class="card">
      <div class="hol"><div class="cal"><div class="m">${MONS[s.getMonth()]}</div><div class="d">${s.getDate()}</div></div>
        <div style="flex:1"><h3>${esc(h.n)}</h3>
        <div class="when">${fmt(s)}${h.s !== h.e ? ' – ' + fmt(e) : ''} ${s.getFullYear()} · ${inDays <= 0 ? 'now' : `in ${inDays} days`}</div>
        <div style="margin-top:6px">${h.est ? '<span class="tag est">Estimated · moon sighting</span>' : '<span class="tag">Fixed date</span>'}</div></div></div>
      ${stripFor(best)}
      <div class="legend"><span><i style="background:var(--accent)"></i>Holiday</span><span><i style="background:var(--voa-bg);outline:1px solid var(--voa)"></i>Weekend</span><span><i style="background:var(--evisa-bg);outline:1px dashed var(--evisa)"></i>Leave</span></div>
      ${opts.map(o => {
        const on = S.leave.picks[o.key] !== undefined;
        return `<div class="opt"><b>${o.days}d</b><div class="sp"><div>${fmt(o.a)} – ${fmt(o.b)}</div><div class="small">${leaveText(o)}</div></div>
          ${o.leave.length ? `<button class="chip ${on ? 'on' : ''}" data-act="pick" data-v="${o.key}" data-n="${o.leave.length}" data-h="${h.s}">${on ? 'Planned' : 'Plan it'}</button>` : ''}
          <button class="chip" data-act="whereto" data-v="${o.days}|${o.a.getMonth() + 1}">Where?</button></div>`;
      }).join('')}
    </div>`;
  }).join('');
  return header('', `Days off <em>worth using</em>`, 'UAE public holidays, and the leave days that turn them into proper trips.') + `<main class="wrap">
    ${next ? `<div class="hero sea"><div class="big">${Math.max(0, Math.round((D(next.s) - t) / 864e5))}</div><h2>days to ${esc(next.n)}</h2>
      <p>${fmt(D(next.s))} ${D(next.s).getFullYear()}. Up to ${breakOptions(next).slice(-1)[0].days} days away for ${breakOptions(next).slice(-1)[0].leave.length} days of leave.</p></div>` : ''}
    <div class="card"><div style="display:flex;align-items:center;gap:12px">
      <div style="flex:1"><b>Annual leave</b><div class="small">${used} planned · ${left} left of ${S.leave.allowance}</div></div>
      <input class="txt" id="allow" type="number" min="0" max="60" value="${S.leave.allowance}" style="width:80px;text-align:center">
    </div></div>
    ${cards}
    <p class="small">Weekend shown as Saturday–Sunday. Islamic holidays follow the moon and are confirmed a few days ahead, so keep refundable bookings until then. Flights around Eid and National Day fill early.</p>
  </main>`;
}

/* ───────── PLAN A TRIP ───────── */
const KINDS = {
  weekend:{ic:'🌙', t:'Long weekend', d:'3–5 days · up to 5h', max:5},
  week:{ic:'☀️', t:'A week', d:'6–10 days · up to 8h', max:8},
  long:{ic:'🌍', t:'2–3 weeks', d:'Anywhere', max:99}
};
function planResults() {
  const p = S.plan, k = KINDS[p.kind];
  return C.map(c => {
    if (c.hours > k.max) return null;
    const s = season(c, p.month); if (s === 'off') return null;
    const ok = okFor(c, p.who);
    if (!ok && !p.embassy) return null;
    const fare = fareIn(c, p.month);
    if (p.budget && fare > p.budget) return null;
    let score = (s === 'good' ? 6 : 2) + (ok ? 4 : 0) + (c.direct ? (p.kind === 'weekend' ? 3 : 1) : 0) - fare / 2500;
    if (p.kind === 'weekend') score -= c.hours * 0.6;
    if (p.kind === 'long' && c.hours >= 6) score += 2;
    if (/travel advice|not visitable|off limits|not currently/i.test(c.note)) score -= 8;
    return {c, s, ok, fare, score};
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 24);
}
function viewPlan() {
  const p = S.plan;
  const res = planResults();
  const who = p.who === 'both' ? 'both of you' : N(p.who);
  const hols = UAE_HOLIDAYS.filter(h => D(h.e) >= today() && D(h.s).getMonth() + 1 === p.month).filter((h, i, arr) => arr.findIndex(x => x.n === h.n) === i);
  const applyBy = (() => { const d = new Date(today().getFullYear(), p.month - 1, 1); if (p.month < CUR_M) d.setFullYear(d.getFullYear() + 1); return fmt(add(d, -42)) + ' ' + add(d, -42).getFullYear(); })();
  return header('', `Plan a <em>trip</em>`, 'Pick the kind of trip and the month. The best matches come first.') + `<main class="wrap">
    <div class="tripkind">${Object.entries(KINDS).map(([id, k]) => `<button class="tk ${p.kind === id ? 'on' : ''}" data-act="kind" data-v="${id}"><div class="ic">${k.ic}</div><b>${k.t}</b><span>${k.d}</span></button>`).join('')}</div>
    <div class="label">When</div>
    <div class="chips">${MONS.map((x, i) => chip(p.month === i + 1, 'pmonth', i + 1, x + (i + 1 === CUR_M ? ' · now' : ''))).join('')}</div>
    <div class="label">Who is going</div>
    <div class="chips">${chip(p.who === 'both', 'pwho', 'both', 'Both of us')}${chip(p.who === 'l', 'pwho', 'l', N('l') + ' alone')}${chip(p.who === 'c', 'pwho', 'c', N('c') + ' alone')}</div>
    <div class="label">Flight budget, per person return</div>
    <div class="chips">${[[0, 'Any'], [2000, 'Under 2k'], [3500, 'Under 3.5k'], [5000, 'Under 5k'], [8000, 'Under 8k']].map(([v, t]) => chip(p.budget === v, 'budget', v, t)).join('')}</div>
    <div class="toggle" data-act="embassy"><div class="switch ${p.embassy ? 'on' : ''}"></div><div>Include places that need an embassy visa<div class="small">Apply by about ${applyBy} for ${MONTHS[p.month - 1]}.</div></div></div>
    ${hols.length ? `<div class="card" style="background:var(--voa-bg)"><b>Pair it with ${hols.map(h => esc(h.n)).join(' and ')}</b><div class="small">${hols.map(h => { const o = breakOptions(h).slice(-1)[0]; return `${fmt(o.a)} – ${fmt(o.b)}: ${o.days} days off for ${o.leave.length} days of leave`; }).join('<br>')}</div></div>` : ''}
    <div class="label">${res.length} ideas · ${KINDS[p.kind].t.toLowerCase()} in ${MONTHS[p.month - 1]} · ${who}</div>
    ${list(res.map(r => row(r.c, {month:p.month, metaExtra:`${r.s === 'good' ? 'best month' : 'shoulder month'} · ≈ ${aed(r.fare)} pp${r.ok ? '' : ' · embassy visa'}`})))}
  </main>`;
}

/* ───────── SAVED ───────── */
function viewSaved() {
  const favs = C.filter(isFav).sort((a, b) => (S.favs[a.name] || 0) - (S.favs[b.name] || 0));
  const goodNow = favs.filter(c => season(c, CUR_M) === 'good');
  return header('', `Our <em>list</em>`, favs.length ? `${favs.length} saved · ${goodNow.length} good this month` : 'Tap the heart on any country to keep it here.') + `<main class="wrap">
    ${favs.length ? `
      ${goodNow.length ? `<div class="hero ink"><h2>Good right now from our list</h2><p>${goodNow.map(c => flagOf(c.iso) + ' ' + esc(c.name)).join(' · ')}</p></div>` : ''}
      ${list(favs.map(c => row(c, {metaExtra:`best ${monthsText(c.best)}${S.notes[c.name] ? ' · 📝' : ''}`})))}
      <div class="btns"><button class="btn" data-act="sharelist">${I.share} Share our list</button><button class="btn" data-act="tab" data-v="explore">Add more</button></div>`
    : `<div class="card empty">${I.heartO.replace('<svg', '<svg width="40" height="40"')}<p>Nothing saved yet.</p><button class="btn primary" data-act="tab" data-v="explore">Find somewhere</button></div>`}
  </main>`;
}

/* ───────── COUNTRY ───────── */
let mapRadius = 5;
function visaCard(c, who) {
  const v = visa(c, who), pass = who === 'c' ? 'South African passport' : 'Syrian passport';
  const r = who === 'l' ? RESIDENCY[c.name] : null;
  let extra = '';
  if (v.via === 'eid') extra += `<div class="up">🪪 <b>With the Emirates ID.</b> On the passport alone: ${VLABEL[v.base]}. ${esc(r.t)}</div>`;
  else if (v.via === 'key') extra += `<div class="up">🛂 <b>With her US, UK or Schengen visa.</b> On the passport alone: ${VLABEL[v.base]}. Conditions vary (multi-entry, validity, already used once), so confirm before booking.</div>`;
  if (v.maybe) extra += `<div class="up">🪪 <b>Maybe ${VLABEL[v.maybe].toLowerCase()} with the Emirates ID.</b> ${esc(r.t)}</div>`;
  else if (r && v.via !== 'eid') extra += `<div class="up">🪪 ${esc(r.t)}</div>`;
  if (who === 'l' && !S.keyVisa && KEY_VISA[c.name] && RANK[KEY_VISA[c.name]] < RANK[v.eff]) extra += `<div class="up">🛂 If she holds a valid US, UK or Schengen visa, this becomes much easier. Switch that on in settings.</div>`;
  return `<div class="visacard v-${v.eff}"><div class="who">${N(who)} · ${pass}</div><h3>${VLABEL[v.eff]}</h3><p>${VHOW[v.eff]}</p>${extra}</div>`;
}
function verdict(c) {
  const e = easyFor(c);
  return e === 'both' ? `✅ Easy for both of you` : e === 'l' ? `${N('l')} is fine. ${N('c')} needs an embassy visa.` : e === 'c' ? `${N('c')} is fine. ${N('l')} needs an embassy visa.` : `Both of you need an embassy visa.`;
}
function openCountry(i, push = true) {
  const c = byIdx(i); if (!c) return;
  const sh = $('#sheet');
  const months = MONS.map((m, k) => `<i class="${season(c, k + 1) === 'good' ? 'good' : season(c, k + 1) === 'ok' ? 'ok' : ''} ${k + 1 === CUR_M ? 'now' : ''}">${m[0]}</i>`).join('');
  const flights = `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from DXB to ${c.city}${c.direct ? ' nonstop' : ''}`)}`;
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close" aria-label="Back">${I.back}</button><div class="sp"></div>
      <button class="iconbtn" data-act="sharec" data-v="${c.i}" aria-label="Share">${I.share}</button>
      <button class="iconbtn heart ${isFav(c) ? 'on' : ''}" data-fav="${c.i}" aria-label="Favourite">${isFav(c) ? I.heart : I.heartO}</button></div>
    <div class="wrap">
      <div class="dhero"><div class="flag">${flagOf(c.iso)}</div><div><h2>${esc(c.name)}</h2><div class="rmeta">${esc(c.region)} · ${esc(c.city)}</div></div></div>
      <div class="facts">
        <div class="fact"><span>Flight</span><b>~${c.hours}h</b><span>${c.direct ? 'Direct from DXB' : 'One stop or more'}</span></div>
        <div class="fact"><span>Return pp</span><b>${aed(c.lo).replace('AED ', '')}</b><span>to ${aed(c.hi)}</span></div>
        <div class="fact"><span>This month</span><b>${season(c, CUR_M) === 'good' ? 'Great' : season(c, CUR_M) === 'ok' ? 'Okay' : 'Off'}</b><span>${MONTHS[CUR_M - 1]}</span></div>
      </div>

      <div class="label">Can we go?</div>
      <div class="note"><b>${verdict(c)}</b></div>
      ${visaCard(c, 'c')}${visaCard(c, 'l')}

      <div class="label">Best time to go</div>
      <div class="months">${months}</div>
      <div class="legend"><span><i style="background:var(--free)"></i>Best</span><span><i style="background:var(--free-bg)"></i>Shoulder</span><span><i style="background:var(--soft)"></i>Avoid</span></div>
      <div class="note" style="margin-top:10px">${esc(c.note)}</div>

      <div class="label">Flights from Dubai</div>
      <div class="card" style="margin-top:0">
        <div style="display:flex;justify-content:space-between;gap:10px"><div><b>${c.direct ? 'Direct' : 'With a connection'}</b><div class="small">About ${c.hours} hours${c.direct ? ', nonstop' : ' including the stop'}</div></div>
        <div style="text-align:right"><b>≈ ${aed(fareIn(c, CUR_M))}</b><div class="small">pp in ${MONS[CUR_M - 1]} · ${aed(fareIn(c, CUR_M) * 2)} for two</div></div></div>
        <div class="small" style="margin:8px 0 12px">Typical return economy: ${aed(c.lo)} off-season, up to ${aed(c.hi)} at peak. Eid, Christmas and July–August cost more.</div>
        <a class="btn ink block" href="${flights}" target="_blank" rel="noopener">${I.plane} Search ${c.direct ? 'direct ' : ''}flights</a>
      </div>

      <div class="label">On the map</div>
      <a class="btn block" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}" target="_blank" rel="noopener">${I.pin} Show ${esc(c.name)} in Google Maps</a>
      <p class="small" style="margin:12px 0 6px">Radius around the centre of ${esc(c.city)}</p>
      <div class="seg" id="radseg">${[3, 5, 10].map(r => `<button class="${r === mapRadius ? 'on' : ''}" data-act="radius" data-v="${r}">${r} km</button>`).join('')}</div>
      <div class="mapbox" id="mapbox"></div>
      <div class="btns" id="mapbtns"></div>

      <div class="label">Our notes</div>
      <textarea class="notes" id="cnote" data-c="${esc(c.name)}" placeholder="Hotels, who recommended it, when we want to go…">${esc(S.notes[c.name] || '')}</textarea>

      <div class="label">Double-check</div>
      <div class="btns">
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${c.name} visa requirements Syrian passport UAE resident`)}">Visa: ${N('l')}</a>
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${c.name} visa requirements South African passport`)}">Visa: ${N('c')}</a>
      </div>
      <p class="small">Visa data last checked ${VISA_CHECKED}. Rules change. Confirm with the embassy or airline before paying for anything you cannot refund.</p>
    </div>`;
  sh.scrollTop = 0;
  sh.classList.add('open');
  if (push) history.pushState({c:c.i}, '', '#' + encodeURIComponent(c.name));
  requestAnimationFrame(() => drawMap(c));
}
function drawMap(c) {
  const box = $('#mapbox'); if (!box) return;
  const w = box.clientWidth || 360, h = box.clientHeight || 340, r = mapRadius * 1000;
  const cos = Math.cos(c.lat * Math.PI / 180);
  let z = 16, px;
  for (; z > 3; z--) { px = r / (156543.03392 * cos / Math.pow(2, z)); if (px * 2 <= Math.min(w, h) * 0.82) break; }
  const src = `https://maps.google.com/maps?q=${c.lat},${c.lng}&z=${z}&output=embed`;
  const fr = box.querySelector('iframe');
  if (fr) fr.src = src; else box.innerHTML = `<iframe loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${src}" title="Map of ${esc(c.city)}"></iframe><div class="ring"></div><div class="ringlabel"></div>`;
  const ring = box.querySelector('.ring');
  ring.style.width = ring.style.height = (px * 2) + 'px';
  box.querySelector('.ringlabel').textContent = `${mapRadius} km around ${c.city}`;
  const at = q => `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${c.lat},${c.lng},${z}z`;
  $('#mapbtns').innerHTML = `
    <a class="btn ink" style="grid-column:1/-1" target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&map_action=map&center=${c.lat},${c.lng}&zoom=${z}">${I.pin} Open this ${mapRadius} km area</a>
    <a class="btn" target="_blank" rel="noopener" href="${at('hotels')}">🛏 Hotels</a>
    <a class="btn" target="_blank" rel="noopener" href="${at('restaurants')}">🍽 Restaurants</a>
    <a class="btn" target="_blank" rel="noopener" href="${at('things to do')}">📍 Things to do</a>
    <a class="btn" target="_blank" rel="noopener" href="${at('cafes')}">☕ Cafés</a>`;
  box.dataset.c = c.i;
}
function closeSheet() { $('#sheet').classList.remove('open'); render(); }

/* ───────── SETTINGS ───────── */
function openSettings(push = true) {
  const sh = $('#sheet');
  const sw = (act, on, t, s) => `<div class="toggle" data-act="${act}"><div class="switch ${on ? 'on' : ''}"></div><div><b>${t}</b><div class="small">${s}</div></div></div>`;
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close">${I.back}</button><div class="sp"></div></div>
  <div class="wrap"><h1 class="title">Settings</h1>
    <div class="label">The two of you</div>
    <div class="card"><div class="small">South African passport</div><input class="txt" id="nc" value="${N('c')}">
      <div class="small" style="margin-top:12px">Syrian passport</div><input class="txt" id="nl" value="${N('l')}"></div>
    <div class="label">What we hold</div>
    <div class="card">
      ${sw('eid', S.eid, 'Count our Emirates ID', 'UAE residency opens Georgia, Jordan, Bahrain, Kuwait, Qatar and the Philippines to a Syrian passport.')}
      ${sw('keyVisa', S.keyVisa, `${N('l')} holds a valid US, UK or Schengen visa`, 'Opens much of the Balkans and Latin America. Conditions vary.')}
    </div>
    <div class="label">Look</div>
    <div class="chips">${chip(S.theme === 'auto', 'theme', 'auto', 'Match phone')}${chip(S.theme === 'light', 'theme', 'light', 'Light')}${chip(S.theme === 'dark', 'theme', 'dark', 'Dark')}</div>
    <div class="label">About the data</div>
    <div class="card small">Visa rules for ${C.length} countries, checked ${VISA_CHECKED}. Flight times are typical from DXB. Fares are typical return economy per person in AED, and real prices move a lot. "Direct" means Emirates, flydubai or the national carrier flew it nonstop in 2026. Weather windows are the usual best months. Everything is saved on this phone only.</div>
    <button class="btn block" data-act="reset" style="margin-top:8px">Reset filters</button>
  </div>`;
  sh.scrollTop = 0; sh.classList.add('open');
  if (push) history.pushState({s:1}, '', '#settings');
}

/* ───────── render & events ───────── */
const TABS = [['explore', 'Explore'], ['now', 'Now'], ['days', 'Days off'], ['plan', 'Plan'], ['saved', 'Saved']];
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
function render() {
  applyTheme();
  const view = {explore:viewExplore, now:viewNow, days:viewDays, plan:viewPlan, saved:viewSaved}[S.tab] || viewExplore;
  $('#app').innerHTML = view();
  const sort = $('#sort'); if (sort) sort.value = S.f.sort;
  document.querySelectorAll('#app .chips').forEach(row => { const on = row.querySelector('.chip.on'); if (on && on.offsetLeft + on.offsetWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - 18; });
  const nf = Object.keys(S.favs).length;
  $('#tabs').innerHTML = TABS.map(([id, t]) => `<button class="${S.tab === id ? 'on' : ''}" data-act="tab" data-v="${id}">${I[id]}${id === 'saved' && nf ? `<span class="badge">${nf}</span>` : ''}${t}</button>`).join('');
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1800); }
async function share(title, text, url) {
  try { if (navigator.share) { await navigator.share({title, text, url}); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(text + (url ? '\n' + url : '')); toast('Copied'); } catch (e) {}
}

document.addEventListener('click', e => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.stopPropagation();
    const c = byIdx(fav.dataset.fav);
    if (S.favs[c.name]) { delete S.favs[c.name]; toast('Removed from our list'); } else { S.favs[c.name] = Date.now(); toast('Saved to our list'); }
    save();
    if ($('#sheet').classList.contains('open')) { fav.classList.toggle('on', isFav(c)); fav.innerHTML = isFav(c) ? I.heart : I.heartO; }
    render(); return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) { const o = e.target.closest('[data-open]'); if (o) openCountry(o.dataset.open); return; }
  const v = el.dataset.v, f = S.f;
  switch (el.dataset.act) {
    case 'tab': S.tab = v; window.scrollTo(0, 0); break;
    case 'vwho': f.vwho = v; break;
    case 'vtype': f.vtype = f.vtype === v ? 'any' : v; break;
    case 'easy': f.easy = v; break;
    case 'fly': f.fly = v; break;
    case 'direct': f.direct = !f.direct; break;
    case 'region': f.region = v; break;
    case 'fmonth': f.month = +v; break;
    case 'clear': S.f = Object.assign(structuredClone(DEF.f), {vwho:f.vwho, sort:f.sort}); break;
    case 'nmonth': S.now.month = +v; break;
    case 'easyOnly': S.now.easyOnly = !S.now.easyOnly; break;
    case 'surprise': {
      const m = +v; const pool = C.filter(c => season(c, m) === 'good' && easyFor(c) === 'both' && !/travel advice|not visitable|off limits/i.test(c.note));
      if (pool.length) openCountry(pool[Math.floor(Math.random() * pool.length)].i); return;
    }
    case 'kind': S.plan.kind = v; break;
    case 'pmonth': S.plan.month = +v; break;
    case 'pwho': S.plan.who = v; break;
    case 'budget': S.plan.budget = +v; break;
    case 'embassy': S.plan.embassy = !S.plan.embassy; break;
    case 'pick': { if (S.leave.picks[v] !== undefined) delete S.leave.picks[v]; else { Object.keys(S.leave.picks).filter(k => k.startsWith(el.dataset.h + '|')).forEach(k => delete S.leave.picks[k]); S.leave.picks[v] = +el.dataset.n; } break; }
    case 'whereto': { const [days, m] = v.split('|').map(Number); S.plan.kind = kindFor(days); S.plan.month = m; S.tab = 'plan'; window.scrollTo(0, 0); break; }
    case 'sharelist': {
      const favs = C.filter(isFav);
      share('Our travel list', 'Our travel list:\n' + favs.map(c => `${flagOf(c.iso)} ${c.name}: best ${monthsText(c.best)}, ~${c.hours}h from Dubai`).join('\n')); return;
    }
    case 'sharec': { const c = byIdx(v); share(c.name, `${flagOf(c.iso)} ${c.name}: ~${c.hours}h from Dubai${c.direct ? ' direct' : ''}, best ${monthsText(c.best)}. ${verdict(c).replace('✅ ', '')}`, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}`); return; }
    case 'radius': { mapRadius = +v; document.querySelectorAll('#radseg button').forEach(b => b.classList.toggle('on', +b.dataset.v === mapRadius)); const c = byIdx($('#mapbox').dataset.c); drawMap(c); return; }
    case 'close': history.back(); return;
    case 'settings': openSettings(); return;
    case 'eid': S.eid = !S.eid; save(); el.querySelector('.switch').classList.toggle('on', S.eid); render(); return;
    case 'keyVisa': S.keyVisa = !S.keyVisa; save(); el.querySelector('.switch').classList.toggle('on', S.keyVisa); render(); return;
    case 'theme': S.theme = v; save(); applyTheme(); openSettings(false); return;
    case 'reset': S.f = structuredClone(DEF.f); S.now = structuredClone(DEF.now); S.plan = structuredClone(DEF.plan); save(); toast('Filters reset'); return;
  }
  save(); render();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter') { const o = e.target.closest && e.target.closest('[data-open]'); if (o) openCountry(o.dataset.open); } });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { S.f.q = t.value; save(); const pos = t.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  else if (t.id === 'cnote') { const k = t.dataset.c; if (t.value.trim()) S.notes[k] = t.value; else delete S.notes[k]; save(); }
  else if (t.id === 'nc' || t.id === 'nl') { S.names[t.id === 'nc' ? 'c' : 'l'] = t.value.trim() || DEF.names[t.id === 'nc' ? 'c' : 'l']; save(); render(); }
  else if (t.id === 'allow') { S.leave.allowance = Math.max(0, +t.value || 0); save(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'sort') { S.f.sort = e.target.value; save(); render(); }
  if (e.target.id === 'allow') render();
});
addEventListener('popstate', () => { if ($('#sheet').classList.contains('open')) closeSheet(); });
addEventListener('resize', () => { const box = $('#mapbox'); if (box && box.dataset.c) drawMap(byIdx(box.dataset.c)); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

render();
if (location.hash && location.hash !== '#settings') {
  const n = decodeURIComponent(location.hash.slice(1)); const c = C.find(x => x.name === n);
  if (c) { history.replaceState(null, '', location.pathname); openCountry(c.i); }
}
