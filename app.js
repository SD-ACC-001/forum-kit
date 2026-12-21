/* FORUM KIT — app */
(() => {
"use strict";

const CFG = window.FK_CONFIG || {};
const DEMO = !CFG.API_URL;
const SITE = (CFG.SITE_URL || (location.origin + location.pathname)).replace(/#.*$/, "");
const VERSION = "1.3.0";

/* ---------------- reference data ---------------- */
/* Departments and categories. Codes are printed on tags: add new ones freely, never rename a code in use. */
const DEPTS = [
  ["TECH", "Technical", [["LX","Lighting"],["SND","Sound"],["RF","Radio mics"],["VID","Video"],["COM","Comms"],["PWR","Power & distro"],["RIG","Rigging"],["STG","Staging"]]],
  ["IT", "IT & network", [["IT","Computers & devices"],["NET","Network"]]],
  ["FOH", "Front of house", [["POS","Tills & card machines"],["FOH","Front of house"]]],
  ["BAR", "Bar & café", [["BAR","Bar & café"]]],
  ["BLD", "Building & safety", [["FAC","Facilities & tools"],["SAF","Safety equipment"]]],
  ["PROD", "Production stock", [["PRP","Props"],["WAR","Wardrobe"],["FUR","Furniture"]]]
];
const CATS = Object.fromEntries(DEPTS.flatMap(([d, , cs]) => cs.map(([c, n]) => [c, [n, "", d]])));
const deptOf = cat => CATS[cat]?.[2] || "";
const DEPTNAME = Object.fromEntries(DEPTS.map(([d, n]) => [d, n]));
/* dept chips, then the categories inside the chosen dept; dataset keys let the same block serve Kit and Labels */
function catChips(st, dk, ck){
  const used = new Set(items().map(i => i.cat));
  const depts = DEPTS.filter(([d]) => [...used].some(c => deptOf(c) === d));
  let h = depts.length > 1 ? `<div class="chips">${[["ALL","All"], ...depts.map(([d, n]) => [d, n])].map(([d, n]) => `<button class="chip ${(st.dept || "ALL") === d ? "on" : ""}" data-${dk}="${d}">${esc(n)}</button>`).join("")}</div>` : "";
  const cats = Object.keys(CATS).filter(c => used.has(c) && (!st.dept || st.dept === "ALL" || deptOf(c) === st.dept));
  if (cats.length > 1) h += `<div class="chips">${["ALL", ...cats].map(c => `<button class="chip ${st.cat === c ? "on" : ""}" data-${ck}="${c}">${c === "ALL" ? "All" : esc(CATS[c][0])}</button>`).join("")}</div>`;
  return h;
}
const catOk = (st, i) => (st.cat === "ALL" || i.cat === st.cat) && (!st.dept || st.dept === "ALL" || deptOf(i.cat) === st.dept);
const ST = {store:["In store","var(--mute)"],rig:["In rig","var(--info)"],out:["Checked out","var(--out)"],fault:["Fault","var(--bad)"],missing:["Missing","var(--warn)"],retired:["Retired","var(--line2)"]};
const LOCDEF = (CFG.LOCATIONS || []).filter(l => l && l.code && l.name).map(l => ({code:String(l.code).toUpperCase(), name:String(l.name)}));
const LOCS = LOCDEF.map(l => l.name);
const locByCode = c => LOCDEF.find(l => l.code === String(c || "").toUpperCase());
const locByName = n => LOCDEF.find(l => l.name === n);
const locUrl = code => SITE + "#loc-" + code;
const locBar = code => "LOC-" + code;
const ACT_COL = {fault:"#ff4d4d",fix:"#16b37a",out:"#8b5cf6",in:"#3d8bff",pat:"#ca8a04",loler:"#f97316",move:"#00a3c4",audit:"#0d9488",add:"#64748b",edit:"#64748b",show:"#ff2d78",import:"#64748b"};

/* ---------------- tiny helpers ---------------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const ls = {get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }, del(k){ try { localStorage.removeItem(k); } catch(e){} }};
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const stamp = () => { const d = new Date(); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const parseD = s => { if (!s) return null; const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], m[2]-1, +m[3]) : null; };
const parseT = s => { const m = String(s||"").match(/^(\d{4})-(\d{2})-(\d{2})T?(\d{2})?:?(\d{2})?:?(\d{2})?/); return m ? new Date(+m[1], m[2]-1, +m[3], +(m[4]||0), +(m[5]||0), +(m[6]||0)) : null; };
const uk = s => { const d = parseD(s); return d ? d.toLocaleDateString("en-GB") : "—"; };
const ukT = s => { const d = parseT(s); return d ? d.toLocaleString("en-GB", {day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit"}) : "—"; };
function ago(s){ const d = parseT(s); if (!d) return "—"; const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return "just now"; if (m < 60) return m + " min ago"; const h = Math.round(m/60); if (h < 24) return h + " h ago";
  const dd = Math.round(h/24); return dd < 8 ? dd + " d ago" : d.toLocaleDateString("en-GB"); }
function due(last, every){ every = +every; if (!every) return null; const l = parseD(last);
  if (!l) return {date:"", days:-1, state:"over", never:true};
  const d = new Date(l); d.setMonth(d.getMonth() + every); const days = Math.round((d - today())/864e5);
  return {date: iso(d), days, state: days < 0 ? "over" : days <= 30 ? "soon" : "ok"}; }
const pat = i => due(i.patLast, i.patEvery), loler = i => due(i.lolerLast, i.lolerEvery);
const COMPC = {over:"var(--bad)", soon:"var(--warn)", ok:"var(--ok)"};
const statusForLoc = l => /^rig\b/i.test(l || "") ? "rig" : "store";
function toast(t, ms = 2600){ const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), ms); }
function qrSvg(text){ try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({cellSize:4, margin:0, scalable:true}); } catch(e){ return ""; } }
const tagUrl = id => SITE + "#" + id;
/* Code 128 (set B) as SVG. Scales to any width; keep quiet zones on the label. */
const C128 = "212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112".split(",");
function barSvg(text, {h = 40, quiet = 10} = {}){
  const s = String(text || "").replace(/[^\x20-\x7e]/g, "");
  if (!s) return "";
  const codes = [104, ...[...s].map(ch => ch.charCodeAt(0) - 32)];
  const sum = codes.reduce((a, c, i) => a + c * (i || 1), 0) % 103;
  const pats = [...codes, sum].map(c => C128[c]).concat(C128[106]);
  let x = quiet, rects = "";
  pats.forEach(p => [...p].forEach((w, k) => { w = +w; if (k % 2 === 0) rects += `M${x} 0h${w}v${h}h-${w}z`; x += w; }));
  const W = x + quiet;
  return `<svg class="bc" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${W}" height="${h}" fill="#fff"/><path d="${rects}" fill="#000"/></svg>`;
}
const ico = it => `<span class="cat">${esc(it.cat || "—")}</span>`;
const pill = st => `<span class="status"><i class="dot" style="background:${ST[st]?.[1] || "var(--mute)"}"></i>${esc(ST[st]?.[0] || st)}</span>`;
const CHEV = `<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;

/* ---------------- state ---------------- */
const S = {
  items: {}, shows: {}, log: [], loaded: false, lastSync: null, online: navigator.onLine,
  me: ls.get("fk_me", null),
  queue: ls.get("fk_queue", []),
  kit: {dept:"ALL", cat:"ALL", loc:"", f:"", q:""},
  ctx: null,      // {type:'show', id, key:'out'|'back'} or {type:'audit', loc, found:{}, stray:{}}
  hist: {}
};
const items = () => Object.values(S.items).sort((a,b) => a.id.localeCompare(b.id, "en", {numeric:true}));
const active = () => items().filter(i => i.status !== "retired");

/* ---------------- shared state changes (mirrors the server) ---------------- */
function applyOp(st, op, byName){
  const t = stamp();
  if (op.a === "update"){
    const id = op.id.toUpperCase();
    const cur = st.items[id] ? clone(st.items[id]) : {id};
    Object.entries(op.set || {}).forEach(([k, v]) => cur[k] = v == null ? "" : String(v));
    if (op.set && op.set.faultText){ cur.faultBy = byName; cur.faultAt = op.set.faultAt || t; }
    cur.updatedAt = t; cur.updatedBy = byName;
    st.items[id] = cur;
    if (op.log) st.log.unshift({time:t, id, action:op.log.action, detail:op.log.detail, by:byName});
  } else if (op.a === "show"){
    const s = st.shows[op.show.id] ? clone(st.shows[op.show.id]) : {id:op.show.id, items:[], out:{}, back:{}};
    ["name","company","dates"].forEach(k => { if (k in op.show) s[k] = op.show[k]; });
    if (Array.isArray(op.show.items)) s.items = op.show.items.slice();
    st.shows[s.id] = s;
  } else if (op.a === "tick"){
    const s = st.shows[op.show]; if (!s) return;
    const n = clone(s); n[op.key] ||= {};
    if (op.on){ n[op.key][op.item] = t; if (!n.items.includes(op.item)) n.items.push(op.item); } else delete n[op.key][op.item];
    st.shows[n.id] = n;
  } else if (op.a === "import"){
    (op.items || []).forEach(i => st.items[i.id] = i); (op.shows || []).forEach(s => st.shows[s.id] = s);
  }
}

/* ---------------- API ---------------- */
const api = {
  async all(){
    if (DEMO){
      let d = ls.get("fk_demo", null);
      if (!d){ const r = await fetch("seed.json"); const j = await r.json(); d = {items:{}, shows:{}, log:[]}; j.items.forEach(i => d.items[i.id] = i); j.shows.forEach(s => d.shows[s.id] = s); d.log = j.log || []; ls.set("fk_demo", d); }
      return {items:Object.values(d.items), shows:Object.values(d.shows), log:d.log.slice(0, 400)};
    }
    const r = await fetch(CFG.API_URL + "?a=all&t=" + Date.now(), {cache:"no-store"});
    const j = await r.json(); if (!j.ok) throw new Error(j.error || "Server error"); return j;
  },
  async hist(id){
    if (DEMO){ return (ls.get("fk_demo", {log:[]}).log || []).filter(l => l.id === id); }
    const r = await fetch(CFG.API_URL + "?a=hist&id=" + encodeURIComponent(id) + "&t=" + Date.now(), {cache:"no-store"});
    const j = await r.json(); return j.log || [];
  },
  async post(body){
    if (DEMO){
      const d = ls.get("fk_demo", {items:{}, shows:{}, log:[]});
      const ops = body.a === "batch" ? body.ops : [body];
      ops.forEach(op => applyOp(d, op, S.me?.name || "Demo"));
      d.log = d.log.slice(0, 2000); ls.set("fk_demo", d);
      return body.a === "batch" ? {ok:true, results:ops.map(o => ({ok:true, qid:o.qid}))} : {ok:true, user:S.me};
    }
    const r = await fetch(CFG.API_URL, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({...body, token:S.me?.token})});
    return r.json();
  }
};

/* ---------------- loading & sync ---------------- */
function ingest(j){
  const it = {}; (j.items || []).forEach(i => it[i.id] = i);
  const sh = {}; (j.shows || []).forEach(s => sh[s.id] = s);
  const st = {items:it, shows:sh, log:(j.log || []).slice()};
  // re-apply changes still waiting to be sent, so the screen never jumps backwards
  S.queue.forEach(op => applyOp(st, op, S.me?.name || "You"));
  S.items = st.items; S.shows = st.shows; S.log = st.log;
  S.loaded = true; S.lastSync = new Date();
  ls.set("fk_cache", {items:Object.values(S.items), shows:Object.values(S.shows), log:S.log.slice(0, 400), at:Date.now()});
}
async function refresh(quiet){
  try { const j = await api.all(); ingest(j); S.online = true; setSync(); if (!sheetOpen()) render(); }
  catch(e){ S.online = false; setSync(); if (!S.loaded){ const c = ls.get("fk_cache", null); if (c){ ingest(c); render(); } else $("#view").innerHTML = `<div class="card" style="margin-top:24px"><h2>Can't reach the kit database</h2><p>Check your signal and try again.</p><button class="btn pri" onclick="location.reload()">Retry</button></div>`; } if (!quiet) toast("Offline — showing the last copy"); }
}
function setSync(){
  const dot = $("#syncDot"), t = $("#syncTxt"), q = S.queue.length;
  dot.className = "dot" + (q ? "" : S.online ? " live" : " bad");
  t.textContent = DEMO ? "Demo" : q ? `${q} waiting to send` : S.online ? "Live" : "Offline";
}
function queueOp(op){
  op.qid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  applyOp(S, op, S.me?.name || "You");
  S.queue.push(op); ls.set("fk_queue", S.queue); setSync(); render(); flush();
}
let flushing = false;
async function flush(){
  if (flushing || !S.queue.length) return;
  if (!DEMO && !tokenOk()){ setSync(); return; }
  flushing = true;
  const ops = S.queue.slice(0, 40);
  try {
    const r = await api.post({a:"batch", ops});
    if (r.auth === false){ S.me && (S.me.token = null); ls.set("fk_me", S.me); toast("Sign in again to send your changes"); flushing = false; return signIn(); }
    if (!r.ok) throw new Error(r.error);
    const done = new Set((r.results || []).map(x => x.qid || null));
    const failed = (r.results || []).filter(x => !x.ok);
    S.queue = S.queue.filter(o => !ops.find(p => p.qid === o.qid));
    ls.set("fk_queue", S.queue);
    if (failed.length) toast("Not saved: " + failed[0].error, 4000);
    S.online = true; flushing = false; setSync();
    if (S.queue.length) return flush();
    refresh(true);
  } catch(e){ S.online = false; flushing = false; setSync(); }
}
addEventListener("online", () => { S.online = true; flush(); refresh(true); });
addEventListener("offline", () => { S.online = false; setSync(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden){ flush(); refresh(true); } });
setInterval(() => { if (!document.hidden){ if (S.queue.length) flush(); else refresh(true); } }, 20000);

/* ---------------- sign in (NK Google accounts) ---------------- */
function jwt(t){ try { return JSON.parse(decodeURIComponent(escape(atob(t.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))))); } catch(e){ return {}; } }
const tokenOk = () => !!(S.me && S.me.token && S.me.exp * 1000 > Date.now() + 60000);
let gisReady = false, waiters = [];
function initGis(){
  if (DEMO || gisReady || !window.google?.accounts?.id || !CFG.CLIENT_ID) return;
  google.accounts.id.initialize({client_id:CFG.CLIENT_ID, callback:onCred, auto_select:true, hd:CFG.DOMAIN, itp_support:true, cancel_on_tap_outside:true, use_fedcm_for_prompt:true});
  gisReady = true;
}
async function onCred(resp){
  const p = jwt(resp.credential);
  const dom = (CFG.DOMAIN || "").toLowerCase();
  if (dom && p.hd !== dom && !String(p.email || "").toLowerCase().endsWith("@" + dom)){ toast("Use your @" + dom + " account", 4000); return; }
  S.me = {name:p.name || p.email, email:p.email, picture:p.picture || "", token:resp.credential, exp:p.exp, admin:S.me?.admin || false};
  ls.set("fk_me", S.me);
  try { const r = await api.post({a:"whoami"}); if (r.ok){ S.me.admin = !!r.user.admin; ls.set("fk_me", S.me); } else if (r.auth === false){ toast(r.error || "That account can't make changes", 4000); } } catch(e){}
  paintMe(); closeSheet(); toast("Signed in as " + S.me.name);
  const w = waiters; waiters = []; w.forEach(f => f(true)); flush(); render();
}
function signIn(){
  return new Promise(res => {
    if (DEMO){ S.me = {name:"Demo crew", email:"demo@" + (CFG.DOMAIN || "example.org"), token:"demo", exp:4102444800, admin:true}; ls.set("fk_me", S.me); paintMe(); toast("Demo mode: signed in as Demo crew"); return res(true); }
    waiters.push(res);
    openSheet(`<h3>Sign in to make changes</h3><p class="sub">Anyone can scan and look. To check kit out, log faults or tests, sign in with your <b>@${esc(CFG.DOMAIN)}</b> Google account. You stay signed in on this phone.</p><div id="gbtn"></div><p class="note">No NK account? Ask the tech team to add you.</p>`, () => {
      initGis();
      if (window.google?.accounts?.id){ google.accounts.id.renderButton($("#gbtn"), {type:"standard", theme:"filled_blue", size:"large", shape:"pill", text:"signin_with", width:Math.min(360, innerWidth - 40)}); try { google.accounts.id.prompt(); } catch(e){} }
      else $("#gbtn").innerHTML = `<p>Google sign-in is still loading. Check your signal and try again.</p>`;
    }, () => { const w = waiters; waiters = []; w.forEach(f => f(false)); });
  });
}
async function needAuth(){ if (DEMO && S.me) return true; if (tokenOk()) return true; if (S.me && gisReady){ try { google.accounts.id.prompt(); } catch(e){} } return signIn(); }
function paintMe(){
  const el = $("#meIco");
  if (S.me?.picture) el.innerHTML = `<img src="${esc(S.me.picture)}" alt="">`;
  else el.textContent = S.me ? (S.me.name || "?").split(" ").map(s => s[0]).join("").slice(0, 2).toUpperCase() : "?";
}
window.addEventListener("load", () => setTimeout(initGis, 300));

/* ---------------- views ---------------- */
function vHome(){
  const all = active(), c = k => all.filter(i => i.status === k).length;
  const comps = all.flatMap(i => [pat(i), loler(i)]).filter(Boolean);
  const over = comps.filter(x => x.state === "over").length, soon = comps.filter(x => x.state === "soon").length, ok = comps.length - over - soon;
  const overItems = all.filter(i => [pat(i), loler(i)].some(x => x?.state === "over"));
  const tot = Math.max(comps.length, 1), pct = comps.length ? Math.round(ok / tot * 100) : 100;
  const real = S.log.filter(h => h.action !== "add" && h.action !== "import");
  const feed = (real.length >= 4 ? real : S.log).slice(0, 6);
  const locs = {}; all.forEach(i => { if (i.status === "out") return; const l = i.loc || "Unknown"; (locs[l] ||= {n:0, f:0}); locs[l].n++; if (i.status === "fault" || i.status === "missing") locs[l].f++; });
  const shows = Object.values(S.shows);
  const nf = all.filter(i => i.faultText).length;
  const row = (href, title, sub, right = "", attr = "") => `<a class="row" href="${href}" ${attr}><div class="t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</div><span class="r">${right}</span>${CHEV}</a>`;
  const attn = [
    S.queue.length ? `<button class="row" id="flushNow"><div class="t"><b>${S.queue.length} change${S.queue.length>1?"s":""} waiting to send</b><small>Saved on this phone</small></div><span class="r">Send</span></button>` : "",
    nf ? row("#faults", `<span class="status"><i class="dot" style="background:var(--bad)"></i>${nf} open fault${nf>1?"s":""}</span>`, esc(all.filter(i => i.faultText).slice(0, 3).map(i => i.name).join(", "))) : "",
    overItems.length ? row("#kit", `<span class="status"><i class="dot" style="background:var(--warn)"></i>${overItems.length} overdue PAT / LOLER</span>`, esc(overItems.slice(0, 3).map(i => i.name).join(", ")), "", 'data-filter="due"') : "",
    c("missing") ? row("#kit", `${c("missing")} missing`, "Not found at last audit", "", 'data-filter="missing"') : "",
    c("out") ? row("#kit", `${c("out")} checked out`, esc([...new Set(all.filter(i => i.status === "out").map(i => i.holder))].join(", ")), "", 'data-filter="out"') : ""
  ].filter(Boolean);
  return `
  <section class="page">
    <h1>Kit status</h1>
    <div class="meta">${all.length} items · ${Object.keys(locs).length} locations${S.lastSync ? " · updated " + S.lastSync.toLocaleTimeString("en-GB", {hour:"2-digit", minute:"2-digit"}) : ""}</div>
    <div class="stats">
      <a href="#kit" data-filter="rig"><b>${c("rig")}</b><small>In rig</small></a>
      <a href="#kit" data-filter="store"><b>${c("store")}</b><small>In store</small></a>
      <a href="#kit" data-filter="out"><b>${c("out")}</b><small>Out</small></a>
      <a href="#faults"><b>${c("fault")}</b><small>Faulty</small></a>
    </div>
  </section>
  <div class="sec"><h2>Needs attention</h2></div>
  <div class="rows">${attn.join("") || `<div class="row"><div class="t"><b>Nothing outstanding</b></div></div>`}</div>
  ${shows.length ? `<div class="sec"><h2>Shows</h2><a href="#shows">All</a></div><div class="rows">${shows.map(sh => row("#show-" + esc(sh.id), esc(sh.name), esc(sh.dates || ""), `${Object.keys(sh.out||{}).length}/${sh.items.length} loaded`)).join("")}</div>` : ""}
  <div class="sec"><h2>Testing</h2></div>
  <div class="card pad"><b>${pct}% in date</b>
    <div class="compbar"><span style="width:${ok/tot*100}%;background:var(--ok)"></span><span style="width:${soon/tot*100}%;background:var(--warn)"></span><span style="width:${over/tot*100}%;background:var(--bad)"></span></div>
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i>${ok} in date</span><span><i class="dot" style="background:var(--warn)"></i>${soon} due in 30 days</span><span><i class="dot" style="background:var(--bad)"></i>${over} overdue</span></div>
  </div>
  <div class="sec"><h2>Locations</h2><a href="#locs">All</a></div>
  <div class="rows">${Object.entries(locs).sort((a, b) => a[0].localeCompare(b[0])).map(([l, v]) => { const L = locByName(l); return `<${L ? `a href="#loc-${esc(L.code)}"` : `button data-loc="${esc(l)}"`} class="row"><div class="t"><b>${esc(l)}</b>${v.f ? `<small>${v.f} need attention</small>` : ""}</div><span class="r">${v.n}</span>${CHEV}</${L ? "a" : "button"}>`; }).join("")}</div>
  <div class="sec"><h2>Recent activity</h2></div>
  <div class="rows"><ul class="feed">${feed.map(h => { const it = S.items[h.id] || {name:h.id}; return `<li><span class="when">${ago(h.time)}</span><div><a href="#${esc(h.id)}">${esc(h.detail)}</a><small>${esc(it.name)} · ${esc(h.by)}</small></div></li>`; }).join("") || "<li>No activity yet.</li>"}</ul></div>
  ${DEMO ? `<p class="note">Demo mode: changes are kept on this device only.</p>` : ""}`;
}

function kitMatch(i){
  const k = S.kit, q = k.q.toLowerCase().trim();
  if (!catOk(k, i)) return false;
  if (k.loc){ const l = i.status === "out" ? "Out: " + (i.holder || "?") : i.loc; if (l !== k.loc) return false; }
  if (k.f === "due" && ![pat(i), loler(i)].some(x => x && x.state !== "ok")) return false;
  if (k.f && k.f !== "due" && i.status !== k.f) return false;
  if (!k.f && i.status === "retired" && !q) return false;
  return !q || [i.id, i.name, i.make, i.model, i.serial, i.barcode, i.loc, i.holder, i.notes].join(" ").toLowerCase().includes(q);
}
function itemRow(i, extra = ""){
  const d = [pat(i), loler(i)].filter(Boolean).sort((a, b) => a.days - b.days)[0];
  return `<a class="it" href="#${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.status === "out" ? i.holder : i.loc)}</small></div><div class="st">${pill(i.status)}${d && d.state !== "ok" ? `<small style="color:${COMPC[d.state]}">${d.state === "over" ? "Test overdue" : "Test due " + uk(d.date)}</small>` : ""}${extra}</div></a>`;
}
function vKit(){
  const list = items().filter(kitMatch), k = S.kit;
  const fname = {due:"Tests due or overdue", out:"Checked out", rig:"In the rig", store:"In store", fault:"Faulty", missing:"Missing", retired:"Retired"};
  const canAudit = k.loc && !k.loc.startsWith("Out:");
  return `
  <div class="search"><input id="q" type="search" placeholder="Search ${items().length} items, tags, serials…" value="${esc(k.q)}" autocomplete="off" aria-label="Search kit" enterkeyhint="search">
  ${catChips(k, "dept", "cat")}</div>
  ${k.loc || k.f ? `<div class="rows" style="margin-top:8px"><div class="row"><div class="t"><b>${esc(k.loc || fname[k.f])}</b><small>${list.length} item${list.length === 1 ? "" : "s"}</small></div><span style="margin-left:auto;display:flex;gap:8px">${canAudit ? `<button class="btn pri" id="auditGo">Audit room</button>` : ""}<button class="btn" id="clrF">Clear</button></span></div></div>` : ""}
  <div class="sec" style="margin-top:16px"><h2>${list.length} item${list.length === 1 ? "" : "s"}</h2><button id="addItem">Add item</button></div>
  <div class="list">${list.slice(0, 400).map(i => itemRow(i)).join("") || `<p style="color:var(--mute)">Nothing matches.</p>`}</div>`;
}

const IC = {
  out:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  in:'<path d="M10 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5M15 8l4 4-4 4M19 12H9"/>',
  move:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  fault:'<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',
  fix:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>',
  pat:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  loler:'<path d="M12 2v6M8 8h8l-1 5H9zM12 13v3"/><circle cx="12" cy="19" r="3"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  print:'<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M6 14h12v7H6z"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>'
};
const actBtn = (k, label, ic = k) => `<button class="act" data-act="${k}"><svg viewBox="0 0 24 24">${IC[ic]}</svg>${label}</button>`;
function compRow(label, d, last){
  if (!d) return `<dt>${label}</dt><dd style="color:var(--mute)">Not required</dd>`;
  return `<dt>${label}</dt><dd><span class="status"><i class="dot" style="background:${COMPC[d.state]}"></i>${d.never ? "Never tested" : d.state === "over" ? "Overdue" : d.state === "soon" ? "Due soon" : "In date"}</span>${d.never ? "" : ` · last ${uk(last)}, next ${uk(d.date)}`}</dd>`;
}
function vItem(id){
  const i = S.items[id];
  if (!i) return `<section class="ihead"><div class="id idbig">${esc(id)}</div><h1>Not registered yet</h1><div class="meta">This tag isn't linked to any kit.</div></section>
    <div class="stack" style="margin-top:16px"><button class="btn pri full" id="claimTag" data-id="${esc(id)}">Register this tag</button><a class="btn full" href="#kit">Back to kit</a></div>`;
  const h = S.hist[id] || S.log.filter(l => l.id === id);
  if (!S.hist[id]) loadHist(id);
  const photo = i.faultPhoto ? `<img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(i.faultPhoto)}&sz=w1200" alt="Fault photo" loading="lazy">` : "";
  return `
  <section class="ihead">
    <div class="idbig">${esc(i.id)}</div>
    <h1>${esc(i.name)}</h1>
    <div class="meta">${esc([i.make, i.model].filter(Boolean).join(" "))}${i.serial ? ` · S/N ${esc(i.serial)}` : ""}</div>
    <div class="tagrow">${pill(i.status)}<span>·</span><span>${esc(CATS[i.cat] ? DEPTNAME[deptOf(i.cat)] + " · " + CATS[i.cat][0] : i.cat)}</span></div>
    <div class="stat"><div><small>Now</small><b>${esc(i.status === "out" ? i.holder : i.loc)}</b></div><div><small>Home</small><b>${esc(i.home || "—")}</b></div><div><small>Last touched</small><b>${ago(i.updatedAt || h[0]?.time)}</b></div></div>
  </section>
  ${i.faultText ? `<div class="faultbox"><b>Fault</b> · <span style="color:var(--mute)">${ago(i.faultAt)}${i.faultBy ? ", " + esc(i.faultBy) : ""}</span><div>${esc(i.faultText)}</div>${photo}</div>` : ""}
  <div class="acts">
    ${i.status === "out" ? actBtn("in", "Check in") : actBtn("out", "Check out")}
    ${actBtn("move", i.status === "out" ? "Check in to…" : "Place")}
    ${i.faultText ? actBtn("fix", "Mark fixed") : actBtn("fault", "Report fault")}
    ${+i.patEvery ? actBtn("pat", "PAT passed") : ""}
    ${+i.lolerEvery ? actBtn("loler", "LOLER passed") : ""}
    ${i.status === "missing" ? actBtn("found", "Found it", "move") : ""}
    ${actBtn("edit", "Edit")}
  </div>
  <div class="grid2">
    <div class="card pad"><h2>Details</h2><dl class="kv">
      ${compRow("PAT", pat(i), i.patLast)}${compRow("LOLER", loler(i), i.lolerLast)}
      ${i.barcode ? `<dt>Barcode</dt><dd>${esc(i.barcode)}</dd>` : ""}
      <dt>Value</dt><dd>${+i.value ? "£" + Number(i.value).toLocaleString("en-GB") : "—"}</dd>
      <dt>Notes</dt><dd>${esc(i.notes || "—")}</dd></dl>
      <div class="qrmini"><div class="q">${qrSvg(tagUrl(i.id))}</div><div><div class="bcmini">${barSvg(i.id)}<div class="bcnum">${esc(i.id)}</div></div><small style="color:var(--mute);font-size:13px">QR code and barcode both read as ${esc(i.id)}.</small><div class="links"><button data-act="print">Print tag</button><button data-act="barcode">${i.barcode ? "Change maker's barcode" : "Link maker's barcode"}</button></div></div></div>
    </div>
    <div class="card"><h2 style="padding:14px 14px 0">History</h2><ul class="feed">${h.slice(0, 60).map(l => `<li><div>${esc(l.detail)}<small>${esc(l.by)} · ${ukT(l.time)}</small></div></li>`).join("") || "<li>No history yet.</li>"}</ul></div>
  </div>`;
}
async function loadHist(id){
  if (loadHist.busy?.[id]) return; (loadHist.busy ||= {})[id] = 1;
  try { S.hist[id] = await api.hist(id); if (route() === id && !sheetOpen()) render(); } catch(e){} finally { delete loadHist.busy[id]; }
}

function vShows(){
  const list = Object.values(S.shows).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  return `<section class="page"><h1>Shows</h1><div class="meta">Pull lists, load-out and get-out</div></section><div class="sec"><h2>All shows</h2><button id="newShow">New show</button></div>
  <div class="rows">${list.map(sh => { const n = sh.items.length || 1, o = Object.keys(sh.out || {}).length, b = Object.keys(sh.back || {}).length;
    return `<a class="row" href="#show-${esc(sh.id)}"><div class="t"><b>${esc(sh.name)}</b><small>${esc([sh.company, sh.dates, sh.items.length + " items"].filter(Boolean).join(" · "))}</small>
    <div class="prog"><span>Loaded</span><div class="bar"><span style="width:${o/n*100}%"></span></div><span>${o}/${sh.items.length}</span><span>Back</span><div class="bar"><span style="width:${b/n*100}%"></span></div><span>${b}/${sh.items.length}</span></div></div>${CHEV}</a>`; }).join("") || `<div class="row"><div class="t"><b>No shows yet</b><small>Create one to build a pull list</small></div></div>`}</div>`;
}
function vShow(id){
  const sh = S.shows[id]; if (!sh) return `<div class="card" style="margin-top:20px">Show not found.</div>`;
  const mode = S.ctx?.type === "show" && S.ctx.id === id ? S.ctx.key : null;
  const rows = sh.items.map(x => S.items[x] || {id:x, name:"Unknown tag", cat:"", status:"missing", loc:"?"});
  const notBack = rows.filter(r => sh.out?.[r.id] && !sh.back?.[r.id]);
  const nOut = Object.keys(sh.out || {}).length, nBack = Object.keys(sh.back || {}).length;
  return `
  ${mode ? `<div class="modebar"><div><b>${mode === "out" ? "Loading out" : "Get-out: checking back in"}</b><small>${mode === "out" ? nOut : nBack}/${sh.items.length} · tap or scan</small></div><span class="sp"><button class="btn" data-scanctx>Scan</button><button class="btn ghost" id="endMode">Done</button></span></div>` : ""}
  <section class="ihead"><div class="idbig">Pull list</div><h1>${esc(sh.name)}</h1><div class="meta">${esc([sh.company, sh.dates].filter(Boolean).join(" · "))}</div>
  <div class="stat"><div><small>On list</small><b>${sh.items.length}</b></div><div><small>Loaded</small><b>${nOut}</b></div><div><small>Back</small><b>${nBack}</b></div></div></section>
  ${!mode ? `<div class="acts"><button class="act" data-mode="out"><svg viewBox="0 0 24 24">${IC.out}</svg>Load out</button><button class="act" data-mode="back"><svg viewBox="0 0 24 24">${IC.in}</svg>Get-out</button><button class="act" id="addToShow"><svg viewBox="0 0 24 24">${IC.plus}</svg>Add kit</button></div>` : ""}
  ${notBack.length && nBack ? `<div class="faultbox" style="margin-top:0"><b>${notBack.length} still not back</b><div>${esc(notBack.map(m => m.id + " " + m.name).join(", "))}</div></div>` : ""}
  <div class="list" style="margin-top:12px">${rows.map(r => {
    const on = mode === "back" ? !!sh.back?.[r.id] : !!sh.out?.[r.id];
    return mode ? `<button class="it" data-tickshow="${esc(r.id)}">${ico(r)}<div class="t"><b>${esc(r.name)}</b><small><span class="id">${esc(r.id)}</span> · ${esc(r.loc)}</small></div><span class="st"><span class="tick ${on ? "on" : ""}">${on ? "✓" : ""}</span></span></button>`
      : itemRow(r, sh.back?.[r.id] ? `<small>Back</small>` : sh.out?.[r.id] ? `<small>Loaded</small>` : "");
  }).join("") || `<div class="it"><div class="t"><b>No kit on this list yet</b><small>Tap Add kit, or start Load out and scan as it goes in the van</small></div></div>`}</div>`;
}

function vFaults(){
  const f = items().filter(i => i.faultText || i.status === "fault").sort((a, b) => (b.faultAt || "").localeCompare(a.faultAt || ""));
  const m = items().filter(i => i.status === "missing");
  return `<section class="page"><h1>Faults</h1><div class="meta">${f.length} open</div></section>
  <div class="list">${f.map(i => `<a class="it" href="#${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small>${esc(i.faultText || "")}</small></div><div class="st"><small>${ago(i.faultAt)}</small><small>${esc(i.faultBy || "")}</small></div></a>`).join("") || `<div class="it"><div class="t"><b>No open faults</b></div></div>`}</div>
  ${m.length ? `<div class="sec"><h2>Missing (${m.length})</h2></div><div class="list">${m.map(i => itemRow(i)).join("")}</div>` : ""}`;
}

function vAudit(){
  const a = S.ctx, exp = active().filter(i => i.loc === a.loc && i.status !== "out");
  const found = exp.filter(i => a.found[i.id]).length, strays = Object.keys(a.stray);
  return `<div class="modebar"><div><b>Auditing ${esc(a.loc)}</b><small>${found}/${exp.length} found${strays.length ? ` · ${strays.length} from elsewhere` : ""}</small></div><span class="sp"><button class="btn" data-scanctx>Scan</button></span></div>
  <div class="bar" style="margin:14px 0"><span style="width:${exp.length ? found/exp.length*100 : 0}%;background:var(--ink)"></span></div>
  <div class="list">${exp.map(i => `<button class="it" data-tickaudit="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span></small></div><span class="st"><span class="tick ${a.found[i.id] ? "on" : ""}">${a.found[i.id] ? "✓" : ""}</span></span></button>`).join("")}
  ${strays.map(id => S.items[id] ? `<div class="it">${ico(S.items[id])}<div class="t"><b>${esc(S.items[id].name)}</b><small>Found here, logged at ${esc(S.items[id].loc)}</small></div><span class="st">${pill("missing").replace("Missing", "Stray")}</span></div>` : "").join("")}</div>
  <div class="stack" style="margin:18px 0"><button class="btn pri full" id="auditEnd">Finish audit</button><button class="btn full" id="auditCancel">Cancel</button></div>`;
}

const LSIZES = {
  l21:{name:"A4 · 21 per sheet", note:"Avery L7160 (63.5 × 38.1 mm). Print at 100%, no fit-to-page.", sheet:true},
  l65:{name:"A4 · 65 per sheet", note:"Avery L7651 (38.1 × 21.2 mm). QR and ID only, sized for radio mic packs and small kit.", sheet:true, small:true},
  p62:{name:"Label printer · 62 × 29 mm", note:"Brother QL with DK-11209 labels, or 62 mm continuous tape cut at 29 mm.", w:62, h:29},
  p57:{name:"Label printer · 57 × 32 mm", note:"Dymo LabelWriter 11354.", w:57, h:32},
  p50:{name:"Label printer · 50 × 25 mm", note:"Zebra and most thermal label printers.", w:50, h:25},
  t24:{name:"Tape · 24 mm", note:"Brother P-touch 24 mm laminated tape, 64 mm long. Best for kit that gets handled hard.", w:64, h:24}
};
S.lbl = Object.assign({kind:"items", size:"l21", bc:true, cat:"ALL", loc:"", q:"", sel:{}, only:false}, ls.get("fk_lbl", {}), {sel:{}, only:false, q:""});
const saveLbl = () => ls.set("fk_lbl", {size:S.lbl.size, bc:S.lbl.bc});
function labelHtml(x, size, bc){
  const isLoc = !!x.code, small = LSIZES[size]?.small;
  const qrText = isLoc ? locUrl(x.code) : tagUrl(x.id), barText = isLoc ? locBar(x.code) : x.id;
  const title = isLoc ? x.name : x.id, sub = isLoc ? "LOCATION · " + x.code : x.name;
  return `<div class="lab${isLoc ? " loc" : ""}"><div class="q">${qrSvg(qrText)}</div><div class="tx"><div class="id">${esc(title)}</div>${small ? "" : `<small>${esc(sub)}</small>${bc ? `<div class="bcw">${barSvg(barText, {h:30, quiet:6})}</div><div class="bcnum">${esc(barText)}</div>` : ""}<em>${esc((CFG.VENUE || "").toUpperCase())}</em>`}</div></div>`;
}
function pageCss(){
  const z = LSIZES[S.lbl.size] || LSIZES.l21;
  let el = document.getElementById("pageCss"); if (!el){ el = document.createElement("style"); el.id = "pageCss"; document.head.appendChild(el); }
  el.textContent = z.sheet ? "@media print{@page{size:A4;margin:0}}" : `@media print{@page{size:${z.w}mm ${z.h}mm;margin:0}}`;
}
function lblPool(){
  const L = S.lbl;
  if (L.kind === "locs") return LOCDEF.map(l => ({...l, n:active().filter(i => i.loc === l.name && i.status !== "out").length}));
  return active().filter(i => catOk(L, i) && (!L.loc || i.loc === L.loc) && (!L.q || [i.id, i.name, i.serial, i.make, i.model].join(" ").toLowerCase().includes(L.q.toLowerCase())));
}
const lblKey = x => x.code ? "loc:" + x.code : x.id;
function lblList(){
  const L = S.lbl, pool = lblPool(), picked = pool.filter(x => L.sel[lblKey(x)]);
  if (L.only) return Object.keys(L.sel).map(k => k.startsWith("loc:") ? locByCode(k.slice(4)) : S.items[k]).filter(Boolean);
  return picked.length ? picked : pool;
}
function vLabels(){
  pageCss();
  const L = S.lbl, z = LSIZES[L.size] || LSIZES.l21, list = lblList(), pool = lblPool(), nSel = pool.filter(x => L.sel[lblKey(x)]).length;
  const usedLocs = [...new Set(active().map(i => i.loc).filter(Boolean))].sort();
  const what = L.only ? `${list.length === 1 ? (list[0].code ? list[0].name : list[0].id) : list.length + " tags"}` : nSel ? `${nSel} selected` : `all ${pool.length} shown`;
  return `<div class="noprint"><section class="page"><h1>Print tags</h1><div class="meta">${list.length} tag${list.length === 1 ? "" : "s"} · ${esc(z.name)}</div></section>
  <div class="sec"><h2>Label size</h2></div>
  <div class="rows">${Object.entries(LSIZES).map(([k, v]) => `<button class="row" data-lsize="${k}"><div class="t"><b>${esc(v.name)}</b><small>${esc(v.note)}</small></div><span class="tick ${L.size === k ? "on" : ""}">${L.size === k ? "✓" : ""}</span></button>`).join("")}</div>
  ${z.small ? "" : `<div class="chips" style="margin-top:10px"><button class="chip ${L.bc ? "on" : ""}" id="lblBc">Barcode ${L.bc ? "on" : "off"}</button></div>`}
  ${L.only ? `<div class="rows" style="margin-top:14px"><div class="row"><div class="t"><b>Printing ${esc(what)}</b></div><span style="margin-left:auto"><button class="btn" id="lblMore">Choose more</button></span></div></div>` : `
  <div class="sec"><h2>What to print</h2></div>
  <div class="chips"><button class="chip ${L.kind === "items" ? "on" : ""}" data-lkind="items">Kit tags</button><button class="chip ${L.kind === "locs" ? "on" : ""}" data-lkind="locs">Location tags</button></div>
  ${L.kind === "items" ? `<div class="search" style="margin-top:8px"><input id="lblQ" type="search" placeholder="Search to narrow down" value="${esc(L.q)}" autocomplete="off">
    ${catChips(L, "ldept", "lcat")}
    <div class="chips"><button class="chip ${!L.loc ? "on" : ""}" data-lloc="">Anywhere</button>${usedLocs.map(l => `<button class="chip ${L.loc === l ? "on" : ""}" data-lloc="${esc(l)}">${esc(l)}</button>`).join("")}</div></div>` : ""}
  <div class="sec"><h2>${nSel ? nSel + " ticked" : "Tick tags, or print everything shown"}</h2><span style="display:flex;gap:14px"><button id="lblAllOn">Tick all</button>${nSel ? `<button id="lblNone">Clear</button>` : ""}</span></div>
  <div class="list lblpick">${pool.slice(0, 500).map(x => { const k = lblKey(x); return `<button class="it" data-lsel="${esc(k)}"><div class="t"><b>${esc(x.code ? x.name : x.name)}</b><small><span class="id">${esc(x.code ? "LOC-" + x.code : x.id)}</span>${x.code ? ` · ${x.n} item${x.n === 1 ? "" : "s"} here` : " · " + esc(x.loc || "")}</small></div><span class="st"><span class="tick ${L.sel[k] ? "on" : ""}">${L.sel[k] ? "✓" : ""}</span></span></button>`; }).join("") || `<p style="color:var(--mute)">Nothing matches.</p>`}</div>`}
  <div class="printbar"><button class="btn pri full" id="printBtn" ${list.length ? "" : "disabled"}>Print ${esc(what)}</button></div>
  <div class="sec"><h2>Preview</h2></div></div>
  <div class="sheetwrap"><div class="labels ${z.sheet ? L.size : "pl"}" ${z.sheet ? "" : `style="--w:${z.w}mm;--h:${z.h}mm"`}>${list.slice(0, 600).map(x => labelHtml(x, L.size, L.bc)).join("")}</div></div>`;
}
function vLocs(){
  const all = active();
  const extra = [...new Set(all.map(i => i.loc).filter(l => l && !locByName(l)))].sort();
  return `<section class="page"><h1>Locations</h1><div class="meta">${LOCDEF.length} tagged locations${extra.length ? ` · ${extra.length} untagged` : ""}</div></section>
  <div class="rows">${LOCDEF.map(l => { const here = all.filter(i => i.loc === l.name && i.status !== "out"); const f = here.filter(i => i.status === "fault" || i.status === "missing").length; return `<a class="row" href="#loc-${esc(l.code)}"><div class="t"><b>${esc(l.name)}</b><small><span class="id">LOC-${esc(l.code)}</span>${f ? ` · ${f} need attention` : ""}</small></div><span class="r">${here.length}</span>${CHEV}</a>`; }).join("")}</div>
  ${extra.length ? `<div class="sec"><h2>Not on the list</h2></div><div class="rows">${extra.map(l => `<button class="row" data-loc="${esc(l)}"><div class="t"><b>${esc(l)}</b><small>Typed in by hand · no tag</small></div><span class="r">${all.filter(i => i.loc === l && i.status !== "out").length}</span>${CHEV}</button>`).join("")}</div>` : ""}
  <div class="stack" style="margin-top:16px"><button class="btn pri full" id="placeAny">Place kit · scan location then items</button><button class="btn full" id="printLocs">Print all location tags</button></div>
  <p class="note">This list is temporary. Names and codes are set in config.js; keep a code the same once its tag is up.</p>`;
}
function vLoc(code){
  const L = locByCode(code);
  if (!L) return `<section class="page"><h1>Unknown location</h1><div class="meta">LOC-${esc(code)} isn't on the list.</div></section><a class="btn full" href="#locs">All locations</a>`;
  const here = active().filter(i => i.loc === L.name && i.status !== "out");
  const home = active().filter(i => i.home === L.name && i.loc !== L.name);
  return `<section class="ihead"><div class="idbig">LOC-${esc(L.code)}</div><h1>${esc(L.name)}</h1><div class="meta">${here.length} item${here.length === 1 ? "" : "s"} here${home.length ? ` · ${home.length} belong here but are elsewhere` : ""}</div></section>
  <div class="acts">
    <button class="act" id="placeHere" data-code="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.move}</svg>Place kit here</button>
    <button class="act" id="auditHere" data-name="${esc(L.name)}"><svg viewBox="0 0 24 24">${IC.edit}</svg>Audit</button>
    <button class="act" id="printLoc" data-code="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.print}</svg>Print tag</button>
  </div>
  <div class="sec"><h2>Here now</h2></div>
  <div class="list">${here.map(i => itemRow(i)).join("") || `<p style="color:var(--mute)">Nothing logged here.</p>`}</div>
  ${home.length ? `<div class="sec"><h2>Belongs here, currently elsewhere</h2></div><div class="list">${home.map(i => itemRow(i)).join("")}</div>` : ""}
  <div class="qrmini" style="margin-top:18px"><div class="q">${qrSvg(locUrl(L.code))}</div><div><div class="bcmini">${barSvg(locBar(L.code))}<div class="bcnum">${esc(locBar(L.code))}</div></div><small style="color:var(--mute);font-size:13px">Location tag. Scan it while placing kit to drop everything into ${esc(L.name)}.</small></div></div>`;
}

function vMe(){
  const signed = !!S.me && (DEMO || tokenOk());
  return `<section class="page"><h1>Account</h1></section>
  <div class="card pad">${S.me ? `<div class="who">${S.me.picture ? `<img src="${esc(S.me.picture)}" alt="">` : `<span class="av">${esc((S.me.name || "?")[0])}</span>`}<div><b>${esc(S.me.name)}</b><br><small style="color:var(--mute)">${esc(S.me.email)}${S.me.admin ? " · admin" : ""}${signed ? "" : " · session expired"}</small></div></div>
    <div class="stack" style="margin-top:14px">${signed ? "" : `<button class="btn pri full" id="doSignIn">Sign in again</button>`}<button class="btn full" id="signOut">Sign out</button></div>`
    : `<p style="margin-top:0">You can scan and look at anything. Sign in with your NK Google account to make changes.</p><button class="btn pri full" id="doSignIn">Sign in</button>`}</div>
  <div class="sec"><h2>Put it on your home screen</h2></div>
  <div class="card pad"><b>iPhone:</b> open this page in Safari, tap Share, then <b>Add to Home Screen</b>.<br><b>Android:</b> Chrome menu ⋮, then <b>Install app</b>.<p class="note">It opens full screen like a normal app and works with no signal. Changes send when you're back in range.</p></div>
  <div class="sec"><h2>System</h2></div>
  <div class="card pad"><dl class="kv">
    <dt>Database</dt><dd>${DEMO ? "Demo (this device only)" : S.online ? "Connected" : "Offline"}</dd>
    <dt>Last sync</dt><dd>${S.lastSync ? S.lastSync.toLocaleTimeString("en-GB") : "—"}</dd>
    <dt>Waiting</dt><dd>${S.queue.length} change${S.queue.length === 1 ? "" : "s"}</dd>
    <dt>Items</dt><dd>${items().length}</dd>
    <dt>Version</dt><dd>${VERSION}</dd></dl>
    <div class="stack" style="margin-top:14px">
      <button class="btn full" id="syncNow">Sync now</button>
      ${CFG.SHEET_URL && signed ? `<a class="btn full" href="${esc(CFG.SHEET_URL)}" target="_blank" rel="noopener">Open the Google Sheet</a>` : ""}
      ${S.me?.admin && !DEMO && !items().length ? `<button class="btn pri full" id="importSeed">Load the starter kit list</button>` : ""}
      ${DEMO ? `<button class="btn full" id="resetDemo">Reset demo data</button>` : ""}
      ${S.queue.length ? `<button class="btn full" id="dropQueue">Discard unsent changes</button>` : ""}
    </div></div>`;
}

/* ---------------- router ---------------- */
const route = () => decodeURIComponent(location.hash.slice(1)) || "home";
const sheetOpen = () => $("#sheet").classList.contains("on");
function render(){
  if (!S.loaded) return;
  const r = route(), v = $("#view");
  const focusQ = document.activeElement?.id === "q";
  const same = render.last === r, y = scrollY;
  if (S.ctx?.type === "audit") v.innerHTML = vAudit();
  else if (r === "home") v.innerHTML = vHome();
  else if (r === "kit") v.innerHTML = vKit();
  else if (r === "shows") v.innerHTML = vShows();
  else if (r.startsWith("show-")) v.innerHTML = vShow(r.slice(5));
  else if (r === "faults") v.innerHTML = vFaults();
  else if (r === "labels") v.innerHTML = vLabels();
  else if (r === "locs") v.innerHTML = vLocs();
  else if (r.startsWith("loc-")) v.innerHTML = vLoc(r.slice(4));
  else if (r === "me") v.innerHTML = vMe();
  else v.innerHTML = vItem(r.toUpperCase());
  document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.t === r || (a.dataset.t === "kit" && /^FT-/i.test(r)) || (a.dataset.t === "shows" && r.startsWith("show-"))));
  const nf = items().filter(i => i.faultText).length; const b = $("#faultBadge"); b.hidden = !nf; b.textContent = nf;
  if (!same) scrollTo(0, 0); else scrollTo(0, y);
  render.last = r;
  if (focusQ && r === "kit"){ const q = $("#q"); q.focus(); const n = q.value.length; q.setSelectionRange(n, n); }
}
addEventListener("hashchange", () => { if (S.ctx?.type === "audit") S.ctx = null; if (S.ctx?.type === "show" && route() !== "show-" + S.ctx.id) S.ctx = null; render(); });

