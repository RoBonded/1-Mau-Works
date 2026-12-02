// Live Roblox stats via the Cloudflare Worker (Roblox blocks browser calls with CORS).
// One request per game per refresh feeds both the game cards and the studio totals.
import { burst, reduceMotion } from './main.js';

const WORKER = 'https://roblox-stats.studioobbys.workers.dev/';
const REFRESH_MS = 60000;
const SEED_PEAK = 300;

const games = [...document.querySelectorAll('.game[data-universe]')].map(card => ({
  id: card.dataset.universe,
  name: card.querySelector('h3').textContent,
  card,
}));

const bar      = document.getElementById('statsBar');
const cellPeak = document.getElementById('cell-peak');
const visitsEl = document.getElementById('stat-total-visits');
const ccuEl    = document.getElementById('stat-total-ccu');
const peakEl   = document.getElementById('stat-peak-ccu');
const holderEl = document.getElementById('stat-peak-holder');
const popEl    = document.getElementById('record-pop');

const fmtCompact = v => v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.0', '')}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1).replace('.0', '')}K` : String(Math.round(v));
const fmtExact = v => Math.round(v).toLocaleString('en-US');

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || data.unavailable) throw new Error('unavailable');
  return data;
}

// Resolves once the element has scrolled into view, so count-ups are actually seen.
const shownCache = new WeakMap();
function whenShown(el) {
  if (!shownCache.has(el)) shownCache.set(el, new Promise(resolve => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); resolve(); } }, { threshold: .3 });
    io.observe(el);
  }));
  return shownCache.get(el);
}

// Animate a number from its last shown value (first time: count up from 0).
function setStat(el, to, fmt, pulse) {
  const from = el.dataset.v === undefined ? null : Number(el.dataset.v);
  el.dataset.v = to;
  if (from === to) return;
  if (reduceMotion) { el.textContent = fmt(to); return; }
  if (pulse && from !== null) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
  const start = performance.now(), duration = from === null ? 1100 : 550, base = from ?? 0;
  const step = now => {
    const p = Math.min((now - start) / duration, 1);
    el.textContent = fmt(Math.round(base + (to - base) * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ── Thumbnails: preload the real icon, then swap it in with a reveal ── */
games.forEach(async ({ id, card }) => {
  try {
    const { imageUrl } = await getJson(`${WORKER}?universeId=${id}&thumb=1`);
    if (!imageUrl) return;
    const pre = new Image();
    pre.src = imageUrl;
    await pre.decode();
    const img = card.querySelector('.game-thumb');
    img.src = imageUrl;
    img.classList.add('swap');
  } catch (_) { /* branded fallback image stays */ }
});

/* ── All-time CCU peak: seeded, saved locally, only ever goes up ── */
let peak = { value: SEED_PEAK, holder: 'all-time record' };
try {
  const saved = JSON.parse(localStorage.getItem('mau-peak-ccu') || 'null');
  if (saved && Number.isFinite(saved.value) && saved.value > peak.value) peak = { value: saved.value, holder: saved.holder || peak.holder };
} catch (_) {}
holderEl.textContent = peak.holder === 'all-time record' ? 'all-time record' : `record by ${peak.holder}`;
whenShown(bar).then(() => setStat(peakEl, peak.value, fmtExact, false));

let popTimer;
function celebrate() {
  holderEl.textContent = `record by ${peak.holder}`;
  setStat(peakEl, peak.value, fmtExact, true);
  popEl.classList.add('show');
  if (!reduceMotion) {
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    const r = cellPeak.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 24);
  }
  clearTimeout(popTimer);
  popTimer = setTimeout(() => popEl.classList.remove('show'), 4500);
}

/* ── Polling: paused while the tab is hidden ── */
let inFlight = false, lastRun = 0;
async function refresh() {
  if (inFlight || document.hidden) return;
  inFlight = true;
  lastRun = Date.now();
  try {
    const results = await Promise.allSettled(games.map(g => getJson(`${WORKER}?universeId=${g.id}`)));
    let visits = 0, ccu = 0, any = false, best = { playing: -1, name: null };
    results.forEach((result, i) => {
      if (result.status !== 'fulfilled') return; // keep whatever that card already shows
      any = true;
      const s = result.value, game = games[i];
      const playing = Number(s.playing) || 0;
      visits += Number(s.visits) || 0;
      ccu += playing;
      if (playing > best.playing) best = { playing, name: game.name };
      whenShown(game.card).then(() => game.card.querySelectorAll('[data-stat]').forEach(el =>
        setStat(el, Number(s[el.dataset.stat]) || 0, fmtCompact, true)));
    });
    if (!any) return; // Worker unreachable: keep the em dashes / last values
    whenShown(bar).then(() => {
      setStat(visitsEl, visits, fmtCompact, false);
      setStat(ccuEl, ccu, fmtExact, true);
      if (best.playing > peak.value) {
        peak = { value: best.playing, holder: best.name };
        try { localStorage.setItem('mau-peak-ccu', JSON.stringify(peak)); } catch (_) {}
        celebrate();
      }
    });
  } finally {
    inFlight = false;
  }
}

refresh();
setInterval(refresh, REFRESH_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastRun >= REFRESH_MS) refresh(); });
