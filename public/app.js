(() => {
'use strict';
const TILE_BASE = 'https://fbritoferreira.github.io/gta6';
const KEY = 'gta6tracker.v1';

const GROUPS = [
  ['Collectibles', 'Коллекции'],
  ['Activities', 'Активности'],
  ['Crime', 'Криминал'],
  ['Other', 'Прочее'],
  ['Places', 'Места'],
];
const TRACKED = new Set(['Collectibles', 'Activities', 'Crime']);
const CATS = [
  ['flamingo','Кокаиновые фламинго','Collectibles','🦩','#ff6fae'],
  ['card','Коллекционные карточки','Collectibles','🃏','#ffd166'],
  ['package','Тайные посылки','Collectibles','📦','#ffb703'],
  ['meteorite','Метеориты','Collectibles','☄️','#b5179e'],
  ['waink','Сканы WAiNK','Collectibles','📷','#7ae582'],
  ['magazine','Журналы, книги и комиксы','Collectibles','📚','#c77dff'],
  ['underwater','Подводные находки','Collectibles','🐚','#2a9df4'],
  ['treasure','Сокровища','Collectibles','💰','#e0a100'],
  ['vehicle','Особые машины','Collectibles','🚗','#f72585'],
  ['streetart','Стрит-арт Ahol','Collectibles','🖌️','#06d6a0'],
  ['kenton','Наборы Kenton','Collectibles','🎯','#f4a261'],
  ['playlist','Уникальные плейлисты','Collectibles','🎵','#e76f51'],
  ['bottle','Послания в бутылке','Collectibles','🍾','#48cae4'],
  ['bookswap','Книгообмен','Collectibles','📖','#9d4edd'],
  ['mural','Муралы 1010','Collectibles','🎨','#ff5d8f'],
  ['event','Случайные события','Activities','❗','#ff006e'],
  ['bridge','Пролёты под мостами','Activities','🌉','#4361ee'],
  ['stunt','Трюки и прыжки','Activities','🏍','#ef476f'],
  ['hoop','Баскетбольные кольца','Activities','🏀','#fb8500'],
  ['race','Гонки','Activities','🏁','#06d6a0'],
  ['basejump','Бейсджампинг и парашют','Activities','🪂','#3a86ff'],
  ['arcade','Аркады, бильярд и мини-гольф','Activities','🕹','#b8c0ff'],
  ['hunting','Охота','Activities','🏹','#6a994e'],
  ['drone','Гонки дронов','Activities','🛸','#90e0ef'],
  ['knife','Пролёты на ребро','Activities','🔪','#4895ef'],
  ['fishing','Рыбалка','Activities','🎣','#00b4d8'],
  ['range','Тиры','Activities','🔫','#adb5bd'],
  ['meditation','Места для медитации','Activities','🧘','#4cc9f0'],
  ['bret','Мишени Брета','Activities','🦌','#a3b18a'],
  ['weapon','Оружие на карте','Crime','🧨','#8d99ae'],
  ['safe','Сейфы','Crime','🔐','#c9a227'],
  ['towatm','Банкоматы на буксир','Crime','🏧','#2ec4b6'],
  ['store','Магазины для ограбления','Crime','🏪','#8ecae6'],
  ['bank','Банки и хранилища','Crime','🏦','#e9c46a'],
  ['gang','Операции банд','Crime','💀','#d62828'],
  ['smash','Smash \u2019n\u2019 Grab','Crime','💎','#f77f00'],
  ['fence','Скупщики и Pay \u2019n\u2019 Spray','Crime','🔧','#9a8c98'],
  ['payday','Микрозаймы','Crime','💵','#bc6c25'],
  ['other','Другие метки','Other','📍','#ffffff'],
  ['safehouse','Убежища','Places','🏠','#ffd60a'],
  ['shop','Магазины и услуги','Places','🛍','#80ed99'],
  ['food','Еда, бары и клубы','Places','🍔','#ff9f1c'],
  ['hotel','Отели','Places','🛏','#f15bb5'],
  ['transport','Транспорт','Places','🚉','#00bbf9'],
  ['civic','Полиция, больницы, власть','Places','🏛','#577590'],
  ['leisure','Отдых и спорт','Places','🎡','#9b5de5'],
  ['nature','Природа','Places','🌴','#52b788'],
  ['building','Здания и достопримечательности','Places','🏢','#ced4da'],
].map(([key, name, group, icon, color]) => ({ key, name, group, icon, color }));
const CAT = Object.fromEntries(CATS.map(c => [c.key, c]));
const PIN_COLORS = ['#ff4f8b', '#ffb547', '#5be39b', '#4cc9f0', '#c77dff', '#ffffff'];

// ---------- state ----------
const defaults = () => ({ found: {}, notes: {}, hidden: CATS.filter(c => !TRACKED.has(c.group) || c.key === 'event').map(c => c.key), hideFound: false, pins: [], tasks: [], style: 'night', panel: 'normal' });
let S = defaults();
const LS_KEY = 'gta6-tracker:main';      // local copy, also the offline cache for a signed-in user
const DIRTY_KEY = 'gta6-tracker:dirty';  // '1' while there are edits the cloud has not seen
const SYNC_KEY = 'gta6-tracker:synced';  // updated_at of the cloud copy this device last saw
let saveT, saving = false, dirty = false, ready = false;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
const localSave = () => store.set(LS_KEY, JSON.stringify(S));

function save() {
  if (!ready) return;
  localSave();
  if (!Cloud.user()) { setSync('local'); return; }
  dirty = true; store.set(DIRTY_KEY, '1');
  clearTimeout(saveT); saveT = setTimeout(flush, 800); setSync('pending');
}
function statsPayload() {
  const fc = counts(), by = {}; let T = 0, F = 0;
  for (const c of CATS) if (TRACKED.has(c.group) && totals[c.key]) { T += totals[c.key]; F += fc[c.key] || 0; by[c.key] = [fc[c.key] || 0, totals[c.key]]; }
  return T ? { found: F, total: T, by_cat: by } : null;
}
async function flush() {
  if (!Cloud.user()) return;
  if (saving) { saveT = setTimeout(flush, 300); return; }
  const stats = statsPayload();
  if (!stats) { saveT = setTimeout(flush, 500); return; } // catalog not loaded yet
  saving = true; dirty = false;
  try {
    const at = await Cloud.saveProgress(S, stats);
    store.set(SYNC_KEY, at);
    if (!dirty) store.del(DIRTY_KEY);
    setSync(dirty ? 'pending' : 'ok');
  } catch (e) {
    dirty = true; setSync('error');
    if (Cloud.user()) saveT = setTimeout(flush, 8000);
  } finally { saving = false; }
}
async function loadState() {
  try { const saved = JSON.parse(store.get(LS_KEY)); if (saved) S = Object.assign(defaults(), saved); } catch {}
  ready = true; setSync(Cloud.user() ? 'pending' : 'local');
}
// Pull the cloud copy into this device. Local edits made while offline win and are pushed instead.
async function syncFromCloud() {
  if (!Cloud.user() || saving) return;
  try {
    const row = await Cloud.getProgress();
    if (!row || store.get(DIRTY_KEY) === '1') { await flush(); return; }
    if (row.updated_at !== store.get(SYNC_KEY)) {
      S = Object.assign(defaults(), row.state); localSave(); store.set(SYNC_KEY, row.updated_at); refreshAll();
    }
    setSync('ok');
  } catch { setSync('error'); }
}
const hasProgress = d => Object.keys(d.found).length + Object.keys(d.notes).length + d.pins.length + d.tasks.length > 0;
function mergeStates(remote, local) {
  const found = { ...local.found };
  for (const id in remote.found) found[id] = Math.min(remote.found[id], found[id] || Infinity);
  const ids = arr => new Set(arr.map(x => x.id));
  const rp = ids(remote.pins), rt = ids(remote.tasks);
  return { ...remote, found, notes: { ...local.notes, ...remote.notes },
    pins: [...remote.pins, ...local.pins.filter(x => !rp.has(x.id))], tasks: [...remote.tasks, ...local.tasks.filter(x => !rt.has(x.id))] };
}
// Right after signing in or up: decide between this device's data and the account's.
async function adoptAfterLogin() {
  const row = await Cloud.getProgress();
  const local = S;
  if (row && row.state) {
    const remote = Object.assign(defaults(), row.state);
    if (hasProgress(local) && confirm('На этом устройстве уже есть отметки. Добавить их к вашему аккаунту?\n\nОтмена: оставить только данные аккаунта.')) {
      S = mergeStates(remote, local); store.set(DIRTY_KEY, '1');
    } else { S = remote; store.set(SYNC_KEY, row.updated_at); store.del(DIRTY_KEY); }
  } else store.set(DIRTY_KEY, '1');
  localSave(); refreshAll();
  await flush();
}
function setSync(st) {
  const el = document.getElementById('sync'); if (!el) return;
  el.dataset.st = st;
  el.title = { ok: 'Сохранено в аккаунте', pending: 'Сохраняю…', error: 'Нет связи, повторю попытку. Изменения хранятся на устройстве', local: 'Прогресс хранится на этом устройстве. Войдите на вкладке «Друзья», чтобы сохранять его в аккаунте' }[st];
}
addEventListener('beforeunload', e => { if (dirty) { flush(); e.preventDefault(); } });

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2200); }

