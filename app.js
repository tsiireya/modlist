{
const API = 'https://api.modrinth.com/v2';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const CATS = {
  worldgen:    {name:'World & biomes',   c:'#7fc46a'},
  tech:        {name:'Tech & machines',  c:'#e9a15a'},
  magic:       {name:'Magic',            c:'#b293ea'},
  mobs:        {name:'Mobs & creatures', c:'#ec7f86'},
  adventure:   {name:'Adventure',        c:'#e6c76a'},
  building:    {name:'Building & decor', c:'#6cc4cc'},
  food:        {name:'Food & farming',   c:'#b9d97a'},
  performance: {name:'Performance',      c:'#7fb2f0'},
  visuals:     {name:'Visuals',          c:'#ef9cc9'},
  gear:        {name:'Gear & storage',   c:'#e0a8f0'},
  weather:     {name:'Weather & atmosphere', c:'#9cc8ec'},
  sound:       {name:'Sound & music',    c:'#f2b8a0'},
  qol:         {name:'Quality of life',  c:'#c3c0c8'},
  misc:        {name:'Other',            c:'#a8a29a'},
};
const CAT_MAP = [
  ['worldgen','worldgen'],['technology','tech'],['magic','magic'],['mobs','mobs'],
  ['adventure','adventure'],['decoration','building'],['food','food'],
  ['optimization','performance'],['equipment','adventure'],['storage','qol'],
  ['transportation','tech'],['utility','qol'],['management','qol'],
  ['game-mechanics','qol'],['social','qol'],['library','qol'],['cursed','misc'],['minigame','misc'],
];
const LOADERS = {fabric:'Fabric', neoforge:'NeoForge', forge:'Forge', quilt:'Quilt'};
const STATUS = {loved:'Loved', 'want-to-try':'Want to try', played:'Played', broken:'Caused issues'};
const SORTS = {downloads:'Most popular', updated:'Recently updated', added:'Newest added', name:'Name'};

const isRelease = v => /^\d+\.\d+(\.\d+)?$/.test(v);
const vcmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const sortV = arr => [...new Set(arr.filter(isRelease))].sort(vcmp);
const range = vs => !vs.length ? 'no release versions' : vs.length === 1 ? vs[0] : `${vs[0]} – ${vs[vs.length-1]}`;
const ago = d => { if (!d) return ''; const days = Math.floor((Date.now() - d) / 864e5);
  if (days < 1) return 'today'; if (days < 2) return 'yesterday'; if (days < 30) return `${days} days ago`;
  const mo = Math.floor(days/30), yr = Math.floor(days/365);
  if (days < 365) return mo === 1 ? '1 month ago' : `${mo} months ago`; return yr === 1 ? '1 year ago' : `${yr} years ago`; };
const num = n => n >= 1e6 ? (n/1e6).toFixed(1).replace('.0','') + 'M' : n >= 1e3 ? Math.round(n/1e3) + 'k' : String(n || 0);
const hex = n => n == null ? null : '#' + n.toString(16).padStart(6, '0');

let mods = [];
const depNames = {};
const state = {q:'', cat:'', loader:'', status:'', sort:'downloads', pv:'', pl:'', fav:false};
try { Object.assign(state, JSON.parse(localStorage.getItem('modlist-ui') || '{}')); } catch {}
state.sort = 'downloads';   // always open sorted by most popular
state.fav = false;          // and always open showing every mod
state.q = '';
const save = () => { try { localStorage.setItem('modlist-ui', JSON.stringify(state)); } catch {} };

// Favourites: hearts saved in mods.json (fav: true) are the starting point; hearts clicked here are
// remembered in this browser and win over the saved ones. "Copy favourites" turns them into a list to send.
let favLocal = {};
try { favLocal = JSON.parse(localStorage.getItem('modlist-favs') || '{}'); } catch {}
const isFav = m => m.key in favLocal ? favLocal[m.key] : !!m.favBase;
const favCount = () => mods.filter(m => !m.missing && isFav(m)).length;
const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.1 4c2 0 3.6 1.1 4.9 2.9C13.3 5.1 14.9 4 16.9 4c3.5 0 5.7 3.6 4.4 7.1-1.8 4.8-9.3 9.4-9.3 9.4z"/></svg>';
const favBtn = (m, cls) => `<button type="button" class="${cls}" data-fav="${esc(m.key)}" aria-pressed="${isFav(m)}" aria-label="Favourite ${esc(m.title)}" title="Favourite">${heart}${cls === 'favbtn btn alt' ? '<span>Favourite</span>' : ''}</button>`;

function pickCat(cats, type) {
  if (type === 'shader' || type === 'resourcepack') return 'visuals';
  for (const [k, v] of CAT_MAP) if (cats.includes(k)) return v;
  return 'misc';
}

const cfLinks = v => !v ? [] : (Array.isArray(v) ? v : [v]).map(x => typeof x === 'string' ? {url: x} : x);
const galleryOf = e => (e.gallery || []).map(u => ({s: u, full: u, t: ''}));

function fromModrinth(p, e, order) {
  const shots = [...(p.gallery || [])].sort((a, b) => (b.featured - a.featured) || (a.ordering - b.ordering))
    .map(g => ({s: g.url, full: g.raw_url || g.url, t: g.title || ''}));
  if (!shots.length) shots.push(...galleryOf(e));   // no Modrinth screenshots: use pictures we picked by hand
  return {
    key: p.slug, src: 'modrinth', id: p.id, slug: p.slug, title: p.title, summary: e.summary || p.description,
    icon: p.icon_url, logo: e.logo, shots, loaders: p.loaders.filter(l => LOADERS[l]), versions: sortV(p.game_versions),
    cat: e.category || pickCat([...p.categories, ...(p.additional_categories || [])], p.project_type),
    status: e.status, note: e.note, order, url: `https://modrinth.com/${p.project_type}/${p.slug}`, cf: cfLinks(e.curseforge),
    source: p.source_url, wiki: p.wiki_url, downloads: p.downloads, updated: new Date(p.updated),
    side: {client: p.client_side, server: p.server_side}, color: hex(p.color), builds: null, favBase: !!e.fav, anyLoader: !['mod', 'modpack'].includes(p.project_type), kind: {resourcepack: 'Resource pack', shader: 'Shader', datapack: 'Data pack'}[p.project_type], requires: e.requires || [],
  };
}

function fromManual(e, order) {
  const builds = e.builds ? e.builds.map(b => ({loaders: [b.loader], gv: sortV(b.versions), deps: []})) : null;
  const vers = builds ? builds.flatMap(b => b.gv) : e.versions || [];
  return {
    key: e.slug || e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), src: 'manual', slug: e.slug, title: e.title,
    summary: e.summary, icon: e.icon, logo: e.logo, shots: galleryOf(e), cfw: e.cfwidget, mr: e.modrinthPage, mrNote: e.modrinthNote,
    loaders: e.loaders || [...new Set((e.builds || []).map(b => b.loader))], versions: sortV(vers),
    cat: e.category || 'misc', status: e.status, note: e.note, order, url: cfLinks(e.curseforge)[0]?.url || e.url, cf: cfLinks(e.curseforge),
    downloads: e.downloads, updated: e.updated ? new Date(e.updated) : null, checked: e.checked,
    side: e.side ? {client: e.side === 'server' ? 'unsupported' : 'required', server: e.side === 'client' ? 'unsupported' : 'required'} : null,
    color: e.color || null, builds, requires: e.requires || [], conflicts: e.conflicts || [], favBase: !!e.fav,
  };
}

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.json();
}

