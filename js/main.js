const BOX_COUNT = { 2: 25, 3: 35, 4: 45, 5: 60, office: 80 };

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const WA = '972543931397';

/* ---------- Lenis (one rAF loop shared with the 3D plan) ---------- */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new Lenis({ autoRaf: false, lerp: 0.1, anchors: { offset: -72 } });
}

/* ---------- headline blur-in (React Bits BlurText, vanilla port) ---------- */
/* split a heading into word spans, keeping <br> and the class of inline spans */
function splitWords(el, cls) {
  let i = 0;
  const out = [];
  const part = (txt, extra) => txt.trim().split(/\s+/).filter(Boolean).forEach(w => {
    const s = document.createElement('span');
    s.className = cls + extra; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i++); s.textContent = w;
    if (out.length) out.push(document.createTextNode(' '));
    out.push(s);
  });
  [...el.childNodes].forEach(n => {
    if (n.nodeType === 3) part(n.textContent, '');
    else if (n.nodeName === 'BR') out.push(document.createElement('br'));
    else part(n.textContent, ' ' + n.className);
  });
  el.replaceChildren(...out);
  return i;
}
// coming back from one of our own pages skips the intro
// the intro runs from js/intro.js (it starts before the big libraries load); here we only wait for it
const INTRO = window.__intro || { hero: Promise.resolve(), over: Promise.resolve() };
if (document.documentElement.classList.contains('intro-js')) { lenis?.stop(); INTRO.over.then(() => lenis?.start()); }
const heroReady = INTRO.hero, introOver = INTRO.over;
$$('[data-blur]').forEach(el => {
  el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
  splitWords(el, 'w');
  // keep the last two words together (no orphan)
  const ws = el.querySelectorAll('.w'); if (ws.length > 2) { const a = ws[ws.length - 2], b = ws[ws.length - 1], nw = document.createElement('span'); nw.style.whiteSpace = 'nowrap'; a.before(nw); nw.append(a, ' ', b); }
  heroReady.then(() => {
    el.classList.add('is-in'); document.documentElement.classList.add('hero-in');
    if (!reduce) new IntersectionObserver(([en]) => { el.classList.toggle('is-in', en.isIntersecting); }).observe(el);
  });
});

/* ---------- the plan ---------- */
const NAMES = { 2: 'דירת ⁦1–2⁩ חדרים', 3: 'דירת 3 חדרים', 4: 'דירת 4 חדרים', 5: 'דירת ⁦5+⁩ חדרים', office: 'משרד' };
const TEAM = { 2: 'צוות של 2', 3: 'צוות של 3', 4: 'צוות של 3', 5: 'צוות של 4', office: 'צוות של 4' };
const stage = $('#plan3d');
let plan = null;
const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 700 }) : setTimeout(fn, 250));
const fallback = () => { if (stage) { stage.classList.add("no-3d"); stage.removeAttribute('tabindex'); stage.removeAttribute('aria-roledescription'); stage.setAttribute('role', 'img'); } };
introOver.then(() => new Promise(idle)).then(() => import('./plan3d.js')).then(({ createPlan }) => {
  try { plan = createPlan(stage, 'assets/img/box-texture.webp'); } catch (e) { plan = null; }
  // without WebGL the plan is a still picture: nothing to focus or turn
  if (!plan && stage) { stage.classList.add('no-3d'); stage.removeAttribute('tabindex'); stage.removeAttribute('aria-roledescription'); stage.setAttribute('role', 'img'); return; }
  const picked = $('#hero-rooms input[name=size]:checked')?.value;
  // the plan is made after the intro, so it was never built yet: build the picked size now
  plan.setSize(picked || '4');
}).catch(fallback);

/* numbers count to their new value (React Bits CountUp, vanilla) */
let shown = BOX_COUNT['4'];
let countRaf = 0;
function countTo(to, render) {
  cancelAnimationFrame(countRaf);
  const from = shown, t0 = performance.now(), dur = reduce ? 0 : 650;
  const tick = now => {
    const k = dur ? Math.min(1, (now - t0) / dur) : 1;
    shown = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    render(shown);
    if (k < 1) countRaf = requestAnimationFrame(tick);
  };
  countRaf = requestAnimationFrame(tick);
}

/* the truck under the quote form fills up with what you choose */
const QT = (() => {
  const g = document.querySelector('.qtruck .qt-items'); if (!g) return null;
  const NS = 'http://www.w3.org/2000/svg';
  // packing order, from the cab wall to the doors: [kind, x, y(top), w, h]
  const S = [['tall', 170, 72, 50, 130], ['fridge', 223, 84, 42, 118], ['flat', 268, 76, 16, 126]];
  const col = (x, n) => { for (let i = 0; i < n; i++) S.push(['box', x, 202 - 30 * (i + 1), 36, 29]); };
  col(287, 4);
  S.push(['sofa', 326, 152, 96, 50], ['box', 329, 122, 30, 29], ['box', 361, 122, 30, 29], ['box', 393, 126, 27, 25], ['box', 333, 93, 28, 28], ['box', 364, 95, 26, 26]);
  col(425, 4);
  S.push(['table', 464, 160, 54, 42], ['box', 467, 134, 24, 25], ['box', 493, 136, 23, 23]);
  col(521, 4);
  const N = { 2: 8, 3: 12, 4: 17, 5: 24, office: 24 };
  const els = S.map(([k, x, y, w, h], i) => {
    const it = document.createElementNS(NS, 'g'); it.setAttribute('class', 'qt-i qt-i--' + k);
    it.style.setProperty('--d', (i * 34) + 'ms');
    const r = document.createElementNS(NS, 'rect');
    Object.entries({ x, y, width: w, height: h, rx: k === 'box' ? 2 : 6 }).forEach(([a, v]) => r.setAttribute(a, v));
    it.append(r);
    if (k === 'box') { const t = document.createElementNS(NS, 'path'); t.setAttribute('d', `M${x + w / 2} ${y}v${h * 0.42}`); t.setAttribute('class', 'qt-tape'); it.append(t); }
    g.append(it); return it;
  });
  // stretch-film rolls by the doors when packing is needed
  const rolls = [0, 1, 2].map(i => {
    const it = document.createElementNS(NS, 'g'); it.setAttribute('class', 'qt-i qt-roll');
    it.style.setProperty('--d', (i * 90) + 'ms');
    const c = document.createElementNS(NS, 'rect');
    Object.entries({ x: 560 + (i % 2) * 0, y: 202 - 26 * (i + 1) + 2, width: 20, height: 24, rx: 4 }).forEach(([a, v]) => c.setAttribute(a, v));
    it.append(c); g.append(it); return it;
  });
  const box = g.closest('.qtruck');
  let office = box.classList.contains('is-office'), timer = 0;
  const load = n => els.forEach((el, i) => el.classList.toggle('is-in', i < n));
  return (size, packing) => {
    const n = N[size] ?? 17, toOffice = size === 'office';
    rolls.forEach(el => el.classList.toggle('is-in', !!packing));
    clearTimeout(timer);
    if (toOffice === office || reduce) {                 // same kind: just add or take away
      office = toOffice; box.classList.toggle('is-office', office);
      els.forEach(el => el.classList.remove('is-out')); load(n); return;
    }
    // home <-> office: the load slides out through the back doors (nearest the doors first),
    // the hold stands empty for a beat, then the new load drops in from the cab wall forward
    office = toOffice;
    const going = els.filter(el => el.classList.contains('is-in'));
    going.forEach((el, k) => { el.style.setProperty('--o', ((going.length - 1 - k) * 28) + 'ms'); el.classList.remove('is-in'); el.classList.add('is-out'); });
    box.classList.add('is-swap');
    timer = setTimeout(() => {
      els.forEach(el => el.classList.add('qt-reset')); els.forEach(el => el.classList.remove('is-out'));
      void box.getBoundingClientRect();
      els.forEach(el => el.classList.remove('qt-reset'));
      box.classList.toggle('is-office', office);
      box.classList.remove('is-swap'); void box.getBoundingClientRect(); box.classList.add('is-bounce');
      load(n);
      timer = setTimeout(() => box.classList.remove('is-bounce'), 1400);
    }, going.length * 28 + 520);
  };
})();
function fillTruck() {
  const f = document.getElementById('qform'); if (!QT || !f) return;
  QT(f.elements.qsize.value || '4', f.elements.packing.checked);
}