// ---------- map ----------
const map = L.map('map', { crs: L.CRS.Simple, minZoom: -2, maxZoom: 7, zoomSnap: 0.5, preferCanvas: true, attributionControl: false, zoomControl: true, maxBoundsViscosity: 0.8, doubleClickZoom: false });
map.setMaxBounds([[-1600, -600], [600, 1600]]);
L.control.attribution({ position: 'topright', prefix: false }).addTo(map);
const renderer = L.canvas({ padding: 0.3, tolerance: 7 });
let tiles;
function setTiles() {
  if (tiles) map.removeLayer(tiles);
  tiles = L.tileLayer(`${TILE_BASE}/tiles/${S.style}/{z}/{z},{y},{x}.webp`, {
    tileSize: 256, maxNativeZoom: 5, minNativeZoom: 0, minZoom: -2, maxZoom: 7, noWrap: true, bounds: [[-1024, 0], [0, 1024]],
    attribution: 'Карта и метки: <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noopener">Open GTA 6 Map</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>',
  }).addTo(map);
  document.getElementById('map').style.background = S.style === 'day' ? '#2f90b0' : '#0f1a2b';
}
setTiles();
const ll = (x, y) => [-y, x];

const layers = {};  // kind -> layerGroup
const markers = {}; // id -> circleMarker
let LOC = [], byId = {}, totals = {};

function styleFor(loc) {
  const c = CAT[loc.k] || CAT.other;
  const f = !!S.found[loc.id];
  const z = map.getZoom(), r = z < 1.5 ? 3 : z < 2.5 ? 4 : z < 3.5 ? 5 : 6.5;
  return f
    ? { radius: r - 1, color: '#0b0d12', weight: 1, fillColor: '#6b7180', fillOpacity: .55, opacity: .6 }
    : { radius: r, color: '#0b0d12', weight: z < 2.5 ? 1 : 1.5, fillColor: c.color, fillOpacity: .95, opacity: 1 };
}

function buildMarkers() {
  for (const c of CATS) layers[c.key] = L.layerGroup();
  for (const loc of LOC) {
    const m = L.circleMarker(ll(loc.x, loc.y), Object.assign({ renderer, bubblingMouseEvents: false }, styleFor(loc)));
    m._loc = loc;
    m.on('click', e => adding ? placePinAt(e.latlng) : openLoc(loc.id, false));
    markers[loc.id] = m;
    (layers[loc.k] || layers.other).addLayer(m);
  }
  applyVisibility();
}