async function load() {
  let list;
  try { list = (await getJSON('mods.json?' + Date.now())).mods || []; }
  catch (e) { $('#empty').hidden = false; $('#empty').innerHTML = '<h2>Could not load the mod list</h2>'; return; }
  const mr = list.filter(e => e.modrinth);
  const found = {};
  for (let i = 0; i < mr.length; i += 80) {
    try {
      const res = await getJSON(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(mr.slice(i, i + 80).map(e => e.modrinth)))}`);
      for (const p of res) { found[p.slug] = p; found[p.id] = p; }
    } catch (e) { console.warn(e); }
  }
  mods = list.map((e, i) => {
    if (e.modrinth) {
      const p = found[e.modrinth];
      return p ? fromModrinth(p, e, i) : {key: e.modrinth, missing: true, title: e.modrinth, order: i, cat: 'misc', loaders: [], versions: [], shots: []};
    }
    return fromManual(e, i);
  });
  markNews();
  hero();
  setupControls();
  render(false, true);
  openFromHash();
  loadBuilds();
  loadCurseForge();
}

// For mods whose up-to-date home is CurseForge: pull recent files, dates and downloads live,
// layered over the full version history stored in mods.json. Falls back quietly to the stored info.
const CF_LOADERS = {Forge: 'forge', NeoForge: 'neoforge', Fabric: 'fabric', Quilt: 'quilt'};
async function loadCurseForge() {
  const list = mods.filter(m => m.cfw);
  if (!list.length) return;
  await Promise.all(list.map(async m => {
    try {
      const d = await getJSON(`https://api.cfwidget.com/minecraft/mc-mods/${encodeURIComponent(m.cfw)}`);
      const files = [...new Map([...(d.files || []), ...Object.values(d.versions || {}).flat()].map(f => [f.id, f])).values()]
        .sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
      if (!files.length) return;
      const rel = files.map(f => ({num: f.display.replace(/\.jar$/i, '').replace(/^.*?\d+\.\d+(?:\.\d+)?-(?=\d)/, ''), type: f.type, date: new Date(f.uploaded_at),
        loaders: f.versions.map(t => CF_LOADERS[t]).filter(Boolean), gv: f.versions.filter(isRelease), deps: []}));
      m.releases = rel;
      m.builds = [...(m.builds || []), ...rel];
      m.loaders = [...new Set([...m.loaders, ...rel.flatMap(r => r.loaders)])];
      m.versions = sortV([...m.versions, ...rel.flatMap(r => r.gv)]);
      m.updated = rel[0].date;
      m.downloads = d.downloads?.total || m.downloads;
      m.cfLive = true;
    } catch (e) { console.warn(e); }
  }));
  setupControls();
  render(true);
  if ($('#dlg').open) openMod(decodeURIComponent(location.hash.slice(1)));
}

// Flag mods that published an update since this browser last opened the page.
// Flags stick for the rest of this visit (sessionStorage) so a reload doesn't lose them.
function markNews() {
  let seen = {}, news = [];
  try { seen = JSON.parse(localStorage.getItem('modlist-seen') || '{}'); } catch {}
  try { news = JSON.parse(sessionStorage.getItem('modlist-news') || '[]'); } catch {}
  for (const m of mods) {
    if (!m.updated) continue;
    if (news.includes(m.key) || (seen[m.key] && m.updated > new Date(seen[m.key]))) { m.news = true; if (!news.includes(m.key)) news.push(m.key); }
  }
  try {
    localStorage.setItem('modlist-seen', JSON.stringify(Object.fromEntries(mods.filter(m => m.updated).map(m => [m.key, m.updated.toISOString()]))));
    sessionStorage.setItem('modlist-news', JSON.stringify(news));
  } catch {}
}

const fmtDate = d => d ? d.toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'}) : '';
const daysSince = d => d ? (Date.now() - d) / 864e5 : Infinity;

