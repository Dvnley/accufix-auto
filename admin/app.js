/* Accufix Auto admin: requests, customers, vehicles, jobs (repair orders), estimates, invoices,
   payments, schedule, parts, labor guide, trouble codes, maintenance reminders, reports.
   Data lives in Firebase (Firestore) when firebase-config.js is filled in, otherwise in this browser (demo mode). */
(() => {
'use strict';
const REF = window.ACCUFIX_REF || { DTCS: [], INTERVALS: [], LABOR: [] };
const CFG = window.ACCUFIX_FIREBASE || {};
const ADMINS = (window.ACCUFIX_ADMINS || []).map(s => String(s).toLowerCase());
const LIVE = !!CFG.apiKey;
const KINDS = ['Body', 'Mechanical', 'Regular maintenance'];
const STATUSES = ['Estimate', 'Approved', 'Scheduled', 'In progress', 'Waiting on parts', 'Done', 'Invoiced', 'Paid', 'Canceled'];
const ACTIVE = ['Estimate', 'Approved', 'Scheduled', 'In progress', 'Waiting on parts', 'Done'];
const STATUS_COLOR = { 'Estimate': '#1f5fbf', 'Approved': '#b07a00', 'Scheduled': '#d99a00', 'In progress': '#e06a00', 'Waiting on parts': '#8a5a00', 'Done': '#2f7fa8', 'Invoiced': '#56606a' };
const METHODS = ['Card', 'Cash', 'Zelle', 'Cash App', 'Check', 'Other'];
const COLS = ['customers', 'vehicles', 'jobs', 'parts', 'labor', 'requests'];
const DEF = {
  bizName: 'Accufix Auto', legal: 'Accufix Auto LLC', phone: '(904) 555-0142', email: '', address: 'Jacksonville, FL',
  rateBody: 75, rateMech: 90, rateMaint: 90, taxRate: 7.5, taxRule: 'fl', suppliesPct: 0, suppliesCap: 0, tripFee: 49,
  terms: 'Payment is due when the work is complete. Thank you for your business.',
  nextRO: 1001, nextInv: 5001, intervals: REF.INTERVALS
};

let S = { settings: { ...DEF } }; COLS.forEach(c => S[c] = []);
let user = null, db = null, demo = false, booted = false, route = '', subs = [];
const cur = { job: null, customer: null, vehicle: null };
const ui = { jobF: 'Active', jobK: 'All', jobQ: '', custQ: '', partQ: '', dtcQ: '', week: 0, invF: 'Open', rep: 'month', labK: 'All', reqF: 'new', nhtsa: {} };
const root = document.getElementById('root');

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = n => Math.round((+n || 0) * 100) / 100;
const money = n => (r2(n) < 0 ? '-' : '') + '$' + Math.abs(r2(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = n => '$' + Math.round(+n || 0).toLocaleString('en-US');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const p2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const today = () => ymd(new Date());
const pd = s => { if (!s) return null; const [a, b, c] = String(s).slice(0, 10).split('-').map(Number); return new Date(a, b - 1, c); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (s, n) => { const d = pd(s); d.setMonth(d.getMonth() + n); return ymd(d); };
const fd = s => { const d = pd(s); return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
const fds = s => { const d = pd(s); return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
const ft = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${p2(m)} ${h < 12 ? 'am' : 'pm'}`; };
const days = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const slug = s => String(s).replace(/\s+/g, '-');
const pill = s => `<span class="pill p-${slug(s)}">${esc(s)}</span>`;
const kindTag = k => `<span class="kind k-${slug(k)}">${esc(k)}</span>`;
const digits = s => String(s || '').replace(/\D/g, '');
const byId = (c, id) => S[c].find(x => x.id === id);
const custName = id => byId('customers', id)?.name || 'No customer';
const vehName = id => { const v = byId('vehicles', id); return v ? ([v.year, v.make, v.model].filter(Boolean).join(' ') || 'Vehicle') : 'No vehicle'; };
const tel = p => p ? `<a href="tel:${digits(p)}">${esc(p)}</a>` : '';
const sum = (a, f) => a.reduce((t, x) => t + (+f(x) || 0), 0);
const opt = (v, label, sel) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(label)}</option>`;
const td = (l, v, cls = '') => `<td data-l="${esc(l)}"${cls ? ` class="${cls}"` : ''}>${v}</td>`;
const empty = m => `<div class="empty">${m}</div>`;
let tt; function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2200); }
const fail = e => { console.error(e); toast('Could not save: ' + (e.message || e)); };
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { drawer('Copy this text', `<textarea style="min-height:260px" readonly>${esc(text)}</textarea><p class="muted small">Select all and copy.</p>`); } }
function download(name, text, type = 'text/plain') { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { toast('Downloads are blocked here. Use the live site.'); } }
const csv = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');

/* ---------- money math ---------- */
function totals(j) {
  const st = S.settings; let parts = 0, labor = 0, fees = 0, cost = 0, hours = 0, taxableLines = 0;
  for (const l of j.lines || []) {
    const amt = r2((+l.qty || 0) * (+l.price || 0));
    if (l.type === 'part') { parts += amt; cost += (+l.qty || 0) * (+l.cost || 0); }
    else if (l.type === 'labor') { labor += amt; hours += +l.qty || 0; }
    else fees += amt;
    if (l.tax !== false) taxableLines += amt;
  }
  let supplies = 0;
  if (+st.suppliesPct > 0 && labor > 0) { supplies = labor * st.suppliesPct / 100; if (+st.suppliesCap > 0) supplies = Math.min(supplies, +st.suppliesCap); }
  supplies = r2(supplies);
  const sub = r2(parts + labor + fees + supplies);
  let taxable = 0;
  if (!j.taxExempt) {
    if (st.taxRule === 'fl') taxable = parts > 0 ? taxableLines + supplies : 0;
    else if (st.taxRule === 'parts') taxable = parts + supplies;
  }
  const tax = r2(taxable * (+st.taxRate || 0) / 100);
  const total = r2(sub + tax);
  const paid = r2(sum(j.payments || [], p => p.amount));
  return { parts: r2(parts), labor: r2(labor), fees: r2(fees), supplies, sub, tax, total, paid, balance: r2(total - paid), cost: r2(cost), hours: r2(hours) };
}
const rateFor = k => { const st = S.settings, r = k === 'Body' ? st.rateBody : k === 'Regular maintenance' ? st.rateMaint : st.rateMech; return +(r ?? st.laborRate ?? 90) || 0; };
const allPayments = () => S.jobs.flatMap(j => (j.payments || []).map(p => ({ ...p, job: j })));
const invoiced = () => S.jobs.filter(j => j.invoiceNo && j.status !== 'Canceled');
function invStatus(j) { const t = totals(j); if (t.balance <= 0.004) return 'Paid'; if (t.paid > 0) return 'Partial'; return days(j.invoiceDate, today()) > 30 ? 'Overdue' : 'Unpaid'; }

/* ---------- storage ---------- */
const LS = 'accufix-admin-v1';
function saveLocal() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* storage unavailable: keep in memory */ } }
function loadLocal() { try { const j = JSON.parse(localStorage.getItem(LS) || 'null'); if (j) { COLS.forEach(c => S[c] = j[c] || []); S.settings = { ...DEF, ...(j.settings || {}) }; return true; } } catch (e) { } return false; }
const clean = o => JSON.parse(JSON.stringify(o));
function put(col, o) {
  if (!o.id) o.id = uid(); if (!o.created) o.created = Date.now(); o.updated = Date.now();
  const a = S[col], i = a.findIndex(x => x.id === o.id); if (i < 0) a.push(o); else a[i] = o;
  if (db) db.collection(col).doc(o.id).set(clean(o)).catch(fail); else saveLocal();
  return o;
}
function del(col, id) { S[col] = S[col].filter(x => x.id !== id); if (db) db.collection(col).doc(id).delete().catch(fail); else saveLocal(); }
function putSettings() { if (db) db.collection('meta').doc('settings').set(clean(S.settings)).catch(fail); else saveLocal(); }
function nextNo(k) { const n = +S.settings[k] || 1; S.settings[k] = n + 1; putSettings(); return n; }
let saveT; function saved() { const el = $('#saved'); if (el) { el.textContent = 'Saved'; clearTimeout(saveT); saveT = setTimeout(() => { if (el) el.textContent = ''; }, 1500); } }

/* ---------- firebase ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function startFirebase() {
  const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
  try { for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) await loadScript(b + f); }
  catch (e) { showLogin('Could not reach Firebase. Check the connection and reload.'); return; }
  firebase.initializeApp(CFG);
  firebase.auth().onAuthStateChanged(async u => {
    subs.forEach(f => f()); subs = []; db = null;
    if (!u) { user = null; showLogin(); return; }
    if (!ADMINS.includes(String(u.email || '').toLowerCase())) { showLogin(`${u.email} is not on the admin list in firebase-config.js.`); await firebase.auth().signOut(); return; }
    user = u; db = firebase.firestore(); listen();
  });
}
function listen() {
  const got = new Set(), need = COLS.length + 1;
  const tick = k => { got.add(k); if (!booted && got.size >= need) boot(); else if (booted) softRender(); };
  COLS.forEach(c => subs.push(db.collection(c).onSnapshot(q => { S[c] = q.docs.map(d => ({ ...d.data(), id: d.id })); tick(c); }, fail)));
  subs.push(db.collection('meta').doc('settings').onSnapshot(d => { S.settings = { ...DEF, ...(d.data() || {}) }; tick('settings'); }, fail));
}
function softRender() {
  navBadges();
  const a = document.activeElement;
  if ($('.dim') || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#main')?.contains(a))) return;
  render(true);
}

/* ---------- login / shell ---------- */
function showLogin(msg) {
  booted = false;
  root.innerHTML = `<div class="login"><div class="card"><div class="check"></div><div class="in">
   <div class="brand">ACCUFIX <i>AUTO</i></div><h2 style="margin-top:14px">Admin sign-in</h2>
   ${LIVE ? `<p>Sign in with an approved Google account.</p><button class="btn pri" data-act="google">Sign in with Google</button>`
      : `<p>No database is connected yet, so the admin runs in <b>demo mode</b>. What you enter stays in this browser on this device. Fill in <b>firebase-config.js</b> to turn on Google sign-in and shared data.</p><button class="btn pri" data-act="demo">Open demo</button>`}
   ${msg ? `<p class="msg bad">${esc(msg)}</p>` : ''}
   <p class="small muted" style="margin-top:18px"><a href="../">Back to the website</a></p></div></div></div>`;
}
const NAV = [['dashboard', 'Dashboard'], ['requests', 'Requests'], ['jobs', 'Jobs'], ['schedule', 'Schedule'], ['invoices', 'Invoices'], ['customers', 'Customers'], '-', ['parts', 'Parts'], ['labor', 'Labor guide'], ['codes', 'Trouble codes'], ['reminders', 'Reminders'], ['reports', 'Reports'], ['settings', 'Settings']];
const SECTION = { job: 'jobs', customer: 'customers', vehicle: 'customers' };
function boot() {
  booted = true;
  root.innerHTML = `${demo ? '<div class="demo">Demo mode: saved only in this browser. Sample data can be cleared in Settings.</div>' : ''}
  <div class="app"><aside class="side"><div class="brand">ACCUFIX <i>AUTO</i><small>Shop admin</small></div>
  <nav class="nav" id="nav" aria-label="Admin sections"></nav>
  <div class="who">${user ? esc(user.email) : 'Demo user'}<br><button data-act="signout">Sign out</button></div></aside>
  <main id="main"></main></div>`;
  navBadges(); render();
}
function navBadges() {
  const nav = $('#nav'); if (!nav) return;
  const sec = SECTION[route] || route;
  const nReq = S.requests.filter(r => r.status === 'new').length, nRem = dueList().length;
  nav.innerHTML = NAV.map(n => n === '-' ? '<div class="sep"></div>' : `<a href="#${n[0]}" class="${sec === n[0] ? 'on' : ''}">${n[1]}${n[0] === 'requests' && nReq ? `<b>${nReq}</b>` : ''}${n[0] === 'reminders' && nRem ? `<b>${nRem}</b>` : ''}</a>`).join('');
}
function nav(r) { if (location.hash.slice(1) === r) render(); else location.hash = r; }
function render(soft) {
  if (!booted) return;
  let r = location.hash.slice(1) || 'dashboard';
  if (!PAGES[r]) r = 'dashboard';
  if (r === 'job' && !byId('jobs', cur.job)) r = 'jobs';
  if (r === 'customer' && !byId('customers', cur.customer)) r = 'customers';
  if (r === 'vehicle' && !byId('vehicles', cur.vehicle)) r = 'customers';
  const changed = r !== route; route = r;
  const y = scrollY;
  $('#main').innerHTML = PAGES[r]();
  navBadges();
  if (changed && !soft) scrollTo(0, 0); else scrollTo(0, y);
}
window.addEventListener('hashchange', () => render());

/* ---------- drawer ---------- */
function drawer(title, body) {
  closeDrawer();
  const d = document.createElement('div'); d.className = 'dim'; d.dataset.act = 'dimclose';
  d.innerHTML = `<div class="drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ph"><h2>${esc(title)}</h2><button class="btn sm ghost" data-act="close" aria-label="Close">Close</button></div>${body}</div>`;
  document.body.appendChild(d);
  setTimeout(() => d.querySelector('input,select,textarea')?.focus(), 30);
}
function closeDrawer() { document.querySelectorAll('.dim').forEach(x => x.remove()); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
const formData = f => { const o = {}; for (const el of f.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); } return o; };
const field = (name, label, val = '', type = 'text', extra = '') => `<label class="f${extra.includes('full') ? ' full' : ''}">${label}<input name="${name}" type="${type}" value="${esc(val)}" ${extra.replace('full', '')}></label>`;
const area = (name, label, val = '', full = true) => `<label class="f${full ? ' full' : ''}">${label}<textarea name="${name}">${esc(val)}</textarea></label>`;

/* ================= PAGES ================= */
const PAGES = {};

/* ---------- dashboard ---------- */
PAGES.dashboard = () => {
  const t = today(), m = t.slice(0, 7);
  const newReq = S.requests.filter(r => r.status === 'new');
  const open = S.jobs.filter(j => ACTIVE.includes(j.status));
  const todays = open.filter(j => j.date === t);
  const unpaid = sum(invoiced(), j => Math.max(0, totals(j).balance));
  const rev = sum(allPayments().filter(p => (p.date || '').slice(0, 7) === m), p => p.amount);
  const upcoming = open.filter(j => j.date && j.date >= t).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 6);
  const counts = ACTIVE.concat('Invoiced').map(s => [s, S.jobs.filter(j => (s === 'Invoiced' ? j.invoiceNo && invStatus(j) !== 'Paid' && j.status !== 'Canceled' : j.status === s)).length]);
  const tot = sum(counts, c => c[1]) || 1;
  const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ymd(d).slice(0, 7)); }
  const mv = months.map(k => sum(allPayments().filter(p => (p.date || '').slice(0, 7) === k), p => p.amount));
  const mx = Math.max(...mv, 1);
  const low = S.parts.filter(p => (+p.qty || 0) <= (+p.min || 0));
  const due = dueList();
  return `<div class="top"><div><h1>${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
   <p>${todays.length ? `${todays.length} job${todays.length > 1 ? 's' : ''} on the schedule today` : 'Nothing scheduled today'}${newReq.length ? `, ${newReq.length} new request${newReq.length > 1 ? 's' : ''} waiting` : ''}.</p></div>
   <div class="row"><button class="btn pri" data-act="newJob">New job</button><a class="btn" href="#requests">Requests</a></div></div>
  <div class="kpis">
   <div class="kpi${newReq.length ? ' hot' : ''}"><span>New requests</span><b>${newReq.length}</b></div>
   <div class="kpi"><span>Jobs today</span><b>${todays.length}</b></div>
   <div class="kpi"><span>Open jobs</span><b>${open.length}</b></div>
   <div class="kpi${unpaid > 0 ? ' hot' : ''}"><span>Unpaid invoices</span><b>${money0(unpaid)}</b></div>
   <div class="kpi"><span>Collected this month</span><b>${money0(rev)}</b></div></div>
  <div class="grid g2">
   <section class="panel"><div class="ph"><h2>Next up</h2><a class="small" href="#schedule">Schedule</a></div>
    ${upcoming.length ? `<div class="list">${upcoming.map(j => `<div class="item click" data-act="openJob" data-id="${j.id}" style="cursor:pointer"><div class="when">${j.date === t ? 'Today' : fds(j.date)}<div class="small muted" style="font:500 14px Barlow,sans-serif">${ft(j.time)}</div></div><div style="flex:1"><b>${esc(custName(j.customerId))}</b><div class="small muted">${esc(vehName(j.vehicleId))} · ${esc(j.title || '')}</div><div class="small muted">${esc(j.location || '')}</div></div><div style="text-align:right">${pill(j.status)}<div>${kindTag(j.kind)}</div></div></div>`).join('')}</div>` : empty('Nothing scheduled ahead. Set dates on jobs to see them here.')}
   </section>
   <section class="panel"><div class="ph"><h2>New requests</h2><a class="small" href="#requests">All requests</a></div>
    ${newReq.length ? `<div class="list">${newReq.slice(0, 5).map(r => `<div class="item"><div style="flex:1"><b>${esc(r.name)}</b> ${kindTag(r.kind || '')}<div class="small muted">${esc(r.vehicle || '')} · ${esc(r.service || '')}</div><div class="small">${esc(r.msg || '')}</div></div><button class="btn sm pri" data-act="convertReq" data-id="${r.id}">Make job</button></div>`).join('')}</div>` : empty('No new requests.')}
   </section>
   <section class="panel"><h2>Job pipeline</h2>
    <div class="pipe">${counts.filter(c => c[1]).map(c => `<div style="flex:${c[1]};background:${STATUS_COLOR[c[0]]}" title="${c[0]}">${c[1]}</div>`).join('') || '<div style="flex:1;background:var(--panel);color:var(--soft)">No open jobs</div>'}</div>
    <div class="legend">${counts.map(c => `<span style="--c:${STATUS_COLOR[c[0]]}">${c[0]} ${c[1]}</span>`).join('')}</div>
   </section>
   <section class="panel"><div class="ph"><h2>Collected by month</h2><a class="small" href="#reports">Reports</a></div>
    <div class="bars">${months.map((k, i) => `<div class="bar${i === 5 ? ' cur' : ''}"><span>${pd(k + '-01').toLocaleDateString('en-US', { month: 'short' })}</span><div class="t"><i style="width:${(mv[i] / mx * 100).toFixed(1)}%"></i></div><b>${money0(mv[i])}</b></div>`).join('')}</div>
   </section>
   <section class="panel"><div class="ph"><h2>Low stock</h2><a class="small" href="#parts">Parts</a></div>
    ${low.length ? `<div class="list">${low.map(p => `<div class="item"><div><b>${esc(p.name)}</b><div class="small muted">${esc(p.location || '')}</div></div><div class="small"><b>${p.qty}</b> left, keep ${p.min}</div></div>`).join('')}</div>` : empty('Stock is above minimums.')}
   </section>
   <section class="panel"><div class="ph"><h2>Due for service</h2><a class="small" href="#reminders">Reminders</a></div>
    ${due.length ? `<div class="list">${due.slice(0, 5).map(d => `<div class="item"><div><b>${esc(custName(d.v.customerId))}</b><div class="small muted">${esc(vehName(d.v.id))}</div></div><div class="small" style="text-align:right">${d.items.map(i => esc(i.name)).join(', ')}</div></div>`).join('')}</div>` : empty('No vehicles due yet.')}
   </section>
  </div>`;
};