function applyVisibility() {
  const hidden = new Set(S.hidden);
  for (const c of CATS) {
    const lg = layers[c.key];
    if (!lg) continue;
    const show = !hidden.has(c.key);
    if (show && !map.hasLayer(lg)) map.addLayer(lg);
    if (!show && map.hasLayer(lg)) map.removeLayer(lg);
  }
  for (const loc of LOC) {
    const m = markers[loc.id], lg = layers[loc.k] || layers.other;
    const want = !(S.hideFound && S.found[loc.id]);
    const has = lg.hasLayer(m);
    if (want && !has) lg.addLayer(m); else if (!want && has) lg.removeLayer(m);
  }
}

let lastR;
map.on('zoomend', () => { document.getElementById('map').classList.toggle('far', map.getZoom() < 1.5); const z = map.getZoom(), r = z < 1.5 ? 3 : z < 2.5 ? 4 : z < 3.5 ? 5 : 6.5; if (r === lastR) return; lastR = r; for (const l of LOC) markers[l.id].setStyle(styleFor(l)); });

// district labels
fetch('data/districts.min.json').then(r => r.json()).then(ds => {
  const lg = L.layerGroup().addTo(map);
  for (const [name, x, y] of ds) L.marker(ll(x, y), { interactive: false, icon: L.divIcon({ className: 'dist-label', html: esc(name), iconSize: null }) }).addTo(lg);
}).catch(() => {});

// ---------- popup ----------
let popup = L.popup({ maxWidth: 300, autoPanPaddingTopLeft: [20, 80], autoPanPaddingBottomRight: [20, 20] });
function openLoc(id, fly) {
  const loc = byId[id]; if (!loc) return;
  const c = CAT[loc.k] || CAT.other;
  if (S.hidden.includes(loc.k)) { S.hidden = S.hidden.filter(k => k !== loc.k); save(); applyVisibility(); renderGroups(); }
  const f = !!S.found[id];
  const html = `<div class="pp">
    <div class="pp-cat"><i style="background:${c.color}"></i>${c.icon} ${esc(c.name)}</div>
    <h4>${esc(loc.n || c.name)}</h4>
    <div class="meta">${esc([loc.t, loc.a].filter(Boolean).join(' · '))}</div>
    ${loc.d ? `<p>${esc(loc.d)}</p>` : ''}
    ${loc.s ? `<img loading="lazy" alt="Скриншот места" src="${TILE_BASE}/${esc(loc.s)}" onerror="this.remove()">` : ''}
    <textarea placeholder="Моя заметка" data-note="${esc(id)}">${esc(S.notes[id] || '')}</textarea>
    <div class="row">
      <button class="btn ${f ? 'found' : 'primary'}" data-found="${esc(id)}">${f ? '✓ Найдено' : 'Отметить найденным'}</button>
      <span class="spacer"></span>
      ${TRACKED.has(c.group) || c.group === 'Other' ? `<button class="btn" data-next="${esc(id)}" title="Ближайшая ненайденная этой категории">Дальше →</button>` : ''}
    </div></div>`;
  const go = () => popup.setLatLng(ll(loc.x, loc.y)).setContent(html).openOn(map);
  if (fly) { map.flyTo(ll(loc.x, loc.y), Math.max(map.getZoom(), 4.5), { duration: .6 }); map.once('moveend', go); } else go();
}

document.addEventListener('click', e => {
  const fb = e.target.closest('[data-found]');
  if (fb) { toggleFound(fb.dataset.found); openLoc(fb.dataset.found, false); return; }
  const nb = e.target.closest('[data-next]');
  if (nb) { nextNearby(nb.dataset.next); }
});
document.addEventListener('input', e => {
  const t = e.target.closest('[data-note]');
  if (t) { const v = t.value.trim(); if (v) S.notes[t.dataset.note] = t.value; else delete S.notes[t.dataset.note]; save(); }
});

function toggleFound(id) {
  if (S.found[id]) delete S.found[id]; else S.found[id] = Date.now();
  save();
  const loc = byId[id];
  markers[id].setStyle(styleFor(loc));
  if (S.hideFound && S.found[id]) setTimeout(applyVisibility, 600);
  renderStats();
}

function nextNearby(id) {
  const cur = byId[id]; let best = null, bd = Infinity;
  for (const l of LOC) {
    if (l.k !== cur.k || l.id === id || S.found[l.id]) continue;
    const d = (l.x - cur.x) ** 2 + (l.y - cur.y) ** 2;
    if (d < bd) { bd = d; best = l; }
  }
  if (best) openLoc(best.id, true); else toast('В этой категории всё найдено');
}

// ---------- sidebar ----------
function counts() {
  const fc = {};
  for (const id in S.found) { const l = byId[id]; if (l) fc[l.k] = (fc[l.k] || 0) + 1; }
  return fc;
}
function renderGroups() {
  const fc = counts(), hidden = new Set(S.hidden);
  $('#groups').innerHTML = GROUPS.map(([g, gname]) => {
    const cats = CATS.filter(c => c.group === g && totals[c.key]);
    if (!cats.length) return '';
    const allOn = cats.every(c => !hidden.has(c.key));
    const tot = cats.reduce((a, c) => a + totals[c.key], 0), fnd = cats.reduce((a, c) => a + (fc[c.key] || 0), 0);
    return `<div class="group"><div class="group-h"><h3>${gname}</h3><span class="gc">${fnd} / ${tot}</span><button class="gt" data-gtoggle="${g}">${allOn ? 'скрыть' : 'показать'}</button></div>` +
      cats.map(c => {
        const f = fc[c.key] || 0, t = totals[c.key];
        return `<button class="cat ${hidden.has(c.key) ? 'off' : ''}" data-cat="${c.key}" style="--c:${c.color}" title="Нажмите, чтобы показать или скрыть. Двойной клик: только эта категория">
          <span class="em">${c.icon}</span><span class="nm"><b>${esc(c.name)}</b><span class="bar"><i style="width:${t ? f / t * 100 : 0}%"></i></span></span><span class="ct">${f}/${t}</span></button>`;
      }).join('') + '</div>';
  }).join('');
}
$('#groups').addEventListener('click', e => {
  const gt = e.target.closest('[data-gtoggle]');
  if (gt) {
    const keys = CATS.filter(c => c.group === gt.dataset.gtoggle).map(c => c.key);
    const allOn = keys.every(k => !S.hidden.includes(k));
    S.hidden = allOn ? [...new Set([...S.hidden, ...keys])] : S.hidden.filter(k => !keys.includes(k));
    save(); applyVisibility(); renderGroups(); return;
  }
  const b = e.target.closest('[data-cat]'); if (!b) return;
  const k = b.dataset.cat;
  S.hidden = S.hidden.includes(k) ? S.hidden.filter(x => x !== k) : [...S.hidden, k];
  save(); applyVisibility(); renderGroups();
});
$('#groups').addEventListener('dblclick', e => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  S.hidden = CATS.map(c => c.key).filter(k => k !== b.dataset.cat);
  save(); applyVisibility(); renderGroups(); toast('Показана только одна категория');
});
$('#showAll').onclick = () => { S.hidden = []; save(); applyVisibility(); renderGroups(); };
$('#hideAll').onclick = () => { S.hidden = CATS.map(c => c.key); save(); applyVisibility(); renderGroups(); };
$('#hideFound').checked = S.hideFound;
$('#hideFound').onchange = e => { S.hideFound = e.target.checked; save(); applyVisibility(); };

