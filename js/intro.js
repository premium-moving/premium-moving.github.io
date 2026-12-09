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

  // the head script resolves __ink when the serif is ready and the CSS writing starts
  const go = () => {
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
      bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 100, easing: 'ease-in-out', fill: 'forwards' });
      setTimeout(heroGo, 300);
      fly.finished.then(() => {
        d.classList.add('intro-landed');
        return ink.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished;
      }).then(finish, finish);
    } catch (e) { finish(); }
  };
  (window.__ink || Promise.resolve()).then(() => setTimeout(go, FLY_AT));
  setTimeout(finish, 7000);                               // never leave the page covered
})();
