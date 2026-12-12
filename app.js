'use strict';
{
const AR = n => String(n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));   // interface numbers are shown as 1 2 3
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'khatma30-v1';
/* progress is kept per mushaf page (state.b[juz] = "0110…"), so it survives a change of plan length */
let state = {b:{}, start:'', theme:'', qs:1, plan:30};
const QS_NAMES = ['صغير', 'عادي', 'كبير', 'أكبر'];
try { const raw = localStorage.getItem(KEY); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch (e) {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

/* ---------- account: name + 4-digit PIN, progress kept online (Cloudflare site only) ---------- */
const AKEY = 'khatma-account', ACCOUNTS = !/github\.io$/.test(location.hostname);
let acct = null; try { acct = ACCOUNTS ? JSON.parse(localStorage.getItem(AKEY)) || null : null; } catch (e) {}
const plain = () => JSON.stringify(Object.assign({}, state, {u: 0}));
let lastPlain = plain(), dirty = false, pushT = null, syncMsg = '';
try { dirty = !!acct && localStorage.getItem(AKEY + '-dirty') === '1'; } catch (e) {}
const setDirty = v => { dirty = v; try { localStorage.setItem(AKEY + '-dirty', v ? '1' : '0'); } catch (e) {} };
/* every real change gets a time stamp; the newer copy (this device or the account) wins */
const save = () => {
  const p = plain();
  if (p !== lastPlain) { lastPlain = p; state.u = Date.now(); if (acct) { setDirty(true); clearTimeout(pushT); pushT = setTimeout(push, 1200); } }
  store();
};
const SAVED = 'محفوظ في حسابك ✓', OFFLINE = 'غير متصل — سيُحفظ عند عودة الاتصال';
const setStatus = s => { syncMsg = s; const el = document.getElementById('syncst'); if (el) el.textContent = s; };
async function api(path, method = 'GET', body) {
  const headers = {'content-type': 'application/json'}; if (acct) headers.authorization = 'Bearer ' + acct.token;
  const r = await fetch('api/' + path, {method, headers, cache: 'no-store', keepalive: method === 'PUT', body: body ? JSON.stringify(body) : undefined});
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) {
    if (r.status === 401 && j.error === 'signin' && acct) { forget(); setStatus(''); }
    const e = new Error(j.error || 'net'); e.data = j; throw e;
  }
  return j;
}
async function push() {
  clearTimeout(pushT);
  if (!acct || !dirty) return;
  try { setStatus('جارٍ الحفظ…'); await api('state', 'PUT', {state, updated: state.u || Date.now()}); setDirty(false); setStatus(SAVED); }
  catch (e) { if (acct) setStatus(OFFLINE); }
}
function adopt(s) {                              // this device takes the account's progress
  state = Object.assign({b:{}, start:'', theme:'', qs:1, plan:30}, s);
  lastPlain = plain(); store(); setDirty(false); PLAN = null; applyPrefs();
}
async function pull(redraw) {
  if (!acct) return;
  try {
    const r = await api('state');
    if (r.state && (r.updated || 0) > (state.u || 0)) { adopt(r.state); setStatus(SAVED); if (redraw) redrawView(); }
    else if (dirty || !r.state) { setDirty(true); await push(); }
    else setStatus(SAVED);
  } catch (e) { if (acct) setStatus(OFFLINE); }
}
function redrawView() {
  const h = location.hash;
  if (h === '#settings') showSettings(true); else if (h === '' || h === '#') showHome(true);
}
function forget() { acct = null; try { localStorage.removeItem(AKEY); } catch (e) {} setDirty(false); }
async function signIn(kind, name, pin) {
  const r = await api(kind, 'POST', kind === 'register' ? {name, pin, state, updated: state.u || Date.now()} : {name, pin});
  acct = {name: r.name, token: r.token}; try { localStorage.setItem(AKEY, JSON.stringify(acct)); } catch (e) {}
  if (kind === 'login' && r.state) adopt(r.state);
  else if (kind === 'login') { setDirty(true); await push(); }
  else setDirty(false);
  setStatus(SAVED);
}
async function signOut() {
  if (dirty) { await push();
    if (dirty && !confirm('آخر تقدّم لم يُحفظ في حسابك بعد لأن الاتصال مقطوع. الخروج الآن يمسحه من هذا الجهاز. متابعة؟')) return false; }
  try { await api('logout', 'POST'); } catch (e) {}
  forget(); setStatus('');
  adopt({theme: state.theme, qs: state.qs});     // the next person on this device starts clean
  return true;
}
const acctErr = e => {
  const d = (e && e.data) || {};
  return ({name: 'اكتب/ي اسمًا من حرفين إلى 30 حرفًا.', pin: 'الرقم السري 4 أرقام.',
    taken: 'هذا الاسم مستخدم. إن كان حسابك فاضغط/ي «دخول»، أو أضف/ي اسمًا ثانيًا ليصبح مختلفًا (مثل: يوسف أحمد).',
    nouser: 'لا يوجد حساب بهذا الاسم. اضغط/ي «حساب جديد» لإنشائه.',
    wrongpin: `الرقم السري غير صحيح. باقي ${AR(d.left || 0)} محاولات.`,
    locked: `محاولات كثيرة. حاول/ي بعد ${AR(d.wait || 15)} دقيقة.`})[e && e.message] || 'تعذّر الاتصال. تأكد/ي من الإنترنت ثم حاول/ي مرة أخرى.';
};
const acctCta = () => ACCOUNTS && !acct ? '<a class="card acct-cta" href="#settings">احفظ/ي تقدّمك باسمك ليظهر على أي جهاز ←</a>' : '';
const PLANS = {15:'جزءان كل يوم', 30:'جزء كل يوم', 60:'نصف جزء كل يوم', 90:'ثلث جزء كل يوم', 120:'ربع جزء كل يوم'};
const PARTS = {2:['النصف الأول','النصف الثاني'], 3:['الثلث الأول','الثلث الثاني','الثلث الأخير'], 4:['الربع الأول','الربع الثاني','الربع الثالث','الربع الأخير']};
const LR = s => '⁦' + s + '⁩';        // keeps a range like 121–125 in reading order inside Arabic text
const PRAY = ['الفجر','الظهر','العصر','المغرب','العشاء'];
const AZ = {sabah:{t:'أذكار الصباح', w:'بعد الفجر'}, masaa:{t:'أذكار المساء', w:'بعد العصر'}, nawm:{t:'أذكار النوم', w:'قبل النوم'}};
const AZK = [['sabah',0],['masaa',2],['nawm',4]];
const ICON = {
  sabah:'<svg class="adhkar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  masaa:'<svg class="adhkar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/></svg>',
  nawm:'<svg class="adhkar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'};
const NOW_BADGE = '<span class="now-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg><span>وقتها الآن</span></span>';
const CHECK = '<svg class="chip-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const BOOK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4a2 2 0 0 1-2-2V6z"/><path d="M22 6a2 2 0 0 0-2-2h-5a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h6a2 2 0 0 0 2-2V6z"/></svg>';
const app = document.getElementById('app'), back = document.getElementById('back'), titleEl = document.getElementById('title');
const mark = document.getElementById('mark'), glow = document.getElementById('bottomGlow'), themeBtn = document.getElementById('themeToggle');
let DAYS = null, PLAN = null; const cache = {}, azCache = {}, scrollMem = {};
let pendingScroll = null, curHash = location.hash, prevHash = '', watcher = null;

function applyPrefs() {
  if (state.theme) document.documentElement.dataset.theme = state.theme; else delete document.documentElement.dataset.theme;
  document.documentElement.style.setProperty('--qs', state.qs || 1);
}
applyPrefs();

/* ---------- plan ---------- */
const N = () => PLANS[state.plan] ? +state.plan : 30;
const J = j => DAYS[j - 1];
function split(n, parts) {                       // n pages into `parts` near-equal runs, longer runs first
  const base = Math.floor(n / parts), extra = n % parts, out = []; let i = 0;
  for (let k = 0; k < parts; k++) { const c = base + (k < extra ? 1 : 0); out.push([i, i + c]); i += c; }
  return out;
}
function buildPlan(n) {
  const days = [];
  if (n >= 30) {
    const m = n / 30;
    for (let j = 1; j <= 30; j++) { const p = split(J(j).np, 5 * m);
      for (let s = 0; s < m; s++) days.push({juz:[j], part:s, of:m, r:p.slice(s * 5, s * 5 + 5).map(([a, b]) => [{j, a, b}])}); }
  } else {
    const g = 30 / n;
    for (let d = 0; d < n; d++) { const juz = [], all = [];
      for (let x = 0; x < g; x++) { const j = d * g + x + 1; juz.push(j); split(J(j).np, 5).forEach(([a, b]) => all.push({j, a, b})); }
      const r = [];
      for (let k = 0; k < 5; k++) { const segs = [];
        for (const s of all.slice(k * g, (k + 1) * g)) { const l = segs[segs.length - 1]; if (l && l.j === s.j && l.b === s.a) l.b = s.b; else segs.push({...s}); }
        r.push(segs); }
      days.push({juz, part:0, of:1, r}); }
  }
  return days;
}
const bit = (j, i) => (state.b[j] || '')[i] === '1';
function setSegs(segs, v) {
  for (const s of segs) { const a = (state.b[s.j] || '').padEnd(J(s.j).np, '0').split('');
    for (let i = s.a; i < s.b; i++) a[i] = v ? '1' : '0'; state.b[s.j] = a.join(''); }
  save();
}
const segDone = s => { for (let i = s.a; i < s.b; i++) if (!bit(s.j, i)) return false; return true; };
const R = (d, k) => PLAN[d - 1].r[k];
const isDone = (d, k) => R(d, k).every(segDone);
const dayCount = d => [0,1,2,3,4].filter(k => isDone(d, k)).length;
const juzPages = j => { let c = 0; for (let i = 0; i < J(j).np; i++) if (bit(j, i)) c++; return c; };
const rPages = r => r.reduce((t, s) => t + s.b - s.a, 0);
function label(r) {
  const f = r[0], l = r[r.length - 1], p1 = J(f.j).first + f.a, p2 = J(l.j).first + l.b - 1;
  return {from: AR(J(f.j).r[f.a][0]), to: AR(J(l.j).r[l.b - 1][1]), pg: p1 === p2 ? AR(p1) : LR(p1 + '–' + p2), n: rPages(r)};
}
const dayRange = d => label(R(d, 0)).from + ' ← ' + label(R(d, 4)).to;
function dayTitle(d) {
  const p = PLAN[d - 1];
  if (p.juz.length > 1) return 'الجزءان ' + AR(p.juz[0]) + ' و' + AR(p.juz[1]);
  return 'الجزء ' + AR(p.juz[0]) + (p.of > 1 ? ' · ' + PARTS[p.of][p.part] : '');
}
const endsJuz = d => { const p = PLAN[d - 1]; return p.part === p.of - 1; };
const minutes = n => { const lo = Math.ceil(n * 1.4), hi = n * 2; return lo === hi ? AR(lo) : LR(lo + '–' + hi); };
const pagesWord = n => n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتان' : n <= 10 ? AR(n) + ' صفحات' : AR(n) + ' صفحة';
function perReading() {
  let lo = 99, hi = 0; for (const d of PLAN) for (const r of d.r) { const n = rPages(r); lo = Math.min(lo, n); hi = Math.max(hi, n); }
  return lo === hi ? pagesWord(lo) : LR(lo + '–' + hi) + (hi <= 10 ? ' صفحات' : ' صفحة');
}
function migrate() {                              // older saves ticked readings of the 30-day plan: {done:{"day-reading":time}}
  if (!state.done) return;
  for (const key of Object.keys(state.done)) { const [d, k] = key.split('-').map(Number);
    if (d >= 1 && d <= 30 && k >= 0 && k < 5) { const [a, b] = split(J(d).np, 5)[k]; setSegs([{j:d, a, b}], 1); } }
  delete state.done; save();
}
async function getDays() {
  if (!DAYS) { DAYS = await (await fetch('data/days.json')).json(); if (!state.b || typeof state.b !== 'object') state.b = {}; migrate(); }
  if (!PLAN || PLAN.length !== N()) PLAN = buildPlan(N());
}
function todayNum() {
  if (!state.start) return 0;
  const [y, m, d] = state.start.split('-').map(Number);
  const s = new Date(y, m - 1, d), t = new Date(); t.setHours(0,0,0,0);
  const n = Math.round((t - s) / 864e5) + 1;
  return n >= 1 && n <= N() ? n : 0;
}
function nextReading() {
  for (let d = 1; d <= N(); d++) for (let k = 0; k < 5; k++) if (!isDone(d, k)) return [d, k];
  return null;
}
function setTitle(main, sub) { titleEl.innerHTML = '<h1 class="header-title">' + esc(main) + '</h1><p class="header-subtitle">' + esc(sub) + '</p>'; document.title = main; }
function frame(tab, showBack, bg) {
  back.hidden = !showBack; mark.hidden = showBack;
  document.querySelectorAll('.tab-bar a').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.body.style.background = bg || '';
  document.body.classList.toggle('az-on', !!bg);
  glow.classList.remove('is-visible');
  player.stop(); closeSheet();
  if (watcher) { watcher.disconnect(); watcher = null; }
}
const failed = () => { app.innerHTML = '<div class="load">تعذّر التحميل. تأكد/ي من الاتصال ثم <a href="" onclick="location.reload();return false">أعد/أعيدي المحاولة</a>.</div>'; };
const smooth = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const azNow = () => { const h = new Date().getHours(); return h >= 4 && h < 12 ? 'sabah' : h >= 15 && h < 20 ? 'masaa' : (h >= 20 || h < 4) ? 'nawm' : ''; };

/* the progress ring: the share of mushaf pages read */
function ring(pct) {
  const C = 2 * Math.PI * 54;
  return `<div class="ring-wrap" role="img" aria-label="نسبة إنجاز الختمة ${pct} بالمئة">
    <svg class="ring-svg" viewBox="0 0 124 124"><circle class="ring-track" cx="62" cy="62" r="54"/>
    <circle class="ring-arc" cx="62" cy="62" r="54" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${C.toFixed(2)}" data-off="${(C * (1 - pct / 100)).toFixed(2)}"/></svg>
    <div class="ring-center"><span class="ring-percent">${pct}%</span><span class="ring-caption">من الختمة</span></div></div>`;
}
function reveal() {
  const els = app.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-visible')); glow.classList.add('is-visible'); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return;
    e.target.classList.add('is-visible'); if (e.target.id === 'juzSection') glow.classList.add('is-visible'); io.unobserve(e.target); }), {threshold: .12});
  els.forEach(e => io.observe(e));
}