const fmtPct = pct => (pct === 0 ? 0 : pct < 1 ? pct.toFixed(2) : pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%';
function renderStats() {
  const fc = counts();
  let T = 0, F = 0;
  for (const c of CATS) if (TRACKED.has(c.group)) { T += totals[c.key] || 0; F += fc[c.key] || 0; }
  const pct = T ? F / T * 100 : 0;
  $('#overallPct').textContent = fmtPct(pct);
  $('#overallCnt').textContent = `${F} / ${T}`;
  $('#ringFg').style.strokeDashoffset = 97.4 * (1 - pct / 100);
  renderGroups();
  // progress tab
  $('#progressGroups').innerHTML = GROUPS.filter(([g]) => TRACKED.has(g)).map(([g, gname]) => {
    const cats = CATS.filter(c => c.group === g && totals[c.key]);
    const t = cats.reduce((a, c) => a + totals[c.key], 0), f = cats.reduce((a, c) => a + (fc[c.key] || 0), 0);
    const rows = cats.slice().sort((a, b) => (fc[b.key] || 0) / totals[b.key] - (fc[a.key] || 0) / totals[a.key])
      .map(c => `<div class="pg-row" style="--c:${c.color}"><span>${c.icon}</span><span class="bar"><i style="width:${(fc[c.key] || 0) / totals[c.key] * 100}%"></i></span><span>${fc[c.key] || 0} / ${totals[c.key]}</span></div>`).join('');
    return `<div class="pg"><div class="pg-h"><b>${gname}</b><span>${f} / ${t} · ${t ? Math.round(f / t * 100) : 0}%</span></div><div class="bar"><i style="width:${t ? f / t * 100 : 0}%"></i></div><div class="pg-rows">${rows}</div></div>`;
  }).join('');
  const recent = Object.entries(S.found).sort((a, b) => b[1] - a[1]).slice(0, 15).filter(([id]) => byId[id]);
  $('#recent').innerHTML = recent.length ? recent.map(([id, ts]) => {
    const l = byId[id], c = CAT[l.k] || CAT.other;
    return `<div class="item"><span class="dot" style="background:${c.color}"></span><div class="t" data-open="${esc(id)}"><b>${esc(l.n || c.name)}</b><span>${c.icon} ${esc(c.name)} · ${new Date(ts).toLocaleDateString('ru-RU')}</span></div></div>`;
  }).join('') : '<div class="empty">Пока ничего. Откройте метку на карте и нажмите «Отметить найденным».</div>';
}
document.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) { openLoc(o.dataset.open, true); collapseOnMobile(); } });

// tabs
document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab));
  if (S.panel === 'collapsed') setPanel('normal');
});