/* ---------------- sheets ---------------- */
let onSheetClose = null;
function openSheet(html, onMount, onClose){ $("#sheetBody").innerHTML = html; $("#scrim").classList.add("on"); $("#sheet").classList.add("on"); onSheetClose = onClose || null; onMount?.($("#sheetBody")); }
function closeSheet(){ $("#scrim").classList.remove("on"); $("#sheet").classList.remove("on"); const f = onSheetClose; onSheetClose = null; f?.(); setTimeout(render, 260); }
$("#scrim").addEventListener("click", closeSheet);
const allLocs = () => [...new Set([...LOCS, ...items().map(i => i.loc), ...items().map(i => i.home)].filter(Boolean))].sort();
const locOpts = sel => allLocs().map(l => `<option ${l === sel ? "selected" : ""}>${esc(l)}</option>`).join("");
const EVERY = [["", "Not required"], ["3", "Every 3 months"], ["6", "Every 6 months"], ["12", "Every 12 months"], ["24", "Every 24 months"], ["48", "Every 48 months"]];
const everyOpts = v => EVERY.map(([k, l]) => `<option value="${k}" ${String(v || "") === k ? "selected" : ""}>${l}</option>`).join("");

function update(id, set, action, detail){ queueOp({a:"update", id, set, log:{action, detail}}); }

