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
const APP_VERSION = 15;
const DEF = {
  names:{c:'Corrie', l:'Layla'}, eid:true, keyVisa:false, theme:'auto', me:'',
  favs:{}, notes:{}, leave:{allowance:30, picks:{}},
  tab:'explore',
  f:{q:'', easy:'any', vwho:'both', vtypes:[], flys:[], regions:[], months:[], direct:false, sort:'az'},
  now:{month:CUR_M, easyOnly:true},
  plan:{kind:'week', month:CUR_M, who:'both', budget:0, embassy:false}
};
let S;
try { S = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}')); }
catch (e) { S = structuredClone(DEF); }
for (const k of ['f','now','plan','leave','names']) S[k] = Object.assign(structuredClone(DEF[k]), S[k] || {});
/* Shared between the two phones: every entry carries its own time, so the newest
   change wins per country, per note and per leave plan, not per whole list. */
if (!S.sh) {
  const t0 = Date.now();
  S.sh = {
    favs:Object.fromEntries(Object.entries(S.favs || {}).map(([k, v]) => [k, {on:true, t:+v || t0}])),
    notes:Object.fromEntries(Object.entries(S.notes || {}).map(([k, v]) => [k, {text:v, t:t0}])),
    picks:Object.fromEntries(Object.entries(S.leave.picks || {}).map(([k, v]) => [k, {on:true, n:v, t:t0}])),
    cfg:{names:S.names, eid:S.eid, keyVisa:S.keyVisa, allowance:S.leave.allowance, t:0}
  };
}
for (const k of ['favs','notes','names','eid','keyVisa','leave']) delete S[k];
for (const k of ['favs','notes','picks','mems','trips']) S.sh[k] = S.sh[k] || {};
S.sh.cfg = Object.assign({names:{c:'Corrie', l:'Layla'}, eid:true, keyVisa:false, allowance:30, t:0}, S.sh.cfg || {});
S.sync = Object.assign({url:'', room:'', on:false}, S.sync || {});
const SH = () => S.sh;
const cfg = () => S.sh.cfg;
const touchCfg = () => { cfg().t = Date.now(); };
if (!S.f.v2) { S.f.vwho = 'both'; S.f.v2 = 1; }
/* Visa type, flight time, region and month are multi-select now: carry over a single old choice. */
{ const f = S.f;
  if ('vtype' in f) { if (f.vtype !== 'any') f.vtypes = [f.vtype]; delete f.vtype; }
  if ('fly' in f) { if (f.fly !== 'any') f.flys = [f.fly]; delete f.fly; }
  if ('region' in f) { if (f.region !== 'All') f.regions = [f.region]; delete f.region; }
  if ('month' in f) { if (f.month) f.months = [f.month]; delete f.month; }
  for (const k of ['vtypes','flys','regions','months']) if (!Array.isArray(f[k])) f[k] = []; }
const toggleIn = (arr, v) => { const i = arr.indexOf(v); i < 0 ? arr.push(v) : arr.splice(i, 1); };
const save = (push = true) => { localStorage.setItem(KEY, JSON.stringify(S)); if (push) Sync.push(); };
const N = who => esc((cfg().names || {})[who] || (who === 'c' ? 'Corrie' : 'Layla'));
const noteOf = name => (SH().notes[name] && SH().notes[name].text) || '';
const byLine = e => e && e.by ? ` · ♥ ${N(e.by)}` : '';
const picksOn = () => Object.entries(SH().picks).filter(([, p]) => p.on);

/* What each of you actually faces, after the Emirates ID and any US/UK/Schengen visa she holds. */
function visa(c, who) {
  const base = c.v[who]; let eff = base, via = null, maybe = null;
  if (who === 'l') {
    const r = RESIDENCY[c.name];
    if (r && cfg().eid && r.SY && RANK[r.SY] < RANK[eff]) { if (r.sure) { eff = r.SY; via = 'eid'; } else maybe = r.SY; }
    const k = KEY_VISA[c.name];
    if (cfg().keyVisa && k && RANK[k] < RANK[eff]) { eff = k; via = 'key'; }
  }
  return {base, eff, via, maybe};
}
/* Travelling together, the trip is only as easy as the harder of the two passports. */
function together(c) {
  const a = visa(c, 'c').eff, b = visa(c, 'l').eff, code = RANK[a] >= RANK[b] ? a : b;
  const hold = code === 'free' ? null : RANK[a] === RANK[b] ? 'both' : RANK[a] > RANK[b] ? 'c' : 'l';
  return {code, hold, c:a, l:b};
}
const eff = (c, who) => who === 'both' ? together(c).code : visa(c, who).eff;
const LEAD = {free:'Nothing to arrange', voa:'Sorted on landing', evisa:'Apply online about 2 weeks before', eta:'Apply online a few days before', req:'Apply about 6–8 weeks before', unk:'Check before booking'};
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
  mems:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
  dice:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/></svg>'
};

/* ───────── shared bits ───────── */
const chip = (on, act, val, text, extra = '') => `<button class="chip ${on ? 'on' : ''} ${extra}" data-act="${act}" data-v="${esc(val)}">${text}</button>`;
const pill = (code, who) => `<span class="pill v-${code}">${who ? `<span class="who">${who}</span>` : ''}${VSHORT[code]}</span>`;
const mini = (c, who) => { const v = eff(c, who); return `<b style="color:var(--${grp(v)})">${N(who)[0]}</b> ${v === 'free' ? '✓' : VSHORT[v]}`; };
const pillT = c => { const t = together(c); return `<span class="pill big v-${t.code}">${t.code === 'free' ? 'No visa for us' : VSHORT[t.code]}</span>`; };
const isFav = c => !!(SH().favs[c.name] && SH().favs[c.name].on);

function row(c, opts = {}) {
  const m = opts.month || CUR_M;
  const s = season(c, m);
  const meta = [`${c.hours}h${c.direct ? ' direct' : ''}`, opts.metaExtra || `best ${monthsText(c.best)}`, `from ${aed(c.lo)}`];
  return `<div class="row" data-open="${c.i}" role="button" tabindex="0">
    <div class="flag">${flagOf(c.iso)}</div>
    <div class="rmain"><div class="rname">${esc(c.name)}${s === 'good' ? '<span class="season" title="Good weather this month"></span>' : ''}</div>
      <div class="rmeta">${meta.join(' · ')}</div></div>
    <div class="rvis">${pillT(c)}<span class="mini">${mini(c, 'c')} · ${mini(c, 'l')}</span></div>
    <button class="heart ${isFav(c) ? 'on' : ''}" data-fav="${c.i}" aria-label="Favourite">${isFav(c) ? I.heart : I.heartO}</button>
  </div>`;
}
const list = arr => arr.length ? `<div class="list">${arr.join('')}</div>` : `<div class="card empty">Nothing matches. Loosen a filter.</div>`;

function header(kicker, title, sub) {
  return `<header class="top wrap"><div class="toprow"><div class="brand">${I.plane.replace('<svg', '<svg width="16" height="16"')} AWAY</div><div class="sp"></div>
    ${S.sync.on ? `<span class="dot" id="syncdot" data-s="${Sync.status}" title="${Sync.words()}"></span>` : ''}<button class="iconbtn" data-act="settings" aria-label="Settings">${I.gear}</button></div>
    <h1 class="title">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</header>`;
}