// ---------- search ----------
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
let sel = -1, hits = [];
$('#search').addEventListener('input', e => {
  const q = norm(e.target.value.trim());
  const box = $('#results');
  if (q.length < 2) { box.hidden = true; return; }
  const words = q.split(/\s+/);
  hits = [];
  for (const p of S.pins) if (words.every(w => norm(p.name + ' ' + (p.note || '')).includes(w))) hits.push({ pin: p });
  for (const l of LOC) {
    if (hits.length > 60) break;
    if (words.every(w => l._s.includes(w))) hits.push({ loc: l });
  }
  sel = -1;
  box.innerHTML = hits.length ? hits.slice(0, 40).map((h, i) => {
    if (h.pin) return `<button class="res" data-i="${i}"><span class="em">📌</span><span class="t"><b>${esc(h.pin.name)}</b><span>Моя метка</span></span></button>`;
    const l = h.loc, c = CAT[l.k] || CAT.other;
    return `<button class="res" data-i="${i}"><span class="em">${c.icon}</span><span class="t"><b>${esc(l.n || c.name)}</b><span>${esc(c.name)}${l.a ? ' · ' + esc(l.a) : ''}</span></span>${S.found[l.id] ? '<span class="f">✓</span>' : ''}</button>`;
  }).join('') : '<div class="empty">Ничего не нашлось</div>';
  box.hidden = false;
});
function pick(i) {
  const h = hits[i]; if (!h) return;
  $('#results').hidden = true; $('#search').blur();
  if (h.pin) openPin(h.pin.id, true); else openLoc(h.loc.id, true);
  collapseOnMobile();
}
$('#results').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); });
$('#search').addEventListener('keydown', e => {
  const items = [...document.querySelectorAll('.res')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(items.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); items.forEach((x, i) => x.classList.toggle('sel', i === sel)); items[sel]?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') pick(sel < 0 ? 0 : sel);
  else if (e.key === 'Escape') { e.target.value = ''; $('#results').hidden = true; }
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('#results').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#search').focus(); } });

// ---------- custom pins ----------
const pinLayer = L.layerGroup().addTo(map);
const pinMarkers = {};
let adding = false, editing = null, pendingLatLng = null, pinColor = PIN_COLORS[0];
$('#pinColors').innerHTML = PIN_COLORS.map(c => `<button type="button" style="background:${c}" data-color="${c}" aria-label="Цвет ${c}"></button>`).join('');
$('#pinColors').onclick = e => { const b = e.target.closest('[data-color]'); if (b) { pinColor = b.dataset.color; markColor(); } };
const markColor = () => document.querySelectorAll('#pinColors button').forEach(b => b.classList.toggle('sel', b.dataset.color === pinColor));

function setAdding(on) {
  adding = on; $('#addMode').hidden = !on; document.querySelector('.mapwrap').classList.toggle('adding', on);
  if (on) collapseOnMobile();
}
$('#addPinBtn').onclick = () => setAdding(!adding);
$('#cancelAdd').onclick = () => setAdding(false);
map.on('click', e => { if (adding) placePinAt(e.latlng); });
function placePinAt(latlng) {
  setAdding(false);
  pendingLatLng = latlng; editing = null;
  $('#pinModalTitle').textContent = 'Новая метка';
  $('#pinName').value = ''; $('#pinNote').value = ''; $('#pinDelete').hidden = true;
  pinColor = PIN_COLORS[0]; markColor();
  $('#pinModal').hidden = false; setTimeout(() => $('#pinName').focus(), 50);
}
function editPin(id) {
  const p = S.pins.find(x => x.id === id); if (!p) return;
  editing = id; map.closePopup();
  $('#pinModalTitle').textContent = 'Изменить метку';
  $('#pinName').value = p.name; $('#pinNote').value = p.note || ''; $('#pinDelete').hidden = false;
  pinColor = p.color; markColor();
  $('#pinModal').hidden = false;
}
$('#pinCancel').onclick = () => $('#pinModal').hidden = true;
$('#pinForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#pinName').value.trim(); if (!name) return;
  if (editing) Object.assign(S.pins.find(x => x.id === editing), { name, note: $('#pinNote').value.trim(), color: pinColor });
  else S.pins.push({ id: 'p' + Date.now().toString(36), x: +pendingLatLng.lng.toFixed(1), y: +(-pendingLatLng.lat).toFixed(1), name, note: $('#pinNote').value.trim(), color: pinColor, done: false, created: Date.now() });
  save(); $('#pinModal').hidden = true; renderPins(); toast(editing ? 'Метка обновлена' : 'Метка добавлена');
};
$('#pinDelete').onclick = () => { S.pins = S.pins.filter(x => x.id !== editing); save(); $('#pinModal').hidden = true; renderPins(); toast('Метка удалена'); };

function pinIcon(p) { return L.divIcon({ className: '', html: `<div class="mypin ${p.done ? 'done' : ''}" style="background:${p.color}"></div>`, iconSize: [22, 22], iconAnchor: [11, 22] }); }
function openPin(id, fly) {
  const p = S.pins.find(x => x.id === id); if (!p) return;
  const html = `<div class="pp"><div class="pp-cat"><i style="background:${p.color}"></i>📌 Моя метка</div><h4>${esc(p.name)}</h4>${p.note ? `<p>${esc(p.note)}</p>` : ''}
    <div class="row"><button class="btn ${p.done ? 'found' : 'primary'}" data-pindone="${p.id}">${p.done ? '✓ Сделано' : 'Отметить сделанным'}</button><span class="spacer"></span><button class="btn" data-pinedit="${p.id}">Изменить</button></div></div>`;
  const go = () => popup.setLatLng(ll(p.x, p.y)).setContent(html).openOn(map);
  if (fly) { map.flyTo(ll(p.x, p.y), Math.max(map.getZoom(), 4.5), { duration: .6 }); map.once('moveend', go); } else go();
}
document.addEventListener('click', e => {
  const d = e.target.closest('[data-pindone]');
  if (d) { const p = S.pins.find(x => x.id === d.dataset.pindone); p.done = !p.done; save(); renderPins(); openPin(p.id, false); return; }
  const ed = e.target.closest('[data-pinedit]'); if (ed) { editPin(ed.dataset.pinedit); return; }
  const op = e.target.closest('[data-pinopen]'); if (op) { openPin(op.dataset.pinopen, true); collapseOnMobile(); return; }
  const dl = e.target.closest('[data-pindel]'); if (dl) { S.pins = S.pins.filter(x => x.id !== dl.dataset.pindel); save(); renderPins(); }
});
function renderPins() {
  pinLayer.clearLayers();
  for (const p of S.pins) {
    const m = L.marker(ll(p.x, p.y), { icon: pinIcon(p), riseOnHover: true });
    m.on('click', () => openPin(p.id, false));
    pinLayer.addLayer(m); pinMarkers[p.id] = m;
  }
  $('#pinsCount').textContent = S.pins.length;
  $('#pinsList').innerHTML = S.pins.length ? S.pins.slice().reverse().map(p =>
    `<div class="item ${p.done ? 'done' : ''}"><span class="dot" style="background:${p.color}"></span><div class="t" data-pinopen="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.note || 'без заметки')}</span></div><button class="x" data-pindel="${p.id}" aria-label="Удалить">×</button></div>`
  ).join('') : '<div class="empty">Своих меток пока нет.</div>';
}

// ---------- tasks ----------
$('#taskForm').onsubmit = e => {
  e.preventDefault(); const v = $('#taskInput').value.trim(); if (!v) return;
  S.tasks.unshift({ id: 't' + Date.now().toString(36), text: v, done: false }); $('#taskInput').value = ''; save(); renderTasks();
};
$('#tasksList').addEventListener('change', e => { const c = e.target.closest('[data-task]'); if (c) { const t = S.tasks.find(x => x.id === c.dataset.task); t.done = c.checked; save(); renderTasks(); } });
$('#tasksList').addEventListener('click', e => { const x = e.target.closest('[data-taskdel]'); if (x) { S.tasks = S.tasks.filter(t => t.id !== x.dataset.taskdel); save(); renderTasks(); } });
function renderTasks() {
  const open = S.tasks.filter(t => !t.done), done = S.tasks.filter(t => t.done);
  $('#tasksCount').textContent = open.length;
  const row = t => `<label class="item ${t.done ? 'done' : ''}"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''}><div class="t"><b>${esc(t.text)}</b></div><button type="button" class="x" data-taskdel="${t.id}" aria-label="Удалить">×</button></label>`;
  $('#tasksList').innerHTML = S.tasks.length ? open.map(row).join('') + (done.length ? `<h3 class="sec">Выполнено · ${done.length}</h3>` + done.map(row).join('') : '') : '<div class="empty">Добавьте миссии, цели на 100% или что купить. Отмечайте галочкой по мере прохождения.</div>';
}

// ---------- backup ----------
$('#menuBtn').onclick = () => $('#menuModal').hidden = false;
$('#menuClose').onclick = () => $('#menuModal').hidden = true;
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.hidden = true; }));
$('#exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'gta6-tracker', v: 1, exported: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `gta6-progress-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Файл скачан');
};
$('#importFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); const d = j.data || j;
    if (!d || typeof d.found !== 'object') throw 0;
    S = Object.assign(defaults(), d); save(); refreshAll(); $('#menuModal').hidden = true; toast('Прогресс загружен');
  } catch { toast('Не похоже на файл прогресса'); }
  e.target.value = '';
};
let resetArm = 0;
$('#resetBtn').onclick = () => {
  if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $('#resetBtn').textContent = 'Нажмите ещё раз, чтобы сбросить'; setTimeout(() => $('#resetBtn').textContent = 'Сбросить весь прогресс', 3000); return; }
  S = defaults(); save(); refreshAll(); $('#menuModal').hidden = true; toast('Прогресс сброшен');
};
$('#styleBtn').onclick = () => { S.style = S.style === 'night' ? 'day' : 'night'; save(); setTiles(); };