async function sheetOut(i){
  if (!await needAuth()) return;
  const shows = Object.values(S.shows);
  openSheet(`<h3>Check out ${esc(i.id)}</h3><p class="sub">${esc(i.name)}</p>
    <label class="fld"><span>To a show</span><select id="oShow"><option value="">Not a show</option>${shows.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label>
    <label class="fld"><span>Or to a person or place</span><input id="oWho" placeholder="e.g. NK panto rehearsals, Ben" autocomplete="off"></label>
    <button class="btn pri full" id="oGo">Check out</button>`, b => b.querySelector("#oGo").onclick = () => {
      const sid = b.querySelector("#oShow").value, w = b.querySelector("#oWho").value.trim();
      const holder = sid ? S.shows[sid].name : w; if (!holder) return toast("Pick a show or say who it's going to");
      update(i.id, {status:"out", holder}, "out", "Checked out to " + holder);
      if (sid) queueOp({a:"tick", show:sid, key:"out", item:i.id, on:true});
      closeSheet(); toast(i.id + " checked out to " + holder);
    });
}
/* Place an item somewhere in the building. An item that was out is checked in at that spot. */
function placeItem(i, l, makeHome){
  const set = {loc:l}; if (makeHome) set.home = l;
  let action = "move", d = (i.status === "missing" ? "Found, placed in " : "Placed in ") + l;
  if (i.status === "out"){
    set.status = i.faultText ? "fault" : statusForLoc(l); set.holder = ""; action = "in"; d = "Checked in to " + l + " from " + (i.holder || "out");
    Object.values(S.shows).forEach(sh => { if (sh.out?.[i.id] && !sh.back?.[i.id]) queueOp({a:"tick", show:sh.id, key:"back", item:i.id, on:true}); });
  } else if (["store","rig","missing"].includes(i.status)) set.status = statusForLoc(l);
  update(i.id, set, action, d);
  return d;
}
async function sheetMove(i){
  if (!await needAuth()) return;
  const extra = allLocs().filter(l => !LOCS.includes(l));
  openSheet(`<h3>Place ${esc(i.id)}</h3><p class="sub">${esc(i.name)} · ${i.status === "out" ? "out with " + esc(i.holder) : "now in " + esc(i.loc || "—")}</p>
  <button class="btn pri full" id="mScan">Scan a location tag</button>
  <div class="sec"><h2>Or pick one</h2></div>
  <div class="rows" id="mList">${[...LOCS, ...extra].map(l => `<button class="row" data-place="${esc(l)}"><div class="t"><b>${esc(l)}</b>${l === i.home ? "<small>Home</small>" : ""}</div>${l === i.loc && i.status !== "out" ? `<span class="r">Here now</span>` : ""}${CHEV}</button>`).join("")}</div>
  <label class="fld" style="margin-top:14px"><span>Somewhere else</span><input id="mNew" placeholder="e.g. Dressing room 2" autocomplete="off" enterkeyhint="done"></label>
  <label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="mHome" style="width:24px;height:24px;min-height:0"><span style="margin:0;font-size:15px">Make this its home</span></label>`, b => {
    const go = l => { if (!l) return; const d = placeItem(i, l, b.querySelector("#mHome").checked); closeSheet(); toast(d); };
    b.querySelector("#mList").onclick = e => { const r = e.target.closest("[data-place]"); if (r) go(r.dataset.place); };
    b.querySelector("#mNew").onkeydown = e => { if (e.key === "Enter") go(e.target.value.trim()); };
    b.querySelector("#mScan").onclick = () => { const home = b.querySelector("#mHome").checked; closeSheet(); setTimeout(() => openScanner({type:"pickLoc", cb: L => toast(placeItem(i, L.name, home))}), 280); };
  });
}
async function sheetFault(i){
  if (!await needAuth()) return;
  openSheet(`<h3>Report a fault</h3><p class="sub">${esc(i.id)} · ${esc(i.name)}</p>
    <label class="fld"><span>What's wrong?</span><textarea id="fTxt" rows="3" placeholder="e.g. Fan noisy, no DMX, cracked lens"></textarea></label>
    ${DEMO ? "" : `<label class="fld"><span>Photo (optional)</span><input type="file" id="fPic" accept="image/*" capture="environment"></label>`}
    <button class="btn bad full" id="fGo">Report fault</button>`, b => b.querySelector("#fGo").onclick = async e => {
      const x = b.querySelector("#fTxt").value.trim(); if (!x) return toast("Say what's wrong");
      e.target.disabled = true; e.target.textContent = "Saving…";
      let photo = ""; const f = b.querySelector("#fPic")?.files?.[0];
      if (f){ try { const data = await shrink(f); const r = await api.post({a:"photo", id:i.id, data}); if (r.ok) photo = r.fileId; else toast("Photo not saved: " + r.error); } catch(err){ toast("No signal for the photo — fault saved without it"); } }
      update(i.id, {status:"fault", faultText:x, faultPhoto:photo}, "fault", "Fault: " + x); closeSheet(); toast("Fault logged — it's on the board");
    });
}
async function shrink(file){
  const bmp = await createImageBitmap(file); const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .8);
}
async function sheetEdit(i, isNew, preset = {}){
  if (!await needAuth()) return;
  const it = i || {id:"", cat:"LX", name:"", make:"", model:"", serial:"", barcode:"", loc:"LX store", home:"LX store", status:"store", patLast:"", patEvery:"12", lolerLast:"", lolerEvery:"", value:"", notes:"", ...preset};
  openSheet(`<h3>${isNew ? "Add item" : "Edit " + esc(it.id)}</h3>
    <div class="row2"><label class="fld"><span>Category</span><select id="eCat" ${isNew ? "" : "disabled"}>${DEPTS.map(([, dn, cs]) => `<optgroup label="${esc(dn)}">${cs.map(([k, n]) => `<option value="${k}" ${k === it.cat ? "selected" : ""}>${esc(n)} (${k})</option>`).join("")}</optgroup>`).join("")}${CATS[it.cat] ? "" : `<option value="${esc(it.cat)}" selected>${esc(it.cat)}</option>`}</select></label>
    <label class="fld"><span>Tag number</span><input id="eId" value="${esc(it.id)}" ${isNew ? "" : "disabled"} placeholder="Automatic" autocapitalize="characters"></label></div>
    <label class="fld"><span>Name</span><input id="eName" value="${esc(it.name)}" placeholder="e.g. Equinox 260ZR #7"></label>
    <div class="row2"><label class="fld"><span>Make</span><input id="eMake" value="${esc(it.make)}"></label><label class="fld"><span>Model</span><input id="eModel" value="${esc(it.model)}"></label></div>
    <div class="row2"><label class="fld"><span>Serial number</span><input id="eSer" value="${esc(it.serial)}"></label><label class="fld"><span>Value £</span><input id="eVal" inputmode="decimal" value="${esc(it.value)}"></label></div>
    <label class="fld"><span>Maker's barcode (optional)</span><div class="inrow"><input id="eBar" value="${esc(it.barcode)}" placeholder="Scan the barcode on the unit"><button class="btn" id="eScan" type="button">Scan</button></div></label>
    <label class="fld"><span>Home location</span><select id="eLoc">${locOpts(it.home || it.loc)}</select></label>
    <div class="row2"><label class="fld"><span>PAT</span><select id="ePatE">${everyOpts(it.patEvery)}</select></label><label class="fld"><span>Last PAT</span><input type="date" id="ePat" value="${esc(it.patLast)}"></label></div>
    <div class="row2"><label class="fld"><span>LOLER</span><select id="eLolE">${everyOpts(it.lolerEvery)}</select></label><label class="fld"><span>Last LOLER</span><input type="date" id="eLol" value="${esc(it.lolerLast)}"></label></div>
    <label class="fld"><span>Notes</span><textarea id="eNotes" rows="2">${esc(it.notes)}</textarea></label>
    <button class="btn pri full" id="eGo">${isNew ? "Add item" : "Save"}</button>
    ${!isNew ? `<button class="btn full" id="eRetire" style="margin-top:10px">${it.status === "retired" ? "Bring back into service" : "Retire item"}</button>` : ""}`, b => {
    const g = s => b.querySelector(s).value.trim();
    b.querySelector("#eScan").onclick = () => openScanner({type:"pickBarcode", cb: code => { const el = $("#eBar"); if (el) el.value = code; }});
    b.querySelector("#eGo").onclick = () => {
      const cat = g("#eCat"); let id = it.id;
      if (isNew){
        id = g("#eId").toUpperCase();
        if (!id){ const nums = items().filter(x => x.cat === cat).map(x => parseInt(x.id.split("-").pop(), 10) || 0); id = `FT-${cat}-${String(Math.max(0, ...nums) + 1).padStart(4, "0")}`; }
        if (!/^[A-Z0-9-]{3,40}$/.test(id)) return toast("Tag numbers use letters, numbers and hyphens");
        if (S.items[id]) return toast(id + " is already in use");
      }
      if (!g("#eName")) return toast("Give it a name");
      const bar = g("#eBar"); if (bar){ const clash = items().find(x => x.barcode === bar && x.id !== id); if (clash) return toast("That barcode is already on " + clash.id); }
      const home = g("#eLoc");
      const set = {name:g("#eName"), make:g("#eMake"), model:g("#eModel"), serial:g("#eSer"), barcode:bar, value:g("#eVal"), notes:g("#eNotes"), home,
        patEvery:g("#ePatE"), patLast:g("#ePat"), lolerEvery:g("#eLolE"), lolerLast:g("#eLol")};
      if (isNew){ Object.assign(set, {cat, loc:home, status:statusForLoc(home), holder:""}); queueOp({a:"update", id, create:true, set, log:{action:"add", detail:"Added to Forum Kit"}}); }
      else update(id, set, "edit", "Details edited");
      closeSheet(); if (isNew){ location.hash = id; toast(id + " created — print its tag from the item page"); } else toast("Saved");
    };
    b.querySelector("#eRetire")?.addEventListener("click", () => { const back = it.status === "retired"; update(it.id, {status: back ? statusForLoc(it.loc) : "retired"}, "edit", back ? "Back in service" : "Retired"); closeSheet(); });
  });
}
async function sheetNewShow(){
  if (!await needAuth()) return;
  openSheet(`<h3>New show</h3><label class="fld"><span>Show</span><input id="sName" placeholder="e.g. Rock of Ages"></label>
  <div class="row2"><label class="fld"><span>Company</span><input id="sCo"></label><label class="fld"><span>Dates</span><input id="sDates" placeholder="DD/MM/YYYY – DD/MM/YYYY"></label></div>
  <button class="btn pri full" id="sGo">Create pull list</button>`, b => b.querySelector("#sGo").onclick = () => {
    const name = b.querySelector("#sName").value.trim(); if (!name) return toast("Name the show");
    const id = (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "show") + "-" + Date.now().toString(36).slice(-4);
    queueOp({a:"show", show:{id, name, company:b.querySelector("#sCo").value.trim(), dates:b.querySelector("#sDates").value.trim(), items:[]}});
    closeSheet(); location.hash = "show-" + id;
  });
}
async function sheetAddToShow(sh){
  if (!await needAuth()) return;
  const sel = new Set(sh.items);
  const rows = q => active().filter(i => !q || [i.id, i.name, i.model, CATS[i.cat]?.[0]].join(" ").toLowerCase().includes(q)).slice(0, 200).map(i => `<button class="it" data-pick="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small class="id">${esc(i.id)}</small></div><span class="st"><span class="tick ${sel.has(i.id) ? "on" : ""}">${sel.has(i.id) ? "✓" : ""}</span></span></button>`).join("");
  openSheet(`<h3>Add kit to ${esc(sh.name)}</h3><div class="search" style="position:static;padding-top:0"><input id="pq" type="search" placeholder="Search kit" aria-label="Search kit"></div><div class="list" id="plist">${rows("")}</div><button class="btn pri full" id="pDone" style="margin-top:12px;position:sticky;bottom:0">Done</button>`, b => {
    b.querySelector("#pq").oninput = e => b.querySelector("#plist").innerHTML = rows(e.target.value.toLowerCase());
    b.querySelector("#plist").onclick = e => { const p = e.target.closest("[data-pick]"); if (!p) return; const id = p.dataset.pick; sel.has(id) ? sel.delete(id) : sel.add(id); const t = p.querySelector(".tick"); t.classList.toggle("on", sel.has(id)); t.textContent = sel.has(id) ? "✓" : ""; };
    b.querySelector("#pDone").onclick = () => { queueOp({a:"show", show:{id:sh.id, items:[...sel]}}); closeSheet(); };
  });
}
function sheetUnknown(code){
  openSheet(`<h3>Unknown code</h3><p class="sub">That isn't on any item yet:</p><div class="card pad id" style="font-size:16px;word-break:break-all">${esc(code)}</div>
    <div class="stack" style="margin-top:14px"><button class="btn pri full" id="uNew">Add a new item with this code</button><button class="btn full" id="uLink">Link it to an existing item</button><button class="btn full" id="uScan">Scan something else</button></div>`, b => {
    const isTag = /^FT-/i.test(code);
    b.querySelector("#uNew").onclick = () => { closeSheet(); setTimeout(() => sheetEdit(null, true, isTag ? {id:code.toUpperCase()} : {barcode:code}), 280); };
    b.querySelector("#uLink").onclick = () => sheetLink(code);
    b.querySelector("#uScan").onclick = () => { closeSheet(); openScanner(); };
  });
}
async function sheetLink(code){
  if (!await needAuth()) return;
  const rows = q => active().filter(i => !q || [i.id, i.name, i.model, i.serial].join(" ").toLowerCase().includes(q)).slice(0, 80).map(i => `<button class="it" data-link="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small class="id">${esc(i.id)}</small></div></button>`).join("");
  openSheet(`<h3>Link ${esc(code)} to…</h3><div class="search" style="position:static;padding-top:0"><input id="lq" type="search" placeholder="Search kit"></div><div class="list" id="llist">${rows("")}</div>`, b => {
    b.querySelector("#lq").oninput = e => b.querySelector("#llist").innerHTML = rows(e.target.value.toLowerCase());
    b.querySelector("#llist").onclick = e => { const p = e.target.closest("[data-link]"); if (!p) return; update(p.dataset.link, {barcode:code}, "edit", "Barcode linked: " + code); closeSheet(); location.hash = p.dataset.link; toast("Linked. Scanning that barcode now opens this item"); };
  });
}