function setSize(size) {
  plan?.setSize(size);
  $('#sheet-name').textContent = NAMES[size];
  stage?.setAttribute('aria-label', `תוכנית תלת־ממד של ${NAMES[size].replace(/[\u2066-\u2069]/g, '')} עם ${size === 'office' ? 'הארגזים' : 'הקרטונים'} המתוכננים.${plan ? ' אפשר לסובב אותה בחיצים.' : ''}`);
  const q = $(`input[name=qsize][value="${size}"]`);
  if (q) q.checked = true;
  fillTruck();
}
setSize('4');
$$('input[name=size]').forEach(r => r.addEventListener('change', () => setSize(r.value)));
$('#hero-rooms').addEventListener('submit', e => {
  e.preventDefault();
  go(2);
  scrollToEl($('#quote'));
});

function scrollToEl(el) {
  if (lenis) lenis.scrollTo(el, { offset: -72, duration: 1.4 });
  else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}
$$('a[href^="#"]:not(.skip)').forEach(a => a.addEventListener('click', e => {
  const href = a.getAttribute('href');
  if (!href.startsWith('#') || href.length < 2) return;
  const t = document.querySelector(href);
  if (!t) return;
  e.preventDefault();
  scrollToEl(a.getAttribute('href') === '#top' ? document.body : t);
}));

/* ---------- route: dashed (planned) line turns solid as you scroll ---------- */
/* style writes only when the value changes, so a still page does no style work */
const _sv = new WeakMap();
function setVar(el, k, v) { let m = _sv.get(el); if (!m) _sv.set(el, m = {}); if (m[k] !== v) { m[k] = v; el.style.setProperty(k, v); } }
function setTf(el, v) { let m = _sv.get(el); if (!m) _sv.set(el, m = {}); if (m.tf !== v) { m.tf = v; el.style.transform = v; } }
const route = $('#route');
const stops = route ? $$('.stop', route) : [];
const road = $('.road'), truck = $('.road__truck'), wheels = $$('.road .wheel');
function routeProgress() {
  if (!route) return null;   // r62: the how-it-works section was taken out
  const r = route.getBoundingClientRect();
  const vh = innerHeight;
  const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
  if (r.bottom < -vh || r.top > vh * 2) return null;
  // the truck drives the same progress as the stops, reaching each pin as it lights
  const dist = truck && !reduce ? (road.clientWidth - truck.getBoundingClientRect().width) * Math.min(1, p * 1.08) : 0;
  return () => {
    setVar(route, '--p', p.toFixed(4));
    stops.forEach((s, i) => s.classList.toggle('is-done', p >= (i + 0.35) / stops.length));
    if (truck && !reduce) {
      setTf(truck, 'translateX(' + (-dist).toFixed(1) + 'px)');
      wheels.forEach(w => setTf(w, 'rotate(' + (-dist * 1.6).toFixed(1) + 'deg)'));
    }
  };
}

/* ---------- videos play only while visible ---------- */
const vio = new IntersectionObserver(es => es.forEach(en => {
  const v = en.target;
  if (en.isIntersecting && !reduce) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); }
  else v.pause();
}), { threshold: 0, rootMargin: '240px 0px' });
const cv = $('.corridor__vid'); if (cv) vio.observe(cv);
// decode every photo ahead of time, one per idle slot, so none is decoded while it scrolls into view
introOver.then(() => setTimeout(() => { const imgs = $$('img'); const next = () => { const im = imgs.shift(); if (!im) return; (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => idle(next)); }; idle(next); }, 900));
introOver.then(() => setTimeout(() => idle(() => $$('.corridor__vid, #truck-vid').forEach(v => { if (v.preload === 'none') v.preload = 'metadata'; })), 1200));

/* (no sliders on this page) */
if (false) {
}

/* ---------- mobile dock appears after the hero ---------- */
const dock = $('.dock');
const hero = $('.hero');
const quote = $('#quote');
let quoteVisible = false, footVisible = false;
new IntersectionObserver(([en]) => { footVisible = en.isIntersecting; }, { threshold: 0.05 }).observe(document.querySelector('.foot'));
new IntersectionObserver(([en]) => { quoteVisible = en.isIntersecting; }, { threshold: 0.15 }).observe(quote);

/* ---------- quote stations ---------- */
const form = $('#qform');
const steps = $$('.qstep', form);
const pills = $$('.steps li');
const back = $('#qback'), next = $('#qnext'), send = $('#qsend'), err = $('#qerr');
let step = 1;
const dateIn = form.elements.date;
const today = new Date(); dateIn.min = new Date(today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function go(n) {
  const hadFocus = form.contains(document.activeElement);
  form.dataset.dir = n >= step ? 'fwd' : 'back';
  step = n;
  steps.forEach(s => s.classList.toggle('is-on', +s.dataset.step === n));
  pills.forEach((p, i) => { p.classList.toggle('is-on', i + 1 === n); p.classList.toggle('is-done', i + 1 < n); });
  back.hidden = n === 1;
  next.hidden = n === 4;
  send.hidden = n !== 4;
  err.textContent = '';
  if (n === 4) preview();
  $('#qstatus').textContent = `שלב ${n} מתוך 4: ${pills[n - 1].textContent}`;
  // keyboard and screen-reader users land on the first field of the new step
  if (hadFocus) { const t = steps[n - 1].querySelector('input:checked, input:not([type=radio]), select'); t?.focus({ preventScroll: true }); }
}

const MSG = {
  from: 'מאיזו עיר יוצאים? אפשר לכתוב רק את שם העיר.',
  to: 'לאיזו עיר עוברים?',
  date: 'בחרו תאריך מועדף. אם עוד לא סגור, בחרו תאריך משוער וסמנו "גמיש".',
  name: 'איך לפנות אליכם?',
  phone: 'צריך טלפון כדי לחזור אליכם, למשל 050-1234567.'
};
function check(n) {
  const fields = $$('input[required]', steps[n - 1]);
  for (const f of fields) {
    // a phone needs 9 or 10 real digits, whatever dashes or spaces are typed between them
    const digits = f.name === 'phone' ? f.value.replace(/\D/g, '') : '';
    const ok = f.value.trim() && f.checkValidity() && (f.name !== 'phone' || /^0\d{8,9}$/.test(digits));
    f.setAttribute('aria-invalid', ok ? 'false' : 'true');
    if (!ok) { err.textContent = MSG[f.name] || 'חסר פרט.'; f.classList.remove('is-shake'); void f.offsetWidth; f.classList.add('is-shake'); f.focus(); return false; }
  }
  return true;
}

function text() {
  const f = form.elements;
  const size = NAMES[f.qsize.value];
  const d = f.date.value ? new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(f.date.value)) : '';
  return [
    'שלום פרימיום הובלות, אשמח להצעת מחיר:',
    `• ${size}${f.packing.checked ? ', כולל אריזה' : ''}`,
    `• מ${f.from.value.trim()} (קומה ${f.floorFrom.value}) ל${f.to.value.trim()} (קומה ${f.floorTo.value})`,
    `• ${f.elevator.checked ? 'יש מעלית בשני הבניינים' : 'אין מעלית באחד הבניינים'}`,
    `• תאריך: ${d}${f.flex.checked ? ' (גמיש)' : ''}`,
    `${f.name.value.trim()} · ${f.phone.value.trim()}`
  ].join('\n');
}
function preview() { $('#wa-preview').textContent = text(); }
form.addEventListener('input', () => { if (step === 4) preview(); });
form.addEventListener('change', e => {
  if (e.target.name === 'qsize') { const h = $(`input[name=size][value="${e.target.value}"]`); if (h) h.checked = true; setSize(e.target.value); }
});

next.addEventListener('click', () => { if (check(step)) go(step + 1); });
back.addEventListener('click', () => go(step - 1));
form.addEventListener('keydown', e => { if (e.key === 'Enter' && step < 4 && e.target.tagName === 'INPUT') { e.preventDefault(); next.click(); } });
form.addEventListener('submit', e => {
  e.preventDefault();
  if (!check(4)) return;
  if (window.gtag) gtag('event', 'generate_lead', { method: 'quote_form' });
  const url = `https://wa.me/${WA}?text=${encodeURIComponent(text())}`;
  // the truck drives off as the message goes out
  const tv = $('#truck-vid'); const wrap = $('.quote__truck');
  if (!reduce) { wrap.classList.add('is-on'); tv.currentTime = 0; tv.play().catch(() => {}); }
  send.disabled = true;
  setTimeout(() => { send.disabled = false; }, 2500);
  const wl = $('#walink'); $('#walink-a').href = url; wl.hidden = false;
  try { window.open(url, '_blank', 'noopener'); } catch (e) {}
});