// ---------- mobile sheet ----------
const mq = matchMedia('(max-width:820px)');
function setPanel(st) { S.panel = st; const p = $('#panel'); p.classList.toggle('collapsed', st === 'collapsed'); p.classList.toggle('expanded', st === 'expanded'); save(); setTimeout(() => map.invalidateSize(), 260); }
function collapseOnMobile() { if (mq.matches) setPanel('collapsed'); }
const SHEET_ORDER = ['collapsed', 'normal', 'expanded'];
// Bottom sheet: drag from the handle or the tab row; pull down from the top of a list to lower it.
let drag = null, swallowClick = false, lastTouch = 0;
function sheetStart(y, fromHeader, pane) { drag = { y, h: $('#panel').offsetHeight, header: fromHeader, pane, mode: fromHeader ? 'maybe' : 'wait', dy: 0 }; }
function sheetMove(y, e) {
  if (!drag) return;
  const dy = drag.dy = y - drag.y;
  if (drag.mode === 'wait') {
    if (Math.abs(dy) < 6) return;
    drag.mode = dy > 0 && (!drag.pane || drag.pane.scrollTop <= 0) ? 'drag' : 'scroll';
    if (drag.mode === 'drag') drag.y = y, drag.dy = 0;
  }
  if (drag.mode === 'maybe' && Math.abs(dy) >= 6) drag.mode = 'drag';
  if (drag.mode !== 'drag') return;
  e && e.cancelable && e.preventDefault();
  const p = $('#panel'); p.classList.add('dragging');
  p.style.height = Math.max(60, Math.min(innerHeight * 0.9, drag.h - drag.dy)) + 'px';
}
function sheetEnd(tapTarget) {
  if (!drag) return;
  const p = $('#panel'), i = SHEET_ORDER.indexOf(S.panel), { mode, dy } = drag;
  drag = null; p.classList.remove('dragging'); p.style.height = '';
  if (mode === 'drag') {
    swallowClick = true; setTimeout(() => swallowClick = false, 350);
    if (Math.abs(dy) > 30) setPanel(SHEET_ORDER[Math.max(0, Math.min(2, i + (dy < 0 ? 1 : -1) * (Math.abs(dy) > 220 ? 2 : 1)))]);
  } else if (mode === 'maybe' && tapTarget && tapTarget.closest('.sheet-handle')) setPanel(SHEET_ORDER[(i + 1) % 3]);
}
const panelEl = $('#panel');
$('#sheetHandle').addEventListener('click', e => { if (e.detail === 0) setPanel(SHEET_ORDER[(SHEET_ORDER.indexOf(S.panel) + 1) % 3]); });
panelEl.addEventListener('touchstart', e => {
  lastTouch = Date.now();
  if (!mq.matches || e.touches.length > 1) return;
  const t = e.target, header = !!t.closest('.sheet-handle, .tabs');
  const pane = t.closest('.tabpane');
  if (header || pane) sheetStart(e.touches[0].clientY, header, pane);
}, { passive: true });
panelEl.addEventListener('touchmove', e => sheetMove(e.touches[0].clientY, e), { passive: false });
panelEl.addEventListener('touchend', e => sheetEnd(e.target));
panelEl.addEventListener('touchcancel', () => sheetEnd(null));
panelEl.addEventListener('click', e => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);
// mouse (desktop browser at phone width)
panelEl.addEventListener('mousedown', e => {
  if (!mq.matches || Date.now() - lastTouch < 1000 || !e.target.closest('.sheet-handle, .tabs')) return;
  sheetStart(e.clientY, true, null);
  const mm = ev => sheetMove(ev.clientY, ev), mu = ev => { removeEventListener('mousemove', mm); removeEventListener('mouseup', mu); sheetEnd(ev.target); };
  addEventListener('mousemove', mm); addEventListener('mouseup', mu);
});
// ---------- account and friends ----------
const FR_KEY = 'gta6-tracker:friends';
let friends = null, friendsErr = '', openFriend = null, authMode = 'in', authBusy = false, authMsg = '';
try { friends = JSON.parse(store.get(FR_KEY)); } catch {}