/* ---------- home ---------- */
async function showHome(keep) {
  frame('home', false);
  try { await getDays(); } catch (e) { failed(); return; }
  const n = N();
  setTitle('ختمة ' + AR(n) + ' يوم', PLANS[n] + ' · خمسة أوراد بعد الصلوات');
  let pages = 0, all = 0, juzDone = 0, readings = 0;
  for (let j = 1; j <= 30; j++) { const c = juzPages(j); pages += c; all += J(j).np; if (c === J(j).np) juzDone++; }
  for (let d = 1; d <= n; d++) readings += dayCount(d);
  const pct = pages === all ? 100 : Math.min(99, Math.round(pages / all * 100));
  const nx = nextReading(), today = todayNum();
  const focus = today || (nx ? nx[0] : n);
  const line = !nx ? 'مبارك! ختمتم القرآن الكريم — تقبّل الله منكم'
    : today ? `اليوم ${AR(today)} من ${AR(n)} · ${dayTitle(today)}`
    : 'حدّد/ي تاريخ البداية من الإعدادات';
  const cont = (nx
    ? `<a class="main-cta" href="#day-${nx[0]}" data-go="${nx[1]}"><span class="main-cta-right">${BOOK}<span class="main-cta-title">أكمل القراءة</span></span><span class="main-cta-meta">اليوم ${AR(nx[0])} · ورد ${PRAY[nx[1]]}</span></a>`
    : `<a class="main-cta" href="#day-1"><span class="main-cta-right">${BOOK}<span class="main-cta-title">افتح/ي المصحف</span></span><span class="main-cta-meta">اليوم 1</span></a>`) + acctCta();
  const five = PRAY.map((p, k) => { const on = isDone(focus, k), nxt = nx && nx[0] === focus && nx[1] === k;
    return `<button type="button" class="prayer-chip${on ? ' is-done' : ''}${nxt ? ' is-next' : ''}" data-k="${k}" aria-pressed="${on}" aria-label="ورد ${p}${on ? '، تم' : ''}"><span>${p}</span>${CHECK}</button>`; }).join('');
  const allFocus = dayCount(focus) === 5;
  const now = azNow();
  const az = AZK.map(([k]) => `<a class="adhkar-row" href="#azkar-${k}"><span class="adhkar-right">${ICON[k]}<span><span class="adhkar-title">${AZ[k].t.replace('أذكار ','')}</span><span class="adhkar-note">${AZ[k].w}</span></span></span>${k === now ? NOW_BADGE : ''}</a>`).join('');
  let tiles = '';
  for (let d = 1; d <= n; d++) {
    const c = dayCount(d), dots = [0,1,2,3,4].map(k => `<span class="dot${isDone(d,k) ? ' is-filled' : ''}"></span>`).join('');
    tiles += `<a class="day-tile${c === 5 ? ' is-complete' : ''}${d === today ? ' is-today' : ''}" href="#day-${d}" aria-label="اليوم ${AR(d)}، ${dayTitle(d)}، ${AR(c)} من 5">
      <span class="tile-top"><span class="tile-num">${AR(d)}</span>${d === today ? '<span class="today-tag">اليوم</span>' : ''}</span><span class="tile-dots">${dots}</span></a>`;
  }
  app.innerHTML = `
  <section class="block" aria-label="تقدم الختمة">
    <div class="hero-card">
      ${ring(pct)}
      <div class="hero-stats">
        <div class="hero-day-line">${line}</div>
        <div class="stats-grid">
          <div class="stat-item"><span class="stat-value">${AR(readings)} / ${AR(n * 5)}</span><span class="stat-label">وردًا</span></div>
          <div class="stat-item"><span class="stat-value">${AR(juzDone)} / 30</span><span class="stat-label">جزءًا</span></div>
        </div>
      </div>
    </div>
  </section>
  <section class="block">${cont}</section>
  <section class="block reveal" id="todaySection">
    <div class="section-head"><h2 class="section-title">أوراد اليوم</h2><a href="#day-${focus}" class="section-link">فتح اليوم ←</a></div>
    <div class="prayer-card">
      <div class="prayer-card-title">اليوم ${AR(focus)} · ${dayTitle(focus)}</div>
      <div class="prayer-card-range">${esc(dayRange(focus))}</div>
      <div class="prayer-chips" role="group" aria-label="أوراد اليوم">${five}</div>
      <button type="button" class="day-complete-btn" id="completeDay">${allFocus ? 'تم اليوم ' + AR(focus) + ' — الحمد لله' : 'تحديد اليوم كامل'}</button>
    </div>
  </section>
  <section class="block reveal">
    <div class="section-head"><h2 class="section-title">الأذكار</h2><span class="section-link">بعدّاد ومصادر</span></div>
    <div class="adhkar-list">${az}</div>
  </section>
  <section class="block reveal" id="juzSection">
    <div class="section-head"><h2 class="section-title">${n === 30 ? 'الأجزاء الثلاثون' : 'أيام الختمة'}</h2><a href="#settings" class="section-link">${AR(n)} يومًا · تغيير</a></div>
    <div class="days-grid">${tiles}</div>
    <div class="legend"><span class="legend-chip"><span class="legend-dot" aria-hidden="true"></span><span>ورد تمّت قراءته</span></span><span class="legend-chip"><span class="legend-pill" aria-hidden="true"></span><span>يوم مكتمل</span></span></div>
  </section>`;
  app.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', () => { pendingScroll = a.dataset.go; }));
  /* the chips tick a reading straight from the home page; the button ticks (or clears) the whole day */
  const tick = (ks, v) => { ks.forEach(k => setSegs(R(focus, k), v)); try { if (v && navigator.vibrate) navigator.vibrate(dayCount(focus) === 5 ? [70, 60, 140] : 18); } catch (e) {} showHome(true); };
  app.querySelectorAll('.prayer-chip').forEach(b => b.addEventListener('click', () => tick([+b.dataset.k], !isDone(focus, +b.dataset.k))));
  app.querySelector('#completeDay').addEventListener('click', () => tick([0,1,2,3,4], !allFocus));
  const arc = app.querySelector('.ring-arc');
  if (keep) { arc.style.transition = 'none'; arc.style.strokeDashoffset = arc.dataset.off; app.querySelectorAll('.reveal').forEach(e => e.classList.add('is-visible')); glow.classList.add('is-visible'); app.querySelectorAll('.hero-card,.main-cta').forEach(e => { e.style.animation = 'none'; e.style.opacity = 1; e.style.transform = 'none'; }); }
  else { setTimeout(() => { arc.style.strokeDashoffset = arc.dataset.off; }, 150); reveal(); window.scrollTo(0, 0); }
}