/* ---------- requests ---------- */
PAGES.requests = () => {
  const F = [['new', 'New'], ['contacted', 'Contacted'], ['converted', 'Made into jobs'], ['dismissed', 'Dismissed'], ['all', 'All']];
  const list = S.requests.filter(r => ui.reqF === 'all' || r.status === ui.reqF).sort((a, b) => (b.created || 0) - (a.created || 0));
  return `<div class="top"><div><h1>Service requests</h1><p>From the website's Request service form, plus calls you log here.</p></div><button class="btn pri" data-act="newReq">Log a phone request</button></div>
  <div class="chips" style="margin-bottom:16px">${F.map(f => `<button data-act="reqF" data-v="${f[0]}" class="${ui.reqF === f[0] ? 'on' : ''}">${f[1]} ${f[0] !== 'all' ? S.requests.filter(r => r.status === f[0]).length : S.requests.length}</button>`).join('')}</div>
  ${list.length ? `<div class="grid g2">${list.map(r => `<article class="panel"><div class="ph"><div><h3>${esc(r.name)}</h3><div class="small muted">${r.created ? new Date(r.created).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''} · ${esc(r.source || 'Website')}</div></div>${kindTag(r.kind || 'Mechanical')}</div>
    <table><tbody>
     <tr><th>Phone</th><td>${tel(r.phone)}</td></tr><tr><th>Vehicle</th><td>${esc(r.vehicle || '')}</td></tr><tr><th>Service</th><td>${esc(r.service || '')}</td></tr>
     <tr><th>Location</th><td>${esc(r.location || '')}</td></tr><tr><th>Preferred day</th><td>${esc(fd(r.date) || r.date || '')}</td></tr><tr><th>Details</th><td>${esc(r.msg || '')}</td></tr>
    </tbody></table>
    <div class="row" style="margin-top:12px">${r.status === 'converted' ? `<button class="btn sm" data-act="openJob" data-id="${r.jobId}">Open job</button>` : `<button class="btn sm pri" data-act="convertReq" data-id="${r.id}">Make job</button>`}
     ${r.status === 'new' ? `<button class="btn sm" data-act="reqStatus" data-id="${r.id}" data-v="contacted">Mark contacted</button>` : ''}
     ${r.status !== 'dismissed' && r.status !== 'converted' ? `<button class="btn sm ghost" data-act="reqStatus" data-id="${r.id}" data-v="dismissed">Dismiss</button>` : ''}
     ${r.status === 'dismissed' ? `<button class="btn sm ghost danger" data-act="delReq" data-id="${r.id}">Delete</button>` : ''}</div></article>`).join('')}</div>` : empty('No requests here.')}`;
};
function reqForm() {
  drawer('Log a phone request', `<form data-form="req" class="form">
   <label class="f full">Type of service<select name="kind">${KINDS.map(k => opt(k, k, 'Mechanical')).join('')}</select></label>
   ${field('name', 'Name', '', 'text', 'required')}${field('phone', 'Phone', '', 'tel')}${field('vehicle', 'Vehicle', '', 'text', 'placeholder="2015 Honda Accord"')}${field('location', 'Where is it parked?')}
   ${field('service', 'What they need', '', 'text', 'full')}${area('msg', 'Details')}${field('date', 'Preferred day', today(), 'date')}
   <div class="full"><button class="btn pri">Save request</button></div></form>`);
}
function convertRequest(r) {
  let c = S.customers.find(c => r.phone && digits(c.phone).slice(-10) === digits(r.phone).slice(-10));
  if (!c) c = put('customers', { name: r.name || 'New customer', phone: r.phone || '', email: r.email || '', address: r.location || '', notes: '' });
  const m = String(r.vehicle || '').trim().match(/^(\d{4})\s+(\S+)\s*(.*)$/);
  let v = S.vehicles.find(v => v.customerId === c.id && m && String(v.year) === m[1] && (v.make || '').toLowerCase() === m[2].toLowerCase());
  if (!v && r.vehicle) v = put('vehicles', m ? { customerId: c.id, year: m[1], make: m[2], model: m[3] } : { customerId: c.id, model: r.vehicle });
  const j = newJob({ customerId: c.id, vehicleId: v?.id || '', kind: r.kind || 'Mechanical', title: r.service && r.service !== 'Not sure yet' ? r.service : '', complaint: r.msg || '', location: r.location || '', date: r.date && r.date >= today() ? r.date : '' });
  r.status = 'converted'; r.jobId = j.id; put('requests', r);
  openJob(j.id);
}

/* ---------- jobs ---------- */
function newJob(o = {}) {
  const j = put('jobs', { no: nextNo('nextRO'), status: 'Estimate', kind: 'Mechanical', customerId: '', vehicleId: '', title: '', date: '', time: '', location: '', mileageIn: '', tech: '', complaint: '', cause: '', correction: '', codes: '', lines: [], payments: [], recs: '', notes: '', ...o });
  return j;
}
function openJob(id) { cur.job = id; closeDrawer(); nav('job'); }
PAGES.jobs = () => {
  const F = { 'Active': j => ACTIVE.includes(j.status), 'Estimates': j => j.status === 'Estimate', 'Invoiced': j => j.invoiceNo && invStatus(j) !== 'Paid' && j.status !== 'Canceled', 'Paid': j => j.status === 'Paid', 'All': () => true };
  const q = ui.jobQ.toLowerCase();
  const list = S.jobs.filter(F[ui.jobF]).filter(j => ui.jobK === 'All' || j.kind === ui.jobK)
    .filter(j => !q || [j.no, j.invoiceNo, custName(j.customerId), vehName(j.vehicleId), j.title, j.codes].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (b.no || 0) - (a.no || 0));
  return `<div class="top"><div><h1>Jobs</h1><p>Every repair order, from estimate to paid.</p></div><button class="btn pri" data-act="newJob">New job</button></div>
  <div class="row" style="margin-bottom:14px;justify-content:space-between">
   <div class="chips">${Object.keys(F).map(k => `<button data-act="jobF" data-v="${k}" class="${ui.jobF === k ? 'on' : ''}">${k} ${S.jobs.filter(F[k]).length}</button>`).join('')}</div>
   <input class="search" type="search" placeholder="Search name, vehicle, RO, code" value="${esc(ui.jobQ)}" data-in="jobQ" aria-label="Search jobs"></div>
  <div class="chips" style="margin-bottom:14px">${['All'].concat(KINDS).map(k => `<button data-act="jobK" data-v="${k}" class="${ui.jobK === k ? 'on' : ''}">${k}</button>`).join('')}</div>
  <div id="jobList">${jobTable(list)}</div>`;
};
function jobTable(list) {
  if (!list.length) return empty('No jobs match.');
  return `<div class="tw"><table class="stack"><thead><tr><th>RO</th><th>Date</th><th>Customer</th><th>Vehicle</th><th>Work</th><th>Status</th><th class="n">Total</th><th class="n">Balance</th></tr></thead><tbody>
  ${list.map(j => { const t = totals(j); return `<tr class="click" data-act="openJob" data-id="${j.id}">${td('RO', `<b>${j.no}</b>`)}${td('Date', esc(fds(j.date || j.invoiceDate) || 'Not set'))}${td('Customer', esc(custName(j.customerId)))}${td('Vehicle', esc(vehName(j.vehicleId)))}${td('Work', `${esc(j.title || '')}<div>${kindTag(j.kind)}</div>`)}${td('Status', pill(j.status))}${td('Total', money(t.total), 'n')}${td('Balance', j.invoiceNo ? money(t.balance) : '', 'n')}</tr>`; }).join('')}
  </tbody></table></div>`;
}