function updateStorageHint() {
  $('#storageHint').textContent = Cloud.user()
    ? 'Прогресс сохраняется в вашем аккаунте и одинаков на всех устройствах. Копию иногда стоит скачать на всякий случай.'
    : 'Прогресс хранится на этом устройстве. Войдите на вкладке «Друзья», чтобы сохранять его в аккаунте.';
}
function ago(iso) {
  const m = Math.max(0, (Date.now() - new Date(iso)) / 60000);
  if (m < 2) return 'только что';
  if (m < 60) return Math.round(m) + ' мин назад';
  if (m < 60 * 24) return Math.round(m / 60) + ' ч назад';
  if (m < 60 * 48) return 'вчера';
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
function renderFriends() {
  const box = $('#friendsBox'), u = Cloud.user();
  updateStorageHint();
  if (!u) {
    const up = authMode === 'up';
    box.innerHTML = `<form class="auth" id="authForm" novalidate>
      <h3>${up ? 'Создать аккаунт' : 'Вход'}</h3>
      <p class="hint">Прогресс сохранится в аккаунте и будет на всех устройствах. Друзья видят только имя, общий процент и счётчики по категориям. Заметки и свои метки остаются личными.</p>
      ${up ? '<input name="username" placeholder="Имя в списке друзей" maxlength="24" autocomplete="nickname" autocapitalize="off">' : ''}
      <input name="email" type="email" placeholder="Почта" autocomplete="${up ? 'email' : 'username'}" autocapitalize="off" inputmode="email">
      <input name="password" type="password" placeholder="Пароль${up ? ' (от 6 символов)' : ''}" autocomplete="${up ? 'new-password' : 'current-password'}">
      <div class="auth-msg" id="authMsg" role="alert">${esc(authMsg)}</div>
      <button class="btn primary" type="submit">${up ? 'Зарегистрироваться' : 'Войти'}</button>
      <button class="link" type="button" id="authSwitch">${up ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Создать'}</button>
    </form>`;
    return;
  }
  const list = friends || [];
  const rows = list.map((f, i) => {
    const pct = f.total ? f.found / f.total * 100 : 0, me = f.user_id === u.id, open = openFriend === f.user_id;
    return `<div class="fr${me ? ' me' : ''}${open ? ' open' : ''}" data-fr="${esc(f.user_id)}">
      <span class="rk">${i + 1}</span>
      <div class="fb">
        <div class="fn"><b>${esc(f.username)}</b>${me ? '<em>вы</em>' : ''}<span class="fp">${fmtPct(pct)}</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="fm">${f.found} / ${f.total} · ${ago(f.updated_at)}</div>
        ${open ? friendDetail(f) : ''}
      </div></div>`;
  }).join('');
  box.innerHTML = `<div class="me-row"><div><b>${esc(u.username || u.email)}</b><span>${esc(u.email)}</span></div><button class="chip" id="logoutBtn">Выйти</button></div>
    <div class="fr-head"><h3 class="sec">Друзья${list.length ? ' · ' + list.length : ''}</h3><button class="chip" id="frRefresh">Обновить</button></div>
    ${friendsErr ? `<div class="auth-msg">${esc(friendsErr)}</div>` : ''}
    <div class="fr-list">${rows || (friendsErr ? '' : '<div class="empty">Загружаю…</div>')}</div>
    ${list.length < 2 ? '<p class="hint small">Пока в списке только вы. Отправьте друзьям ссылку на сайт: пусть создадут аккаунт.</p>' : ''}
    <button class="link danger" id="deleteAcc">Удалить аккаунт и данные</button>`;
}
function friendDetail(f) {
  const by = f.by_cat || {};
  return '<div class="pg-rows">' + GROUPS.filter(([g]) => TRACKED.has(g)).map(([g, gname]) => {
    const cats = CATS.filter(c => c.group === g && by[c.key]);
    if (!cats.length) return '';
    return `<div class="fr-grp">${gname}</div>` + cats.slice().sort((a, b) => by[b.key][0] / by[b.key][1] - by[a.key][0] / by[a.key][1]).map(c => {
      const [fo, to] = by[c.key];
      return `<div class="pg-row" style="--c:${c.color}" title="${esc(c.name)}"><span>${c.icon}</span><span class="bar"><i style="width:${to ? fo / to * 100 : 0}%"></i></span><span>${fo} / ${to}</span></div>`;
    }).join('');
  }).join('') + '</div>';
}
async function loadFriends() {
  if (!Cloud.user()) return;
  try { friends = await Cloud.listFriends(); friendsErr = ''; store.set(FR_KEY, JSON.stringify(friends)); }
  catch (e) { friendsErr = friends ? 'Нет связи, показан последний сохранённый список' : e.message; }
  renderFriends();
}
function resetLocal() {
  S = defaults(); [LS_KEY, DIRTY_KEY, SYNC_KEY, FR_KEY].forEach(store.del); friends = null; openFriend = null; refreshAll();
}
async function signOutFlow() {
  if (store.get(DIRTY_KEY) === '1' && !confirm('Есть изменения, которые ещё не сохранились в аккаунте. Выйти и потерять их?')) return;
  clearTimeout(saveT); dirty = false;
  await Cloud.signOut(); resetLocal(); setSync('local'); renderFriends(); toast('Вы вышли');
}
$('#friendsBox').addEventListener('submit', async e => {
  e.preventDefault(); if (authBusy) return;
  const f = new FormData(e.target), mail = (f.get('email') || '').trim(), pw = f.get('password') || '', name = (f.get('username') || '').trim().replace(/\s+/g, ' ');
  const up = authMode === 'up';
  const btn = e.target.querySelector('button[type=submit]'), label = btn.textContent;
  const fail = m => { authMsg = m; $('#authMsg').textContent = m; };
  const busy = on => { authBusy = on; btn.disabled = on; btn.textContent = on ? 'Подождите…' : label; };
  fail('');
  if (up && name.length < 2) return fail('Имя: от 2 до 24 символов');
  if (!/^\S+@\S+\.\S+$/.test(mail)) return fail('Укажите почту');
  if (pw.length < 6) return fail('Пароль: минимум 6 символов');
  busy(true);
  try {
    if (up) { const r = await Cloud.signUp(mail, pw, name); if (r.needsConfirm) { busy(false); return fail('Аккаунт создан, но Supabase просит подтвердить почту: письмо отправлено. Отключите «Confirm email» в настройках проекта.'); } }
    else await Cloud.signIn(mail, pw);
    await adoptAfterLogin(); setSync('ok'); authMsg = ''; authMode = 'in'; busy(false);
    renderFriends(); await loadFriends(); toast(up ? 'Аккаунт создан' : 'Вы вошли');
  } catch (err) {
    busy(false);
    if (Cloud.user()) { setSync('error'); renderFriends(); toast(err.message); } else fail(err.message);
  }
});
$('#friendsBox').addEventListener('click', async e => {
  const t = e.target;
  if (t.closest('#authSwitch')) { authMode = authMode === 'in' ? 'up' : 'in'; authMsg = ''; renderFriends(); }
  else if (t.closest('#logoutBtn')) signOutFlow();
  else if (t.closest('#frRefresh')) { friendsErr = ''; loadFriends(); }
  else if (t.closest('#deleteAcc')) {
    if (confirm('Удалить аккаунт, весь сохранённый прогресс и запись в списке друзей? Это нельзя отменить.') && confirm('Точно удалить?')) {
      try { await Cloud.deleteAccount(); resetLocal(); setSync('local'); renderFriends(); toast('Аккаунт удалён'); } catch (err) { toast(err.message); }
    }
  } else { const r = t.closest('[data-fr]'); if (r) { openFriend = openFriend === r.dataset.fr ? null : r.dataset.fr; renderFriends(); } }
});
$('#friendsBox').addEventListener('focusin', e => { if (e.target.matches('input') && mq.matches) setPanel('expanded'); });
Cloud.onChange(u => { if (!u) { setSync('local'); renderFriends(); } });
document.querySelector('.tab[data-tab="friends"]').addEventListener('click', () => { renderFriends(); loadFriends(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !dirty) syncFromCloud(); });
renderFriends();

// ---------- app updates ----------
// A new deploy ships a new sw.js. It installs in the background and waits; "Обновить" activates it and reloads.
let swReg = null, reloading = false; // reloading: set when the user asked for the update
function showUpdate() { $('#updBar').hidden = false; $('#updBtn').textContent = 'Обновить сейчас'; }
function watchWorker(w) { if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); }); }
function applyUpdate() {
  if (swReg && swReg.waiting) { reloading = true; swReg.waiting.postMessage('skipWaiting'); $('#updApply').textContent = 'Обновляю…'; }
  else location.reload();
}
async function checkUpdate(manual) {
  if (!swReg) { if (manual) location.reload(); return; }
  if (swReg.waiting) return manual ? applyUpdate() : showUpdate();
  if (manual) $('#updBtn').textContent = 'Проверяю…';
  try { await swReg.update(); } catch {}
  if (manual && !swReg.installing && !swReg.waiting) { $('#updBtn').textContent = 'Проверить обновления'; toast('У вас последняя версия'); }
}
$('#updApply').onclick = applyUpdate;
$('#updBtn').onclick = () => checkUpdate(true);
fetch('version.json').then(r => r.ok ? r.json() : null).then(v => {
  if (v) $('#verText').textContent = `Версия ${v.v} · ${new Date(v.t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}`;
}).catch(() => {});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
    watchWorker(reg.installing);
    reg.addEventListener('updatefound', () => watchWorker(reg.installing));
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
  setInterval(() => checkUpdate(false), 30 * 60 * 1000);
}
function fitHeader() { document.documentElement.style.setProperty('--hdr', document.querySelector('.top').offsetHeight + 'px'); map.invalidateSize(); }
addEventListener('resize', fitHeader);
if (window.ResizeObserver) new ResizeObserver(fitHeader).observe(document.querySelector('.top'));
if (mq.matches) setPanel(S.panel || 'normal');

