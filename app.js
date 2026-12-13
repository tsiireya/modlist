{
const API = 'https://api.modrinth.com/v2';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const CATS = {
  worldgen:    {name:'World & biomes',   c:'#6fbf3f'},
  tech:        {name:'Tech & machines',  c:'#f0a040'},
  magic:       {name:'Magic',            c:'#b58cf0'},
  mobs:        {name:'Mobs & creatures', c:'#f06a7a'},
  adventure:   {name:'Adventure',        c:'#f2cf4a'},
  building:    {name:'Building & decor', c:'#4cc3d0'},
  food:        {name:'Food & farming',   c:'#b6e05a'},
  performance: {name:'Performance',      c:'#6fb0ff'},
  visuals:     {name:'Visuals',          c:'#ff8fc8'},
  qol:         {name:'Quality of life',  c:'#c3cbd3'},
  misc:        {name:'Other',            c:'#a8a29a'},
};
// Modrinth category -> our category, first match wins
const CAT_MAP = [
  ['worldgen','worldgen'],['technology','tech'],['magic','magic'],['mobs','mobs'],
  ['adventure','adventure'],['decoration','building'],['food','food'],
  ['optimization','performance'],['equipment','adventure'],['storage','qol'],
  ['transportation','tech'],['utility','qol'],['management','qol'],
  ['game-mechanics','qol'],['social','qol'],['library','qol'],['cursed','misc'],['minigame','misc'],
];
const LOADERS = {fabric:'Fabric', neoforge:'NeoForge', forge:'Forge', quilt:'Quilt'};
const STATUS = {loved:'❤ Loved', 'want-to-try':'Want to try', played:'Played', broken:'Caused issues'};

const isRelease = v => /^\d+\.\d+(\.\d+)?$/.test(v);
const vcmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const sortV = arr => [...new Set(arr.filter(isRelease))].sort(vcmp);
const range = vs => !vs.length ? 'no release versions' : vs.length === 1 ? vs[0] : `${vs[0]} – ${vs[vs.length-1]}`;
const ago = d => { if (!d) return ''; const days = Math.floor((Date.now() - d) / 864e5);
  if (days < 1) return 'today'; if (days < 2) return 'yesterday'; if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.floor(days/30)} mo ago`; return `${Math.floor(days/365)} yr ago`; };
const num = n => n >= 1e6 ? (n/1e6).toFixed(1).replace('.0','') + 'M' : n >= 1e3 ? Math.round(n/1e3) + 'k' : String(n || 0);
const hex = n => n == null ? null : '#' + n.toString(16).padStart(6, '0');

let mods = [];
const depNames = {};            // project_id -> {title, slug}
const state = {q:'', cat:'', loader:'', status:'', sort:'added', pv:'', pl:''};
try { Object.assign(state, JSON.parse(localStorage.getItem('modlist-ui') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('modlist-ui', JSON.stringify(state)); } catch {} };

function pickCat(cats, type) {
  if (type === 'shader' || type === 'resourcepack') return 'visuals';
  for (const [k, v] of CAT_MAP) if (cats.includes(k)) return v;
  return 'misc';
}

function fromModrinth(p, entry, order) {
  const shots = [...(p.gallery || [])].sort((a, b) => (b.featured - a.featured) || (a.ordering - b.ordering))
    .map(g => ({s: g.url, full: g.raw_url || g.url, t: g.title || ''}));
  return {
    key: p.slug, src: 'modrinth', id: p.id, slug: p.slug, title: p.title, summary: entry.summary || p.description,
    icon: p.icon_url, shots, loaders: p.loaders.filter(l => LOADERS[l]), versions: sortV(p.game_versions),
    cat: entry.category || pickCat([...p.categories, ...(p.additional_categories || [])], p.project_type),
    status: entry.status, note: entry.note, order,
    url: `https://modrinth.com/${p.project_type}/${p.slug}`, cf: entry.curseforge,
    source: p.source_url, wiki: p.wiki_url, downloads: p.downloads, updated: new Date(p.updated),
    side: {client: p.client_side, server: p.server_side}, color: hex(p.color), builds: null,
  };
}