/* ---------- job ticket ---------- */
PAGES.job = () => {
  const j = byId('jobs', cur.job), t = totals(j), st = S.settings;
  const vehs = S.vehicles.filter(v => v.customerId === j.customerId);
  const codes = parseCodes(j.codes);
  return `<div class="top"><div><a class="small muted" href="#jobs">Jobs</a><div class="ro">RO ${j.no}${j.invoiceNo ? ` · Invoice ${j.invoiceNo}` : ''}</div>
    <h1>${esc(custName(j.customerId))}</h1><p>${esc(vehName(j.vehicleId))}${j.title ? ' · ' + esc(j.title) : ''}</p></div>
   <div class="row"><span class="saved" id="saved" aria-live="polite"></span>
    <label class="f" style="min-width:170px">Status<select data-ch="jf" data-k="status">${STATUSES.map(s => opt(s, s, j.status)).join('')}</select></label></div></div>
  <div class="row" style="margin-bottom:18px">
   <button class="btn" data-act="printDoc" data-v="Estimate">Print estimate</button>
   <button class="btn" data-act="textJob">Copy for text</button>
   ${!j.approvedAt && !j.invoiceNo ? `<button class="btn dark" data-act="approve">Customer approved</button>` : ''}
   ${j.invoiceNo ? `<button class="btn pri" data-act="printDoc" data-v="Invoice">Print invoice</button>` : `<button class="btn pri" data-act="invoice">Create invoice</button>`}
   <button class="btn ghost danger" data-act="delJob">Delete job</button></div>
  <div class="ticket"><div class="grid">
   <section class="panel"><h2>Customer and vehicle</h2><div class="form">
    <label class="f">Customer<select data-ch="jf" data-k="customerId"><option value="">Choose a customer</option>${S.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => opt(c.id, c.name + (c.phone ? ' · ' + c.phone : ''), j.customerId)).join('')}</select></label>
    <label class="f">Vehicle<select data-ch="jf" data-k="vehicleId" ${j.customerId ? '' : 'disabled'}><option value="">Choose a vehicle</option>${vehs.map(v => opt(v.id, vehName(v.id) + (v.plate ? ' · ' + v.plate : ''), j.vehicleId)).join('')}</select></label>
    <div class="row full"><button class="btn sm" data-act="custForm" data-for="job">New customer</button>${j.customerId ? `<button class="btn sm" data-act="vehForm" data-cid="${j.customerId}" data-for="job">New vehicle</button><button class="btn sm ghost" data-act="openCust" data-id="${j.customerId}">Customer page</button>` : ''}${j.vehicleId ? `<button class="btn sm ghost" data-act="openVeh" data-id="${j.vehicleId}">Vehicle page</button>` : ''}</div>
    <div class="full"><div class="f" style="font-size:14px;font-weight:600;color:var(--soft);margin-bottom:5px">Type of service</div><div class="seg">${KINDS.map(k => `<button data-act="jobKind" data-v="${k}" class="${j.kind === k ? 'on' : ''}">${k}</button>`).join('')}</div></div>
    <label class="f full">Job title<input data-ch="jf" data-k="title" value="${esc(j.title)}" placeholder="Front brakes and rotors"></label>
    <label class="f">Date<input type="date" data-ch="jf" data-k="date" value="${esc(j.date)}"></label>
    <label class="f">Time<input type="time" data-ch="jf" data-k="time" value="${esc(j.time)}"></label>
    <label class="f full">Service location<input data-ch="jf" data-k="location" value="${esc(j.location)}" placeholder="Where the car is parked"></label>
    <label class="f">Mileage in<input type="number" inputmode="numeric" data-ch="jf" data-k="mileageIn" value="${esc(j.mileageIn)}"></label>
    <label class="f">Technician<input data-ch="jf" data-k="tech" value="${esc(j.tech)}"></label></div></section>
   <section class="panel"><h2>Concern, cause, correction</h2><div class="form">
    <label class="f full">Customer concern<textarea data-ch="jf" data-k="complaint">${esc(j.complaint)}</textarea></label>
    <label class="f full">Trouble codes<input data-ch="jf" data-k="codes" value="${esc(j.codes)}" placeholder="P0301, P0171"></label>
    ${codes.length ? `<div class="codes full">${codes.map(c => { const d = dtc(c); return `<div class="code"><b>${esc(c)}</b><span>${d ? esc(d[1]) + `<span class="muted"> · Check: ${esc(d[2])}</span>` : '<span class="muted">Not in the generic list; likely manufacturer-specific.</span>'}</span></div>`; }).join('')}</div>` : ''}
    <label class="f full">Cause found<textarea data-ch="jf" data-k="cause">${esc(j.cause)}</textarea></label>
    <label class="f full">Correction made<textarea data-ch="jf" data-k="correction">${esc(j.correction)}</textarea></label></div></section>
   <section class="panel"><div class="ph"><h2>Parts and labor</h2><span class="small muted">${esc(j.kind)} labor ${money(rateFor(j.kind))}/hr</span></div>
    <div id="lines">${linesTable(j)}</div>
    <div class="row" style="margin-top:12px">
     <button class="btn sm" data-act="addLine" data-v="labor">Add labor</button><button class="btn sm" data-act="addLine" data-v="part">Add part</button><button class="btn sm" data-act="addLine" data-v="fee">Add fee</button><button class="btn sm" data-act="addLine" data-v="trip">Service call fee</button></div>
    <div class="form" style="margin-top:12px">
     <label class="f">From the labor guide<select data-ch="addCanned"><option value="">Add a common job</option>${KINDS.map(k => `<optgroup label="${k}">${S.labor.filter(l => l.kind === k).map(l => opt(l.id, `${l.name} (${l.hours} hr)`, '')).join('')}</optgroup>`).join('')}</select></label>
     <label class="f">From parts on hand<select data-ch="addInv"><option value="">Add a stocked part</option>${S.parts.map(p => opt(p.id, `${p.name} · ${p.qty} on hand · ${money(p.price)}`, '')).join('')}</select></label></div></section>
   <section class="panel"><h2>Notes</h2><div class="form">
    <label class="f full">Recommendations for the customer (prints on the invoice)<textarea data-ch="jf" data-k="recs">${esc(j.recs)}</textarea></label>
    <label class="f full">Internal notes<textarea data-ch="jf" data-k="notes">${esc(j.notes)}</textarea></label>
    <label class="chk full"><input type="checkbox" data-ch="jfc" data-k="taxExempt" ${j.taxExempt ? 'checked' : ''}> Tax exempt (resale or exempt customer)</label></div></section>
  </div>
  <aside class="totals"><section class="panel"><h2>Total</h2><div id="tots">${totalsBox(j, t)}</div></section>
   <section class="panel" style="margin-top:20px"><h2>Approval</h2>
    ${j.approvedAt ? `<p style="margin:0">Approved ${esc(fd(j.approvedAt))}</p><label class="f" style="margin-top:8px">How<select data-ch="jf" data-k="approvedHow">${['Phone', 'Text', 'In person', 'Signed estimate'].map(x => opt(x, x, j.approvedHow)).join('')}</select></label><button class="btn sm ghost" data-act="unapprove" style="margin-top:8px">Clear approval</button>` : `<p class="muted" style="margin:0">Not approved yet. Get a yes before starting work.</p>`}</section>
   <section class="panel" style="margin-top:20px"><h2>Payments</h2>
    ${(j.payments || []).length ? `<div class="list">${j.payments.map(p => `<div class="item"><div><b>${money(p.amount)}</b> <span class="muted small">${esc(p.method)}</span><div class="small muted">${esc(fd(p.date))}${p.note ? ' · ' + esc(p.note) : ''}</div></div><button class="btn sm ghost danger" data-act="rmPay" data-id="${p.id}" aria-label="Remove payment">Remove</button></div>`).join('')}</div>` : '<p class="muted small" style="margin-top:0">No payments yet.</p>'}
    <form data-form="pay" class="form" style="margin-top:10px">
     <label class="f">Amount<input name="amount" type="number" step="0.01" inputmode="decimal" value="${t.balance > 0 ? t.balance.toFixed(2) : ''}"></label>
     <label class="f">Method<select name="method">${METHODS.map(m => opt(m, m, 'Card')).join('')}</select></label>
     <label class="f">Date<input name="date" type="date" value="${today()}"></label>
     <label class="f">Note<input name="note" placeholder="Last 4, check #"></label>
     <div class="full"><button class="btn dark" style="width:100%">Record payment</button></div></form></section>
  </aside></div>`;
};
function linesTable(j) {
  const L = j.lines || [];
  if (!L.length) return empty('No parts or labor yet. Add lines below or pull a common job from the labor guide.');
  return `<div class="tw"><table class="lines"><thead><tr><th>Type</th><th>Description</th><th class="n">Qty / hrs</th><th class="n">Price</th><th class="n">Total</th><th><span class="sr" style="position:absolute;left:-9999px">Remove</span></th></tr></thead><tbody>
  ${L.map((l, i) => `<tr><td><select class="ty" data-ch="jl" data-i="${i}" data-k="type">${[['labor', 'Labor'], ['part', 'Part'], ['fee', 'Fee']].map(o => opt(o[0], o[1], l.type)).join('')}</select></td>
   <td><input data-in="jl" data-ch="jl" data-i="${i}" data-k="desc" value="${esc(l.desc)}" aria-label="Description">${l.type === 'part' ? `<div class="row" style="margin-top:4px;flex-wrap:nowrap"><input data-in="jl" data-ch="jl" data-i="${i}" data-k="partNo" value="${esc(l.partNo || '')}" placeholder="Part number" aria-label="Part number"><input class="p" type="number" step="0.01" data-in="jl" data-ch="jl" data-i="${i}" data-k="cost" value="${esc(l.cost ?? '')}" placeholder="Cost" aria-label="Your cost"></div>` : ''}${l.type === 'fee' ? `<label class="chk small" style="margin-top:4px;font-weight:500"><input type="checkbox" data-ch="jlc" data-i="${i}" data-k="tax" ${l.tax !== false ? 'checked' : ''}> Taxable</label>` : ''}</td>
   <td class="n"><input class="q" type="number" step="0.1" inputmode="decimal" data-in="jl" data-ch="jl" data-i="${i}" data-k="qty" value="${esc(l.qty)}" aria-label="Quantity or hours"></td>
   <td class="n"><input class="p" type="number" step="0.01" inputmode="decimal" data-in="jl" data-ch="jl" data-i="${i}" data-k="price" value="${esc(l.price)}" aria-label="Price"></td>
   <td class="n tot" id="lt${i}">${money((+l.qty || 0) * (+l.price || 0))}</td>
   <td><button class="btn sm ghost danger" data-act="rmLine" data-i="${i}" aria-label="Remove line">×</button></td></tr>`).join('')}
  </tbody></table></div>`;
}
function totalsBox(j, t) {
  const st = S.settings;
  return `<div class="r"><span>Labor (${t.hours} hr)</span><span>${money(t.labor)}</span></div>
  <div class="r"><span>Parts</span><span>${money(t.parts)}</span></div>
  ${t.fees ? `<div class="r"><span>Fees</span><span>${money(t.fees)}</span></div>` : ''}
  ${t.supplies ? `<div class="r"><span>Shop supplies</span><span>${money(t.supplies)}</span></div>` : ''}
  <div class="r"><span>Sales tax ${st.taxRate}%${j.taxExempt ? ' (exempt)' : ''}</span><span>${money(t.tax)}</span></div>
  <div class="r big"><span>Total</span><span>${money(t.total)}</span></div>
  ${t.paid ? `<div class="r"><span>Paid</span><span>${money(t.paid)}</span></div>` : ''}
  ${j.invoiceNo || t.paid ? `<div class="r bal${t.balance <= 0 ? ' zero' : ''}"><span>Balance</span><span>${money(t.balance)}</span></div>` : ''}
  ${t.parts ? `<div class="r small muted"><span>Parts profit</span><span>${money(t.parts - t.cost)}</span></div>` : ''}`;
}
function saveJob(j, full) { put('jobs', j); saved(); if (full) render(true); else { const el = $('#tots'); if (el) el.innerHTML = totalsBox(j, totals(j)); } }
const parseCodes = s => String(s || '').toUpperCase().split(/[\s,;]+/).filter(x => /^[PBCU][0-9A-F]{4}$/.test(x));
const dtc = c => REF.DTCS.find(d => d[0] === c);
function addCanned(j, l) {
  j.lines = j.lines || [];
  j.lines.push({ id: uid(), type: 'labor', desc: l.name, qty: +l.hours || 0, price: rateFor(l.kind) });
  (l.parts || []).forEach(p => j.lines.push({ id: uid(), type: 'part', desc: p[0], qty: 1, price: +p[1] || 0, cost: '' }));
  if (!j.title) j.title = l.name;
}
function jobText(j) {
  const t = totals(j), st = S.settings, c = byId('customers', j.customerId);
  return `Hi ${(c?.name || '').split(' ')[0] || 'there'}, this is ${st.bizName}. Here's the ${j.invoiceNo ? 'invoice' : 'estimate'} for your ${vehName(j.vehicleId)}:\n` +
    (j.lines || []).map(l => `- ${l.desc}: ${money((+l.qty || 0) * (+l.price || 0))}`).join('\n') +
    `\nTax: ${money(t.tax)}\nTotal: ${money(t.total)}` + (j.invoiceNo && t.paid ? `\nPaid: ${money(t.paid)}\nBalance: ${money(t.balance)}` : '') +
    (j.invoiceNo ? '' : `\nReply YES to approve and we'll get you on the schedule.`) + `\n${st.phone}`;
}
function printDoc(j, kind) {
  const t = totals(j), st = S.settings, c = byId('customers', j.customerId) || {}, v = byId('vehicles', j.vehicleId) || {};
  const isInv = kind === 'Invoice';
  $('#print').innerHTML = `<div class="doc"><div class="hd"><div><h1 style="font-family:'Saira Condensed',sans-serif">${esc(st.bizName)}</h1><div>${esc(st.legal)}</div><div>${esc(st.address)}</div><div>${esc(st.phone)}${st.email ? ' · ' + esc(st.email) : ''}</div></div>
   <div style="text-align:right"><h1 style="font-family:'Saira Condensed',sans-serif">${kind}</h1><div>${isInv ? 'Invoice ' + j.invoiceNo + '<br>' : ''}Repair order ${j.no}</div><div>${esc(fd(isInv ? j.invoiceDate : today()))}</div></div></div>
   <div class="two"><div><b>Customer</b><div>${esc(c.name || '')}</div><div>${esc(c.phone || '')}</div><div>${esc(c.address || j.location || '')}</div></div>
    <div><b>Vehicle</b><div>${esc(vehName(j.vehicleId))} ${esc(v.trim || '')}</div><div>${v.vin ? 'VIN ' + esc(v.vin) : ''}</div><div>${v.plate ? 'Plate ' + esc(v.plate) : ''}${j.mileageIn ? ' · Mileage ' + Number(j.mileageIn).toLocaleString() : ''}</div></div></div>
   ${j.complaint ? `<p><b>Concern:</b> ${esc(j.complaint)}</p>` : ''}${j.cause ? `<p><b>Cause:</b> ${esc(j.cause)}</p>` : ''}${j.correction ? `<p><b>Correction:</b> ${esc(j.correction)}</p>` : ''}
   <table><thead><tr><th>Description</th><th class="n">Qty/hrs</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>
   ${(j.lines || []).map(l => `<tr><td>${esc(l.desc)}${l.partNo ? ` <span style="color:#555">#${esc(l.partNo)}</span>` : ''}</td><td class="n">${esc(l.qty)}</td><td class="n">${money(l.price)}</td><td class="n">${money((+l.qty || 0) * (+l.price || 0))}</td></tr>`).join('')}</tbody></table>
   <div class="tt" style="margin-top:12px"><div><span>Labor</span><span>${money(t.labor)}</span></div><div><span>Parts</span><span>${money(t.parts)}</span></div>${t.fees ? `<div><span>Fees</span><span>${money(t.fees)}</span></div>` : ''}${t.supplies ? `<div><span>Shop supplies</span><span>${money(t.supplies)}</span></div>` : ''}<div><span>Sales tax</span><span>${money(t.tax)}</span></div><div class="g"><span>Total</span><span>${money(t.total)}</span></div>${isInv ? `<div><span>Paid</span><span>${money(t.paid)}</span></div><div class="g"><span>Balance due</span><span>${money(t.balance)}</span></div>` : ''}</div>
   ${j.recs ? `<p><b>Recommended:</b> ${esc(j.recs)}</p>` : ''}
   <p style="font-size:10pt;margin-top:18px">${esc(st.terms)}</p>
   ${isInv ? '' : `<div class="sig"><div>Customer approval signature</div><div>Date</div></div>`}</div>`;
  try { window.print(); } catch (e) { toast('Printing is blocked here. Use the live site.'); }
}

