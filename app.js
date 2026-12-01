(() => {
"use strict";
/* ---------- Saved data (this browser only; same keys as the old site) ---------- */
const $ = id => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast("This browser's storage is full."); } };
const HUB = "classroomHubPremiumV1", PROG = "classroomHubYoutubeProgressV1", SUBS = "classroomHubYtSubsV1", PREF = "classroomHubYtPrefsV1", KEY = "classroomHubYtKeyV1", ADFREE = "classroomHubYtAdFreeV1";
const hub = load(HUB, {}) || {};
if (!Array.isArray(hub.youtubeWatchHistory)) hub.youtubeWatchHistory = [];
if (!Array.isArray(hub.youtubePlaylists)) hub.youtubePlaylists = [];
hub.youtubePlaylists = hub.youtubePlaylists.filter(p => p && Array.isArray(p.videos));
const saveHub = () => put(HUB, hub);
let subs = load(SUBS, []); if (!Array.isArray(subs)) subs = [];
const prefs = Object.assign({ autoplay: false }, load(PREF, {}));
const raw = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const adFree = () => raw(ADFREE) !== "0";
const progress = () => load(PROG, {}) || {};

/* ---------- Helpers ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const E = encodeURIComponent;
const now = () => Date.now() / 1000;
function fmtLen(s) { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0"); return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x; }
const short = n => Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
function ago(t) {
  const s = now() - t;
  for (const [n, u] of [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"]])
    if (s >= n) { const v = Math.floor(s / n); return v + " " + u + (v > 1 ? "s" : "") + " ago"; }
  return "just now";
}
const isId = s => /^[\w-]{11}$/.test(s || "");
const isChan = s => /^UC[\w-]{22}$/.test(s || "");
const thumb = (id, q) => "https://i.ytimg.com/vi/" + id + "/" + (q || "mqdefault") + ".jpg";
/* Pictures load from YouTube's own image servers only. */
function pic(u) {
  if (!u) return "";
  try {
    const x = new URL(u, "https://yt3.ggpht.com");
    if (x.pathname.startsWith("/ggpht/")) return "https://yt3.ggpht.com" + x.pathname.slice(6);
    if (x.protocol === "https:" && /(^|\.)(ggpht\.com|ytimg\.com|googleusercontent\.com)$/.test(x.hostname)) return x.href;
  } catch {}
  return "";
}
function avatarOf(list) { const a = Array.isArray(list) ? list : []; const x = a.find(i => i.width >= 88) || a[a.length - 1]; return x ? pic(x.url) : ""; }
const ava = (src, n) => src ? `<img class="ava" src="${esc(src)}" width="${n}" height="${n}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ava" style="width:${n}px;height:${n}px"></span>`;
const ICON = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  subs: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M6 6h12M9 3h6m-5 9v5l5-2.5z"/>',
  hist: '<path d="M4 12a8 8 0 1 0 3-6L4 8m0-4v4h4m4 0v4l3 2"/>',
  list: '<path d="M4 6h16M4 12h10M4 18h10m4-5v6l4-3z"/>',
  set: '<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  dots: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>',
  save: '<path d="M4 6h16M4 12h10M4 18h8m6-5v8m-4-4h8"/>',
  out: '<path d="M14 4h6v6m0-6-9 9M18 14v6H4V6h6"/>'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
let toastT;
function toast(m) { document.querySelector(".toast")?.remove(); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.textContent = m; document.body.append(d); clearTimeout(toastT); toastT = setTimeout(() => d.remove(), 2600); }
function decode(s) { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; }
function videoId(s) {
  s = String(s || "").trim();
  if (!/^(https?:\/\/)?([\w-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(s)) return "";
  try {
    const u = new URL(/^https?:/i.test(s) ? s : "https://" + s);
    const i = u.hostname.endsWith("youtu.be") ? u.pathname.slice(1, 12) : u.searchParams.get("v") || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1];
    return isId(i) ? i : "";
  } catch { return ""; }
}

/* ---------- Data: free community servers, whichever one works ---------- */
const SERVERS = ["https://yt.chocolatemoo53.com", "https://invidious.nerdvpn.de", "https://invidious.tiekoetter.com", "https://inv.nadeko.net"];
let best = SERVERS[0];
const cache = new Map();
async function ask(base, path, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(base + "/api/v1/" + path, { signal: c.signal });
    if (!r.ok) throw new Error("status " + r.status);
    const d = await r.json();
    if (!d || d.error) throw new Error("bad answer");
    return d;
  } finally { clearTimeout(t); }
}
function api(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < 300000) return hit.p;
  const p = (async () => {
    try { return await ask(best, path, 12000); }
    catch {
      const r = await Promise.any(SERVERS.map(async s => ({ s, d: await ask(s, path, 12000) })));
      best = r.s;
      return r.d;
    }
  })();
  cache.set(path, { t: Date.now(), p });
  p.catch(() => cache.delete(path));
  if (cache.size > 120) cache.delete(cache.keys().next().value);
  return p;
}
function norm(v) {
  if (!v || !isId(v.videoId)) return null;
  let pub = typeof v.published === "string" ? Date.parse(v.published) / 1000 || 0 : Number(v.published) || 0;
  /* The servers say "0 seconds ago" when they don't know the date. */
  if (/^0 sec/.test(v.publishedText || "") || pub > now() + 86400) pub = 0;
  return {
    id: v.videoId, title: v.title || "Video", channel: v.author || "", cid: isChan(v.authorId) ? v.authorId : "", ava: avatarOf(v.authorThumbnails),
    len: Number(v.lengthSeconds) || 0, live: !!v.liveNow, soon: !!v.isUpcoming, views: Number(v.viewCount) || 0, pub, when: pub ? v.publishedText || ago(pub) : "", desc: v.description || ""
  };
}
function uniq(a, have) { const s = new Set((have || []).map(v => v.id)); return a.filter(v => v && !s.has(v.id) && s.add(v.id)); }
const newest = a => a.slice().sort((x, y) => y.live - x.live || y.pub - x.pub);

/* Backup search through Google's official API, only if the person saved a key. */
async function keySearch(q, sort) {
  const key = raw(KEY).trim();
  if (!key) throw new Error("no key");
  const u = new URL("https://www.googleapis.com/youtube/v3/search");
  const o = { part: "snippet", type: "video", maxResults: 40, safeSearch: "moderate", order: sort === "date" ? "date" : sort === "views" ? "viewCount" : "relevance", q, key };
  for (const k in o) u.searchParams.set(k, o[k]);
  const r = await fetch(u);
  if (!r.ok) throw new Error("key");
  const d = await r.json();
  return (d.items || []).filter(i => isId(i.id?.videoId)).map(i => {
    const pub = Date.parse(i.snippet.publishedAt) / 1000;
    return { id: i.id.videoId, title: decode(i.snippet.title), channel: decode(i.snippet.channelTitle), cid: i.snippet.channelId, ava: "", len: 0, live: i.snippet.liveBroadcastContent === "live", soon: false, views: 0, pub, when: ago(pub), desc: decode(i.snippet.description) };
  });
}