async function loadBuilds() {
  const queue = mods.filter(m => m.src === 'modrinth');
  const work = async () => {
    while (queue.length) {
      const m = queue.shift();
      try {
        const vs = await getJSON(`${API}/project/${m.id}/version?include_changelog=false`);
        m.builds = vs.map(v => ({id: v.id, num: v.version_number, name: v.name, type: v.version_type, date: new Date(v.date_published),
          loaders: v.loaders, gv: v.game_versions.filter(isRelease), allGv: v.game_versions,
          deps: (v.dependencies || []).filter(d => d.project_id).map(d => ({id: d.project_id, type: d.dependency_type}))}));
      } catch (e) { console.warn(e); }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  const ids = new Set();
  for (const m of mods) for (const b of m.builds || []) for (const d of b.deps)
    if (d.type === 'required' || d.type === 'incompatible') ids.add(d.id);
  const arr = [...ids];
  for (let i = 0; i < arr.length; i += 80) {
    try {
      const res = await getJSON(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(arr.slice(i, i + 80)))}`);
      for (const p of res) depNames[p.id] = {title: p.title, slug: p.slug, type: p.project_type};
    } catch (e) { console.warn(e); }
  }
  setupPlanner();
  render(true);
  if ($('#dlg').open) openMod(decodeURIComponent(location.hash.slice(1)));
}

/* ---------- hero ---------- */
// Banner video: fades in once it's actually playing, stays a still picture for reduced motion,
// and pauses while scrolled out of sight to save battery.
function hero() {
  const v = $('#heroVid');
  if (!v) return;
  if (calm.matches) { v.removeAttribute('autoplay'); v.pause(); v.classList.add('on'); return; }
  const show = () => v.classList.add('on');
  if (!v.paused && v.readyState > 2) show();
  v.addEventListener('playing', show, {once: true});
  v.play()?.catch?.(() => {});
  if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => {
    if (en.isIntersecting) v.play()?.catch?.(() => {}); else v.pause();
  }).observe(v);
}

/* ---------- planner logic ---------- */
const loaderOk = (have, l) => have.includes(l) || (l === 'quilt' && have.includes('fabric'));
const buildFor = (m, v, l) => !m.builds ? null : m.builds.find(b => (!l || m.anyLoader || loaderOk(b.loaders, l)) && (!v || b.gv.includes(v))) || null;

function fit(m, v, l) {
  if (m.missing) return {ok: false, why: ['Could not find this mod on Modrinth']};
  if (!v && !l) return {ok: true, why: []};
  const why = [];
  const hasL = !l || m.anyLoader || loaderOk(m.loaders, l), hasV = !v || m.versions.includes(v);
  if (!hasL) why.push(`No ${LOADERS[l]} version` + (l === 'neoforge' && m.loaders.includes('fabric') ? ' (might work through Sinytra Connector)' : ''));
  if (!hasV) why.push(`Not on ${v}, has ${range(m.versions)}`);
  if (hasL && hasV && v && l && m.builds && !buildFor(m, v, l)) why.push(`No ${LOADERS[l]} build for ${v}`);
  const via = !why.length && l === 'quilt' && !m.loaders.includes('quilt') ? 'Runs through Quilt\'s Fabric support' : '';
  return {ok: !why.length, why, via};
}

function packInfo(m, v, l, others) {
  const b = buildFor(m, v, l) || (m.builds ? m.builds[0] : null);
  const needs = [], clashes = [];
  if (b) for (const d of b.deps) {
    const n = depNames[d.id];
    if (d.type === 'required' && n) needs.push({...n, have: others.has(d.id)});
    if (d.type === 'incompatible' && others.has(d.id)) clashes.push(others.get(d.id).title);
  }
  for (const r of m.requires || []) needs.push(typeof r === 'string' ? {title: r} : {type: 'mod', ...r});
  if (m.src === 'manual') for (const c of m.conflicts) clashes.push(c);
  return {needs, clashes};
}

const allVersions = () => sortV(mods.flatMap(m => m.versions)).reverse();
const planOn = () => !!(state.pv || state.pl);
const planLabel = () => [state.pv, LOADERS[state.pl]].filter(Boolean).join(' ');

function bestCombos() {
  const scores = [];
  for (const v of allVersions()) for (const l of Object.keys(LOADERS)) {
    const n = mods.filter(m => fit(m, v, l).ok).length;
    if (n) scores.push({v, l, n});
  }
  scores.sort((a, b) => b.n - a.n || vcmp(b.v, a.v));
  return scores.slice(0, 4);
}

// Plain-text list of the planned pack, plus any extra mods they still need.
function packText() {
  const fits = mods.filter(m => !m.missing && fit(m, state.pv, state.pl).ok);
  const ids = new Map(fits.filter(m => m.id).map(m => [m.id, m]));
  const extra = new Map();
  for (const m of fits) for (const n of packInfo(m, state.pv, state.pl, ids).needs) if (!n.have) { const k = (n.slug || n.title).toLowerCase(); if (!extra.has(k)) extra.set(k, [n.title, n.url ? n.url : n.slug ? `https://modrinth.com/${n.type || 'mod'}/${n.slug}` : '']); }
  return [`Minecraft ${planLabel()} pack (${fits.length} mods)`, '', ...fits.map(m => `- ${isFav(m) ? '♥ ' : ''}${m.title}: ${m.url}`),
    ...(extra.size ? ['', 'Also needed:', ...[...extra.values()].map(([t, u]) => `- ${t}${u ? ': ' + u : ''}`)] : [])].join('\n');
}

function setupPlanner() {
  $('#pv').innerHTML = '<option value="">Any</option>' + allVersions().map(v => `<option>${esc(v)}</option>`).join('');
  $('#pv').value = state.pv; $('#pl').value = state.pl;
  const best = bestCombos();
  $('#best').innerHTML = mods.length > 1 && best.length
    ? '<span>Fits the most:</span>' + best.map(b => `<button type="button" class="chip" data-v="${esc(b.v)}" data-l="${b.l}">${esc(b.v)} ${LOADERS[b.l]} <small>${b.n}/${mods.length}</small></button>`).join('')
    : '';
}

/* ---------- controls ---------- */
function setupControls() {
  const count = f => mods.filter(f).length;
  const chip = (attr, val, label, on, dot, n) =>
    `<button class="chip" data-${attr}="${esc(val)}" aria-pressed="${on}">${dot ? `<i style="background:${dot}"></i>` : ''}${esc(label)}${n != null ? ` <small>${n}</small>` : ''}</button>`;
  $('#cats').innerHTML = chip('cat', '', 'All', !state.cat, '', mods.length) +
    Object.entries(CATS).filter(([k]) => count(m => m.cat === k)).map(([k, c]) => chip('cat', k, c.name, state.cat === k, c.c, count(m => m.cat === k))).join('');
  $('#lds').innerHTML = chip('loader', '', 'All', !state.loader) +
    Object.entries(LOADERS).filter(([k]) => count(m => m.loaders.includes(k))).map(([k, n]) => chip('loader', k, n, state.loader === k, `var(--${k})`, count(m => m.loaders.includes(k)))).join('');
  const st = Object.entries(STATUS).filter(([k]) => count(m => m.status === k));
  $('#stGrp').hidden = !st.length;
  $('#sts').innerHTML = chip('status', '', 'All', !state.status) + st.map(([k, n]) => chip('status', k, n, state.status === k, '', count(m => m.status === k))).join('');
  $('#sorts').innerHTML = Object.entries(SORTS).map(([k, n]) => chip('sort', k, n, state.sort === k)).join('');
  setupPlanner();
}

function activePills() {
  const out = [];
  if (state.cat) out.push(`<button type="button" data-clear="cat">${esc(CATS[state.cat]?.name)}</button>`);
  if (state.loader) out.push(`<button type="button" data-clear="loader">${LOADERS[state.loader]}</button>`);
  if (state.status) out.push(`<button type="button" data-clear="status">${esc(STATUS[state.status])}</button>`);
  if (state.fav) out.push(`<button type="button" data-clear="fav">Favourites only</button>`, `<button type="button" class="fcopy" id="fcopy">Copy favourites list</button>`);
  if (planOn()) {
    const n = mods.filter(m => fit(m, state.pv, state.pl).ok).length;
    out.push(`<button type="button" data-clear="plan">Pack: ${esc(planLabel())} · <b>${n} of ${mods.length} fit</b></button>`);
  }
  $('#active').innerHTML = out.join('');
  $('#tFilter').classList.toggle('on', !!(state.cat || state.loader || state.status));
  $('#tPlan').classList.toggle('on', planOn());
  favBar();
  $('#pcopy').hidden = !planOn();
}

/* ---------- render ---------- */
function shotsHTML(m, big) {
  const shots = big ? m.shots : m.shots.slice(0, 8);
  const items = shots.length
    // Small preview shows instantly underneath; the full-resolution original fades in over it when needed.
    ? shots.map((s, i) => `<div class="sl" style="background-image:url(&quot;${esc(s.s)}&quot;)"><img data-hi="${esc(s.full)}" alt="${esc(s.t || m.title + ' screenshot ' + (i + 1))}" decoding="async"></div>`).join('')
    : `<div class="noshot">${m.icon ? `<img src="${esc(m.icon)}" alt="">` : ''}</div>`;
  const multi = shots.length > 1;
  return `<div class="strip" tabindex="${multi ? 0 : -1}" aria-label="${esc(m.title)} pictures">${items}</div>
    ${multi ? `<button class="arrow l" type="button" aria-label="Previous picture"><svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5"/></svg></button><button class="arrow r" type="button" aria-label="Next picture"><svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button>` : ''}
    ${multi && !big ? `<div class="dots">${shots.map((_, i) => `<span class="${i ? '' : 'on'}"></span>`).join('')}</div>` : ''}`;
}

// A mod's name: its logo artwork if it has one (falls back to text if the image fails), else icon + name.
const nameHTML = (m, tag) => m.logo
  ? `<img class="logo" src="${esc(m.logo)}" alt="${esc(m.title)}" data-title="${esc(m.title)}" data-tag="${tag}">`
  : `<span class="titlebar">${m.icon ? `<img class="ico" src="${esc(m.icon)}" alt="" loading="lazy">` : ''}<${tag}>${esc(m.title)}</${tag}></span>`;
// Squarish logos (badge-style art) get more height so they read as well as wide wordmarks.
document.addEventListener('load', e => {
  const img = e.target;
  if (img.classList?.contains('logo') && img.naturalWidth / img.naturalHeight < 1.6) img.classList.add('sq');
}, true);
document.addEventListener('error', e => {
  const img = e.target;
  if (img.classList?.contains('logo')) {
    const h = document.createElement(img.dataset.tag || 'h3');
    h.textContent = img.dataset.title;
    img.replaceWith(h);
  }
}, true);

const loaderLine = ls => `<span class="lds">${ls.map(l => `<span style="--lc:var(--${l})">${LOADERS[l]}</span>`).join('')}</span>`;

// "Updated 3 days ago", with a soft dot when recent and a muted tone when it's been quiet for a year+.
const updLine = m => {
  if (!m.updated) return m.checked ? `<span>Checked ${esc(m.checked)}</span>` : '';
  const d = daysSince(m.updated);
  return `<span class="upd ${d < 14 ? 'recent' : d > 365 ? 'stale' : ''}" title="${esc(fmtDate(m.updated))}">Updated ${esc(ago(m.updated))}</span>`;
};

function cardHTML(m, others) {
  if (m.missing) return `<article class="card miss"><div><h3 style="font-size:24px">${esc(m.title)}</h3><p class="why">Couldn't find this on Modrinth. The link may have changed.</p></div></article>`;
  const on = planOn();
  const f = on ? fit(m, state.pv, state.pl) : {ok: true, why: []};
  let extra = '';
  if (on && !f.ok) extra = `<p class="why">${esc(f.why.join(' · '))}</p>`;
  if (on && f.ok) {
    const {needs, clashes} = packInfo(m, state.pv, state.pl, others);
    const miss = needs.filter(n => !n.have);
    if (f.via) extra += `<p class="ok">${esc(f.via)}</p>`;
    if (miss.length) extra += `<p class="ok">Also needs ${esc(miss.map(n => n.title).join(', '))}</p>`;
    if (clashes.length) extra += `<p class="why">Clashes with ${esc(clashes.join(', '))}</p>`;
  }
  const c = CATS[m.cat];
  return `<article class="card ${on && !f.ok ? 'off' : ''}" data-key="${esc(m.key)}" style="--c:${esc(m.color || c.c)};view-transition-name:c-${esc(m.key.replace(/[^a-z0-9-]/gi, ''))}">
    ${shotsHTML(m, false)}
    ${m.status ? `<span class="tag">${esc(STATUS[m.status] || m.status)}</span>` : ''}
    ${favBtn(m, 'fav')}
    <div class="scrim"></div>
    <div class="info">
      <span class="kick"><i style="background:${c.c}"></i>${esc(c.name)}${m.news ? '<b class="newup">New update</b>' : ''}</span>
      <div class="name" data-open>${nameHTML(m, 'h3')}</div>
      <p class="sum">${esc(m.summary)}</p>
      ${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}
      ${extra}
      <div class="meta">${m.anyLoader ? `<span>${esc(m.kind || 'Pack')}</span>` : loaderLine(m.loaders)}<span>${esc(range(m.versions))}</span>${updLine(m)}</div>
    </div>
  </article>`;
}

function visible() {
  const q = state.q.trim().toLowerCase();
  const list = mods.filter(m =>
    (!state.cat || m.cat === state.cat) &&
    (!state.loader || m.loaders.includes(state.loader)) &&
    (!state.status || m.status === state.status) &&
    (!state.fav || isFav(m)) &&
    (!q || (m.title + ' ' + (m.summary || '') + ' ' + (m.note || '')).toLowerCase().includes(q)));
  list.sort({
    added: (a, b) => b.order - a.order,
    name: (a, b) => a.title.localeCompare(b.title),
    updated: (a, b) => (b.updated || 0) - (a.updated || 0),
    // Mods with a proper logo lead (it looks nicer on landing), then most downloaded first.
    downloads: (a, b) => (!!b.logo - !!a.logo) || (b.downloads || 0) - (a.downloads || 0),
  }[state.sort] || (() => 0));
  if (planOn()) return [...list.filter(m => fit(m, state.pv, state.pl).ok), ...list.filter(m => !fit(m, state.pv, state.pl).ok)];
  return list;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Re-render with a smooth morph between layouts where the browser supports it.
const smooth = fn => {
  if (!document.startViewTransition || calm.matches) return fn();
  const t = document.startViewTransition(fn);
  // A newer change can cut an animation short; that's expected, so don't report it as an error.
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch?.(() => {});
};

// Cards drift up into place as they scroll into view, one after another.
const revealer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  let k = 0;
  for (const en of entries) if (en.isIntersecting) {
    const el = en.target;
    revealer.unobserve(el);
    setTimeout(() => el.classList.remove('pre'), 90 * k++);
  }
}, {rootMargin: '0px 0px -8% 0px'}) : null;

function render(keepScroll, first) {
  const others = new Map();
  for (const m of mods) if (m.id && (!planOn() || fit(m, state.pv, state.pl).ok)) others.set(m.id, m);
  const list = visible();
  const pending = new Set([...document.querySelectorAll('#wall .card.pre')].map(c => { revealer?.unobserve(c); return c.dataset.key; }));
  const pos = {};
  if (keepScroll) for (const s of document.querySelectorAll('#wall .strip')) pos[s.closest('[data-key]')?.dataset.key] = s.scrollLeft;
  $('#wall').innerHTML = list.map(m => cardHTML(m, others)).join('');
  if (keepScroll) for (const s of document.querySelectorAll('#wall .strip')) { const p = pos[s.closest('[data-key]').dataset.key]; if (p) s.scrollTo({left: p, behavior: 'instant'}); }
  const empty = $('#empty');
  empty.hidden = !!list.length;
  empty.innerHTML = !mods.length ? '<h2>Nothing here yet</h2><p>Mods are on their way.</p>' : '<h2>No mods match</h2><p>Try a different search or filter.</p>';
  activePills();
  wireStrips($('#wall'));
  if (revealer && !calm.matches) for (const c of document.querySelectorAll('#wall .card'))
    if (first || pending.has(c.dataset.key)) { c.classList.add('pre'); revealer.observe(c); }
}

// Load the sharp original for picture i (and its neighbours) only when it's about to be seen.
function hydrate(strip, i) {
  for (const j of [i, i + 1, i - 1]) {
    const img = strip.children[j]?.querySelector('img[data-hi]');
    if (!img || img.getAttribute('src')) continue;
    img.onload = () => img.classList.add('ok');
    img.src = img.dataset.hi;
  }
}
const hiObs = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const en of entries) if (en.isIntersecting) { hiObs.unobserve(en.target); hydrate(en.target, 0); }
}, {rootMargin: '200px'}) : null;