/* ───────── EXPLORE ───────── */
function filtered(skipType) {
  const f = S.f, q = f.q.trim().toLowerCase();
  return C.filter(c => {
    if (q && !(c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) || c.region.toLowerCase().includes(q))) return false;
    if (f.regions.length && !f.regions.includes(c.region)) return false;
    if (f.flys.length && !f.flys.includes(flyBucket(c.hours).id)) return false;
    if (f.direct && !c.direct) return false;
    if (f.months.length && !f.months.some(m => season(c, m) === 'good')) return false;
    if (f.easy !== 'any' && !okFor(c, f.easy)) return false;
    if (!skipType && f.vtypes.length && !f.vtypes.includes(grp(eff(c, f.vwho)))) return false;
    return true;
  });
}
function sorted(arr) {
  const s = S.f.sort;
  const by = {
    az:(a, b) => a.name.localeCompare(b.name),
    fly:(a, b) => a.hours - b.hours,
    price:(a, b) => a.lo - b.lo,
    easy:(a, b) => RANK[eff(a, 'both')] - RANK[eff(b, 'both')] || (RANK[eff(a, 'l')] + RANK[eff(a, 'c')]) - (RANK[eff(b, 'l')] + RANK[eff(b, 'c')]) || a.hours - b.hours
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
    ${S.sync.on && !S.me ? `<div class="card"><b>Which of you is this phone?</b><div class="small" style="margin:2px 0 10px">So the other phone can see who saved what.</div><div class="chips">${chip(false, 'me', 'c', N('c'))}${chip(false, 'me', 'l', N('l'))}</div></div>` : ''}
    <label class="search">${I.search}<input id="q" type="search" placeholder="Search a country or city" value="${esc(f.q)}" autocomplete="off"></label>

    <div class="label">Visas for</div>
    <div class="chips">${chip(f.vwho === 'both', 'vwho', 'both', '👫 Together')}${chip(f.vwho === 'l', 'vwho', 'l', `${N('l')} · Syrian`)}${chip(f.vwho === 'c', 'vwho', 'c', `${N('c')} · South African`)}</div>
    ${f.vwho === 'both' ? `<p class="small" style="margin:6px 0 0">Going together, each trip counts as the harder of your two visas.</p>` : ''}
    <div class="stats">${VGROUPS.map(([k, t]) => `<button class="stat ${f.vtypes.includes(k) ? 'on' : ''}" style="--c:var(--${k})" data-act="vtype" data-v="${k}"><b>${counts[k]}</b><span>${t}</span></button>`).join('')}</div>
    <p class="small" style="margin:6px 0 0">Tap more than one visa type, flight time, region or month to see them together.</p>

    <div class="label">Easy for</div>
    <div class="chips">${chip(f.easy === 'any', 'easy', 'any', 'Anyone')}${chip(f.easy === 'both', 'easy', 'both', 'Both of us')}${chip(f.easy === 'l', 'easy', 'l', `${N('l')}`)}${chip(f.easy === 'c', 'easy', 'c', `${N('c')}`)}</div>

    <div class="label">Flight from Dubai</div>
    <div class="chips">${chip(!f.flys.length, 'fly', 'any', 'Any')}${FLY.map(x => chip(f.flys.includes(x.id), 'fly', x.id, x.label, '')).join('')}${chip(f.direct, 'direct', '1', 'Direct only')}</div>

    <div class="label">Region</div>
    <div class="chips">${chip(!f.regions.length, 'region', 'All', 'All')}${REGIONS.map(r => chip(f.regions.includes(r), 'region', r, r)).join('')}</div>

    <div class="label">Good weather in</div>
    <div class="chips">${chip(!f.months.length, 'fmonth', 0, 'Any month')}${MONS.map((m, i) => chip(f.months.includes(i + 1), 'fmonth', i + 1, m + (i + 1 === CUR_M ? ' · now' : ''))).join('')}</div>

    <div class="toolbar"><span>${res.length} ${res.length === 1 ? 'country' : 'countries'}</span><span class="sp"></span>
      ${hasFilters() ? `<button class="chip" data-act="clear">Clear</button>` : ''}
      <select class="sel" id="sort"><option value="az">A–Z</option><option value="fly">Shortest flight</option><option value="price">Cheapest</option><option value="easy">Easiest visas</option></select></div>
    ${list(res.map(c => row(c, {month:bestOf(c, f.months)})))}
    <p class="small">Green dot: good weather this month. Pills: <b>${N('c')[0]}</b> ${N('c')}, <b>${N('l')[0]}</b> ${N('l')}. Visa rules last checked ${VISA_CHECKED}. Always confirm with the embassy or airline before booking.</p>
  </main>`;
}
const hasFilters = () => { const f = S.f; return f.q || f.easy !== DEF.f.easy || f.vtypes.length || f.flys.length || f.regions.length || f.months.length || f.direct; };
/* the month a row's weather dot shows: this month if picked, else the first picked month that's good there */
const bestOf = (c, ms) => !ms.length ? CUR_M : ms.includes(CUR_M) ? CUR_M : (ms.slice().sort((a, b) => a - b).find(m => season(c, m) === 'good') || ms[0]);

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
  const used = picksOn().reduce((s, [, p]) => s + p.n, 0);
  const left = cfg().allowance - used;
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
        const on = !!(SH().picks[o.key] && SH().picks[o.key].on);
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
      <div style="flex:1"><b>Annual leave</b><div class="small">${used} planned · ${left} left of ${cfg().allowance}</div></div>
      <input class="txt" id="allow" type="number" min="0" max="60" value="${cfg().allowance}" style="width:80px;text-align:center">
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
  const favs = C.filter(isFav).sort((a, b) => SH().favs[b.name].t - SH().favs[a.name].t);
  const goodNow = favs.filter(c => season(c, CUR_M) === 'good');
  return header('', `Our <em>list</em>`, favs.length ? `${favs.length} saved · ${goodNow.length} good this month` : 'Tap the heart on any country to keep it here.') + `<main class="wrap">
    ${favs.length ? `
      ${goodNow.length ? `<div class="hero ink"><h2>Good right now from our list</h2><p>${goodNow.map(c => flagOf(c.iso) + ' ' + esc(c.name)).join(' · ')}</p></div>` : ''}
      ${list(favs.map(c => row(c, {metaExtra:`best ${monthsText(c.best)}${noteOf(c.name) ? ' · 📝' : ''}${byLine(SH().favs[c.name])}`})))}
      <div class="btns"><button class="btn" data-act="sharelist">${I.share} Share our list</button><button class="btn" data-act="tab" data-v="explore">Add more</button></div>`
    : `<div class="card empty">${I.heartO.replace('<svg', '<svg width="40" height="40"')}<p>Nothing saved yet.</p><button class="btn primary" data-act="tab" data-v="explore">Find somewhere</button></div>`}
  </main>`;
}


/* ───────── MEMORIES ─────────
   The places we actually went: where we slept, ate, drank and wandered,
   rated in flames. 🔥 good · 🔥🔥 loved it · 🔥🔥🔥 on fire, go back. */
const MKINDS = [
  ['stay', '🛏', 'Stay'], ['eat', '🍽', 'Eat'], ['drink', '🍸', 'Drink'], ['coffee', '☕', 'Coffee'],
  ['see', '🏛', 'See'], ['do', '🧗', 'Do'], ['beach', '🏖', 'Beach'], ['shop', '🛍', 'Shop']
];
const MK = Object.fromEntries(MKINDS.map(([id, ic, t]) => [id, {ic, t}]));
const FLAME_WORDS = ['Not rated', 'Good', 'Loved it', 'On fire. Go back'];
const flamesText = r => '🔥'.repeat(r || 0);
const FLAME = '<svg viewBox="0 0 24 24"><path d="M12 2.5c.6 3-1.2 4.6-2.6 6.2C8 10.3 6.5 12 6.5 14.7A5.5 5.5 0 0012 20.5a5.5 5.5 0 005.5-5.8c0-2.4-1.2-4-2.2-5-.2 1.4-.9 2.4-1.9 2.9.6-3.6-.2-7.4-1.4-10.1z"/><path class="core" d="M12 20.5a2.6 2.6 0 01-2.6-2.7c0-1.6 1.3-2.6 2-3.8.2.9.8 1.5 1.5 1.8.4-.6.5-1.3.4-2 1 .9 1.3 2.2 1.3 3.2a2.6 2.6 0 01-2.6 3.5z"/></svg>';
function flames(r, id, size = '') {
  return `<span class="flames ${size}" role="radiogroup" aria-label="Rating">${[1, 2, 3].map(n =>
    `<button class="fl ${n <= (r || 0) ? 'lit' : ''}" ${id ? `data-act="rate" data-id="${id}" data-v="${n}"` : `data-act="frate" data-v="${n}"`} aria-label="${FLAME_WORDS[n]}">${FLAME}</button>`).join('')}</span>`;
}
const mems = () => Object.entries(SH().mems).filter(([, m]) => m && !m.deleted).map(([id, m]) => ({id, ...m}));
const memsIn = name => mems().filter(m => m.country === name).sort((a, b) => (b.r || 0) - (a.r || 0) || (b.d || '').localeCompare(a.d || ''));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function memMap(m) {
  const c = C.find(x => x.name === m.country);
  return m.lat ? `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.name + ', ' + (c ? c.city + ', ' : '') + m.country)}`;
}
function memRow(m, showCountry) {
  const k = MK[m.k] || MK.see, c = C.find(x => x.name === m.country);
  const meta = [showCountry && c ? flagOf(c.iso) + ' ' + esc(m.country) : '', k.t, m.d ? fmtDay(m.d) : '', m.by ? 'by ' + N(m.by) : ''].filter(Boolean).join(' · ');
  return `<div class="row mem" data-act="editmem" data-v="${m.id}" role="button" tabindex="0">
    <div class="mic">${k.ic}</div>
    <div class="rmain"><div class="rname">${esc(m.name)}</div><div class="rmeta">${meta}</div>${m.note ? `<div class="mnote">${esc(m.note)}</div>` : ''}</div>
    <div class="mside">${flames(m.r, m.id)}<a class="maplink" href="${memMap(m)}" target="_blank" rel="noopener" aria-label="Map">${I.pin}</a></div>
  </div>`;
}
const fmtDay = s => { const d = D(s); return `${d.getDate()} ${MONS[d.getMonth()]} ${d.getFullYear()}`; };
/* ───────── BEEN THERE ─────────
   A country holds every visit. Each visit is a trip with dates; memories fall
   into the trip whose dates they sit inside. Memories outside any trip we
   added are grouped by date, a new trip starting after a gap of 10+ days. */
const BEEN_TOTAL = 195;
/* A trip is a country and a month: "Bali, Mar 2026". Memories land in the
   trip for the month they are dated. */
const ymOf = t => t.ym || (t.from || '').slice(0, 7);
const tripList = () => Object.entries(SH().trips).filter(([, t]) => t && !t.deleted && ymOf(t)).map(([id, t]) => ({id, ...t, ym:ymOf(t)}));
function tripsIn(country) {
  const by = {};
  tripList().filter(t => t.country === country).forEach(t => { by[t.ym] = by[t.ym] || {id:t.ym, ym:t.ym, country, mems:[], added:[]}; by[t.ym].added.push(t.id); });
  const undated = [];
  for (const m of memsIn(country)) {
    if (!m.d) { undated.push(m); continue; }
    const ym = m.d.slice(0, 7); (by[ym] = by[ym] || {id:ym, ym, country, mems:[], added:[]}).mems.push(m);
  }
  const all = Object.values(by).sort((x, y) => y.ym.localeCompare(x.ym));
  if (undated.length) { if (all.length === 1) all[0].mems.push(...undated); else all.push({id:'undated', ym:'', country, undated:true, mems:undated, added:[]}); }
  return all;
}
const tripLabel = t => t.undated ? 'Date not set' : fmtMonth(t.ym);
const tripShort = tripLabel;
function beenList() {
  const names = new Set([...mems().map(m => m.country), ...tripList().map(t => t.country)]);
  return [...names].map(name => {
    const c = C.find(x => x.name === name); if (!c) return null;
    const trips = tripsIn(name), ms = memsIn(name), dated = trips.filter(t => t.ym);
    return {name, c, trips, mems:ms, last:dated.length ? dated[0].ym : '', first:dated.length ? dated[dated.length - 1].ym : '',
      t:Math.max(0, ...ms.map(m => m.t || 0), ...trips.map(t => t.t || 0))};
  }).filter(Boolean).sort((x, y) => (y.last || '').localeCompare(x.last || '') || y.t - x.t);
}
const isBeen = name => memsIn(name).length > 0 || tripList().some(t => t.country === name);
let TRmap = null;
function viewMems() {
  const been = beenList(), all = mems();
  const fires = all.filter(m => m.r === 3).sort((a, b) => b.t - a.t);
  const nTrips = been.reduce((s, b) => s + b.trips.length, 0);
  const pct = Math.round(been.length / BEEN_TOTAL * 100);
  return header('', `Where we've <em>been</em>`, been.length ? `${been.length} ${been.length === 1 ? 'country' : 'countries'} · ${pct}% of the world · ${all.length} places remembered` : 'Every country we go to lands on this map. Add a trip, then the places we loved.') + `<main class="wrap">
    <div id="bemap" class="bemap"></div>
    ${been.length ? `<div class="stats">
      <div class="stat" style="--c:var(--accent)"><b>${been.length}</b><span>countries</span></div>
      <div class="stat" style="--c:var(--sea)"><b>${nTrips}</b><span>trips</span></div>
      <div class="stat" style="--c:var(--free)"><b>${all.length}</b><span>places</span></div>
      <div class="stat" style="--c:#F26A21"><b>${fires.length}</b><span>🔥🔥🔥</span></div></div>` : ''}
    <div class="btns" style="margin-top:12px"><button class="btn primary" data-act="newtrip">✈️ Add a trip</button><button class="btn ink" data-act="newmem">＋ Add a memory</button></div>
    <button class="btn block" data-act="nbnear" style="margin-top:8px">${I.pin} What's near us</button>
    ${fires.length ? `<div class="label">On fire 🔥🔥🔥</div><div class="chips">${fires.slice(0, 12).map(m => { const c = C.find(x => x.name === m.country); return `<button class="chip" data-act="editmem" data-v="${m.id}">${c ? flagOf(c.iso) : ''} ${esc(m.name)}</button>`; }).join('')}</div>` : ''}
    ${been.length ? `<div class="label">Countries · ${been.length}</div>` + list(been.map(b => {
      const kinds = MKINDS.filter(([id]) => b.mems.some(m => m.k === id)).map(([id, ic]) => `${ic}${b.mems.filter(m => m.k === id).length}`).join('  ');
      const best = b.mems.reduce((x, m) => (m.r || 0) > (x ? x.r || 0 : -1) ? m : x, null);
      const nt = b.trips.filter(t => !t.undated).length;
      return `<div class="row" data-act="trip" data-v="${esc(b.name)}" role="button" tabindex="0">
        <div class="flag">${flagOf(b.c.iso)}</div>
        <div class="rmain"><div class="rname">${esc(b.name)}${nt > 1 ? ` <span class="times">${nt}×</span>` : ''}</div>
          <div class="rmeta">${[b.last ? 'Last ' + fmtMonth(b.last) : '', `${nt} ${nt === 1 ? 'trip' : 'trips'}`, `${b.mems.length} ${b.mems.length === 1 ? 'memory' : 'memories'}`].filter(Boolean).join(' · ')}</div>
          ${kinds ? `<div class="kinds">${kinds}</div>` : ''}</div>
        ${best && best.r ? `<div class="small" style="flex:none;text-align:right">${flamesText(best.r)}<br>${esc(best.name.length > 14 ? best.name.slice(0, 13) + '…' : best.name)}</div>` : ''}
      </div>`; }))
      : `<div class="card empty"><div style="font-size:40px">🗺️</div><p>No pins yet.<br>Add a trip, then rate the places out of three flames:<br>🔥 Good · 🔥🔥 Loved it · 🔥🔥🔥 On fire, go back.</p></div>`}
  </main>`;
}
const fmtMonth = s => { const [y, m] = s.split('-'); return `${MONS[+m - 1]} ${y}`; };
const tripSub = t => [`${t.mems.length} ${t.mems.length === 1 ? 'memory' : 'memories'}`, ...t.mems.filter(m => m.k === 'stay').slice(0, 2).map(m => '🛏 ' + m.name)].join(' · ');
const pinIcon = b => { const nt = b.trips.filter(t => !t.undated).length;
  return L.divIcon({className:'', html:`<div class="bpin"><span>${flagOf(b.c.iso)}</span>${nt > 1 ? `<i>${nt}×</i>` : ''}</div>`, iconSize:[34, 34], iconAnchor:[17, 17]}); };
/* OpenStreetMap's own tiles: free, no key. Dark mode inverts them in CSS. */
function tiles(map) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    {maxZoom:19, attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
}
/* The Been there globe: NASA Blue Marble with clouds, turning slowly, a flag on
   every country we've been to and a gold arc home to Dubai. Built once and
   reused, so syncing or switching tabs doesn't restart it. */
let GLOBE = null, globeBox = null, globeLib = null;
const DXB = {lat:25.25, lng:55.36};
function loadGlobe() {
  if (window.Globe) return Promise.resolve();
  return globeLib = globeLib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = './vendor/globe/globe.gl.min.js'; s.onload = ok; s.onerror = () => { globeLib = null; no(); }; document.head.appendChild(s); });
}
const webgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } };
let starsURL = '';
function stars() {
  if (starsURL) return starsURL;
  const c = document.createElement('canvas'); c.width = 600; c.height = 600; const x = c.getContext('2d');
  for (let i = 0; i < 260; i++) { const r = Math.random() * 1.2 + .2; x.fillStyle = `rgba(255,255,255,${Math.random() * .7 + .2})`; x.beginPath(); x.arc(Math.random() * 600, Math.random() * 600, r, 0, 7); x.fill(); }
  return starsURL = c.toDataURL();
}
/* Countries on the globe are tappable: one we've been to opens our trips there,
   any other opens its page in Explore. Ours are tinted gold. */
let globeShapes = null, globeTap = '';
function countryByIso(iso) {
  const cands = C.filter(c => c.iso === iso); if (!cands.length) return null;
  const been = beenList().filter(b => b.c.iso === iso);
  return been.length ? {c:been[0].c, been:true} : {c:cands.find(c => !c.name.includes('—')) || cands[0], been:false};
}
function globeTint(g) {
  const isos = new Set(beenList().map(b => b.c.iso));
  g.polygonCapColor(f => f.properties.iso === globeTap ? 'rgba(255,255,255,0.55)' : isos.has(f.properties.iso) ? 'rgba(255,196,60,0.42)' : 'rgba(255,255,255,0.0)')
   .polygonStrokeColor(f => isos.has(f.properties.iso) ? 'rgba(255,214,102,0.95)' : 'rgba(255,255,255,0.18)')
   .polygonAltitude(f => isos.has(f.properties.iso) ? 0.009 : 0.004);
}
function globeData(g) {
  const been = beenList();
  if (globeShapes) globeTint(g);
  // places too small for a shape on the globe (Bahrain, Maldives, Malta...) get a tappable dot
  const shaped = new Set((globeShapes || []).map(f => f.properties.iso)), beenIso = new Set(been.map(b => b.c.iso)), seen = new Set();
  const dots = globeShapes ? C.filter(c => !shaped.has(c.iso) && !beenIso.has(c.iso) && c.iso !== 'AE' && !seen.has(c.iso) && seen.add(c.iso))
    .map(c => ({dot:true, c:countryByIso(c.iso).c})) : [];
  g.htmlElementsData([...dots, ...been]).ringsData(been)
   .arcsData(been.filter(b => b.c.iso !== 'AE').map(b => ({startLat:DXB.lat, startLng:DXB.lng, endLat:b.c.lat, endLng:b.c.lng})));
}
async function initBeenMap() {
  const el = $('#bemap'); if (!el) return;
  el.style.backgroundImage = `url(${stars()}), radial-gradient(circle at 50% 45%, #10224a 0%, #050a18 60%, #02040a 100%)`;
  if (GLOBE && globeBox) { el.appendChild(globeBox); globeData(GLOBE); GLOBE.width(el.clientWidth).height(el.clientHeight); GLOBE.resumeAnimation(); return; }
  if (!webgl()) { el.innerHTML = '<div class="gmsg">This phone can\'t draw the 3D globe.</div>'; return; }
  el.innerHTML = '<div class="gmsg">Spinning up the globe…</div>';
  try { await loadGlobe(); } catch (e) { el.innerHTML = '<div class="gmsg">The globe needs a connection the first time.</div>'; return; }
  const host = $('#bemap'); if (!host || S.tab !== 'mems') return;
  if (GLOBE) { initBeenMap(); return; }
  host.innerHTML = ''; globeBox = document.createElement('div'); host.appendChild(globeBox);
  const g = Globe({animateIn:true})(globeBox)
    .width(host.clientWidth).height(host.clientHeight).backgroundColor('rgba(0,0,0,0)')
    .globeImageUrl('./vendor/globe/earth.jpg').bumpImageUrl('./vendor/globe/bump.jpg')
    .showAtmosphere(true).atmosphereColor('#8fd3ff').atmosphereAltitude(0.18)
    .htmlLat(b => b.c.lat).htmlLng(b => b.c.lng).htmlAltitude(0.015)
    .htmlElement(b => {
      if (b.dot) {
        const d = document.createElement('div'); d.className = 'gdot'; d.title = b.c.name;
        d.innerHTML = `<span>${esc(b.c.name)}</span>`;
        d.addEventListener('click', e => { e.stopPropagation(); d.classList.add('on'); setTimeout(() => { d.classList.remove('on'); openCountry(b.c.i); }, 180); });
        return d;
      }
      const nt = b.trips.filter(t => !t.undated).length, d = document.createElement('div');
      d.className = 'gpin'; d.title = b.name;
      d.innerHTML = `<span>${flagOf(b.c.iso)}</span>${nt > 1 ? `<i>${nt}×</i>` : ''}`;
      d.style.pointerEvents = 'auto';
      d.addEventListener('click', e => { e.stopPropagation(); openTrip(b.name); });
      return d;
    })
    .htmlElementVisibilityModifier((d, on) => { d.style.opacity = on ? 1 : 0; d.style.pointerEvents = on ? 'auto' : 'none'; })
    .ringLat(b => b.c.lat).ringLng(b => b.c.lng).ringColor(() => t => `rgba(255,200,70,${1 - t})`)
    .ringMaxRadius(2.6).ringPropagationSpeed(1.4).ringRepeatPeriod(1800)
    .arcColor(() => ['rgba(255,214,102,0.95)', 'rgba(255,120,60,0.95)']).arcStroke(0.45)
    .arcDashLength(0.35).arcDashGap(0.15).arcDashInitialGap(() => Math.random()).arcDashAnimateTime(3000).arcAltitudeAutoScale(0.35)
    .pointsData([DXB]).pointLat('lat').pointLng('lng').pointColor(() => '#FF6B3D').pointAltitude(0.015).pointRadius(0.45);
  g.polygonSideColor(() => 'rgba(0,0,0,0)').polygonsTransitionDuration(0)
   .polygonLabel(f => { const m = countryByIso(f.properties.iso); return m ? `<div class="glabel">${flagOf(m.c.iso)} ${esc(m.c.name)}${m.been ? ' · been' : ''}</div>` : ''; })
   .onPolygonClick(f => {
     const m = countryByIso(f.properties.iso);
     if (!m) { toast(f.properties.n === 'United Arab Emirates' ? 'Home 🏠' : f.properties.n); return; }
     globeTap = f.properties.iso; globeTint(g);
     setTimeout(() => { globeTap = ''; globeTint(g); if (m.been) openTrip(m.c.name); else openCountry(m.c.i); }, 180);
   });
  fetch('./vendor/globe/countries.json').then(r => r.json()).then(j => { globeShapes = j.features; g.polygonsData(globeShapes); globeData(g); }).catch(() => {});
  globeData(g);
  const ctl = g.controls(); ctl.autoRotate = true; ctl.autoRotateSpeed = 0.55; ctl.enablePan = false;
  ctl.minDistance = 130; ctl.maxDistance = 650; ctl.enableZoom = true; ctl.enableRotate = true; ctl.rotateSpeed = 0.6; ctl.zoomSpeed = 0.8;
  g.pointOfView({lat:24, lng:42, altitude:2.0});
  let resume;
  globeBox.addEventListener('pointerdown', () => { ctl.autoRotate = false; clearTimeout(resume); });
  globeBox.addEventListener('pointerup', () => { clearTimeout(resume); resume = setTimeout(() => { ctl.autoRotate = true; }, 5000); });
  GLOBE = g;
}