/* ---------- Drawing ---------- */
const known = new Map();
function card(v, o = {}) {
  known.set(v.id, v);
  const p = progress()[v.id], pct = p && p.duration ? Math.min(100, p.seconds / p.duration * 100) : 0, href = "#/watch/" + v.id;
  const line = [v.views ? short(v.views) + (v.live ? " watching" : " views") : "", v.when].filter(Boolean).join(" · ");
  const by = v.channel && !o.noBy ? (v.cid ? `<a class="by" href="#/channel/${v.cid}">${esc(v.channel)}</a>` : `<span class="by">${esc(v.channel)}</span>`) : "";
  const tag = v.live ? '<span class="len live">LIVE</span>' : v.soon ? '<span class="len">Upcoming</span>' : v.len ? `<span class="len">${fmtLen(v.len)}</span>` : "";
  return `<article class="card"><a class="thumb" href="${href}" aria-label="${esc(v.title)}"><img src="${thumb(v.id, o.tall ? "hqdefault" : "")}" alt="" loading="lazy" referrerpolicy="no-referrer">${tag}${pct > 1 ? `<span class="bar" style="width:${pct}%"></span>` : ""}</a>
  <div class="meta">${o.ava && !o.desc && v.ava && v.cid ? `<a href="#/channel/${v.cid}" tabindex="-1" aria-hidden="true">${ava(v.ava, 36)}</a>` : ""}<div class="info"><a class="title" href="${href}">${esc(v.title)}</a>${o.desc ? `<div class="sm">${esc(line)}</div><div class="row who">${v.ava && v.cid ? `<a href="#/channel/${v.cid}" tabindex="-1" aria-hidden="true">${ava(v.ava, 24)}</a>` : ""}${by}</div>` : `${by}<div class="sm">${esc(line)}</div>`}${o.desc && v.desc ? `<div class="sm desc">${esc(v.desc)}</div>` : ""}</div><button class="more" data-menu="${v.id}" ${o.pl ? `data-pl="${esc(o.pl)}"` : ""} ${o.hist ? "data-hist" : ""} aria-label="More options">${icon("dots")}</button></div></article>`;
}
const cards = (a, o) => a.map(v => card(v, o)).join("");
const skel = n => `<div class="grid" aria-hidden="true">${'<div><div class="thumb"></div><div class="sk"></div><div class="sk" style="width:60%"></div></div>'.repeat(n || 12)}</div>`;
const note = (b, t, extra) => `<div class="note"><b>${esc(b)}</b>${esc(t)}${extra || ""}</div>`;
const down = () => note("Couldn't load this", "The free video servers didn't answer. They can be busy, or blocked on some networks.", '<div><button class="btn" data-retry>Try again</button></div>');
const moreBtn = '<div class="center"><button class="btn" id="mb">Load more</button></div>';
const subbed = id => subs.some(s => s.id === id);
const subBtn = c => `<button class="btn ${subbed(c.id) ? "" : "main"}" data-sub="${esc(c.id)}" data-name="${esc(c.name)}" data-ava="${esc(c.ava)}">${subbed(c.id) ? "Subscribed" : "Subscribe"}</button>`;
const old = v => ({ id: v.id, title: v.title || "Video", channel: v.channel || "", cid: isChan(v.cid) ? v.cid : "", ava: "", len: v.duration || 0, live: false, views: 0, when: "", pub: 0 });
function side() {
  const at = location.hash || "#/";
  const L = [["#/", "home", "Home"], ["#/subs", "subs", "Subscriptions"], ["#/history", "hist", "History"], ["#/playlists", "list", "Playlists"], ["#/settings", "set", "Settings"]];
  $("side").innerHTML = L.map(([h, i, t]) => `<a href="${h}" class="${at === h ? "on" : ""}" ${at === h ? 'aria-current="page"' : ""}>${icon(i)}<span>${t}</span></a>`).join("") +
    (subs.length ? "<h2>Subscriptions</h2>" + subs.map(s => `<a class="sub ${at.startsWith("#/channel/" + s.id) ? "on" : ""}" href="#/channel/${esc(s.id)}">${ava(pic(s.ava), 24)}<span>${esc(s.name)}</span></a>`).join("") : "");
}
function links(t) {
  return esc(t).replace(/https?:\/\/[^\s<]+/g, u => {
    const id = videoId(u.replace(/&amp;/g, "&"));
    return id ? `<a class="ln" href="#/watch/${id}">${u}</a>` : `<a class="ln" href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`;
  });
}
function chanRow(c) {
  const C = { id: c.authorId, name: c.author, ava: avatarOf(c.authorThumbnails) };
  return `<div class="chan"><a href="#/channel/${C.id}" tabindex="-1" aria-hidden="true">${ava(C.ava, 96)}</a><div class="info"><a href="#/channel/${C.id}">${esc(c.author)}${c.authorVerified ? " ✓" : ""}</a><div class="sm">${c.subCount ? short(c.subCount) + " subscribers" : esc(c.channelHandle || "")}</div><div class="sm desc">${esc(c.description || "")}</div></div>${subBtn(C)}</div>`;
}
function plCard(p) {
  const t = pic(p.playlistThumbnail), h = "#/playlist/" + E(p.playlistId);
  return `<article class="card"><a class="thumb" href="${h}" aria-label="${esc(p.title)}">${t ? `<img src="${esc(t)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<span class="len">${p.videoCount > 0 ? p.videoCount + " videos" : "Playlist"}</span></a><div class="meta"><div class="info"><a class="title" href="${h}">${esc(p.title)}</a></div></div></article>`;
}
async function subFeed(list) {
  const r = await Promise.allSettled(list.map(s => api(`channels/${s.id}/videos?sort_by=newest`).then(d => (d.videos || []).slice(0, 15).map(norm).filter(Boolean).map(v => ({ ...v, ava: pic(s.ava), cid: s.id, channel: v.channel || s.name })))));
  return uniq(r.flatMap(x => x.status === "fulfilled" ? x.value : []));
}