/* ---------- invoices ---------- */
PAGES.invoices = () => {
  const inv = invoiced();
  const F = { 'Open': j => invStatus(j) !== 'Paid', 'Overdue': j => invStatus(j) === 'Overdue', 'Paid': j => invStatus(j) === 'Paid', 'All': () => true };
  const list = inv.filter(F[ui.invF]).sort((a, b) => (b.invoiceNo || 0) - (a.invoiceNo || 0));
  const ag = [0, 0, 0, 0]; inv.forEach(j => { const b = totals(j).balance; if (b <= 0) return; const d = days(j.invoiceDate, today()); ag[d <= 30 ? 0 : d <= 60 ? 1 : d <= 90 ? 2 : 3] += b; });
  return `<div class="top"><div><h1>Invoices</h1><p>Create invoices from a job's ticket. Record payments there too.</p></div><button class="btn" data-act="csvInv">Export CSV</button></div>
  <div class="kpis"><div class="kpi"><span>Owed, 0 to 30 days</span><b>${money0(ag[0])}</b></div><div class="kpi${ag[1] ? ' hot' : ''}"><span>31 to 60 days</span><b>${money0(ag[1])}</b></div><div class="kpi${ag[2] ? ' hot' : ''}"><span>61 to 90 days</span><b>${money0(ag[2])}</b></div><div class="kpi${ag[3] ? ' hot' : ''}"><span>Over 90 days</span><b>${money0(ag[3])}</b></div></div>
  <div class="chips" style="margin-bottom:14px">${Object.keys(F).map(k => `<button data-act="invF" data-v="${k}" class="${ui.invF === k ? 'on' : ''}">${k} ${inv.filter(F[k]).length}</button>`).join('')}</div>
  ${list.length ? `<div class="tw"><table class="stack"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Vehicle</th><th class="n">Total</th><th class="n">Paid</th><th class="n">Balance</th><th class="n">Age</th><th>Status</th></tr></thead><tbody>
   ${list.map(j => { const t = totals(j), s = invStatus(j); return `<tr class="click" data-act="openJob" data-id="${j.id}">${td('Invoice', `<b>${j.invoiceNo}</b>`)}${td('Date', esc(fds(j.invoiceDate)))}${td('Customer', esc(custName(j.customerId)))}${td('Vehicle', esc(vehName(j.vehicleId)))}${td('Total', money(t.total), 'n')}${td('Paid', money(t.paid), 'n')}${td('Balance', money(t.balance), 'n')}${td('Age', s === 'Paid' ? '' : days(j.invoiceDate, today()) + ' d', 'n')}${td('Status', pill(s))}</tr>`; }).join('')}
  </tbody></table></div>` : empty('No invoices here.')}`;
};

/* ---------- schedule ---------- */
PAGES.schedule = () => {
  const base = new Date(); const dow = (base.getDay() + 6) % 7; base.setDate(base.getDate() - dow + ui.week * 7);
  const wk = [...Array(7)].map((_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return ymd(d); });
  const t = today();
  const unsched = S.jobs.filter(j => ACTIVE.includes(j.status) && !j.date);
  return `<div class="top"><div><h1>Schedule</h1><p>Week of ${fd(wk[0])}</p></div><div class="row"><button class="btn" data-act="week" data-v="-1">Previous</button><button class="btn" data-act="week" data-v="0">This week</button><button class="btn" data-act="week" data-v="1">Next</button><button class="btn pri" data-act="newJob">New job</button></div></div>
  <div class="week">${wk.map(d => { const js = S.jobs.filter(j => j.date === d && j.status !== 'Canceled').sort((a, b) => (a.time || '99').localeCompare(b.time || '99')); return `<div class="day${d === t ? ' today' : ''}"><h3><span>${pd(d).toLocaleDateString('en-US', { weekday: 'short' })}</span><span>${pd(d).getDate()}</span></h3>
   ${js.map(j => `<div class="ev k-${slug(j.kind)}" data-act="openJob" data-id="${j.id}"><b>${ft(j.time) || 'Any time'}</b>${esc(custName(j.customerId))}<div class="muted">${esc(vehName(j.vehicleId))}</div><div class="muted">${esc(j.title || j.kind)}</div><div class="muted">${esc(j.location || '')}</div></div>`).join('')}</div>`; }).join('')}</div>
  <section class="panel" style="margin-top:20px"><h2>Not scheduled yet</h2>${unsched.length ? jobTable(unsched) : empty('Every open job has a date.')}</section>`;
};

