// Google Sheets "Publish to web" CSV links
const OFFLINE_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSJ_lcgCnFcVd8hiNtxdRBkAkT501hb59-tPFkYMEvJkCb6yMZp2Fc8noZYxMEZVGZwY0OWtItWJuZc/pub?gid=0&single=true&output=csv';
const ONLINE_CSV_URL  = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSJ_lcgCnFcVd8hiNtxdRBkAkT501hb59-tPFkYMEvJkCb6yMZp2Fc8noZYxMEZVGZwY0OWtItWJuZc/pub?gid=1711893319&single=true&output=csv';
const GAMES_PER_PAGE = 24;

const $ = (id) => document.getElementById(id);
const grid = $('allGamesGrid'), dialog = $('gameDialog'), search = $('searchInput');
const state = { url: OFFLINE_CSV_URL, all: [], list: [], q: '', type: 'all', page: 1 };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- CSV (handles "quoted, fields" from Google Sheets) ---------- */
function parseRows(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

function parseCSV(text) {
  return parseRows(text).slice(1).filter((r) => r[0] && r[0].trim()).map((r) => {
    const [name, price, genres, appId, players, type, setup, size, customImg] = r.map((v) => (v || '').trim());
    const steam = appId ? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg` : '';
    return {
      name, price, genres, players, type, setup, size,
      image: customImg || steam,
      kind: type.toLowerCase().includes('co-op') ? 'coop' : 'pvp',
    };
  });
}

/* ---------- Data: show cached copy instantly, refresh in background ---------- */
async function load(url) {
  const key = 'fg:' + url;
  let cached = null;
  try { cached = localStorage.getItem(key); } catch (_) {}
  if (cached) { setGames(parseCSV(cached)); } else { skeleton(); }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    if (url !== state.url) return;              // user already switched tab
    if (text !== cached) { setGames(parseCSV(text)); try { localStorage.setItem(key, text); } catch (_) {} }
  } catch (err) {
    if (!state.all.length) grid.innerHTML = '<p class="empty"><b>Couldn\'t load the catalog.</b>Check your connection or the Google Sheet link, then refresh.</p>';
    console.error('Error fetching game data:', err);
  }
}

function setGames(games) { state.all = games; apply(); }

function apply() {
  const q = state.q;
  state.list = state.all.filter((g) => (state.type === 'all' || g.kind === state.type) && (!q || g.name.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(state.list.length / GAMES_PER_PAGE));
  state.page = Math.min(state.page, pages);
  render();
}

/* ---------- Render ---------- */
function skeleton() {
  grid.innerHTML = Array(12).fill('<div class="card sk"><div class="thumb"></div><div class="info"><i></i><i></i></div></div>').join('');
  $('totalGamesCount').textContent = '';
}

function card(g, i) {
  const img = g.image
    ? `<img src="${esc(g.image)}" alt="" width="460" height="215" loading="lazy" decoding="async">`
    : '';
  return `<article class="card" tabindex="0" role="button" data-i="${i}" aria-label="${esc(g.name)}">
    <div class="thumb${g.image ? '' : ' no-image'}">${img}<span class="ph">🎮</span>${g.size ? `<span class="size">${esc(g.size)}</span>` : ''}</div>
    <div class="info">
      <h3>${esc(g.name)}</h3>
      <p class="meta">${esc(g.genres || 'Action, Adventure')}</p>
      <div class="foot">
        <span class="tag"><i class="dot ${g.kind}"></i>${esc(g.players || '1 Player')}</span>
        <span class="price">${esc(g.price || 'Free')}</span>
      </div>
    </div></article>`;
}

function render() {
  const start = (state.page - 1) * GAMES_PER_PAGE;
  const slice = state.list.slice(start, start + GAMES_PER_PAGE);
  $('totalGamesCount').textContent = `${state.list.length} games`;
  grid.innerHTML = slice.length
    ? slice.map((g, i) => card(g, start + i)).join('')
    : `<p class="empty"><b>No games found.</b>${state.q ? `Nothing matches "${esc(state.q)}". Try a shorter name.` : 'Try another filter.'}</p>`;
  grid.classList.remove('swap'); void grid.offsetWidth; grid.classList.add('swap');
  pager();
}

function pager() {
  const total = Math.ceil(state.list.length / GAMES_PER_PAGE), cur = state.page;
  let html = '';
  if (total > 1) {
    const nums = [...new Set([1, cur - 1, cur, cur + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const btn = (n, label, extra = '') => `<button class="pg ${extra}" data-page="${n}" ${extra.includes('disabled') ? 'disabled' : ''}>${label}</button>`;
    html = btn(cur - 1, '‹ Back', cur === 1 ? 'disabled' : '');
    nums.forEach((n, k) => { if (k && n - nums[k - 1] > 1) html += '<span class="gap">…</span>'; html += btn(n, n, n === cur ? 'active' : ''); });
    html += btn(cur + 1, 'Next ›', cur === total ? 'disabled' : '');
  }
  document.querySelectorAll('[data-pager]').forEach((el) => (el.innerHTML = html));
}

/* ---------- Detail dialog ---------- */
function openGame(i) {
  const g = state.list[i]; if (!g) return;
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  dialog.innerHTML = `
    <div class="d-img">${g.image ? `<img src="${esc(g.image)}" alt="">` : '<span class="ph">🎮</span>'}</div>
    <div class="d-body">
      <button class="x" aria-label="Close" data-close>✕</button>
      <h2>${esc(g.name)}</h2>
      <p class="meta">${esc(g.genres)}</p>
      <dl>${row('Players', g.players)}${row('Mode', g.type)}${row('Setup', g.setup)}${row('Size', g.size)}${row('Price', g.price || 'Free')}</dl>
    </div>`;
  dialog.showModal();
}

/* ---------- Events ---------- */
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

document.addEventListener('DOMContentLoaded', () => {
  load(state.url);

  // image fade-in / fallback (load & error don't bubble, so capture)
  grid.addEventListener('load', (e) => e.target.classList.add('ok'), true);
  grid.addEventListener('error', (e) => e.target.parentElement.classList.add('no-image'), true);

  grid.addEventListener('click', (e) => { const c = e.target.closest('.card[data-i]'); if (c) openGame(+c.dataset.i); });
  grid.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.card[data-i]')) openGame(+e.target.dataset.i); });

  document.addEventListener('click', (e) => {
    const p = e.target.closest('[data-page]');
    if (p && !p.disabled) { state.page = +p.dataset.page; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });

  $('chips').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === c));
    state.type = c.dataset.type; state.page = 1; apply();
  });

  search.addEventListener('input', debounce(() => { state.q = search.value.trim().toLowerCase(); state.page = 1; apply(); }, 150));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); search.focus(); }
  });

  [['tabOffline', OFFLINE_CSV_URL], ['tabOnline', ONLINE_CSV_URL]].forEach(([id, url]) => {
    $(id).addEventListener('click', () => {
      if (state.url === url) return;
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === id));
      Object.assign(state, { url, all: [], list: [], q: '', page: 1 });
      search.value = '';
      load(url);
    });
  });
});