/* ---------- Home feed: worked out in this browser from subscriptions and watch history ---------- */
let feed = null; /* kept for this visit so Back returns to the same page; a refresh makes a new mix */
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
async function forYou() {
  const hist = hub.youtubeWatchHistory.filter(v => v && isId(v.id)), seen = new Set(hist.map(v => v.id));
  if (!subs.length && !hist.length) {
    const r = await Promise.allSettled(["music", "gaming", "sports highlights", "comedy", "science", "movie trailer"].map(q => api(`search?q=${E(q)}&type=video&sort=relevance&page=1&date=week`)));
    return uniq(r.flatMap(x => x.status === "fulfilled" ? x.value : []).filter(x => x.type === "video").map(norm)).filter(v => v.pub && now() - v.pub < 604800).map(v => [Math.log(1 + v.views) + Math.random() * 4, v]).sort((x, y) => y[0] - x[0]).map(x => x[1]);
  }
  /* How much each channel is watched; recent videos count for more. */
  const love = new Map();
  hist.slice(0, 60).forEach((v, i) => { const k = isChan(v.cid) ? v.cid : ""; if (k) love.set(k, (love.get(k) || 0) + 1 / (1 + i / 15)); });
  const heart = id => Math.log2(1 + (love.get(id) || 0));
  const names = new Map(hist.filter(v => isChan(v.cid)).map(v => [v.cid, v.channel]));
  const mine = subs.slice().sort((x, y) => heart(y.id) - heart(x.id)).map((c, i) => [i < 8 ? -1 : Math.random(), c]).sort((x, y) => x[0] - y[0]).map(x => x[1]).slice(0, 24);
  const often = [...love.entries()].filter(([id, n]) => n >= 1.5 && !subbed(id)).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([id]) => ({ id, name: names.get(id) || "", ava: "" }));
  const seeds = hist.slice(0, 2).concat(shuffle(hist.slice(2, 25)).slice(0, 6));
  const [fresh, rel] = await Promise.all([
    subFeed(mine.concat(often)),
    Promise.allSettled(seeds.map(s => api("videos/" + s.id).then(d => (d.recommendedVideos || []).map(norm).filter(Boolean))))
  ]);
  const pool = new Map();
  const put1 = (v, s) => { if (seen.has(v.id) || v.soon) return; const x = pool.get(v.id); if (x) x.s += s; else pool.set(v.id, { v, s }); };
  const newestOf = new Set(); /* a subscribed channel's latest upload gets a lift */
  fresh.forEach(v => { const days = v.pub ? (now() - v.pub) / 86400 : 60; put1(v, (subbed(v.cid) ? 3 : 2) * Math.exp(-days / 10) + heart(v.cid) * .6 * Math.exp(-days / 45) + (subbed(v.cid) && days < 30 && !newestOf.has(v.cid) ? 1.2 : 0)); newestOf.add(v.cid); });
  rel.forEach((x, i) => { if (x.status === "fulfilled") x.value.forEach((v, j) => put1(v, 2 / (1 + i / 4) / (1 + j / 8) + heart(v.cid) * .4)); });
  /* Best first, but spread channels out so one can't fill the page. */
  const left = [...pool.values()].map(x => ({ v: x.v, s: x.s * Math.exp((Math.random() - .5) * 2) })).sort((x, y) => y.s - x.s), used = new Map(), out = [];
  while (left.length) {
    let b = 0, bs = -1;
    for (let i = 0; i < left.length; i++) { const s = left[i].s * Math.pow(.6, used.get(left[i].v.channel) || 0); if (s > bs) { bs = s; b = i; } }
    const [x] = left.splice(b, 1);
    used.set(x.v.channel, (used.get(x.v.channel) || 0) + 1);
    out.push(x.v);
  }
  return out;
}