function wireStrips(root) {
  for (const strip of root.querySelectorAll('.strip')) {
    const box = strip.parentElement;
    const dots = box.querySelectorAll(':scope > .dots span');
    const thumbs = box.closest('dialog') ? box.closest('dialog').querySelectorAll('.thumbs button') : [];
    const slides = strip.children, n = slides.length;
    const at = i => slides[i] ? slides[i].offsetLeft : 0;
    const nearest = () => Math.max(0, Math.min(n - 1, Math.round(strip.scrollLeft / (strip.clientWidth || 1))));
    const mark = i => {
      dots.forEach((d, j) => d.classList.toggle('on', i === j));
      thumbs.forEach((t, j) => t.classList.toggle('on', i === j));
      hydrate(strip, i);
    };
    if (box.closest('dialog') || !hiObs) hydrate(strip, 0); else hiObs.observe(strip);
    // Arrows glide the strip with our own eased animation and always land exactly on a whole picture.
    // Native snapping is paused while we move it, so the two can never fight and leave it half-way.
    let cur = 0, moving = false, raf = 0, settle;
    const glide = target => {
      cancelAnimationFrame(raf);
      moving = true;
      strip.style.scrollSnapType = 'none';
      const from = strip.scrollLeft, dist = target - from, t0 = performance.now();
      const dur = calm.matches ? 0 : Math.min(720, 380 + Math.abs(dist) * 0.25);
      const step = t => {
        const p = dur ? Math.min(1, (t - t0) / dur) : 1;
        const e = 1 - Math.pow(1 - p, 4);
        strip.scrollLeft = from + dist * e;
        if (p < 1) { raf = requestAnimationFrame(step); return; }
        strip.scrollLeft = target;
        moving = false;
        strip.style.scrollSnapType = '';
      };
      raf = requestAnimationFrame(step);
    };
    const to = i => { cur = (i + n) % n; mark(cur); glide(at(cur)); };
    // After a swipe or trackpad scroll comes to rest, make sure it sits exactly on a picture.
    const rest = () => {
      if (moving) return;
      const i = nearest();
      cur = i; mark(i);
      if (Math.abs(strip.scrollLeft - at(i)) > 1) glide(at(i));
    };
    const go = d => to((moving ? cur : nearest()) + d);
    strip._to = to;
    box.querySelector(':scope > .arrow.l')?.addEventListener('click', e => { e.stopPropagation(); go(-1); });
    box.querySelector(':scope > .arrow.r')?.addEventListener('click', e => { e.stopPropagation(); go(1); });
    strip.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
    strip.addEventListener('scroll', () => {
      if (moving) return;
      mark(nearest());
      clearTimeout(settle);
      settle = setTimeout(rest, 180);
    }, {passive: true});
  }
}

