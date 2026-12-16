/* Intro: a gold line writes the name (CSS, starts with the first paint), then the name flies into the logo.
   Runs before the heavy scripts, so nothing waits for three.js to download. main.js reads window.__intro. */
(() => {
  const d = document.documentElement, cur = document.querySelector('.curtain');
  let heroGo, over;
  const I = window.__intro = { hero: new Promise(r => { heroGo = r; }), over: new Promise(r => { over = r; }) };
  const finish = () => { d.classList.add('intro-landed'); cur && cur.remove(); heroGo(); over(); };
  if (!cur || !d.classList.contains('intro-on')) { cur && cur.remove(); heroGo(); over(); return; }
  d.classList.add('intro-js');

  const ink = cur.querySelector('.curtain__ink'), bg = cur.querySelector('.curtain__bg');
  const txt = cur.querySelector('text'), sub = cur.querySelector('small'), word = document.querySelector('.logo__word');
  const FLY_AT = 1700;                                     // ms into the CSS writing animation

  // r52: the film runs first (a real room pulls back into a miniature in a moving box); the name writes over its last second.
  // No film (save-data, slow network, blocked autoplay): the writing starts at once, as before.
  let inked = false, done = false;
  const startInk = () => { if (inked) return; inked = true;
    (window.__ink || Promise.resolve()).then(() => { d.classList.add('ink-go'); setTimeout(go, FLY_AT); }); };
  const film = cur.querySelector('.curtain__film'), vid = film && film.querySelector('video');
  const slow = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
  const go = () => { if (done) return;
    try {
      sub.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
      // land exactly on the words of the logo in the bar
      const rg = document.createRange(); rg.selectNodeContents(word.firstChild);
      const to = rg.getBoundingClientRect(), from = txt.getBoundingClientRect(), box = ink.getBoundingClientRect();
      const cx = from.left + from.width / 2, cy = from.top + from.height / 2;
      ink.style.transformOrigin = (cx - box.left) + 'px ' + (cy - box.top) + 'px';
      const IO = 'cubic-bezier(.7,0,.2,1)';
      const fly = ink.animate([{ transform: 'none' }, {
        transform: 'translate(' + (to.left + to.width / 2 - cx) + 'px,' + (to.top + to.height / 2 - cy) + 'px) scale(' + (to.width / from.width) + ')'
      }], { duration: 850, easing: IO, fill: 'forwards' });
      txt.animate([{ fill: getComputedStyle(txt).fill }, { fill: getComputedStyle(word).color }], { duration: 700, delay: 100, easing: 'ease-in-out', fill: 'forwards' });
      film && film.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.08)' }], { duration: 800, easing: IO, fill: 'forwards' });
      bg.animate([{ opacity: getComputedStyle(bg).opacity }, { opacity: 0 }], { duration: 700, delay: 100, easing: 'ease-in-out', fill: 'forwards' });
      setTimeout(heroGo, 300);
      fly.finished.then(() => {
        d.classList.add('intro-landed');
        return ink.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished;
      }).then(finish, finish);
    } catch (e) { finish(); }
  };
  if (vid && !slow) {
    let started = false, gaveUp = false;
    cur.classList.add('has-film');
        const c = navigator.connection, lite = !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '') || (c.downlink > 0 && c.downlink < 0.8));
    vid.src = matchMedia('(max-width: 760px)').matches ? (lite ? 'assets/vid/intro-m6.mp4' : 'assets/vid/intro-p.mp4')   /* r61: the upright reframe bent the box out of shape, phones keep the original film */ : 'assets/vid/intro-hq6.mp4';   // r60: an upright full-quality film on phones
    const t0 = performance.now();
    // r58b: a film that is still arriving gets until 9 s; one that never began loading is dropped at 5 s
    const giveUp = () => { if (started || gaveUp) return;
      if (vid.readyState >= 1 && vid.networkState === 2 && performance.now() - t0 < 9000) { setTimeout(giveUp, 400); return; }
      gaveUp = true; cur.classList.remove('has-film'); startInk(); };
    const wait = setTimeout(giveUp, 5000);   // r58b: room for a phone on mobile data
    vid.addEventListener('playing', () => { if (started || gaveUp) return; started = true; clearTimeout(wait); d.classList.add('intro-film');
      setTimeout(startInk, 9000); }, { once: true });
    vid.addEventListener('timeupdate', () => { if (started && vid.duration && vid.currentTime > vid.duration - 1.1) startInk(); });
    vid.addEventListener('ended', startInk);
    vid.addEventListener('error', () => { clearTimeout(wait); started ? startInk() : giveUp(); });
    const p = vid.play(); p && p.catch(() => {});
    // skip: the button, Esc, the wheel or a swipe
    const skip = () => { if (done) return; done = true;
      cur.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' }).finished.then(finish, finish); };
    cur.querySelector('.curtain__skip')?.addEventListener('click', skip);
    addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') skip(); }, { once: true });
    addEventListener('wheel', skip, { once: true, passive: true });
    addEventListener('touchmove', skip, { once: true, passive: true });
  } else startInk();
  setTimeout(finish, 19000);                              // never leave the page covered (r58b: a late film still ends)
})();