/* ---------- settings ---------- */
async function showSettings(keep) {
  const y = keep ? window.scrollY : 0;
  frame('settings', false);
  setTitle('الإعدادات', 'المدة · التاريخ · المظهر · النسخة الاحتياطية');
  try { await getDays(); } catch (e) { failed(); return; }
  const seg = (list, cur, attr) => list.map(([v, l]) => `<button data-${attr}="${v}" class="${String(cur)===String(v)?'on':''}">${l}</button>`).join('');
  const acctCard = !ACCOUNTS
    ? `<div class="card panel"><h3>حسابك</h3><p>الحفظ بالاسم متاح على الرابط الجديد للموقع.</p><a class="btn" href="https://khatma-3eu.pages.dev/">khatma-3eu.pages.dev ←</a></div>`
    : acct
    ? `<div class="card panel acct"><h3>حسابك</h3><p>مسجّل/ة باسم <b>${esc(acct.name)}</b>. تقدّمك يُحفظ تلقائيًا ويظهر على أي جهاز تدخل/ين منه بنفس الاسم والرقم السري.</p>
      <p class="sync" id="syncst">${esc(syncMsg || (dirty ? 'جارٍ الحفظ…' : SAVED))}</p><div class="row"><button class="btn" id="acOut">خروج</button></div></div>`
    : `<div class="card panel acct"><h3>حسابك</h3><p>ادخل/ي باسمك ورقم سري من 4 أرقام ليُحفظ تقدّمك ويظهر على أي جهاز.</p>
      <input id="acName" type="text" placeholder="الاسم" maxlength="30" autocomplete="username" aria-label="الاسم">
      <input id="acPin" type="password" inputmode="numeric" maxlength="4" placeholder="الرقم السري (4 أرقام)" autocomplete="current-password" aria-label="الرقم السري">
      <div class="row"><button class="btn primary" id="acIn">دخول</button><button class="btn" id="acNew">حساب جديد</button></div><p class="msg" id="acMsg"></p></div>`;
  app.innerHTML = `${acctCard}
  <div class="card panel"><h3>مدة الختمة</h3><p id="plandesc">${PLANS[N()]} · كل ورد ${perReading()}. تقدّمك محفوظ بالصفحات فلا يضيع عند تغيير المدة.</p>
    <div class="seg" id="plan">${seg(Object.keys(PLANS).map(v => [v, AR(v)]), N(), 'plan')}</div><p class="seg-unit">يومًا</p></div>
  <div class="card panel"><h3>تاريخ بداية الختمة</h3><p>ليعرف الموقع أيّ ورد عليك اليوم.</p>
    <input type="date" id="start" aria-label="تاريخ بداية الختمة" value="${esc(state.start)}"></div>
  <div class="card panel"><h3>المظهر</h3><p>الداكن أريح للعين في ورد العشاء.</p><div class="seg" id="th">${seg([['','تلقائي'],['light','فاتح'],['dark','داكن']], state.theme || '', 'th')}</div></div>
  <div class="card panel"><h3>قارئ التلاوة</h3><p>الصوت الذي تسمعه/تسمعينه عند الضغط على «استماع للورد» في صفحات القراءة. يحتاج إلى اتصال بالإنترنت.</p><select class="sel" id="recSel" aria-label="قارئ التلاوة">${recOptions()}</select></div>
  <div class="card panel"><h3>حجم خط المصحف</h3><p>يتغيّر في صفحات القراءة فقط.</p><div class="seg" id="qs">${seg([.88, 1, 1.14, 1.28].map((v, i) => [v, QS_NAMES[i]]), +(state.qs || 1), 'qs')}</div>
    <div class="qsample"><span>معاينة</span><div class="q">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝ ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ</div></div></div>
  <div class="card panel"><h3>نقل التقدّم إلى جهاز آخر</h3><p>التقدّم محفوظ على هذا الجهاز فقط. انسخ/ي الكود والصقه/الصقيه في الجهاز الآخر.</p>
    <div class="row"><button class="btn" id="copy">نسخ الكود</button><button class="btn" id="restoreBtn">استرجاع من كود</button></div>
    <div id="box" hidden><textarea id="code" aria-label="كود التقدّم"></textarea>
      <div class="row" style="margin-top:8px"><button class="btn primary" id="apply" hidden>استرجاع التقدّم</button></div></div>
    <p class="msg" id="msg"></p></div>
  <div class="card panel"><h3>بداية جديدة</h3><p>يمسح كل العلامات ويُبقي المدة والتاريخ والمظهر.</p>
    <div class="row"><button class="btn" id="reset">مسح كل التقدّم</button></div>
    <div id="confirm" hidden><p style="margin:12px 0">متأكد/ة؟ سيُمسح كل ما علّمته/علّمتيه ولا يمكن التراجع.</p>
      <div class="row"><button class="btn danger" id="yes">نعم، امسح</button><button class="btn" id="no">لا</button></div></div></div>
  <p class="note">لفتح الموقع كتطبيق: من قائمة المتصفح اختَر/اختاري «إضافة إلى الشاشة الرئيسية».<br>
  نص القرآن وخطّه من <a href="https://quran.com" target="_blank" rel="noopener">quran.com</a> (مصحف المدينة) · الأذكار بمصادرها من الدرر السنية.</p>`;
  const $ = s => app.querySelector(s);
  $('#recSel').addEventListener('change', e => { setReciter(e.target.value); toast('تم اختيار القارئ ✓'); });
  if (ACCOUNTS && !acct) {
    const go = kind => async () => {
      const name = $('#acName').value.trim(), pin = $('#acPin').value.trim(), m = $('#acMsg');
      m.style.color = 'var(--bad)';
      if (name.length < 2) { m.textContent = acctErr({message: 'name'}); return; }
      if (!/^\d{4}$/.test(pin)) { m.textContent = acctErr({message: 'pin'}); return; }
      m.style.color = ''; m.textContent = '…';
      try { await signIn(kind, name, pin); showSettings(true); }
      catch (e) { m.style.color = 'var(--bad)'; m.textContent = acctErr(e); }
    };
    $('#acIn').addEventListener('click', go('login'));
    $('#acNew').addEventListener('click', go('register'));
    $('#acPin').addEventListener('keydown', e => { if (e.key === 'Enter') go('login')(); });
  }
  if (acct) $('#acOut').addEventListener('click', async () => { if (await signOut()) showSettings(true); });
  const pick = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fn(b.dataset); save(); applyPrefs(); showSettings(true); });
  pick('#plan', d => { state.plan = +d.plan; PLAN = null; for (const k in scrollMem) delete scrollMem[k]; });
  pick('#th', d => { state.theme = d.th; });
  pick('#qs', d => { state.qs = +d.qs; });
  $('#start').addEventListener('change', e => { state.start = e.target.value; save(); });
  const msg = $('#msg'), box = $('#box'), code = $('#code');
  const enc = () => btoa(unescape(encodeURIComponent(JSON.stringify(state))));
  $('#copy').addEventListener('click', async () => {
    const c = enc(); msg.style.color = '';
    try { await navigator.clipboard.writeText(c); msg.textContent = 'تم نسخ الكود ✓'; box.hidden = true; }
    catch (e) { box.hidden = false; $('#apply').hidden = true; code.value = c; code.select(); msg.textContent = 'انسخ/ي الكود من المربع'; }
  });
  $('#restoreBtn').addEventListener('click', () => { box.hidden = false; code.value = ''; $('#apply').hidden = false; code.focus(); msg.textContent = ''; });
  $('#apply').addEventListener('click', async () => {
    try { const s = JSON.parse(decodeURIComponent(escape(atob(code.value.trim()))));
      if (!s || (typeof s.b !== 'object' && typeof s.done !== 'object')) throw 0;
      state = {b: (s.b && typeof s.b === 'object') ? s.b : {}, start: s.start || '', theme: s.theme || '', qs: s.qs || 1, plan: PLANS[s.plan] ? +s.plan : 30};
      if (s.done) state.done = s.done;
      migrate(); save(); PLAN = null; applyPrefs(); await showSettings(true);
      app.querySelector('#msg').textContent = 'تم استرجاع التقدّم ✓'; }
    catch (e) { msg.style.color = 'var(--bad)'; msg.textContent = 'الكود غير صحيح. انسخه/انسخيه كاملًا ثم حاول/ي مرة أخرى.'; }
  });
  $('#reset').addEventListener('click', () => { $('#confirm').hidden = false; });
  $('#no').addEventListener('click', () => { $('#confirm').hidden = true; });
  $('#yes').addEventListener('click', () => { state.b = {}; save(); location.hash = ''; });
  window.scrollTo(0, y);
}