/* ---------- customers ---------- */
PAGES.customers = () => {
  const q = ui.custQ.toLowerCase();
  const list = S.customers.filter(c => !q || [c.name, c.phone, c.email, c.address, ...S.vehicles.filter(v => v.customerId === c.id).map(v => vehName(v.id) + ' ' + (v.plate || '') + ' ' + (v.vin || ''))].join(' ').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="top"><div><h1>Customers</h1><p>${S.customers.length} customers, ${S.vehicles.length} vehicles.</p></div><div class="row"><button class="btn" data-act="csvCust">Export CSV</button><button class="btn pri" data-act="custForm">New customer</button></div></div>
  <input class="search" type="search" placeholder="Search name, phone, vehicle, plate, VIN" value="${esc(ui.custQ)}" data-in="custQ" aria-label="Search customers" style="margin-bottom:14px">
  <div id="custList">${custTable(list)}</div>`;
};
function custTable(list) {
  if (!list.length) return empty('No customers match.');
  return `<div class="tw"><table class="stack"><thead><tr><th>Name</th><th>Phone</th><th>Vehicles</th><th class="n">Jobs</th><th>Last visit</th><th class="n">Owes</th></tr></thead><tbody>
  ${list.map(c => { const js = S.jobs.filter(j => j.customerId === c.id); const last = js.map(j => j.date || j.invoiceDate).filter(Boolean).sort().pop(); const owe = sum(js.filter(j => j.invoiceNo), j => Math.max(0, totals(j).balance)); return `<tr class="click" data-act="openCust" data-id="${c.id}">${td('Name', `<b>${esc(c.name)}</b>`)}${td('Phone', esc(c.phone || ''))}${td('Vehicles', esc(S.vehicles.filter(v => v.customerId === c.id).map(v => vehName(v.id)).join(', ')))}${td('Jobs', js.length, 'n')}${td('Last visit', esc(fds(last)))}${td('Owes', owe ? money(owe) : '', 'n')}</tr>`; }).join('')}
  </tbody></table></div>`;
}
PAGES.customer = () => {
  const c = byId('customers', cur.customer), vs = S.vehicles.filter(v => v.customerId === c.id), js = S.jobs.filter(j => j.customerId === c.id).sort((a, b) => (b.no || 0) - (a.no || 0));
  const spent = sum(js.filter(j => j.invoiceNo), j => totals(j).paid), owe = sum(js.filter(j => j.invoiceNo), j => Math.max(0, totals(j).balance));
  return `<div class="top"><div><a class="small muted" href="#customers">Customers</a><h1>${esc(c.name)}</h1><p>${tel(c.phone)}${c.email ? ' · ' + esc(c.email) : ''}</p></div>
   <div class="row"><button class="btn pri" data-act="newJobFor" data-cid="${c.id}">New job</button><button class="btn" data-act="custForm" data-id="${c.id}">Edit</button><button class="btn ghost danger" data-act="delCust" data-id="${c.id}">Delete</button></div></div>
  <div class="kpis"><div class="kpi"><span>Jobs</span><b>${js.length}</b></div><div class="kpi"><span>Paid to date</span><b>${money0(spent)}</b></div><div class="kpi${owe ? ' hot' : ''}"><span>Owes</span><b>${money(owe)}</b></div><div class="kpi"><span>Customer since</span><b style="font-size:24px">${c.created ? new Date(c.created).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : ''}</b></div></div>
  <div class="grid g2"><section class="panel"><h2>Details</h2><table><tbody><tr><th>Address</th><td>${esc(c.address || '')}</td></tr><tr><th>Email</th><td>${esc(c.email || '')}</td></tr><tr><th>Prefers</th><td>${esc(c.contactPref || '')}</td></tr><tr><th>Notes</th><td>${esc(c.notes || '')}</td></tr></tbody></table></section>
   <section class="panel"><div class="ph"><h2>Vehicles</h2><button class="btn sm" data-act="vehForm" data-cid="${c.id}">Add vehicle</button></div>
    ${vs.length ? `<div class="list">${vs.map(v => { const d = dueFor(v).filter(x => x.status === 'Due' || x.status === 'Soon'); return `<div class="item click" data-act="openVeh" data-id="${v.id}" style="cursor:pointer"><div><b>${esc(vehName(v.id))}</b> <span class="muted small">${esc(v.trim || '')}</span><div class="small muted">${v.plate ? 'Plate ' + esc(v.plate) + ' · ' : ''}${v.mileage ? Number(v.mileage).toLocaleString() + ' mi' : ''}${v.vin ? ' · VIN ' + esc(v.vin) : ''}</div></div>${d.length ? pill('Due') : ''}</div>`; }).join('')}</div>` : empty('No vehicles yet.')}</section></div>
  <section class="panel" style="margin-top:20px"><h2>Job history</h2>${js.length ? jobTable(js) : empty('No jobs yet.')}</section>`;
};
function custForm(id, forJob) {
  const c = id ? byId('customers', id) : {};
  drawer(id ? 'Edit customer' : 'New customer', `<form data-form="cust" class="form" data-id="${esc(id || '')}" data-for="${esc(forJob || '')}">
   ${field('name', 'Name', c.name, 'text', 'required full')}${field('phone', 'Phone', c.phone, 'tel')}${field('email', 'Email', c.email, 'email')}
   ${field('address', 'Address', c.address, 'text', 'full')}
   <label class="f">Prefers<select name="contactPref">${['Text', 'Call', 'Email'].map(x => opt(x, x, c.contactPref || 'Text')).join('')}</select></label>
   ${area('notes', 'Notes', c.notes)}<div class="full"><button class="btn pri">Save customer</button></div></form>`);
}

/* ---------- vehicles ---------- */
PAGES.vehicle = () => {
  const v = byId('vehicles', cur.vehicle), c = byId('customers', v.customerId) || {}, js = S.jobs.filter(j => j.vehicleId === v.id).sort((a, b) => (b.no || 0) - (a.no || 0));
  const due = dueFor(v), nh = ui.nhtsa[v.id] || {};
  return `<div class="top"><div><a class="small muted" href="#customer" data-act="openCust" data-id="${c.id}">${esc(c.name || 'Customer')}</a><h1>${esc(vehName(v.id))} <span class="muted" style="font-size:.6em">${esc(v.trim || '')}</span></h1><p>${v.vin ? 'VIN ' + esc(v.vin) : 'No VIN on file'}${v.plate ? ' · Plate ' + esc(v.plate) : ''}</p></div>
   <div class="row"><button class="btn pri" data-act="newJobFor" data-cid="${c.id}" data-vid="${v.id}">New job</button><button class="btn" data-act="vehForm" data-id="${v.id}" data-cid="${c.id}">Edit</button><button class="btn ghost danger" data-act="delVeh" data-id="${v.id}">Delete</button></div></div>
  <div class="grid g2">
   <section class="panel"><h2>Details</h2><table><tbody>${[['Engine', v.engine], ['Drive', v.drive], ['Fuel', v.fuel], ['Body', v.body], ['Color', v.color], ['Mileage', v.mileage ? Number(v.mileage).toLocaleString() + ' mi' : ''], ['Notes', v.notes]].map(r => `<tr><th>${r[0]}</th><td>${esc(r[1] || '')}</td></tr>`).join('')}</tbody></table></section>
   <section class="panel"><div class="ph"><h2>Maintenance due</h2><span class="small muted">From this vehicle's invoices</span></div>
    <div class="tw"><table><thead><tr><th>Item</th><th>Last done</th><th>Next due</th><th>Status</th></tr></thead><tbody>${due.map(d => `<tr><td>${esc(d.name)}</td><td>${d.last ? esc(fds(d.last.date)) + (d.last.miles ? '<div class="small muted">' + Number(d.last.miles).toLocaleString() + ' mi</div>' : '') : '<span class="muted">No record</span>'}</td><td class="small">${d.dueDate ? esc(fds(d.dueDate)) : ''}${d.dueMiles ? '<div class="muted">' + Number(d.dueMiles).toLocaleString() + ' mi</div>' : ''}</td><td>${d.status === 'No record' ? '' : pill(d.status)}</td></tr>`).join('')}</tbody></table></div></section>
   <section class="panel"><div class="ph"><h2>Safety recalls</h2><button class="btn sm" data-act="recalls" data-id="${v.id}" ${v.year && v.make && v.model ? '' : 'disabled'}>${nh.recalls ? 'Refresh' : 'Check NHTSA'}</button></div>
    ${nh.recallErr ? `<p class="msg bad">${esc(nh.recallErr)}</p>` : nh.recalls ? (nh.recalls.length ? `<div class="list">${nh.recalls.map(r => `<details class="item" style="display:block"><summary><b>${esc(r.Component || '')}</b> <span class="small muted">${esc(r.NHTSACampaignNumber || '')} · ${esc(r.ReportReceivedDate || '')}</span></summary><p class="small">${esc(r.Summary || '')}</p><p class="small"><b>Remedy:</b> ${esc(r.Remedy || '')}</p></details>`).join('')}</div>` : '<p>No recalls found for this year, make and model.</p>') : `<p class="muted small" style="margin:0">Looks up open recall campaigns for the year, make and model. The owner can check a specific VIN at nhtsa.gov/recalls.</p>`}</section>
   <section class="panel"><div class="ph"><h2>Common complaints</h2><button class="btn sm" data-act="complaints" data-id="${v.id}" ${v.year && v.make && v.model ? '' : 'disabled'}>${nh.comp ? 'Refresh' : 'Check NHTSA'}</button></div>
    ${nh.compErr ? `<p class="msg bad">${esc(nh.compErr)}</p>` : nh.comp ? (nh.comp.length ? `<p class="small muted" style="margin-top:0">Owner complaints filed with NHTSA, by component.</p><div class="bars">${nh.comp.map(x => `<div class="bar" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto"><span class="small">${esc(x[0])}</span><div class="t"><i style="width:${(x[1] / nh.comp[0][1] * 100).toFixed(1)}%"></i></div><b>${x[1]}</b></div>`).join('')}</div>` : '<p>No complaints on file.</p>') : `<p class="muted small" style="margin:0">Shows what owners of this model report most, a quick hint at known problem areas.</p>`}</section>
  </div>
  <section class="panel" style="margin-top:20px"><h2>Service history</h2>${js.length ? jobTable(js) : empty('No jobs for this vehicle yet.')}</section>`;
};
function vehForm(id, cid, forJob) {
  const v = id ? byId('vehicles', id) : {};
  drawer(id ? 'Edit vehicle' : 'New vehicle', `<form data-form="veh" class="form" data-id="${esc(id || '')}" data-cid="${esc(cid || v.customerId || '')}" data-for="${esc(forJob || '')}">
   <label class="f full">VIN<div class="row" style="flex-wrap:nowrap"><input name="vin" value="${esc(v.vin)}" maxlength="17" style="text-transform:uppercase" placeholder="17 characters"><button type="button" class="btn" data-act="decode">Decode</button></div></label>
   <p class="msg full" id="vinMsg" style="margin:0"></p>
   ${field('year', 'Year', v.year, 'number')}${field('make', 'Make', v.make)}${field('model', 'Model', v.model)}${field('trim', 'Trim', v.trim)}
   ${field('engine', 'Engine', v.engine)}${field('drive', 'Drive', v.drive)}${field('fuel', 'Fuel', v.fuel)}${field('body', 'Body style', v.body)}
   ${field('plate', 'Plate', v.plate)}${field('color', 'Color', v.color)}${field('mileage', 'Current mileage', v.mileage, 'number')}
   ${area('notes', 'Notes', v.notes)}<div class="full"><button class="btn pri">Save vehicle</button></div></form>`);
}
async function decodeVin(f) {
  const vin = f.vin.value.trim().toUpperCase(), m = $('#vinMsg');
  if (vin.length !== 17) { m.className = 'msg bad full'; m.textContent = 'A VIN is 17 characters.'; return; }
  m.className = 'msg full'; m.textContent = 'Decoding…';
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`).then(r => r.json());
    const x = r.Results?.[0] || {};
    if (!x.Make) throw new Error(x.ErrorText || 'No match');
    const eng = [x.DisplacementL ? (+x.DisplacementL).toFixed(1) + 'L' : '', x.EngineCylinders ? x.EngineCylinders + '-cyl' : '', x.EngineModel || ''].filter(Boolean).join(' ');
    const set = (k, val) => { if (val && f[k]) f[k].value = val; };
    set('vin', vin); set('year', x.ModelYear); set('make', x.Make); set('model', x.Model); set('trim', x.Trim || x.Series); set('engine', eng); set('drive', x.DriveType); set('fuel', x.FuelTypePrimary); set('body', x.BodyClass);
    m.textContent = `Decoded: ${x.ModelYear} ${x.Make} ${x.Model}`;
  } catch (e) { m.className = 'msg bad full'; m.textContent = e instanceof TypeError ? 'Could not reach NHTSA from here. VIN decoding works on the live site.' : 'Could not decode: ' + e.message; }
}
async function nhtsa(id, what) {
  const v = byId('vehicles', id), o = ui.nhtsa[id] = ui.nhtsa[id] || {};
  const q = `make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(v.model)}&modelYear=${encodeURIComponent(v.year)}`;
  try {
    if (what === 'recalls') { const r = await fetch('https://api.nhtsa.gov/recalls/recallsByVehicle?' + q).then(r => r.json()); o.recalls = r.results || []; o.recallErr = ''; }
    else { const r = await fetch('https://api.nhtsa.gov/complaints/complaintsByVehicle?' + q).then(r => r.json()); const m = {}; (r.results || []).forEach(x => String(x.components || 'Unknown').split(',').forEach(k => { k = k.trim(); m[k] = (m[k] || 0) + 1; })); o.comp = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8); o.compErr = ''; }
  } catch (e) { o[what === 'recalls' ? 'recallErr' : 'compErr'] = 'Could not reach NHTSA from here. It works on the live site.'; }
  render(true);
}

/* ---------- maintenance due ---------- */
function dueFor(v) {
  const t = today(), ints = S.settings.intervals || REF.INTERVALS;
  const done = S.jobs.filter(j => j.vehicleId === v.id && ['Done', 'Invoiced', 'Paid'].includes(j.status));
  const miles = Math.max(+v.mileage || 0, ...done.map(j => +j.mileageIn || 0));
  return ints.map(iv => {
    const re = new RegExp(iv.match || iv.name, 'i');
    const hit = done.filter(j => (j.lines || []).some(l => re.test(l.desc || ''))).map(j => ({ date: j.date || j.invoiceDate, miles: +j.mileageIn || 0 })).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
    if (!hit) return { name: iv.name, status: 'No record' };
    const dueMiles = +iv.miles && hit.miles ? hit.miles + +iv.miles : 0, dueDate = +iv.months && hit.date ? addMonths(hit.date, +iv.months) : '';
    let status = 'OK';
    if ((dueMiles && miles >= dueMiles) || (dueDate && t >= dueDate)) status = 'Due';
    else if ((dueMiles && miles >= dueMiles - 500) || (dueDate && t >= addDays(dueDate, -30))) status = 'Soon';
    return { name: iv.name, last: hit, dueMiles, dueDate, status };
  });
}
function dueList() { return S.vehicles.map(v => ({ v, items: dueFor(v).filter(d => d.status === 'Due' || d.status === 'Soon') })).filter(x => x.items.length); }
PAGES.reminders = () => {
  const list = dueList();
  return `<div class="top"><div><h1>Service reminders</h1><p>Vehicles due or nearly due, based on the intervals in Settings and each vehicle's invoices.</p></div></div>
  ${list.length ? `<div class="tw"><table class="stack"><thead><tr><th>Customer</th><th>Vehicle</th><th>Due</th><th>Last reminded</th><th></th></tr></thead><tbody>
  ${list.map(x => { const c = byId('customers', x.v.customerId) || {}; return `<tr>${td('Customer', `<b>${esc(c.name || '')}</b><div class="small">${tel(c.phone)}</div>`)}${td('Vehicle', esc(vehName(x.v.id)))}${td('Due', x.items.map(i => `${esc(i.name)} ${pill(i.status)}`).join('<br>'))}${td('Last reminded', esc(fds(x.v.remindedAt) || 'Never'))}<td><div class="row"><button class="btn sm" data-act="remText" data-id="${x.v.id}">Copy text</button><button class="btn sm ghost" data-act="reminded" data-id="${x.v.id}">Mark sent</button></div></td></tr>`; }).join('')}
  </tbody></table></div>` : empty('Nobody is due yet. As invoices with oil changes, filters and other maintenance pile up, due dates show here.')}`;
};