function refreshAll() {
  $('#hideFound').checked = S.hideFound; setTiles();
  for (const l of LOC) markers[l.id].setStyle(styleFor(l));
  applyVisibility(); renderStats(); renderPins(); renderTasks();
}

// ---------- boot ----------
fitHeader();
map.setView(ll(512, 512), 1);
Promise.all([loadState(), fetch('data/locations.min.json').then(r => r.json())]).then(([, rows]) => {
  $('#hideFound').checked = S.hideFound; setTiles(); if (mq.matches) setPanel(S.panel || 'normal');
  renderPins(); renderTasks();
  return rows;
}).then(rows => {
  LOC = rows.map(([id, k, x, y, n, t, a, d, s]) => {
    const c = CAT[k] || CAT.other;
    return { id, k: CAT[k] ? k : 'other', x, y, n, t, a, d, s, _s: norm([n, t, a, c.name, d].join(' ')) };
  });
  byId = Object.fromEntries(LOC.map(l => [l.id, l]));
  for (const l of LOC) totals[l.k] = (totals[l.k] || 0) + 1;
  buildMarkers(); renderStats();
  syncFromCloud();
  map.fitBounds(L.latLngBounds(LOC.filter(l => TRACKED.has((CAT[l.k] || CAT.other).group)).map(l => ll(l.x, l.y))), { paddingTopLeft: [20, 20], paddingBottomRight: [20, mq.matches ? $('#panel').offsetHeight + 10 : 20], maxZoom: 2 });
}).catch(() => toast('Не удалось загрузить метки, обновите страницу'));
})();