/* ---------- quiet motion: reveal, parallax, the truck ---------- */
if (!reduce) {
  document.documentElement.classList.add('js-motion');
  const groups = ['.promise .eyebrow', '.promise .h2', '.promise__lede', '.pillars', '.how .h2', '.route', '.services .eyebrow', '.services .h2', '.svc-list', '.serve .eyebrow', '.serve .h2', '.serve__lede', '.serve__grid', '.serve__foot', '.how .eyebrow', '.faq .eyebrow', '.faq__more', '.plates .h2', '.plates__swiper', '.quote__intro', '.qform', '.faq .h2', '.faq__list'];
  const kids = { '.route': '.stop', '.svc-list': '.svc', '.pillars': '.pillar', '.serve__grid': '.scard' };
  // stagger only what enters together; cards retire the reveal so their own hover transitions return
  const rio = new IntersectionObserver(es => {
    es.filter(e => e.isIntersecting).forEach((en, i) => { en.target.style.setProperty('--d', Math.min(i, 4)); en.target.classList.add('is-in'); });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  // once fully off screen it resets, so it plays again on the way back (cards get their reveal back too)
  const again = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) return;
    en.target.dataset.reveal = ''; en.target.classList.toggle('is-in', false);
  }), { threshold: 0 });
  const retire = el => el.addEventListener('transitionend', e => { if (e.target === el && e.propertyName === 'transform') { el.removeAttribute('data-reveal'); el.style.removeProperty('--d'); } });
  groups.forEach(sel => {
    const box = $(sel); if (!box) return;
    const items = kids[sel] ? $$(kids[sel], box) : [box];
    items.forEach((el, i) => { if (el.classList.contains('h2')) { const m = document.createElement('span'); m.className = 'mask'; m.append(...el.childNodes); el.append(m); } el.dataset.reveal = ''; if (el.matches('.pillar, .stop, .svc, .scard')) retire(el); rio.observe(el); again.observe(el); });
  });
  // photos wipe in from the right
  const wio = new IntersectionObserver(es => es.forEach(en => {
    if (en.intersectionRatio >= 0.2) en.target.classList.add('is-in');
    else if (!en.isIntersecting) en.target.classList.toggle('is-in', false);
  }), { threshold: [0, 0.2] });
  $$('.ph').forEach(p => { p.classList.add('wipe'); wio.observe(p); });

  if (matchMedia('(pointer: fine)').matches) {
    // magnetic buttons
    $$('.btn--lg, .top .btn').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) / r.width, y = (e.clientY - r.top - r.height / 2) / r.height;
        b.style.setProperty('--tx', (x * 10).toFixed(1) + 'px'); b.style.setProperty('--ty', (y * 8 - 2).toFixed(1) + 'px');
      });
      b.addEventListener('pointerleave', () => { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); });
    });
    // spotlight cards (React Bits SpotlightCard, vanilla)
    $$('.pillar').forEach(c => c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }));
  }
}
const top = $('.top');
const phs = reduce ? [] : $$('.ph');
function motion() {
  const vh = innerHeight;
  const seen = [];
  for (const p of phs) {
    const r = p.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    seen.push([p, (r.top + r.height / 2 - vh / 2) / vh]);
  }
  return () => { for (const [p, k] of seen) {
    setVar(p.firstElementChild, '--py', (k * -22).toFixed(1) + 'px');
    // slow push-in as the photo travels up the screen, and a light sweep that crosses it
    setVar(p, '--ps', (1.1 + Math.max(-0.06, Math.min(0.06, k * 0.09))).toFixed(4));
    // sheen position 0..1, moved with a transform (no repaint)
    setVar(p, '--shp', ((Math.max(-1, Math.min(1, k * 1.6)) * 60 + 50) / 100).toFixed(3));
  } };
}

/* ---------- the gold route: the move drawn on a map of the centre ---------- */
const CITY = {
  'נתניה': [34.857, 32.321], 'הרצליה': [34.844, 32.166], 'רמת השרון': [34.839, 32.146], 'רעננה': [34.871, 32.184],
  'כפר סבא': [34.907, 32.175], 'הוד השרון': [34.888, 32.150], 'ראש העין': [34.956, 32.096], 'פתח תקווה': [34.887, 32.084],
  'בני ברק': [34.833, 32.084], 'רמת גן': [34.824, 32.068], 'גבעתיים': [34.812, 32.072], 'תל אביב': [34.781, 32.085],
  'קריית אונו': [34.855, 32.063], 'אור יהודה': [34.850, 32.030], 'יהוד': [34.888, 32.033], 'חולון': [34.779, 32.016],
  'בת ים': [34.750, 32.023], 'ראשון לציון': [34.789, 31.964], 'רחובות': [34.811, 31.894], 'מודיעין': [35.010, 31.898]
};
const ALIAS = { 'תא': 'תל אביב', 'תל אביב יפו': 'תל אביב', 'יפו': 'תל אביב', 'פת': 'פתח תקווה', 'פתח תקוה': 'פתח תקווה',
  'ראשלצ': 'ראשון לציון', 'ראשון': 'ראשון לציון', 'כפס': 'כפר סבא', 'קרית אונו': 'קריית אונו', 'מודיעין מכבים רעות': 'מודיעין', 'רמה"ש': 'רמת השרון', 'רמהש': 'רמת השרון' };