/* ---------- azkar: the approved page images with their source links and tap counters ---------- */
function showAzkarHome() {
  frame('azkar', false);
  setTitle('الأذكار', 'الصباح · المساء · النوم');
  const now = azNow();
  app.innerHTML = `<div class="adhkar-list big">${AZK.map(([k]) => `<a class="adhkar-row" href="#azkar-${k}"><span class="adhkar-right">${ICON[k]}<span><span class="adhkar-title">${AZ[k].t}</span><span class="adhkar-note">${AZ[k].w} · بعدّاد يبدأ من جديد كل يوم</span></span></span>${k===now ? NOW_BADGE : '<span class="adhkar-go">←</span>'}</a>`).join('')}</div>
  <p class="note">الأذكار من الأحاديث الصحيحة. اضغط/ي على اسم المصدر تحت أي ذكر لفتحه في الدرر السنية أو quran.com.</p>`;
  window.scrollTo(0, 0);
}
async function showAzkar(key) {
  setTitle(AZ[key].t, AZ[key].w);
  let a;
  try { a = azCache[key] || (azCache[key] = await (await fetch(`azkar/${key}.json`)).json()); }
  catch (e) { frame('azkar', true); failed(); return; }
  if (location.hash !== '#azkar-' + key) return;
  frame('azkar', true, a.bg);
  app.innerHTML = `<div class="azseg" style="background:${a.bg}"><div class="seg">${AZK.map(([k]) => `<a href="#azkar-${k}" class="${k===key?'on':''}">${AZ[k].t.replace('أذكار ','')}</a>`).join('')}</div></div>
    ${AZ_AUDIO[key] ? `<div class="azlisten"><button type="button" class="rbtn" id="azListen">${ICO.ear}<span>استماع إلى ${AZ[key].t}</span></button></div>` : ''}
    <div class="azpages" style="--acc:${a.acc}">${a.pages.map((p, i) => `<div class="pg" style="aspect-ratio:${a.w}/${a.h}"><img alt="${esc(p.alt)}" src="azkar/${key}/${i+1}.webp" ${i ? 'loading="lazy"' : ''}>${p.o}</div>`).join('')}</div>`;
  /* counters behave as in the approved phone edition: they start again each day */
  const today = new Date().toDateString(); let st = {};
  try { const s = JSON.parse(localStorage.getItem(a.key) || '{}'); if (s.d === today && s.c) st = s.c; } catch (e) {}
  const keep = () => { try { localStorage.setItem(a.key, JSON.stringify({d: today, c: st})); } catch (e) {} };
  const show = id => { const n = st[id] || 0, b = document.getElementById('tap_' + id); if (!b) return;
    document.getElementById('n_' + id).textContent = n; b.classList.toggle('done', n >= +b.dataset.t); };
  const flash = b => { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 130); };
  app.querySelectorAll('.tap').forEach(b => { const id = b.dataset.id, t = +b.dataset.t; show(id);
    b.addEventListener('click', () => { const n = st[id] || 0; if (n >= t) return; st[id] = n + 1; keep(); show(id); flash(b);
      try { if (navigator.vibrate) navigator.vibrate(n + 1 >= t ? [70, 60, 140] : 14); } catch (e) {} }); });
  app.querySelectorAll('.rst').forEach(b => b.addEventListener('click', () => { b.dataset.ids.split(',').forEach(id => { st[id] = 0; show(id); }); keep(); flash(b); }));
  const lb = document.getElementById('azListen');
  if (lb) lb.addEventListener('click', () => { const l = azTracks(key); l.end = 'انتهت ' + AZ[key].t; player.start(l, 0, AZ[key].t); });
  window.scrollTo(0, 0);
}

/* ---------- listening and copying ---------- */
/* data/text/NN.json lists a juz's ayahs in order as [surah, ayah, text] (quran.com's text_uthmani: standard Unicode, so it reads right wherever it is pasted); the n-th ayah drawn on the pages is the n-th entry.
   Recitations are streamed ayah by ayah from everyayah.com (cdn.islamic.network as a second source where the reciter is there too). */
const SURAHS = 'الفاتحة،البقرة،آل عمران،النساء،المائدة،الأنعام،الأعراف،الأنفال،التوبة،يونس،هود،يوسف،الرعد،إبراهيم،الحجر،النحل،الإسراء،الكهف،مريم،طه،الأنبياء،الحج،المؤمنون،النور،الفرقان،الشعراء،النمل،القصص،العنكبوت،الروم،لقمان،السجدة،الأحزاب،سبأ،فاطر،يس،الصافات،ص،الزمر،غافر،فصلت،الشورى،الزخرف،الدخان،الجاثية،الأحقاف،محمد،الفتح،الحجرات،ق،الذاريات،الطور،النجم،القمر،الرحمن،الواقعة،الحديد،المجادلة،الحشر،الممتحنة،الصف،الجمعة،المنافقون،التغابن،الطلاق،التحريم،الملك،القلم،الحاقة،المعارج،نوح،الجن،المزمل،المدثر،القيامة،الإنسان،المرسلات،النبأ،النازعات،عبس،التكوير،الانفطار،المطففين،الانشقاق،البروج،الطارق،الأعلى،الغاشية،الفجر،البلد،الشمس،الليل،الضحى،الشرح،التين،العلق،القدر،البينة،الزلزلة،العاديات،القارعة،التكاثر،العصر،الهمزة،الفيل،قريش،الماعون،الكوثر،الكافرون،النصر،المسد،الإخلاص،الفلق،الناس'.split('،');
const JUZ_AYAHS = [148,111,126,131,124,110,149,142,159,127,151,170,154,227,185,269,190,202,339,171,178,169,357,175,246,195,399,137,431,564];
const RECITERS = [
  ['alafasy', 'مشاري العفاسي', 'Alafasy_64kbps', '64/ar.alafasy'],
  ['husary', 'محمود خليل الحصري', 'Husary_64kbps', '64/ar.husary'],
  ['minshawi', 'محمد صديق المنشاوي', 'Minshawy_Murattal_128kbps', '128/ar.minshawi'],
  ['abdulbasit', 'عبد الباسط عبد الصمد', 'Abdul_Basit_Murattal_64kbps', ''],
  ['muaiqly', 'ماهر المعيقلي', 'Maher_AlMuaiqly_64kbps', ''],
  ['sudais', 'عبد الرحمن السديس', 'Abdurrahmaan_As-Sudais_64kbps', ''],
  ['shuraym', 'سعود الشريم', 'Saood_ash-Shuraym_64kbps', ''],
  ['dussary', 'ياسر الدوسري', 'Yasser_Ad-Dussary_128kbps', ''],
  ['qatami', 'ناصر القطامي', 'Nasser_Alqatami_128kbps', ''],
  ['hudhaify', 'علي الحذيفي', 'Hudhaify_64kbps', '64/ar.hudhaify']];
