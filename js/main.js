// UI + motion for 1 MAU Works. Every effect is skipped for prefers-reduced-motion.
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer:fine)').matches;
const fancy = finePointer && !reduceMotion;
const root = document.documentElement;

/* ── Confetti burst at a screen point (also used by stats.js on a new record) ── */
const COLORS = ['#f6ff3b', '#72d33a', '#3976f6', '#10132a'];
export function burst(x, y, count = 18) {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('span');
    const angle = (Math.PI * 2 * i) / count + Math.random() * .5;
    const dist = 50 + Math.random() * 70;
    bit.className = 'confetti';
    bit.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:120;background:${COLORS[i % 4]};`
      + `--dx:${Math.cos(angle) * dist}px;--dy:${Math.sin(angle) * dist - 30}px;--rot:${Math.round(Math.random() * 520 - 260)}deg;`
      + `animation-delay:${(Math.random() * .08).toFixed(2)}s;${Math.random() > .5 ? 'border-radius:50%;' : ''}`;
    bit.addEventListener('animationend', () => bit.remove());
    document.body.append(bit);
  }
}

/* ── Hero title: split into letters for the 3D drop-in ── */
const h1 = document.querySelector('.hero h1');
if (h1) {
  h1.setAttribute('aria-label', h1.innerText.replace(/\s+/g, ' ').trim());
  let i = 0;
  h1.querySelectorAll('span').forEach(span => {
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = span.textContent.split(' ').map(word =>
      `<span class="word">${[...word].map(c => `<span class="char" style="--i:${i++}">${c}</span>`).join('')}</span>`
    ).join(' ');
  });
  h1.classList.add('split');
}

/* ── Section titles: words slide up from a mask when revealed ── */
document.querySelectorAll('h2').forEach(h2 => {
  h2.setAttribute('aria-label', h2.innerText.replace(/\s+/g, ' ').trim());
  let i = 0;
  [...h2.childNodes].forEach(node => {
    if (node.nodeType !== Node.TEXT_NODE) return;
    const frag = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach(part => {
      if (!part) return;
      if (!part.trim()) return frag.append(part);
      const mask = document.createElement('span');
      const inner = document.createElement('span');
      mask.className = 'w';
      mask.setAttribute('aria-hidden', 'true');
      inner.textContent = part;
      inner.style.setProperty('--i', i++);
      mask.append(inner);
      frag.append(mask);
    });
    node.replaceWith(frag);
  });
  h2.classList.add('split-words');
});

/* ── Scroll reveal ── */
const revealer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('show'); revealer.unobserve(entry.target); }
}), { threshold: .12 });
document.querySelectorAll('.reveal').forEach(el => revealer.observe(el));

/* ── Scroll: nav shadow, progress bar, hero logo parallax (one rAF per frame max) ── */
const nav = document.querySelector('.nav');
const progress = document.querySelector('.scroll-progress');
const logoWrap = document.querySelector('.logo-wrap');
let scrollQueued = false;
function onScroll() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const y = scrollY, max = root.scrollHeight - innerHeight;
    nav.classList.toggle('scrolled', y > 14);
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    if (logoWrap && !reduceMotion && y < 1000) logoWrap.style.translate = `0 ${y * -.18}px`, logoWrap.style.rotate = `${y * .02}deg`;
  });
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ── Theme toggle with a circular "paint" reveal (View Transitions API) ── */
const themeToggle = document.querySelector('#theme-toggle');
const setTheme = dark => {
  document.body.classList.toggle('dark', dark);
  themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  themeToggle.setAttribute('aria-pressed', String(dark));
  try { localStorage.setItem('mau-theme', dark ? 'dark' : 'light'); } catch (_) {}
};
try { setTheme(localStorage.getItem('mau-theme') === 'dark'); } catch (_) {}
themeToggle.addEventListener('click', () => {
  const dark = !document.body.classList.contains('dark');
  if (!document.startViewTransition || reduceMotion) return setTheme(dark);
  const r = themeToggle.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(() => setTheme(dark)).ready.then(() => root.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 750, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
  ));
});

/* ── Mobile menu ── */
const menuToggle = document.querySelector('#menu-toggle');
const mobileMenu = document.querySelector('#mobile-menu');
const setMenu = open => {
  mobileMenu.classList.toggle('open', open);
  menuToggle.classList.toggle('open', open);
  menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menuToggle.setAttribute('aria-expanded', String(open));
};
menuToggle.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('open')));
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });
addEventListener('resize', () => { if (innerWidth > 760) setMenu(false); });

/* ── Confetti when someone hits a play / join button ── */
document.addEventListener('click', event => {
  const target = event.target.closest('.button:not(.ghost), .discord-nav, .socials a');
  if (target && event.clientX) burst(event.clientX, event.clientY, 14);
});

/* ── Marquee bands: run only while visible, speed up with scroll velocity ── */
const tracks = [...document.querySelectorAll('.marquee-track')];
if (tracks.length && !reduceMotion) {
  let widths = [], offset = 0, boost = 0, lastY = scrollY, lastT = 0, raf = 0;
  const measure = () => { widths = tracks.map(t => t.scrollWidth / 2); };
  const loop = now => {
    const dt = Math.min(now - (lastT || now), 50); lastT = now;
    boost += (Math.min(Math.abs(scrollY - lastY), 120) * .35 - boost) * .12; lastY = scrollY;
    offset += (1 + boost) * dt * .06;
    tracks.forEach((track, k) => {
      const w = widths[k] || 1, o = offset % w;
      track.style.transform = `translate3d(${k % 2 ? o - w : -o}px,0,0)`;
    });
    raf = requestAnimationFrame(loop);
  };
  measure();
  document.fonts?.ready.then(measure);
  addEventListener('resize', measure);
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(raf);
    if (entry.isIntersecting) { lastT = 0; lastY = scrollY; raf = requestAnimationFrame(loop); }
  }).observe(document.querySelector('.marquee'));
}

if (fancy) {
  /* ── Hero shapes parallax with the mouse ── */
  const hero = document.querySelector('.hero');
  hero.addEventListener('pointermove', e => {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty('--px', ((e.clientX - r.left) / r.width - .5).toFixed(3));
    hero.style.setProperty('--py', ((e.clientY - r.top) / r.height - .5).toFixed(3));
  });
  hero.addEventListener('pointerleave', () => { hero.style.setProperty('--px', 0); hero.style.setProperty('--py', 0); });

  /* ── Magnetic buttons ── */
  document.querySelectorAll('.button:not(.ghost), .discord-nav, .theme-toggle, .menu-toggle, .socials a').forEach(el => {
    el.classList.add('magnetic');
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${(e.clientX - r.left - r.width / 2) * .3}px ${(e.clientY - r.top - r.height / 2) * .4}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  });

  /* ── Game cards: 3D tilt + glare that follows the cursor ── */
  const gameGrid = document.getElementById('gameGrid');
  let tilted = null;
  const untilt = () => { if (tilted) tilted.style.transform = ''; tilted = null; };
  gameGrid?.addEventListener('pointermove', e => {
    const card = e.target.closest('.game');
    if (!card || card.classList.contains('closed')) return untilt();
    if (card !== tilted) untilt();
    tilted = card;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    card.style.transform = `perspective(900px) translateY(-12px) scale(1.02) rotateX(${((.5 - y) * 12).toFixed(2)}deg) rotateY(${((x - .5) * 14).toFixed(2)}deg)`;
  });
  gameGrid?.addEventListener('pointerleave', untilt);

  /* ── Cursor ring (eases toward the pointer, sleeps when it catches up) ── */
  const ring = document.createElement('div');
  ring.className = 'cursor';
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring);
  let mx = -100, my = -100, rx = mx, ry = my, following = false;
  const follow = () => {
    rx += (mx - rx) * .35; ry += (my - ry) * .35;
    ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    following = Math.abs(mx - rx) + Math.abs(my - ry) > .2;
    if (following) requestAnimationFrame(follow);
  };
  addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    ring.classList.add('on');
    if (!following) { following = true; requestAnimationFrame(follow); }
  }, { passive: true });
  document.addEventListener('pointerover', e => ring.classList.toggle('hover', !!e.target.closest('a, button, .game, .sticker, .char')));
  document.addEventListener('pointerdown', () => ring.classList.add('press'));
  document.addEventListener('pointerup', () => ring.classList.remove('press'));
  root.addEventListener('pointerleave', () => ring.classList.remove('on'));
}