function fromManual(e, order) {
  const builds = e.builds ? e.builds.map(b => ({loaders: [b.loader], gv: sortV(b.versions), deps: []})) : null;
  const vers = builds ? builds.flatMap(b => b.gv) : e.versions || [];
  return {
    key: e.slug || e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), src: 'manual', slug: e.slug, title: e.title,
    summary: e.summary, icon: e.icon, shots: (e.gallery || []).map(u => ({s: u, full: u, t: ''})),
    loaders: e.loaders || [...new Set((e.builds || []).map(b => b.loader))], versions: sortV(vers),
    cat: e.category || 'misc', status: e.status, note: e.note, order, url: e.curseforge || e.url, cf: e.curseforge,
    downloads: e.downloads, updated: e.updated ? new Date(e.updated) : null, checked: e.checked,
    side: e.side ? {client: e.side === 'server' ? 'unsupported' : 'required', server: e.side === 'client' ? 'unsupported' : 'required'} : null,
    color: e.color || null, builds, requires: e.requires || [], conflicts: e.conflicts || [],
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
  catch (e) { $('#tagline').textContent = 'Could not load the mod list.'; return; }

  const mr = list.map((e, i) => ({e, i})).filter(x => x.e.modrinth);
  const found = {};
  for (let i = 0; i < mr.length; i += 80) {
    const chunk = mr.slice(i, i + 80);
    try {
      const res = await getJSON(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(chunk.map(x => x.e.modrinth)))}`);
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
  setupFilters();
  render();
  openFromHash();
  loadBuilds();
}

// Fetch every Modrinth mod's version list so we know which loader goes with which MC version,
// plus dependencies and declared incompatibilities.
async function loadBuilds() {
  const queue = mods.filter(m => m.src === 'modrinth');
  const work = async () => {
    while (queue.length) {
      const m = queue.shift();
      try {
        const vs = await getJSON(`${API}/project/${m.id}/version?include_changelog=false`);
        m.builds = vs.map(v => ({loaders: v.loaders, gv: v.game_versions.filter(isRelease),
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
}

/* ---------- planner logic ---------- */
const loaderOk = (have, l) => have.includes(l) || (l === 'quilt' && have.includes('fabric'));

function buildFor(m, v, l) {
  if (!m.builds) return null;
  return m.builds.find(b => (!l || loaderOk(b.loaders, l)) && (!v || b.gv.includes(v))) || null;
}

function fit(m, v, l) {
  if (m.missing) return {ok: false, why: ['Could not find this mod on Modrinth']};
  if (!v && !l) return {ok: true};
  const why = [];
  const hasL = !l || loaderOk(m.loaders, l), hasV = !v || m.versions.includes(v);
  if (!hasL) {
    let w = `No ${LOADERS[l]} version`;
    if (l === 'neoforge' && m.loaders.includes('fabric')) w += ' (might work through Sinytra Connector)';
    why.push(w);
  }
  if (!hasV) why.push(`Not on ${v} (has ${range(m.versions)})`);
  if (hasL && hasV && v && l && m.builds && !buildFor(m, v, l)) why.push(`No ${LOADERS[l]} build for ${v}`);
  let via = '';
  if (!why.length && l === 'quilt' && !m.loaders.includes('quilt')) via = 'Runs through Quilt\'s Fabric support';
  return {ok: !why.length, why, via};
}

function packInfo(m, v, l, fitting) {
  const b = buildFor(m, v, l) || (m.builds ? m.builds[0] : null);
  const needs = [], clashes = [];
  if (b) for (const d of b.deps) {
    const n = depNames[d.id];
    if (d.type === 'required' && n) needs.push({...n, have: fitting.has(d.id)});
    if (d.type === 'incompatible') { const other = fitting.get?.(d.id); if (other) clashes.push(other.title); else if (n && !v && !l) clashes.push(n.title); }
  }
  if (m.src === 'manual') { for (const r of m.requires) needs.push({title: r}); for (const c of m.conflicts) clashes.push(c); }
  return {needs, clashes};
}

function allVersions() { return sortV(mods.flatMap(m => m.versions)).reverse(); }

function bestCombos() {
  const scores = [];
  for (const v of allVersions()) for (const l of Object.keys(LOADERS)) {
    const n = mods.filter(m => fit(m, v, l).ok).length;
    if (n) scores.push({v, l, n});
  }
  scores.sort((a, b) => b.n - a.n || vcmp(b.v, a.v));
  return scores.slice(0, 4);
}

function setupPlanner() {
  const pv = $('#pv');
  pv.innerHTML = '<option value="">Any</option>' + allVersions().map(v => `<option>${esc(v)}</option>`).join('');
  pv.value = state.pv; $('#pl').value = state.pl;
  const best = bestCombos();
  $('#best').innerHTML = mods.length > 1 && best.length
    ? 'Fits the most mods: ' + best.map(b => `<button type="button" data-v="${esc(b.v)}" data-l="${b.l}">${esc(b.v)} ${LOADERS[b.l]} · ${b.n}/${mods.length}</button>`).join('')
    : '';
}

/* ---------- filters ---------- */
function setupFilters() {
  const present = new Set(mods.map(m => m.cat));
  $('#cats').innerHTML = `<button class="chip" data-cat="" aria-pressed="${!state.cat}">All · ${mods.length}</button>` +
    Object.entries(CATS).filter(([k]) => present.has(k)).map(([k, c]) =>
      `<button class="chip" data-cat="${k}" aria-pressed="${state.cat === k}"><i style="background:${c.c}"></i>${esc(c.name)} · ${mods.filter(m => m.cat === k).length}</button>`).join('');
  const lchips = Object.entries(LOADERS).map(([k, n]) => [k, n, mods.filter(m => m.loaders.includes(k)).length]).filter(x => x[2]);
  const schips = Object.entries(STATUS).map(([k, n]) => [k, n, mods.filter(m => m.status === k).length]).filter(x => x[2]);
  $('#stats').innerHTML =
    lchips.map(([k, n, c]) => `<button class="chip" data-loader="${k}" aria-pressed="${state.loader === k}"><i style="background:var(--${k})"></i>${n} · ${c}</button>`).join('') +
    schips.map(([k, n, c]) => `<button class="chip" data-status="${k}" aria-pressed="${state.status === k}">${esc(n)} · ${c}</button>`).join('');
  $('#q').value = state.q; $('#sort').value = state.sort;
  setupPlanner();
}

/* ---------- render ---------- */
function shotsHTML(m, big) {
  const c = m.color || CATS[m.cat].c;
  const shots = big ? m.shots : m.shots.slice(0, 8);
  const items = shots.length
    ? shots.map((s, i) => `<img src="${esc(big ? s.full : s.s)}" alt="${esc(s.t || m.title + ' screenshot ' + (i + 1))}" loading="lazy" decoding="async">`).join('')
    : `<div class="noshot">${m.icon ? `<img src="${esc(m.icon)}" alt="">` : ''}</div>`;
  const multi = shots.length > 1;
  return `<div class="${big ? 'big' : 'shots'}" style="--c:${esc(c)}">
    <div class="strip" tabindex="${multi ? 0 : -1}" aria-label="${esc(m.title)} screenshots">${items}</div>
    ${multi ? `<button class="arrow l" type="button" aria-label="Previous picture">‹</button><button class="arrow r" type="button" aria-label="Next picture">›</button>
    ${big ? '' : `<div class="dots">${shots.map((_, i) => `<span class="${i ? '' : 'on'}"></span>`).join('')}</div>`}` : ''}
    ${big ? '<button class="close" type="button" aria-label="Close">×</button>' : `<span class="cat" style="background:${CATS[m.cat].c}">${esc(CATS[m.cat].name)}</span>${m.status ? `<span class="status">${esc(STATUS[m.status] || m.status)}</span>` : ''}`}
  </div>`;
}

const loaderPills = ls => ls.map(l => `<span class="ld" style="--lc:var(--${l})">${LOADERS[l]}</span>`).join('');

function cardHTML(m, plan, fitting) {
  if (m.missing) return `<article class="card off"><div class="err"><h3>${esc(m.title)}</h3><p class="why">Couldn't find this on Modrinth. The link may have changed.</p></div></article>`;
  const f = plan.on ? fit(m, plan.v, plan.l) : {ok: true};
  const fresh = m.updated && Date.now() - m.updated < 14 * 864e5;
  let extra = '';
  if (plan.on && !f.ok) extra = `<p class="why">${esc(f.why.join(' · '))}</p>`;
  if (plan.on && f.ok) {
    const {needs, clashes} = packInfo(m, plan.v, plan.l, fitting);
    if (f.via) extra += `<p class="ok">${esc(f.via)}</p>`;
    const missing = needs.filter(n => !n.have);
    if (missing.length) extra += `<p class="ok">Also needs: ${esc(missing.map(n => n.title).join(', '))}</p>`;
    if (clashes.length) extra += `<p class="why">Clashes with ${esc(clashes.join(', '))}</p>`;
  }
  return `<article class="card ${plan.on ? (f.ok ? 'fit' : 'off') : ''}" data-key="${esc(m.key)}">
    ${shotsHTML(m, false)}
    <div class="body">
      <div class="head">${m.icon ? `<img class="icon" src="${esc(m.icon)}" alt="" loading="lazy">` : '<span class="icon"></span>'}<h3 data-open>${esc(m.title)}</h3></div>
      <p class="sum">${esc(m.summary)}</p>
      ${m.note ? `<p class="note">📝 ${esc(m.note)}</p>` : ''}
      ${extra}
      <div class="meta">${loaderPills(m.loaders)}<span class="ver">${esc(range(m.versions))}</span>${fresh ? `<span class="fresh">updated ${esc(ago(m.updated))}</span>` : ''}</div>
    </div>
  </article>`;
}

function visible() {
  const q = state.q.trim().toLowerCase();
  let list = mods.filter(m =>
    (!state.cat || m.cat === state.cat) &&
    (!state.loader || m.loaders.includes(state.loader)) &&
    (!state.status || m.status === state.status) &&
    (!q || (m.title + ' ' + (m.summary || '') + ' ' + (m.note || '')).toLowerCase().includes(q)));
  const by = {
    added: (a, b) => b.order - a.order,
    name: (a, b) => a.title.localeCompare(b.title),
    updated: (a, b) => (b.updated || 0) - (a.updated || 0),
    downloads: (a, b) => (b.downloads || 0) - (a.downloads || 0),
  }[state.sort];
  list.sort(by);
  return list;
}

function render(keepScroll) {
  const plan = {v: state.pv, l: state.pl, on: !!(state.pv || state.pl)};
  const fitting = new Map();
  if (plan.on) for (const m of mods) if (m.id && fit(m, plan.v, plan.l).ok) fitting.set(m.id, m);
  let list = visible();
  if (plan.on) list = [...list.filter(m => fit(m, plan.v, plan.l).ok), ...list.filter(m => !fit(m, plan.v, plan.l).ok)];

  const pos = [...document.querySelectorAll('.strip')].reduce((o, s) => { const k = s.closest('[data-key]')?.dataset.key; if (k) o[k] = s.scrollLeft; return o; }, {});
  $('#wall').innerHTML = list.map(m => cardHTML(m, plan, fitting)).join('');
  if (keepScroll) for (const s of document.querySelectorAll('#wall .strip')) { const k = s.closest('[data-key]').dataset.key; if (pos[k]) s.scrollLeft = pos[k]; }

  const empty = $('#empty');
  if (!mods.length) { empty.hidden = false; empty.innerHTML = '<h2>Nothing here yet</h2><p>The collection is empty for now. Mods are on their way.</p>'; }
  else if (!list.length) { empty.hidden = false; empty.innerHTML = '<h2>No mods match</h2><p>Try a different search or filter.</p>'; }
  else empty.hidden = true;

  const n = mods.length;
  const vs = allVersions();
  const ls = Object.keys(LOADERS).filter(l => mods.some(m => m.loaders.includes(l))).map(l => LOADERS[l]);
  $('#tagline').textContent = n
    ? `${n} mod${n === 1 ? '' : 's'} I love, across ${ls.join(', ') || 'every loader'}${vs.length ? `, from ${vs[vs.length-1]} to ${vs[0]}` : ''}. Swipe the pictures, or click a mod for details.`
    : 'Every mod I love, on every loader and version.';
  const fitN = plan.on ? mods.filter(m => fit(m, plan.v, plan.l).ok).length : 0;
  $('#pcount').innerHTML = plan.on ? `<b>${fitN}</b> of ${n} fit ${esc([plan.v, LOADERS[plan.l]].filter(Boolean).join(' '))}` : '';
  wireStrips($('#wall'));
}

function wireStrips(root) {
  for (const box of root.querySelectorAll('.shots,.big')) {
    const strip = box.querySelector('.strip'), dots = box.querySelectorAll('.dots span');
    const idx = () => Math.round(strip.scrollLeft / strip.clientWidth);
    const go = d => strip.scrollTo({left: (idx() + d) * strip.clientWidth, behavior: 'smooth'});
    box.querySelector('.arrow.l')?.addEventListener('click', e => { e.stopPropagation(); go(-1); });
    box.querySelector('.arrow.r')?.addEventListener('click', e => { e.stopPropagation(); go(1); });
    strip.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
    strip.addEventListener('scroll', () => {
      const i = idx(); dots.forEach((d, j) => d.classList.toggle('on', i === j));
      box.parentElement.querySelectorAll('.thumbs button').forEach((t, j) => t.classList.toggle('on', i === j));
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
  } else {
    for (const l of m.loaders) out[l] = new Set(m.versions);
  }
  return Object.entries(out).map(([l, s]) => [l, sortV([...s])]);
}

function openMod(key) {
  const m = mods.find(x => x.key === key);
  if (!m || m.missing) return;
  const {needs, clashes} = packInfo(m, state.pv, state.pl, new Map(mods.filter(x => x.id).map(x => [x.id, x])));
  const depLink = n => n.slug ? `<a href="https://modrinth.com/${esc(n.type || 'mod')}/${esc(n.slug)}" target="_blank" rel="noopener">${esc(n.title)}</a>` : esc(n.title);
  const allClash = new Set(clashes);
  if (m.builds) for (const b of m.builds.slice(0, 8)) for (const d of b.deps) if (d.type === 'incompatible' && depNames[d.id]) allClash.add(depNames[d.id].title);
  const f = state.pv || state.pl ? fit(m, state.pv, state.pl) : null;
  $('#dlgBody').innerHTML = `
    ${shotsHTML(m, true)}
    ${m.shots.length > 1 ? `<div class="thumbs">${m.shots.map((s, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}" aria-label="Picture ${i + 1}"><img src="${esc(s.s)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    <div class="dinfo">
      <div class="dtop">${m.icon ? `<img class="icon" src="${esc(m.icon)}" alt="">` : ''}<div><h2>${esc(m.title)}</h2><p>${esc(m.summary)}</p></div></div>
      ${f ? `<p class="${f.ok ? 'ok' : 'why'}">${f.ok ? `Fits your ${esc([state.pv, LOADERS[state.pl]].filter(Boolean).join(' '))} pack` : esc(f.why.join(' · '))}</p>` : ''}
      ${m.note ? `<p class="note">📝 ${esc(m.note)}</p>` : ''}
      <div class="cols">
        <div class="box"><h4>Loaders and versions</h4>${perLoader(m).map(([l, vs]) => `<p style="margin:0 0 8px">${loaderPills([l])} <span class="ver">${esc(range(vs))}</span></p><div class="vers" style="margin-bottom:12px">${vs.slice().reverse().map(v => `<span>${esc(v)}</span>`).join('')}</div>`).join('') || '<p class="ver">No release versions listed</p>'}</div>
        <div class="box">
          <h4>About</h4>
          <p style="margin:0 0 6px"><span class="cat" style="position:static;background:${CATS[m.cat].c}">${esc(CATS[m.cat].name)}</span></p>
          <ul>
            ${sideText(m.side) ? `<li>${esc(sideText(m.side))}</li>` : ''}
            ${m.downloads ? `<li>${num(m.downloads)} downloads</li>` : ''}
            ${m.updated ? `<li>Last updated ${esc(ago(m.updated))}</li>` : ''}
            ${m.checked ? `<li>Info checked ${esc(m.checked)}</li>` : ''}
            ${m.status ? `<li>${esc(STATUS[m.status] || m.status)}</li>` : ''}
          </ul>
          <h4 style="margin-top:16px">Needs</h4>
          ${needs.length ? `<ul>${needs.map(n => `<li>${depLink(n)}</li>`).join('')}</ul>` : `<p class="ver" style="margin:0">${m.builds || m.src === 'manual' ? 'Nothing else' : 'Checking…'}</p>`}
          <h4 style="margin-top:16px">Doesn't work with</h4>
          ${allClash.size ? `<ul>${[...allClash].map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : `<p class="ver" style="margin:0">${m.builds || m.src === 'manual' ? 'Nothing listed by the author' : 'Checking…'}</p>`}
        </div>
      </div>
      <div class="links">
        ${m.src === 'modrinth' ? `<a class="btn" href="${esc(m.url)}" target="_blank" rel="noopener">Open on Modrinth</a>` : ''}
        ${m.cf ? `<a class="btn ${m.src === 'modrinth' ? 'alt' : ''}" href="${esc(m.cf)}" target="_blank" rel="noopener">Open on CurseForge</a>` : ''}
        ${m.source ? `<a class="btn alt" href="${esc(m.source)}" target="_blank" rel="noopener">Source</a>` : ''}
        ${m.wiki ? `<a class="btn alt" href="${esc(m.wiki)}" target="_blank" rel="noopener">Wiki</a>` : ''}
      </div>
    </div>`;
  const dlg = $('#dlg');
  wireStrips(dlg);
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  dlg.querySelectorAll('.thumbs button').forEach(t => t.addEventListener('click', () => {
    const s = dlg.querySelector('.strip'); s.scrollTo({left: +t.dataset.i * s.clientWidth, behavior: 'smooth'});
  }));
  if (!dlg.open) dlg.showModal();
  dlg.querySelector('.dlg-in').scrollTop = 0;
  if (location.hash !== '#' + key) history.replaceState(null, '', '#' + key);
}

function openFromHash() { const k = decodeURIComponent(location.hash.slice(1)); if (k) openMod(k); }

/* ---------- events ---------- */
$('#dlg').addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') e.target.close(); });
window.addEventListener('hashchange', openFromHash);

$('#wall').addEventListener('click', e => {
  if (e.target.closest('.arrow')) return;
  const card = e.target.closest('[data-key]');
  if (card && (e.target.closest('.strip') || e.target.closest('[data-open]') || e.target.closest('.icon'))) openMod(card.dataset.key);
});
$('#cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; state.cat = b.dataset.cat; save(); setupFilters(); render(); });
$('#stats').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.loader) state.loader = state.loader === b.dataset.loader ? '' : b.dataset.loader;
  if (b.dataset.status) state.status = state.status === b.dataset.status ? '' : b.dataset.status;
  save(); setupFilters(); render();
});
let qt;
$('#q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value; save(); render(); }, 120); });
$('#sort').addEventListener('change', e => { state.sort = e.target.value; save(); render(); });
$('#pv').addEventListener('change', e => { state.pv = e.target.value; save(); render(); });
$('#pl').addEventListener('change', e => { state.pl = e.target.value; save(); render(); });
$('#pclear').addEventListener('click', () => { state.pv = state.pl = ''; save(); setupPlanner(); render(); });
$('#best').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.pv = b.dataset.v; state.pl = b.dataset.l; save(); setupPlanner(); render(); });

load();
}