const cityOf = v => {
  const n = v.trim().replace(/["'״׳]/g, '').replace(/[-–]/g, ' ').replace(/\s+/g, ' ');
  if (CITY[n]) return n;
  if (ALIAS[n]) return ALIAS[n];
  return Object.keys(CITY).find(k => k.replace(/\s/g, '') === n.replace(/\s/g, '')) || null;
};
const P = ([lon, lat]) => [((lon - 34.62) / 0.43) * 365, ((32.36 - lat) / 0.5) * 500];
const svgNS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs, parent) => { const e = document.createElementNS(svgNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.appendChild(e); return e; };
const msvg = $('#routemap-svg'), chip = $('#route-chip'), mapBox = $('#routemap');
const COAST = [[34.885, 32.36], [34.855, 32.33], [34.84, 32.27], [34.815, 32.2], [34.8, 32.16], [34.785, 32.12], [34.768, 32.09], [34.755, 32.05], [34.742, 32.02], [34.725, 31.98], [34.705, 31.94], [34.685, 31.9], [34.665, 31.86]].map(P);
const coastD = 'M' + COAST.map(p => p.map(n => n.toFixed(1)).join(' ')).join(' L');
mk('defs', {}, msvg).innerHTML = '<linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#9c7f45"/><stop offset=".5" stop-color="#f1dfae"/><stop offset="1" stop-color="#c8a96a"/></linearGradient><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>';
mk('path', { d: coastD + ' L0 500 L0 0 Z', class: 'rm-sea' }, msvg);
mk('path', { d: coastD, class: 'rm-coast', pathLength: 1 }, msvg);
[['השרון', 34.93, 32.25], ['גוש דן', 34.88, 32.115], ['המרכז', 34.93, 31.95]].forEach(([t, lon, lat]) => {
  const [x, y] = P([lon, lat]); mk('text', { x, y, class: 'rm-region' }, msvg).textContent = t;
});
mk('text', { x: 40, y: 300, class: 'rm-sea-label' }, msvg).textContent = 'הים התיכון';
const dots = {};
for (const name in CITY) {
  const [x, y] = P(CITY[name]);
  const g = mk('g', { class: 'rm-city', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, msvg);
  mk('circle', { r: 9, class: 'rm-ring' }, g);
  mk('circle', { r: 2.6, class: 'rm-dot' }, g);
  mk('text', { y: -9, class: 'rm-label' }, g).textContent = name;
  g.style.setProperty('--tw', (Math.random() * 4).toFixed(2));
  dots[name] = g;
}
const routeG = mk('g', { class: 'rm-route' }, msvg);
const rPath = mk('path', { class: 'rm-line', d: '' }, routeG);
const rGlow = mk('path', { class: 'rm-glow', d: '' }, routeG);
const rComet = mk('path', { class: 'rm-comet', d: '' }, routeG);
const rTruck = mk('g', { class: 'rm-truck' }, routeG);
const rTruckIn = mk('g', {}, rTruck);
mk('rect', { x: -9, y: -6, width: 12, height: 9, rx: 1.4, class: 'rm-truck__box' }, rTruckIn);
mk('path', { d: 'M3.6 -3.4h3.2l2.6 3v3.4h-5.8z', class: 'rm-truck__cab' }, rTruckIn);
mk('circle', { cx: -5.6, cy: 3.6, r: 1.8, class: 'rm-truck__wheel' }, rTruckIn);
mk('circle', { cx: 5.6, cy: 3.6, r: 1.8, class: 'rm-truck__wheel' }, rTruckIn);
const placeTruck = (at, L) => {
  const p = rPath.getPointAtLength(at), q = rPath.getPointAtLength(Math.min(L, at + 1)), o = rPath.getPointAtLength(Math.max(0, at - 1));
  const ang = Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI, flip = Math.abs(ang) > 90;
  rTruck.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  rTruckIn.setAttribute('transform', `rotate(${(flip ? ang + 180 : ang).toFixed(1)}) scale(${flip ? -1.25 : 1.25} 1.25) translate(0 -3)`);
  rTruck.style.opacity = 1;
};
const kmOf = (a, b) => { const R = 6371, t = Math.PI / 180, dLa = (b[1] - a[1]) * t, dLo = (b[0] - a[0]) * t;
  const s = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * t) * Math.cos(b[1] * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
let routeKey = '', truckRaf = 0;
function drawRoute() {
  const f = form.elements, a = cityOf(f.from.value), b = cityOf(f.to.value);
  for (const n in dots) dots[n].classList.toggle('is-on', n === a || n === b);
  const parts = [];
  if (f.from.value.trim() || f.to.value.trim()) parts.push((f.from.value.trim() || '…') + ' ← ' + (f.to.value.trim() || '…'));
  if (a && b && a !== b) parts.push('כ־' + Math.max(1, Math.round(kmOf(CITY[a], CITY[b]) * 1.25)) + ' ק״מ');
  if (f.date.value) parts.push(new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long' }).format(new Date(f.date.value)));
  chip.textContent = parts.length ? parts.join(' · ') : 'כתבו מאיפה ולאן, והמסלול שלכם יופיע על המפה.';
  chip.classList.toggle('is-set', !!(a && b));
  const key = a && b ? a + '>' + b : '';
  if (key === routeKey) return;
  routeKey = key;
  cancelAnimationFrame(truckRaf);
  routeG.classList.remove('is-drawn');
  if (!key) { [rPath, rGlow, rComet].forEach(p => p.setAttribute('d', '')); rTruck.style.opacity = 0; return; }
  const [x1, y1] = P(CITY[a]), [x2, y2] = P(CITY[b]);
  let d;
  if (a === b) d = `M${x1} ${y1} m0 -14 a14 14 0 1 1 -0.1 0`;
  else { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, k = 0.28;
    d = `M${x1.toFixed(1)} ${y1.toFixed(1)} Q${(mx - dy * k).toFixed(1)} ${(my + dx * k).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`; }
  [rPath, rGlow, rComet].forEach(p => p.setAttribute('d', d));
  const L = rPath.getTotalLength();
  routeG.style.setProperty('--L', L.toFixed(1));
  void routeG.getBoundingClientRect();
  routeG.classList.add('is-drawn');
  if (reduce) { placeTruck(L, L); return; }
  const t0 = performance.now(), dur = Math.min(2200, 900 + L * 6);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    placeTruck(L * e, L);
    if (k < 1) truckRaf = requestAnimationFrame(step);
  };
  truckRaf = requestAnimationFrame(step);
}
form.addEventListener('input', drawRoute);
form.addEventListener('change', drawRoute);
form.elements.packing.addEventListener('change', fillTruck);
fillTruck();
new IntersectionObserver(([en]) => { if (en.intersectionRatio >= 0.25) mapBox.classList.add('is-in'); else if (!en.isIntersecting) mapBox.classList.toggle('is-in', false); }, { threshold: [0, 0.25] }).observe(mapBox);
// on phones the map sits inside the route step, right under the two city fields
const homeOfMap = mapBox.parentElement, mqMap = matchMedia('(max-width: 980px)');
const placeMap = () => { if (mqMap.matches) $('.qnav', form).after(mapBox); else homeOfMap.appendChild(mapBox); };
mqMap.addEventListener('change', placeMap); placeMap();

/* ---------- trust strip: numbers count when it comes into view ---------- */
const statNums = $$('.trust [data-count]');
let statRun = 0, statArmed = true;
new IntersectionObserver(([en]) => {
  if (!en.isIntersecting) { statArmed = true; return; }        // fully gone: count again next time
  if (en.intersectionRatio < 0.4 || !statArmed) return;
  statArmed = false; const run = ++statRun;
  statNums.forEach((s, k) => {
    const to = +s.dataset.count, from = s.dataset.from ? +s.dataset.from : 0, dur = reduce ? 0 : 1400, t0 = performance.now() + k * 120;
    const tick = now => { if (run !== statRun) return; const q = dur ? Math.min(1, Math.max(0, (now - t0) / dur)) : 1, e = 1 - Math.pow(1 - q, 4);
      s.textContent = Math.round(from + (to - from) * e); if (q < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}, { threshold: [0, 0.4] }).observe($('.trust'));

/* ---------- slogan: each word lights up with scroll (React Bits ScrollReveal, vanilla) ---------- */
const litEl = $('[data-lit]'), sloganSec = $('.slogan');
const litN = splitWords(litEl, 'lw');
const litWords = $$('.lw', litEl);
function sloganProgress() {
  if (reduce) return null;
  const r = sloganSec.getBoundingClientRect(), vh = innerHeight;
  if (r.bottom < 0 || r.top > vh) return null;
  const sh = sloganSec.firstElementChild.offsetHeight || vh;
  // a full-screen pin lights the words while pinned; the shorter phone pin lights them as it comes in
  const p = sh >= vh * 0.95
    ? Math.min(1, Math.max(0, (vh * 0.3 - r.top) / Math.max(1, r.height - vh)))
    : Math.min(1, Math.max(0, (vh * 0.6 - r.top) / Math.max(1, r.height - sh + vh * 0.3)));
  return () => {
    litWords.forEach((w, i) => w.classList.toggle('is-lit', p * (litN + 0.6) > i + 0.6));
    setVar(sloganSec, '--sp', p.toFixed(3));
  };
}
if (reduce) { litWords.forEach(w => w.classList.add('is-lit')); sloganSec.style.setProperty('--sp', 1); }

/* ---------- footer mark rises in ---------- */
new IntersectionObserver(([en]) => { const m = $('.foot__mark'); if (en.intersectionRatio >= 0.3) m.classList.add('is-in'); else if (!en.isIntersecting) m.classList.toggle('is-in', false); }, { threshold: [0, 0.3] }).observe($('.foot__mark'));

/* ---------- dark sections open up from a rounded card to full width ---------- */
const darks = reduce ? [] : $$('.how, .quote');
let craneT = 0;   // set by the crane scene: where its dark sheet hands over to the quote (px from the top)
function darkOpen() {
  const vh = innerHeight, out = [];
  for (const s of darks) {
    const top = s.getBoundingClientRect().top;
    if (top > vh || top < -vh) continue;
    // after the crane, the quote rises as the card the box opened, then goes full width as it reaches the top
    const e = craneT && s.id === 'quote' ? top / craneT : (top - vh * 0.12) / (vh * 0.7);
    out.push([s, Math.min(1, Math.max(0, e))]);
  }
  return () => { for (const [s, e] of out) { setVar(s, '--e', (Math.round(e * 40) / 40).toFixed(3)); s.classList.toggle('is-open', e === 0); } };
}

/* ---------- one loop ---------- */
let lastY = -1, lastW = 0, lastH = 0, lastQ = null, lastF = null;
function loop(t) {
  lenis?.raf(t);
  plan?.render(t);
  const sy = scrollY;
  if (sy !== lastY || innerWidth !== lastW || innerHeight !== lastH || quoteVisible !== lastQ || footVisible !== lastF) {
    lastY = sy; lastW = innerWidth; lastH = innerHeight; lastQ = quoteVisible; lastF = footVisible;
    // measure everything first, then write: the page is laid out once per frame, not once per section
    const writes = [routeProgress(), motion(), sloganProgress(), darkOpen()];
    const pastHero = hero.getBoundingClientRect().bottom < 0;
    for (const w of writes) if (w) w();
    dock.classList.toggle('is-on', pastHero && !quoteVisible && !footVisible);
    top.classList.toggle('is-scrolled', sy > 8);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ---------- the gold thread: one line that draws from the hero to the map (GSAP ScrollTrigger) ---------- */
(() => {
  const G = window.gsap, ST = window.ScrollTrigger;
  // the thread is switched off (client asked to remove the scroll line); Lenis still feeds ScrollTrigger
  if (G && ST) { G.registerPlugin(ST); if (lenis) lenis.on('scroll', ST.update); }
  return;
  const NS = 'http://www.w3.org/2000/svg';
  const wrap = document.createElement('div'); wrap.className = 'thread'; wrap.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(NS, 'svg');
  const base = document.createElementNS(NS, 'path'); base.setAttribute('class', 'thread__base');
  const line = document.createElementNS(NS, 'path'); line.setAttribute('class', 'thread__line');
  const tip = document.createElementNS(NS, 'circle'); tip.setAttribute('class', 'thread__tip'); tip.setAttribute('r', 3.2);
  svg.append(base, line, tip); wrap.append(svg); document.body.append(wrap);
  const nodesG = document.createElementNS(NS, 'g'); svg.insertBefore(nodesG, tip);
  const eyebrows = [...document.querySelectorAll('.eyebrow:not(.tb__eyebrow)')];
  let total = 1, nodes = [];
  const docY = el => el.getBoundingClientRect().top + scrollY;

  function build() {
    const W = document.documentElement.clientWidth, H = document.documentElement.scrollHeight;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
    wrap.style.height = H + 'px';
    const box = document.querySelector('.hero').getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(document.querySelector('.hero')).paddingInlineStart) || 20;
    const cr = box.right - pad;                    // right edge of the content column (RTL start)
    const gx = Math.min(W - 9, cr + Math.max(9, (W - cr) * 0.45));   // the gutter the thread runs in
    const endEl = [document.querySelector('#routemap'), document.querySelector('.qform')].find(e => e && e.offsetParent);
    endEl.style.position = 'static';                   // measure it unpinned
    const er = endEl.getBoundingClientRect();
    const end = [Math.min(er.right - 22, gx - 30), docY(endEl) + 22];
    endEl.style.position = '';
    const pts = eyebrows.filter(e => e.offsetParent && docY(e) < end[1]).map(e => {
      const r = e.getBoundingClientRect(); return { x: Math.min(r.right, gx - 14), y: r.top + scrollY + r.height / 2 };
    });
    // path: start at the hero eyebrow, run down the gutter, touch each section's eyebrow, end on the map
    const s = pts[0];
    let d = 'M' + s.x + ' ' + s.y + ' C' + (s.x + (gx - s.x) * .7) + ' ' + s.y + ' ' + gx + ' ' + (s.y + 30) + ' ' + gx + ' ' + (s.y + 90);
    let y = s.y + 90;
    nodes = [];
    for (const p of pts.slice(1)) {
      const ny = p.y; if (ny - 120 > y) { d += ' L' + gx + ' ' + (ny - 60); y = ny - 60; }
      // a small bow towards the eyebrow line, then back to the gutter
      d += ' C' + gx + ' ' + (ny - 20) + ' ' + (gx - 10) + ' ' + ny + ' ' + (gx - 16) + ' ' + ny;
      d += ' C' + (gx - 10) + ' ' + ny + ' ' + gx + ' ' + (ny + 20) + ' ' + gx + ' ' + (ny + 60); y = ny + 60;
      nodes.push({ x: gx - 16, y: ny, ex: p.x });
    }
    d += ' L' + gx + ' ' + (end[1] - 90) + ' C' + gx + ' ' + (end[1] - 30) + ' ' + (end[0] + (gx - end[0]) * .4) + ' ' + end[1] + ' ' + end[0] + ' ' + end[1];
    base.setAttribute('d', d); line.setAttribute('d', d);
    total = line.getTotalLength();
    line.style.strokeDasharray = total; line.style.strokeDashoffset = total;
    nodesG.replaceChildren(...nodes.map(n => {
      const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'thread__node');
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', n.x); c.setAttribute('cy', n.y); c.setAttribute('r', 3);
      const h = document.createElementNS(NS, 'path'); h.setAttribute('d', 'M' + (n.x - 4) + ' ' + n.y + ' L' + (n.ex + 2) + ' ' + n.y);
      g.append(h, c); return g;
    }), (() => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'thread__end'); c.setAttribute('cx', end[0]); c.setAttribute('cy', end[1]); c.setAttribute('r', 4.5); return c; })());
    // sample length → y so the drawn tip follows the reading line
    samples = []; for (let i = 0; i <= 400; i++) { const l = total * i / 400; samples.push([l, line.getPointAtLength(l)]); }
    draw(lastY);
  }
  let samples = [], lastY = 0;
  function draw(yTarget) {
    lastY = yTarget;
    let k = samples.findIndex(s => s[1].y > yTarget); if (k < 0) k = samples.length - 1;
    const [l, pt] = samples[Math.max(0, k)] || [0, { x: 0, y: 0 }];
    line.style.strokeDashoffset = (total - l).toFixed(1);
    tip.setAttribute('cx', pt.x); tip.setAttribute('cy', pt.y);
    tip.style.opacity = l > 2 && l < total - 2 ? 1 : 0;
    nodesG.querySelectorAll('.thread__node').forEach((g, i) => g.classList.toggle('is-on', nodes[i] && nodes[i].y < yTarget));
    nodesG.querySelector('.thread__end')?.classList.toggle('is-on', l >= total - 2);
  }
  if (reduce || !G || !ST) {
    // no motion: the whole thread is simply there
    build(); line.style.strokeDashoffset = 0; tip.style.opacity = 0;
    nodesG.querySelectorAll('.thread__node, .thread__end').forEach(n => n.classList.add('is-on'));
    addEventListener('resize', () => { build(); line.style.strokeDashoffset = 0; });
    return;
  }
  G.registerPlugin(ST);
  if (lenis) lenis.on('scroll', ST.update);
  ST.addEventListener('refreshInit', () => { wrap.style.height = '0px'; });
  ST.addEventListener('refresh', build);
  const prog = { y: 0 };
  ST.create({
    trigger: document.body, start: 'top top', end: 'bottom bottom',
    onUpdate: () => G.to(prog, { y: scrollY + innerHeight * 0.62, duration: 0.6, ease: 'power3.out', overwrite: true, onUpdate: () => draw(prog.y) })
  });
  build(); prog.y = scrollY + innerHeight * 0.62; draw(prog.y);
  addEventListener('load', () => ST.refresh());
  document.fonts?.ready.then(() => ST.refresh());
})();

/* ---------- MOTION ROUND: truck roller door + realistic lift clip scrubbed by scroll (GSAP ScrollTrigger) ---------- */
(() => {
  const G = window.gsap, ST = window.ScrollTrigger;
  const door = $('.corridor .rdoor');
  const vid = $('.lift__vid');
  const still = reduce || !G || !ST;
  if (vid && !still) {
    // the scroll starts the clip from its first frame; it loads only as it nears the screen
    vid.poster = 'assets/vid/lift2-first.webp';
    const small = matchMedia('(max-width: 760px)').matches;
    const load = () => { if (vid.getAttribute('src')) return; fetchClip(vid, small ? vid.dataset.srcM : vid.dataset.src); };
    new IntersectionObserver((es, io) => { if (!es[0].isIntersecting) return; io.disconnect(); load(); }, { rootMargin: '2600px 0px' }).observe(vid);
    // on a computer, fetch it while the page is idle, so starting it never stalls the scroll
    if (!small) introOver.then(() => setTimeout(() => idle(load), 2600));
  }
  if (still) { if (door) door.style.setProperty('--door', 1); return; }   // the poster is the finished lift
  G.registerPlugin(ST);
  if (vid) {
    const o = { t: 0 }; let peak = 0;
    const seek = () => {
      if (vid.readyState < 1 || !vid.duration) return;
      const t = Math.min(vid.duration - 0.05, o.t * vid.duration);
      if (Math.abs(vid.currentTime - t) > 0.02) vid.currentTime = t;
    };
    vid.addEventListener('loadedmetadata', seek);
    const cap = $('.lift .vcap'); capStep(cap, 0);
    const lift = vid.closest('.lift'), frame = vid.closest('.lift__frame');
    lift.classList.add('lift--scrub');
    const stickTop = () => parseFloat(getComputedStyle(frame).top) || 0;
    ST.create({ trigger: lift, start: () => 'top ' + stickTop() + 'px', end: () => 'bottom ' + (stickTop() + frame.offsetHeight) + 'px', invalidateOnRefresh: true,
      onUpdate: st => { if (vid.readyState < 1 || Math.abs(st.progress - peak) < 0.002) return; const back = st.progress < peak; peak = st.progress;   // r61: follows the scroll both ways, rewinding faster
        capStep(cap, peak); G.to(o, { t: peak, duration: back ? 0.18 : 0.45, ease: 'power2.out', overwrite: true, onUpdate: seek }); } });
  }
  if (door) ST.create({ trigger: door.parentNode, start: 'top 92%', end: 'top 28%',
    onUpdate: st => door.style.setProperty('--door', st.progress.toFixed(3)) });
})();

/* step captions on the scroll clips: one line at a time, following the clip */
function capStep(cap, p) {
  if (!cap) return;
  cap.classList.add('vcap--live');
  const k = p < 0.3 ? 0 : p < 0.64 ? 1 : 2;
  if (cap.dataset.k == k) return;
  cap.dataset.dir = cap.dataset.k === undefined || k > +cap.dataset.k ? 'up' : 'down';
  cap.dataset.k = k;
  [...cap.children].forEach((li, i) => { if (li.tagName === 'LI') { li.classList.toggle('is-on', i === k); li.classList.toggle('is-past', i < k); } });
  cap.style.setProperty('--k', k);
}

/* ---------- TRUCK DOORS: the branded truck opens its back doors, the clip follows the scroll ---------- */
(() => {
  const tb = $('.tb'), vid = $('.tb__vid'); if (!tb || !vid) return;
  const G = window.gsap, ST = window.ScrollTrigger;
  if (reduce || !G || !ST) return;                     // the poster is the open truck
  G.registerPlugin(ST);
  tb.classList.add('tb--scrub');
  vid.poster = matchMedia('(max-width: 760px)').matches ? 'assets/vid/doors-v-first.webp' : 'assets/vid/doors-first.webp';
  const small = matchMedia('(max-width: 760px)').matches;
  const load = () => { if (vid.getAttribute('src')) return; fetchClip(vid, small ? vid.dataset.srcM : vid.dataset.src); };
  new IntersectionObserver((es, io) => { if (!es[0].isIntersecting) return; io.disconnect(); load(); }, { rootMargin: '2600px 0px' }).observe(tb);
  if (!small) introOver.then(() => setTimeout(() => idle(load), 1800));
  const o = { t: 0 };
  const seek = () => {
    if (vid.readyState < 1 || !vid.duration) return;
    const t = Math.min(vid.duration - 0.05, o.t * vid.duration);
    if (Math.abs(vid.currentTime - t) > 0.02) vid.currentTime = t;
  };
  vid.addEventListener('loadedmetadata', seek);
  const cap = $('.tb .vcap'); capStep(cap, 0);
  let peak = 0;
  ST.create({ trigger: tb, start: 'top top', end: 'bottom bottom',
    onUpdate: st => { if (vid.readyState < 1 || Math.abs(st.progress - peak) < 0.002) return; const back = st.progress < peak; peak = st.progress;   // r61: follows the scroll both ways, rewinding faster
      capStep(cap, peak); G.to(o, { t: peak, duration: back ? 0.18 : 0.45, ease: 'power2.out', overwrite: true, onUpdate: seek }); } });
  ST.refresh();
})();


/* ---------- contour lines in the dark chapters: they draw themselves while the chapter scrolls by (and undraw going back) ---------- */
(() => {
  const hosts = $$('.how, .quote, .foot'); if (!hosts.length || !window.fetch) return;
  const NS = 'http://www.w3.org/2000/svg';
  const clamp01 = v => Math.min(1, Math.max(0, v));
  fetch('assets/img/topo.svg').then(r => (r.ok ? r.text() : Promise.reject())).then(txt => {
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
    const groups = [...doc.querySelectorAll('path')].map((p, i) => ({ minor: i === 0, parts: (p.getAttribute('d') || '').split('M').filter(Boolean) }));
    const G = window.gsap, ST = window.ScrollTrigger, still = reduce || !G || !ST;
    const made = [];
    hosts.forEach(host => {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'topo'); svg.setAttribute('viewBox', '0 0 900 900');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
      const L = {};
      groups.forEach(g => {
        const line = document.createElementNS(NS, 'g'); line.setAttribute('class', g.minor ? 'topo__minor' : 'topo__major');
        g.parts.forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M' + d); p.setAttribute('pathLength', '1'); line.appendChild(p); });
        svg.appendChild(line);
        // the pen: a short bright stroke riding the head of each line while it draws
        const pen = line.cloneNode(true); pen.setAttribute('class', 'topo__pen' + (g.minor ? ' topo__pen--minor' : '')); svg.appendChild(pen);
        L[g.minor ? 'minor' : 'major'] = line; L[g.minor ? 'penMinor' : 'penMajor'] = pen;
      });
      // values go on the groups as SVG attributes (inherited by the paths): works in every browser
      const set = p => {
        const pm = clamp01(p * 1.5 - 0.4);
        L.major.setAttribute('stroke-dashoffset', (1 - p).toFixed(4));
        L.minor.setAttribute('stroke-dashoffset', (1 - pm).toFixed(4));
        L.penMajor.setAttribute('stroke-dashoffset', (0.045 - p).toFixed(4));
        L.penMinor.setAttribute('stroke-dashoffset', (0.045 - pm).toFixed(4));
        L.penMajor.setAttribute('stroke-opacity', p <= 0 ? 0 : Math.min(0.8, (1 - p) * 10).toFixed(3));
        L.penMinor.setAttribute('stroke-opacity', pm <= 0 ? 0 : Math.min(0.5, (1 - pm) * 6).toFixed(3));
      };
      host.prepend(svg);
      if (still) { set(1); return; }
      set(0);
      const foot = host.classList.contains('foot');
      made.push([ST.create({ trigger: host, start: 'top 85%', end: foot ? 'bottom bottom' : 'center 40%', scrub: 0.5, onUpdate: s => set(Math.round(s.progress * 250) / 250) }), set]);
    });
    if (ST && made.length) { ST.refresh(); made.forEach(([t, set]) => set(t.progress)); }
  }).catch(() => {});
})();

/* ---------- shared driver for the drawn scroll scenes (r50): a soft scrub of how far you are through the scene's sticky run ---------- */
function sceneLoop(host, draw, rate = 0.14, edge = null) {
  const stage = host.firstElementChild, t0 = performance.now();
  // r57: while the stage slides in (and, with edge.exit, out), it is a rounded window over the page, not a hard cut
  let clipK = -1;
  const frame = () => {
    const top = stage.getBoundingClientRect().top, vh = innerHeight;
    const k = Math.min(1, Math.max(0, top > 0 ? top / vh : edge.exit ? -top / vh : 0) * 1.35);
    const q = Math.round(k * 200) / 200; if (q === clipK) return; clipK = q;
    stage.style.clipPath = q <= 0 ? '' : `inset(0 ${(q * 4.2).toFixed(2)}% round ${(q * 34).toFixed(1)}px)`;
  };
  let live = false, us = null, h = 1, D = 1;
  const measure = () => { h = stage.offsetHeight; D = Math.max(1, host.offsetHeight - h); };
  measure(); addEventListener('resize', measure);
  new IntersectionObserver(([en]) => { live = en.isIntersecting; if (live) { measure(); us = null; } }, { rootMargin: '200px 0px' }).observe(host);
  window.gsap.ticker.add(() => {
    if (!live) return;
    const u = -host.getBoundingClientRect().top / D;
    us = us === null || Math.abs(u - us) > 0.8 ? u : us + (u - us) * rate;
    draw(us, (performance.now() - t0) / 1000, h);
    if (edge) frame();
  });
}
const sc = { clamp: v => Math.min(1, Math.max(0, v)), lerp: (a, b, t) => a + (b - a) * t,
  o3: t => 1 - Math.pow(1 - t, 3), io2: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) };

/* r57: a scroll clip that plays once and never cuts: the scroll sets how far it may go (only forward), and the clip
   runs there at a bounded speed, from the frame actually on screen, only once the file can show frames. So a late
   download or a fast scroll never skips the start or jumps, and only one seek is in flight at a time. Call it every frame. */
/* r58: iPhone Safari ignores preload and fetches no frames until a clip plays or seeks, so the clips stood still.
   A muted play-and-pause makes it load; seeking from metadata on keeps it moving even where play is refused. */
function prime(vid) { vid.muted = true; const p = vid.play(); if (p) p.then(() => vid.pause()).catch(() => {}); }

/* r58: on a phone the clips download one at a time, in page order, so the next one is ready instead of all crawling */
const clipQ = []; let clipBusy = true;   // r58b: nothing competes with the opening film; the queue opens when it ends
introOver.then(() => { clipBusy = false; pumpClips(); });
/* r60: where the browser reports a slow line (Android/Chrome), phones take the light files instead of the full-quality upright ones */
const LITE = (() => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '') || (c.downlink > 0 && c.downlink < 0.8)); })();
function fetchClip(vid, src) {
  if (LITE) src = src.replace(/-v.mp4$/, '-m6.mp4');
  if (vid.dataset.q) return; vid.dataset.q = 1;
  const go = () => { vid.src = src; vid.preload = 'auto'; vid.load(); prime(vid); };
  if (!matchMedia('(max-width: 760px)').matches) return go();
  clipQ.push([vid, go]); pumpClips();
}
function pumpClips() {
  if (clipBusy || !clipQ.length) return;
  clipQ.sort((a, b) => a[0].getBoundingClientRect().top - b[0].getBoundingClientRect().top);
  const [vid, go] = clipQ.shift(); clipBusy = true; let done = false;
  const next = () => { if (done) return; done = true; clipBusy = false; pumpClips(); };
  vid.addEventListener('canplaythrough', next, { once: true }); vid.addEventListener('error', next, { once: true });
  setTimeout(next, 5000); go();
}

function playOnce(vid, maxStep = 0.009) {
  let want = 0, shown = 0;
  return p => {
    want = p;   // r61: scrolling back up rewinds the clip too, three times faster, so going back never drags
    if (vid.readyState < 1 || !vid.duration) return;
    if (shown < want) shown = Math.min(want, shown + maxStep);
    else if (shown > want) shown = Math.max(want, shown - maxStep * 3);
    const t = Math.min(vid.duration - 0.05, shown * vid.duration);
    if (!vid.seeking && Math.abs(vid.currentTime - t) > 0.02) vid.currentTime = t;
  };
}

/* ---------- realistic scroll clips (r51): one sticky stage, one all-keyframe clip scrubbed by the scroll ---------- */
function clipStage(host, name, extra = '', band = false) {
  const small = matchMedia('(max-width: 760px)').matches;
  host.innerHTML = `<div class="${name}__stage"><video class="scene__vid" muted playsinline preload="none" poster="assets/vid/${name}${small ? '-v' : ''}-first.webp"></video>${extra}</div>`;
  host.classList.add(name + '--on');
  if (small) host.classList.add('scene--tall');   // r60: phones get the same scene shot upright, in full quality
  const stage = host.firstElementChild, vid = $('video', host);
  // r57: on a phone a wide clip would show only a sliver of its action; a band shows the whole action, on a soft blur of the scene
  if (band && small && false) { host.classList.add('scene--band'); stage.style.setProperty("--poster", `url("${new URL(`assets/vid/${name}-first.webp`, document.baseURI).href}")`); }
  new IntersectionObserver((es, io) => {
    if (!es[0].isIntersecting) return; io.disconnect();
    fetchClip(vid, `assets/vid/${name}-${small ? 'v' : 'hq6'}.mp4`);   /* r60: an upright full-quality clip on phones */
  }, { rootMargin: '2600px 0px' }).observe(host);
  const play = playOnce(vid);
  // where a point of the clip frame (fractions) lands on the stage, for object-fit:cover
  const at = (fx, fy, ar, posx = 0.5) => {
    const bx = vid.offsetLeft, by = vid.offsetTop, W = vid.offsetWidth, H = vid.offsetHeight, vw = Math.max(W, H * ar), vh = vw / ar;
    return { x: bx + (W - vw) * posx + fx * vw, y: by + (H - vh) / 2 + fy * vh, s: vw };
  };
  // r56: a clip plays once: scrolling back up leaves it on the furthest frame reached, it never runs backwards
  return { stage, vid, small, at, scrub: play };
}

/* ---------- PACK (r51, realistic clip): hands put a framed picture in a box, close the flaps and tape it;
   then the brand stamp is pressed onto the box front (a timed hit that lifts off again if you scroll back) ---------- */
(() => {
  const host = $('.pack'), G = window.gsap;
  if (!host || reduce || !G) return;
  const { clamp } = sc;
  const c = clipStage(host, 'pack', '<div class="pack__ink"><b>פרימיום הובלות</b><small>PREMIUM MOVING</small></div>', true);
  const ink = $('.pack__ink', host);
  const POSX = c.small ? 0.5 : 0.48, AR = c.small ? 9 / 16 : 16 / 9;
  c.vid.style.objectPosition = `${POSX * 100}% 50%`;
  const place = () => {
    const p = c.small ? c.at(0.489, 0.58, AR, POSX) : c.at(0.487, 0.6, AR, POSX);   // r60: the box front in the upright clip
    ink.style.left = p.x + 'px'; ink.style.top = p.y + 'px'; ink.style.fontSize = (p.s * 0.026).toFixed(1) + 'px';
  };
  place(); addEventListener('resize', place);
  G.set(ink, { xPercent: -50, yPercent: -50, rotation: -7 });
  const hit = G.timeline({ paused: true })
    .fromTo(ink, { opacity: 0, scale: 1.7 }, { opacity: 0.86, scale: 1, duration: 0.22, ease: 'power3.in' })
    .fromTo(c.stage, { x: 0, y: 0 }, { keyframes: [{ y: 5, x: -2, duration: 0.05 }, { y: -2, x: 1, duration: 0.06 }, { y: 0, x: 0, duration: 0.08 }] });
  let on = false;
  sceneLoop(host, u => {
    const uh = u * (host.offsetHeight - c.stage.offsetHeight) / c.stage.offsetHeight;
    c.scrub(clamp((uh + 0.45) / 1.25));
    if (!on && uh > 0.86) { on = true; hit.play(); }
  }, 0.14, { exit: true });
})();

/* ---------- FLAPS (r51, realistic clip): seen from above, a hand peels the tape off a box, the flaps open,
   the camera dives in, and the clip fades away onto the services ---------- */
(() => {
  const host = $('.flaps'), G = window.gsap;
  if (!host || reduce || !G) return;
  const { clamp, lerp } = sc;
  const c = clipStage(host, 'flaps', '<div class="flaps__page"><div class="flaps__copy"><small></small><b></b></div></div>', true);
  // r54: once the box is open and empty, a page springs up out of it as a card with the services title,
  // overshoots, settles, then opens to the full screen and hands over to the real services section
  const page = $('.flaps__page', c.stage), copy = $('.flaps__copy', c.stage), AR = c.small ? 9 / 16 : 16 / 9;
  const svc = host.nextElementSibling;
  $('small', copy).textContent = ($('.eyebrow', svc)?.textContent || '').trim();
  $('b', copy).textContent = ($('.h2', svc)?.textContent || '').trim();
  const lit = getComputedStyle(svc || document.body).backgroundColor;
  page.style.setProperty('--lit', lit && lit !== 'rgba(0, 0, 0, 0)' ? lit : getComputedStyle(document.body).backgroundColor);
  const back = t => { const k = 2.2; return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); };   // overshoots, then settles
  const io = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  sceneLoop(host, u => {
    const W = c.stage.offsetWidth, H = c.stage.offsetHeight;
    const uh = u * (host.offsetHeight - H) / H;
    c.scrub(clamp((uh + 0.3) / 1.05));
    const p = clamp((uh - 0.72) / 0.36), q = io(clamp((uh - 1.1) / 0.18));
    if (p <= 0) { page.style.visibility = 'hidden'; c.stage.style.opacity = '1'; return; }
    // the opening of the empty box in the last frame, in stage pixels
    const a = c.small ? c.at(0.30, 0.21, AR) : c.at(0.30, 0.04, AR), b = c.small ? c.at(0.68, 0.51, AR) : c.at(0.68, 0.8, AR);   // r60: the opening in the upright clip
    const w0 = Math.max(20, b.x - a.x), h0 = Math.max(20, b.y - a.y);
    const e = back(p), r = clamp(p * 1.5);
    const cardW = Math.min(W * 0.84, 980), cardH = Math.min(H * 0.62, cardW * 0.62);   // the card it settles as
    const w = lerp(lerp(w0 * 0.8, cardW, e), W, q), h = lerp(lerp(h0 * 0.6, cardH, e), H, q);
    const cx = lerp((a.x + b.x) / 2, W / 2, e), cy = lerp(lerp((a.y + b.y) / 2 + h0 * 0.1, H / 2, e), H / 2, q);
    const k = Math.min(w / cardW, 1.12);                     // the title grows with the card, never stretched
    page.style.visibility = 'visible';
    page.style.transform = `translate(${(cx - W / 2).toFixed(1)}px,${(cy - H / 2).toFixed(1)}px) perspective(1000px) rotateX(${lerp(42, 0, r).toFixed(2)}deg) rotateZ(${(lerp(-5, 0, e) * (1 - q)).toFixed(2)}deg) scale(${(w / W).toFixed(4)},${(h / H).toFixed(4)})`;
    copy.style.transform = `scale(${(W / w * k).toFixed(4)},${(H / h * k).toFixed(4)})`;
    copy.style.opacity = (clamp((p - 0.35) / 0.3) * (1 - clamp((uh - 1.22) / 0.14))).toFixed(3);
    page.style.setProperty('--dark', (0.32 * (1 - r)).toFixed(3));
    page.style.setProperty('--rad', (lerp(22, 0, q) / Math.max(0.2, w / W)).toFixed(1) + 'px');
    c.stage.style.opacity = (1 - clamp((uh - 1.26) / 0.12)).toFixed(3);
  }, 0.14, {});
})();