/* ---------- parts ---------- */
PAGES.parts = () => {
  const q = ui.partQ.toLowerCase();
  const list = S.parts.filter(p => !q || [p.name, p.partNo, p.location, p.supplier].join(' ').toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  const val = sum(S.parts, p => (+p.qty || 0) * (+p.cost || 0)), low = S.parts.filter(p => (+p.qty || 0) <= (+p.min || 0)).length;
  return `<div class="top"><div><h1>Parts on hand</h1><p>Stock on the van and in the garage. Invoicing a job takes its stocked parts out of inventory.</p></div><div class="row"><button class="btn" data-act="csvParts">Export CSV</button><button class="btn pri" data-act="partForm">New part</button></div></div>
  <div class="kpis"><div class="kpi"><span>Items</span><b>${S.parts.length}</b></div><div class="kpi"><span>Inventory at cost</span><b>${money0(val)}</b></div><div class="kpi${low ? ' hot' : ''}"><span>At or below minimum</span><b>${low}</b></div></div>
  <input class="search" type="search" placeholder="Search parts" value="${esc(ui.partQ)}" data-in="partQ" aria-label="Search parts" style="margin-bottom:14px">
  <div id="partList">${list.length ? `<div class="tw"><table class="stack"><thead><tr><th>Part</th><th>Part number</th><th>Where</th><th class="n">On hand</th><th class="n">Min</th><th class="n">Cost</th><th class="n">Price</th><th class="n">Margin</th></tr></thead><tbody>
  ${list.map(p => { const low = (+p.qty || 0) <= (+p.min || 0), mg = +p.price ? ((p.price - p.cost) / p.price * 100).toFixed(0) + '%' : ''; return `<tr class="${low ? 'low' : ''}">${td('Part', `<a href="#parts" data-act="partForm" data-id="${p.id}"><b>${esc(p.name)}</b></a>${p.supplier ? `<div class="small muted">${esc(p.supplier)}</div>` : ''}`)}${td('Part number', esc(p.partNo || ''))}${td('Where', esc(p.location || ''))}${td('On hand', `<span class="row" style="justify-content:flex-end;flex-wrap:nowrap"><button class="btn sm" data-act="qty" data-id="${p.id}" data-v="-1" aria-label="One less">−</button><b style="min-width:28px;text-align:center">${p.qty}</b><button class="btn sm" data-act="qty" data-id="${p.id}" data-v="1" aria-label="One more">+</button></span>`, 'n')}${td('Min', esc(p.min), 'n')}${td('Cost', money(p.cost), 'n')}${td('Price', money(p.price), 'n')}${td('Margin', mg, 'n')}</tr>`; }).join('')}
  </tbody></table></div>` : empty('No parts match.')}</div>`;
};
function partForm(id) {
  const p = id ? byId('parts', id) : { location: 'Van', qty: 0, min: 1 };
  drawer(id ? 'Edit part' : 'New part', `<form data-form="part" class="form" data-id="${esc(id || '')}">
   ${field('name', 'Part', p.name, 'text', 'required full')}${field('partNo', 'Part number', p.partNo)}${field('supplier', 'Supplier', p.supplier)}
   <label class="f">Where<select name="location">${['Van', 'Garage', 'Other'].map(x => opt(x, x, p.location)).join('')}</select></label>
   ${field('qty', 'On hand', p.qty, 'number')}${field('min', 'Reorder at', p.min, 'number')}${field('cost', 'Your cost', p.cost, 'number', 'step="0.01"')}${field('price', 'Sell price', p.price, 'number', 'step="0.01"')}
   <div class="full row"><button class="btn pri">Save part</button>${id ? `<button type="button" class="btn ghost danger" data-act="delPart" data-id="${id}">Delete</button>` : ''}</div></form>`);
}

/* ---------- labor guide ---------- */
PAGES.labor = () => {
  const list = S.labor.filter(l => ui.labK === 'All' || l.kind === ui.labK).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  return `<div class="top"><div><h1>Labor guide</h1><p>Your common jobs with hours and parts. Add one to a ticket in one click from the job page. Starter times and prices are placeholders; set your own.</p></div><button class="btn pri" data-act="laborForm">New common job</button></div>
  <div class="chips" style="margin-bottom:14px">${['All'].concat(KINDS).map(k => `<button data-act="labK" data-v="${k}" class="${ui.labK === k ? 'on' : ''}">${k}</button>`).join('')}</div>
  ${list.length ? `<div class="tw"><table class="stack"><thead><tr><th>Job</th><th>Type</th><th class="n">Hours</th><th>Parts</th><th class="n">Est. total before tax</th></tr></thead><tbody>
  ${list.map(l => { const pt = sum(l.parts || [], p => p[1]); return `<tr class="click" data-act="laborForm" data-id="${l.id}">${td('Job', `<b>${esc(l.name)}</b>`)}${td('Type', kindTag(l.kind))}${td('Hours', l.hours, 'n')}${td('Parts', esc((l.parts || []).map(p => p[0]).join(', ')) || '<span class="muted">Labor only</span>')}${td('Est. total', money(l.hours * rateFor(l.kind) + pt), 'n')}</tr>`; }).join('')}
  </tbody></table></div>` : empty('No common jobs yet.')}`;
};
function laborForm(id) {
  const l = id ? byId('labor', id) : { kind: 'Mechanical', hours: 1, parts: [] };
  drawer(id ? 'Edit common job' : 'New common job', `<form data-form="labor" class="form" data-id="${esc(id || '')}">
   ${field('name', 'Job', l.name, 'text', 'required full')}<label class="f">Type<select name="kind">${KINDS.map(k => opt(k, k, l.kind)).join('')}</select></label>${field('hours', 'Labor hours', l.hours, 'number', 'step="0.1"')}
   <label class="f full">Parts, one per line as description, price<textarea name="parts" style="min-height:140px" placeholder="Brake pads, 55">${esc((l.parts || []).map(p => p[0] + ', ' + p[1]).join('\n'))}</textarea></label>
   <div class="full row"><button class="btn pri">Save</button>${id ? `<button type="button" class="btn ghost danger" data-act="delLabor" data-id="${id}">Delete</button>` : ''}</div></form>`);
}

/* ---------- trouble codes ---------- */
PAGES.codes = () => `<div class="top"><div><h1>Trouble codes</h1><p>Generic OBD-II codes with the usual parts to test first. Codes starting P1, and most B, C and U codes, are manufacturer-specific.</p></div></div>
  <input class="search" type="search" placeholder="Code or words, like P0420 or misfire" value="${esc(ui.dtcQ)}" data-in="dtcQ" aria-label="Search trouble codes" style="margin-bottom:10px;max-width:440px">
  <div id="dtcList">${dtcList()}</div>`;
function dtcList() {
  const qs = ui.dtcQ.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const list = REF.DTCS.filter(d => !qs.length || qs.every(q => (d[0] + ' ' + d[1] + ' ' + d[2]).toLowerCase().includes(q)) || qs.includes(d[0].toLowerCase()));
  return list.length ? list.slice(0, 80).map(d => `<div class="dtc"><b>${d[0]}</b><div>${esc(d[1])}<p>Check: ${esc(d[2])}</p></div></div>`).join('') + (list.length > 80 ? `<p class="muted">${list.length - 80} more; narrow the search.</p>` : '') : empty('No generic code matches. A P1xxx code is set by the manufacturer; look it up in the factory service information.');
}

/* ---------- reports ---------- */
PAGES.reports = () => {
  const t = today(), y = t.slice(0, 4), m = t.slice(0, 7);
  const lm = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return ymd(d).slice(0, 7); })();
  const P = { month: ['This month', d => d.slice(0, 7) === m], last: ['Last month', d => d.slice(0, 7) === lm], year: ['This year', d => d.slice(0, 4) === y], '12m': ['Last 12 months', d => d > addMonths(t, -12)], all: ['All time', () => true] };
  const inP = d => !!d && P[ui.rep][1](d);
  const inv = invoiced().filter(j => inP(j.invoiceDate)), tt = inv.map(j => ({ j, t: totals(j) }));
  const sales = sum(tt, x => x.t.total), coll = sum(allPayments().filter(p => inP(p.date)), p => p.amount), tax = sum(tt, x => x.t.tax), taxable = sum(tt, x => x.t.tax ? x.t.sub : 0);
  const gp = sum(tt, x => x.t.parts - x.t.cost), hrs = sum(tt, x => x.t.hours), lab = sum(tt, x => x.t.labor);
  const byK = KINDS.map(k => [k, sum(tt.filter(x => x.j.kind === k), x => x.t.sub)]), mk = Math.max(...byK.map(x => x[1]), 1);
  const cust = {}; tt.forEach(x => { cust[x.j.customerId] = (cust[x.j.customerId] || 0) + x.t.total; });
  const top = Object.entries(cust).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const months = []; for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ymd(d).slice(0, 7)); }
  const mv = months.map(k => sum(invoiced().filter(j => (j.invoiceDate || '').slice(0, 7) === k), j => totals(j).sub)), mx = Math.max(...mv, 1);
  return `<div class="top"><div><h1>Reports</h1><p>${P[ui.rep][0]}: invoices by invoice date, payments by payment date.</p></div><button class="btn" data-act="csvInv">Export invoices CSV</button></div>
  <div class="chips" style="margin-bottom:16px">${Object.keys(P).map(k => `<button data-act="rep" data-v="${k}" class="${ui.rep === k ? 'on' : ''}">${P[k][0]}</button>`).join('')}</div>
  <div class="kpis"><div class="kpi"><span>Invoiced</span><b>${money0(sales)}</b></div><div class="kpi"><span>Collected</span><b>${money0(coll)}</b></div><div class="kpi"><span>Invoices</span><b>${inv.length}</b></div><div class="kpi"><span>Average ticket</span><b>${money0(inv.length ? sales / inv.length : 0)}</b></div><div class="kpi"><span>Labor hours sold</span><b>${hrs.toFixed(1)}</b></div><div class="kpi"><span>Effective labor rate</span><b>${money0(hrs ? lab / hrs : 0)}</b></div><div class="kpi"><span>Parts profit</span><b>${money0(gp)}</b></div></div>
  <div class="grid g2">
   <section class="panel"><h2>Sales tax for the period</h2><table><tbody><tr><th>Taxable sales</th><td class="n">${money(taxable)}</td></tr><tr><th>Sales tax collected</th><td class="n"><b>${money(tax)}</b></td></tr><tr><th>Rate in Settings</th><td class="n">${S.settings.taxRate}%</td></tr></tbody></table><p class="small muted">Use these numbers for the Florida sales tax return (DR-15). Confirm the rate for where each job was done.</p></section>
   <section class="panel"><h2>Sales by type of service</h2><div class="bars">${byK.map(x => `<div class="bar" style="grid-template-columns:150px minmax(0,1fr) auto"><span class="kind k-${slug(x[0])}">${x[0]}</span><div class="t"><i style="width:${(x[1] / mk * 100).toFixed(1)}%"></i></div><b>${money0(x[1])}</b></div>`).join('')}</div><p class="small muted">Before tax.</p></section>
   <section class="panel"><h2>Invoiced by month, last 12</h2><div class="bars">${months.map((k, i) => `<div class="bar${i === 11 ? ' cur' : ''}"><span>${pd(k + '-01').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })}</span><div class="t"><i style="width:${(mv[i] / mx * 100).toFixed(1)}%"></i></div><b>${money0(mv[i])}</b></div>`).join('')}</div></section>
   <section class="panel"><h2>Top customers</h2>${top.length ? `<table><tbody>${top.map(c => `<tr class="click" data-act="openCust" data-id="${c[0]}"><td>${esc(custName(c[0]))}</td><td class="n">${money(c[1])}</td></tr>`).join('')}</tbody></table>` : empty('No invoices in this period.')}</section>
  </div>`;
};

/* ---------- settings ---------- */
PAGES.settings = () => {
  const s = S.settings;
  return `<div class="top"><div><h1>Settings</h1><p>${db ? `Connected to Firebase as ${esc(user.email)}.` : 'Demo mode: data is saved in this browser only.'}</p></div></div>
  <div class="grid g2">
   <section class="panel"><h2>Business (prints on estimates and invoices)</h2><form data-form="settings" class="form">
    ${field('bizName', 'Business name', s.bizName)}${field('legal', 'Legal name', s.legal)}${field('phone', 'Phone', s.phone)}${field('email', 'Email', s.email)}${field('address', 'Address', s.address, 'text', 'full')}
    ${area('terms', 'Invoice terms and footer', s.terms)}<div class="full"><button class="btn pri">Save</button></div></form></section>
   <section class="panel"><h2>Rates, tax and numbering</h2><form data-form="settings" class="form">
    ${field('rateBody', 'Body labor per hour', s.rateBody, 'number', 'step="0.01"')}${field('rateMech', 'Mechanical labor per hour', s.rateMech, 'number', 'step="0.01"')}${field('rateMaint', 'Maintenance labor per hour', s.rateMaint, 'number', 'step="0.01"')}${field('tripFee', 'Service call fee', s.tripFee, 'number', 'step="0.01"')}
    ${field('taxRate', 'Sales tax rate %', s.taxRate, 'number', 'step="0.01"')}
    <label class="f">How tax applies<select name="taxRule">${[['fl', 'Florida: whole invoice when parts are supplied'], ['parts', 'Parts only'], ['none', 'No tax']].map(o => opt(o[0], o[1], s.taxRule)).join('')}</select></label>
    ${field('suppliesPct', 'Shop supplies % of labor', s.suppliesPct, 'number', 'step="0.1"')}${field('suppliesCap', 'Shop supplies cap $', s.suppliesCap, 'number', 'step="0.01"')}
    ${field('nextRO', 'Next repair order #', s.nextRO, 'number')}${field('nextInv', 'Next invoice #', s.nextInv, 'number')}
    <p class="small muted full" style="margin:0">Duval County is 7.5% (6% state plus 1.5% county). Under Florida's rule, when you supply parts the whole repair charge, labor included, is taxable; labor-only work is not. Check with your accountant.</p>
    <div class="full"><button class="btn pri">Save</button></div></form></section>
   <section class="panel"><h2>Maintenance intervals</h2><p class="small muted" style="margin-top:0">Used for Reminders and each vehicle's Maintenance due. Typical values; the owner's manual wins. Leave miles or months at 0 to ignore it.</p>
    <form data-form="intervals"><div class="tw"><table><thead><tr><th>Item</th><th class="n">Miles</th><th class="n">Months</th></tr></thead><tbody>
    ${(s.intervals || []).map((iv, i) => `<tr><td>${esc(iv.name)}</td><td class="n"><input type="number" name="m${i}" value="${esc(iv.miles)}" style="width:100px" aria-label="${esc(iv.name)} miles"></td><td class="n"><input type="number" name="t${i}" value="${esc(iv.months)}" style="width:80px" aria-label="${esc(iv.name)} months"></td></tr>`).join('')}
    </tbody></table></div><button class="btn pri" style="margin-top:12px">Save intervals</button></form></section>
   <section class="panel"><h2>Data</h2>
    <p class="small muted" style="margin-top:0">Download a full backup regularly. A backup file can be loaded back here, including into the live database.</p>
    <div class="row"><button class="btn" data-act="backup">Download backup</button><label class="btn" style="cursor:pointer">Load backup<input type="file" accept=".json,application/json" data-ch="restore" style="display:none"></label></div>
    <p class="small muted">Admins: ${ADMINS.length ? esc(ADMINS.join(', ')) : 'none set yet (firebase-config.js)'}</p>
    ${db ? '' : `<div class="row" style="margin-top:12px"><button class="btn ghost danger" data-act="wipe">${ui.wipeArm ? 'Click again to erase everything' : 'Erase all data'}</button><button class="btn ghost" data-act="reseed">Load sample data</button></div>`}</section>
  </div>`;
};