/* ---------------- scanner ---------------- */
let qr = null, scanBusy = false, lastCode = "", lastAt = 0, audioCtx = null, scanCtx = null;
function beep(ok = true){
  try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = ok ? 1320 : 330; g.gain.setValueAtTime(.0001, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(.25, audioCtx.currentTime + .01); g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + (ok ? .12 : .3));
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + .35); } catch(e){}
  try { navigator.vibrate?.(ok ? 40 : [60, 40, 60]); } catch(e){}
}
function flash(kind){ const f = $("#flash"); f.style.background = kind === "bad" ? "var(--bad)" : kind === "warn" ? "var(--warn)" : "var(--ok)"; f.classList.add("on"); $("#reticle").classList.add("hit"); setTimeout(() => { f.classList.remove("on"); $("#reticle").classList.remove("hit"); }, 120); }
function scanCard(kind, title, sub){ const c = $("#scanCard"); c.className = "scancard " + (kind || ""); c.innerHTML = `<b>${esc(title)}</b><small>${esc(sub || "")}</small>`; }
function resolve(code){
  const raw = String(code).trim();
  const lm = raw.match(/(?:#loc-|^LOC-)([A-Z0-9-]+)\s*$/i);
  if (lm){ const L = locByCode(lm[1]); return L ? {loc:L} : {id:null, code:raw, badLoc:lm[1].toUpperCase()}; }
  const m = raw.match(/#?(FT-[A-Z0-9]+-[A-Z0-9]+)/i);
  if (m) return {id:m[1].toUpperCase(), tag:true};
  const up = raw.toUpperCase();
  if (S.items[up]) return {id:up};
  const byBar = items().find(i => i.barcode && i.barcode === raw); if (byBar) return {id:byBar.id, via:"barcode"};
  const bySer = items().find(i => i.serial && i.serial.toUpperCase() === up); if (bySer) return {id:bySer.id, via:"serial"};
  return {id:null, code:raw};
}
function modeLabel(){
  if (!scanCtx) return "Scan a tag";
  if (scanCtx.type === "pickBarcode") return "Scan the maker's barcode";
  if (scanCtx.type === "pickLoc") return "Scan the location tag";
  if (scanCtx.type === "place") return scanCtx.loc ? "Placing in · " + scanCtx.loc.name : "Place kit · scan a location tag";
  if (scanCtx.type === "audit") return "Audit · " + scanCtx.loc;
  if (scanCtx.type === "show"){ const sh = S.shows[scanCtx.id]; return (scanCtx.key === "out" ? "Load out · " : "Get-out · ") + (sh?.name || ""); }
  return "Scan a tag";
}
function scanCounter(){
  if (scanCtx?.type === "show"){ const sh = S.shows[scanCtx.id]; const n = Object.keys(sh?.[scanCtx.key] || {}).length; return `${n}/${sh?.items.length || 0} ${scanCtx.key === "out" ? "loaded" : "back"}`; }
  if (scanCtx?.type === "audit"){ const exp = active().filter(i => i.loc === scanCtx.loc && i.status !== "out"); return `${exp.filter(i => scanCtx.found[i.id]).length}/${exp.length} found`; }
  if (scanCtx?.type === "place") return scanCtx.loc ? `${scanCtx.n || 0} placed in ${scanCtx.loc.name}` : "Scan a location tag first";
  return "";
}
async function onDecoded(text){
  const now = Date.now();
  if (scanBusy || (text === lastCode && now - lastAt < 2500)) return;
  lastCode = text; lastAt = now;
  const r = resolve(text);
  if (scanCtx?.type === "pickBarcode"){ beep(); flash(); const cb = scanCtx.cb; closeScanner(); cb(text); return; }
  if (scanCtx?.type === "pickLoc"){
    if (!r.loc){ beep(false); flash("bad"); scanCard("bad", r.badLoc ? "Unknown location " + r.badLoc : "That's not a location tag", "Scan the tag on the wall or shelf"); return; }
    beep(); flash(); const cb = scanCtx.cb; closeScanner(); cb(r.loc); return;
  }
  if (!scanCtx){
    scanBusy = true; beep(!!(r.id || r.loc)); flash(r.id || r.loc ? "" : "warn");
    closeScanner();
    if (r.loc){ location.hash = "loc-" + r.loc.code; scanBusy = false; return; }
    if (r.badLoc){ toast("Location " + r.badLoc + " isn't on the list"); scanBusy = false; return; }
    if (r.id && S.items[r.id]){ location.hash = r.id; if (r.via) toast(`Matched by ${r.via}`); }
    else if (r.id) location.hash = r.id;
    else sheetUnknown(r.code);
    scanBusy = false; return;
  }
  // rapid modes: stay open
  if (r.loc || r.badLoc){
    if (scanCtx.type === "place" && r.loc){ scanCtx.loc = r.loc; scanCtx.n = 0; beep(); flash(); scanCard("good", "Location set · " + r.loc.name, "Now scan the kit going in here"); $("#scanMode").textContent = modeLabel(); return; }
    beep(false); flash("warn"); scanCard("warn", r.loc ? "That's a location tag" : "Unknown location " + r.badLoc, "Scan the item's tag"); return;
  }
  if (scanCtx.type === "place" && !scanCtx.loc){ beep(false); flash("warn"); scanCard("warn", "Scan a location tag first", "Then every item you scan is placed there"); return; }
  if (!r.id || !S.items[r.id]){ beep(false); flash("bad"); scanCard("bad", "Not in the database", text + " · add it from the Kit tab"); return; }
  const it = S.items[r.id];
  if (scanCtx.type === "place"){
    const L = scanCtx.loc;
    if (it.loc === L.name && it.status !== "out" && it.status !== "missing"){ beep(); flash("warn"); scanCard("warn", "Already here · " + it.id, it.name + " · " + scanCounter()); return; }
    const wasOut = it.status === "out"; placeItem(it, L.name); scanCtx.n = (scanCtx.n || 0) + 1;
    const bad = !!it.faultText; beep(!bad); flash(bad ? "warn" : "");
    scanCard(bad ? "warn" : "good", (wasOut ? "✓ Checked in · " : "✓ ") + it.id, (bad ? "Has a fault: " + it.faultText : it.name) + " · " + scanCounter());
    $("#scanMode").textContent = modeLabel(); return;
  }
  if (scanCtx.type === "show"){
    const sh = S.shows[scanCtx.id], key = scanCtx.key;
    if (sh[key]?.[it.id]){ beep(); flash("warn"); scanCard("warn", "Already ticked · " + it.id, it.name + " · " + scanCounter()); return; }
    const onList = sh.items.includes(it.id);
    tickShow(sh.id, it.id, key, true);
    const bad = key === "out" && it.faultText;
    beep(!bad); flash(bad ? "bad" : onList ? "" : "warn");
    scanCard(bad ? "bad" : onList ? "good" : "warn", (bad ? "⚠ Has a fault · " : onList ? "✓ " : "Added · ") + it.id, (bad ? it.faultText : it.name) + " · " + scanCounter());
  } else if (scanCtx.type === "audit"){
    if (it.loc === scanCtx.loc){ scanCtx.found[it.id] = 1; beep(); flash(); scanCard("good", "✓ " + it.id, it.name + " · " + scanCounter()); }
    else { scanCtx.stray[it.id] = 1; beep(); flash("warn"); scanCard("warn", "Stray · " + it.id, `${it.name} is logged at ${it.loc}. It'll be moved here when you finish.`); }
    render();
  }
  $("#scanMode").textContent = modeLabel();
}
async function openScanner(ctx){
  scanCtx = ctx || null;
  if (["show","audit","place","pickLoc"].includes(ctx?.type)) if (!await needAuth()) return;
  try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch(e){}
  $("#scanner").hidden = false; document.body.style.overflow = "hidden";
  $("#scanMode").textContent = modeLabel();
  scanCard("", scanCtx ? scanCounter() || "Ready" : "Point at a Forum tag or any barcode", scanCtx ? "Keep scanning, it beeps for each item" : "QR codes, Code 128, EAN and Data Matrix");
  if (!window.Html5Qrcode){ scanCard("bad", "Scanner still loading", "Give it a second and try again"); return; }
  const F = window.Html5QrcodeSupportedFormats;
  try {
    qr = new Html5Qrcode("reader", {verbose:false, formatsToSupport:[F.QR_CODE, F.DATA_MATRIX, F.CODE_128, F.CODE_39, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.ITF], experimentalFeatures:{useBarCodeDetectorIfSupported:true}});
    await qr.start({facingMode:"environment"}, {fps:15, qrbox:(w, h) => { const s = Math.max(220, Math.floor(Math.min(w || 0, h || 0) * .72)); return {width:s, height:s}; }, disableFlip:true, videoConstraints:{facingMode:"environment", width:{ideal:1920}, height:{ideal:1080}}}, onDecoded, () => {});
    try { const caps = qr.getRunningTrackCapabilities?.(); $("#scanTorch").hidden = !caps?.torch; } catch(e){}
  } catch(err){
    scanCard("bad", "Camera blocked", "Allow camera access for this site in Settings, or use a photo instead");
  }
}
async function closeScanner(){
  $("#scanner").hidden = true; document.body.style.overflow = "";
  const q = qr; qr = null; torchOn = false;
  if (q){ try { await q.stop(); } catch(e){} try { q.clear(); } catch(e){} }
  const wasCtx = scanCtx, oneOff = ["pickBarcode","pickLoc","place"].includes(scanCtx?.type);
  scanCtx = oneOff ? null : scanCtx;
  if (wasCtx?.type === "place" && wasCtx.n) toast(`${wasCtx.n} item${wasCtx.n > 1 ? "s" : ""} placed in ${wasCtx.loc.name}`);
  if (wasCtx && wasCtx.type !== "pickBarcode" && wasCtx.type !== "pickLoc") render();
}
let torchOn = false;
$("#scanTorch").onclick = async () => { try { torchOn = !torchOn; await qr.applyVideoConstraints({advanced:[{torch:torchOn}]}); } catch(e){ toast("Torch not available"); } };
$("#scanClose").onclick = () => closeScanner();
$("#scanType").onclick = async () => { const ctx = scanCtx; await closeScanner(); sheetType(ctx); };
$("#scanPhoto").onclick = () => $("#photoIn").click();
$("#photoIn").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { const tmp = new Html5Qrcode("reader", false); const res = await tmp.scanFileV2(f, false); onDecoded(res.decodedText); }
  catch(err){ scanCard("bad", "Couldn't find a code in that photo", "Get closer, fill the frame, try again"); }
});
function sheetType(ctx){
  openSheet(`<h3>Type a tag number</h3><label class="fld"><span>Tag, serial or barcode</span><input id="manual" placeholder="e.g. LX-0042 or 42" autocomplete="off" autocapitalize="characters" enterkeyhint="go"></label><div class="list" id="sugg"></div>`, b => {
    const m = b.querySelector("#manual"), sg = b.querySelector("#sugg");
    m.oninput = () => { const q = m.value.trim().toUpperCase(); sg.innerHTML = q ? items().filter(i => i.id.includes(q) || i.id.endsWith("-" + q.padStart(4, "0")) || i.name.toUpperCase().includes(q) || (i.serial || "").toUpperCase().includes(q)).slice(0, 8).map(i => `<button class="it" data-hit="${esc(i.id)}">${ico(i)}<div class="t"><b class="id">${esc(i.id)}</b><small>${esc(i.name)}</small></div></button>`).join("") : ""; };
    const go = id => { closeSheet(); if (!ctx){ location.hash = id; return; } scanCtx = ctx; onDecoded(id); if (["pickBarcode","pickLoc","place"].includes(ctx.type)){ if (ctx.type === "place") toast($("#scanCard b")?.textContent || "Done"); scanCtx = null; } render(); };
    m.onkeydown = e => { if (e.key === "Enter"){ const f = sg.querySelector("[data-hit]"); f ? go(f.dataset.hit) : m.value.trim() && (closeSheet(), ctx ? null : sheetUnknown(m.value.trim())); } };
    sg.onclick = e => { const h = e.target.closest("[data-hit]"); if (h) go(h.dataset.hit); };
    setTimeout(() => m.focus(), 300);
  });
}

/* ---------------- shows & audits ---------------- */
function tickShow(sid, id, key, on){
  const sh = S.shows[sid], it = S.items[id];
  queueOp({a:"tick", show:sid, key, item:id, on});
  if (!on || !it) return;
  if (key === "out") update(id, {status:"out", holder:sh.name}, "out", "Loaded for " + sh.name);
  else { const home = it.home || it.loc; update(id, {status:it.status === "fault" ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Back from " + sh.name); }
}
function finishAudit(){
  const a = S.ctx, exp = active().filter(x => x.loc === a.loc && x.status !== "out");
  const miss = exp.filter(x => !a.found[x.id]);
  miss.forEach(x => { if (x.status !== "missing") update(x.id, {status:"missing"}, "audit", "Not found in audit of " + a.loc); });
  exp.filter(x => a.found[x.id] && x.status === "missing").forEach(x => update(x.id, {status:statusForLoc(x.loc)}, "audit", "Found in audit of " + a.loc));
  Object.keys(a.stray).forEach(id => { const x = S.items[id]; if (x) update(id, {loc:a.loc, status:x.status === "fault" ? "fault" : statusForLoc(a.loc)}, "audit", "Found in " + a.loc + " during audit (was " + x.loc + ")"); });
  S.ctx = null; toast(miss.length ? `${miss.length} item${miss.length > 1 ? "s" : ""} marked missing` : "Room fully accounted for", 3500); render();
}

/* ---------------- clicks ---------------- */
document.addEventListener("click", async e => {
  const t = e.target.closest("button,a"); if (!t || t.closest("#scanner")) return;
  if (t.id === "scanTab") return openScanner(S.ctx || null);
  if (t.hasAttribute("data-scanctx")) return openScanner(S.ctx);
  if (t.dataset.filter){ S.kit = {dept:"ALL", cat:"ALL", loc:"", f:t.dataset.filter, q:""}; if (route() === "kit") render(); return; }
  if (t.dataset.loc){ S.kit = {dept:"ALL", cat:"ALL", loc:t.dataset.loc, f:"", q:""}; location.hash = "kit"; return; }
  if (t.dataset.dept){ S.kit.dept = t.dataset.dept; S.kit.cat = "ALL"; return render(); }
  if (t.dataset.cat){ S.kit.cat = t.dataset.cat; return render(); }
  if (t.dataset.ldept){ S.lbl.dept = t.dataset.ldept; S.lbl.cat = "ALL"; return render(); }
  if (t.dataset.lcat){ S.lbl.cat = t.dataset.lcat; return render(); }
  if (t.dataset.lsize){ S.lbl.size = t.dataset.lsize; saveLbl(); return render(); }
  if (t.dataset.lkind){ S.lbl.kind = t.dataset.lkind; S.lbl.sel = {}; return render(); }
  if (t.dataset.lloc !== undefined){ S.lbl.loc = t.dataset.lloc; return render(); }
  if (t.dataset.lsel){ const k = t.dataset.lsel; S.lbl.sel[k] ? delete S.lbl.sel[k] : S.lbl.sel[k] = 1; return render(); }
  switch (t.id){
    case "clrF": S.kit.loc = ""; S.kit.f = ""; return render();
    case "addItem": return sheetEdit(null, true);
    case "claimTag": return sheetEdit(null, true, {id:t.dataset.id});
    case "newShow": return sheetNewShow();
    case "printBtn": return window.print();
    case "lblBc": S.lbl.bc = !S.lbl.bc; saveLbl(); return render();
    case "lblMore": S.lbl.only = false; return render();
    case "lblAllOn": lblPool().forEach(x => S.lbl.sel[lblKey(x)] = 1); return render();
    case "lblNone": S.lbl.sel = {}; return render();
    case "printLocs": S.lbl.kind = "locs"; S.lbl.sel = {}; S.lbl.only = false; location.hash = "labels"; return;
    case "printLoc": return printNow({["loc:" + t.dataset.code]:1});
    case "placeHere": return openScanner({type:"place", loc:locByCode(t.dataset.code), n:0});
    case "placeAny": return openScanner({type:"place", loc:null, n:0});
    case "auditHere": if (!await needAuth()) return; S.kit.loc = t.dataset.name; S.ctx = {type:"audit", loc:t.dataset.name, found:{}, stray:{}}; scrollTo(0, 0); return render();
    case "flushNow": case "syncNow": flush(); refresh(); return toast("Syncing…");
    case "doSignIn": return signIn().then(render);
    case "signOut": S.me = null; ls.del("fk_me"); try { google.accounts.id.disableAutoSelect(); } catch(err){} paintMe(); toast("Signed out"); return render();
    case "resetDemo": ls.del("fk_demo"); ls.del("fk_queue"); S.queue = []; await refresh(); return toast("Demo reset");
    case "dropQueue": S.queue = []; ls.set("fk_queue", []); await refresh(); return toast("Unsent changes discarded");
    case "importSeed": { const r = await fetch("seed.json"); const j = await r.json(); queueOp({a:"import", items:j.items, shows:j.shows}); return toast("Loading " + j.items.length + " items…"); }
    case "endMode": S.ctx = null; return render();
    case "auditGo": if (!await needAuth()) return; S.ctx = {type:"audit", loc:S.kit.loc, found:{}, stray:{}}; return render();
    case "auditCancel": S.ctx = null; return render();
    case "auditEnd": return finishAudit();
  }
  const r = route(), i = S.items[r.toUpperCase()];
  if (t.dataset.act && i){
    const a = t.dataset.act;
    if (a === "out") return sheetOut(i);
    if (a === "move") return sheetMove(i);
    if (a === "fault") return sheetFault(i);
    if (a === "edit") return sheetEdit(i, false);
    if (a === "print") return printNow({[i.id]:1});
    if (a === "barcode"){ if (!await needAuth()) return; return openScanner({type:"pickBarcode", cb: code => { const clash = items().find(x => x.barcode === code && x.id !== i.id); if (clash) return toast("That barcode is already on " + clash.id); update(i.id, {barcode:code}, "edit", "Barcode linked: " + code); toast("Barcode linked"); }}); }
    if (!await needAuth()) return;
    if (a === "in"){ const home = i.home || i.loc; update(i.id, {status:i.faultText ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Checked in from " + (i.holder || "out")); Object.values(S.shows).forEach(sh => { if (sh.out?.[i.id] && !sh.back?.[i.id]) queueOp({a:"tick", show:sh.id, key:"back", item:i.id, on:true}); }); return toast("Back home: " + home); }
    if (a === "fix"){ update(i.id, {status:i.status === "out" ? "out" : statusForLoc(i.loc), faultText:"", faultAt:"", faultBy:"", faultPhoto:""}, "fix", "Fixed: " + (i.faultText || "")); return toast("Fault cleared"); }
    if (a === "pat"){ const d = iso(today()); update(i.id, {patLast:d}, "pat", "PAT passed"); return toast("PAT logged · next due " + uk(due(d, i.patEvery).date)); }
    if (a === "loler"){ const d = iso(today()); update(i.id, {lolerLast:d}, "loler", "LOLER inspection passed"); return toast("LOLER logged · next due " + uk(due(d, i.lolerEvery).date)); }
    if (a === "found"){ update(i.id, {status:statusForLoc(i.loc)}, "audit", "Found"); return toast("Marked as found"); }
  }
  const sid = r.startsWith("show-") ? r.slice(5) : null;
  if (t.dataset.mode && sid){ if (!await needAuth()) return; S.ctx = {type:"show", id:sid, key:t.dataset.mode}; return render(); }
  if (t.id === "addToShow" && sid) return sheetAddToShow(S.shows[sid]);
  if (t.dataset.tickshow && sid && S.ctx?.type === "show"){ const k = S.ctx.key, on = !S.shows[sid][k]?.[t.dataset.tickshow]; return tickShow(sid, t.dataset.tickshow, k, on); }
  if (t.dataset.tickaudit && S.ctx?.type === "audit"){ const k = t.dataset.tickaudit; S.ctx.found[k] ? delete S.ctx.found[k] : S.ctx.found[k] = 1; return render(); }
});
document.addEventListener("input", e => { if (e.target.id === "q"){ S.kit.q = e.target.value; render(); } if (e.target.id === "lblQ"){ S.lbl.q = e.target.value; render(); const q = $("#lblQ"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
/* One tap: jump to the print page with just these tags and open the print dialog. */
function printNow(sel){ S.lbl.sel = sel; S.lbl.only = true; if (location.hash !== "#labels") location.hash = "labels"; else render(); setTimeout(() => window.print(), 450); }
$("#sync").onclick = () => { flush(); refresh(); toast("Syncing…"); };

/* ---------------- boot ---------------- */
paintMe(); setSync();
const cached = ls.get("fk_cache", null);
if (cached && !DEMO){ ingest(cached); render(); }
refresh(true).then(() => flush());
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.FK = {S, resolve, onDecoded, openScanner, closeScanner};
})();