/* ---------- DOOR (r53, realistic clip): a key turns in the navy door of the new home, the door swings open onto
   the arranged apartment, then the sunlight floods out of the doorway and becomes the page of the next section ---------- */
(() => {
  const host = $('.entry'), G = window.gsap;
  if (!host || reduce || !G) return;
  const { clamp, o3 } = sc;
  const c = clipStage(host, 'entry', '<div class="entry__light"></div>');
  const light = $('.entry__light', host);
  if (c.small) c.vid.style.objectPosition = '30% 50%';      // phones: keep the key and the handle in frame (r60: upright clip, the handle sits left of centre)
  const paint = () => { const bg = getComputedStyle(host.nextElementSibling || document.body).backgroundColor;
    light.style.setProperty('--lit', bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : getComputedStyle(document.body).backgroundColor); };
  paint();
  sceneLoop(host, u => {
    const uh = u * (host.offsetHeight - c.stage.offsetHeight) / c.stage.offsetHeight;
    c.scrub(clamp((uh + 0.2) / 0.95));                       // the clip runs while the stage holds the screen
    const f = clamp((uh - 0.72) / 0.36);                      // then the light pours out of the doorway
    light.style.setProperty('--r', (o3(f) * 170).toFixed(2) + '%');
    light.style.opacity = f > 0 ? '1' : '0';
    c.stage.style.opacity = (1 - clamp((uh - 1.08) / 0.18)).toFixed(3);
  }, 0.14, {});
})();