const RKEY = 'khatma-reciter';
let recId = 'alafasy'; try { const r = localStorage.getItem(RKEY); if (RECITERS.some(x => x[0] === r)) recId = r; } catch (e) {}
const reciter = () => RECITERS.find(x => x[0] === recId) || RECITERS[0];
const recOptions = () => RECITERS.map(r => `<option value="${r[0]}"${r[0] === recId ? ' selected' : ''}>${r[1]}</option>`).join('');
const p3 = n => String(n).padStart(3, '0');
const globalAyah = (j, i) => JUZ_AYAHS.slice(0, j - 1).reduce((t, x) => t + x, 0) + i + 1;
function audioUrls(v) {                           // v = {j, i, s, a}; a === 0 is the basmala said before a surah
  if (v.u) return v.u;
  const r = reciter(), s = v.a ? v.s : 1, a = v.a || 1, out = [`https://everyayah.com/data/${r[2]}/${p3(s)}${p3(a)}.mp3`];
  if (r[3]) out.push(`https://cdn.islamic.network/quran/audio/${r[3]}/${v.a ? (v.g || globalAyah(v.j, v.i)) : 1}.mp3`);
  return out;
}
/* Sound for the azkar pages. The pages are pictures, so each zikr is listed here by hand, in the order it is drawn:
   [page, how far down the page it starts, title, source]. A name is a clip in azkar/audio/, cut from the Hisn al-Muslim
   recordings so that only the words written on the page are said; a list of [surah, first ayah, last ayah] is recited by
   the reader chosen for the Quran. null = no recording with the page's wording: the player stops on that zikr for a few
   seconds and says so, then goes on, so that the count never jumps. */
const AZ_AUDIO = {
  sabah: [[1,.27,'اللهم بك أصبحنا','bika-sabah'],[1,.49,'سبحان الله وبحمده عدد خلقه','adada-khalqih'],[1,.75,'أصبحنا على فطرة الإسلام','fitra-sabah'],[2,.14,'أصبحنا وأصبح الملك لله','mulk-sabah'],
    [2,.6,'اللهم إني أسألك العافية','afiya'],[3,.13,'سيد الاستغفار','sayyid-istighfar'],[3,.46,'اللهم فاطر السموات والأرض','fatir'],[3,.74,'بسم الله الذي لا يضر مع اسمه شيء','bismillah-la-yadurr'],
    [4,.09,'الإخلاص والفلق والناس',[[112,1,4],[113,1,5],[114,1,6]]],[4,.6,'سبحان الله وبحمده','subhan-bihamdih'],[4,.74,'لا إله إلا الله وحده لا شريك له','tahlil']],
  masaa: [[1,.27,'اللهم بك أمسينا','bika-masaa'],[1,.48,'أعوذ بكلمات الله التامات','kalimat-tammat'],[1,.74,'أمسينا على فطرة الإسلام',null],[2,.15,'أمسينا وأمسى الملك لله',null],
    [2,.61,'اللهم إني أسألك العافية','afiya'],[3,.1,'سيد الاستغفار','sayyid-istighfar'],[3,.38,'اللهم فاطر السموات والأرض','fatir'],[3,.6,'لا إله إلا الله وحده لا شريك له','tahlil'],
    [3,.77,'بسم الله الذي لا يضر مع اسمه شيء','bismillah-la-yadurr'],[4,.2,'الإخلاص والفلق والناس',[[112,1,4],[113,1,5],[114,1,6]]],[4,.75,'سبحان الله وبحمده','subhan-bihamdih']],
  nawm: [[1,.25,'باسمك اللهم أموت وأحيا','amut-wa-ahya'],[1,.34,'رب قني عذابك','rabbi-qini'],[1,.43,'الحمد لله الذي أطعمنا وسقانا','atamana'],[1,.58,'اللهم خلقت نفسي','khalaqta-nafsi'],
    [1,.79,'باسمك رب وضعت جنبي','wadatu-janbi'],[2,.1,'بسم الله وضعت جنبي',null],[2,.33,'اللهم فاطر السموات والأرض','fatir'],[2,.56,'اللهم رب السموات ورب الأرض','rabb-samawat'],
    [3,.1,'آية الكرسي',[[2,255,255]]],[3,.48,'آخر آيتين من سورة البقرة',[[2,285,286]]],[4,.09,'سورة الكافرون',[[109,1,6]]],
    [4,.35,'الإخلاص والفلق والناس',[[112,1,4],[113,1,5],[114,1,6]]],[5,.27,'التسبيح والتحميد والتكبير','tasbih-nawm'],[5,.53,'اللهم أسلمت نفسي إليك','aslamtu']]
};
const SURAH_G = {2: 7, 109: 6207, 112: 6221, 113: 6225, 114: 6230};   // ayahs before each surah used above, for the second audio source
/* A second voice for the azkar: clips in azkar/audio/v2/<page>-<number>.mp3, made by a voice-cloning model and checked
   word by word. AZ_V2 lists the azkar that have such a clip; the listener picks the voice in the player. */
const AZ_V2 = {sabah: [1,2,3,4,7,8,10,11], masaa: [1,2,3,4,7,8,9,11], nawm: [4,5,7,13]};
/* A third voice: every zikr of the three pages (the Quran passages stay with the reciters) read by an ElevenLabs
   voice from the pages' own vowelled text; one clip per wording in azkar/audio/el/. AZ_EL names the clip of each zikr
   in page order, null where the zikr is Quran. It also fills a zikr that neither other voice has. */