/* ---------- detail ---------- */
function sideText(s) {
  if (!s) return '';
  const c = s.client !== 'unsupported', v = s.server !== 'unsupported';
  if (c && v) return s.server === 'optional' ? 'Client, optional on server' : s.client === 'optional' ? 'Server, optional on client' : 'Client and server';
  return c ? 'Client only' : v ? 'Server only' : '';
}

function perLoader(m) {
  const out = {};
  if (m.builds) {
    for (const b of m.builds) for (const l of b.loaders) {
      if (!LOADERS[l]) continue;
      out[l] ||= new Set();
      for (const v of b.gv) out[l].add(v);
    }
  } else for (const l of m.loaders) out[l] = new Set(m.versions);
  return Object.entries(out).map(([l, s]) => [l, sortV([...s])]);
}

function openMod(key) {
  const m = mods.find(x => x.key === key);
  if (!m || m.missing) return;
  const others = new Map(mods.filter(x => x.id && x !== m).map(x => [x.id, x]));
  const {needs} = packInfo(m, state.pv, state.pl, others);
  const clash = new Set();
  if (m.builds) for (const b of m.builds.slice(0, 8)) for (const d of b.deps) if (d.type === 'incompatible' && depNames[d.id]) clash.add(depNames[d.id].title);
  if (m.src === 'manual') m.conflicts.forEach(c => clash.add(c));
  const ready = m.builds || m.src === 'manual';
  const f = planOn() ? fit(m, state.pv, state.pl) : null;
  const depLink = n => n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : n.slug ? `<a href="https://modrinth.com/${esc(n.type || 'mod')}/${esc(n.slug)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title);
  const c = CATS[m.cat];
  $('#dlgBody').innerHTML = `
    <div class="big">
      ${shotsHTML(m, true)}
      <div class="scrim"></div>
      <div class="title"><span class="kick"><i style="background:${c.c}"></i>${esc(c.name)}</span>${nameHTML(m, 'h2')}<p>${esc(m.summary)}</p></div>
      <button class="close" type="button" aria-label="Close"><svg viewBox="0 0 16 16"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
    </div>
    ${m.shots.length > 1 ? `<div class="thumbs">${m.shots.map((s, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}" aria-label="Picture ${i + 1}"><img src="${esc(s.s)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    <div class="dinfo">
      ${f ? `<p class="${f.ok ? 'ok' : 'why'}" style="font-size:15px">${f.ok ? `Fits your ${esc(planLabel())} pack` : esc(f.why.join(' · '))}</p>` : ''}
      ${m.note ? `<p class="note" style="font-size:15px">${esc(m.note)}</p>` : ''}
      <div class="cols">
        <div class="box"><h4>Loaders and versions</h4>
          ${perLoader(m).map(([l, vs]) => `<div class="lrow">${loaderLine([l])} <span class="vers">${vs.slice().reverse().map(v => `<span>${esc(v)}</span>`).join('')}</span></div>`).join('') || (m.anyLoader ? `<p>${esc(m.kind || 'Pack')} for any loader</p><div class="lrow"><span class="vers">${m.versions.slice().reverse().map(v => `<span>${esc(v)}</span>`).join('')}</span></div>` : '<p>No release versions listed</p>')}
        </div>
        <div class="box"><h4>About</h4>
          <ul>
            ${sideText(m.side) ? `<li>${esc(sideText(m.side))}</li>` : ''}
            ${m.downloads ? `<li>${num(m.downloads)} downloads</li>` : ''}
            ${m.updated ? `<li>Updated ${esc(ago(m.updated))}</li>` : ''}
            ${m.checked ? `<li>Info checked ${esc(m.checked)}</li>` : ''}
            ${m.status ? `<li>${esc(STATUS[m.status] || m.status)}</li>` : ''}
          </ul>
        </div>
        <div class="box"><h4>Needs${f && f.ok ? ` on ${esc(planLabel())}` : ''}</h4>
          ${needs.length ? `<ul>${needs.map(n => `<li>${depLink(n)}</li>`).join('')}</ul>` : `<p>${ready ? 'Nothing else' : 'Checking…'}</p>`}
          <h4 style="margin-top:20px">Doesn't work with</h4>
          ${clash.size ? `<ul>${[...clash].map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${ready ? 'Nothing listed by the author' : 'Checking…'}</p>`}
        </div>
      </div>
      ${updatesHTML(m)}
      <div class="links">
        ${favBtn(m, 'favbtn btn alt')}
        ${m.src === 'modrinth' ? `<a class="btn" href="${esc(m.url)}" target="_blank" rel="noopener">Open on Modrinth</a>` : ''}
        ${m.cf.map((c, i) => `<a class="btn ${m.src === 'modrinth' || i ? 'alt' : ''}" href="${esc(c.url)}" target="_blank" rel="noopener">Open on CurseForge${c.label ? ` (${esc(c.label)})` : ''}</a>`).join('')}
        ${m.mr ? `<a class="btn alt" href="${esc(m.mr)}" target="_blank" rel="noopener">Modrinth${m.mrNote ? ` (${esc(m.mrNote)})` : ''}</a>` : ''}
        ${m.source ? `<a class="btn alt" href="${esc(m.source)}" target="_blank" rel="noopener">Source</a>` : ''}
        ${m.wiki ? `<a class="btn alt" href="${esc(m.wiki)}" target="_blank" rel="noopener">Wiki</a>` : ''}
        <button class="btn alt" type="button" id="copyLink">Copy link</button>
      </div>
      <div class="stepper">
        <button type="button" class="step" data-step="-1"><svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5"/></svg>Previous mod</button>
        <button type="button" class="step" data-step="1">Next mod<svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button>
      </div>
    </div>`;
  const dlg = $('#dlg');
  wireStrips(dlg);
  dlg.querySelector('.close').addEventListener('click', closeDlg);
  $('#copyLink').addEventListener('click', e => copy(location.href.split('#')[0] + '#' + key, e.currentTarget, 'Link copied'));
  dlg.querySelectorAll('.step').forEach(b => b.addEventListener('click', () => stepMod(+b.dataset.step)));
  loadChangelog(m);
  dlg.querySelectorAll('.thumbs button').forEach(t => t.addEventListener('click', () => {
    dlg.querySelector('.strip')._to(+t.dataset.i);
  }));
  if (!dlg.open) {
    dlg.showModal();
    dlg.querySelector('.dlg-in').scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('in')));
  }
  if (location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
}

// Release history and the latest changelog, newest first.
function updatesHTML(m) {
  if (m.src !== 'modrinth' && !m.cfLive) return m.checked ? `<div class="box"><h4>Updates</h4><p>Info last checked by hand on ${esc(m.checked)}. Open the mod page for the newest version.</p></div>` : '';
  if (!m.builds) return `<div class="box"><h4>Updates</h4><p>Checking…</p></div>`;
  // One row per version number, even when it was published separately for each loader.
  const groups = [];
  for (const b of (m.releases || m.builds)) {
    const g = groups.find(x => x.num === b.num);
    if (g) { g.loaders = [...new Set([...g.loaders, ...b.loaders])]; g.gv = [...g.gv, ...b.gv]; }
    else groups.push({...b, loaders: [...b.loaders], gv: [...b.gv]});
  }
  const rel = groups.slice(0, 6);
  const latest = (m.releases || m.builds)[0];
  const d = daysSince(m.updated);
  const pulse = d < 14 ? 'Recently updated' : d > 365 ? 'No updates in over a year, so it may be finished or paused' : 'Actively maintained';
  return `<div class="box updates"><h4>Updates</h4>
    <p class="latest">${latest ? `Latest version <b>${esc(latest.num)}</b>, published ${esc(fmtDate(latest.date))} (${esc(ago(latest.date))})` : 'No versions published yet'}</p>
    <p class="pulse ${d < 14 ? 'recent' : d > 365 ? 'stale' : ''}">${esc(pulse)}</p>
    <ol class="rel">${rel.map(b => `<li>
      <span class="rd">${esc(fmtDate(b.date))}</span>
      <span class="rn">${esc(b.num)}${b.type !== 'release' ? ` <em class="rt">${esc(b.type)}</em>` : ''}</span>
      <span class="rm">${loaderLine(b.loaders.filter(l => LOADERS[l]))} <span>${esc(range(sortV(b.gv)))}</span></span>
    </li>`).join('')}</ol>
    ${m.cfLive ? `<p class="pulse">Live from CurseForge. Changelogs are on its <a href="${esc(m.url)}/files" target="_blank" rel="noopener">files page</a>.</p>` : `<div class="clog-wrap"><h4>What's new in ${esc(latest ? latest.num : '')}</h4><div class="clog" id="clog"><p>Loading changelog…</p></div>
    <button type="button" class="link more" id="clogMore" hidden>Show full changelog</button></div>`}
  </div>`;
}

// Tiny, safe markdown: everything is escaped first; only headings, bullets, bold and links become formatting.
function mdLite(md) {
  const inline = t => esc(t.replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, a, u) => `<a href="${u}" target="_blank" rel="noopener">${a}</a>`).replace(/`([^`]+)`/g, '<code>$1</code>');
  let out = '', list = false;
  for (const raw of String(md || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const li = line.match(/^[-*+]\s+(.*)/);
    if (li) { if (!list) { out += '<ul>'; list = true; } out += `<li>${inline(li[1])}</li>`; continue; }
    if (list) { out += '</ul>'; list = false; }
    if (!line) continue;
    const h = line.match(/^#{1,6}\s+(.*)/);
    out += h ? `<h5>${inline(h[1])}</h5>` : `<p>${inline(line)}</p>`;
  }
  if (list) out += '</ul>';
  return out || '<p>No changelog written for this version.</p>';
}

const clogCache = {};
async function loadChangelog(m) {
  const box = $('#clog'), more = $('#clogMore');
  if (!box || !m.builds || !m.builds[0] || !m.builds[0].id) return;
  const id = m.builds[0].id;
  try {
    clogCache[id] ??= (await getJSON(`${API}/version/${id}`)).changelog || '';
    if (!$('#clog') || $('#clog') !== box) return;
    box.innerHTML = mdLite(clogCache[id]);
    if (box.scrollHeight > box.clientHeight + 8) {
      more.hidden = false;
      more.addEventListener('click', () => { box.classList.toggle('full'); more.textContent = box.classList.contains('full') ? 'Show less' : 'Show full changelog'; });
    }
  } catch { box.innerHTML = '<p>Couldn\'t load the changelog right now.</p>'; }
}

// Step to the previous/next mod in the order the wall currently shows.
function stepMod(d) {
  const order = visible().filter(m => !m.missing);
  const cur = decodeURIComponent(location.hash.slice(1));
  const i = order.findIndex(m => m.key === cur);
  if (i < 0 || order.length < 2) return;
  const next = order[(i + d + order.length) % order.length];
  const inner = $('#dlg .dlg-in');
  inner.classList.add('swap');
  setTimeout(() => { openMod(next.key); inner.scrollTop = 0; inner.classList.remove('swap'); }, calm.matches ? 0 : 220);
}

// Copy text with a short confirmation on the button; falls back to selecting the text if blocked.
async function copy(text, btn, done) {
  const old = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = done; }
  catch { try { prompt('Copy this:', text); } catch {} }
  setTimeout(() => { btn.textContent = old; }, 1600);
}

function openFromHash() { const k = decodeURIComponent(location.hash.slice(1)); if (k) openMod(k); }

/* ---------- events ---------- */
const dlg = $('#dlg');
function closeDlg() {
  if (!dlg.open) return;
  dlg.classList.remove('in');
  setTimeout(() => dlg.close(), calm.matches ? 0 : 420);
}
dlg.addEventListener('cancel', e => { e.preventDefault(); closeDlg(); });
dlg.addEventListener('close', () => { dlg.classList.remove('in'); history.replaceState(null, '', location.pathname + location.search); });
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });
window.addEventListener('hashchange', openFromHash);

$('#wall').addEventListener('click', e => {
  if (e.target.closest('.arrow')) return;
  const card = e.target.closest('[data-key]');
  if (card && (e.target.closest('.strip') || e.target.closest('[data-open]'))) openMod(card.dataset.key);
});

const PANELS = [['#tFilter', '#pFilter'], ['#tPlan', '#pPlan']];
const closePanels = () => { for (const [t, p] of PANELS) { $(t).setAttribute('aria-expanded', 'false'); $(p).classList.remove('open'); $(p).inert = true; } };
for (const [t, p] of PANELS) $(t).addEventListener('click', () => {
  const open = $(t).getAttribute('aria-expanded') !== 'true';
  closePanels();
  $(t).setAttribute('aria-expanded', String(open)); $(p).classList.toggle('open', open); $(p).inert = !open;
});
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if (e.key === 'Escape' && !dlg.open) { closePanels(); if (document.activeElement === $('#q')) $('#q').blur(); }
  if (e.key === '/' && !typing && !dlg.open) { e.preventDefault(); $('#bar').scrollIntoView({block: 'start'}); $('#q').focus(); }
  if (dlg.open && !typing) {
    if (e.key === '[' || e.key === ',') stepMod(-1);
    if (e.key === ']' || e.key === '.') stepMod(1);
    const strip = dlg.querySelector('.big .strip');
    if (strip && document.activeElement !== strip && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault(); strip.dispatchEvent(new KeyboardEvent('keydown', {key: e.key}));
    }
  }
});
document.addEventListener('click', e => { if (!e.target.closest('#bar')) closePanels(); });

const update = fn => { fn(); save(); smooth(() => { setupControls(); render(); }); };
$('#pFilter').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  update(() => { for (const k of ['cat', 'loader', 'status', 'sort']) if (k in b.dataset) state[k] = b.dataset[k]; });
});
$('#active').addEventListener('click', e => {
  if (e.target.closest('#fcopy')) return copy(favText(), e.target.closest('#fcopy'), 'Copied. Paste it to Claude');
  const b = e.target.closest('[data-clear]'); if (!b) return;
  update(() => { if (b.dataset.clear === 'plan') state.pv = state.pl = ''; else if (b.dataset.clear === 'fav') state.fav = false; else state[b.dataset.clear] = ''; });
});

/* ---------- favourites ---------- */
function favBar() {
  const n = favCount(), t = $('#tFav');
  t.classList.toggle('on', state.fav); t.setAttribute('aria-pressed', String(state.fav));
  t.querySelector('small').textContent = n || '';
}
function favText() {
  const list = mods.filter(m => !m.missing && isFav(m)).sort((a, b) => a.title.localeCompare(b.title));
  return [`My favourite mods (${list.length}):`, ...list.map(m => `- ${m.title} [${m.key}]`)].join('\n');
}
$('#tFav').addEventListener('click', () => update(() => { state.fav = !state.fav; }));
// Capture phase so a heart click never also opens the mod or moves its pictures.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fav]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const m = mods.find(x => x.key === b.dataset.fav); if (!m) return;
  const on = !isFav(m);
  if (on === !!m.favBase) delete favLocal[m.key]; else favLocal[m.key] = on;
  try { localStorage.setItem('modlist-favs', JSON.stringify(favLocal)); } catch {}
  for (const x of document.querySelectorAll(`[data-fav="${CSS.escape(m.key)}"]`)) {
    x.setAttribute('aria-pressed', String(on));
    if (on && !calm.matches) { x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop'); }
  }
  favBar();
  if (state.fav && !on) smooth(() => render(true));
}, true);
let qt;
$('#q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value; smooth(() => render()); }, 160); });
$('#pv').addEventListener('change', e => update(() => { state.pv = e.target.value; }));
$('#pl').addEventListener('change', e => update(() => { state.pl = e.target.value; }));
$('#pcopy').addEventListener('click', e => copy(packText(), e.currentTarget, 'Copied'));
$('#pclear').addEventListener('click', () => update(() => { state.pv = state.pl = ''; }));
$('#best').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; update(() => { state.pv = b.dataset.v; state.pl = b.dataset.l; }); });

load();
}