/* One country we've been to: every visit, every memory. Bar 1 picks the trip,
   bar 2 the kind of place. */
let TRIP = {name:'', k:'all', trip:'all'};
function tripHead(t) {
  const canDel = t.added.length && !t.mems.length;
  return `<div class="triphead"><div style="flex:1"><b>${esc(t.country.split(" — ").pop())}, ${tripLabel(t)}</b><div class="small">${esc(tripSub(t))}</div></div>
    ${canDel ? `<button class="chip" data-act="deltrip" data-v="${t.added.join(',')}" style="font-size:12px;padding:4px 10px">Remove</button>` : ''}</div>`;
}
function openTrip(name, push = true) {
  const c = C.find(x => x.name === name); if (!c) return;
  if (push) { rememberSheet(); if (TRIP.name !== name) TRIP = {name, k:'all', trip:'all'}; }
  const sh = $('#sheet'); sh.dataset.view = 'trip'; sh.dataset.trip = name;
  const trips = tripsIn(name);
  if (TRIP.trip !== 'all' && !trips.some(t => t.id === TRIP.trip)) TRIP.trip = 'all';
  const inTrip = TRIP.trip === 'all' ? memsIn(name) : trips.find(t => t.id === TRIP.trip).mems;
  const kinds = MKINDS.filter(([id]) => inTrip.some(m => m.k === id));
  if (TRIP.k !== 'all' && TRIP.k !== 'fire' && !inTrip.some(m => m.k === TRIP.k)) TRIP.k = 'all';
  const keep = m => TRIP.k === 'all' || (TRIP.k === 'fire' ? m.r === 3 : m.k === TRIP.k);
  const nt = trips.filter(t => !t.undated).length;
  const dated = trips.filter(t => t.ym);
  const body = (TRIP.trip === 'all' ? trips : trips.filter(t => t.id === TRIP.trip)).map(t => {
    const ms = t.mems.filter(keep);
    if (!ms.length && TRIP.k !== 'all') return '';
    return tripHead(t) + (ms.length ? list(ms.map(m => memRow(m, false))) : `<div class="card empty" style="padding:16px">No memories on this trip yet.</div>`);
  }).join('');
  if (TRmap) { TRmap.remove(); TRmap = null; }
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close" aria-label="Back">${I.back}</button><div class="sp"></div>
      <button class="chip" data-open="${c.i}">Country page</button></div>
    <div class="wrap">
      <div class="dhero"><div class="flag">${flagOf(c.iso)}</div><div><h2>${esc(name)}</h2>
        <div class="rmeta">${nt} ${nt === 1 ? 'trip' : 'trips'}${dated.length ? ` · ${dated.length > 1 ? 'first ' + fmtMonth(dated[dated.length - 1].ym) + ' · ' : ''}last ${fmtMonth(dated[0].ym)}` : ''}</div></div></div>
      <div class="kindbar">
        ${trips.length > 1 ? `<div class="barrow">${chip(TRIP.trip === 'all', 'tt', 'all', `All trips <span class="n">${nt}</span>`)}${trips.map(t => chip(TRIP.trip === t.id, 'tt', t.id, `✈️ ${tripShort(t)}`)).join('')}</div>` : ''}
        <div class="barrow">${chip(TRIP.k === 'all', 'tk', 'all', `All <span class="n">${inTrip.length}</span>`)}${inTrip.some(m => m.r === 3) ? chip(TRIP.k === 'fire', 'tk', 'fire', `🔥🔥🔥 <span class="n">${inTrip.filter(m => m.r === 3).length}</span>`) : ''}${kinds.map(([id, ic, t]) => chip(TRIP.k === id, 'tk', id, `${ic} ${t} <span class="n">${inTrip.filter(m => m.k === id).length}</span>`)).join('')}</div>
      </div>
      ${inTrip.some(m => m.lat) ? `<div id="trmap" class="trmap"></div>` : ''}
      ${body || `<div class="card empty">Nothing here yet.</div>`}
      <div class="btns mt"><button class="btn primary" data-act="newmem" data-v="${esc(name)}">＋ Add a memory</button><button class="btn ink" data-act="newtrip" data-v="${esc(name)}">✈️ Add a trip</button></div>
      <button class="btn block" data-act="nbopen" data-v="5" data-c="${c.i}" style="margin-top:8px">${I.pin} What's around ${esc(c.city)}</button>
    </div>`;
  sh.classList.add('open');
  if (push) { sh.scrollTop = 0; history.pushState({t:1}, '', '#been'); }
  if ($('#trmap') && typeof L !== 'undefined') {
    TRmap = L.map('trmap', {zoomControl:false}).setView([c.lat, c.lng], 11); tiles(TRmap);
    const pts = inTrip.filter(m => m.lat && keep(m));
    pts.forEach(m => L.marker([m.lat, m.lng], {icon:L.divIcon({className:'', html:`<div class="mpin">${(MK[m.k] || MK.see).ic}</div>`, iconSize:[30, 30], iconAnchor:[15, 15]})})
      .bindTooltip(`${esc(m.name)} ${flamesText(m.r)}`, {direction:'top', offset:[0, -12]}).on('click', () => openMemForm(m.id)).addTo(TRmap));
    if (pts.length) TRmap.fitBounds(L.latLngBounds(pts.map(m => [m.lat, m.lng])).pad(0.3), {maxZoom:15});
    setTimeout(() => TRmap && TRmap.invalidateSize(), 320);
  }
}

/* Add a trip: just the country and the month. */
let tripDraft = null;
function openTripForm(id, country, push = true) {
  if (push) rememberSheet();
  const now = today();
  tripDraft = {country:country || '', m:now.getMonth() + 1, y:now.getFullYear()};
  const sh = $('#sheet'); sh.dataset.view = 'tripform';
  const d = tripDraft, years = []; for (let y = now.getFullYear() + 1; y >= now.getFullYear() - 40; y--) years.push(y);
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close" aria-label="Back">${I.back}</button><div class="sp"></div></div>
  <div class="wrap"><h1 class="title">Add a <em>trip</em></h1>
    <div class="label">Where</div>
    <select class="txt" id="t-country"><option value="">Choose a country…</option>${C.map(c => `<option ${c.name === d.country ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="label">When</div>
    <div class="btns"><select class="txt" id="t-month">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === d.m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <select class="txt" id="t-year">${years.map(y => `<option ${y === d.y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <button class="btn primary block mt" data-act="savetrip">Save trip</button>
    <p class="small">Memories dated in that month are filed under the trip automatically.</p>
  </div>`;
  sh.scrollTop = 0; sh.classList.add('open');
  if (push) history.pushState({tf:1}, '', '#trip');
}
let memDraft = null;
function openMemForm(id, country, push = true, prefill = null) {
  const m = id ? SH().mems[id] : null;
  if (push) rememberSheet();
  memDraft = m ? {...m, id} : Object.assign({id:null, country:country || S.lastMemCountry || '', k:'eat', name:'', r:0, note:'', d:ymd(today()), lat:null, lng:null}, prefill || {});
  const sh = $('#sheet'); sh.dataset.view = 'memform';
  paintMemForm();
  sh.scrollTop = 0; sh.classList.add('open');
  if (push) history.pushState({m:1}, '', '#memory');
  if (!memDraft.id) setTimeout(() => $('#m-name') && $('#m-name').focus(), 300);
}
function paintMemForm() {
  const m = memDraft;
  $('#sheet').innerHTML = `<div class="bar"><button class="iconbtn" data-act="close" aria-label="Back">${I.back}</button><div class="sp"></div>
    ${m.id ? `<button class="chip" data-act="delmem">Delete</button>` : ''}</div>
  <div class="wrap"><h1 class="title">${m.id ? 'Edit' : 'Add a'} <em>${m.id ? 'memory' : 'place'}</em></h1>
    <div class="label">What kind</div>
    <div class="chips">${MKINDS.map(([id, ic, t]) => chip(m.k === id, 'fk', id, ic + ' ' + t)).join('')}</div>
    <div class="label">Name</div>
    <input class="txt" id="m-name" value="${esc(m.name)}" placeholder="e.g. Pera Palace, Karaköy Lokantası">
    <div class="label">How good?</div>
    <div class="card" style="text-align:center;margin-top:0">${flames(m.r, null, 'big')}<div class="small" style="margin-top:6px"><b>${FLAME_WORDS[m.r || 0]}</b></div></div>
    <div class="label">Country</div>
    <select class="txt" id="m-country"><option value="">Choose…</option>${C.map(c => `<option ${c.name === m.country ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <div class="label">Where exactly</div>
    <button class="btn block" data-act="here">${I.pin} ${m.lat ? `Pinned at ${m.lat.toFixed(4)}, ${m.lng.toFixed(4)} · tap to re-pin` : 'Pin where we are now'}</button>
    <div class="label">When</div>
    <input class="txt" id="m-date" type="date" value="${esc(m.d || '')}">
    <div class="small" id="m-trip" style="margin-top:6px">${memTripHint(m)}</div>
    <div class="label">Note</div>
    <textarea class="notes" id="m-note" placeholder="What to order, which room, who to ask for…">${esc(m.note || '')}</textarea>
    <button class="btn primary block mt" data-act="savemem">Save</button>
  </div>`;
}
function memTripHint(m) {
  if (!m.country || !m.d) return '';
  return `✈️ Filed under ${esc(m.country)}, ${fmtMonth(m.d.slice(0, 7))}`;
}
function nearestCountry(lat, lng) {
  let best = null, bd = 1e9;
  for (const c of C) { const d = (c.lat - lat) ** 2 + ((c.lng - lng) * Math.cos(lat * Math.PI / 180)) ** 2; if (d < bd) { bd = d; best = c; } }
  return best;
}
function readMemForm() {
  if (!memDraft || !$('#m-name')) return;
  memDraft.name = $('#m-name').value; memDraft.country = $('#m-country').value; memDraft.d = $('#m-date').value; memDraft.note = $('#m-note').value;
}
/* Sheets open on top of each other (country → what's nearby → add a memory); the
   back button walks back down the stack instead of closing everything. */
const sheetStack = [];
function rememberSheet() {
  const sh = $('#sheet'); if (!sh.classList.contains('open')) return;
  const v = sh.dataset.view, y = sh.scrollTop, c = sh.dataset.c;
  const back = v === 'country' ? () => openCountry(c, false) : v === 'nearby' ? () => openNearby(null, false) : v === 'trip' ? (n => () => openTrip(n, false))(sh.dataset.trip) :  v === 'settings' ? () => openSettings(false) : null;
  if (back) sheetStack.push(() => { back(); sh.scrollTop = y; });
}


/* ───────── WHAT'S NEARBY ─────────
   Every named bar, restaurant, café, hotel, sight, beach and park inside the
   circle, from OpenStreetMap through the free Overpass API. Map tiles by CARTO.
   Ratings and reviews are not in OpenStreetMap, so each place links to Google Maps. */
const NBCATS = [
  {id:'eat',    ic:'🍽', t:'Eat',    col:'#E4572E', memk:'eat',    f:['nwr["amenity"~"^(restaurant|fast_food|food_court)$"]']},
  {id:'drink',  ic:'🍸', t:'Drink',  col:'#8E44AD', memk:'drink',  f:['nwr["amenity"~"^(bar|pub|nightclub|biergarten)$"]']},
  {id:'coffee', ic:'☕', t:'Coffee', col:'#9A5B2E', memk:'coffee', f:['nwr["amenity"~"^(cafe|ice_cream)$"]']},
  {id:'stay',   ic:'🛏', t:'Stay',   col:'#1D7A8A', memk:'stay',   f:['nwr["tourism"~"^(hotel|hostel|guest_house|motel|apartment|resort)$"]']},
  {id:'see',    ic:'🏛', t:'See',    col:'#C98A12', memk:'see',    f:['nwr["tourism"~"^(attraction|museum|viewpoint|gallery|zoo|aquarium|theme_park)$"]', 'nwr["historic"~"^(castle|monument|ruins|archaeological_site|fort|palace|city_gate)$"]']},
  {id:'nature', ic:'🏖', t:'Beach & parks', col:'#2F8F5B', memk:'beach', f:['nwr["natural"="beach"]', 'nwr["leisure"~"^(park|garden|beach_resort|nature_reserve)$"]']},
  {id:'shop',   ic:'🛍', t:'Shop',   col:'#D6457A', memk:'shop',   f:['nwr["shop"~"^(mall|department_store)$"]', 'nwr["amenity"="marketplace"]']}
];
const NBC = Object.fromEntries(NBCATS.map(c => [c.id, c]));
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
let NB = null, NBmap = null, NBlayer = null, NBcircle = null, NBcentre = null;
const NBcache = new Map();

async function overpass(q) {
  let last;
  for (const url of OVERPASS) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 35000);
    try {
      const r = await fetch(url, {method:'POST', body:'data=' + encodeURIComponent(q), headers:{'Content-Type':'application/x-www-form-urlencoded'}, signal:ctl.signal});
      clearTimeout(tm);
      if (r.ok) return await r.json();
      last = new Error('HTTP ' + r.status);
    } catch (e) { clearTimeout(tm); last = e; }
  }
  throw last || new Error('No map server answered');
}
const around = () => `(around:${NB.r * 1000},${NB.lat.toFixed(5)},${NB.lng.toFixed(5)})`;
const nbKey = cat => `${NB.lat.toFixed(4)},${NB.lng.toFixed(4)},${NB.r},${cat}`;
function distM(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const fmtDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
const pretty = s => (s || '').split(';')[0].replace(/_/g, ' ').replace(/^\w/, ch => ch.toUpperCase());
function subOf(t, cat) {
  if (cat === 'eat' || cat === 'coffee') return t.cuisine ? pretty(t.cuisine) + (t.cuisine.includes(';') ? ' & more' : '') : pretty(t.amenity);
  if (cat === 'drink') return pretty(t.amenity) + (t.cuisine ? ' · ' + pretty(t.cuisine) : '');
  if (cat === 'stay') return pretty(t.tourism) + (t.stars ? ' · ' + '★'.repeat(Math.min(5, parseInt(t.stars) || 0)) : '');
  if (cat === 'see') return pretty(t.tourism || t.historic);
  if (cat === 'nature') return t.natural === 'beach' ? 'Beach' : pretty(t.leisure);
  return pretty(t.shop || t.amenity);
}
/* OpenStreetMap has no ratings, so "best known" leans on what mappers bothered to record:
   a Wikipedia page, hotel stars, a website, opening hours, a cuisine. */
function knownScore(t) {
  let s = Object.keys(t).length * 0.15;
  if (t.wikipedia || t.wikidata) s += 6;
  if (t.stars) s += parseInt(t.stars) || 0;
  if (t.website || t['contact:website']) s += 2;
  if (t.opening_hours) s += 1; if (t.cuisine) s += 0.5;
  if (t.brand || t['brand:wikidata']) s -= 3;
  return s;
}

function openNearby(opts, push = true) {
  if (opts) {
    if (push) rememberSheet();
    NB = {lat:opts.lat, lng:opts.lng, label:opts.label || '', country:opts.country || '', home:opts.home ?? null, r:opts.r || 5,
      cat:(NB && NB.cat) || 'eat', sort:(NB && NB.sort) || 'known', counts:null, sel:null, shown:60, err:''};
  }
  const sh = $('#sheet'); sh.dataset.view = 'nearby';
  if (NBmap) { NBmap.remove(); NBmap = null; }
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close" aria-label="Back">${I.back}</button><div class="sp"></div>
    <div class="seg" style="min-width:190px">${[3, 5, 10].map(r => `<button class="${NB.r === r ? 'on' : ''}" data-act="nbr" data-v="${r}">${r} km</button>`).join('')}</div></div>
    <div class="wrap">
      <h2 style="font-size:24px;font-weight:800">Within ${NB.r} km <span id="nblabel" class="small" style="font-family:var(--body);font-weight:500;display:block;font-size:14px"></span></h2>
      <div id="nbmap"></div>
      <div class="nbtools">
        <button class="chip" data-act="nbme">📍 Around me</button>
        ${NB.home != null ? `<button class="chip" data-act="nbhome">🏙 City centre</button>` : ''}
        <span class="small">or tap the map to move the circle</span>
      </div>
      <div class="chips" id="nbchips"></div>
      <div class="seg" id="nbsort" style="margin-top:10px"><button class="${NB.sort === 'known' ? 'on' : ''}" data-act="nbsort" data-v="known">Best known</button><button class="${NB.sort === 'near' ? 'on' : ''}" data-act="nbsort" data-v="near">Nearest</button></div>
      <div id="pcard"></div>
      <div id="nblist"></div>
      <p class="small">Places from OpenStreetMap, mapped by locals and travellers. Map © OpenStreetMap contributors. There are no star ratings here: tap a place, then Google Maps for reviews.</p>
    </div>`;
  sh.classList.add('open');
  if (opts && push) { sh.scrollTop = 0; history.pushState({n:1}, '', '#nearby'); }
  if (opts && opts.here && NB.lat == null) { $('#nblabel').textContent = 'Finding you…'; nbLocate(); return; }
  nbMapInit();
  paintNbChips(); paintNbList();
  if (!NB.counts) nbLoadCounts();
  nbLoadCat();
}
function nbMapInit() {
  if (typeof L === 'undefined') { $('#nbmap').innerHTML = '<div class="empty">The map needs a connection.</div>'; return; }
  NBmap = L.map('nbmap', {zoomControl:false, attributionControl:true, preferCanvas:true}).setView([NB.lat, NB.lng], 13);
  tiles(NBmap);
  NBlayer = L.layerGroup().addTo(NBmap);
  NBmap.on('click', e => { NB.label = 'a pin we dropped'; nbMove(e.latlng.lat, e.latlng.lng); });
  nbDrawCircle();
  setTimeout(() => NBmap && NBmap.invalidateSize(), 320);
}
function nbDrawCircle() {
  $('#nblabel').textContent = `of ${NB.label || 'here'}`;
  if (!NBmap) return;
  if (NBcircle) NBcircle.remove(); if (NBcentre) NBcentre.remove();
  NBcircle = L.circle([NB.lat, NB.lng], {radius:NB.r * 1000, color:'#E4572E', weight:2, fillColor:'#E4572E', fillOpacity:0.05, interactive:false}).addTo(NBmap);
  NBcentre = L.marker([NB.lat, NB.lng], {icon:L.divIcon({className:'', html:'<div class="nbc"></div>', iconSize:[18, 18], iconAnchor:[9, 9]}), interactive:false}).addTo(NBmap);
  NBmap.fitBounds(L.latLng(NB.lat, NB.lng).toBounds(NB.r * 2000), {padding:[10, 10]});
}
function nbMove(lat, lng, r) {
  if (lat != null) { NB.lat = lat; NB.lng = lng; }
  if (r) { NB.r = r; document.querySelectorAll('[data-act=nbr]').forEach(b => b.classList.toggle('on', +b.dataset.v === r)); const h = $('#sheet h2'); if (h) h.firstChild.textContent = `Within ${r} km `; }
  NB.counts = null; NB.sel = null; NB.shown = 60;
  nbDrawCircle(); paintNbChips(); nbLoadCounts(); nbLoadCat();
}
function nbLocate() {
  if (!navigator.geolocation) { toast('No location on this device'); return; }
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(p => {
    NB.label = 'you'; const c = nearestCountry(p.coords.latitude, p.coords.longitude); if (!NB.country) NB.country = c.name;
    if (!NBmap) { NB.lat = p.coords.latitude; NB.lng = p.coords.longitude; openNearby(null, false); }
    else nbMove(p.coords.latitude, p.coords.longitude);
  }, () => { toast('Location not allowed'); if (NB.lat == null) history.back(); }, {enableHighAccuracy:true, timeout:15000});
}
async function nbLoadCounts() {
  const key = nbKey('counts');
  if (NBcache.has(key)) { NB.counts = NBcache.get(key); paintNbChips(); return; }
  const A = around();
  const q = '[out:json][timeout:25];' + NBCATS.map(c => `(${c.f.map(f => f + '["name"]' + A + ';').join('')})->.${c.id};.${c.id} out count;`).join('');
  try {
    const j = await overpass(q);
    const counts = {}; (j.elements || []).forEach((el, i) => { if (NBCATS[i]) counts[NBCATS[i].id] = +(el.tags && el.tags.total) || 0; });
    NBcache.set(key, counts);
    if (nbKey('counts') === key) { NB.counts = counts; paintNbChips(); }
  } catch (e) {}
}
async function nbLoadCat() {
  const cat = NB.cat, key = nbKey(cat);
  if (NBcache.has(key)) { paintNbList(); paintNbPins(); return; }
  NB.loading = true; NB.err = ''; paintNbList(); paintNbPins();
  const c = NBC[cat];
  try {
    const j = await overpass(`[out:json][timeout:40];(${c.f.map(f => f + '["name"]' + around() + ';').join('')});out center tags;`);
    const seen = new Set();
    const items = (j.elements || []).map(el => {
      const lat = el.lat ?? (el.center && el.center.lat), lng = el.lon ?? (el.center && el.center.lon), t = el.tags || {};
      if (lat == null || !t.name) return null;
      const nm = t['name:en'] || t['int_name'] || t.name;
      const dk = nm.toLowerCase() + Math.round(lat * 2000) + Math.round(lng * 2000); if (seen.has(dk)) return null; seen.add(dk);
      return {id:el.type[0] + el.id, name:nm, local:nm !== t.name ? t.name : '', lat, lng, t, cat, memk:cat === 'nature' && t.natural !== 'beach' ? 'see' : c.memk,
        sub:subOf(t, cat), d:distM(NB.lat, NB.lng, lat, lng), k:knownScore(t)};
    }).filter(Boolean);
    NBcache.set(key, items);
  } catch (e) { NB.err = 'The map server is busy. Try again in a minute.'; }
  NB.loading = false;
  if (NB.cat === cat && nbKey(cat) === key) { paintNbList(); paintNbPins(); }
}
const nbItems = () => {
  const arr = (NBcache.get(nbKey(NB.cat)) || []).slice();
  return arr.sort(NB.sort === 'near' ? (a, b) => a.d - b.d : (a, b) => b.k - a.k || a.d - b.d);
};
const nbItem = id => nbItems().find(p => p.id === id);
function paintNbChips() {
  const el = $('#nbchips'); if (!el) return;
  el.innerHTML = NBCATS.map(c => chip(NB.cat === c.id, 'nbcat', c.id, `${c.ic} ${c.t}${NB.counts ? `<span class="n">${NB.counts[c.id] ?? ''}</span>` : ''}`, 'cdot" style="--c:' + c.col)).join('');
}
function paintNbPins() {
  if (!NBmap || !NBlayer) return;
  NBlayer.clearLayers();
  const col = NBC[NB.cat].col;
  nbItems().forEach(p => {
    const sel = NB.sel === p.id;
    L.circleMarker([p.lat, p.lng], {radius:sel ? 10 : 6, color:'#fff', weight:sel ? 3 : 1.5, fillColor:col, fillOpacity:sel ? 1 : 0.85, bubblingMouseEvents:false})
      .on('click', () => nbSelect(p.id, false)).bindTooltip(esc(p.name), {direction:'top', offset:[0, -6]}).addTo(NBlayer);
  });
}
function nbSelect(id, fromList) {
  NB.sel = id; const p = nbItem(id); if (!p) return;
  paintNbPins(); paintPcard();
  if (NBmap) NBmap.panTo([p.lat, p.lng]);
  const sh = $('#sheet'), card = $('#pcard');
  if (fromList) sh.scrollTo({top:0, behavior:'smooth'});
  else if (card) sh.scrollTo({top:card.offsetTop - 70, behavior:'smooth'});
}
function paintPcard() {
  const el = $('#pcard'); if (!el) return;
  const p = NB.sel && nbItem(NB.sel); if (!p) { el.innerHTML = ''; return; }
  const t = p.t, addr = [t['addr:street'] && (t['addr:street'] + (t['addr:housenumber'] ? ' ' + t['addr:housenumber'] : '')), t['addr:city']].filter(Boolean).join(', ');
  const web = t.website || t['contact:website'], phone = t.phone || t['contact:phone'];
  const inMem = mems().find(m => m.name.toLowerCase() === p.name.toLowerCase());
  const cityName = NB.home != null ? byIdx(NB.home).city : (NB.country || '');
  const gq = encodeURIComponent([p.name, addr || cityName].filter(Boolean).join(', '));
  el.innerHTML = `<div class="card pcard" style="border-top:4px solid ${NBC[p.cat].col}">
    <div style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1"><h3 style="font-size:19px">${esc(p.name)}</h3>
      <div class="small">${esc(p.sub)} · ${fmtDist(p.d)} from ${esc(NB.label === 'you' ? 'you' : 'the centre')}${p.local ? ' · ' + esc(p.local) : ''}</div></div>
      <button class="iconbtn" data-act="nbsel" data-v="" aria-label="Close" style="width:32px;height:32px;box-shadow:none;background:var(--soft)">✕</button></div>
    ${inMem ? `<div class="small" style="margin-top:6px">In our memories ${flamesText(inMem.r)}</div>` : ''}
    ${t.opening_hours ? `<div class="small" style="margin-top:8px">🕑 ${esc(t.opening_hours)}</div>` : ''}
    ${addr ? `<div class="small">📍 ${esc(addr)}</div>` : ''}
    ${t.wikipedia ? `<div class="small">📖 On Wikipedia</div>` : ''}
    <div class="btns" style="margin-top:12px">
      <a class="btn ink" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${gq}">⭐ Reviews on Google</a>
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}">🧭 Directions</a>
      ${web ? `<a class="btn" target="_blank" rel="noopener" href="${esc(/^https?:/.test(web) ? web : 'https://' + web)}">🌐 Website</a>` : ''}
      ${phone ? `<a class="btn" href="tel:${esc(phone.split(';')[0].replace(/\s/g, ''))}">📞 Call</a>` : ''}
      <button class="btn primary" data-act="nbmem" data-v="${p.id}" style="grid-column:1/-1">🔥 Add to our memories</button>
    </div></div>`;
}
function paintNbList() {
  const el = $('#nblist'); if (!el || !NB) return;
  paintPcard();
  if (NB.loading) { el.innerHTML = `<div class="card empty">Looking inside the circle…</div>`; return; }
  if (NB.err) { el.innerHTML = `<div class="card empty">${esc(NB.err)}<br><br><button class="chip" data-act="nbcat" data-v="${NB.cat}">Try again</button></div>`; return; }
  const items = nbItems(), c = NBC[NB.cat];
  if (!items.length) { el.innerHTML = `<div class="card empty">No ${c.t.toLowerCase()} places mapped inside ${NB.r} km. Try a bigger circle.</div>`; return; }
  const memNames = new Set(mems().map(m => m.name.toLowerCase()));
  el.innerHTML = `<div class="label">${items.length} ${c.t.toLowerCase()} · ${NB.sort === 'near' ? 'nearest first' : 'best known first'}</div>` + list(items.slice(0, NB.shown).map(p =>
    `<button class="row" data-act="nbsel" data-v="${p.id}"><span class="pdot" style="background:${c.col}"></span>
      <div class="rmain"><div class="rname">${esc(p.name)}${memNames.has(p.name.toLowerCase()) ? ' <span style="font-size:13px">🔥</span>' : ''}</div><div class="rmeta">${esc(p.sub)}${p.t.opening_hours ? ' · has hours' : ''}</div></div>
      <div class="small" style="flex:none">${fmtDist(p.d)}</div></button>`)) +
    (items.length > NB.shown ? `<button class="btn block" data-act="nbmore">Show more (${items.length - NB.shown} left)</button>` : '');
}

/* ───────── COUNTRY ───────── */
function visaCard(c, who) {
  const v = visa(c, who), pass = who === 'c' ? 'South African passport' : 'Syrian passport';
  const r = who === 'l' ? RESIDENCY[c.name] : null;
  let extra = '';
  if (v.via === 'eid') extra += `<div class="up">🪪 <b>With the Emirates ID.</b> On the passport alone: ${VLABEL[v.base]}. ${esc(r.t)}</div>`;
  else if (v.via === 'key') extra += `<div class="up">🛂 <b>With her US, UK or Schengen visa.</b> On the passport alone: ${VLABEL[v.base]}. Conditions vary (multi-entry, validity, already used once), so confirm before booking.</div>`;
  if (v.maybe) extra += `<div class="up">🪪 <b>Maybe ${VLABEL[v.maybe].toLowerCase()} with the Emirates ID.</b> ${esc(r.t)}</div>`;
  else if (r && v.via !== 'eid') extra += `<div class="up">🪪 ${esc(r.t)}</div>`;
  if (who === 'l' && !cfg().keyVisa && KEY_VISA[c.name] && RANK[KEY_VISA[c.name]] < RANK[v.eff]) extra += `<div class="up">🛂 If she holds a valid US, UK or Schengen visa, this becomes much easier. Switch that on in settings.</div>`;
  return `<div class="visacard v-${v.eff}"><div class="who">${N(who)} · ${pass}</div><h3>${VLABEL[v.eff]}</h3><p>${VHOW[v.eff]}</p>${extra}</div>`;
}
function verdict(c) {
  const t = together(c), who = t.hold === 'both' ? 'both of you' : t.hold ? N(t.hold) : '';
  return t.code === 'free' ? '✅ No visa for either of you' : `Together: ${VLABEL[t.code].replace(': embassy', '').toLowerCase()}${who ? `, because of ${who}` : ''}`;
}
function togetherCard(c) {
  const t = together(c);
  const step = who => { const v = t[who]; return `<div class="tstep"><span class="pill v-${v}">${VSHORT[v]}</span><div><b>${N(who)}</b><div class="small">${LEAD[v]}${visa(c, who).via === 'eid' ? ' · with the Emirates ID' : visa(c, who).via === 'key' ? ' · with her US/UK/Schengen visa' : ''}</div></div></div>`; };
  const head = t.code === 'free' ? 'Just book it. Neither of you needs a visa.'
    : t.code === 'voa' ? 'Book it. Visas are sorted at the airport on landing.'
    : t.code === 'evisa' || t.code === 'eta' ? `Book, then apply online. ${t.hold === 'both' ? 'You both need' : N(t.hold) + ' needs'} an e-Visa before flying.`
    : `Apply first, book after. ${t.hold === 'both' ? 'You both need' : N(t.hold) + ' needs'} an embassy visa, which takes weeks.`;
  return `<div class="together v-${t.code}">
    <div class="who">👫 Going together</div>
    <h3>${t.code === 'free' ? 'No visa for us' : VLABEL[t.code]}</h3>
    <p>${head}</p>
    ${step('c')}${step('l')}
  </div>`;
}
function openCountry(i, push = true) {
  const c = byIdx(i); if (!c) return;
  if (push) rememberSheet();
  const sh = $('#sheet'); sh.dataset.view = 'country'; sh.dataset.c = c.i;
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
      ${togetherCard(c)}
      <div class="label">Each passport</div>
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

      <div class="label">What's around ${esc(c.city)}</div>
      <div class="card" style="margin-top:0">
        <b>Bars, restaurants, hotels and sights inside a circle</b>
        <div class="small" style="margin:2px 0 12px">Pick a radius around the centre of ${esc(c.city)}. Once you are there, switch to "Around me".</div>
        <div class="seg">${[3, 5, 10].map(r => `<button data-act="nbopen" data-v="${r}" data-c="${c.i}">${r} km</button>`).join('')}</div>
      </div>
      <a class="btn block" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}" target="_blank" rel="noopener">${I.pin} Show ${esc(c.name)} in Google Maps</a>

      <div class="label" style="display:flex;align-items:center">Our memories here<span style="flex:1"></span>${isBeen(c.name) ? `<button class="chip on" data-act="trip" data-v="${esc(c.name)}" style="padding:4px 10px;font-size:12px">✓ Been here · ${tripsIn(c.name).filter(t => !t.undated).length} ${tripsIn(c.name).filter(t => !t.undated).length === 1 ? 'trip' : 'trips'}</button>` : `<button class="chip" data-act="newtrip" data-v="${esc(c.name)}" style="padding:4px 10px;font-size:12px">✈️ Add a trip</button>`}</div>
      ${memsIn(c.name).length ? list(memsIn(c.name).map(m => memRow(m, false))) : `<p class="small">Nothing yet. When you are there, add the hotels, restaurants and places worth remembering.</p>`}
      <button class="btn block" data-act="newmem" data-v="${esc(c.name)}">＋ Add a memory here</button>

      <div class="label">Our notes</div>
      <textarea class="notes" id="cnote" data-c="${esc(c.name)}" placeholder="Hotels, who recommended it, when we want to go…">${esc(noteOf(c.name))}</textarea>
      ${SH().notes[c.name] && SH().notes[c.name].by && noteOf(c.name) ? `<p class="small">Last edited by ${N(SH().notes[c.name].by)}</p>` : ''}

      <div class="label">Double-check</div>
      <div class="btns">
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${c.name} visa requirements Syrian passport UAE resident`)}">Visa: ${N('l')}</a>
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${c.name} visa requirements South African passport`)}">Visa: ${N('c')}</a>
      </div>
      <p class="small">Visa data last checked ${VISA_CHECKED}. Rules change. Confirm with the embassy or airline before paying for anything you cannot refund.</p>
    </div>`;
  if (push) sh.scrollTop = 0;
  sh.classList.add('open');
  if (push) history.pushState({c:c.i}, '', '#' + encodeURIComponent(c.name));
}
function closeSheet() { const sh = $('#sheet'); sh.classList.remove('open'); sh.dataset.view = ''; sh.dataset.c = ''; sheetStack.length = 0; if (NBmap) { NBmap.remove(); NBmap = null; } if (TRmap) { TRmap.remove(); TRmap = null; } render(); }


/* ───────── both phones ─────────
   The same Firebase Realtime Database that Life's Planning uses, in its own slot
   (/rooms/<code>-away) so neither app can overwrite the other. Reads stream over
   server-sent events with an 8-second poll as backup; writes are PATCHes of only
   the entries that changed, so two phones editing at once never wipe each other. */
function cleanDbUrl(raw) {
  let u = (raw || '').trim().replace(/\s+/g, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { const p = new URL(u); return p.protocol + '//' + p.host; } catch (e) { return u.replace(/\/+$/, ''); }
}
function setPath(obj, path, val) {
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return val;
  let o = obj;
  parts.slice(0, -1).forEach(p => { o = o[p] = (o[p] && typeof o[p] === 'object') ? o[p] : {}; });
  o[parts[parts.length - 1]] = val;
  return obj;
}
function sharedEntries(doc) {
  const out = [];
  for (const k of ['favs', 'notes', 'picks', 'mems', 'trips']) for (const [id, v] of Object.entries((doc && doc[k]) || {})) if (v && typeof v === 'object') out.push([k + '/' + id, v]);
  if (doc && doc.cfg && typeof doc.cfg === 'object') out.push(['cfg', doc.cfg]);
  return out;
}
const Sync = {
  es:null, status:'off', poll:null, timer:null, ready:false, remoteT:{}, busy:false,
  base() { const s = S.sync; if (!s.on || !s.url || !s.room) return null; return cleanDbUrl(s.url) + '/rooms/' + encodeURIComponent(s.room + '-away'); },
  start() {
    this.stop(); const b = this.base(); if (!b) { this.paint(); return; }
    this.status = 'connecting'; this.ready = false; this.remoteT = {}; this.paint();
    try {
      if (typeof EventSource !== 'undefined') {
        const es = new EventSource(b + '.json'); this.es = es;
        es.addEventListener('put', e => this.incoming(e, false));
        es.addEventListener('patch', e => this.incoming(e, true));
        es.onerror = () => { if (this.status === 'live') { this.status = 'waiting'; this.paint(); } };
      }
    } catch (e) {}
    this.poll = setInterval(() => this.pull(), 8000);
    this.pull();
  },
  stop() { if (this.es) { try { this.es.close(); } catch (e) {} this.es = null; } clearInterval(this.poll); this.poll = null; this.status = 'off'; this.ready = false; },
  async pull() {
    const b = this.base(); if (!b) return;
    try {
      const r = await fetch(b + '.json?t=' + Date.now(), {cache:'no-store'});
      if (!r.ok) { this.status = r.status === 401 || r.status === 403 ? 'denied' : 'error'; this.paint(); return; }
      this.receive(await r.json() || {});
      this.status = 'live'; this.ready = true; this.paint(); this.push(true);
    } catch (e) { this.status = 'waiting'; this.paint(); }
  },
  incoming(e, isPatch) {
    let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    if (!m || !m.path) return;
    let doc = {};
    if (isPatch) Object.entries(m.data || {}).forEach(([k, v]) => setPath(doc, m.path + '/' + k, v));
    else doc = m.path === '/' ? (m.data || {}) : setPath({}, m.path, m.data);
    this.receive(doc);
    if (this.status !== 'live') { this.status = 'live'; this.paint(); }
  },
  receive(doc) {
    const news = [];
    for (const [path, v] of sharedEntries(doc)) {
      const t = +v.t || 0;
      this.remoteT[path] = Math.max(this.remoteT[path] || 0, t);
      const [k, ...rest] = path.split('/'); const id = rest.join('/');
      const local = k === 'cfg' ? cfg() : SH()[k][id];
      if (!local || t > (+local.t || 0)) {
        if (k === 'cfg') S.sh.cfg = Object.assign({}, cfg(), v, {names:Object.assign({}, cfg().names, v.names || {})});
        else SH()[k][id] = v;
        news.push([k, id, v]);
      }
    }
    if (!news.length) return;
    save(false);
    const mine = news.filter(([, , v]) => v.by && v.by !== S.me);
    const fav = mine.find(([k, , v]) => k === 'favs' && v.on);
    const mem = mine.find(([k, , v]) => k === 'mems' && !v.deleted);
    const trp = mine.find(([k, , v]) => k === 'trips' && !v.deleted);
    if (trp && !mem) { toast(`${N(trp[2].by)} added a trip to ${trp[2].country} ✈️`); render(); refreshSheet(); return; }
    toast(mem ? `${N(mem[2].by)} added ${mem[2].name} ${flamesText(mem[2].r)}` : fav ? `${N(fav[2].by)} saved ${fav[1]}` : mine.find(([k]) => k === 'notes') ? `${N(mine.find(([k]) => k === 'notes')[2].by)} added a note` : 'Updated from the other phone');
    render(); refreshSheet();
  },
  push(now = false) {
    if (!this.base() || !this.ready) return;
    clearTimeout(this.timer);
    const go = async () => {
      if (this.busy) { this.timer = setTimeout(go, 600); return; }
      const body = {};
      for (const [path, v] of sharedEntries(S.sh)) if ((+v.t || 0) > (this.remoteT[path] || 0)) body[path] = v;
      if (!Object.keys(body).length) return;
      this.busy = true;
      try {
        const r = await fetch(this.base() + '.json', {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
        if (r.ok) { Object.entries(body).forEach(([p, v]) => { this.remoteT[p] = +v.t || 0; }); this.status = 'live'; }
        else this.status = r.status === 401 || r.status === 403 ? 'denied' : 'error';
      } catch (e) { this.status = 'waiting'; }
      this.busy = false; this.paint();
    };
    now ? go() : (this.timer = setTimeout(go, 700));
  },
  words() { return {live:'Both phones in sync', connecting:'Connecting…', waiting:'Offline: will catch up', denied:'Database refused us', error:'Sync needs attention', off:'Not syncing'}[this.status]; },
  paint() {
    const d = document.getElementById('syncdot'); if (d) { d.dataset.s = this.status; d.title = this.words(); }
    const p = document.getElementById('syncstate'); if (p) p.textContent = this.words();
  }
};
/* If Life's Planning is open on this same site and already synced, borrow its connection. */
function lifesPlanningSync() {
  try { const lp = JSON.parse(localStorage.getItem('lifesplanning.v1') || 'null'); const s = lp && lp.settings && lp.settings.sync; return s && s.url && s.room ? s : null; } catch (e) { return null; }
}
function refreshSheet() {
  const sh = $('#sheet');
  if (!sh.classList.contains('open') || (document.activeElement && document.activeElement.id === 'cnote')) return;
  if (sh.dataset.view === 'country') { const y = sh.scrollTop; openCountry(sh.dataset.c, false); sh.scrollTop = y; }
  else if (sh.dataset.view === 'nearby') paintNbList();
  else if (sh.dataset.view === 'trip') { const y = sh.scrollTop; openTrip(sh.dataset.trip, false); sh.scrollTop = y; }
  else if (sh.dataset.view === 'settings') { const y = sh.scrollTop; openSettings(false); sh.scrollTop = y; }
}

/* ───────── SETTINGS ───────── */
function openSettings(push = true) {
  if (push) rememberSheet();
  const sh = $('#sheet');
  const sw = (act, on, t, s) => `<div class="toggle" data-act="${act}"><div class="switch ${on ? 'on' : ''}"></div><div><b>${t}</b><div class="small">${s}</div></div></div>`;
  const lp = lifesPlanningSync();
  const linked = S.sync.on && S.sync.url && S.sync.room;
  const syncCard = linked ? `<div class="card">
      <div style="display:flex;align-items:center;gap:10px"><span class="dot" data-s="${Sync.status}"></span><b id="syncstate">${Sync.words()}</b></div>
      <div class="small" style="margin:6px 0 12px">Saved countries, notes, leave plans, names and the visa switches are shared. Filters and the theme stay on each phone. Code ends …${esc(String(S.sync.room).slice(-6))}.</div>
      <div class="btns"><button class="btn primary" data-act="sendlink">${I.share} Send link to the other phone</button><button class="btn" data-act="unsync">Stop syncing</button></div></div>`
    : `<div class="card">
      <b>Sync with the other phone</b>
      <div class="small" style="margin:4px 0 12px">Uses the same Firebase database as Life's Planning. ${lp ? 'Life\'s Planning on this phone is already connected, so this is one tap.' : 'Paste the database address and the shared code from Life\'s Planning (Settings → Both phones), or open the link the other phone sends you.'}</div>
      ${lp ? `<button class="btn primary block" data-act="uselp">Use the Life's Planning connection</button><p class="small" style="text-align:center">or enter it by hand</p>` : ''}
      <input class="txt" id="sy-url" placeholder="https://your-project-default-rtdb.firebaseio.com" value="${esc(S.sync.url)}" autocapitalize="off" autocorrect="off">
      <input class="txt" id="sy-room" placeholder="Shared code" value="${esc(S.sync.room)}" style="margin-top:8px" autocapitalize="off" autocorrect="off">
      <button class="btn ink block" data-act="dosync" style="margin-top:10px">Connect</button></div>`;
  sh.dataset.view = 'settings';
  sh.innerHTML = `<div class="bar"><button class="iconbtn" data-act="close">${I.back}</button><div class="sp"></div></div>
  <div class="wrap"><h1 class="title">Settings</h1>
    <div class="label">Both phones</div>
    ${syncCard}
    <div class="label">This phone belongs to</div>
    <div class="chips">${chip(S.me === 'c', 'me', 'c', N('c'))}${chip(S.me === 'l', 'me', 'l', N('l'))}</div>
    <div class="label">The two of you</div>
    <div class="card"><div class="small">South African passport</div><input class="txt" id="nc" value="${N('c')}">
      <div class="small" style="margin-top:12px">Syrian passport</div><input class="txt" id="nl" value="${N('l')}"></div>
    <div class="label">What we hold</div>
    <div class="card">
      ${sw('eid', cfg().eid, 'Count our Emirates ID', 'UAE residency opens Georgia, Jordan, Bahrain, Kuwait, Qatar and the Philippines to a Syrian passport.')}
      ${sw('keyVisa', cfg().keyVisa, `${N('l')} holds a valid US, UK or Schengen visa`, 'Opens much of the Balkans and Latin America. Conditions vary.')}
    </div>
    <div class="label">Look</div>
    <div class="chips">${chip(S.theme === 'auto', 'theme', 'auto', 'Match phone')}${chip(S.theme === 'light', 'theme', 'light', 'Light')}${chip(S.theme === 'dark', 'theme', 'dark', 'Dark')}</div>
    <div class="label">About the data</div>
    <div class="card small">Visa rules for ${C.length} countries, checked ${VISA_CHECKED}. Flight times are typical from DXB. Fares are typical return economy per person in AED, and real prices move a lot. "Direct" means Emirates, flydubai or the national carrier flew it nonstop in 2026. Weather windows are the usual best months. Everything is saved on this phone only.</div>
    <p class="small" style="text-align:center">Away version ${APP_VERSION}</p>
    <button class="btn block" data-act="reset" style="margin-top:8px">Reset filters</button>
  </div>`;
  if (push) sh.scrollTop = 0; sh.classList.add('open');
  if (push) history.pushState({s:1}, '', '#settings');
}

/* ───────── render & events ───────── */
const TABS = [['explore', 'Explore'], ['now', 'When'], ['days', 'Days off'], ['plan', 'Plan'], ['saved', 'Saved'], ['mems', 'Been']];
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
function render() {
  applyTheme();
  const view = {explore:viewExplore, now:viewNow, days:viewDays, plan:viewPlan, saved:viewSaved, mems:viewMems}[S.tab] || viewExplore;
  if (GLOBE && S.tab !== 'mems') GLOBE.pauseAnimation();
  $('#app').innerHTML = view();
  if (S.tab === 'mems') initBeenMap();
  const sort = $('#sort'); if (sort) sort.value = S.f.sort;
  document.querySelectorAll('#app .chips').forEach(row => { const on = row.querySelector('.chip.on'); if (on && on.offsetLeft + on.offsetWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - 18; });
  const nf = C.filter(isFav).length;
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
    const was = isFav(c);
    SH().favs[c.name] = {on:!was, t:Date.now(), by:S.me || ''};
    toast(was ? 'Removed from our list' : 'Saved to our list');
    save();
    if ($('#sheet').classList.contains('open')) { fav.classList.toggle('on', isFav(c)); fav.innerHTML = isFav(c) ? I.heart : I.heartO; }
    render(); return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) { const o = e.target.closest('[data-open]'); if (o) openCountry(o.dataset.open); return; }
  const v = el.dataset.v, f = S.f;
  switch (el.dataset.act) {
    case 'tab': S.tab = v; window.scrollTo(0, 0); break;
    case 'vwho': f.vwho = v; if (f.easy !== 'any') f.easy = v; break;
    case 'vtype': toggleIn(f.vtypes, v); break;
    // "Easy for" one of us also shows the visas for that passport, so the boxes above match
    case 'easy': f.easy = v; if (v !== 'any') f.vwho = v; break;
    case 'fly': if (v === 'any') f.flys = []; else toggleIn(f.flys, v); break;
    case 'direct': f.direct = !f.direct; break;
    case 'region': if (v === 'All') f.regions = []; else toggleIn(f.regions, v); break;
    case 'fmonth': if (+v === 0) f.months = []; else toggleIn(f.months, +v); break;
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
    case 'pick': {
      const P = SH().picks, t = Date.now(), was = !!(P[v] && P[v].on);
      Object.keys(P).filter(k => k.startsWith(el.dataset.h + '|') && P[k].on).forEach(k => { P[k] = {on:false, n:P[k].n, t}; });
      P[v] = {on:!was, n:+el.dataset.n, t, by:S.me || ''}; break; }
    case 'whereto': { const [days, m] = v.split('|').map(Number); S.plan.kind = kindFor(days); S.plan.month = m; S.tab = 'plan'; window.scrollTo(0, 0); break; }
    case 'sharelist': {
      const favs = C.filter(isFav);
      share('Our travel list', 'Our travel list:\n' + favs.map(c => `${flagOf(c.iso)} ${c.name}: best ${monthsText(c.best)}, ~${c.hours}h from Dubai`).join('\n')); return;
    }
    case 'sharec': { const c = byIdx(v); share(c.name, `${flagOf(c.iso)} ${c.name}: ~${c.hours}h from Dubai${c.direct ? ' direct' : ''}, best ${monthsText(c.best)}. ${verdict(c).replace('✅ ', '')}`, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}`); return; }
    case 'nbopen': { const c = byIdx(el.dataset.c); openNearby({lat:c.lat, lng:c.lng, label:`the centre of ${c.city}`, country:c.name, home:c.i, r:+v}); return; }
    case 'nbnear': openNearby({here:true, r:5}); return;
    case 'nbr': nbMove(null, null, +v); return;
    case 'nbcat': NB.cat = v; NB.sel = null; NB.shown = 60; paintNbChips(); nbLoadCat(); return;
    case 'nbsort': NB.sort = v; NB.shown = 60; document.querySelectorAll('#nbsort button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); paintNbList(); return;
    case 'nbme': nbLocate(); return;
    case 'nbhome': { const c = byIdx(NB.home); if (c) { NB.label = `the centre of ${c.city}`; nbMove(c.lat, c.lng); } return; }
    case 'nbsel': if (!v) { NB.sel = null; paintNbPins(); paintPcard(); return; } nbSelect(v, true); return;
    case 'nbmore': NB.shown += 60; paintNbList(); return;
    case 'nbmem': {
      const p = nbItem(v); if (!p) return;
      openMemForm(null, NB.country || nearestCountry(p.lat, p.lng).name, true, {name:p.name, k:p.memk, lat:p.lat, lng:p.lng});
      return;
    }
    case 'close': history.back(); return;
    case 'settings': openSettings(); return;
    case 'eid': cfg().eid = !cfg().eid; touchCfg(); save(); el.querySelector('.switch').classList.toggle('on', cfg().eid); render(); return;
    case 'keyVisa': cfg().keyVisa = !cfg().keyVisa; touchCfg(); save(); el.querySelector('.switch').classList.toggle('on', cfg().keyVisa); render(); return;
    case 'theme': S.theme = v; save(); applyTheme(); openSettings(false); return;
    case 'me': S.me = v; save(false); toast(`This is ${N(v)}'s phone`); render(); if ($('#sheet').dataset.view === 'settings') openSettings(false); return;
    case 'uselp': { const lp = lifesPlanningSync(); if (lp) { S.sync = {url:cleanDbUrl(lp.url), room:lp.room, on:true}; save(false); Sync.start(); openSettings(false); toast('Connected'); } return; }
    case 'dosync': {
      const url = cleanDbUrl($('#sy-url').value), room = $('#sy-room').value.trim();
      if (!/firebaseio\.com$|firebasedatabase\.app$/i.test(url)) { toast('That address should end in firebaseio.com or firebasedatabase.app'); return; }
      if (!room) { toast('Add the shared code'); return; }
      S.sync = {url, room, on:true}; save(false); Sync.start(); openSettings(false); return;
    }
    case 'unsync': if (confirm('Stop syncing this phone? Everything stays on it.')) { S.sync.on = false; save(false); Sync.stop(); openSettings(false); render(); } return;
    case 'sendlink': {
      const link = location.href.split('#')[0] + '#s=' + btoa(JSON.stringify({u:S.sync.url, r:S.sync.room}));
      share('Away: our holiday planner', 'Open this on your phone to join our holiday planner:', link); return;
    }
    case 'newmem': {
      const sh = $('#sheet'); let pre = null;
      if (sh.dataset.view === 'trip' && TRIP.trip !== 'all' && TRIP.trip !== 'undated' && ymd(today()).slice(0, 7) !== TRIP.trip) pre = {d:TRIP.trip + '-01'};
      openMemForm(null, v || '', true, pre); return;
    }
    case 'editmem': if (!e.target.closest('a')) openMemForm(v); return;
    case 'rate': { const m = SH().mems[el.dataset.id]; if (!m) return; m.r = m.r === +v ? +v - 1 : +v; m.t = Date.now(); save(); if (navigator.vibrate) navigator.vibrate(12); render(); refreshSheet(); return; }
    case 'trip': openTrip(v); return;
    case 'tk': TRIP.k = v; { const sh = $('#sheet'), y = sh.scrollTop; openTrip(TRIP.name, false); sh.scrollTop = y; } return;
    case 'tt': TRIP.trip = v; TRIP.k = 'all'; { const sh = $('#sheet'), y = sh.scrollTop; openTrip(TRIP.name, false); sh.scrollTop = y; } return;
    case 'newtrip': openTripForm(null, v || ''); return;
    case 'savetrip': {
      const country = $('#t-country').value, ym = `${$('#t-year').value}-${String($('#t-month').value).padStart(2, '0')}`;
      if (!country) { toast('Choose the country'); return; }
      if (!tripList().some(t => t.country === country && t.ym === ym)) SH().trips[newId()] = {country, ym, t:Date.now(), by:S.me || ''};
      save(); toast(`${country}, ${fmtMonth(ym)} ✈️`);
      TRIP = {name:country, k:'all', trip:ym};
      if (sheetStack.length) { const prev = $('#sheet'); history.back(); return; }
      history.replaceState({t:1}, '', '#been'); openTrip(country, false); render(); return;
    }
    case 'deltrip': if (confirm('Remove this trip?')) { v.split(',').forEach(id => { SH().trips[id] = {deleted:true, t:Date.now()}; }); save(); toast('Trip removed'); refreshSheet(); render(); } return;
    case 'fk': readMemForm(); memDraft.k = v; paintMemForm(); return;
    case 'frate': readMemForm(); memDraft.r = memDraft.r === +v ? +v - 1 : +v; if (navigator.vibrate) navigator.vibrate(12); paintMemForm(); return;
    case 'here': {
      readMemForm();
      if (!navigator.geolocation) { toast('No location on this device'); return; }
      toast('Finding you…');
      navigator.geolocation.getCurrentPosition(p => {
        memDraft.lat = p.coords.latitude; memDraft.lng = p.coords.longitude;
        if (!memDraft.country) memDraft.country = nearestCountry(memDraft.lat, memDraft.lng).name;
        if ($('#sheet').dataset.view === 'memform') paintMemForm(); toast('Pinned');
      }, () => toast('Location not allowed'), {enableHighAccuracy:true, timeout:15000});
      return;
    }
    case 'savemem': {
      readMemForm(); const m = memDraft;
      if (!m.name.trim()) { toast('Give it a name'); $('#m-name').focus(); return; }
      if (!m.country) { toast('Choose the country'); return; }
      const id = m.id || newId(); const prev = SH().mems[id] || {};
      SH().mems[id] = {country:m.country, k:m.k, name:m.name.trim(), r:m.r || 0, note:m.note.trim(), d:m.d || '', lat:m.lat || null, lng:m.lng || null, t:Date.now(), by:prev.by || S.me || ''};
      S.lastMemCountry = m.country; save(); toast(m.r ? `Saved ${flamesText(m.r)}` : 'Saved');
      history.back(); return;
    }
    case 'delmem': if (memDraft && memDraft.id && confirm(`Delete ${memDraft.name}?`)) { SH().mems[memDraft.id] = {deleted:true, t:Date.now()}; save(); toast('Deleted'); history.back(); } return;
    case 'reset': S.f = structuredClone(DEF.f); S.now = structuredClone(DEF.now); S.plan = structuredClone(DEF.plan); save(); toast('Filters reset'); return;
  }
  save(); render();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter') { const o = e.target.closest && e.target.closest('[data-open]'); if (o) openCountry(o.dataset.open); } });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { S.f.q = t.value; save(); const pos = t.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  else if (t.id === 'cnote') { SH().notes[t.dataset.c] = {text:t.value, t:Date.now(), by:S.me || ''}; save(); }
  else if (t.id === 'nc' || t.id === 'nl') { const w = t.id === 'nc' ? 'c' : 'l'; cfg().names = Object.assign({}, cfg().names, {[w]:t.value.trim() || DEF.names[w]}); touchCfg(); save(); render(); }
  else if (t.id === 'allow') { cfg().allowance = Math.max(0, +t.value || 0); touchCfg(); save(); }
  else if (t.id === 'sy-url' || t.id === 'sy-room') { /* read on Connect */ }
});
document.addEventListener('change', e => {
  if ((e.target.id === 'm-date' || e.target.id === 'm-country') && memDraft) { readMemForm(); $('#m-trip').innerHTML = memTripHint(memDraft); }
  if (e.target.id === 'sort') { S.f.sort = e.target.value; save(); render(); }
  if (e.target.id === 'allow') render();
});
addEventListener('resize', () => { const el = $('#bemap'); if (GLOBE && el) GLOBE.width(el.clientWidth).height(el.clientHeight); });
addEventListener('popstate', () => { const sh = $('#sheet'); if (!sh.classList.contains('open')) return; if (sheetStack.length) { if (NBmap && sh.dataset.view === 'nearby') { NBmap.remove(); NBmap = null; } sheetStack.pop()(); render(); } else closeSheet(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* a setup link from the other phone, or the Life's Planning connection on this site */
if (location.hash.startsWith('#s=')) {
  try {
    const {u, r} = JSON.parse(atob(location.hash.slice(3)));
    if (u && r && confirm('Join the shared holiday planner on this phone?\n\nBoth phones will see the same saved countries, notes and plans.')) {
      S.sync = {url:cleanDbUrl(u), room:r, on:true}; save(false); setTimeout(() => toast('Joined. Now tell it whose phone this is.'), 600);
    }
  } catch (e) {}
  history.replaceState(null, '', location.pathname);
} else if (!S.sync.url && lifesPlanningSync()) {
  const lp = lifesPlanningSync(); S.sync = {url:cleanDbUrl(lp.url), room:lp.room, on:true}; save(false);
}
render();
Sync.start();
addEventListener('online', () => { if (S.sync.on) Sync.start(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.sync.on) Sync.pull(); });
if (location.hash && location.hash !== '#settings') {
  const n = decodeURIComponent(location.hash.slice(1)); const c = C.find(x => x.name === n);
  if (c) { history.replaceState(null, '', location.pathname); openCountry(c.i); }
}