/* ---------- CRANE (r51, realistic clip): a truck crane lowers a box onto the sidewalk, scrubbed by the scroll;
   once it is down, a dark page grows out of the box and becomes the quote section, which then scrolls up under it ---------- */
(() => {
  const host = $('.crane'), G = window.gsap;
  if (!host || reduce || !G) return;
  const { clamp, lerp, o3 } = sc;
  const io3 = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const small = matchMedia('(max-width: 760px)').matches;
  host.innerHTML = `<div class="crane__stage"><video class="scene__vid" muted playsinline preload="none" poster="assets/vid/crane${small ? '-v' : ''}-first.webp"></video><div class="crane__sheet"></div></div>`;
  host.classList.add('crane--on');
  const stage = $('.crane__stage', host), vid = $('video', host), sheet = $('.crane__sheet', host), quoteEl = host.nextElementSibling;
  const load = () => { if (vid.getAttribute('src')) return; fetchClip(vid, `assets/vid/crane-${small ? 'v' : 'hq6'}.mp4`); };
  new IntersectionObserver((es, io) => { if (!es[0].isIntersecting) return; io.disconnect(); load(); }, { rootMargin: '2600px 0px' }).observe(host);
  const BOX = small ? { x0: 0.252, x1: 0.472, y0: 0.52, y1: 0.615 } : { x0: 0.234, x1: 0.453, y0: 0.664, y1: 0.944 };   // where the box rests in the clip's last frame (r60: phones, the upright clip)
  const AR = small ? 9 / 16 : 1920 / 1080, POSX = small ? 0.42 : 0.5;              // on a phone the frame is cropped around the box
  vid.style.objectPosition = `${POSX * 100}% 50%`;
  const measure = () => { craneT = Math.max(1, 3 * stage.offsetHeight - host.offsetHeight); };
  measure(); addEventListener('resize', measure);
  const play = playOnce(vid);
  sceneLoop(host, (u, time, h) => {
    const uh = u * (host.offsetHeight - h) / h;            // progress in screen heights
    // 1. the clip: the box comes down while the stage settles into place
    play(clamp((uh + 0.35) / 0.85));                        // r57: plays once, forward only, never jumps
    // 2. once it is down, the page grows out of the box
    const s = clamp((uh - 0.58) / 0.37);
    if (s > 0) {
      const W = stage.offsetWidth, vw = Math.max(W, h * AR), vh = vw / AR, ox = (W - vw) * POSX, oy = (h - vh) / 2;
      const bl = ox + BOX.x0 * vw, br = ox + BOX.x1 * vw, bt = oy + BOX.y0 * vh, bb = oy + BOX.y1 * vh;
      const ex = io3(s), ey = o3(s), side = innerWidth * 0.032;
      const top = lerp(bt, craneT, ey), bot = lerp(h - bb, 0, ex), l = lerp(bl, side, ex), r = lerp(W - br, side, ex);
      const rt = lerp(6, 44, ex), rb = lerp(6, 0, ex);
      if (quoteEl) sheet.style.setProperty('--qt', (quoteEl.getBoundingClientRect().top - stage.getBoundingClientRect().top).toFixed(1) + 'px');
      sheet.style.visibility = 'visible';
      sheet.style.opacity = Math.min(1, s * 6).toFixed(2);
      sheet.style.clipPath = `inset(${top.toFixed(1)}px ${r.toFixed(1)}px ${bot.toFixed(1)}px ${l.toFixed(1)}px round ${rt.toFixed(1)}px ${rt.toFixed(1)}px ${rb.toFixed(1)}px ${rb.toFixed(1)}px)`;
    } else if (sheet.style.visibility !== 'hidden') sheet.style.visibility = 'hidden';
  }, 0.14, {});
})();
window.ScrollTrigger?.refresh();