const AZ_EL = {
  sabah: ['bika-sabah', 'adada-khalqih', 'fitra-sabah', 'mulk-sabah', 'afiya', 'sayyid-istighfar', 'fatir', 'bismillah-la-yadurr', null, 'subhan-bihamdih', 'tahlil'],
  masaa: ['bika-masaa', 'kalimat-tammat', 'fitra-masaa', 'mulk-masaa', 'afiya', 'sayyid-istighfar', 'fatir', 'tahlil', 'bismillah-la-yadurr', null, 'subhan-bihamdih'],
  nawm: ['amut-wa-ahya', 'rabbi-qini', 'atamana', 'khalaqta-nafsi', 'bismika-rabbi', 'bismillah-wadatu', 'fatir', 'rabb-samawat', null, null, null, null, 'tasbih-nawm', 'aslamtu']
};
const AZ_VOICES = [['el', 'صوت ElevenLabs (مولَّد آليًا)'], ['reader', 'القارئ (حصن المسلم)'], ['v2', 'الصوت الثاني (مولَّد آليًا)']];
const VKEY = 'khatma-azvoice';
let azVoice = 'el';   // the default; a listener who picked another voice keeps it
try { const v = localStorage.getItem(VKEY); if (AZ_VOICES.some(x => x[0] === v)) azVoice = v; } catch (e) {}
const hasV2 = key => (AZ_V2[key] || []).length > 0;
function setAzVoice(id) {
  if (!AZ_VOICES.some(x => x[0] === id)) return;
  azVoice = id; try { localStorage.setItem(VKEY, id); } catch (e) {}
  const l = player.list;
  if (l && l.key) { const n = l[player.pos].n, was = !player.el.paused || !!l[player.pos].gap, nl = azTracks(l.key); nl.end = l.end;
    player.list = nl; player.seen = n; player.go(Math.max(0, nl.findIndex(x => x.n === n)), true); if (!was) player.el.pause(); }
}
function azTracks(key) {
  const out = [], items = AZ_AUDIO[key]; let n = 0; out.key = key;
  for (const [pg, top, t, src] of items) {
    const el = AZ_EL[key][n];
    if (el && (azVoice === 'el' || (!src && !AZ_V2[key].includes(n + 1)))) { n++; out.push({n, pg, top, zt: t, u: [`azkar/audio/el/${el}.mp3`]}); continue; }
    /* the second voice, when chosen; it also fills a zikr the reader has no clip for */
    if ((azVoice === 'v2' || !src) && !Array.isArray(src) && AZ_V2[key].includes(n + 1)) { n++; out.push({n, pg, top, zt: t, u: [`azkar/audio/v2/${key}-${n}.mp3`]}); continue; }
    n++;
    if (typeof src === 'string') out.push({n, pg, top, zt: t, u: [`azkar/audio/${src}.mp3`]});
    else if (!src) out.push({n, pg, top, zt: t, gap: true});
    else if (src) for (const [s, from, to] of src) for (let x = from; x <= to; x++)
      out.push({n, pg, top, zt: src.length > 1 ? 'سورة ' + SURAHS[s - 1] : t, s, a: x, g: SURAH_G[s] + x});
  }
  out.total = n;
  return out;
}
const trackTitle = v => v.zt || `${SURAHS[v.s - 1]} · آية ${AR(v.a)}`;
const tcache = {};
const getText = j => tcache[j] || (tcache[j] = fetch(`data/text/${String(j).padStart(2,'0')}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { delete tcache[j]; return null; }));
const AR_IN = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const ICO = {
  play:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.86l11.1-6.86a1 1 0 0 0 0-1.72L9.520 4.280A1 1 0 0 0 8 5.140z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.500" width="4.500" height="15" rx="1.200"/><rect x="13.500" y="4.500" width="4.500" height="15" rx="1.200"/></svg>',
  skip:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5.500v13a.8.8 0 0 0 1.240.670L16 13.300V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.700L7.240 4.830A.8.8 0 0 0 6 5.500z"/></svg>',
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  ear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15.500a2 2 0 0 1-2 2h-1v-6h3zM3 15.500a2 2 0 0 0 2 2h1v-6H3z"/></svg>',
  copy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'};
let toastT = null;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
async function copyText(text, okMsg) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); ok = document.execCommand('copy'); ta.remove(); } catch (e2) {}
  }
  toast(ok ? okMsg : 'تعذّر النسخ من هذا المتصفح');
  return ok;
}
const ayahCopy = v => `﴿${v.t}﴾ [${SURAHS[v.s - 1]}: ${AR_IN(v.a)}]`;
function wardCopy(list, title) {                  // a whole reading: surah headings, basmala, each ayah followed by its number
  let out = '', cur = '';
  const flush = () => { if (cur) { out += cur.trim() + '\n'; cur = ''; } };
  for (const v of list) {
    if (v.a === 1) { flush(); out += (out ? '\n' : '') + 'سورة ' + SURAHS[v.s - 1] + '\n'; if (v.s !== 1 && v.s !== 9) out += 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ\n'; }
    cur += v.t + ' ﴿' + AR_IN(v.a) + '﴾ ';
  }
  flush();
  const f = list[0], l = list[list.length - 1];
  return out + `\n[${title}: ${SURAHS[f.s - 1]} ${AR_IN(f.a)} – ${SURAHS[l.s - 1]} ${AR_IN(l.a)}]`;
}

/* the player: one <audio> that walks a reading ayah by ayah, so it keeps going with the screen off */
const player = {
  el: null, bar: null, list: null, pos: 0, seen: 0, name: '', bas: false, src: 0, next: null, fails: 0, err: '', retry: null,
  ensure() {
    if (this.el) return;
    const a = this.el = new Audio(); a.preload = 'auto';
    a.addEventListener('ended', () => this.advance());
    a.addEventListener('error', () => this.failed());
    a.addEventListener('playing', () => { this.fails = 0; this.err = ''; this.paint(); });
    a.addEventListener('pause', () => this.paint());
    a.addEventListener('waiting', () => this.paint(true));
    const b = this.bar = document.createElement('div'); b.className = 'player'; b.hidden = true; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'مشغّل التلاوة');
    b.innerHTML = `<div class="pl-top"><div class="pl-info"><b id="plT"></b><span id="plS" aria-live="polite"></span></div><button class="pl-x" id="plX" type="button" aria-label="إيقاف وإغلاق">${ICO.x}</button></div>
      <div class="pl-row"><label class="pl-rec"><span>القارئ</span><select id="plR" aria-label="القارئ">${recOptions()}</select></label><label class="pl-rec" id="plVw" hidden><span>الصوت</span><select id="plV" aria-label="صوت الأذكار">${AZ_VOICES.map(v => `<option value="${v[0]}"${v[0] === azVoice ? ' selected' : ''}>${v[1]}</option>`).join('')}</select></label>
      <div class="pl-ctl"><button id="plP" type="button" class="flip" aria-label="السابق">${ICO.skip}</button><button id="plG" type="button" class="pl-main" aria-label="تشغيل"></button><button id="plN" type="button" aria-label="التالي">${ICO.skip}</button></div></div>`;
    document.body.appendChild(b);
    b.querySelector('#plX').addEventListener('click', () => this.stop());
    b.querySelector('#plG').addEventListener('click', () => this.toggle());
    b.querySelector('#plP').addEventListener('click', () => this.step(-1));
    b.querySelector('#plN').addEventListener('click', () => this.step(1));
    b.querySelector('#plR').addEventListener('change', e => { setReciter(e.target.value); });
    b.querySelector('#plV').addEventListener('change', e => { setAzVoice(e.target.value); });
    if ('mediaSession' in navigator) { const ms = navigator.mediaSession, set = (k, f) => { try { ms.setActionHandler(k, f); } catch (e) {} };
      set('play', () => this.toggle(true)); set('pause', () => this.toggle(false));
      set('previoustrack', () => this.step(-1)); set('nexttrack', () => this.step(1)); }
  },
  start(list, pos, name) {
    this.ensure(); this.list = list; this.name = name; this.fails = 0; this.seen = 0;
    this.bar.hidden = false; document.body.classList.add('pl-on');
    this.go(pos, true);
  },
  go(pos, first) {
    if (!this.list) return;
    if (pos < 0) pos = 0;
    if (pos >= this.list.length) { this.finish(); return; }
    this.pos = pos; const v = this.list[pos]; this.fails = 0;
    this.bas = v.a === 1 && v.s !== 1 && v.s !== 9;   // the basmala is said first; it is not part of the ayah's own file
    this.src = 0; this.load(); this.mark(!first);
  },
  step(d) {                                      // on the azkar pages one zikr can be several recordings: move a whole zikr at a time
    const l = this.list; if (!l) return; const n = l[this.pos].n; let p = this.pos;
    if (n === undefined) { this.go(p + d); return; }
    if (d > 0) { while (p < l.length && l[p].n === n) p++; }
    else { while (p > 0 && l[p - 1].n === n) p--; if (p > 0) { const m = l[--p].n; while (p > 0 && l[p - 1].n === m) p--; } }
    this.go(p);
  },
  cur() { const v = this.list[this.pos]; return this.bas ? {j: v.j, i: v.i, s: v.s, a: 0} : v; },
  load(keepErr) {
    if (!keepErr) this.err = ''; clearTimeout(this.retry);
    if (this.list[this.pos].gap) {                 // no recording for this zikr: wait on it, then go on
      const at = this.pos, list = this.list; try { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); } catch (e) {}
      this.retry = setTimeout(() => { if (this.list === list && this.pos === at) this.go(at + 1); }, 8000); this.paint(); return; }
    const u = audioUrls(this.cur())[this.src]; this.el.src = u;
    const p = this.el.play(); if (p && p.catch) p.catch(() => this.paint());
    this.paint(true);
    const nx = this.list[this.pos + 1];          // warm up the next ayah so there is no gap
    if (!this.bas && nx && !nx.gap && !(nx.a === 1 && nx.s !== 1 && nx.s !== 9)) { try { this.next = new Audio(); this.next.preload = 'auto'; this.next.src = audioUrls(nx)[0]; } catch (e) {} }
    if ('mediaSession' in navigator && window.MediaMetadata) { const v = this.list[this.pos];
      try { navigator.mediaSession.metadata = new MediaMetadata({title: trackTitle(v), artist: v.u ? '' : reciter()[1], album: this.name,
        artwork: [{src: 'icon-512.png', sizes: '512x512', type: 'image/png'}]}); } catch (e) {} }
  },
  advance() { if (this.bas) { this.bas = false; this.src = 0; this.load(); } else this.go(this.pos + 1); },
  failed() {
    if (!this.list || this.list[this.pos].gap) return;
    if (this.src + 1 < audioUrls(this.cur()).length) { this.src++; this.load(); return; }
    if (this.bas) { this.advance(); return; }      // a reciter without a separate basmala file: go on to the ayah
    const at = this.pos, list = this.list;
    if (++this.fails <= 2) { this.err = 'ضعف في الاتصال — إعادة المحاولة…'; this.paint(); clearTimeout(this.retry);   // a weak connection: try the ayah again by itself
      this.retry = setTimeout(() => { if (this.list === list && this.pos === at) { this.src = 0; this.load(true); } }, 2500); return; }
    this.err = navigator.onLine === false ? 'لا يوجد اتصال بالإنترنت' : this.list[this.pos].u ? 'تعذّر تشغيل هذا الذكر — انتقل/ي إلى التالي' : 'تعذّر تشغيل هذه التلاوة — جرّب/ي قارئًا آخر'; this.paint();
  },
  toggle(want) {
    if (!this.list) return; if (this.list[this.pos].gap) { this.go(this.pos + 1); return; }
    const a = this.el, play = want === undefined ? (a.paused || !!a.error || !!this.err) : want;
    if (play) { if (a.error || !a.currentSrc || this.err) { this.fails = 0; this.src = 0; this.load(); } else { const p = a.play(); if (p && p.catch) p.catch(() => this.paint()); } } else a.pause();
  },
  mark(scroll) {
    document.querySelectorAll('.v.on').forEach(e => e.classList.remove('on'));
    const v = this.list[this.pos], el = document.querySelector(`.v[data-v="${v.j}-${v.i}"]`);
    document.querySelectorAll('.azon').forEach(e => e.remove());
    if (v.pg) { const pg = document.querySelectorAll('.azpages .pg')[v.pg - 1];
      if (pg) { const m = document.createElement('i'); m.className = 'azon'; m.style.top = v.top * 100 + '%'; pg.appendChild(m);
        if (this.seen !== v.n) { const r = pg.getBoundingClientRect(); window.scrollTo({top: Math.max(0, scrollY + r.top + v.top * r.height - 130), behavior: smooth()}); } }
      this.seen = v.n; }
    if (el) { el.classList.add('on'); if (scroll) { const r = el.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 250) el.scrollIntoView({block: 'center', behavior: smooth()}); } }
  },
  paint(loading) {
    if (!this.bar || !this.list) return; const v = this.list[this.pos], a = this.el, err = this.err, on = v.gap || (!a.paused && !a.error && !(err && this.fails > 2));
    this.bar.querySelector('#plT').textContent = trackTitle(v);
    const azv = !v.s && !!this.list.key && hasV2(this.list.key), rw = this.bar.querySelector('.pl-rec'), vw = this.bar.querySelector('#plVw');
    rw.hidden = azv; rw.style.visibility = !azv && !v.s ? 'hidden' : ''; vw.hidden = !azv;
    this.bar.querySelector('#plS').textContent = err || `${this.name} · ${AR(v.n || this.pos + 1)} من ${AR(this.list.total || this.list.length)}${v.gap ? ' · لا يوجد تسجيل لهذا الذكر، يُقرأ من الصفحة' : loading && on ? ' · جارٍ التحميل…' : ''}`;
    this.bar.querySelector('#plS').classList.toggle('bad', !!err);
    const g = this.bar.querySelector('#plG'); g.innerHTML = on ? ICO.pause : ICO.play; g.setAttribute('aria-label', on ? 'إيقاف مؤقت' : 'تشغيل');
    this.bar.querySelector('#plP').disabled = v.n ? v.n === this.list[0].n : this.pos === 0;
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; } catch (e) {} }
  },
  finish() { const m = this.list.end || 'انتهت تلاوة ' + this.name; this.stop(); toast(m); },
  stop() {
    if (!this.el) return;
    try { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); } catch (e) {}
    this.list = null; this.next = null; this.err = ''; clearTimeout(this.retry); if (this.bar) this.bar.hidden = true; document.body.classList.remove('pl-on');
    document.querySelectorAll('.v.on').forEach(e => e.classList.remove('on')); document.querySelectorAll('.azon').forEach(e => e.remove());
    if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) {} }
  }
};
function setReciter(id) {
  if (!RECITERS.some(x => x[0] === id)) return;
  recId = id; try { localStorage.setItem(RKEY, id); } catch (e) {}
  document.querySelectorAll('#plR, #recSel').forEach(s => { s.value = id; });
  if (player.list) { const was = !player.el.paused || !!player.el.error; player.go(player.pos, true); if (!was) player.el.pause(); }
}
/* the little sheet that opens when an ayah is tapped */
function ayahSheet(v, onListen) {
  closeSheet();
  const el = document.querySelector(`.v[data-v="${v.j}-${v.i}"]`); if (el) el.classList.add('pick');
  const s = document.createElement('div'); s.className = 'sheet-bg'; s.id = 'sheet';
  s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="خيارات الآية"><div class="sheet-t"><b>${SURAHS[v.s - 1]} · آية ${AR(v.a)}</b></div>
    <p class="sheet-q">${esc(v.t)}</p>
    <button class="btn primary" id="shL" type="button">${ICO.ear}<span>استماع من هذه الآية</span></button>
    <button class="btn" id="shC" type="button">${ICO.copy}<span>نسخ الآية</span></button>
    <button class="btn plain" id="shX" type="button">إغلاق</button></div>`;
  document.body.appendChild(s);
  s.addEventListener('click', e => { if (e.target === s) closeSheet(); });
  s.querySelector('#shX').addEventListener('click', closeSheet);
  s.querySelector('#shC').addEventListener('click', () => { copyText(ayahCopy(v), 'تم نسخ الآية ✓'); closeSheet(); });
  s.querySelector('#shL').addEventListener('click', () => { closeSheet(); onListen(); });
}
function closeSheet() { const s = document.getElementById('sheet'); if (s) s.remove(); document.querySelectorAll('.v.pick').forEach(e => e.classList.remove('pick')); }

/* ---------- day ---------- */
/* each mushaf page has its own font: fonts/p/N.woff2, fetched only when a day needs that page */
const fontLoads = {};
const fontFor = p => fontLoads[p] || (fontLoads[p] = (async () => {
  const f = new FontFace('p' + p, `url(fonts/p/${p}.woff2)`, {display: 'block'});
  document.fonts.add(f); await f.load();
})().catch(e => { delete fontLoads[p]; throw e; }));
/* wait for the pages shown first; the rest of the day loads in the background */
async function loadFonts(now, later, onProgress) {
  let n = 0; onProgress(0, now.length || 1);
  const first = Promise.all(now.map(p => fontFor(p).then(() => onProgress(++n, now.length))));
  later.forEach(p => fontFor(p).catch(() => {}));
  await first;
}
const blockPages = (blocks, bas) => {
  const out = new Set();
  for (const b of blocks) { out.add(b.p); for (const it of b.x) {
    if (it[0] === 'b') bas.forEach(x => out.add(x[0]));
    else if (it[0] !== 'h') it[1].forEach(x => out.add(x[0])); } }
  return [...out];
};
const g = x => `<span class="${x[2] ? 'e' : 'w'}" style="font-family:p${x[0]}">${esc(x[1])}</span>`;
function verse(gl) {
  const sp = gl.map(g);
  if (sp.length >= 2) sp.splice(-2, 2, `<span class="nw">${sp[sp.length - 2]}&nbsp;${sp[sp.length - 1]}</span>`);
  return sp.join(' ');
}
function blockHTML(b, bas, j, vi, on) {
  let out = `<div class="band" style="background:${b.p % 2 ? 'var(--paperA)' : 'var(--paperB)'}">`, txt = [];
  const flush = () => { if (txt.length) { out += `<div class="q">${txt.join(' ')}</div>`; txt = []; } };
  for (const it of b.x) {
    if (it[0] === 'h') { flush(); out += `<div class="surah">${esc(it[1])}</div>`; }
    else if (it[0] === 'b') out += `<div class="bas">${bas.map(g).join(' ')}</div>`;
    else { txt.push(on ? `<span class="v" data-v="${j}-${vi}">${verse(it[1])}</span>` : verse(it[1])); vi++; }
  }
  flush();
  return out + `<div class="pn">${AR(b.p)}</div></div>`;
}
const azLink = (k, note) => { const z = AZK.find(x => x[1] === k); return z ? `<a class="azl" href="#azkar-${z[0]}">${esc(note)} ←</a>` : ''; };
async function showDay(d) {
  frame('home', true);
  setTitle('اليوم ' + AR(d), 'تحميل…');
  app.innerHTML = `<div class="load">تحميل صفحات اليوم ${AR(d)}…<div class="meter"><i id="lp"></i></div><span id="lt"></span></div>`;
  window.scrollTo(0, 0);
  const flat = {}, vstart = {}, text = {}; let bas, pd;
  try {
    await getDays();
    if (d > N()) { location.hash = ''; return; }
    pd = PLAN[d - 1];
    const lp = document.getElementById('lp'), lt = document.getElementById('lt');
    await Promise.all(pd.juz.map(async j => {
      const day = cache[j] || (cache[j] = await (await fetch(`data/day${String(j).padStart(2,'0')}.json`)).json());
      flat[j] = day.s.flatMap(s => s.b); bas = day.bas;
      if (flat[j].length !== J(j).np) throw new Error('pages');
      let c = 0; vstart[j] = flat[j].map(b => { const at = c; c += b.x.filter(it => it[0] === 'v').length; return at; });
      const t = await getText(j); text[j] = t && t.length === c ? t : null;      // without the text the page still reads; listening and copying are left out
    }));
    const wardPages = pd.r.map(r => blockPages(r.flatMap(sg => flat[sg.j].slice(sg.a, sg.b)), bas));
    const firstWard = pendingScroll !== null && wardPages[pendingScroll] ? pendingScroll : 0;
    const now = wardPages[firstWard], later = [...new Set(wardPages.flat())].filter(p => !now.includes(p));
    await loadFonts(now, later, (n, t) => { const f = Math.round(n / t * 100); if (lp) lp.style.width = f + '%'; if (lt) lt.textContent = AR(f) + '%'; });
  } catch (e) { failed(); return; }
  if (location.hash !== '#day-' + d) return;
  const n = N(), L = pd.r.map(label), np = L.reduce((t, x) => t + x.n, 0), ends = endsJuz(d), lastJuz = pd.juz[pd.juz.length - 1];
  const note = k => k === 0 ? 'أذكار الصباح بعد الورد' : k === 2 ? 'أذكار المساء بعد الورد' : k === 4 ? (ends && pd.juz.length === 1 ? 'ختام الجزء ' + AR(lastJuz) : 'ختام ورد اليوم') + ' · ثم أذكار النوم' : '';
  setTitle('اليوم ' + AR(d) + ' · ' + dayTitle(d), dayRange(d));
  const extras = pd.juz.every(j => text[j]);
  /* the ayahs of each reading, in order: where they are in the juz, which surah and ayah, and their text */
  const wardAyahs = pd.r.map(r => r.flatMap(sg => { const out = [], vs = vstart[sg.j], end = sg.b < vs.length ? vs[sg.b] : (text[sg.j] || []).length;
    if (extras) for (let i = vs[sg.a]; i < end; i++) { const t = text[sg.j][i]; out.push({j: sg.j, i, s: t[0], a: t[1], t: t[2]}); }
    return out; }));
  const rows = L.map((s, k) => `
    <div class="sess">
      <input type="checkbox" class="tk" id="t${k}" data-k="${k}" aria-label="تم ورد ${PRAY[k]}" ${isDone(d,k)?'checked':''}>
      <div><button class="nm" data-to="${k}">${PRAY[k]}</button><div class="rg">${esc(s.from)} ← ${esc(s.to)}</div></div>
      <div class="pp">ص ${s.pg}<br>${minutes(s.n)} د</div>
      ${note(k) ? `<div class="nt">${azLink(k, note(k))}</div>` : ''}
    </div>`).join('');
  const readings = L.map((s, k) => {
    const nextBtn = k < 4
      ? `<button class="btn primary" data-to="${k+1}">الورد القادم: ${PRAY[k+1]} · ص ${L[k+1].pg}</button>`
      : (d < n ? `<a class="btn primary" href="#day-${d+1}">${ends ? 'مبارك! أتممتم ' + (pd.juz.length > 1 ? 'الجزأين' : 'الجزء ' + AR(lastJuz)) : 'أتممتم ورد اليوم'} · إلى اليوم ${AR(d+1)}</a>`
               : `<div class="z">مبارك! ختمتم القرآن الكريم كاملًا — تقبّل الله منكم</div>`);
    const blocks = pd.r[k].flatMap(sg => flat[sg.j].slice(sg.a, sg.b).map((b, x) => [b, sg.j, vstart[sg.j][sg.a + x]]));
    return `<section class="reading" id="r${k}">
      <div class="rh"><span class="k">${AR(k+1)}</span><div><b>ورد ${PRAY[k]}</b><span>ص ${s.pg} · ${esc(s.from)} ← ${esc(s.to)} · ${minutes(s.n)} د</span></div></div>
      ${extras ? `<div class="ract"><button type="button" class="rbtn" data-listen="${k}">${ICO.ear}<span>استماع للورد</span></button><button type="button" class="rbtn" data-copyward="${k}">${ICO.copy}<span>نسخ نص الورد</span></button><p>أو اضغط/ي على أي آية للاستماع منها أو نسخها.</p></div>` : ''}
      ${blocks.map(([b, j, vi]) => blockHTML(b, bas, j, vi, extras)).join('')}
      <div class="end">
        <label><input type="checkbox" class="tk" id="e${k}" data-k="${k}" ${isDone(d,k)?'checked':''}> تم ورد ${PRAY[k]} — الحمد لله</label>
        ${note(k) ? azLink(k, note(k)) : ''}
        ${nextBtn}
      </div></section>`;
  }).join('');
  app.innerHTML = `
    <div class="jump"><div class="in">${PRAY.map((p, k) => `<button data-to="${k}" data-j="${k}">${p}</button>`).join('')}</div></div>
    <div class="card dayhd"><span class="num">${AR(d)}</span><div><b>${dayTitle(d)}</b><span>${esc(dayRange(d))}</span><span>${pagesWord(np)} · خمسة أوراد</span></div>
      <div class="size"><button id="qm" aria-label="تصغير خط المصحف">أ−</button><button id="qp" aria-label="تكبير خط المصحف">أ+</button></div></div>
    <div class="card qprev" id="qprev" hidden aria-live="polite"><div class="qprev-hd"><span id="qlvl"></span><button id="qok" type="button">تم</button></div><div id="qtx"></div></div>
    <div class="card tt">${rows}</div>
    <div class="done-banner" id="banner">✓ أتممتم ورد اليوم كاملًا — الحمد لله</div>
    <ul class="rules">
      <li>بعد كل صلاة: ورد (${perReading()}).</li>
      <li>أذكار الصباح بعد الفجر · أذكار المساء بعد العصر · أذكار النوم قبل النوم.</li>
      <li>فاتتك جلسة؟ اقرأها/اقرئيها مع الجلسة اللي بعدها، المهم ${n === 30 ? 'الجزء' : 'ورد اليوم'} يخلص قبل النوم.</li>
      <li>وابعت/ي «تم».</li>
    </ul>
    ${readings}
    <div class="nav">
      ${d > 1 ? `<a class="btn" href="#day-${d-1}">→ اليوم ${AR(d-1)}</a>` : ''}
      <a class="btn" href="#">كل الأيام</a>
      ${d < n ? `<a class="btn" href="#day-${d+1}">اليوم ${AR(d+1)} ←</a>` : ''}
    </div>`;
  if (extras) {
    const listen = (k, pos) => player.start(wardAyahs[k], pos, 'ورد ' + PRAY[k]);
    app.querySelectorAll('[data-listen]').forEach(b => b.addEventListener('click', () => listen(+b.dataset.listen, 0)));
    app.querySelectorAll('[data-copyward]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.copyward; copyText(wardCopy(wardAyahs[k], 'ورد ' + PRAY[k]), 'تم نسخ نص ورد ' + PRAY[k] + ' ✓'); }));
    app.querySelectorAll('.reading').forEach((sec, k) => sec.addEventListener('click', e => {
      const el = e.target.closest('.v'); if (!el) return;
      const pos = wardAyahs[k].findIndex(v => v.j + '-' + v.i === el.dataset.v); if (pos < 0) return;
      ayahSheet(wardAyahs[k][pos], () => listen(k, pos));
    }));
  }
  const banner = app.querySelector('#banner');
  const upd = () => {
    banner.style.display = dayCount(d) === 5 ? 'block' : 'none';
    app.querySelectorAll('[data-j]').forEach(b => { const on = isDone(d, +b.dataset.j); b.classList.toggle('done', on); b.textContent = (on ? '✓ ' : '') + PRAY[b.dataset.j]; });
  };
  upd();
  app.querySelectorAll('.tk').forEach(c => c.addEventListener('change', () => {
    setSegs(R(d, +c.dataset.k), c.checked);
    app.querySelectorAll(`.tk[data-k="${c.dataset.k}"]`).forEach(o => { o.checked = c.checked; });
    upd();
    try { if (c.checked && navigator.vibrate) navigator.vibrate(dayCount(d) === 5 ? [70, 60, 140] : 18); } catch (e) {}
  }));
  app.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => { document.getElementById('r' + b.dataset.to).scrollIntoView({behavior: smooth()}); }));
  const step = [.88, 1, 1.14, 1.28], qm = app.querySelector('#qm'), qp = app.querySelector('#qp'), qprev = app.querySelector('#qprev');
  const lvl = () => { const i = step.indexOf(+(state.qs || 1)); return i < 0 ? 1 : i; };
  const showLvl = () => { const i = lvl(); app.querySelector('#qlvl').textContent = `حجم الخط: ${QS_NAMES[i]} (${AR(i + 1)} من ${AR(step.length)})`; qm.disabled = i === 0; qp.disabled = i === step.length - 1; };
  const sample = () => {
    const src = app.querySelector('.reading .bas') || app.querySelector('.reading .q'); if (!src) return '';
    const c = src.cloneNode(true); if (c.classList.contains('q')) { c.querySelectorAll('.v').forEach((x, i) => { if (i) x.remove(); else x.replaceWith(...x.childNodes); }); [...c.children].slice(8).forEach(x => x.remove()); }
    return c.outerHTML;
  };
  const size = dir => {
    state.qs = step[Math.max(0, Math.min(step.length - 1, lvl() + dir))]; save(); applyPrefs();
    if (qprev.hidden) { app.querySelector('#qtx').innerHTML = sample(); qprev.hidden = false; }
    showLvl();
  };
  showLvl();
  qm.addEventListener('click', () => size(-1));
  qp.addEventListener('click', () => size(1));
  app.querySelector('#qok').addEventListener('click', () => { qprev.hidden = true; });
  if ('IntersectionObserver' in window) {
    watcher = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) app.querySelectorAll('[data-j]').forEach(b => b.classList.toggle('cur', 'r' + b.dataset.j === e.target.id)); }), {rootMargin: '-30% 0px -65% 0px'});
    app.querySelectorAll('.reading').forEach(r => watcher.observe(r));
  }
  if (pendingScroll !== null) { const el = document.getElementById('r' + pendingScroll); pendingScroll = null; if (el) el.scrollIntoView(); }
  else if (scrollMem[d]) window.scrollTo(0, scrollMem[d]);
}