/* ---------- Pages ---------- */
let turn = 0; /* stops a slow page drawing over a newer one */
let stop = () => {}, filtersOpen = false;
const main = $("main");
const pages = {
  async home(my) {
    main.innerHTML = skel();
    const a = feed || await forYou();
    if (my !== turn) return;
    if (!a.length) { main.innerHTML = down(); return; }
    feed = a;
    const personal = subs.length || hub.youtubeWatchHistory.length;
    let n = 36;
    const draw = () => {
      main.innerHTML = (personal ? "" : '<p class="sm gap">Suggestions to start with. Subscribe or watch a few videos and this page becomes yours.</p>') + `<div class="grid">${cards(a.slice(0, n), { ava: 1 })}</div>` + (n < a.length ? moreBtn : "");
      if ($("mb")) $("mb").onclick = () => { n += 36; draw(); };
    };
    draw();
  },
  async search(my, _, p) {
    const q = p.get("q") || "", f = { sort: p.get("sort") || "best", type: p.get("type") || "all", date: p.get("date") || "", len: p.get("len") || "", live: p.get("live") || "" };
    $("q").value = q; document.title = q + " - Classroom Hub";
    const vid = f.type !== "channel" && f.type !== "playlist";
    const opt = (k, label, o) => `<label class="sel">${label}<select data-f="${k}">${o.map(([v, t]) => `<option value="${v}" ${f[k] === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
    const chip = (k, v, t, on) => `<button class="chip ${on ? "on" : ""}" data-set="${k}" data-v="${v}" aria-pressed="${!!on}">${t}</button>`;
    const extra = [f.live, f.date, f.len, f.sort !== "best"].filter(Boolean).length;
    main.innerHTML = `<div class="filters">${[["all", "All"], ["video", "Videos"], ["channel", "Channels"], ["playlist", "Playlists"]].map(([v, t]) => chip("type", v, t, f.type === v)).join("")}
      ${vid ? `<button class="chip push" id="fb" aria-expanded="${filtersOpen}" aria-controls="fp">Filters${extra ? " · " + extra : ""}</button>` : ""}</div><div class="filters panel" id="fp" ${vid && filtersOpen ? "" : "hidden"}>${vid ? chip("live", f.live ? "" : "1", "Live", f.live) + opt("sort", "Sort", [["best", "Best match"], ["date", "Newest"], ["views", "Most viewed"]]) + opt("date", "Uploaded", [["", "Any time"], ["today", "Today"], ["week", "This week"], ["month", "This month"], ["year", "This year"]]) + opt("len", "Length", [["", "Any"], ["short", "Under 4 min"], ["medium", "4 to 20 min"], ["long", "Over 20 min"]]) : ""}
      ${f.date || f.len || f.live || f.type !== "all" || f.sort !== "best" ? '<button class="chip" data-clear>Clear</button>' : ""}</div><div id="res">${skel(8)}</div>`;
    const change = ch => {
      const n = new URLSearchParams({ q }), x = { ...f, ...ch };
      for (const k in x) if (x[k] && !(k === "sort" && x[k] === "best") && !(k === "type" && x[k] === "all")) n.set(k, x[k]);
      location.hash = "#/search?" + n;
    };
    main.querySelectorAll("[data-f]").forEach(s => { s.onchange = () => change({ [s.dataset.f]: s.value }); });
    main.querySelectorAll("[data-set]").forEach(b => { b.onclick = () => change({ [b.dataset.set]: b.dataset.v }); });
    const cl = main.querySelector("[data-clear]");
    if (cl) cl.onclick = () => change({ sort: "", type: "", date: "", len: "", live: "" });
    if ($("fb")) $("fb").onclick = () => { filtersOpen = !filtersOpen; $("fp").hidden = !filtersOpen; $("fb").setAttribute("aria-expanded", filtersOpen); };
    const res = $("res");
    if (!q) { res.innerHTML = note("Search for something", "Type in the box above."); return; }
    if (!vid) {
      let page = 1, all = [];
      const pull = async () => {
        const d = await api(`search?q=${E(q)}&type=${f.type}&page=${page}`);
        if (my !== turn) return;
        const idOf = x => f.type === "channel" ? x.authorId : x.playlistId, have = new Set(all.map(idOf));
        const n = d.filter(x => x.type === f.type && idOf(x) && (f.type !== "channel" || isChan(x.authorId)) && !have.has(idOf(x)));
        all = all.concat(n);
        res.innerHTML = all.length ? (f.type === "channel" ? all.map(chanRow).join("") : `<div class="list">${all.map(plCard).join("")}</div>`) + (n.length ? moreBtn : "") : note("Nothing found", "Try different words.");
        if ($("mb")) $("mb").onclick = e => { const b = e.target; b.disabled = true; page++; pull().catch(() => { page--; b.disabled = false; toast("Couldn't load more."); }); };
      };
      try { await pull(); } catch { if (my === turn) res.innerHTML = down(); }
      return;
    }
    /* The servers' own sort and date filters are unreliable, so gather several
       pages of good matches and do the sorting and filtering here. */
    const span = { today: 86400, week: 604800, month: 2678400, year: 31622400 }[f.date];
    const fits = v => (!f.live || v.live) && (!span || v.live || (v.pub && now() - v.pub <= span)) && (!f.len || (v.len && (f.len === "short" ? v.len < 240 : f.len === "medium" ? v.len >= 240 && v.len <= 1200 : v.len > 1200)));
    const path = n => `search?q=${E(q)}&type=video&sort=relevance&page=${n}` + (f.date ? "&date=" + f.date : "") + (f.len ? "&duration=" + f.len : "") + (f.live ? "&features=live" : "");
    let page = 0, batch = 0, all = [], chans = [], latest = [], clips = [], openAll = false, backup = false, more = true;
    const pull = async () => {
      const ok = (await Promise.allSettled([1, 2, 3].map(i => api(path(page + i))))).filter(x => x.status === "fulfilled");
      if (!ok.length) {
        if (page) throw new Error("down");
        all = await keySearch(q, f.sort); backup = true; more = false; return;
      }
      page += 3;
      const n = uniq(ok.flatMap(x => x.value).filter(x => x.type === "video").map(norm), all).map((v, i) => ({ ...v, batch, rank: i }));
      batch++; more = n.length > 0; all = all.concat(n);
    };
    const draw = () => {
      if (my !== turn) return;
      let a = all.filter(v => backup ? !span || now() - v.pub <= span : fits(v));
      const mine = chans[0]?.authorId, top = new Set(latest.map(v => v.id));
      a = a.filter(v => !top.has(v.id));
      /* Best match: the servers' relevance order, leaning toward recent videos and the channel searched for. */
      const pts = v => (1 / (1 + v.rank / 14)) * (.6 + .4 * Math.exp(-(v.live ? 0 : v.pub ? (now() - v.pub) / 86400 : 400) / 90)) * (mine && v.cid === mine ? 1.35 : 1);
      if (f.sort === "best" && !backup) a = a.slice().sort((x, y) => x.batch - y.batch || pts(y) - pts(x));
      else if (f.sort === "date") a = newest(a);
      else if (f.sort === "views") a = a.slice().sort((x, y) => y.views - x.views);
      const shown = openAll ? latest : latest.slice(0, 2);
      res.innerHTML = chans.map(chanRow).join("") +
        (latest.length ? `<h2 class="sec">Latest from ${esc(chans[0].author)}</h2><div class="list">${cards(shown, { desc: 1, ava: 1 })}</div>${latest.length > shown.length ? `<div class="center tight"><button class="btn" id="la">+${latest.length - shown.length} more</button></div>` : ""}` : "") +
        (clips.length ? `<h2 class="sec">Latest Shorts from ${esc(chans[0].author)}</h2><div class="grid shorts strip">${cards(clips, { noBy: 1, tall: 1 })}</div>` : "") +
        (chans.length && a.length ? '<h2 class="sec">Results</h2>' : "") + (a.length ? `<div class="list">${cards(a, { desc: 1, ava: 1 })}</div>` : note("No matching videos", more ? "Load more, or loosen the filters." : "Try loosening the filters.")) + (more ? moreBtn : "");
      if ($("la")) $("la").onclick = () => { openAll = true; draw(); };
      if ($("mb")) $("mb").onclick = async e => { e.target.disabled = true; e.target.textContent = "Loading…"; try { await pull(); } catch { toast("Couldn't load more."); } draw(); };
    };
    const key = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), w = key(q);
    const chanP = f.type === "all" && f.sort === "best" && !f.date && !f.len && !f.live ? api(`search?q=${E(q)}&type=channel`).then(d => d.filter(x => x.type === "channel" && isChan(x.authorId) && w.length > 1 && key(x.author).startsWith(w)).sort((x, y) => (key(y.author) === w) - (key(x.author) === w)).slice(0, 1)).catch(() => []) : [];
    const extras = async () => {
      const c = chans[0]; if (!c) return;
      const C = avatarOf(c.authorThumbnails), get = t => api(`channels/${c.authorId}/${t}`).then(d => uniq((d.videos || []).map(norm)).map(v => ({ ...v, ava: C, cid: c.authorId, channel: v.channel || c.author }))).catch(() => []);
      const [v, s] = await Promise.all([get("videos?sort_by=newest"), (c.tabs && !c.tabs.includes("shorts")) ? [] : get("shorts")]);
      latest = v.filter(x => !x.soon).slice(0, 10); clips = s.slice(0, 6);
    };
    try { await pull(); chans = await chanP; await extras(); draw(); } catch { if (my === turn) res.innerHTML = down(); }
  },
  async channel(my, [id, tab], p) {
    if (!isChan(id)) { main.innerHTML = note("Channel not found", "That link doesn't look right."); return; }
    main.innerHTML = skel(8);
    let c;
    try { c = await api("channels/" + id); } catch { if (my === turn) main.innerHTML = down(); return; }
    if (my !== turn) return;
    const C = { id, name: c.author, ava: avatarOf(c.authorThumbnails) }, ban = c.authorBanners?.length ? pic(c.authorBanners[0].url) : "";
    const tabs = [["videos", "Videos"], ["shorts", "Shorts"], ["streams", "Live"], ["playlists", "Playlists"], ["about", "About"]].filter(([t]) => t === "about" || t === "videos" || (c.tabs || []).includes(t));
    const find = tab === "search" ? p.get("q") || "" : "";
    if (!tabs.some(([t]) => t === tab)) tab = "videos";
    document.title = c.author + " - Classroom Hub";
    main.innerHTML = `${ban ? `<img class="banner" src="${esc(ban)}" alt="" referrerpolicy="no-referrer">` : ""}<div class="head">${ava(C.ava, 112)}<div><h1>${esc(c.author)}${c.authorVerified ? " ✓" : ""}</h1><p class="sm" style="margin:4px 0 12px">${c.subCount ? short(c.subCount) + " subscribers" : ""}</p>${subBtn(C)}</div></div>
      <div class="tabs">${tabs.map(([t, n]) => `<a href="#/channel/${id}/${t}" class="${!find && tab === t ? "on" : ""}">${n}</a>`).join("")}<form id="cf"><input id="cq" type="search" autocomplete="off" placeholder="Search channel" aria-label="Search this channel" value="${esc(find)}"></form></div><div id="res">${skel(8)}</div>`;
    $("cf").onsubmit = e => { e.preventDefault(); const v = $("cq").value.trim(); location.hash = "#/channel/" + id + (v ? "/search?q=" + E(v) : ""); };
    const res = $("res");
    if (tab === "about" && !find) { res.innerHTML = `<div class="box" style="max-width:800px">${links(c.description || "No description.")}</div>`; return; }
    const isPl = tab === "playlists" && !find, isSh = tab === "shorts" && !find;
    let token = "", page = 1, all = [], sort = "newest", run = 0;
    const pull = async () => {
      const r = run; let n, t;
      if (find) { n = uniq((await api(`channels/${id}/search?q=${E(find)}&page=${page}`)).map(norm), all); t = n.length ? "more" : ""; page++; }
      else {
        const d = await api(`channels/${id}/${tab}?` + [tab === "videos" ? "sort_by=" + sort : "", token ? "continuation=" + E(token) : ""].filter(Boolean).join("&"));
        n = isPl ? (d.playlists || []).filter(x => x.playlistId && !all.some(y => y.playlistId === x.playlistId)) : uniq((d.videos || []).map(norm), all).map(v => ({ ...v, cid: id, channel: v.channel || c.author }));
        t = n.length ? d.continuation || "" : "";
      }
      if (my !== turn || r !== run) return;
      token = t; all = all.concat(n);
      const sorts = tab === "videos" && !find ? `<div class="row gap">${[["newest", "Latest"], ["popular", "Popular"], ["oldest", "Oldest"]].map(([v, x]) => `<button class="chip ${sort === v ? "on" : ""}" data-so="${v}">${x}</button>`).join("")}</div>` : "";
      res.innerHTML = sorts + (all.length ? (isPl ? `<div class="list">${all.map(plCard).join("")}</div>` : `<div class="grid ${isSh ? "shorts" : ""}">${cards(all, { noBy: 1, tall: isSh })}</div>`) : note("Nothing here", "This channel has nothing in this section.")) + (token ? moreBtn : "");
      res.querySelectorAll("[data-so]").forEach(b => { b.onclick = () => { sort = b.dataset.so; token = ""; all = []; run++; res.innerHTML = skel(8); pull().catch(() => { if (my === turn) res.innerHTML = down(); }); }; });
      if ($("mb")) $("mb").onclick = e => { const b = e.target; b.disabled = true; b.textContent = "Loading…"; pull().catch(() => { b.disabled = false; b.textContent = "Load more"; toast("Couldn't load more."); }); };
    };
    try { await pull(); } catch { if (my === turn) res.innerHTML = down(); }
  },
  async playlist(my, [id]) {
    main.innerHTML = skel(6);
    try {
      const d = await api("playlists/" + E(id));
      if (my !== turn) return;
      const a = uniq((d.videos || []).map(norm));
      main.innerHTML = `<h1>${esc(d.title)}</h1><p class="sm gap">${esc(d.author || "")} · ${d.videoCount || a.length} videos</p><div class="list">${cards(a)}</div>`;
    } catch { if (my === turn) main.innerHTML = down(); }
  },
  async subs(my) {
    if (!subs.length) { main.innerHTML = "<h1>Subscriptions</h1>" + note("No subscriptions yet", "Open a channel and press Subscribe. They're saved in this browser."); return; }
    main.innerHTML = "<h1>Subscriptions</h1>" + skel();
    const a = await subFeed(subs);
    if (my !== turn) return;
    main.innerHTML = "<h1>Subscriptions</h1>" + (a.length ? `<div class="grid">${cards(newest(a).slice(0, 120), { ava: 1 })}</div>` : down());
  },
  history() {
    const a = hub.youtubeWatchHistory.filter(v => v && isId(v.id));
    main.innerHTML = "<h1>History</h1>" + (a.length ? `<div class="row gap"><button class="btn" id="ch">Clear history</button></div><div class="list">${cards(a.map(old), { hist: 1 })}</div>` : note("No history yet", "Videos you watch show up here."));
    if ($("ch")) $("ch").onclick = () => { if (!confirm("Clear your watch history and saved positions?")) return; hub.youtubeWatchHistory = []; saveHub(); put(PROG, {}); route(); };
  },
  playlists(my, [id]) {
    const p = id && hub.youtubePlaylists.find(x => x.id === id);
    if (p) {
      const a = p.videos.filter(v => v && isId(v.id));
      main.innerHTML = `<h1>${esc(p.name)}</h1><div class="row gap"><button class="btn" id="dp">Delete playlist</button></div>` + (a.length ? `<div class="list">${cards(a.map(old), { pl: p.id })}</div>` : note("Empty playlist", "Use the ⋮ button on any video to save it here."));
      $("dp").onclick = () => { if (!confirm(`Delete "${p.name}"?`)) return; hub.youtubePlaylists = hub.youtubePlaylists.filter(x => x !== p); saveHub(); location.hash = "#/playlists"; };
      return;
    }
    main.innerHTML = '<h1>Playlists</h1><div class="row gap"><button class="btn" id="np">New playlist</button></div>' + (hub.youtubePlaylists.length ? `<div class="grid">${hub.youtubePlaylists.map(x => `<article class="card"><a class="thumb" href="#/playlists/${E(x.id)}" aria-label="${esc(x.name)}">${isId(x.videos[0]?.id) ? `<img src="${thumb(x.videos[0].id)}" alt="" referrerpolicy="no-referrer">` : ""}<span class="len">${x.videos.length} videos</span></a><div class="meta"><a class="title" href="#/playlists/${E(x.id)}">${esc(x.name)}</a></div></article>`).join("")}</div>` : note("No playlists yet", "Make one, then save videos with the ⋮ button."));
    $("np").onclick = () => { if (newList()) route(); };
  },
  settings() {
    main.innerHTML = `<h1>Settings</h1><div class="set">
      <div><label for="s1"><b>Ad-free player</b><br><span class="sm">Off uses YouTube's own player, which may show ads.</span></label><input id="s1" type="checkbox" ${adFree() ? "checked" : ""}></div>
      <div><label for="s2"><b>Autoplay</b><br><span class="sm">Play the next related video when one ends (ad-free player).</span></label><input id="s2" type="checkbox" ${prefs.autoplay ? "checked" : ""}></div>
      <div><label for="s3" style="width:100%"><b>Backup search key</b> (optional)<br><span class="sm">A free YouTube Data API v3 key, used only if the free servers don't answer. Stays in this browser.</span></label><input id="s3" type="password" autocomplete="off" value="${esc(raw(KEY))}" placeholder="Paste key"><button class="btn" id="s4">Save</button></div>
      <div><p class="sm">Videos, search and comments come from free third-party servers (Invidious), so what you search and watch is sent to them. Subscriptions, history and playlists stay in this browser. Not made by or connected with YouTube or Google.</p></div></div>`;
    $("s1").onchange = e => { try { localStorage.setItem(ADFREE, e.target.checked ? "1" : "0"); } catch {} };
    $("s2").onchange = e => { prefs.autoplay = e.target.checked; put(PREF, prefs); };
    $("s4").onclick = () => { try { const v = $("s3").value.trim(); if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); toast(v ? "Key saved" : "Key removed"); } catch {} };
  },
  watch
};