/* ---------- r59: fine details: reading line, film grain, the gold light of the service stage, cursor and magnetic buttons ---------- */
(() => {
  const d = document.documentElement, body = document.body;
  const grain = document.createElement('div'); grain.className = 'grain'; grain.setAttribute('aria-hidden', 'true'); body.append(grain);
  const bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); body.append(bar);
  let ticking = false;
  const paint = () => { ticking = false; const max = d.scrollHeight - innerHeight; bar.style.setProperty('--p', max > 0 ? (scrollY / max).toFixed(4) : 0); };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }, { passive: true }); paint();

  const serve = document.querySelector('.serve');
  if (serve && !reduce) serve.addEventListener('pointermove', e => { const r = serve.getBoundingClientRect();
    serve.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); serve.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); });

  if (reduce || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const dot = document.createElement('div'), ring = document.createElement('div');
  dot.className = 'cur'; ring.className = 'cur-ring'; dot.setAttribute('aria-hidden', 'true'); ring.setAttribute('aria-hidden', 'true'); body.append(dot, ring);
  let x = -100, y = -100, rx = -100, ry = -100, on = false;
  addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; if (!on) { on = true; rx = x; ry = y; d.classList.add('has-cur'); }
    ring.classList.toggle('is-hot', !!e.target.closest('a, button, label, summary, .scard')); }, { passive: true });
  d.addEventListener('pointerleave', () => { on = false; d.classList.remove('has-cur'); });
  const loop = () => { rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    dot.style.transform = 'translate(' + x + 'px,' + y + 'px)'; ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px)'; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // magnetic: the big calls to action lean toward the pointer
  document.querySelectorAll('.btn--lg, .btn--sm, .btn--gold').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect();
      b.style.translate = ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + 'px'; });
    b.addEventListener('pointerleave', () => { b.style.translate = ''; });
  });
})();