function route() {
  const h = location.hash, m = /^#day-(\d{1,3})$/.exec(h), z = /^#azkar-(sabah|masaa|nawm)$/.exec(h);
  const d = m ? +m[1] : 0;
  if (d >= 1 && d <= 120) showDay(d);
  else if (z) showAzkar(z[1]);
  else if (h === '#azkar') showAzkarHome();
  else if (h === '#settings') showSettings();
  else showHome();
}
window.addEventListener('hashchange', () => {
  const m = /^#day-(\d{1,3})$/.exec(curHash);
  if (m) scrollMem[+m[1]] = window.scrollY;
  prevHash = curHash; curHash = location.hash; route();
});
themeBtn.addEventListener('click', () => {
  const dark = state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  state.theme = dark ? 'light' : 'dark'; save(); applyPrefs();
  if (location.hash === '#settings') showSettings(true);
});
back.addEventListener('click', () => {
  if (/^#azkar-/.test(location.hash)) location.hash = /^#day-/.test(prevHash) ? prevHash : '#azkar';
  else location.hash = '';
});
route();
if (acct) pull(true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(true); else push(); });
window.addEventListener('online', () => pull(true));
if ('serviceWorker' in navigator && location.protocol === 'https:') { try { navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
  const hadCtl = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtl && !reloaded) { reloaded = true; location.reload(); } }); } catch (e) {} }
}