/* ---------- Streaming player (Shaka, loaded only when a video is opened) ---------- */
const SHAKA = "https://cdnjs.cloudflare.com/ajax/libs/shaka-player/4.11.2/";
let shakaP = null;
function loadShaka() {
  if (shakaP) return shakaP;
  const add = (tag, o) => new Promise((ok, no) => { const e = document.createElement(tag); Object.assign(e, { crossOrigin: "anonymous" }, o); e.onload = ok; e.onerror = no; document.head.append(e); });
  shakaP = Promise.all([add("script", { src: SHAKA + "shaka-player.ui.min.js", integrity: "sha384-H+vxF736ONNCqQKsBbb0BcBGvn8YNX36DKSQvUeNm2W6oRqwACq2ImHnQhW1cqi2" }), add("link", { rel: "stylesheet", href: SHAKA + "controls.min.css", integrity: "sha384-JCucMPOUkSCLwfGmUvWst6ynmcMYnGlA/xELrQS7yMCA1sh7B52l18CbZ2HXaQjT" })]).then(() => { window.shaka.polyfill.installAll(); if (!window.shaka.Player.isBrowserSupported()) throw new Error("unsupported"); });
  shakaP.catch(() => { shakaP = null; });
  return shakaP;
}

/* ---------- Watch page ---------- */
async function watch(my, [id]) {
  if (!isId(id)) { main.innerHTML = note("Video not found", "That link doesn't look right."); return; }
  const k = known.get(id) || hub.youtubeWatchHistory.find(x => x.id === id) || { title: "Loading…" };
  main.innerHTML = `<div class="watch"><div><div class="player" id="pl"></div><p class="sm" id="ps" role="status" style="margin-top:8px"></p><h1 id="vt">${esc(k.title)}</h1><div class="row"><div class="owner" id="ow"></div><div class="row"><button class="btn" data-menu="${id}">${icon("save")}Save</button><button class="btn" id="sw"></button><a class="btn" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">${icon("out")}YouTube</a></div></div><div id="vd"></div><div id="vc"></div></div><aside class="rel" id="vr" aria-label="Related videos"></aside></div>`;
  let d = null, mode = adFree() ? "free" : "embed", next = "", v = null, a = null, ui = null, ply = null, loads = 0, tries = 0, lastSave = 0, stalled = false;
  const say = m => { if (my === turn) $("ps").textContent = m || ""; };
  const label = () => { $("sw").textContent = mode === "free" ? "YouTube player" : "Ad-free player"; };
  const keep = () => {
    if (!v || !(v.currentTime > 0)) return;
    const p = progress(); p[id] = { seconds: Math.floor(v.currentTime), duration: Math.floor(v.duration || 0), updatedAt: Date.now() }; put(PROG, p);
  };
  const kill = () => {
    loads++;
    if (!v) return;
    keep();
    const V = v, A = a, U = ui, P = ply; v = a = ui = ply = null;
    if (U || P) { V.onended = V.onpause = V.ontimeupdate = V.onvolumechange = V.onratechange = null; V.pause(); (U || P).destroy().catch(() => {}); return; }
    for (const m of [V, A]) { m.onerror = m.onpause = m.onplay = m.onplaying = m.ontimeupdate = m.oncanplay = m.onwaiting = null; m.pause(); m.removeAttribute("src"); m.load(); }
  };
  stop = () => { kill(); stop = () => {}; };
  const embed = m => {
    kill(); mode = "embed"; label(); say(m);
    $("pl").innerHTML = `<iframe title="Video player" src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  };
  const resume = () => { const s = (progress()[id] || {}).seconds || 0; return s > 5 && s < (x0().len || 1e9) - 10 ? s : undefined; };
  const x0 = () => norm(d) || {};
  const ended = () => { keep(); if (prefs.autoplay && next && my === turn) location.hash = "#/watch/" + next; };
  /* The service spreads streams over several machines; a fresh start often lands on a working one. */
  const again = () => { keep(); if (++tries < 3) free(); else legacy(); };
  const free = async () => {
    if (d.liveNow) { embed("Live videos use YouTube's player, so they may show ads."); return; }
    kill(); mode = "free"; label(); say("");
    const mine = loads, gone = () => mine !== loads || my !== turn;
    try {
      await loadShaka();
      if (gone()) return;
      const box = document.createElement("div"), V = v = document.createElement("video");
      box.className = "shk"; V.playsInline = true; V.poster = thumb(id, "hqdefault"); V.autoplay = true;
      box.append(V); $("pl").replaceChildren(box);
      const P = ply = new window.shaka.Player();
      await P.attach(V);
      if (gone()) return;
      P.configure({ abr: { defaultBandwidthEstimate: 4e6, restrictions: { maxHeight: 1080 } }, streaming: { bufferingGoal: 30, rebufferingGoal: 1, bufferBehind: 30, retryParameters: { maxAttempts: 2, baseDelay: 400, timeout: 12000 } }, manifest: { retryParameters: { timeout: 10000, maxAttempts: 2 } } });
      const O = ui = new window.shaka.ui.Overlay(P, box, V);
      O.configure({ controlPanelElements: ["play_pause", "mute", "volume", "time_and_duration", "spacer", "overflow_menu", "fullscreen"], overflowMenuButtons: ["captions", "quality", "playback_rate", "picture_in_picture", "loop"], addBigPlayButton: false, enableKeyboardPlaybackControls: false, seekBarColors: { base: "rgba(255,255,255,.25)", buffered: "rgba(255,255,255,.45)", played: "#e0334c" } });
      try { const l = load(PREF, {}).vol; if (l >= 0 && l <= 1) V.volume = l; } catch {}
      P.addEventListener("error", e => { if (e.detail && e.detail.severity === 2 && !gone()) again(); });
      V.onpause = keep; V.onended = ended;
      V.ontimeupdate = () => { if (Date.now() - lastSave > 5000) { lastSave = Date.now(); keep(); } };
      V.onvolumechange = () => { prefs.vol = V.volume; put(PREF, prefs); };
      await P.load(`${best}/api/manifest/dash/id/${id}?local=true&unique_res=1${tries ? "&t=" + tries : ""}`, resume());
      if (gone()) return;
      V.play().catch(() => {});
      (d.captions || []).slice(0, 12).forEach(c => { if (/^\/api\/v1\/captions\//.test(c.url || "")) P.addTextTrackAsync(best + c.url, c.language_code || "und", "subtitles", "text/vtt", "", c.label).catch(() => {}); });
    } catch (err) { if (!gone()) { if (window.shaka?.Player && err && err.category === 1) again(); else legacy(); } }
  };
  /* Fallback for when streaming is unavailable: separate video and sound, kept in step. */
  const legacy = () => {
    const has = t => (d?.adaptiveFormats || []).some(x => String(x.itag) === t);
    const vi = ["298", "136", "135", "134", "133", "160"].find(has), au = ["140", "139"].find(has);
    if (!vi || !au || d.liveNow) { embed("This video needs YouTube's player, so it may show ads."); return; }
    kill(); mode = "free"; stalled = false; label(); say("");
    const src = t => `${best}/latest_version?id=${id}&itag=${t}&local=true`;
    const V = v = document.createElement("video"), A = a = new Audio();
    V.controls = true; V.playsInline = true; V.poster = thumb(id, "hqdefault"); A.preload = "auto";
    $("pl").replaceChildren(V);
    const sync = () => { if (Math.abs(A.currentTime - V.currentTime) > .4) A.currentTime = V.currentTime; };
    V.onerror = A.onerror = () => { if (v === V) embed("The ad-free player couldn't load this one, so it may show ads."); };
    V.onloadedmetadata = () => { const s = (progress()[id] || {}).seconds || 0; if (s > 5 && s < V.duration - 10) V.currentTime = s; V.play().catch(() => {}); };
    V.onplay = V.onplaying = () => { sync(); A.play().catch(() => {}); };
    V.onpause = () => { if (!stalled) A.pause(); keep(); };
    V.onwaiting = () => A.pause();
    V.onseeking = () => { A.currentTime = V.currentTime; };
    V.onratechange = () => { A.playbackRate = V.playbackRate; };
    V.onvolumechange = () => { A.volume = V.volume; A.muted = V.muted; };
    V.ontimeupdate = () => { if (!V.paused && !A.paused) sync(); if (Date.now() - lastSave > 5000) { lastSave = Date.now(); keep(); } };
    V.onended = () => { A.pause(); ended(); };
    A.onwaiting = () => { if (v === V && !V.paused) { stalled = true; V.pause(); } };
    A.oncanplay = () => { if (v === V && stalled) { stalled = false; V.play().catch(() => {}); } };
    A.src = src(au); V.src = src(vi);
  };
  $("sw").onclick = () => { if (mode === "free") embed("YouTube's player may show ads."); else if (d) free(); };
  if (mode === "embed") embed(""); else { label(); say("Loading…"); }
  try { d = await api("videos/" + id); } catch {
    if (my !== turn) return;
    if (mode === "free") embed("The video servers didn't answer, so this is YouTube's player. It may show ads.");
    if (k.title === "Loading…") $("vt").textContent = "Video";
    return;
  }
  if (my !== turn) return;
  const x = norm(d);
  if (!x) return;
  known.set(id, x);
  hub.youtubeWatchHistory = [{ id, title: x.title, channel: x.channel, cid: x.cid, thumb: thumb(id), duration: x.len, updatedAt: Date.now() }, ...hub.youtubeWatchHistory.filter(z => z.id !== id)].slice(0, 200);
  saveHub();
  document.title = x.title + " - Classroom Hub"; $("vt").textContent = x.title;
  if (mode === "free") free();
  const C = { id: x.cid, name: x.channel, ava: x.ava };
  $("ow").innerHTML = isChan(C.id) ? `<a href="#/channel/${C.id}" tabindex="-1" aria-hidden="true">${ava(C.ava, 42)}</a><div><a href="#/channel/${C.id}"><b>${esc(C.name)}</b></a><span class="sm">${d.subCountText ? esc(d.subCountText.replace(/ subscribers?$/, "")) + " subscribers" : ""}</span></div>${subBtn(C)}` : `<b>${esc(C.name)}</b>`;
  const day = x.pub ? new Date(x.pub * 1000).toLocaleDateString(undefined, { dateStyle: "medium" }) : "";
  $("vd").innerHTML = `<div class="box shut"><b>${[x.views ? x.views.toLocaleString() + " views" : "", day, d.likeCount ? short(d.likeCount) + " likes" : ""].filter(Boolean).join(" · ")}</b><div class="txt">${links(d.description || "")}</div><button style="font-weight:600;margin-top:8px" id="dm" ${d.description ? "" : "hidden"}>Show more</button></div>`;
  $("dm").onclick = e => { e.target.textContent = e.target.parentNode.classList.toggle("shut") ? "Show more" : "Show less"; };
  const rel = uniq((d.recommendedVideos || []).map(norm));
  next = rel[0]?.id || "";
  $("vr").innerHTML = cards(rel);
  let tok = "", all = [];
  const com = async () => {
    const c = await api("comments/" + id + (tok ? "?continuation=" + E(tok) : ""));
    if (my !== turn) return;
    all = all.concat(c.comments || []); tok = c.continuation || "";
    $("vc").innerHTML = `<h2 style="margin-top:26px;font-size:18px">${c.commentCount ? c.commentCount.toLocaleString() + " comments" : "Comments"}</h2><div class="cmts">${all.map(m => `<div class="cmt">${ava(pic(m.authorThumbnail) || avatarOf(m.authorThumbnails), 38)}<div><span class="sm">${isChan(m.authorId) ? `<a href="#/channel/${m.authorId}"><b>${esc(m.author)}</b></a>` : `<b>${esc(m.author)}</b>`} · ${esc(m.publishedText || "")}${m.isPinned ? " · Pinned" : ""}</span><div style="white-space:pre-wrap">${links(m.content || "")}</div><span class="sm">${m.likeCount ? short(m.likeCount) + " likes" : ""}</span></div></div>`).join("")}</div>${tok ? '<div class="center"><button class="btn" id="cm">More comments</button></div>' : ""}`;
    if ($("cm")) $("cm").onclick = e => { const b = e.target; b.disabled = true; com().catch(() => { b.disabled = false; toast("Couldn't load more."); }); };
  };
  com().catch(() => { if (my === turn) $("vc").innerHTML = '<p class="sm" style="margin-top:24px">Comments are off or unavailable.</p>'; });
}

/* ---------- Save menu, subscribe, search box ---------- */
function newList() {
  const n = (prompt("Playlist name") || "").trim().slice(0, 50);
  if (!n) return null;
  let p = hub.youtubePlaylists.find(x => String(x.name).toLowerCase() === n.toLowerCase());
  if (!p) { p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: n, videos: [] }; hub.youtubePlaylists.push(p); saveHub(); }
  return p;
}
function addTo(p, id) {
  const v = known.get(id);
  if (!v || !p) return;
  if (!p.videos.some(x => x.id === id)) { p.videos.push({ id, title: v.title, channel: v.channel, cid: v.cid, thumb: thumb(id), duration: v.len }); saveHub(); }
  toast("Saved to " + p.name);
}
const closeMenu = () => document.querySelector(".menu")?.remove();
document.addEventListener("click", e => {
  if (e.target.closest(".menu")) return;
  closeMenu();
  if (!e.target.closest("#form")) hideS();
  const m = e.target.closest("[data-menu]");
  if (m) {
    const id = m.dataset.menu, d = document.createElement("div");
    const add = (t, f) => { const b = document.createElement("button"); b.textContent = t; b.onclick = () => { closeMenu(); f(); }; d.append(b); };
    d.className = "menu";
    if (m.dataset.pl) add("Remove from playlist", () => { const p = hub.youtubePlaylists.find(x => x.id === m.dataset.pl); if (p) p.videos = p.videos.filter(x => x.id !== id); saveHub(); route(); });
    if ("hist" in m.dataset) add("Remove from history", () => { hub.youtubeWatchHistory = hub.youtubeWatchHistory.filter(x => x.id !== id); saveHub(); route(); });
    hub.youtubePlaylists.forEach(p => add("Save to " + p.name, () => addTo(p, id)));
    add("New playlist…", () => addTo(newList(), id));
    add("Copy link", () => navigator.clipboard.writeText("https://youtu.be/" + id).then(() => toast("Link copied"), () => toast("Couldn't copy")));
    document.body.append(d);
    const r = m.getBoundingClientRect();
    d.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - d.offsetWidth - 8)) + "px";
    d.style.top = scrollY + (r.bottom + d.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - d.offsetHeight) : r.bottom + 4) + "px";
    d.firstChild.focus({ preventScroll: true });
    return;
  }
  const s = e.target.closest("[data-sub]");
  if (s) {
    const id = s.dataset.sub, on = !subbed(id);
    subs = on ? [...subs, { id, name: s.dataset.name, ava: s.dataset.ava }] : subs.filter(x => x.id !== id);
    put(SUBS, subs); feed = null;
    document.querySelectorAll(`[data-sub="${id}"]`).forEach(b => { b.textContent = on ? "Subscribed" : "Subscribe"; b.classList.toggle("main", !on); });
    side();
  }
  if (e.target.closest("[data-retry]")) route();
  const h = e.target.closest('a[href="#/"]');
  if (h) { feed = null; if (/^#?\/?$/.test(location.hash)) { e.preventDefault(); route(); } }
});
document.addEventListener("keydown", e => {
  const V = document.querySelector("#pl video");
  if (!V || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input,select,textarea,.menu")) return;
  const k = e.key.toLowerCase(), press = { k: 1, j: 1, l: 1, m: 1, f: 1, arrowleft: 1, arrowright: 1 }[k] || (k === " " && !e.target.closest("button,a"));
  if (!press) return;
  if (e.target.closest(".shaka-controls-container") && k.startsWith("arrow")) return;
  e.preventDefault();
  if (k === "k" || k === " ") V.paused ? V.play().catch(() => {}) : V.pause();
  else if (k === "m") V.muted = !V.muted;
  else if (k === "f") document.fullscreenElement ? document.exitFullscreen() : (document.querySelector(".shk") || V).requestFullscreen?.();
  else V.currentTime = Math.max(0, V.currentTime + { j: -10, l: 10, arrowleft: -5, arrowright: 5 }[k]);
});
let sT, sel = -1;
function hideS() { clearTimeout(sT); $("suggest").hidden = true; sel = -1; }
function go(q) {
  q = q.trim(); hideS(); $("q").blur();
  if (!q) return;
  const id = videoId(q), ch = (q.match(/youtube\.com\/channel\/(UC[\w-]{22})/) || [])[1];
  const to = id ? "#/watch/" + id : ch ? "#/channel/" + ch : "#/search?q=" + E(q);
  if (location.hash === to) route(); else location.hash = to;
}
$("form").onsubmit = e => { e.preventDefault(); const o = $("suggest").hidden ? null : $("suggest").children[sel]; go(o ? o.textContent : $("q").value); };
$("q").oninput = () => {
  clearTimeout(sT);
  const q = $("q").value.trim();
  if (q.length < 2 || videoId(q)) { hideS(); return; }
  sT = setTimeout(async () => {
    try {
      const d = await api("search/suggestions?q=" + E(q));
      if ($("q").value.trim() !== q || document.activeElement !== $("q")) return;
      sel = -1;
      $("suggest").innerHTML = (d.suggestions || []).slice(0, 9).map(s => `<button type="button">${esc(decode(s))}</button>`).join("");
      $("suggest").hidden = !$("suggest").children.length;
    } catch {}
  }, 220);
};
$("suggest").onclick = e => { const b = e.target.closest("button"); if (b) { $("q").value = b.textContent; go(b.textContent); } };
$("q").onkeydown = e => {
  const c = [...$("suggest").children];
  if (e.key === "Escape") hideS();
  else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && c.length && !$("suggest").hidden) {
    e.preventDefault();
    sel = e.key === "ArrowDown" ? (sel + 1) % c.length : (sel <= 0 ? c.length : sel) - 1;
    c.forEach((b, i) => b.classList.toggle("on", i === sel));
  }
};
document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeMenu();
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("q").focus(); $("q").select(); }
});

/* ---------- Menu ---------- */
const B = document.body.classList;
B.toggle("mini", prefs.mini ?? innerWidth < 1300);
$("burger").onclick = () => { if (B.contains("theater")) B.toggle("drawer"); else { B.toggle("mini"); prefs.mini = B.contains("mini"); put(PREF, prefs); } };
$("shade").onclick = () => B.remove("drawer");

/* ---------- Routing ---------- */
async function route() {
  const my = ++turn;
  stop(); closeMenu(); hideS();
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?"), [name, ...rest] = path.split("/");
  document.title = "Classroom Hub";
  B.toggle("theater", name === "watch"); B.remove("drawer");
  if (name !== "search") $("q").value = "";
  side(); scrollTo(0, 0);
  const page = Object.hasOwn(pages, name) ? pages[name] : pages.home;
  try { await page(my, rest.map(decodeURIComponent), new URLSearchParams(qs || "")); }
  catch (err) { console.error(err); if (my === turn) main.innerHTML = down(); }
}
addEventListener("hashchange", route);
route();
})();