/* ================= ACTIONS ================= */
const A = {
  demo() { demo = true; if (!loadLocal()) { seed(); saveLocal(); } if (!location.hash) location.hash = 'dashboard'; boot(); },
  google() { firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e => showLogin(e.message)); },
  async signout() { if (db || user) { await firebase.auth().signOut(); } else { booted = false; showLogin(); } },
  close: closeDrawer, dimclose(el, e) { if (e.target === el) closeDrawer(); },
  newJob() { const j = newJob(); openJob(j.id); },
  newJobFor(el) { const j = newJob({ customerId: el.dataset.cid, vehicleId: el.dataset.vid || (S.vehicles.filter(v => v.customerId === el.dataset.cid).length === 1 ? S.vehicles.find(v => v.customerId === el.dataset.cid).id : '') }); openJob(j.id); },
  openJob(el) { openJob(el.dataset.id); },
  openCust(el) { cur.customer = el.dataset.id; closeDrawer(); nav('customer'); },
  openVeh(el) { cur.vehicle = el.dataset.id; nav('vehicle'); },
  jobF(el) { ui.jobF = el.dataset.v; render(true); }, jobK(el) { ui.jobK = el.dataset.v; render(true); },
  invF(el) { ui.invF = el.dataset.v; render(true); }, rep(el) { ui.rep = el.dataset.v; render(true); },
  labK(el) { ui.labK = el.dataset.v; render(true); }, reqF(el) { ui.reqF = el.dataset.v; render(true); },
  week(el) { ui.week = +el.dataset.v === 0 ? 0 : ui.week + +el.dataset.v; render(true); },
  newReq: reqForm,
  convertReq(el) { const r = byId('requests', el.dataset.id); if (r) convertRequest(r); },
  reqStatus(el) { const r = byId('requests', el.dataset.id); r.status = el.dataset.v; put('requests', r); render(true); },
  delReq(el) { del('requests', el.dataset.id); render(true); },
  custForm(el) { custForm(el.dataset.id, el.dataset.for); },
  vehForm(el) { vehForm(el.dataset.id, el.dataset.cid, el.dataset.for); },
  decode(el) { decodeVin(el.closest('form')); },
  delCust(el) { if (S.jobs.some(j => j.customerId === el.dataset.id)) return toast('This customer has jobs. Delete those first.'); S.vehicles.filter(v => v.customerId === el.dataset.id).forEach(v => del('vehicles', v.id)); del('customers', el.dataset.id); nav('customers'); },
  delVeh(el) { if (S.jobs.some(j => j.vehicleId === el.dataset.id)) return toast('This vehicle has jobs. Keep it for the history.'); const c = byId('vehicles', el.dataset.id).customerId; del('vehicles', el.dataset.id); cur.customer = c; nav('customer'); },
  recalls(el) { el.textContent = 'Checking…'; nhtsa(el.dataset.id, 'recalls'); },
  complaints(el) { el.textContent = 'Checking…'; nhtsa(el.dataset.id, 'complaints'); },
  jobKind(el) { const j = byId('jobs', cur.job), old = rateFor(j.kind); j.kind = el.dataset.v; const nw = rateFor(j.kind); (j.lines || []).forEach(l => { if (l.type === 'labor' && +l.price === old) l.price = nw; }); saveJob(j, true); },
  addLine(el) {
    const j = byId('jobs', cur.job), st = S.settings, v = el.dataset.v; j.lines = j.lines || [];
    j.lines.push(v === 'labor' ? { id: uid(), type: 'labor', desc: 'Labor', qty: 1, price: rateFor(byId('jobs', cur.job).kind) } : v === 'part' ? { id: uid(), type: 'part', desc: '', qty: 1, price: 0, cost: '' } : v === 'trip' ? { id: uid(), type: 'fee', desc: 'Mobile service call', qty: 1, price: +st.tripFee || 0 } : { id: uid(), type: 'fee', desc: '', qty: 1, price: 0 });
    saveJob(j, true);
  },
  rmLine(el) { const j = byId('jobs', cur.job); j.lines.splice(+el.dataset.i, 1); saveJob(j, true); },
  approve() { const j = byId('jobs', cur.job); j.approvedAt = today(); j.approvedHow = j.approvedHow || 'Phone'; if (j.status === 'Estimate') j.status = 'Approved'; saveJob(j, true); toast('Marked approved'); },
  unapprove() { const j = byId('jobs', cur.job); j.approvedAt = ''; if (j.status === 'Approved') j.status = 'Estimate'; saveJob(j, true); },
  invoice() {
    const j = byId('jobs', cur.job);
    if (!(j.lines || []).length) return toast('Add parts or labor first.');
    if (!j.customerId) return toast('Choose a customer first.');
    j.invoiceNo = nextNo('nextInv'); j.invoiceDate = today();
    if (!j.stockOut) { (j.lines || []).forEach(l => { const p = l.partId && byId('parts', l.partId); if (p) { p.qty = (+p.qty || 0) - (+l.qty || 0); put('parts', p); } }); j.stockOut = true; }
    const v = byId('vehicles', j.vehicleId); if (v && +j.mileageIn > (+v.mileage || 0)) { v.mileage = +j.mileageIn; put('vehicles', v); }
    j.status = totals(j).balance <= 0 ? 'Paid' : 'Invoiced'; saveJob(j, true); toast('Invoice ' + j.invoiceNo + ' created');
  },
  printDoc(el) { printDoc(byId('jobs', cur.job), el.dataset.v); },
  textJob() { copy(jobText(byId('jobs', cur.job))); },
  delJob(el) { if (!el.dataset.armed) { el.dataset.armed = 1; el.textContent = 'Click again to delete'; return; } del('jobs', cur.job); nav('jobs'); },
  rmPay(el) { const j = byId('jobs', cur.job); j.payments = j.payments.filter(p => p.id !== el.dataset.id); if (j.status === 'Paid' && totals(j).balance > 0) j.status = 'Invoiced'; saveJob(j, true); },
  qty(el) { const p = byId('parts', el.dataset.id); p.qty = (+p.qty || 0) + +el.dataset.v; put('parts', p); render(true); },
  partForm(el) { partForm(el.dataset.id); }, delPart(el) { del('parts', el.dataset.id); closeDrawer(); render(true); },
  laborForm(el) { laborForm(el.dataset.id); }, delLabor(el) { del('labor', el.dataset.id); closeDrawer(); render(true); },
  remText(el) { const v = byId('vehicles', el.dataset.id), c = byId('customers', v.customerId) || {}, it = dueFor(v).filter(d => d.status === 'Due' || d.status === 'Soon').map(d => d.name.toLowerCase()); copy(`Hi ${(c.name || '').split(' ')[0] || 'there'}, this is ${S.settings.bizName}. Your ${vehName(v.id)} is due for ${it.join(', ').replace(/, ([^,]*)$/, ' and $1')}. We come to you. Reply here or call ${S.settings.phone} to set a time.`); },
  reminded(el) { const v = byId('vehicles', el.dataset.id); v.remindedAt = today(); put('vehicles', v); render(true); },
  backup() { download(`accufix-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); },
  wipe(el) { if (!ui.wipeArm) { ui.wipeArm = true; render(true); return; } ui.wipeArm = false; COLS.forEach(c => S[c] = []); S.settings = { ...DEF }; saveLocal(); render(true); toast('All data erased'); },
  reseed() { seed(); saveLocal(); render(true); toast('Sample data loaded'); },
  csvInv() { download(`accufix-invoices-${today()}.csv`, csv([['Invoice', 'Date', 'RO', 'Customer', 'Vehicle', 'Type', 'Labor', 'Parts', 'Fees', 'Supplies', 'Tax', 'Total', 'Paid', 'Balance', 'Status']].concat(invoiced().map(j => { const t = totals(j); return [j.invoiceNo, j.invoiceDate, j.no, custName(j.customerId), vehName(j.vehicleId), j.kind, t.labor, t.parts, t.fees, t.supplies, t.tax, t.total, t.paid, t.balance, invStatus(j)]; }))), 'text/csv'); },
  csvCust() { download(`accufix-customers-${today()}.csv`, csv([['Name', 'Phone', 'Email', 'Address', 'Vehicles', 'Notes']].concat(S.customers.map(c => [c.name, c.phone, c.email, c.address, S.vehicles.filter(v => v.customerId === c.id).map(v => vehName(v.id)).join('; '), c.notes]))), 'text/csv'); },
  csvParts() { download(`accufix-parts-${today()}.csv`, csv([['Part', 'Part number', 'Supplier', 'Where', 'On hand', 'Min', 'Cost', 'Price']].concat(S.parts.map(p => [p.name, p.partNo, p.supplier, p.location, p.qty, p.min, p.cost, p.price]))), 'text/csv'); }
};
const IN = {
  jobQ(el) { ui.jobQ = el.value; const sel = el.selectionStart; render(true); const n = $('[data-in="jobQ"]'); n.focus(); n.setSelectionRange(sel, sel); },
  custQ(el) { ui.custQ = el.value; const sel = el.selectionStart; render(true); const n = $('[data-in="custQ"]'); n.focus(); n.setSelectionRange(sel, sel); },
  partQ(el) { ui.partQ = el.value; const sel = el.selectionStart; render(true); const n = $('[data-in="partQ"]'); n.focus(); n.setSelectionRange(sel, sel); },
  dtcQ(el) { ui.dtcQ = el.value; $('#dtcList').innerHTML = dtcList(); },
  jl(el) { const j = byId('jobs', cur.job), l = j.lines[+el.dataset.i]; l[el.dataset.k] = el.value; const c = $('#lt' + el.dataset.i); if (c) c.textContent = money((+l.qty || 0) * (+l.price || 0)); $('#tots').innerHTML = totalsBox(j, totals(j)); }
};
const CH = {
  jf(el) {
    const j = byId('jobs', cur.job), k = el.dataset.k; j[k] = el.value;
    if (k === 'customerId') j.vehicleId = (S.vehicles.filter(v => v.customerId === j.customerId).length === 1) ? S.vehicles.find(v => v.customerId === j.customerId).id : '';
    if (k === 'status' && el.value === 'Paid' && !j.invoiceNo) { toast('Create the invoice to mark it paid.'); j.status = 'Done'; }
    saveJob(j, ['customerId', 'vehicleId', 'status', 'codes', 'title'].includes(k));
  },
  jfc(el) { const j = byId('jobs', cur.job); j[el.dataset.k] = el.checked; saveJob(j); },
  jl(el) { const j = byId('jobs', cur.job), l = j.lines[+el.dataset.i], k = el.dataset.k; l[k] = ['qty', 'price', 'cost'].includes(k) ? (el.value === '' ? '' : +el.value) : el.value; saveJob(j, k === 'type'); },
  jlc(el) { const j = byId('jobs', cur.job); j.lines[+el.dataset.i].tax = el.checked; saveJob(j); },
  addCanned(el) { const l = byId('labor', el.value); if (!l) return; const j = byId('jobs', cur.job); addCanned(j, l); saveJob(j, true); },
  addInv(el) { const p = byId('parts', el.value); if (!p) return; const j = byId('jobs', cur.job); j.lines = j.lines || []; j.lines.push({ id: uid(), type: 'part', desc: p.name, partNo: p.partNo || '', qty: 1, price: +p.price || 0, cost: +p.cost || 0, partId: p.id }); saveJob(j, true); },
  restore(el) {
    const f = el.files[0]; if (!f) return;
    f.text().then(t => {
      const j = JSON.parse(t); if (!j || !Array.isArray(j.jobs)) throw new Error('Not an Accufix backup file');
      COLS.forEach(c => { (j[c] || []).forEach(o => put(c, o)); });
      S.settings = { ...DEF, ...(j.settings || {}) }; putSettings(); render(true); toast('Backup loaded');
    }).catch(e => toast(e.message));
  }
};
const FORMS = {
  req(f) { const o = formData(f); put('requests', { ...o, status: 'new', source: 'Phone' }); closeDrawer(); ui.reqF = 'new'; render(true); },
  cust(f) {
    const o = formData(f), id = f.dataset.id; if (!o.name) return toast('Add a name.');
    const c = put('customers', { ...(id ? byId('customers', id) : {}), ...o }); closeDrawer();
    if (f.dataset.for === 'job') { const j = byId('jobs', cur.job); j.customerId = c.id; j.vehicleId = ''; saveJob(j, true); } else if (!id) { cur.customer = c.id; nav('customer'); } else render(true);
  },
  veh(f) {
    const o = formData(f), id = f.dataset.id; o.vin = (o.vin || '').toUpperCase();
    const v = put('vehicles', { ...(id ? byId('vehicles', id) : {}), ...o, customerId: f.dataset.cid }); closeDrawer();
    if (f.dataset.for === 'job') { const j = byId('jobs', cur.job); j.vehicleId = v.id; saveJob(j, true); } else render(true);
  },
  pay(f) {
    const o = formData(f), j = byId('jobs', cur.job), amt = r2(o.amount); if (!(amt > 0)) return toast('Enter an amount.');
    j.payments = j.payments || []; j.payments.push({ id: uid(), amount: amt, method: o.method, date: o.date || today(), note: o.note });
    if (j.invoiceNo && totals(j).balance <= 0) j.status = 'Paid';
    saveJob(j, true); toast('Payment recorded');
  },
  part(f) { const o = formData(f), id = f.dataset.id; ['qty', 'min', 'cost', 'price'].forEach(k => o[k] = +o[k] || 0); put('parts', { ...(id ? byId('parts', id) : {}), ...o }); closeDrawer(); render(true); },
  labor(f) {
    const o = formData(f), id = f.dataset.id;
    const parts = String(o.parts || '').split('\n').map(s => s.trim()).filter(Boolean).map(s => { const i = s.lastIndexOf(','); return i > 0 ? [s.slice(0, i).trim(), +s.slice(i + 1).replace(/[^0-9.]/g, '') || 0] : [s, 0]; });
    put('labor', { ...(id ? byId('labor', id) : {}), name: o.name, kind: o.kind, hours: +o.hours || 0, parts }); closeDrawer(); render(true);
  },
  settings(f) { const o = formData(f); ['rateBody', 'rateMech', 'rateMaint', 'tripFee', 'taxRate', 'suppliesPct', 'suppliesCap', 'nextRO', 'nextInv'].forEach(k => { if (k in o) o[k] = +o[k] || 0; }); Object.assign(S.settings, o); putSettings(); toast('Settings saved'); render(true); },
  intervals(f) { const o = formData(f); S.settings.intervals = (S.settings.intervals || []).map((iv, i) => ({ ...iv, miles: +o['m' + i] || 0, months: +o['t' + i] || 0 })); putSettings(); toast('Intervals saved'); render(true); }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || !A[el.dataset.act]) return; if (el.tagName === 'A' && el.dataset.act !== 'openCust') e.preventDefault(); if (el.dataset.act === 'openCust') e.preventDefault(); A[el.dataset.act](el, e); });
document.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.in && IN[el.dataset.in]) IN[el.dataset.in](el, e); });
document.addEventListener('change', e => { const el = e.target; if (el.dataset && el.dataset.ch && CH[el.dataset.ch]) CH[el.dataset.ch](el, e); });
document.addEventListener('submit', e => { const f = e.target; if (f.dataset && f.dataset.form && FORMS[f.dataset.form]) { e.preventDefault(); FORMS[f.dataset.form](f); } });

/* ================= SAMPLE DATA (demo only) ================= */
function seed() {
  COLS.forEach(c => S[c] = []); S.settings = { ...DEF };
  const t = today(), d = n => addDays(t, n);
  S.labor = REF.LABOR.map(l => ({ id: uid(), ...l }));
  const C = [['Marcus Bell', '(904) 555-0187', 'Southside, 32246'], ['Tanya Reyes', '(904) 555-0123', 'Arlington, 32211'], ['Devon Carter', '(904) 555-0164', 'Mandarin, 32258'], ['Linda Okafor', '(904) 555-0139', 'Orange Park, 32073'], ['Ray Thompson', '(904) 555-0175', 'Jacksonville Beach, 32250'], ['Priya Shah', '(904) 555-0110', 'Southside, 32256']]
    .map((c, i) => ({ id: 'c' + i, name: c[0], phone: c[1], address: c[2], email: '', contactPref: 'Text', notes: i === 2 ? 'Work truck; call before 3 pm.' : '', created: Date.now() - (200 - i * 20) * 864e5 }));
  const V = [['c0', 2015, 'Honda', 'Accord', 'EX', '2.4L 4-cyl', 118400, 'JFX-4821'], ['c1', 2018, 'Toyota', 'Camry', 'LE', '2.5L 4-cyl', 74200, 'LMT-2290'], ['c2', 2012, 'Ford', 'F-150', 'XLT', '5.0L 8-cyl', 151900, 'Work 12'], ['c3', 2019, 'Nissan', 'Rogue', 'SV', '2.5L 4-cyl', 61300, 'QRS-7314'], ['c4', 2016, 'Chevrolet', 'Malibu', 'LT', '1.5L turbo', 98800, 'BCH-6630'], ['c5', 2021, 'Hyundai', 'Elantra', 'SEL', '2.0L 4-cyl', 33100, 'PSH-1021'], ['c0', 2010, 'Toyota', 'Sienna', 'LE', '3.5L 6-cyl', 187000, 'BEL-0071']]
    .map((v, i) => ({ id: 'v' + i, customerId: v[0], year: v[1], make: v[2], model: v[3], trim: v[4], engine: v[5], mileage: v[6], plate: v[7], vin: '', color: '', notes: '' }));
  S.customers = C; S.vehicles = V;
  const L = n => S.labor.find(l => l.name === n);
  let ro = 990, inv = 4980;
  const job = (o, canned, extra = []) => { const j = { id: uid(), no: ro++, status: 'Estimate', lines: [], payments: [], codes: '', complaint: '', cause: '', correction: '', recs: '', notes: '', tech: 'Said', time: '', mileageIn: '', ...o }; (canned || []).forEach(n => addCanned(j, L(n))); extra.forEach(x => j.lines.push({ id: uid(), ...x })); S.jobs.push(j); return j; };
  const close = (j, payFrac = 1, method = 'Card') => { j.invoiceNo = inv++; j.invoiceDate = j.date; const t = totals(j); if (payFrac > 0) j.payments.push({ id: uid(), amount: r2(t.total * payFrac), method, date: payFrac === 1 ? j.date : addDays(j.date, 2), note: '' }); j.status = totals(j).balance <= 0 ? 'Paid' : 'Invoiced'; j.approvedAt = j.date; j.approvedHow = 'Text'; };
  close(job({ customerId: 'c4', vehicleId: 'v4', kind: 'Mechanical', title: 'Starter replacement', date: d(-160), mileageIn: 91200, complaint: 'Clicks but will not crank.', cause: 'Starter solenoid failed; battery tested good.', correction: 'Replaced starter.' }, ['Starter replacement']));
  close(job({ customerId: 'c2', vehicleId: 'v2', kind: 'Mechanical', title: 'Serpentine belt', date: d(-131), mileageIn: 146800, complaint: 'Squeal on cold start.', correction: 'Replaced belt.' }, ['Serpentine belt replacement']), 1, 'Cash');
  close(job({ customerId: 'c3', vehicleId: 'v3', kind: 'Regular maintenance', title: 'Oil change and filters', date: d(-100), mileageIn: 56100 }, ['Synthetic oil change', 'Engine air filter replacement']));
  close(job({ customerId: 'c0', vehicleId: 'v0', kind: 'Mechanical', title: 'Front brakes and rotors', date: d(-70), mileageIn: 112900, complaint: 'Grinding when braking.', cause: 'Front pads worn to backing plates, rotors scored.', correction: 'Replaced front pads and rotors, bled brakes.' }, ['Front brake pads and rotors'], [{ type: 'fee', desc: 'Mobile service call', qty: 1, price: 49 }]));
  close(job({ customerId: 'c1', vehicleId: 'v1', kind: 'Regular maintenance', title: 'Oil change', date: d(-62), mileageIn: 69500 }, ['Synthetic oil change', 'Tire rotation']), 1, 'Cash');
  close(job({ customerId: 'c2', vehicleId: 'v2', kind: 'Mechanical', title: 'Lean code diagnosis', date: d(-45), mileageIn: 150600, codes: 'P0171, P0174', complaint: 'Check-engine light, rough idle.', cause: 'Cracked intake air duct after the MAF.', correction: 'Replaced intake duct, cleared codes, road tested.' }, ['Check-engine diagnosis'], [{ type: 'part', desc: 'Intake air duct', qty: 1, price: 48, cost: 29 }, { type: 'labor', desc: 'Replace intake duct', qty: 0.8, price: 90 }]), 1, 'Zelle');
  close(job({ customerId: 'c3', vehicleId: 'v3', kind: 'Body', title: 'Rear bumper scuff', date: d(-38), complaint: 'Scraped rear bumper on a post.' }, ['Bumper scuff repair and touch-up']));
  close(job({ customerId: 'c4', vehicleId: 'v4', kind: 'Mechanical', title: 'Battery', date: d(-30), mileageIn: 98500, complaint: 'Slow crank in the morning.', cause: 'Battery failed load test.', correction: 'Replaced battery; charging system tested good.' }, ['Battery replacement and test']));
  close(job({ customerId: 'c5', vehicleId: 'v5', kind: 'Regular maintenance', title: 'Oil and cabin filter', date: d(-21), mileageIn: 32800 }, ['Synthetic oil change', 'Cabin air filter replacement']), 0);
  close(job({ customerId: 'c0', vehicleId: 'v6', kind: 'Mechanical', title: 'Alternator', date: d(-12), mileageIn: 186700, complaint: 'Battery light on, dim headlights.', cause: 'Alternator output 12.1 V at idle.', correction: 'Replaced alternator, output 14.2 V.', recs: 'Serpentine belt is cracked; replace at next visit.' }, ['Alternator replacement']), 0.5, 'Card');
  close(job({ customerId: 'c0', vehicleId: 'v0', kind: 'Regular maintenance', title: 'Oil change', date: d(-2), mileageIn: 118400 }, ['Synthetic oil change']));
  job({ customerId: 'c2', vehicleId: 'v2', kind: 'Mechanical', title: 'Misfire, cylinder 3', status: 'Scheduled', date: d(0), time: '10:00', location: '4410 Work Site Rd, Mandarin', codes: 'P0303', complaint: 'Shakes at idle, flashing check-engine light.', approvedAt: d(-1), approvedHow: 'Phone' }, ['Check-engine diagnosis', 'Ignition coil, one']);
  job({ customerId: 'c3', vehicleId: 'v3', kind: 'Regular maintenance', title: 'Rotation and air filter', status: 'In progress', date: d(0), time: '15:30', location: 'Orange Park, at home', mileageIn: 61300, approvedAt: d(0), approvedHow: 'Text' }, ['Tire rotation', 'Engine air filter replacement']);
  job({ customerId: 'c4', vehicleId: 'v4', kind: 'Mechanical', title: 'Front brake pads', status: 'Approved', date: d(1), time: '14:00', location: 'Jacksonville Beach, driveway', complaint: 'Squeal when stopping.', approvedAt: d(0), approvedHow: 'Text' }, ['Front brake pads']);
  job({ customerId: 'c1', vehicleId: 'v1', kind: 'Body', title: 'Door ding repair', status: 'Estimate', date: d(2), time: '09:00', location: 'Arlington, apartment lot', complaint: 'Small dent on driver door.' }, ['Paintless dent repair, small dent']);
  S.jobs.forEach(j => { if (j.status !== 'Estimate' && !j.approvedAt) j.approvedAt = j.date; });
  S.requests = [
    { id: uid(), status: 'new', source: 'Website', created: Date.now() - 2 * 36e5, kind: 'Mechanical', service: 'Check-engine diagnostics', name: 'Angela Brooks', phone: '(904) 555-0156', vehicle: '2014 Jeep Grand Cherokee', location: 'Arlington, 32211', date: d(1), msg: 'Check-engine light came on and it shakes at stoplights.' },
    { id: uid(), status: 'new', source: 'Website', created: Date.now() - 20 * 36e5, kind: 'Body', service: 'Dent and ding repair', name: 'Kevin Nguyen', phone: '(904) 555-0149', vehicle: '2020 Kia Forte', location: 'Mandarin, 32258', date: d(3), msg: 'Door ding on the driver side from a parking lot.' },
    { id: uid(), status: 'new', source: 'Website', created: Date.now() - 26 * 36e5, kind: 'Regular maintenance', service: 'Oil and filter change', name: 'Sam Ortiz', phone: '(904) 555-0118', vehicle: '2017 Ford Escape', location: 'Southside office park, 32256', date: d(2), msg: 'Due for an oil change. Can you come to my work?' },
    { id: uid(), status: 'contacted', source: 'Phone', created: Date.now() - 72 * 36e5, kind: 'Mechanical', service: 'Brakes', name: 'Jordan Lee', phone: '(904) 555-0192', vehicle: '2013 Honda Civic', location: 'Southside, 32246', date: '', msg: 'Brake pedal feels soft. Will call back with a day.' }
  ];
  S.parts = [['Full synthetic 0W-20, 5 qt', 'MOB1-0W20-5', 6, 4, 26, 38], ['Oil filter, Honda/Toyota', 'PH7317', 8, 6, 5, 9], ['Oil filter, Ford/GM', 'PH3614', 3, 4, 5, 9], ['Engine air filter assortment', '', 4, 2, 12, 22], ['Cabin air filter assortment', '', 3, 3, 11, 20], ['Wiper blades, pair', '', 2, 4, 16, 30], ['Ceramic brake pads, front (Honda)', 'D1089', 2, 2, 32, 55], ['Brake fluid DOT 3, 1 qt', '', 4, 2, 7, 14], ['Coolant 50/50, 1 gal', '', 3, 2, 14, 25], ['Battery, group 24F', '24F-AGM', 1, 1, 140, 185], ['Iridium spark plug', 'ILKAR7B11', 8, 8, 6, 10], ['Ignition coil, Ford 5.0', 'DG-549', 1, 1, 38, 65]]
    .map((p, i) => ({ id: 'p' + i, name: p[0], partNo: p[1], qty: p[2], min: p[3], cost: p[4], price: p[5], location: i < 9 ? 'Van' : 'Garage', supplier: '' }));
  S.settings.nextRO = ro; S.settings.nextInv = inv;
}

/* ---------- start ---------- */
if (LIVE) { showLogin(); startFirebase(); } else showLogin();
})();
