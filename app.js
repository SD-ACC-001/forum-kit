/* FORUM KIT — app */
(() => {
"use strict";

const CFG = window.FK_CONFIG || {};
const DEMO = !CFG.API_URL;
const SITE = (CFG.SITE_URL || (location.origin + location.pathname)).replace(/#.*$/, "");
const VERSION = "2.3.0";

/* ---------------- reference data ---------------- */
/* Departments and categories. Codes are printed on tags: add new ones freely, never rename a code in use. */
const DEPTS = [
  ["TECH", "Technical", [["LX","Lighting"],["SND","Sound"],["RF","Radio mics"],["VID","Video"],["COM","Comms"],["PWR","Power & distro"],["RIG","Rigging"],["STG","Staging"],["DRP","Drapes & soft goods"],["CAS","Cases & racks"]]],
  ["IT", "IT & network", [["IT","Computers & devices"],["NET","Network"]]],
  ["FOH", "Front of house", [["POS","Tills & card machines"],["FOH","Front of house"]]],
  ["BAR", "Bar & café", [["BAR","Bar & café"]]],
  ["BLD", "Building & safety", [["FAC","Facilities & tools"],["SAF","Safety equipment"]]],
  ["PROD", "Production stock", [["PRP","Props"],["WAR","Wardrobe"],["FUR","Furniture"]]],
  ["STOCK", "Consumables", [["CON","Consumables"]]]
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
/* Places. The list in config.js is the starting set; places added in the app (and edits to the starting
   ones) are saved as "place" records. A place can sit inside another: Sound store › Battery rack 1. */
const CFGLOCS = (CFG.LOCATIONS || []).filter(l => l && l.code && l.name).map((l, n) => ({code:String(l.code).toUpperCase(), name:String(l.name), parent:"", hold:"", cfg:true, n}));
const LOCDEF = [], LOCS = [];
function rebuildLocs(){
  const m = new Map(CFGLOCS.map(l => [l.code, {...l}]));
  Object.values((typeof S !== "undefined" && S.docs?.place) || {}).forEach(p => {
    const code = String(p.code || p.id || "").toUpperCase(); if (!code) return;
    const base = m.get(code) || {code, cfg:false, n:999};
    m.set(code, {...base, name:String(p.name || base.name || ""), parent:String(p.parent || "").toUpperCase(), hold:p.hold || "", hidden:!!p.hidden});
  });
  const all = [...m.values()].filter(l => !l.hidden && l.name);
  all.forEach(l => { if (l.parent && (l.parent === l.code || !all.some(x => x.code === l.parent))) l.parent = ""; });
  const out = [], seen = new Set();
  const walk = (par, depth) => all.filter(l => l.parent === par).sort((a, b) => (a.n - b.n) || a.name.localeCompare(b.name)).forEach(l => { if (seen.has(l.code)) return; seen.add(l.code); out.push({...l, depth}); walk(l.code, depth + 1); });
  walk("", 0);
  all.filter(l => !seen.has(l.code)).forEach(l => out.push({...l, parent:"", depth:0}));
  LOCDEF.length = 0; LOCDEF.push(...out); LOCS.length = 0; LOCS.push(...out.map(l => l.name));
}
const locByCode = c => LOCDEF.find(l => l.code === String(c || "").toUpperCase());
const locByName = n => LOCDEF.find(l => l.name === n) || LOCDEF.find(l => l.name.toLowerCase() === String(n || "").toLowerCase());
const locKids = code => LOCDEF.filter(l => l.parent === code);
const locTree = code => [code, ...locKids(code).flatMap(k => locTree(k.code))];
const locNamesUnder = code => locTree(code).map(c => locByCode(c)?.name).filter(Boolean);
function locTrail(L){ const t = []; let x = L, g = 0; while (x && g++ < 20){ t.unshift(x); x = x.parent ? locByCode(x.parent) : null; } return t; }
const locPath = name => { const L = locByName(name); return L && L.parent ? locTrail(L).map(x => x.name).join(" › ") : (name || ""); };
const indent = d => d ? "\u00a0\u00a0\u00a0".repeat(d - 1) + "↳ " : "";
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
const parseD = s => { if (!s) return null; let m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], m[2]-1, +m[3]); m = String(s).match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/); return m ? new Date(+(m[3].length === 2 ? "20" + m[3] : m[3]), m[2]-1, +m[1]) : null; };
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
/* Test types. PAT and LOLER are built in; any others (flame retardant on drapes, extinguisher service…) are
   added in Testing and kept as a setting. Their dates live in the item's "tests" field as JSON. */
const TEST_BUILTIN = [
  {k:"pat", name:"PAT", short:"PAT", every:"12", lf:"patLast", ef:"patEvery", builtin:true},
  {k:"loler", name:"LOLER inspection", short:"LOLER", every:"6", lf:"lolerLast", ef:"lolerEvery", builtin:true}
];
const TEST_DEFAULT = [{k:"fr", name:"Flame retardant", short:"FR", every:"12", cats:["DRP"], tip:"Drapes, blacks, borders, legs, gauzes, cloths and scenery. Log the treatment or certificate date and the certificate number."}];
function TESTS(){ const x = S.docs?.setting?.tests?.list; return [...TEST_BUILTIN, ...(Array.isArray(x) ? x : TEST_DEFAULT).filter(t => t && t.k && !t.hidden)]; }
const testByK = k => TESTS().find(t => t.k === k);
function tjson(i){ try { const x = JSON.parse(i?.tests || "{}"); return x && typeof x === "object" ? x : {}; } catch(e){ return {}; } }
const tLast = (i, T) => T.builtin ? i[T.lf] || "" : tjson(i)[T.k]?.l || "";
const tEvery = (i, T) => T.builtin ? i[T.ef] || "" : tjson(i)[T.k]?.e || "";
const tCert = (i, T) => T.builtin ? "" : tjson(i)[T.k]?.c || "";
const tDue = (i, T) => due(tLast(i, T), tEvery(i, T));
/* field changes that set a test's last date / interval / certificate, merged with the item's other tests */
function tSet(i, T, v, base){
  if (T.builtin){ const o = {}; if ("l" in v) o[T.lf] = v.l; if ("e" in v) o[T.ef] = v.e; return o; }
  const all = base || tjson(i), cur = {...(all[T.k] || {})};
  ["l", "e", "c"].forEach(k => { if (k in v) cur[k] = v[k]; });
  if (!cur.l && !+cur.e && !cur.c) delete all[T.k]; else all[T.k] = cur;
  return {tests:Object.keys(all).length ? JSON.stringify(all) : ""};
}
const dues = i => TESTS().map(T => tDue(i, T)).filter(Boolean);
const duePairs = i => TESTS().map(T => [T, tDue(i, T)]).filter(x => x[1]);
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
  items: {}, shows: {}, docs: {}, stats: null, log: [], loaded: false, lastSync: null, online: navigator.onLine,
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
    Object.entries(op.inc || {}).forEach(([k, v]) => { if (k === "qty" || k === "qtyBad") cur[k] = String(Math.max(0, (Number(cur[k]) || 0) + (Number(v) || 0))); });
    if ((Number(cur.qtyBad) || 0) > (Number(cur.qty) || 0)) cur.qtyBad = String(Number(cur.qty) || 0);
    if (op.set && op.set.faultText){ cur.faultBy = byName; cur.faultAt = op.set.faultAt || t; }
    cur.updatedAt = t; cur.updatedBy = byName;
    st.items[id] = cur;
    if (op.log) st.log.unshift({time:t, id, action:op.log.action, detail:op.log.detail, by:byName});
  } else if (op.a === "show"){
    if (op.delete){ delete st.shows[op.show.id]; return; }
    const s = st.shows[op.show.id] ? clone(st.shows[op.show.id]) : {id:op.show.id, items:[], out:{}, back:{}};
    ["name","company","dates"].forEach(k => { if (k in op.show) s[k] = op.show[k]; });
    if (Array.isArray(op.show.items)) s.items = op.show.items.slice();
    st.shows[s.id] = s;
  } else if (op.a === "tick"){
    const s = st.shows[op.show]; if (!s) return;
    const n = clone(s); n[op.key] ||= {};
    if (op.on){ n[op.key][op.item] = t; if (!n.items.includes(op.item)) n.items.push(op.item); } else delete n[op.key][op.item];
    st.shows[n.id] = n;
  } else if (op.a === "doc"){
    st.docs ||= {}; const T = (st.docs[op.type] ||= {});
    if (op.type === "place" && op.was && op.data?.name && op.was !== op.data.name) Object.values(st.items).forEach(i => { if (i.loc === op.was || i.home === op.was){ const n = clone(i); if (n.loc === op.was) n.loc = op.data.name; if (n.home === op.was) n.home = op.data.name; st.items[i.id] = n; } });
    if (op.del) delete T[op.id]; else T[op.id] = op.merge ? {...(T[op.id] || {}), ...clone(op.data || {}), id:op.id} : {...clone(op.data || {}), id:op.id};
    if (op.log) st.log.unshift({time:t, id:op.log.id || op.id, action:op.log.action, detail:op.log.detail, by:byName});
  } else if (op.a === "upsert"){
    (op.items || []).forEach(src => { const id = String(src.id).toUpperCase(); const cur = st.items[id] ? clone(st.items[id]) : {id}; Object.entries(src).forEach(([k, v]) => { if (v != null && v !== "") cur[k] = String(v); }); cur.id = id; cur.updatedAt = t; cur.updatedBy = byName; st.items[id] = cur; });
    st.log.unshift({time:t, id:"ALL", action:"import", detail:"Import: " + (op.items || []).length + " items", by:byName});
  } else if (op.a === "import"){
    (op.items || []).forEach(i => st.items[i.id] = i); (op.shows || []).forEach(s => st.shows[s.id] = s);
  }
}

/* ---------------- API ---------------- */
const api = {
  async all(){
    if (DEMO){
      let d = ls.get("fk_demo", null);
      if (!d){ const r = await fetch("seed.json"); const j = await r.json(); d = {items:{}, shows:{}, docs:{}, log:[]}; j.items.forEach(i => d.items[i.id] = i); j.shows.forEach(s => d.shows[s.id] = s); d.log = j.log || []; ls.set("fk_demo", d); }
      return {items:Object.values(d.items), shows:Object.values(d.shows), docs:Object.entries(d.docs || {}).flatMap(([type, m]) => Object.values(m).map(x => ({type, id:x.id, data:x}))), log:d.log.slice(0, 600)};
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
      const d = ls.get("fk_demo", {items:{}, shows:{}, docs:{}, log:[]});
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
  const dc = {}; (j.docs || []).forEach(x => (dc[x.type] ||= {})[x.id] = {...(x.data || {}), id:x.id, _at:x.updatedAt, _by:x.updatedBy});
  const st = {items:it, shows:sh, docs:dc, log:(j.log || []).slice()};
  // re-apply changes still waiting to be sent, so the screen never jumps backwards
  S.queue.forEach(op => applyOp(st, op, S.me?.name || "You"));
  S.items = st.items; S.shows = st.shows; S.docs = st.docs; S.log = st.log; rebuildLocs();
  S.loaded = true; S.lastSync = new Date();
  ls.set("fk_cache", {items:Object.values(S.items), shows:Object.values(S.shows), docs:Object.entries(S.docs).flatMap(([type, m]) => Object.values(m).map(x => ({type, id:x.id, data:x}))), log:S.log.slice(0, 400), at:Date.now()});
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
const serKey = v => { const k = String(v ?? "").toUpperCase().replace(/[\s-]/g, ""); return /^(N\/?A|NONE|UNKNOWN|TBC|TBA|NOSERIAL|0+|\?+|X+)$/.test(k) ? "" : k; };
function serialOwner(serial, exceptId){ const k = serKey(serial); return k ? items().find(i => i.id !== exceptId && serKey(i.serial) === k) : null; }
function renameLocal(from, to){
  S.queue.forEach(o => { if (o.id === from) o.id = to; if (o.item === from) o.item = to; });
  ls.set("fk_queue", S.queue);
  if (route() === from) location.hash = to;
  toast(from + " was taken by someone else just now, so this one is " + to + ". Print its tag from here.", 6000);
}
function clashSheet(list, ops){
  const opOf = x => ops.find(o => o.qid === x.qid);
  const html = list.map((x, n) => {
    const op = opOf(x) || {};
    if (x.dup) return `<div class="faultbox"><b>Not added: that's already ${esc(x.dup.id)}</b><div>${esc(op.set?.name || x.id)} has serial ${esc(x.dup.serial)}, which belongs to <b>${esc(x.dup.name)}</b> (${esc(x.dup.id)}). One item, one record.</div><div style="display:flex;gap:8px;margin-top:10px"><a class="btn" href="#${esc(x.dup.id)}" data-close>Open ${esc(x.dup.id)}</a><button class="btn" data-fixser="${n}">Wrong serial? Fix it</button></div></div>`;
    if (x.taken) return `<div class="faultbox"><b>Not added: ${esc(x.id)} is taken</b><div>${esc(x.error)}. Leave the tag number blank and the app picks the next free one.</div><div style="margin-top:10px"><button class="btn" data-retake="${n}">Add it with the next free number</button></div></div>`;
    return `<div class="faultbox"><b>${esc(x.id)} was changed by ${esc(x.conflict[0].by || "someone else")} while you had it open</b>${x.conflict.map(c => `<div style="margin-top:6px"><b>${esc(c.k)}</b>: they set <b>${esc(c.theirs || "(blank)")}</b> · you entered <b>${esc(c.mine || "(blank)")}</b></div>`).join("")}<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" data-close>Keep theirs</button><button class="btn pri" data-force="${n}">Use mine</button></div></div>`;
  }).join("");
  openSheet(`<h3>${list.length > 1 ? list.length + " changes need a decision" : "This needs a decision"}</h3>${html}`, b => b.onclick = e => {
    const t = e.target.closest("[data-close],[data-force],[data-fixser],[data-retake]"); if (!t) return;
    if (t.dataset.close !== undefined){ closeSheet(); return; }
    const x = list[+(t.dataset.force ?? t.dataset.fixser ?? t.dataset.retake)], op = opOf(x);
    if (!op) return closeSheet();
    if (t.dataset.force !== undefined){ queueOp({...op, force:true, qid:undefined}); closeSheet(); toast("Your version saved"); }
    else if (t.dataset.retake !== undefined){ queueOp({...op, autoId:true, qid:undefined}); closeSheet(); }
    else { closeSheet(); setTimeout(() => sheetEdit(null, true, {...op.set, id:"", serial:op.set.serial}), 280); }
    t.closest(".faultbox")?.remove();
  });
}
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
    const res = r.results || [];
    // server gave a new item a different tag number (the one picked was taken meanwhile)
    res.filter(x => x.ok && x.renamed).forEach(x => renameLocal(x.renamed.from, x.renamed.to));
    const special = res.filter(x => !x.ok && (x.dup || x.conflict || x.taken));
    const failed = res.filter(x => !x.ok && !x.dup && !x.conflict && !x.taken);
    S.queue = S.queue.filter(o => !ops.find(p => p.qid === o.qid));
    ls.set("fk_queue", S.queue);
    if (failed.length) toast("Not saved: " + failed[0].error, 4000);
    if (special.length) setTimeout(() => clashSheet(special, ops), 400);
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
  const comps = all.flatMap(dues);
  const over = comps.filter(x => x.state === "over").length, soon = comps.filter(x => x.state === "soon").length, ok = comps.length - over - soon;
  const overItems = all.filter(i => dues(i).some(x => x.state === "over"));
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
    all.filter(lowStock).length ? row("#stock", `${all.filter(lowStock).length} consumable${all.filter(lowStock).length > 1 ? "s" : ""} running low`, esc(all.filter(lowStock).slice(0, 3).map(i => i.name).join(", "))) : "",
    docs("loan").filter(l => !l.returned && l.due && l.due < todayIso()).length ? row("#loans", `${docs("loan").filter(l => !l.returned && l.due < todayIso()).length} loan(s) overdue`, "") : "",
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
  <div class="tiles mini">${tile("#today", "sun", "Today")}${tile("#bookings", "cal", "Bookings")}${tile("#loans", "hand", "Loans")}${tile("#checks", "check", "Checks")}${tile("#compliance", "shield", "Testing")}${tile("#stock", "stack", "Stock", "", all.filter(lowStock).length || "")}${tile("#reports", "chart", "Reports")}${tile("#more", "list", "Everything")}</div>
  <div class="sec"><h2>Needs attention</h2></div>
  <div class="rows">${attn.join("") || `<div class="row"><div class="t"><b>Nothing outstanding</b></div></div>`}</div>
  ${shows.length ? `<div class="sec"><h2>Shows</h2><a href="#shows">All</a></div><div class="rows">${shows.map(sh => row("#show-" + esc(sh.id), esc(sh.name), esc(sh.dates || ""), `${Object.keys(sh.out||{}).length}/${sh.items.length} loaded`)).join("")}</div>` : ""}
  <div class="sec"><h2>Testing</h2></div>
  <div class="card pad"><b>${pct}% in date</b>
    <div class="compbar"><span style="width:${ok/tot*100}%;background:var(--ok)"></span><span style="width:${soon/tot*100}%;background:var(--warn)"></span><span style="width:${over/tot*100}%;background:var(--bad)"></span></div>
    <div class="legend"><span><i class="dot" style="background:var(--ok)"></i>${ok} in date</span><span><i class="dot" style="background:var(--warn)"></i>${soon} due in 30 days</span><span><i class="dot" style="background:var(--bad)"></i>${over} overdue</span></div>
  </div>
  <div class="sec"><h2>Locations</h2><a href="#locs">All</a></div>
  <div class="rows">${Object.entries(locs).sort((a, b) => a[0].localeCompare(b[0])).map(([l, v]) => { const L = locByName(l); return `<${L ? `a href="#loc-${esc(L.code)}"` : `button data-loc="${esc(l)}"`} class="row"><div class="t"><b>${esc(locPath(l))}</b>${v.f ? `<small>${v.f} need attention</small>` : ""}</div><span class="r">${v.n}</span>${CHEV}</${L ? "a" : "button"}>`; }).join("")}</div>
  <div class="sec"><h2>Recent activity</h2></div>
  <div class="rows"><ul class="feed">${feed.map(h => { const it = S.items[h.id] || {name:h.id}; return `<li><span class="when">${ago(h.time)}</span><div><a href="#${esc(h.id)}">${esc(h.detail)}</a><small>${esc(it.name)} · ${esc(h.by)}</small></div></li>`; }).join("") || "<li>No activity yet.</li>"}</ul></div>
  ${DEMO ? `<p class="note">Demo mode: changes are kept on this device only.</p>` : ""}`;
}

function kitMatch(i){
  const k = S.kit, q = k.q.toLowerCase().trim();
  if (!catOk(k, i)) return false;
  if (k.loc){ const l = i.status === "out" ? "Out: " + (i.holder || "?") : i.loc; if (l !== k.loc) return false; }
  if (k.f === "due" && !dues(i).some(x => x.state !== "ok")) return false;
  if (k.f === "case" && !isCase(i)) return false;
  if (k.f === "consumable" && !isCons(i)) return false;
  if (k.f === "hired" && !["hired","leased","borrowed"].includes(i.own)) return false;
  if (k.f && !["due","case","consumable","hired"].includes(k.f) && i.status !== k.f) return false;
  if (k.f && k.f !== "retired" && i.status === "retired") return false;
  if (!k.f && i.status === "retired" && !q) return false;
  return !q || [i.id, i.name, i.make, i.model, i.serial, i.barcode, i.loc, i.holder, i.notes, i.tags, i.host, i.ip, i.mac, i.supplier, i.faultText, i.dmx ? "add " + i.dmx + " " + i.dmx : "", i.chMode].join(" ").toLowerCase().includes(q);
}
function itemRow(i, extra = ""){
  const d = dues(i).sort((a, b) => a.days - b.days)[0];
  return `<a class="it" href="#${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.status === "out" ? i.holder : i.loc)}</small></div><div class="st">${pill(i.status)}${d && d.state !== "ok" ? `<small style="color:${COMPC[d.state]}">${d.state === "over" ? "Test overdue" : "Test due " + uk(d.date)}</small>` : ""}${extra}</div></a>`;
}
function kitSort(a, b){ const s = S.kit.sort || "id"; if (s === "name") return a.name.localeCompare(b.name); if (s === "loc") return (a.loc || "").localeCompare(b.loc || "") || a.id.localeCompare(b.id, "en", {numeric:true}); if (s === "value") return Number(b.value || 0) - Number(a.value || 0); if (s === "recent") return (b.updatedAt || "").localeCompare(a.updatedAt || ""); return 0; }
function vKit(){
  const list = items().filter(kitMatch).sort(kitSort), k = S.kit;
  const fname = {due:"Tests due or overdue", out:"Checked out", rig:"In the rig", store:"In store", fault:"Faulty", missing:"Missing", retired:"Retired", case:"Cases", consumable:"Consumables", hired:"Hired, leased or borrowed"};
  const canAudit = k.loc && !k.loc.startsWith("Out:");
  return `
  <div class="search"><input id="q" type="search" placeholder="Search ${items().length} items, tags, serials…" value="${esc(k.q)}" autocomplete="off" aria-label="Search kit" enterkeyhint="search">
  ${catChips(k, "dept", "cat")}${kitFilters()}</div>
  ${bulkBar()}
  ${k.loc || k.f ? `<div class="rows" style="margin-top:8px"><div class="row"><div class="t"><b>${esc(k.loc || fname[k.f])}</b><small>${list.length} item${list.length === 1 ? "" : "s"}</small></div><span style="margin-left:auto;display:flex;gap:8px">${canAudit ? `<button class="btn pri" id="auditGo">Audit room</button>` : ""}<button class="btn" id="clrF">Clear</button></span></div></div>` : ""}
  <div class="sec" style="margin-top:16px"><h2>${list.length} item${list.length === 1 ? "" : "s"}</h2><button id="addItem">Add item</button></div>
  <div class="list">${list.slice(0, 500).map(i => S.bulk ? `<button class="it" data-bsel="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.status === "out" ? i.holder : i.loc)}</small></div><span class="st"><span class="tick ${S.bulk.has(i.id) ? "on" : ""}">${S.bulk.has(i.id) ? "✓" : ""}</span></span></button>` : itemRow(i, isCase(i) ? `<small>${kids(i.id).length} inside</small>` : isCons(i) ? `<small style="${lowStock(i) || +i.qtyBad ? "color:var(--bad)" : ""}">${usable(i)} ${esc(i.unit || "")}${+i.qtyBad ? " · " + esc(i.qtyBad) + " broken" : ""}</small>` : i.dmx || i.chMode ? `<small>${[i.dmx ? "Add " + esc(i.dmx) : "", esc(i.chMode)].filter(Boolean).join(" · ")}</small>` : i.parent ? `<small>in ${esc(i.parent)}</small>` : "")).join("") || `<p style="color:var(--mute)">Nothing matches.</p>`}</div>`;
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
  const X = itemExtras(i);
  const photo = i.faultPhoto ? `<img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(i.faultPhoto)}&sz=w1200" alt="Fault photo" loading="lazy">` : "";
  return `
  <section class="ihead">
    <div class="idbig">${esc(i.id)}</div>
    <h1>${esc(i.name)}</h1>
    <div class="meta">${esc([i.make, i.model].filter(Boolean).join(" "))}${i.serial ? ` · S/N ${esc(i.serial)}` : ""}</div>
    <div class="tagrow">${pill(i.status)}<span>·</span><span>${esc(CATS[i.cat] ? DEPTNAME[deptOf(i.cat)] + " · " + CATS[i.cat][0] : i.cat)}</span></div>
    <div class="stat"><div><small>Now</small><b>${i.status === "out" ? esc(i.holder) : locByName(i.loc) ? `<a href="#loc-${esc(locByName(i.loc).code)}" style="color:inherit">${esc(i.loc)}</a>` : esc(i.loc)}</b></div><div><small>Home</small><b>${esc(i.home || "—")}</b></div><div><small>Last touched</small><b>${ago(i.updatedAt || h[0]?.time)}</b></div></div>
  </section>
  ${i.faultText ? `<div class="faultbox"><b>Fault · ${esc(stageName(i.faultStage))}</b> · <span style="color:var(--mute)">${ago(i.faultAt)}${i.faultBy ? ", " + esc(i.faultBy) : ""}${i.repairBy ? " · with " + esc(i.repairBy) : ""}</span><div>${esc(i.faultText)}</div>${photo}</div>` : ""}
  ${X.top}
  <div class="acts">
    ${i.status === "out" ? actBtn("in", "Check in") : actBtn("out", "Check out")}
    ${actBtn("move", i.status === "out" ? "Check in to…" : "Place")}
    ${i.faultText ? actBtn("fix", "Mark fixed") : actBtn("fault", "Report fault")}
    ${TESTS().filter(T => +tEvery(i, T)).map(T => `<button class="act" data-tpass="${esc(T.k)}"><svg viewBox="0 0 24 24">${IC[T.k === "loler" ? "loler" : "pat"]}</svg>${esc(T.short)} ${T.builtin ? "passed" : "done"}</button>`).join("")}
    ${i.status === "missing" ? actBtn("found", "Found it", "move") : ""}
    ${actBtn("edit", "Edit")}
    ${X.acts}
  </div>
  <div class="grid2">
    <div class="card pad"><h2>Details</h2><dl class="kv">
      ${TESTS().filter(T => T.builtin || +tEvery(i, T) || tLast(i, T)).map(T => compRow(esc(T.short), tDue(i, T), tLast(i, T)) + (tCert(i, T) ? `<dt>${esc(T.short)} cert</dt><dd>${esc(tCert(i, T))}</dd>` : "")).join("")}
      <dt>Value</dt><dd>${+i.value ? "£" + Number(i.value).toLocaleString("en-GB") : "—"}</dd>${X.details}
      <dt>Notes</dt><dd>${esc(i.notes || "—")}</dd></dl>
      <div class="qrmini"><div class="q">${qrSvg(tagUrl(i.id))}</div><div><div class="tagid">${esc(i.id)}</div><small style="color:var(--mute);font-size:13px">Scan with the app, or any phone camera.</small><div class="links"><button data-act="print">Print tag</button></div></div></div>
    </div>
    <div class="card"><h2 style="padding:14px 14px 0">History</h2><ul class="feed">${h.slice(0, 60).map(l => `<li><div>${esc(l.detail)}<small>${esc(l.by)} · ${ukT(l.time)}</small></div></li>`).join("") || "<li>No history yet.</li>"}</ul></div>
  </div>
  ${X.inside}`;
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
  ${!mode ? showExtras(sh) : ""}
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
S.lbl = Object.assign({kind:"items", size:"l21", bc:false, cat:"ALL", loc:"", q:"", sel:{}, only:false}, ls.get("fk_lbl2", {}), {sel:{}, only:false, q:""});
const saveLbl = () => ls.set("fk_lbl2", {size:S.lbl.size, bc:S.lbl.bc});
function labelHtml(x, size, bc){
  const isLoc = !!x.code, small = LSIZES[size]?.small;
  const qrText = isLoc ? locUrl(x.code) : tagUrl(x.id), barText = isLoc ? locBar(x.code) : x.id;
  const title = isLoc ? x.name : x.id, sub = isLoc ? (x.parent && locByCode(x.parent) ? locByCode(x.parent).name.toUpperCase() + " · " + x.code : "LOCATION · " + x.code) : x.name;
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
  ${z.small ? "" : `<div class="chips" style="margin-top:10px"><button class="chip ${L.bc ? "on" : ""}" id="lblBc">${L.bc ? "Barcode on · tap to remove" : "Add a barcode too"}</button></div>`}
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
  return `<section class="page"><h1>Locations</h1><div class="meta">${LOCDEF.length} tagged places${extra.length ? ` · ${extra.length} untagged` : ""}</div></section>
  <div class="rows">${LOCDEF.map(l => { const names = locNamesUnder(l.code), here = all.filter(i => names.includes(i.loc) && i.status !== "out"); const f = here.filter(i => i.status === "fault" || i.status === "missing").length + here.filter(i => isCons(i) && +i.qtyBad).length; const nk = locKids(l.code).length; return `<a class="row" href="#loc-${esc(l.code)}" ${l.depth ? `style="padding-left:${14 + l.depth * 18}px"` : ""}><div class="t"><b>${l.depth ? `<span style="color:var(--mute)">↳</span> ` : ""}${esc(l.name)}</b><small><span class="id">LOC-${esc(l.code)}</span>${nk ? ` · ${plural(nk, "place")} inside` : ""}${f ? ` · ${f} need attention` : ""}</small></div><span class="r">${here.length}</span>${CHEV}</a>`; }).join("")}</div>
  <button class="btn full" data-addplace="" style="margin-top:10px">Add a place</button>
  ${extra.length ? `<div class="sec"><h2>Not on the list</h2></div><div class="rows">${extra.map(l => `<button class="row" data-loc="${esc(l)}"><div class="t"><b>${esc(l)}</b><small>Typed in by hand · no tag</small></div><span class="r">${all.filter(i => i.loc === l && i.status !== "out").length}</span>${CHEV}</button>`).join("")}</div>` : ""}
  <div class="stack" style="margin-top:16px"><button class="btn pri full" id="placeAny">Place kit · scan location then items</button><button class="btn full" id="printLocs">Print all location tags</button></div>
  <p class="note">Put places inside places: a battery rack inside the sound store, a shelf inside a rack. Counts include everything inside. Keep a place's code the same once its tag is up.</p>`;
}
function vLoc(code){
  const L = locByCode(code);
  if (!L) return `<section class="page"><h1>Unknown location</h1><div class="meta">LOC-${esc(code)} isn't on the list.</div></section><a class="btn full" href="#locs">All locations</a>`;
  const kidsL = locKids(L.code), names = locNamesUnder(L.code), all = active();
  const here = all.filter(i => i.loc === L.name && i.status !== "out");
  const inner = all.filter(i => i.loc !== L.name && names.includes(i.loc) && i.status !== "out");
  const home = all.filter(i => i.home === L.name && i.loc !== L.name && !names.includes(i.loc));
  const every = [...here, ...inner], tagged = every.filter(i => !isCons(i)), cons = every.filter(isCons);
  const bad = tagged.filter(i => i.status === "fault" || i.status === "missing"), good = tagged.length - bad.length;
  const trail = locTrail(L).slice(0, -1);
  const hold = +L.hold, short = hold && good < hold;
  return `<section class="ihead"><div class="idbig">LOC-${esc(L.code)}</div>
  ${trail.length ? `<div class="meta">${trail.map(x => `<a href="#loc-${esc(x.code)}">${esc(x.name)}</a>`).join(" › ")} ›</div>` : ""}
  <h1>${esc(L.name)}</h1><div class="meta">${plural(here.length, "item")} here${inner.length ? ` · ${inner.length} more in the places inside` : ""}${home.length ? ` · ${home.length} belong here but are elsewhere` : ""}</div>
  ${tagged.length || cons.length || hold ? `<div class="stat"><div><small>Working</small><b ${short ? `style="color:var(--bad)"` : ""}>${good}${hold ? ` / ${hold}` : ""}</b></div><div><small>Faulty or missing</small><b ${bad.length ? `style="color:var(--bad)"` : ""}>${bad.length}</b></div>${cons.length ? `<div><small>Stock lines</small><b>${cons.length}</b></div>` : ""}</div>` : ""}</section>
  ${short ? `<div class="faultbox"><b>Short: ${good} working, should hold ${hold}</b><div>${hold - good} down${bad.length ? ` · ${bad.length} reported faulty or missing` : ""}.</div></div>` : ""}
  <div class="acts">
    <button class="act" id="placeHere" data-code="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.move}</svg>Place kit here</button>
    <button class="act" id="auditHere" data-name="${esc(L.name)}"><svg viewBox="0 0 24 24">${IC.edit}</svg>Audit</button>
    <button class="act" data-addplace="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.plus}</svg>Add a place inside</button>
    <button class="act" data-editplace="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.edit}</svg>Edit place</button>
    <button class="act" id="printLoc" data-code="${esc(L.code)}"><svg viewBox="0 0 24 24">${IC.print}</svg>Print tag</button>
  </div>
  ${kidsL.length ? `<div class="sec"><h2>Places inside (${kidsL.length})</h2></div><div class="rows">${kidsL.map(k => { const nn = locNamesUnder(k.code), kk = all.filter(i => nn.includes(i.loc) && i.status !== "out"), kt = kk.filter(i => !isCons(i)), kb = kt.filter(i => i.status === "fault" || i.status === "missing").length, kg = kt.length - kb, kh = +k.hold, kc = kk.filter(i => isCons(i) && +i.qtyBad).length; return `<a class="row" href="#loc-${esc(k.code)}"><div class="t"><b>${esc(k.name)}</b><small>${kh ? `${kg} of ${kh} working` : `${kg} working`}${kb ? ` · <span style="color:var(--bad)">${kb} faulty or missing</span>` : ""}${kc ? ` · <span style="color:var(--bad)">broken stock</span>` : ""}${locKids(k.code).length ? ` · ${plural(locKids(k.code).length, "place")} inside` : ""}</small></div><span class="r" ${kh && kg < kh ? `style="color:var(--bad)"` : ""}>${kk.length}</span>${CHEV}</a>`; }).join("")}</div>` : ""}
  ${cons.length ? `<div class="sec"><h2>Stock here</h2></div><div class="list">${cons.map(i => itemRow(i, `<small style="${lowStock(i) || +i.qtyBad ? "color:var(--bad)" : ""}">${usable(i)} usable${+i.qtyBad ? ` · ${i.qtyBad} broken` : ""}</small>`)).join("")}</div>` : ""}
  <div class="sec"><h2>Here now</h2></div>
  <div class="list">${here.filter(i => !isCons(i)).map(i => itemRow(i)).join("") || `<p style="color:var(--mute)">Nothing logged directly here.</p>`}</div>
  ${inner.filter(i => !isCons(i)).length ? `<div class="sec"><h2>In the places inside</h2></div><div class="list">${inner.filter(i => !isCons(i)).map(i => itemRow(i, `<small>${esc(i.loc)}</small>`)).join("")}</div>` : ""}
  ${home.length ? `<div class="sec"><h2>Belongs here, currently elsewhere</h2></div><div class="list">${home.map(i => itemRow(i)).join("")}</div>` : ""}
  <div class="qrmini" style="margin-top:18px"><div class="q">${qrSvg(locUrl(L.code))}</div><div><div class="tagid">${esc(locBar(L.code))}</div><small style="color:var(--mute);font-size:13px">Location tag. Scan it while placing kit to drop everything into ${esc(L.name)}.</small></div></div>`;
}
/* Add or edit a place. parentCode puts a new place inside another one. */
async function sheetPlace(L, parentCode){
  if (!await needAuth()) return;
  const isNew = !L, P = L || {code:"", name:"", parent:parentCode || "", hold:""};
  const banned = isNew ? new Set() : new Set(locTree(P.code));
  const opts = `<option value="">Nowhere · a top-level place</option>` + LOCDEF.filter(l => !banned.has(l.code)).map(l => `<option value="${esc(l.code)}" ${l.code === P.parent ? "selected" : ""}>${esc(indent(l.depth) + l.name)}</option>`).join("");
  const here = isNew ? [] : active().filter(i => i.loc === P.name || i.home === P.name);
  openSheet(`<h3>${isNew ? "Add a place" : "Edit " + esc(P.name)}</h3>${isNew && parentCode ? `<p class="sub">Inside ${esc(locPath(locByCode(parentCode)?.name))}</p>` : ""}
    <label class="fld"><span>Name</span><input id="pN" value="${esc(P.name)}" placeholder="e.g. Battery rack 1" autocomplete="off"></label>
    <label class="fld"><span>Inside</span><select id="pP">${opts}</select></label>
    <div class="row2"><label class="fld"><span>Tag code</span><input id="pC" value="${esc(P.code)}" ${isNew ? "" : "disabled"} placeholder="Automatic" autocapitalize="characters"></label>
    <label class="fld"><span>Should hold (optional)</span><input id="pH" inputmode="numeric" value="${esc(P.hold)}" placeholder="e.g. 24"></label></div>
    <p class="note" style="margin-top:0">"Should hold" is how many tagged items live here when everything's working. The place shows as short when fewer are working.</p>
    <button class="btn pri full" id="pGo">${isNew ? "Add place" : "Save"}</button>
    ${!isNew ? `<button class="btn full" id="pDel" style="margin-top:10px">Remove this place</button>` : ""}`, b => {
    const g = s => b.querySelector(s).value.trim();
    b.querySelector("#pGo").onclick = () => {
      const name = g("#pN").replace(/\s+/g, " "), parent = g("#pP"), hold = g("#pH");
      if (!name) return toast("Give the place a name");
      if (hold && !/^\d+$/.test(hold)) return toast("Should hold is a number, e.g. 24");
      const same = LOCDEF.find(l => l.code !== P.code && l.name.toLowerCase() === name.toLowerCase());
      if (same) return toast(`${same.name} already exists${same.parent ? " in " + locPath(same.name).split(" › ").slice(0, -1).join(" › ") : ""}. Give this one a different name, e.g. "${(locByCode(parent)?.name || "Store")} ${name}".`, 6000);
      let code = P.code;
      if (isNew){
        code = g("#pC").toUpperCase();
        if (!code){ const stem = ((parent ? parent + "-" : "") + name.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 6)) || "PLACE"; code = stem; let n = 2; while (locByCode(code) || S.docs?.place?.[code]) code = stem + n++; }
        if (!/^[A-Z0-9-]{2,30}$/.test(code)) return toast("Tag codes use capitals, numbers and hyphens");
        if (locByCode(code)) return toast("LOC-" + code + " is already used");
      }
      const data = {code, name, parent, hold, hidden:false};
      const was = !isNew && P.name !== name ? P.name : "";
      queueOp({a:"doc", type:"place", id:code, data, merge:true, ...(was ? {was} : {}), log:{id:"LOC-" + code, action:"edit", detail:(isNew ? "Place added: " : "Place changed: ") + [locByCode(parent)?.name, name].filter(Boolean).join(" › ") + (was ? " (was " + was + ")" : "")}});
      closeSheet(); if (isNew) location.hash = "loc-" + code; toast(isNew ? name + " added · print its tag from here" : "Saved" + (was && here.length ? " · " + plural(here.length, "item") + " moved with it" : ""));
    };
    b.querySelector("#pDel")?.addEventListener("click", () => {
      if (locKids(P.code).length) return toast("Move or remove the places inside it first");
      if (here.length) return toast(plural(here.length, "item") + " still in or homed to " + P.name + ". Move them first.");
      if (!confirm("Remove " + P.name + "? Its tag stops working.")) return;
      const op = P.cfg ? {a:"doc", type:"place", id:P.code, data:{code:P.code, name:P.name, hidden:true}, merge:true} : {a:"doc", type:"place", id:P.code, del:true};
      queueOp({...op, log:{id:"LOC-" + P.code, action:"edit", detail:"Place removed: " + P.name}}); closeSheet(); location.hash = "locs"; toast("Removed");
    });
  });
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

/* ====================================================================== */
/* v2: everything below adds the features on top of the core app          */
/* ====================================================================== */

/* ---------- shared helpers ---------- */
const docs = type => Object.values(S.docs[type] || {});
const doc = (type, id) => S.docs[type]?.[id];
const uid = p => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function docOp(type, id, data, log, merge){ queueOp({a:"doc", type, id, data, merge:!!merge, log}); }
const todayIso = () => iso(today());
const addDays = (d, n) => { const x = parseD(d) || today(); x.setDate(x.getDate() + n); return iso(x); };
const overlaps = (a1, a2, b1, b2) => (a1 || "") <= (b2 || b1 || "9999") && (b1 || "") <= (a2 || a1 || "9999");
const money = v => "£" + Number(v || 0).toLocaleString("en-GB", {minimumFractionDigits:0, maximumFractionDigits:2});
const plural = (n, w, ws) => n + " " + (n === 1 ? w : (ws || w + "s"));
const KIND = {"":"Item", case:"Case / kit", consumable:"Consumable"};
const OWN = [["", "Owned"], ["leased", "Leased"], ["hired", "Hired in"], ["borrowed", "Borrowed"], ["loaned", "Ours, on long-term loan out"]];
const ownName = v => (OWN.find(o => o[0] === (v || "")) || OWN[0])[1];
const FSTAGE = [["reported","Reported"],["quarantine","Quarantined"],["repair","Away for repair"],["testing","Testing"]];
const stageName = s => (FSTAGE.find(f => f[0] === (s || "reported")) || FSTAGE[0])[1];
const isCase = i => i?.kind === "case";
const isCons = i => i?.kind === "consumable";
const kids = id => active().filter(x => x.parent === id);
const usable = i => Math.max(0, Number(i.qty || 0) - Number(i.qtyBad || 0));
const lowStock = i => isCons(i) && i.qtyMin !== "" && i.qtyMin != null && usable(i) <= Number(i.qtyMin);
const daysTo = d => { const x = parseD(d); return x ? Math.round((x - today()) / 864e5) : null; };
const dueTxt = d => { const n = daysTo(d); return n == null ? "—" : n < 0 ? `${-n} day${n === -1 ? "" : "s"} overdue` : n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`; };
const tile = (href, ic, label, sub = "", badge = "") => `<a class="tile" href="${href}"><svg viewBox="0 0 24 24">${IC[ic] || IC.plus}</svg><b>${label}</b>${sub ? `<small>${sub}</small>` : ""}${badge ? `<i class="badge">${badge}</i>` : ""}</a>`;
Object.assign(IC, {
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  hand:'<path d="M7 11V5a2 2 0 0 1 4 0v5M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-2-4a2 2 0 0 1 3-2l1 2"/>',
  check:'<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  box:'<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  stack:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  note:'<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  pin:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>'
});
const btnA = (id, ic, label, attrs = "") => `<button class="act" ${id ? `id="${id}"` : ""} ${attrs}><svg viewBox="0 0 24 24">${IC[ic]}</svg>${label}</button>`;
function confirmFaulty(list){
  const bad = list.filter(i => i && (i.faultText || i.status === "fault"));
  if (!bad.length) return true;
  return confirm(`${plural(bad.length, "item")} on this list ${bad.length === 1 ? "has" : "have"} an open fault:\n\n${bad.slice(0, 8).map(i => i.id + " " + i.name + " — " + (i.faultText || "fault")).join("\n")}\n\nUse ${bad.length === 1 ? "it" : "them"} anyway?`);
}
/* Every change to a case also moves what's inside it */
function cascade(i, set, action, detail){
  if (!isCase(i)) return 0;
  const ks = kids(i.id); ks.forEach(k => { const s = {...set}; if (s.status && k.faultText && s.status !== "out") s.status = "fault"; update(k.id, s, action, detail + " (in " + i.id + ")"); });
  return ks.length;
}
function csvCell(v){ v = String(v ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function download(name, text, type = "text/csv"){ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function parseCsv(text){
  const delim = (text.split("\n")[0].match(/\t/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? "\t" : ",";
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (q){ if (c === '"'){ if (text[i + 1] === '"'){ cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim){ row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r"){ if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur !== "" || row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ""));
}
/* Pick kit from a searchable list. sel is a Set of ids; done(set) is called on Done */
function pickItems(title, sel, done, filter = () => true){
  const rows = q => active().filter(filter).filter(i => !q || [i.id, i.name, i.model, i.serial, i.loc, CATS[i.cat]?.[0]].join(" ").toLowerCase().includes(q)).slice(0, 250).map(i => `<button class="it" data-pick="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.status === "out" ? i.holder : i.loc)}${i.faultText ? " · ⚠ fault" : ""}</small></div><span class="st"><span class="tick ${sel.has(i.id) ? "on" : ""}">${sel.has(i.id) ? "✓" : ""}</span></span></button>`).join("");
  openSheet(`<h3>${esc(title)}</h3><div class="search" style="position:static;padding-top:0"><input id="pq" type="search" placeholder="Search kit" aria-label="Search kit"></div><div class="list" id="plist">${rows("")}</div>
    <div style="position:sticky;bottom:0;display:flex;gap:8px;margin-top:12px"><button class="btn" id="pScan" style="flex:1">Scan</button><button class="btn pri" id="pDone" style="flex:2">Done · <span id="pN">${sel.size}</span></button></div>`, b => {
    const paint = () => b.querySelector("#pN").textContent = sel.size;
    b.querySelector("#pq").oninput = e => b.querySelector("#plist").innerHTML = rows(e.target.value.toLowerCase());
    b.querySelector("#plist").onclick = e => { const p = e.target.closest("[data-pick]"); if (!p) return; const id = p.dataset.pick; sel.has(id) ? sel.delete(id) : sel.add(id); const t = p.querySelector(".tick"); t.classList.toggle("on", sel.has(id)); t.textContent = sel.has(id) ? "✓" : ""; paint(); };
    b.querySelector("#pDone").onclick = () => { closeSheet(); done(sel); };
    b.querySelector("#pScan").onclick = () => { closeSheet(); setTimeout(() => openScanner({type:"collect", title, sel, done}), 280); };
  });
}

/* ---------- More hub ---------- */
function vMore(){
  const all = active();
  const nf = all.filter(i => i.faultText).length, low = all.filter(lowStock).length;
  const loansOut = docs("loan").filter(l => !l.returned).length;
  const due = all.filter(i => dues(i).some(x => x.state !== "ok")).length;
  const bk = docs("booking").filter(b => (b.end || b.start) >= todayIso()).length;
  return `<section class="page"><h1>Everything</h1><div class="meta">Every part of Forum Kit</div></section>
  <div class="tiles">
    ${tile("#today", "sun", "Today", "What needs doing")}
    ${tile("#faults", "fault", "Faults & repairs", plural(nf, "open fault"), nf || "")}
    ${tile("#bookings", "cal", "Bookings", bk ? bk + " coming up" : "Reserve kit, spot clashes")}
    ${tile("#loans", "hand", "Loans & hires", loansOut ? loansOut + " out on loan" : "Lend out, hire in")}
    ${tile("#checks", "check", "Pre-show checks", "Nightly sign-offs")}
    ${tile("#compliance", "shield", "Testing & compliance", due ? due + " due or overdue" : "PAT, LOLER, warranties")}
    ${tile("#stock", "stack", "Consumables", low ? low + " running low" : "Batteries, gaffer, gels", low || "")}
    ${tile("#cases", "box", "Cases & kits", plural(all.filter(isCase).length, "case"))}
    ${tile("#shows", "mic", "Shows", "Pull lists, mic plots, get-out")}
    ${tile("#locs", "pin", "Locations", "Rooms and stores")}
    ${tile("#labels", "print", "Print tags", "A4 and label printers")}
    ${tile("#reports", "chart", "Reports", "Value, usage, who has what")}
    ${tile("#import", "upload", "Import & export", "Bring in your kit list")}
    ${tile("#me", "note", "Account & settings", S.me ? esc(S.me.name) : "Sign in")}
  </div>`;
}

/* ---------- Today ---------- */
function vToday(){
  const all = active(), t = todayIso(), wk = addDays(t, 7), mo = addDays(t, 30);
  const row = (href, b, s, r = "") => `<a class="row" href="${href}"><div class="t"><b>${b}</b>${s ? `<small>${s}</small>` : ""}</div>${r ? `<span class="r">${r}</span>` : ""}${CHEV}</a>`;
  const block = (title, arr) => arr.length ? `<div class="sec"><h2>${title} (${arr.length})</h2></div><div class="rows">${arr.join("")}</div>` : "";
  const faults = all.filter(i => i.faultText).map(i => row("#" + i.id, esc(i.id + " · " + i.name), esc(i.faultText), stageName(i.faultStage)));
  const bookingsNow = docs("booking").filter(b => overlaps(b.start, b.end, t, wk)).sort((a, b) => (a.start || "").localeCompare(b.start || "")).map(b => row("#booking-" + b.id, esc(b.title), esc(uk(b.start) + (b.end && b.end !== b.start ? " – " + uk(b.end) : "") + (b.who ? " · " + b.who : "")), plural((b.items || []).length, "item")));
  const bookingsLate = docs("booking").filter(b => b.end && b.end < t && (b.items || []).some(id => S.items[id]?.status === "out" && S.items[id]?.holder === b.title)).map(b => row("#booking-" + b.id, esc(b.title), "Booking ended " + uk(b.end) + ", kit still out", "Overdue"));
  const loans = docs("loan").filter(l => !l.returned && l.due && l.due <= wk).map(l => row("#loan-" + l.id, esc(l.borrower), plural((l.items || []).length, "item") + " · due back " + uk(l.due), dueTxt(l.due)));
  const hires = all.filter(i => i.returnDue && i.returnDue <= mo && ["hired","leased","borrowed"].includes(i.own)).map(i => row("#" + i.id, esc(i.id + " · " + i.name), esc(ownName(i.own) + (i.supplier ? " from " + i.supplier : "") + " · back " + uk(i.returnDue)), dueTxt(i.returnDue)));
  const tests = all.filter(i => dues(i).some(x => x.state !== "ok")).map(i => { const [T, d] = duePairs(i).sort((a, b) => a[1].days - b[1].days)[0]; return row("#" + i.id, esc(i.id + " · " + i.name), T.short + " " + (d.never ? "never done" : (d.state === "over" ? "overdue since " : "due ") + uk(d.date)), d.state === "over" ? "Overdue" : "Due soon"); });
  const low = all.filter(lowStock).map(i => row("#" + i.id, esc(i.name), `${usable(i)} ${esc(i.unit || "")} usable · min ${esc(i.qtyMin)}`, "Reorder"));
  const missing = all.filter(i => i.status === "missing").map(i => row("#" + i.id, esc(i.id + " · " + i.name), "Last logged at " + esc(i.loc)));
  const warr = all.filter(i => (i.warranty && i.warranty >= t && i.warranty <= mo) || (i.licence && i.licence <= mo)).map(i => row("#" + i.id, esc(i.id + " · " + i.name), i.licence && i.licence <= mo ? "Licence ends " + uk(i.licence) : "Warranty ends " + uk(i.warranty)));
  const runsToday = new Set(docs("checkrun").filter(r => r.date === t).map(r => r.check + "|" + (r.show || "")));
  const liveShows = Object.values(S.shows).filter(sh => { const x = doc("showx", sh.id) || {}; return x.start && overlaps(x.start, x.end, t, t); });
  const checksDue = liveShows.flatMap(sh => (doc("showx", sh.id)?.checks || []).filter(c => !runsToday.has(c + "|" + sh.id)).map(c => row("#checks", esc((allChecks().find(x => x.id === c)?.name || c) + " · " + sh.name), "Not signed off today", "Start")));
  const blocks = [block("Pre-show checks not done", checksDue), block("Open faults", faults), block("Bookings this week", bookingsNow), block("Booking kit not returned", bookingsLate), block("Loans due back", loans), block("Hires & leases due back", hires), block("Tests due or overdue", tests), block("Low stock", low), block("Missing", missing), block("Warranties & licences ending", warr)].filter(Boolean);
  return `<section class="page"><h1>Today</h1><div class="meta">${new Date().toLocaleDateString("en-GB", {weekday:"long", day:"numeric", month:"long"})}</div></section>
  ${blocks.join("") || `<div class="card pad" style="margin-top:16px"><b>All clear</b><p style="margin:6px 0 0;color:var(--mute)">No faults, nothing overdue, nothing running low.</p></div>`}
  <p class="note">The same list can arrive by email every morning: in the Google Sheet, menu FORUM KIT → Email the digest every morning.</p>`;
}

/* ---------- Faults & repairs workflow ---------- */
function vFaults2(){
  const f = items().filter(i => i.faultText || i.status === "fault").sort((a, b) => (b.faultAt || "").localeCompare(a.faultAt || ""));
  const m = items().filter(i => i.status === "missing");
  const groups = FSTAGE.map(([k, n]) => [k, n, f.filter(i => (i.faultStage || "reported") === k)]);
  const spent = items().reduce((s, i) => s + Number(i.repairCost || 0), 0);
  return `<section class="page"><h1>Faults & repairs</h1><div class="meta">${plural(f.length, "open fault")}${spent ? ` · ${money(spent)} spent on repairs to date` : ""}</div></section>
  <div class="stats">${groups.map(([k, n, a]) => `<a href="#faults"><b>${a.length}</b><small>${n}</small></a>`).join("")}</div>
  ${groups.map(([k, n, a]) => a.length ? `<div class="sec"><h2>${n}</h2></div><div class="list">${a.map(i => `<a class="it" href="#${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.faultText || "")}${i.repairBy ? " · with " + esc(i.repairBy) : ""}</small></div><div class="st"><small>${ago(i.faultAt)}</small><small>${esc(i.faultBy || "")}</small></div></a>`).join("")}</div>` : "").join("") || `<div class="card pad" style="margin-top:14px"><b>No open faults</b></div>`}
  ${m.length ? `<div class="sec"><h2>Missing (${m.length})</h2></div><div class="list">${m.map(i => itemRow(i)).join("")}</div>` : ""}
  ${(() => { const bs = active().filter(i => isCons(i) && +i.qtyBad); return bs.length ? `<div class="sec"><h2>Broken stock (${bs.length})</h2></div><div class="list">${bs.map(i => `<button class="it" data-sortbad="${esc(i.id)}">${ico(i)}<div class="t"><b>${esc(i.name)}</b><small>${esc(i.qtyBad)} broken · ${usable(i)} usable · ${esc(locPath(i.loc))}</small></div><div class="st"><small>Sort</small></div></button>`).join("")}</div>` : ""; })()}
  <p class="note">Faulty kit stays flagged on pull lists, bookings and loans until it's marked fixed. Quarantined and away-for-repair kit can't be checked out without a warning.</p>`;
}
async function sheetStage(i){
  if (!await needAuth()) return;
  const cur = i.faultStage || "reported";
  openSheet(`<h3>Repair progress</h3><p class="sub">${esc(i.id)} · ${esc(i.faultText || "")}</p>
    <div class="rows">${FSTAGE.map(([k, n]) => `<button class="row" data-stage="${k}"><div class="t"><b>${n}</b></div><span class="tick ${cur === k ? "on" : ""}">${cur === k ? "✓" : ""}</span></button>`).join("")}</div>
    <label class="fld" style="margin-top:12px"><span>Repairer (if away)</span><input id="rBy" value="${esc(i.repairBy || "")}" placeholder="e.g. White Light, in-house"></label>
    <button class="btn pri full" id="rGo">Save</button>`, b => {
    let st = cur;
    b.querySelectorAll("[data-stage]").forEach(r => r.onclick = () => { st = r.dataset.stage; b.querySelectorAll("[data-stage] .tick").forEach(t => { const on = t.closest("[data-stage]").dataset.stage === st; t.classList.toggle("on", on); t.textContent = on ? "✓" : ""; }); });
    b.querySelector("#rGo").onclick = () => {
      const by = b.querySelector("#rBy").value.trim(), set = {faultStage:st, repairBy:by, status:"fault"};
      if (st === "repair") { set.loc = by ? "Away for repair: " + by : "Away for repair"; }
      update(i.id, set, "fault", stageName(st) + (st === "repair" && by ? " · " + by : "")); closeSheet(); toast(stageName(st));
    };
  });
}
async function sheetFix(i){
  if (!await needAuth()) return;
  openSheet(`<h3>Back in service</h3><p class="sub">${esc(i.id)} · ${esc(i.faultText || "")}</p>
    <label class="fld"><span>What was done</span><textarea id="xWhat" rows="2" placeholder="e.g. Replaced fan, tested 2 hours"></textarea></label>
    <div class="row2"><label class="fld"><span>Cost £</span><input id="xCost" inputmode="decimal" placeholder="0"></label><label class="fld"><span>Back to</span><select id="xLoc">${locOpts(i.home || i.loc)}</select></label></div>
    <label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="xPat" style="width:24px;height:24px;min-height:0" ${+i.patEvery ? "checked" : ""}><span style="margin:0;font-size:15px">PAT tested after repair</span></label>
    <button class="btn pri full" id="xGo">Mark fixed</button>
    <button class="btn full" id="xOff" style="margin-top:10px">Can't be fixed · write it off</button>`, b => {
    b.querySelector("#xGo").onclick = () => {
      const what = b.querySelector("#xWhat").value.trim(), cost = Number(b.querySelector("#xCost").value || 0), l = b.querySelector("#xLoc").value;
      const set = {status:i.status === "out" ? "out" : statusForLoc(l), loc:i.status === "out" ? i.loc : l, faultText:"", faultAt:"", faultBy:"", faultPhoto:"", faultStage:"", repairBy:"", repairCost:String(Number(i.repairCost || 0) + cost)};
      if (b.querySelector("#xPat").checked) set.patLast = todayIso();
      update(i.id, set, "fix", "Fixed: " + (i.faultText || "") + (what ? " · " + what : "") + (cost ? " · " + money(cost) : ""));
      closeSheet(); toast("Back in service");
    };
    b.querySelector("#xOff").onclick = () => { if (!confirm("Write off " + i.id + "? It'll be retired and kept in the records.")) return; update(i.id, {status:"retired", faultStage:"", notes:(i.notes ? i.notes + " · " : "") + "Written off " + uk(todayIso()) + ": " + (i.faultText || "")}, "fix", "Written off: " + (i.faultText || "")); closeSheet(); toast("Written off"); };
  });
}

/* ---------- Bookings ---------- */
function clashes(itemIds, start, end, selfId){
  const out = {};
  itemIds.forEach(id => {
    const why = [];
    docs("booking").forEach(b => { if (b.id !== selfId && (b.items || []).includes(id) && overlaps(start, end, b.start, b.end)) why.push("Booked: " + b.title + " " + uk(b.start)); });
    docs("loan").forEach(l => { if (l.id !== selfId && !l.returned && (l.items || []).includes(id) && !l.back?.[id] && overlaps(start, end, l.out, l.due || "9999")) why.push("On loan to " + l.borrower); });
    Object.values(S.shows).forEach(sh => { const x = doc("showx", sh.id); if (sh.items.includes(id) && x?.start && overlaps(start, end, x.start, x.end)) why.push("On " + sh.name + " pull list"); });
    const it = S.items[id]; if (it?.faultText) why.push("Fault: " + it.faultText);
    if (it?.status === "retired") why.push("Retired");
    if (why.length) out[id] = why;
  });
  return out;
}
function vBookings(){
  const t = todayIso(), all = docs("booking").sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  const up = all.filter(b => (b.end || b.start || "") >= t), past = all.filter(b => (b.end || b.start || "") < t).reverse();
  const row = b => { const c = Object.keys(clashes(b.items || [], b.start, b.end, b.id)).length; return `<a class="row" href="#booking-${esc(b.id)}"><div class="t"><b>${esc(b.title)}</b><small>${esc(uk(b.start) + (b.end && b.end !== b.start ? " – " + uk(b.end) : "") + (b.who ? " · " + b.who : "") + " · " + plural((b.items || []).length, "item"))}</small></div>${c ? `<span class="r" style="color:var(--bad)">${c} clash${c > 1 ? "es" : ""}</span>` : ""}${CHEV}</a>`; };
  // simple 4-week strip
  const days = [...Array(28)].map((_, n) => addDays(t, n));
  const strip = `<div class="calstrip">${days.map(d => { const n = all.filter(b => overlaps(b.start, b.end, d, d)).length; const dt = parseD(d); return `<div class="cd ${n ? "on" : ""} ${d === t ? "now" : ""}" title="${n} booking(s)"><small>${dt.toLocaleDateString("en-GB", {weekday:"narrow"})}</small><b>${dt.getDate()}</b>${n ? `<i>${n}</i>` : ""}</div>`; }).join("")}</div>`;
  return `<section class="page"><h1>Bookings</h1><div class="meta">Reserve kit for rehearsals, hires and events. Clashes are flagged.</div></section>
  ${strip}
  <div class="sec"><h2>Coming up</h2><button id="newBooking">New booking</button></div>
  <div class="rows">${up.map(row).join("") || `<div class="row"><div class="t"><b>Nothing booked</b><small>Book kit so nobody else plans on it</small></div></div>`}</div>
  ${past.length ? `<div class="sec"><h2>Past</h2></div><div class="rows">${past.slice(0, 30).map(row).join("")}</div>` : ""}`;
}
function vBooking(id){
  const b = doc("booking", id); if (!b) return `<div class="card pad" style="margin-top:20px">Booking not found. <a href="#bookings">All bookings</a></div>`;
  const cl = clashes(b.items || [], b.start, b.end, b.id);
  const rows = (b.items || []).map(x => S.items[x] || {id:x, name:"Unknown tag", status:"missing", loc:"?"});
  const nOut = rows.filter(r => r.status === "out" && r.holder === b.title).length;
  return `<section class="ihead"><div class="idbig">Booking</div><h1>${esc(b.title)}</h1><div class="meta">${esc(uk(b.start) + (b.end && b.end !== b.start ? " – " + uk(b.end) : "") + (b.who ? " · " + b.who : ""))}</div>
    <div class="stat"><div><small>Items</small><b>${rows.length}</b></div><div><small>Out now</small><b>${nOut}</b></div><div><small>Clashes</small><b style="${Object.keys(cl).length ? "color:var(--bad)" : ""}">${Object.keys(cl).length}</b></div></div></section>
  ${b.notes ? `<div class="card pad" style="margin-top:12px">${esc(b.notes)}</div>` : ""}
  <div class="acts">${btnA("bkAdd", "plus", "Add kit")}${btnA("bkOut", "out", "Check all out")}${btnA("bkIn", "in", "Check all in")}${btnA("bkEdit", "edit", "Edit")}${btnA("bkPrint", "print", "Print list")}${btnA("bkDel", "trash", "Delete")}</div>
  <div class="list">${rows.map(r => itemRow(r, cl[r.id] ? `<small style="color:var(--bad)">${esc(cl[r.id][0])}</small>` : "")).join("") || `<div class="it"><div class="t"><b>No kit yet</b><small>Tap Add kit</small></div></div>`}</div>`;
}
async function sheetBooking(b){
  if (!await needAuth()) return;
  const x = b || {title:"", who:S.me?.name || "", start:todayIso(), end:todayIso(), notes:"", items:[]};
  openSheet(`<h3>${b ? "Edit booking" : "New booking"}</h3>
    <label class="fld"><span>What for</span><input id="bT" value="${esc(x.title)}" placeholder="e.g. NK panto rehearsals, Room hire: Romiley Players"></label>
    <label class="fld"><span>Who</span><input id="bW" value="${esc(x.who)}"></label>
    <div class="row2"><label class="fld"><span>From</span><input type="date" id="bS" value="${esc(x.start)}"></label><label class="fld"><span>To</span><input type="date" id="bE" value="${esc(x.end)}"></label></div>
    <label class="fld"><span>Notes</span><textarea id="bN" rows="2">${esc(x.notes)}</textarea></label>
    <button class="btn pri full" id="bGo">${b ? "Save" : "Create and add kit"}</button>`, s => s.querySelector("#bGo").onclick = () => {
      const g = k => s.querySelector(k).value.trim(), title = g("#bT"); if (!title) return toast("Say what it's for");
      const id = b?.id || uid("bk"), data = {...x, id, title, who:g("#bW"), start:g("#bS"), end:g("#bE") || g("#bS"), notes:g("#bN")};
      if (data.end < data.start) return toast("End date is before the start");
      docOp("booking", id, data, b ? null : {id:"ALL", action:"booking", detail:"Booking made: " + title});
      closeSheet(); location.hash = "booking-" + id;
      if (!b) setTimeout(() => bookingAdd(doc("booking", id)), 350);
    });
}
function bookingAdd(b){
  pickItems("Book kit for " + b.title, new Set(b.items || []), sel => {
    const list = [...sel], cl = clashes(list, b.start, b.end, b.id);
    if (Object.keys(cl).length && !confirm(`${Object.keys(cl).length} of these clash:\n\n${Object.entries(cl).slice(0, 8).map(([id, w]) => id + ": " + w[0]).join("\n")}\n\nBook them anyway?`)) return;
    docOp("booking", b.id, {...b, items:list});
  });
}

/* ---------- Loans out & hires in ---------- */
function vLoans(){
  const t = todayIso(), ls_ = docs("loan").sort((a, b) => (b.out || "").localeCompare(a.out || ""));
  const open = ls_.filter(l => !l.returned), done = ls_.filter(l => l.returned);
  const hires = active().filter(i => ["hired","leased","borrowed"].includes(i.own)).sort((a, b) => (a.returnDue || "9").localeCompare(b.returnDue || "9"));
  const row = l => `<a class="row" href="#loan-${esc(l.id)}"><div class="t"><b>${esc(l.borrower)}</b><small>${esc(plural((l.items || []).length, "item") + " · out " + uk(l.out) + (l.due ? " · due " + uk(l.due) : ""))}</small></div>${!l.returned && l.due && l.due < t ? `<span class="r" style="color:var(--bad)">Overdue</span>` : l.returned ? `<span class="r">Returned</span>` : ""}${CHEV}</a>`;
  return `<section class="page"><h1>Loans & hires</h1><div class="meta">Kit we lend out, and kit we've hired, leased or borrowed in</div></section>
  <div class="sec"><h2>Lent out</h2><button id="newLoan">New loan</button></div>
  <div class="rows">${open.map(row).join("") || `<div class="row"><div class="t"><b>Nothing out on loan</b><small>Loans get a signed agreement and a due date</small></div></div>`}</div>
  <div class="sec"><h2>Hired, leased & borrowed in</h2><button id="newHire">Add hired kit</button></div>
  <div class="list">${hires.map(i => itemRow(i, i.returnDue ? `<small style="color:${(daysTo(i.returnDue) ?? 99) < 0 ? "var(--bad)" : (daysTo(i.returnDue) ?? 99) < 14 ? "var(--warn)" : "var(--mute)"}">Back ${esc(dueTxt(i.returnDue))}</small>` : "")).join("") || `<p style="color:var(--mute)">No hired-in kit. Set an item's ownership to Hired, Leased or Borrowed and give it a return date.</p>`}</div>
  ${done.length ? `<div class="sec"><h2>Returned loans</h2></div><div class="rows">${done.slice(0, 30).map(row).join("")}</div>` : ""}`;
}
function vLoan(id){
  const l = doc("loan", id); if (!l) return `<div class="card pad" style="margin-top:20px">Loan not found. <a href="#loans">All loans</a></div>`;
  const rows = (l.items || []).map(x => S.items[x] || {id:x, name:"Unknown tag", status:"missing", loc:"?", value:0});
  const val = rows.reduce((s, r) => s + Number(r.value || 0), 0), nBack = rows.filter(r => l.back?.[r.id]).length;
  return `<div class="noprint"><section class="ihead"><div class="idbig">Loan</div><h1>${esc(l.borrower)}</h1><div class="meta">${esc([l.contact, l.phone, l.email].filter(Boolean).join(" · "))}</div>
    <div class="stat"><div><small>Out</small><b>${uk(l.out)}</b></div><div><small>Due back</small><b style="${!l.returned && l.due < todayIso() ? "color:var(--bad)" : ""}">${uk(l.due)}</b></div><div><small>Back</small><b>${nBack}/${rows.length}</b></div></div></section>
  <div class="acts">${l.returned ? "" : btnA("lnBack", "in", "Return all")}${btnA("lnPrint", "print", "Print agreement")}${l.returned ? "" : btnA("lnEdit", "edit", "Edit")}</div>
  <div class="list">${rows.map(r => `<button class="it" data-lnback="${esc(r.id)}" ${l.returned ? "disabled" : ""}>${ico(r)}<div class="t"><b>${esc(r.name)}</b><small><span class="id">${esc(r.id)}</span>${+r.value ? " · " + money(r.value) : ""}</small></div><span class="st"><span class="tick ${l.back?.[r.id] ? "on" : ""}">${l.back?.[r.id] ? "✓" : ""}</span></span></button>`).join("")}</div>
  <p class="note">Tap an item when it comes back. The loan closes when everything is back.</p></div>
  <div class="printdoc">${loanDoc(l, rows, val)}</div>`;
}
function loanDoc(l, rows, val){
  return `<h2>${esc(CFG.VENUE || "The Forum Theatre")} · Equipment loan agreement</h2>
  <p><b>Borrower:</b> ${esc(l.borrower)}${l.contact ? " · " + esc(l.contact) : ""}${l.phone ? " · " + esc(l.phone) : ""}${l.email ? " · " + esc(l.email) : ""}<br><b>Out:</b> ${uk(l.out)} · <b>Due back:</b> ${uk(l.due)} · <b>Ref:</b> ${esc(l.id)}</p>
  <table class="ptable"><tr><th>Tag</th><th>Item</th><th>Serial</th><th>Value</th><th>Back</th></tr>${rows.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.name)}</td><td>${esc(r.serial || "")}</td><td>${+r.value ? money(r.value) : ""}</td><td>${l.back?.[r.id] ? uk(l.back[r.id]) : ""}</td></tr>`).join("")}<tr><td></td><td><b>Total replacement value</b></td><td></td><td><b>${money(val)}</b></td><td></td></tr></table>
  <p style="white-space:pre-wrap">${esc(l.terms || LOAN_TERMS)}</p>
  <div class="sigrow"><div>${l.sig ? `<img src="${l.sig}" alt="Signature">` : "<br><br>"}<div>Signed: ${esc(l.signedName || l.contact || l.borrower)} · ${uk(l.out)}</div></div><div><br><br><div>For ${esc(CFG.VENUE || "the theatre")}: ${esc(l.by || "")}</div></div></div>`;
}
const LOAN_TERMS = "The borrower takes responsibility for the equipment listed from collection until it is returned, and will return it clean, complete and in the same condition by the due date. Loss or damage will be charged at repair or replacement cost. Equipment must not be lent on to anyone else. Any fault must be reported before the equipment is used again.";
async function sheetLoan(l, draft){
  if (!await needAuth()) return;
  const x = draft || {...(l || {borrower:"", contact:"", phone:"", email:"", out:todayIso(), due:addDays(todayIso(), 7), items:[], terms:LOAN_TERMS})};
  const sel = new Set(x.items || []);
  openSheet(`<h3>${l ? "Edit loan" : "New loan"}</h3>
    <label class="fld"><span>Borrower (group or company)</span><input id="lB" value="${esc(x.borrower)}" placeholder="e.g. Marple Players"></label>
    <div class="row2"><label class="fld"><span>Contact name</span><input id="lC" value="${esc(x.contact)}"></label><label class="fld"><span>Phone</span><input id="lP" type="tel" value="${esc(x.phone)}"></label></div>
    <label class="fld"><span>Email</span><input id="lE" type="email" value="${esc(x.email)}"></label>
    <div class="row2"><label class="fld"><span>Out</span><input type="date" id="lO" value="${esc(x.out)}"></label><label class="fld"><span>Due back</span><input type="date" id="lD" value="${esc(x.due)}"></label></div>
    <button class="btn full" id="lPick">${l ? "Kit on this loan" : "Choose kit"} · ${sel.size} picked</button>
    <details style="margin-top:12px"><summary>Agreement wording</summary><textarea id="lT" rows="5" style="margin-top:8px">${esc(x.terms || LOAN_TERMS)}</textarea></details>
    ${l ? "" : `<label class="fld" style="margin-top:12px"><span>Borrower signs here</span><canvas id="lSig" class="sigpad" width="600" height="180"></canvas></label><button class="btn ghost" id="lSigClr" type="button">Clear signature</button>`}
    <button class="btn pri full" id="lGo" style="margin-top:12px">${l ? "Save" : "Hand over and check out"}</button>`, b => {
    let drew = !!x.sig;
    const cv = b.querySelector("#lSig");
    if (cv){ const c = cv.getContext("2d"); c.lineWidth = 3; c.lineCap = "round"; c.strokeStyle = "#111"; let down = false;
      if (x.sig){ const im = new Image(); im.onload = () => c.drawImage(im, 0, 0); im.src = x.sig; }
      const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
      cv.addEventListener("pointerdown", e => { down = true; drew = true; cv.setPointerCapture?.(e.pointerId); c.beginPath(); c.moveTo(...pt(e)); e.preventDefault(); });
      cv.addEventListener("pointermove", e => { if (!down) return; c.lineTo(...pt(e)); c.stroke(); e.preventDefault(); });
      cv.addEventListener("pointerup", () => down = false); cv.addEventListener("pointercancel", () => down = false);
      b.querySelector("#lSigClr").onclick = () => { c.clearRect(0, 0, cv.width, cv.height); drew = false; x.sig = ""; }; }
    const keep = () => { Object.assign(x, {borrower:b.querySelector("#lB").value.trim(), contact:b.querySelector("#lC").value.trim(), phone:b.querySelector("#lP").value.trim(), email:b.querySelector("#lE").value.trim(), out:b.querySelector("#lO").value, due:b.querySelector("#lD").value, terms:b.querySelector("#lT").value}); if (cv && drew) x.sig = cv.toDataURL("image/png"); };
    b.querySelector("#lPick").onclick = () => { keep(); closeSheet(); setTimeout(() => pickItems("Kit for this loan", sel, () => { x.items = [...sel]; setTimeout(() => sheetLoan(l, x), 280); }), 280); };
    b.querySelector("#lGo").onclick = () => {
      keep(); if (!x.borrower) return toast("Who's borrowing it?"); if (!sel.size) return toast("Choose the kit going out");
      x.items = [...sel];
      const list = x.items.map(id => S.items[id]).filter(Boolean);
      const cl = clashes(x.items, x.out, x.due, l?.id); const nc = Object.keys(cl).filter(k => !cl[k].every(w => w.startsWith("Fault")));
      if (nc.length && !confirm(`${nc.length} item(s) clash with bookings or other loans. Lend anyway?`)) return;
      if (!l && !confirmFaulty(list)) return;
      const id = l?.id || uid("ln"); x.id = id; x.by ||= S.me?.name || ""; x.back ||= {};
      docOp("loan", id, x, l ? null : {id:"ALL", action:"loan", detail:"Loan to " + x.borrower + ": " + plural(x.items.length, "item")});
      const fresh = l ? list.filter(i => !(l.items || []).includes(i.id)) : list;
      fresh.forEach(i => { update(i.id, {status:"out", holder:"Loan: " + x.borrower}, "out", "Lent to " + x.borrower + " until " + uk(x.due)); cascade(i, {status:"out", holder:"Loan: " + x.borrower}, "out", "Lent to " + x.borrower); });
      closeSheet(); location.hash = "loan-" + id; toast(l ? "Saved" : plural(list.length, "item") + " lent to " + x.borrower);
    };
  });
}
function loanReturn(l, ids){
  const back = {...(l.back || {})}; const now = todayIso();
  ids.forEach(id => { if (back[id]) return; back[id] = now; const i = S.items[id]; if (i && i.status === "out"){ const home = i.home || i.loc; update(id, {status:i.faultText ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Returned from loan: " + l.borrower); cascade(i, {status:statusForLoc(home), holder:"", loc:home}, "in", "Returned from loan"); } });
  const all = (l.items || []).every(id => back[id]);
  docOp("loan", l.id, {...l, back, returned:all ? stamp() : ""}, all ? {id:"ALL", action:"loan", detail:"Loan returned: " + l.borrower} : null);
  toast(all ? "Loan closed · everything back" : plural(ids.length, "item") + " back");
}

/* ---------- Pre-show checks ---------- */
const DEFAULT_CHECKS = [
  {id:"rf", name:"Radio mics pre-show", dept:"SND", lines:["Fresh batteries in every pack (or charged and logged)","Every pack powers on, correct channel/frequency","Mute switches off, lock on","Elements clean, taped and checked on each actor","Receivers locked, RF clear, no interference","Spares packed and labelled at the side of stage","Dressing-room hand-out signed for"]},
  {id:"snd", name:"Sound pre-show", dept:"SND", lines:["Desk on the right show file and first scene","PA, subs and delays on and passing signal","Foldback and monitors checked","Playback (QLab) on cue 0, audio routed","Band mics and DIs line-checked","Show relay to dressing rooms working","Hearing loop on"]},
  {id:"lx", name:"Lighting pre-show", dept:"LX", lines:["Desk on the right show file, cue 0 / preset loaded","Dimmer check: every channel up","Movers homed and checked","Haze/smoke checked, fluid topped up, alarms isolated if needed","Follow spots on, iris and colour checked","Working lights off, blues on","Specials and practicals checked"]},
  {id:"com", name:"Comms", dept:"COM", lines:["Base station on","Every belt pack checked with DSM","Radios charged and on the right channel","Cue lights working","Show call to dressing rooms working"]},
  {id:"stg", name:"Stage & safety", dept:"SAF", lines:["Fire exits clear and lit","Fire curtain / safety curtain checked","Flying pieces checked, ropes tied off","Set checked and braced, treads secure","Props table set and checked","Glow tape and edge markings in place","First aid kit stocked"]},
  {id:"foh", name:"Front of house open", dept:"FOH", lines:["Tills on and floats counted","Card machines on and charged","Bar stocked, glass washer on","Toilets checked","Exits clear, house lights checked","Accessible seating set","Defibrillator in place and ready"]}
];
const allChecks = () => { const saved = Object.fromEntries(docs("check").map(c => [c.id, c])); return [...DEFAULT_CHECKS.map(c => saved[c.id] || c), ...docs("check").filter(c => !DEFAULT_CHECKS.find(d => d.id === c.id))].filter(c => !c.hidden); };
function vChecks(){
  const runs = docs("checkrun").sort((a, b) => (b.time || "").localeCompare(a.time || ""));
  return `<section class="page"><h1>Pre-show checks</h1><div class="meta">Tick through, flag problems, sign off. Every run is kept.</div></section>
  <div class="sec"><h2>Checklists</h2><button id="newCheck">New checklist</button></div>
  <div class="rows">${allChecks().map(c => `<div class="row"><div class="t"><b>${esc(c.name)}</b><small>${plural(c.lines.length, "check")}${c.dept ? " · " + esc(CATS[c.dept]?.[0] || c.dept) : ""}</small></div><span style="margin-left:auto;display:flex;gap:8px"><button class="btn ghost" data-editcheck="${esc(c.id)}">Edit</button><button class="btn pri" data-runcheck="${esc(c.id)}">Start</button></span></div>`).join("")}</div>
  <div class="sec"><h2>Recent sign-offs</h2></div>
  <div class="rows">${runs.slice(0, 40).map(r => { const bad = (r.results || []).filter(x => x.ok === false).length; return `<a class="row" href="#run-${esc(r.id)}"><div class="t"><b>${esc(r.name)}${r.showName ? " · " + esc(r.showName) : ""}</b><small>${esc(ukT(r.time) + " · " + (r.by || ""))}</small></div><span class="r" style="color:${bad ? "var(--bad)" : "var(--ok)"}">${bad ? bad + " problem" + (bad > 1 ? "s" : "") : "All OK"}</span>${CHEV}</a>`; }).join("") || `<div class="row"><div class="t"><b>No checks signed off yet</b></div></div>`}</div>`;
}
async function sheetRunCheck(cid, showId){
  if (!await needAuth()) return;
  const c = allChecks().find(x => x.id === cid); if (!c) return;
  const res = c.lines.map(l => ({l, ok:null, note:""}));
  const shows = Object.values(S.shows);
  const paint = b => b.querySelector("#ckList").innerHTML = res.map((r, n) => `<div class="ckrow ${r.ok === true ? "ok" : r.ok === false ? "bad" : ""}"><div class="t">${esc(r.l)}${r.note ? `<small>${esc(r.note)}</small>` : ""}</div><span class="ckb"><button data-ck="${n}" data-v="1" aria-label="OK">✓</button><button data-ck="${n}" data-v="0" aria-label="Problem">✕</button></span></div>`).join("");
  openSheet(`<h3>${esc(c.name)}</h3><p class="sub">${new Date().toLocaleString("en-GB", {weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"})} · ${esc(S.me?.name || "")}</p>
    <label class="fld"><span>Show</span><select id="ckShow"><option value="">Not for a show</option>${shows.map(s => `<option value="${esc(s.id)}" ${s.id === showId ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
    <div id="ckList" class="cklist"></div>
    <label class="fld" style="margin-top:12px"><span>Notes</span><textarea id="ckN" rows="2"></textarea></label>
    <button class="btn ghost" id="ckAll" type="button">Mark the rest OK</button>
    <button class="btn pri full" id="ckGo" style="margin-top:10px">Sign off</button>`, b => {
    paint(b);
    b.querySelector("#ckList").onclick = e => { const x = e.target.closest("[data-ck]"); if (!x) return; const r = res[+x.dataset.ck]; r.ok = x.dataset.v === "1"; if (!r.ok){ const why = prompt("What's the problem?", r.note || ""); if (why == null){ r.ok = null; } else r.note = why; } else r.note = ""; paint(b); };
    b.querySelector("#ckAll").onclick = () => { res.forEach(r => { if (r.ok === null) r.ok = true; }); paint(b); };
    b.querySelector("#ckGo").onclick = () => {
      const left = res.filter(r => r.ok === null).length; if (left && !confirm(left + " check(s) not ticked. Sign off anyway?")) return;
      const sid = b.querySelector("#ckShow").value, id = uid("run"), bad = res.filter(r => r.ok === false);
      docOp("checkrun", id, {id, check:c.id, name:c.name, show:sid, showName:S.shows[sid]?.name || "", date:todayIso(), time:stamp(), by:S.me?.name || "", results:res, notes:b.querySelector("#ckN").value.trim()}, {id:"ALL", action:"audit", detail:c.name + " signed off" + (bad.length ? " · " + plural(bad.length, "problem") : " · all OK")});
      closeSheet(); location.hash = "run-" + id; toast(bad.length ? "Signed off with " + plural(bad.length, "problem") : "Signed off · all OK");
    };
  });
}
function vRun(id){
  const r = doc("checkrun", id); if (!r) return `<div class="card pad" style="margin-top:20px">Not found. <a href="#checks">Checks</a></div>`;
  return `<section class="ihead"><div class="idbig">Sign-off</div><h1>${esc(r.name)}</h1><div class="meta">${esc(ukT(r.time) + " · " + (r.by || "") + (r.showName ? " · " + r.showName : ""))}</div></section>
  <div class="cklist" style="margin-top:14px">${(r.results || []).map(x => `<div class="ckrow ${x.ok === true ? "ok" : x.ok === false ? "bad" : ""}"><div class="t">${esc(x.l)}${x.note ? `<small>${esc(x.note)}</small>` : ""}</div><span class="r">${x.ok === true ? "OK" : x.ok === false ? "Problem" : "Not ticked"}</span></div>`).join("")}</div>
  ${r.notes ? `<div class="card pad" style="margin-top:12px">${esc(r.notes)}</div>` : ""}
  <div class="stack noprint" style="margin-top:14px"><button class="btn full" onclick="print()">Print</button><a class="btn full" href="#checks">All checks</a></div>`;
}
async function sheetEditCheck(cid){
  if (!await needAuth()) return;
  const c = allChecks().find(x => x.id === cid) || {id:uid("ck"), name:"", dept:"", lines:[]};
  openSheet(`<h3>${cid ? "Edit checklist" : "New checklist"}</h3>
    <label class="fld"><span>Name</span><input id="cN" value="${esc(c.name)}" placeholder="e.g. Get-in safety walk"></label>
    <label class="fld"><span>One check per line</span><textarea id="cL" rows="9">${esc(c.lines.join("\n"))}</textarea></label>
    <button class="btn pri full" id="cGo">Save</button>${cid ? `<button class="btn full" id="cHide" style="margin-top:10px">Remove this checklist</button>` : ""}`, b => {
    b.querySelector("#cGo").onclick = () => { const name = b.querySelector("#cN").value.trim(), lines = b.querySelector("#cL").value.split("\n").map(s => s.trim()).filter(Boolean); if (!name || !lines.length) return toast("Give it a name and at least one check"); docOp("check", c.id, {...c, name, lines, hidden:false}); closeSheet(); toast("Checklist saved"); };
    b.querySelector("#cHide")?.addEventListener("click", () => { docOp("check", c.id, {...c, hidden:true}); closeSheet(); toast("Removed"); });
  });
}

/* ---------- Testing & compliance ---------- */
function canonTests(o){ const k = Object.keys(o).sort(); return k.length ? JSON.stringify(Object.fromEntries(k.map(x => [x, Object.fromEntries(Object.keys(o[x]).sort().filter(y => o[x][y] !== "" && o[x][y] != null).map(y => [y, o[x][y]]))]))) : ""; }
function vCompliance(){
  const all = active(), t = todayIso(), mo = addDays(t, 60);
  const list = (title, arr, right) => arr.length ? `<div class="sec"><h2>${title} (${arr.length})</h2></div><div class="list">${arr.map(i => itemRow(i, right ? `<small>${esc(right(i))}</small>` : "")).join("")}</div>` : "";
  const TT = TESTS().map(T => ({T, arr:all.map(i => [i, tDue(i, T)]).filter(x => x[1])})).filter(x => x.T.builtin || x.arr.length);
  const st = (arr, s) => arr.filter(x => x[1].state === s && !x[1].never).map(x => x[0]);
  const nev = arr => arr.filter(x => x[1].never).map(x => x[0]);
  const sessions = docs("session").sort((a, b) => (b.time || "").localeCompare(a.time || ""));
  const pct = arr => arr.length ? Math.round(arr.filter(x => x[1].state === "ok").length / arr.length * 100) : 100;
  return `<div class="noprint"><section class="page"><h1>Testing & compliance</h1><div class="meta">${TT.map(x => `${esc(x.T.short)} ${pct(x.arr)}% in date`).join(" · ")}</div></section>
  <div class="acts">${TESTS().map(T => `<button class="act" data-tsession="${esc(T.k)}"><svg viewBox="0 0 24 24">${IC[T.k === "loler" ? "loler" : "pat"]}</svg>${esc(T.short)} session</button>`).join("")}${btnA("testTypes", "edit", "Test types")}${btnA("compPrint", "print", "Print report")}</div></div>
  <div class="printonly"><h2>${esc(CFG.VENUE || "")} · Testing & compliance report · ${uk(t)}</h2></div>
  <div class="stats">${TT.map(x => `<div><b>${x.arr.length}</b><small>Need ${esc(x.T.short)}</small></div><div><b style="color:var(--bad)">${x.arr.filter(y => y[1].state === "over").length}</b><small>${esc(x.T.short)} overdue</small></div>`).join("")}</div>
  ${TT.map(x => list(esc(x.T.short) + " overdue", st(x.arr, "over"), i => "Last " + uk(tLast(i, x.T)))).join("")}
  ${TT.map(x => list(esc(x.T.short) + " never done", nev(x.arr))).join("")}
  ${TT.map(x => list(esc(x.T.short) + " due within 30 days", st(x.arr, "soon"), i => "Due " + uk(tDue(i, x.T).date))).join("")}
  ${list("Warranty ending within 60 days", all.filter(i => i.warranty && i.warranty >= t && i.warranty <= mo), i => "Ends " + uk(i.warranty))}
  ${list("Licences ending or ended", all.filter(i => i.licence && i.licence <= mo), i => "Ends " + uk(i.licence))}
  <div class="sec"><h2>Test sessions</h2></div>
  <div class="rows">${sessions.slice(0, 30).map(s => { const r = Object.values(s.results || {}); return `<a class="row" href="#session-${esc(s.id)}"><div class="t"><b>${esc(testByK(s.kind)?.short || String(s.kind || "").toUpperCase())} · ${esc(ukT(s.time))}</b><small>${esc(s.by || "")}${s.instrument ? " · " + esc(s.instrument) : ""}</small></div><span class="r">${r.filter(x => x.r === "pass").length} pass · ${r.filter(x => x.r === "fail").length} fail</span>${CHEV}</a>`; }).join("") || `<div class="row"><div class="t"><b>No sessions yet</b><small>Start a session and scan each item as it's tested</small></div></div>`}</div>`;
}
/* Add, change or remove test types (anything beyond PAT and LOLER) */
async function sheetTests(){
  if (!await needAuth()) return;
  const cur = (S.docs?.setting?.tests?.list || TEST_DEFAULT).map(t => ({...t}));
  const catSel = (t, n) => `<select data-tcat="${n}" multiple size="3" style="min-height:0">${DEPTS.map(([, dn, cs]) => `<optgroup label="${esc(dn)}">${cs.map(([k, nm]) => `<option value="${k}" ${(t.cats || []).includes(k) ? "selected" : ""}>${esc(nm)}</option>`).join("")}</optgroup>`).join("")}</select>`;
  const rowH = (t, n) => `<div class="card pad" style="margin-bottom:10px" data-trow="${n}"><div class="row2"><label class="fld"><span>Name</span><input data-tn="${n}" value="${esc(t.name || "")}" placeholder="e.g. Fire extinguisher service"></label><label class="fld"><span>Short code</span><input data-ts="${n}" value="${esc(t.short || "")}" placeholder="e.g. EXT" autocapitalize="characters"></label></div>
    <div class="row2"><label class="fld"><span>Usually every</span><select data-tv="${n}">${everyOpts(t.every || "12")}</select></label><label class="fld"><span>Switch on for new items in</span>${catSel(t, n)}</label></div>
    <label class="fld"><span>Note for testers</span><input data-tt="${n}" value="${esc(t.tip || "")}" placeholder="optional"></label>
    <button class="linkbtn" data-tdel="${n}">${t.hidden ? "Bring back" : "Remove this type"}</button>${t.hidden ? " · removed" : ""}</div>`;
  const draw = b => { b.querySelector("#tList").innerHTML = cur.map(rowH).join(""); };
  openSheet(`<h3>Test types</h3><p class="sub">PAT and LOLER are built in. Add anything else you test or certify: flame retardant, extinguisher servicing, rigging inspections, gas safety.</p><div id="tList"></div><button class="btn full" id="tAdd">Add a test type</button><button class="btn pri full" id="tGo" style="margin-top:10px">Save</button>`, b => {
    draw(b);
    const read = () => cur.forEach((t, n) => { const q = k => b.querySelector(`[data-${k}="${n}"]`); if (!q("tn")) return; t.name = q("tn").value.trim(); t.short = q("ts").value.trim().toUpperCase(); t.every = q("tv").value; t.tip = q("tt").value.trim(); t.cats = [...q("tcat").selectedOptions].map(o => o.value); });
    b.querySelector("#tAdd").onclick = () => { read(); cur.push({k:"", name:"", short:"", every:"12", cats:[]}); draw(b); };
    b.querySelector("#tList").onclick = e => { const d = e.target.closest("[data-tdel]"); if (!d) return; read(); const t = cur[+d.dataset.tdel]; if (!t.k) cur.splice(+d.dataset.tdel, 1); else t.hidden = !t.hidden; draw(b); };
    b.querySelector("#tGo").onclick = () => {
      read();
      const keep = cur.filter(t => t.k || t.name);
      for (const t of keep){ if (!t.name || !t.short) return toast("Each test type needs a name and a short code"); if (!/^[A-Z0-9]{1,8}$/.test(t.short)) return toast("Short codes: up to 8 letters or numbers"); }
      const shorts = keep.filter(t => !t.hidden).map(t => t.short);
      if (new Set([...shorts, "PAT", "LOLER"]).size !== shorts.length + 2) return toast("Two test types can't share a short code");
      keep.forEach(t => { if (!t.k) { let k = t.short.toLowerCase(), n = 2; while (keep.some(x => x !== t && x.k === k) || ["pat", "loler"].includes(k)) k = t.short.toLowerCase() + n++; t.k = k; } if (!+t.every) t.every = "12"; });
      docOp("setting", "tests", {list:keep}, {id:"ALL", action:"edit", detail:"Test types: " + keep.filter(t => !t.hidden).map(t => t.short).join(", ")});
      closeSheet(); toast("Test types saved");
    };
  });
}
async function startSession(kind){
  if (!await needAuth()) return;
  const T = testByK(kind) || TEST_BUILTIN[0];
  const inst = prompt(kind === "pat" ? "Tester / instrument (optional), e.g. Seaward PrimeTest 250+ #1234" : T.builtin ? "Inspector (optional)" : "Who's doing it / certificate or contractor (optional)", "") ?? "";
  const id = uid("ts");
  S.ctx = {type:"test", kind:T.k, id, results:{}, instrument:inst, time:stamp()};
  docOp("session", id, {id, kind:T.k, time:S.ctx.time, by:S.me?.name || "", instrument:inst, results:{}});
  location.hash = "session-" + id; render(); setTimeout(() => openScanner(S.ctx), 300);
}
function sessionMark(ctx, id, r){
  const i = S.items[id]; if (!i) return;
  const T = testByK(ctx.kind) || TEST_BUILTIN[0], prev = ctx.results[id];
  ctx.results[id] = {r, prev:prev ? prev.prev : tLast(i, T), at:stamp()};
  const failTxt = "Failed " + T.short;
  if (r === "pass"){
    const set = tSet(i, T, {l:todayIso(), ...(+tEvery(i, T) ? {} : {e:T.every || "12"}), ...(!T.builtin && ctx.instrument ? {c:ctx.instrument} : {})});
    if (i.faultText === failTxt) Object.assign(set, {faultText:"", faultStage:"", status:statusForLoc(i.loc)});
    update(id, set, T.k === "loler" ? "loler" : "pat", T.name + " passed");
  } else update(id, {...tSet(i, T, {l:ctx.results[id].prev}), status:"fault", faultText:failTxt, faultStage:"quarantine"}, "fault", T.name + " FAILED · quarantined");
  docOp("session", ctx.id, {results:ctx.results}, null, true);
}
function vSession(id){
  const s = S.ctx?.type === "test" && S.ctx.id === id ? S.ctx : doc("session", id);
  if (!s) return `<div class="card pad" style="margin-top:20px">Session not found. <a href="#compliance">Compliance</a></div>`;
  const live = S.ctx?.type === "test" && S.ctx.id === id, res = Object.entries(s.results || {});
  const K = testByK(s.kind)?.short || String(s.kind || "PAT").toUpperCase();
  return `${live ? `<div class="modebar noprint"><div><b>${K} session running</b><small>${res.length} tested · scan each item as you test it</small></div><span class="sp"><button class="btn" data-scanctx>Scan</button><button class="btn ghost" id="endMode">Finish</button></span></div>` : ""}
  <section class="ihead"><div class="idbig">${K} test record</div><h1>${esc(ukT(s.time))}</h1><div class="meta">${esc((s.by || S.me?.name || "") + (s.instrument ? " · " + s.instrument : ""))}</div>
  <div class="stat"><div><small>Tested</small><b>${res.length}</b></div><div><small>Passed</small><b>${res.filter(x => x[1].r === "pass").length}</b></div><div><small>Failed</small><b style="color:var(--bad)">${res.filter(x => x[1].r === "fail").length}</b></div></div></section>
  <table class="ptable" style="margin-top:14px"><tr><th>Tag</th><th>Item</th><th>Result</th><th class="noprint"></th></tr>${res.map(([iid, x]) => `<tr><td>${esc(iid)}</td><td>${esc(S.items[iid]?.name || "")}</td><td style="color:${x.r === "pass" ? "var(--ok)" : "var(--bad)"}"><b>${x.r === "pass" ? "PASS" : "FAIL"}</b></td><td class="noprint">${live ? `<button class="btn ghost" data-flip="${esc(iid)}">${x.r === "pass" ? "Mark fail" : "Mark pass"}</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="4">Nothing tested yet. Tap Scan.</td></tr>`}</table>
  <div class="stack noprint" style="margin-top:14px"><button class="btn full" onclick="print()">Print test record</button><a class="btn full" href="#compliance">Compliance</a></div>`;
}

/* ---------- Consumables ---------- */
function vStock(){
  const list = active().filter(isCons).sort((a, b) => (lowStock(b) - lowStock(a)) || a.name.localeCompare(b.name));
  return `<section class="page"><h1>Consumables</h1><div class="meta">${plural(list.filter(lowStock).length, "line")} running low</div></section>
  <div class="sec"><h2>${plural(list.length, "line")}</h2><button id="addCons">Add consumable</button></div>
  <div class="list">${list.map(i => `<div class="it">${ico(i)}<a class="t" href="#${esc(i.id)}" style="text-decoration:none;color:inherit"><b>${esc(i.name)}</b><small>${esc(locPath(i.loc) || "")}${i.qtyMin !== "" ? " · min " + esc(i.qtyMin) : ""}${+i.qtyBad ? ` · <span style="color:var(--bad)">${esc(i.qtyBad)} broken</span>` : ""}${i.supplier ? " · " + esc(i.supplier) : ""}</small></a><div class="qty"><button data-qty="${esc(i.id)}" data-d="-1" aria-label="Use one">−</button><b style="${lowStock(i) ? "color:var(--bad)" : ""}">${usable(i)}<small>${esc(i.unit || "")}</small></b><button data-qty="${esc(i.id)}" data-d="1" aria-label="Add one">+</button></div></div>`).join("") || `<p style="color:var(--mute)">No consumables yet. Add batteries, gaffer, gel, lamps, cleaning stock, bar stock…</p>`}</div>
  <p class="note">Tap − as you use stock. The number is what's usable: anything reported broken comes off it. At or under its minimum, a line shows on Today and in the morning email.</p>`;
}

/* ---------- Cases & kits ---------- */
function vCases(){
  const cs = active().filter(isCase);
  return `<section class="page"><h1>Cases & kits</h1><div class="meta">Scan a case and everything inside moves with it</div></section>
  <div class="sec"><h2>${plural(cs.length, "case")}</h2><button id="addCase">Add case</button></div>
  <div class="list">${cs.map(c => itemRow(c, `<small>${plural(kids(c.id).length, "item")} inside</small>`)).join("") || `<p style="color:var(--mute)">No cases yet. A case can be a flight case, a mic kit, a rack or a box: anything that travels as one.</p>`}</div>`;
}

/* ---------- Shows: extras, mic plot ---------- */
function showExtras(sh){
  const x = doc("showx", sh.id) || {};
  const mics = x.mics || [];
  const runs = docs("checkrun").filter(r => r.show === sh.id).sort((a, b) => (b.time || "").localeCompare(a.time || "")).slice(0, 6);
  const rows = sh.items.map(id => S.items[id]).filter(Boolean);
  const bad = rows.filter(r => r.faultText);
  return `${bad.length ? `<div class="faultbox"><b>${plural(bad.length, "item")} on this list ${bad.length === 1 ? "has" : "have"} a fault</b><div>${esc(bad.map(r => r.id + " " + r.name + ": " + r.faultText).join(" · "))}</div></div>` : ""}
  <div class="acts">${btnA("shEdit", "edit", "Dates & details")}${btnA("shPrint", "print", "Print pull sheet")}${btnA("shCopy", "copy", "Duplicate")}${btnA("shMics", "mic", mics.length ? "Mic plot (" + mics.length + ")" : "Link mic plot")}${btnA("shCheck", "check", "Run a check")}${btnA("shDel", "trash", "Delete show")}</div>
  ${x.start ? `<div class="meta" style="margin-top:-6px">${esc(uk(x.start) + (x.end && x.end !== x.start ? " – " + uk(x.end) : ""))}${x.venue ? " · " + esc(x.venue) : ""}</div>` : ""}
  ${mics.length ? `<div class="sec"><h2>Radio mics</h2><button id="shMicsAdd">Add packs to pull list</button></div>
  <div class="list mics">${mics.map(m => { const p = S.items[m.pack]; return `<div class="it"><span class="cat">${esc(m.mic)}</span><div class="t"><b>${esc(m.character || "—")}</b><small>${esc(m.actor || "")}${p ? " · " + esc(p.id) : " · no pack matched"}</small></div><div class="st">${p ? pill(p.status) : ""}${p?.faultText ? `<small style="color:var(--bad)">${esc(p.faultText)}</small>` : p && pat(p)?.state === "over" ? `<small style="color:var(--bad)">PAT overdue</small>` : ""}</div></div>`; }).join("")}</div>` : ""}
  ${runs.length ? `<div class="sec"><h2>Checks for this show</h2></div><div class="rows">${runs.map(r => `<a class="row" href="#run-${esc(r.id)}"><div class="t"><b>${esc(r.name)}</b><small>${esc(ukT(r.time) + " · " + r.by)}</small></div>${CHEV}</a>`).join("")}</div>` : ""}`;
}
async function sheetShowEdit(sh){
  if (!await needAuth()) return;
  const x = doc("showx", sh.id) || {};
  openSheet(`<h3>${esc(sh.name)}</h3>
    <label class="fld"><span>Show</span><input id="xN" value="${esc(sh.name)}"></label>
    <div class="row2"><label class="fld"><span>Company</span><input id="xC" value="${esc(sh.company || "")}"></label><label class="fld"><span>Venue</span><input id="xV" value="${esc(x.venue || CFG.VENUE || "")}"></label></div>
    <div class="row2"><label class="fld"><span>Get-in / first date</span><input type="date" id="xS" value="${esc(x.start || "")}"></label><label class="fld"><span>Get-out / last date</span><input type="date" id="xE" value="${esc(x.end || "")}"></label></div>
    <div class="sec"><h2>Checks to sign off each day</h2></div>
    <div class="rows">${allChecks().map(c => `<label class="row"><div class="t"><b>${esc(c.name)}</b></div><input type="checkbox" data-shck="${esc(c.id)}" ${(x.checks || []).includes(c.id) ? "checked" : ""} style="width:22px;height:22px;min-height:0;margin-left:auto"></label>`).join("")}</div>
    <button class="btn pri full" id="xGo" style="margin-top:12px">Save</button>`, b => b.querySelector("#xGo").onclick = () => {
      const g = k => b.querySelector(k).value.trim(), s = g("#xS"), e = g("#xE") || s;
      queueOp({a:"show", show:{id:sh.id, name:g("#xN") || sh.name, company:g("#xC"), dates:s ? uk(s) + (e !== s ? " – " + uk(e) : "") : sh.dates}});
      docOp("showx", sh.id, {start:s, end:e, venue:g("#xV"), checks:[...b.querySelectorAll("[data-shck]:checked")].map(c => c.dataset.shck)}, null, true);
      closeSheet(); toast("Saved");
    });
}
function parseMics(rows){
  rows = rows.map(r => r.map(c => String(c ?? "").trim()));
  let h = rows.findIndex(r => r.some(c => /^(tx|mic|pack|radio|#|no\.?|ch(annel)?)\b/i.test(c)) && r.some(c => /(character|role|actor|cast|name|performer)/i.test(c)));
  let mic = 0, ch = 1, ac = 2;
  if (h >= 0){ const r = rows[h];
    mic = r.findIndex(c => /^(tx|mic|pack|radio|#|no\.?|ch(annel)?)\b/i.test(c));
    ch = r.findIndex(c => /(character|role)/i.test(c)); ac = r.findIndex(c => /(actor|cast|performer)/i.test(c));
    if (ch < 0) ch = r.findIndex((c, n) => n !== mic && /name/i.test(c)); if (ac < 0) ac = r.findIndex((c, n) => n !== mic && n !== ch && /name/i.test(c));
  }
  const body = rows.slice(h + 1);
  return body.map(r => ({mic:(r[mic] || "").replace(/^(tx|mic|pack|#)\s*/i, ""), character:ch >= 0 ? r[ch] || "" : "", actor:ac >= 0 ? r[ac] || "" : ""}))
    .filter(m => /^\d{1,3}[a-z]?$/i.test(m.mic) && (m.character || m.actor) && !/^(spare|-|—|n\/?a)$/i.test(m.character));
}
function matchPack(n){
  const num = parseInt(n, 10); if (!num) return "";
  const rf = active().filter(i => i.cat === "RF" && !/receiver|rx\b|antenna|charger/i.test(i.name));
  const hit = rf.find(i => new RegExp("(pack|tx|mic|#)\\s*#?0*" + num + "\\b", "i").test(i.name)) || rf.find(i => new RegExp("#0*" + num + "$").test(i.name));
  return hit?.id || "";
}
async function sheetMics(sh){
  if (!await needAuth()) return;
  const x = doc("showx", sh.id) || {};
  openSheet(`<h3>Mic plot · ${esc(sh.name)}</h3><p class="sub">Pull the cast list from the show's sound plot. Each mic number is matched to the radio pack with the same number.</p>
    <label class="fld"><span>Sound plot link</span><input id="mU" value="${esc(x.micUrl || "")}" placeholder="https://docs.google.com/spreadsheets/d/…"></label>
    <button class="btn pri full" id="mGet">Read the MIC LIST</button>
    <details style="margin-top:12px"><summary>Or paste the mic list</summary><p class="note" style="margin-top:6px">Select the MIC LIST rows in the sheet (with the header row), copy, paste here.</p><textarea id="mP" rows="6" placeholder="MIC	CHARACTER	ACTOR&#10;1	Princeton	Sam Smith"></textarea><button class="btn full" id="mPaste" style="margin-top:8px">Use pasted list</button></details>
    <div id="mOut"></div>`, b => {
    const show = (list, url) => {
      list.forEach(m => m.pack = m.pack || matchPack(m.mic));
      const out = b.querySelector("#mOut");
      out.innerHTML = `<div class="sec"><h2>${plural(list.length, "mic")} found</h2></div><div class="list">${list.map((m, n) => `<div class="it"><span class="cat">${esc(m.mic)}</span><div class="t"><b>${esc(m.character || "—")}</b><small>${esc(m.actor)}</small></div><select data-mp="${n}" style="max-width:150px">${[`<option value="">No pack</option>`, ...active().filter(i => i.cat === "RF").map(i => `<option value="${esc(i.id)}" ${m.pack === i.id ? "selected" : ""}>${esc(i.id.replace("FT-", "") + " " + i.name)}</option>`)].join("")}</select></div>`).join("")}</div><button class="btn pri full" id="mSave" style="margin-top:12px">Save mic plot to this show</button>`;
      out.querySelectorAll("[data-mp]").forEach(s => s.onchange = () => list[+s.dataset.mp].pack = s.value);
      out.querySelector("#mSave").onclick = () => { docOp("showx", sh.id, {mics:list, micUrl:url || x.micUrl || ""}, {id:"ALL", action:"show", detail:"Mic plot linked to " + sh.name + ": " + plural(list.length, "mic")}, true); closeSheet(); toast("Mic plot saved"); };
    };
    b.querySelector("#mPaste").onclick = () => { const list = parseMics(parseCsv(b.querySelector("#mP").value)); if (!list.length) return toast("Couldn't find mic numbers in that"); show(list); };
    b.querySelector("#mGet").onclick = async e => {
      const url = b.querySelector("#mU").value.trim(); if (!url) return toast("Paste the sound plot link");
      if (DEMO) return toast("Reading sheets needs the live app. Paste the list instead.");
      e.target.disabled = true; e.target.textContent = "Reading…";
      try { const r = await api.post({a:"micplot", url}); if (!r.ok) throw new Error(r.error); const list = parseMics(r.rows || []); if (!list.length) throw new Error("No mic numbers found on " + (r.sheet || "that sheet")); show(list, url); }
      catch(err){ b.querySelector("#mOut").innerHTML = `<div class="faultbox"><b>Couldn't read it</b><div>${esc(err.message)}</div></div>`; }
      e.target.disabled = false; e.target.textContent = "Read the MIC LIST";
    };
  });
}

/* ---------- Reports ---------- */
async function loadStats(){
  if (loadStats.busy) return; loadStats.busy = true;
  try {
    if (DEMO){ const st = {}; (ls.get("fk_demo", {log:[]}).log || []).forEach(r => { const s = st[r.id] ||= {n:0, out:0, fault:0, year:0, last:""}; s.n++; if (["out","show","loan","booking"].includes(r.action)) s.out++; if (r.action === "fault") s.fault++; if (["out","move","in"].includes(r.action)) s.year++; if (r.time > s.last) s.last = r.time; }); S.stats = st; }
    else { const r = await fetch(CFG.API_URL + "?a=stats&t=" + Date.now(), {cache:"no-store"}); const j = await r.json(); S.stats = j.stats || {}; }
    if (route() === "reports" && !sheetOpen()) render();
  } catch(e){ S.stats = S.stats || {}; } finally { loadStats.busy = false; }
}
function vReports(){
  if (!S.stats) loadStats();
  const all = active(), owned = all.filter(i => !["hired","leased","borrowed"].includes(i.own));
  const tot = owned.reduce((s, i) => s + Number(i.value || 0) * (isCons(i) ? 1 : 1), 0);
  const by = (fn) => { const m = {}; owned.forEach(i => { const k = fn(i) || "—"; (m[k] ||= {n:0, v:0}); m[k].n++; m[k].v += Number(i.value || 0); }); return Object.entries(m).sort((a, b) => b[1].v - a[1].v); };
  const tbl = rows => `<table class="ptable"><tr><th></th><th>Items</th><th>Value</th></tr>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.n}</td><td>${money(v.v)}</td></tr>`).join("")}</table>`;
  const holders = {}; all.filter(i => i.status === "out").forEach(i => (holders[i.holder || "?"] ||= []).push(i));
  const st = S.stats || {};
  const used = all.map(i => [i, st[i.id] || {n:0, out:0, fault:0, year:0}]);
  const busiest = used.filter(x => x[1].out).sort((a, b) => b[1].out - a[1].out).slice(0, 12);
  const idle = used.filter(x => !x[1].year && !isCons(x[0]) && x[0].status !== "rig").slice(0, 60);
  const faulty = used.filter(x => x[1].fault > 1 || Number(x[0].repairCost || 0) > 0).sort((a, b) => (b[1].fault - a[1].fault) || (b[0].repairCost - a[0].repairCost)).slice(0, 15);
  const it = all.filter(i => i.ip || i.mac || i.host || i.licence);
  const noValue = all.filter(i => !+i.value && !isCons(i)).length, noSerial = all.filter(i => !i.serial && !isCons(i) && !isCase(i)).length;
  return `<div class="noprint"><section class="page"><h1>Reports</h1><div class="meta">${plural(all.length, "item")} · ${money(tot)} owned kit on record</div></section>
  <div class="acts">${btnA("repPrint", "print", "Print / PDF")}${btnA("expItems", "upload", "Export kit CSV")}${btnA("expAll", "copy", "Full backup")}</div></div>
  <div class="printonly"><h2>${esc(CFG.VENUE || "")} · Kit report · ${uk(todayIso())}</h2></div>
  <div class="sec"><h2>Insurance value by department</h2></div>${tbl(by(i => DEPTNAME[deptOf(i.cat)] || i.cat))}
  <div class="sec"><h2>Value by location</h2></div>${tbl(by(i => i.status === "out" ? "Out" : i.loc))}
  <div class="sec"><h2>Value by category</h2></div>${tbl(by(i => CATS[i.cat]?.[0] || i.cat))}
  ${noValue || noSerial ? `<p class="note">${noValue ? plural(noValue, "item") + " have no value set. " : ""}${noSerial ? plural(noSerial, "item") + " have no serial number." : ""} Insurers usually want both.</p>` : ""}
  <div class="sec"><h2>Who has what (${Object.values(holders).flat().length})</h2></div>
  <div class="rows">${Object.entries(holders).map(([h, arr]) => `<div class="row"><div class="t"><b>${esc(h)}</b><small>${esc(arr.map(i => i.id).join(", "))}</small></div><span class="r">${arr.length}</span></div>`).join("") || `<div class="row"><div class="t"><b>Nothing checked out</b></div></div>`}</div>
  <div class="sec"><h2>Most used</h2></div>
  <div class="list">${S.stats ? busiest.map(([i, s]) => itemRow(i, `<small>${s.out} time${s.out === 1 ? "" : "s"} out</small>`)).join("") || `<p style="color:var(--mute)">Not enough history yet.</p>` : `<p style="color:var(--mute)">Loading history…</p>`}</div>
  <div class="sec"><h2>Not moved in 12 months (${idle.length}${idle.length === 60 ? "+" : ""})</h2></div>
  <p class="note" style="margin-top:0">Candidates to sell, store off-site or bin.</p>
  <div class="list">${S.stats ? idle.map(([i]) => itemRow(i)).join("") : ""}</div>
  <div class="sec"><h2>Fault hotspots</h2></div>
  <div class="list">${faulty.map(([i, s]) => itemRow(i, `<small>${s.fault} fault${s.fault === 1 ? "" : "s"}${+i.repairCost ? " · " + money(i.repairCost) : ""}</small>`)).join("") || `<p style="color:var(--mute)">No repeat offenders.</p>`}</div>
  ${it.length ? `<div class="sec"><h2>IT register (${it.length})</h2></div><table class="ptable"><tr><th>Tag</th><th>Name</th><th>Host</th><th>IP</th><th>MAC</th><th>Licence</th></tr>${it.map(i => `<tr><td>${esc(i.id)}</td><td>${esc(i.name)}</td><td>${esc(i.host || "")}</td><td>${esc(i.ip || "")}</td><td>${esc(i.mac || "")}</td><td>${i.licence ? uk(i.licence) : ""}</td></tr>`).join("")}</table>` : ""}`;
}
const FIELDS = ["id","name","cat","kind","make","model","serial","loc","home","status","holder","value","bought","own","supplier","contract","returnDue","warranty","licence","patLast","patEvery","lolerLast","lolerEvery","qty","qtyBad","qtyMin","unit","parent","tests","dmx","chMode","host","ip","mac","tags","notes","faultText","faultStage","repairCost","updatedAt","updatedBy"];
const DATEF = ["bought","returnDue","warranty","licence","patLast","lolerLast"];
function exportItems(){ const rows = [FIELDS.join(","), ...items().map(i => FIELDS.map(k => csvCell(DATEF.includes(k) ? (i[k] ? uk(i[k]) : "") : k === "updatedAt" ? (i[k] ? ukT(i[k]) : "") : i[k])).join(","))]; download(`forum-kit-${todayIso()}.csv`, rows.join("\n")); toast("Kit list downloaded"); }
function exportAll(){ download(`forum-kit-backup-${todayIso()}.json`, JSON.stringify({exported:stamp(), version:VERSION, items:items(), shows:Object.values(S.shows), docs:S.docs, log:S.log}, null, 1), "application/json"); toast("Backup downloaded"); }

/* ---------- Import ---------- */
const MAP = [
  ["id", /^(tag|tag ?(no|number|id)|asset ?(no|number|id|tag)|id)$/i], ["name", /^(name|item|description|item name|asset|equipment|title)$/i],
  ["cat", /^(cat|category|type|group|department|dept)$/i], ["make", /^(make|manufacturer|brand)$/i], ["model", /^(model|model no\.?)$/i],
  ["serial", /^(serial|s\/?n|serial ?(no|number))$/i], ["home", /^(location|home|where|room|store|place)$/i], ["value", /^(value|cost|price|purchase price|replacement( value)?|£)$/i],
  ["bought", /^(bought|purchased|purchase date|date bought)$/i], ["own", /^(own(ed|ership)?|owned\/leased|status of ownership)$/i], ["supplier", /^(supplier|vendor|hire company|from)$/i],
  ["contract", /^(contract|agreement|po|order( no)?)$/i], ["returnDue", /^(return( date| due)?|due back|hire end|lease end)$/i], ["warranty", /^(warranty|warranty (end|expiry|until))$/i],
  ["licence", /^(licen[cs]e|licen[cs]e (end|expiry))$/i], ["patLast", /^(pat|last pat|pat date|pat tested)$/i], ["patEvery", /^(pat (every|interval|months))$/i],
  ["lolerLast", /^(loler|last loler|loler date)$/i], ["qty", /^(qty|quantity|count|stock|no\.?)$/i], ["qtyMin", /^(min|minimum|reorder( level)?)$/i], ["unit", /^(unit|units)$/i], ["dmx", /^(add|addr|address|dmx|dmx address|start address)$/i], ["chMode", /^(ch\.? ?mode|channel mode|mode|dmx mode|personality)$/i],
  ["host", /^(host( ?name)?|computer name|device name)$/i], ["ip", /^(ip|ip address)$/i], ["mac", /^(mac|mac address)$/i], ["tags", /^(tags?|keywords?)$/i], ["notes", /^(notes?|comments?|remarks?)$/i]
];
const IMPF = [["", "— ignore —"], ["id","Tag number"], ["name","Name"], ["cat","Category"], ["make","Make"], ["model","Model"], ["serial","Serial"], ["home","Location"], ["value","Value £"], ["bought","Date bought"], ["own","Owned / leased / hired"], ["supplier","Supplier"], ["contract","Contract / PO"], ["returnDue","Return due"], ["warranty","Warranty ends"], ["licence","Licence ends"], ["patLast","Last PAT"], ["patEvery","PAT every (months)"], ["lolerLast","Last LOLER"], ["qty","Quantity"], ["qtyMin","Min stock"], ["unit","Unit"], ["dmx","Address (Add)"], ["chMode","Ch mode"], ["host","Hostname"], ["ip","IP"], ["mac","MAC"], ["tags","Tags"], ["notes","Notes"]];
function guessCat(v){
  const s = String(v || "").trim(); if (!s) return "";
  if (CATS[s.toUpperCase()]) return s.toUpperCase();
  const l = s.toLowerCase();
  const byName = Object.entries(CATS).find(([, [n]]) => n.toLowerCase() === l || l.includes(n.toLowerCase().split(" ")[0]));
  if (byName) return byName[0];
  const hints = [["RF",/radio|mic pack|receiver|rf\b/],["LX",/light|lantern|fixture|led|par|profile|fresnel|moving|dimmer|spot/],["SND",/sound|audio|speaker|mic|amp|desk|mixer|di\b|stand/],["VID",/video|projector|screen|camera|monitor|hdmi/],["COM",/comms|intercom|headset|radio|walkie/],["PWR",/cable|power|distro|extension|16a|13a|socket/],["RIG",/rig|truss|clamp|shackle|chain|hoist|bridle|wire/],["STG",/stage|deck|riser|tread|flat/],["IT",/pc|mac|laptop|computer|ipad|tablet|printer|phone/],["NET",/switch|router|access point|wifi|network|firewall/],["POS",/till|card|epos|pos\b|payment/],["BAR",/bar|glass|fridge|coffee|ice/],["SAF",/fire|extinguisher|first aid|defib|safety|alarm/],["FAC",/tool|drill|ladder|vacuum|cleaning/],["PRP",/prop/],["WAR",/costume|wardrobe|wig/],["FUR",/chair|table|sofa|furniture/]];
  return (hints.find(([, re]) => re.test(l)) || [""])[0];
}
const normDate = v => { const s = String(v || "").trim(); if (!s) return ""; let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`; m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (m){ const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${pad(m[2])}-${pad(m[1])}`; } return s; };
function vImport(){
  const I = S.imp ||= {rows:null, map:[], cat:"", loc:"", match:true};
  if (!I.rows) return `<section class="page"><h1>Import & export</h1><div class="meta">Bring your kit list in from any spreadsheet</div></section>
    <div class="card pad"><b>1 · Get your list</b><p style="margin:6px 0 10px;color:var(--mute)">From Google Sheets or Excel: select the whole table including the header row, copy, and paste below. Or upload a CSV.</p>
    <textarea id="impTxt" rows="8" placeholder="Paste here"></textarea>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri" id="impGo" style="flex:2">Read it</button><label class="btn" style="flex:1;text-align:center">Upload CSV<input type="file" id="impFile" accept=".csv,.tsv,.txt" hidden></label></div>
    <button class="btn ghost full" id="impTpl" style="margin-top:8px">Download a blank template</button></div>
    <div class="sec"><h2>Export</h2></div>
    <div class="stack"><button class="btn full" id="expItems">Download the whole kit list (CSV)</button><button class="btn full" id="expAll">Full backup of everything (JSON)</button>${CFG.SHEET_URL ? `<a class="btn full" href="${esc(CFG.SHEET_URL)}" target="_blank" rel="noopener">Open the Google Sheet</a>` : ""}</div>`;
  const head = I.rows[0], body = I.rows.slice(1), plan = importPlan();
  return `<section class="page"><h1>Import</h1><div class="meta">${plural(body.length, "row")} read · ${plan.made} new · ${plan.changed} updates · ${plan.skip} skipped${plan.dupInList ? ` (${plan.dupInList} repeated serial${plan.dupInList > 1 ? "s" : ""} in your list)` : ""}</div>
  <p class="note" style="margin-top:4px">Anything whose serial is already in Forum Kit updates that item instead of being added again.</p></section>
  <div class="card pad"><b>2 · Match the columns</b>
  <div class="mapgrid">${head.map((h, n) => `<label><span>${esc(h || "Column " + (n + 1))}</span><small>${esc((body[0] || [])[n] || "")}</small><select data-imap="${n}">${IMPF.map(([k, l]) => `<option value="${k}" ${I.map[n] === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>`).join("")}</div></div>
  <div class="card pad" style="margin-top:12px"><b>3 · Defaults</b>
  <div class="row2" style="margin-top:8px"><label class="fld"><span>Category when blank or unknown</span><select id="impCat"><option value="">Guess from the name</option>${Object.entries(CATS).map(([k, [n]]) => `<option value="${k}" ${I.cat === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
  <label class="fld"><span>Location when blank</span><select id="impLoc"><option value="">Leave blank</option>${locOpts(I.loc)}</select></label></div>
  <label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="impMatch" ${I.match ? "checked" : ""} style="width:22px;height:22px;min-height:0"><span style="margin:0;font-size:15px">Update existing kit when the tag or serial number matches</span></label></div>
  <div class="sec"><h2>Preview</h2></div>
  <div class="list">${plan.out.slice(0, 25).map(x => `<div class="it"><span class="cat">${esc(x.it.cat || "?")}</span><div class="t"><b>${esc(x.it.name || "(no name)")}</b><small><span class="id">${esc(x.it.id || "")}</span> · ${x.isNew ? "New" : "Update"}${x.it.home ? " · " + esc(x.it.home) : ""}${x.it.serial ? " · S/N " + esc(x.it.serial) : ""}${x.it.value ? " · " + money(x.it.value) : ""}</small></div></div>`).join("")}${plan.out.length > 25 ? `<p class="note">…and ${plan.out.length - 25} more</p>` : ""}</div>
  <div class="printbar"><button class="btn pri full" id="impRun" ${plan.out.length ? "" : "disabled"}>Import ${plural(plan.out.length, "item")}</button><button class="btn full" id="impBack" style="margin-top:8px">Start again</button></div>`;
}
function importPlan(){
  const I = S.imp, body = I.rows.slice(1), next = {}, out = []; let skip = 0;
  const nextId = cat => { if (!(cat in next)) next[cat] = Math.max(0, ...items().filter(x => x.cat === cat).map(x => parseInt(x.id.split("-").pop(), 10) || 0)); next[cat]++; return `FT-${cat}-${String(next[cat]).padStart(4, "0")}`; };
  const seenSer = new Set(); let dupInList = 0;
  body.forEach(r => {
    const it = {}; I.map.forEach((k, n) => { if (k && r[n] != null && String(r[n]).trim() !== "") it[k] = String(r[n]).trim(); });
    const sk = serKey(it.serial);
    if (sk){ if (seenSer.has(sk)){ dupInList++; skip++; return; } seenSer.add(sk); }
    if (!it.name && !it.id){ skip++; return; }
    if (it.cat) it.cat = guessCat(it.cat) || I.cat || guessCat(it.name); else it.cat = I.cat || guessCat(it.name);
    ["bought","returnDue","warranty","licence","patLast","lolerLast"].forEach(k => { if (it[k]) it[k] = normDate(it[k]); });
    if (it.value) it.value = String(it.value).replace(/[£,\s]/g, "");
    if (it.own){ const o = it.own.toLowerCase(); it.own = /lease/.test(o) ? "leased" : /hire|rent/.test(o) ? "hired" : /borrow/.test(o) ? "borrowed" : ""; }
    if (it.qty) it.kind = "consumable";
    if (!it.home && I.loc) it.home = I.loc;
    let ex = null;
    if (I.match && it.id) ex = S.items[it.id.toUpperCase()];
    if (!ex && sk) ex = items().find(x => serKey(x.serial) === sk);
    if (ex){ it.id = ex.id; out.push({it, isNew:false}); return; }
    if (!it.cat){ skip++; return; }
    it.id = it.id ? it.id.toUpperCase() : nextId(it.cat);
    if (S.items[it.id]) it.id = nextId(it.cat);
    it._new = 1;
    if (!it.home) it.home = "";
    Object.assign(it, {loc:it.home, status:statusForLoc(it.home), name:it.name || it.id});
    if (!it.patEvery && ["LX","SND","VID","COM","PWR","IT","NET","POS","BAR","FAC"].includes(it.cat)) it.patEvery = "12";
    if (!it.lolerEvery && it.cat === "RIG") it.lolerEvery = "6";
    if (!it.tests) { const tj = {}; TESTS().filter(T => !T.builtin && (T.cats || []).includes(it.cat)).forEach(T => tj[T.k] = {e:T.every}); if (Object.keys(tj).length) it.tests = canonTests(tj); }
    out.push({it, isNew:true});
  });
  return {out, made:out.filter(x => x.isNew).length, changed:out.filter(x => !x.isNew).length, skip, dupInList};
}
function impRead(text){
  const rows = parseCsv(text); if (rows.length < 2) return toast("Need a header row and at least one row of kit");
  const w = Math.max(...rows.map(r => r.length)); rows.forEach(r => { while (r.length < w) r.push(""); });
  const used = new Set();
  S.imp = {rows, cat:"", loc:"", match:true, map:rows[0].map(h => { const f = MAP.find(([k, re]) => !used.has(k) && re.test(String(h).trim())); if (f){ used.add(f[0]); return f[0]; } return ""; })};
  render();
}

/* ---------- Kit list: bulk select, filters, saved views ---------- */
S.bulk = null;
S.views = ls.get("fk_views", []);
const KF = [["", "All"], ["store","In store"], ["rig","In rig"], ["out","Out"], ["fault","Faulty"], ["missing","Missing"], ["due","Tests due"], ["case","Cases"], ["consumable","Consumables"], ["hired","Hired in"], ["retired","Retired"]];
function kitFilters(){
  const k = S.kit;
  return `<div class="chips">${KF.map(([f, n]) => `<button class="chip ${(k.f || "") === f ? "on" : ""}" data-kf="${f}">${n}</button>`).join("")}</div>
  <div class="chips"><select id="kSort" class="chip" style="padding-right:24px">${[["id","Sort: tag"],["name","Sort: name"],["loc","Sort: location"],["value","Sort: value"],["recent","Sort: recently changed"]].map(([v, l]) => `<option value="${v}" ${(k.sort || "id") === v ? "selected" : ""}>${l}</option>`).join("")}</select>
  <button class="chip ${S.bulk ? "on" : ""}" id="bulkToggle">${S.bulk ? "Selecting · " + S.bulk.size : "Select"}</button>
  ${S.views.map((v, n) => `<button class="chip" data-view="${n}">★ ${esc(v.name)}</button>`).join("")}<button class="chip" id="saveView">+ Save view</button></div>`;
}
function bulkBar(){
  if (!S.bulk) return "";
  const n = S.bulk.size;
  return `<div class="bulkbar"><b>${n} selected</b><span>
    <button class="btn" data-bulk="all">All shown</button>
    <button class="btn" data-bulk="place" ${n ? "" : "disabled"}>Place</button>
    <button class="btn" data-bulk="out" ${n ? "" : "disabled"}>Check out</button>
    <button class="btn" data-bulk="show" ${n ? "" : "disabled"}>Add to show</button>
    <button class="btn" data-bulk="book" ${n ? "" : "disabled"}>Book</button>
    <button class="btn" data-bulk="case" ${n ? "" : "disabled"}>Put in case</button>
    <button class="btn" data-bulk="print" ${n ? "" : "disabled"}>Print tags</button>
    <button class="btn" data-bulk="edit" ${n ? "" : "disabled"}>Edit field</button>
    <button class="btn" data-bulk="retire" ${n ? "" : "disabled"}>Retire</button></span></div>`;
}
async function runBulk(a){
  const ids = [...S.bulk], list = ids.map(id => S.items[id]).filter(Boolean);
  if (a === "all"){ items().filter(kitMatch).forEach(i => S.bulk.add(i.id)); return render(); }
  if (a === "print") return printNow(Object.fromEntries(ids.map(id => [id, 1])));
  if (!await needAuth()) return;
  if (a === "place") return openSheet(`<h3>Place ${plural(list.length, "item")}</h3><div class="rows">${allLocs().map(l => `<button class="row" data-bplace="${esc(l)}"><div class="t"><b>${esc(l)}</b></div>${CHEV}</button>`).join("")}</div>`, b => b.onclick = e => { const r = e.target.closest("[data-bplace]"); if (!r) return; list.forEach(i => { placeItem(i, r.dataset.bplace); cascade(i, {loc:r.dataset.bplace}, "move", "Placed in " + r.dataset.bplace); }); closeSheet(); S.bulk = null; toast(plural(list.length, "item") + " placed in " + r.dataset.bplace); });
  if (a === "out"){ const who = prompt("Check " + plural(list.length, "item") + " out to who?"); if (!who) return; if (!confirmFaulty(list)) return; list.forEach(i => { update(i.id, {status:"out", holder:who}, "out", "Checked out to " + who); cascade(i, {status:"out", holder:who}, "out", "Checked out to " + who); }); S.bulk = null; return toast(plural(list.length, "item") + " out to " + who); }
  if (a === "show"){ const shows = Object.values(S.shows); if (!shows.length) return toast("Make a show first"); return openSheet(`<h3>Add to which show?</h3><div class="rows">${shows.map(s => `<button class="row" data-bshow="${esc(s.id)}"><div class="t"><b>${esc(s.name)}</b></div>${CHEV}</button>`).join("")}</div>`, b => b.onclick = e => { const r = e.target.closest("[data-bshow]"); if (!r) return; const sh = S.shows[r.dataset.bshow]; queueOp({a:"show", show:{id:sh.id, items:[...new Set([...sh.items, ...ids])]}}); closeSheet(); S.bulk = null; toast("Added to " + sh.name); }); }
  if (a === "book"){ const bks = docs("booking").filter(b => (b.end || b.start) >= todayIso()); return openSheet(`<h3>Add to which booking?</h3><div class="rows">${bks.map(x => `<button class="row" data-bbook="${esc(x.id)}"><div class="t"><b>${esc(x.title)}</b><small>${uk(x.start)}</small></div>${CHEV}</button>`).join("")}</div><button class="btn pri full" id="bbNew" style="margin-top:10px">New booking</button>`, b => { b.onclick = e => { const r = e.target.closest("[data-bbook]"); if (!r) return; const x = doc("booking", r.dataset.bbook); docOp("booking", x.id, {...x, items:[...new Set([...(x.items || []), ...ids])]}); closeSheet(); S.bulk = null; toast("Booked"); }; b.querySelector("#bbNew").onclick = () => { closeSheet(); setTimeout(() => sheetBooking(null).then(() => {}), 280); }; }); }
  if (a === "case"){ const cs = active().filter(isCase); if (!cs.length) return toast("Make a case first (Add item → type: Case)"); return openSheet(`<h3>Put in which case?</h3><div class="rows">${cs.map(c => `<button class="row" data-bcase="${esc(c.id)}"><div class="t"><b>${esc(c.name)}</b><small class="id">${esc(c.id)}</small></div>${CHEV}</button>`).join("")}</div>`, b => b.onclick = e => { const r = e.target.closest("[data-bcase]"); if (!r) return; const c = S.items[r.dataset.bcase]; list.filter(i => i.id !== c.id).forEach(i => update(i.id, {parent:c.id, loc:c.loc, status:c.status === "out" ? "out" : i.status, holder:c.status === "out" ? c.holder : i.holder}, "move", "Packed into " + c.id)); closeSheet(); S.bulk = null; toast("Packed into " + c.name); }); }
  if (a === "edit") return openSheet(`<h3>Change ${plural(list.length, "item")}</h3><label class="fld"><span>Field</span><select id="beF">${[["home","Home location"],["own","Ownership"],["supplier","Supplier"],["returnDue","Return due (dd/mm/yyyy)"], ...TESTS().flatMap(T => [["t:e:" + T.k, T.short + " every (months)"], ["t:l:" + T.k, "Last " + T.short + " (dd/mm/yyyy)"]]),["chMode","Ch mode"],["tags","Tags"],["notes","Notes"],["value","Value £"]].map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label><label class="fld"><span>New value</span><input id="beV"></label><button class="btn pri full" id="beGo">Apply to all</button>`, b => b.querySelector("#beGo").onclick = () => { const f = b.querySelector("#beF").value; let v = b.querySelector("#beV").value.trim(); const tf = f.match(/^t:([el]):(.+)$/); if ((DATEF.includes(f) || tf?.[1] === "l") && v){ v = normDate(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return toast("Type the date as day/month/year, e.g. 14/03/2027"); } if (tf?.[1] === "e" && v && !/^\d+$/.test(v)) return toast("Type the number of months, e.g. 12"); list.forEach(i => { if (tf){ const T = testByK(tf[2]); update(i.id, tSet(i, T, {[tf[1]]:v}), "edit", "Bulk edit: " + T.short + (tf[1] === "e" ? " every " : " last ") + (v || "blank")); } else update(i.id, {[f]:v}, "edit", "Bulk edit: " + f + " → " + (v || "blank")); }); closeSheet(); S.bulk = null; toast("Updated " + plural(list.length, "item")); });
  if (a === "retire"){ if (!confirm("Retire " + plural(list.length, "item") + "?")) return; list.forEach(i => update(i.id, {status:"retired"}, "edit", "Retired")); S.bulk = null; return toast("Retired"); }
}

/* ---------- Item page extras ---------- */
function itemExtras(i){
  const t = todayIso();
  const bks = docs("booking").filter(b => (b.items || []).includes(i.id) && (b.end || b.start) >= t);
  const ln = docs("loan").find(l => !l.returned && (l.items || []).includes(i.id) && !l.back?.[i.id]);
  const inside = isCase(i) ? kids(i.id) : [];
  const par = i.parent && S.items[i.parent];
  const kv = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : "";
  return {
    top: `${par ? `<div class="card pad" style="margin-top:12px">Packed in <a href="#${esc(par.id)}"><b>${esc(par.name)}</b> (${esc(par.id)})</a> · <button class="linkbtn" id="unpackMe">Take out</button></div>` : ""}
      ${ln ? `<div class="card pad" style="margin-top:12px">On loan to <a href="#loan-${esc(ln.id)}"><b>${esc(ln.borrower)}</b></a> · due back ${uk(ln.due)}</div>` : ""}
      ${bks.length ? `<div class="card pad" style="margin-top:12px"><b>Booked</b>${bks.map(b => `<div><a href="#booking-${esc(b.id)}">${esc(b.title)}</a> · ${uk(b.start)}${b.end && b.end !== b.start ? " – " + uk(b.end) : ""}</div>`).join("")}</div>` : ""}
      ${isCons(i) ? `<div class="card pad qtybig" style="margin-top:12px"><div><small>Usable</small><b style="${lowStock(i) ? "color:var(--bad)" : ""}">${usable(i)} ${esc(i.unit || "")}</b><small>${+i.qtyBad ? `<span style="color:var(--bad)">${esc(i.qtyBad)} broken</span> · ${esc(i.qty || 0)} in total` : `${esc(i.qty || 0)} in total`}${i.qtyMin !== "" ? ` · reorder at ${esc(i.qtyMin)}` : ""}</small></div><div class="qty"><button data-qty="${esc(i.id)}" data-d="-1">−</button><button data-qty="${esc(i.id)}" data-d="1">+</button><button class="btn" id="qtySet">Count</button></div></div>
        <div class="stack" style="margin-top:8px;display:flex;gap:8px"><button class="btn bad" data-badstock="${esc(i.id)}">Report broken</button>${+i.qtyBad ? `<button class="btn" data-sortbad="${esc(i.id)}">Sort the ${esc(i.qtyBad)} broken</button>` : ""}</div>` : ""}
      ${i.photo ? `<img class="mainphoto" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(i.photo)}&sz=w1200" alt="" loading="lazy">` : ""}`,
    acts: `${i.faultText ? actBtn("stage", "Repair: " + stageName(i.faultStage), "wrench") : ""}${actBtn("book", "Book", "cal")}${actBtn("loan", "Lend out", "hand")}${actBtn("note", "Add note", "note")}${actBtn("photo", "Photo", "cam")}${actBtn("dup", "Duplicate", "copy")}${isCase(i) ? actBtn("pack", "Pack: scan in", "box") : ""}`,
    details: kv("Address", esc(i.dmx)) + kv("Ch mode", esc(i.chMode)) + kv("Type", KIND[i.kind || ""]) + kv("Ownership", ownName(i.own) + (i.supplier ? " · " + esc(i.supplier) : "")) + kv("Contract / PO", esc(i.contract)) + kv("Return due", i.returnDue ? uk(i.returnDue) + " · " + dueTxt(i.returnDue) : "") + kv("Bought", i.bought ? uk(i.bought) : "") + kv("Warranty", i.warranty ? "until " + uk(i.warranty) : "") + kv("Licence", i.licence ? "until " + uk(i.licence) : "") + kv("Network", esc([i.host, i.ip, i.mac].filter(Boolean).join(" · "))) + kv("Tags", esc(i.tags)) + kv("Repairs to date", +i.repairCost ? money(i.repairCost) : ""),
    inside: isCase(i) ? `<div class="sec"><h2>Inside (${inside.length})</h2><button id="caseAdd">Add from list</button></div><div class="list">${inside.map(k => itemRow(k)).join("") || `<p style="color:var(--mute)">Empty. Tap Pack and scan items in.</p>`}</div>${inside.length ? `<button class="btn full" id="caseEmpty" style="margin-top:8px">Unpack everything</button>` : ""}` : ""
  };
}
async function sheetNote(i){ if (!await needAuth()) return; const n = prompt("Note for " + i.id + " (goes in its history)"); if (n && n.trim()) { queueOp({a:"update", id:i.id, set:{}, log:{action:"edit", detail:"Note: " + n.trim()}}); toast("Note added"); } }
async function itemPhoto(i){
  if (!await needAuth()) return; if (DEMO) return toast("Photos upload in the live app");
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.capture = "environment";
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return; toast("Uploading…"); try { const data = await shrink(f); const r = await api.post({a:"photo", id:i.id, data}); if (!r.ok) throw new Error(r.error); update(i.id, {photo:r.fileId}, "edit", "Photo added"); toast("Photo saved"); } catch(e){ toast("Photo not saved: " + e.message, 4000); } };
  inp.click();
}
async function qtyChange(id, d){ if (!await needAuth()) return; const i = S.items[id]; const q = Math.max(0, Number(i.qty || 0) + d), u = Math.max(0, q - Number(i.qtyBad || 0)); queueOp({a:"update", id, set:{}, inc:{qty:d}, log:{action:"edit", detail:(d < 0 ? "Used " : "Added ") + Math.abs(d) + (i.unit ? " " + i.unit : "") + " · " + u + " usable"}}); if (lowStock({...i, qty:q}) && !lowStock(i)) toast(i.name + " is now low · reorder", 3500); }
/* Some of a stock line is broken: the usable count drops, the line itself stays in service */
async function sheetBadStock(i){
  if (!await needAuth()) return;
  const u = usable(i);
  if (!u) return toast("None usable to report · use Sort the broken instead");
  openSheet(`<h3>Report broken</h3><p class="sub">${esc(i.name)} · ${u} usable${+i.qtyBad ? ` · ${esc(i.qtyBad)} already broken` : ""}</p>
    <label class="fld"><span>How many?</span><input id="bN" inputmode="numeric" value="1"></label>
    <label class="fld"><span>What's wrong?</span><input id="bW" placeholder="e.g. won't hold charge, split casing" autocomplete="off"></label>
    <button class="btn bad full" id="bGo">Take off the usable count</button>`, b => b.querySelector("#bGo").onclick = () => {
      const n = parseInt(b.querySelector("#bN").value, 10), w = b.querySelector("#bW").value.trim();
      if (!(n > 0)) return toast("How many are broken?"); if (n > u) return toast("Only " + u + " usable to report");
      queueOp({a:"update", id:i.id, set:{}, inc:{qtyBad:n}, log:{action:"fault", detail:plural(n, "broken", "broken") + (w ? ": " + w : "") + " · " + (u - n) + " usable"}});
      closeSheet(); toast((u - n) + " usable" + (lowStock({...i, qtyBad:String(+i.qtyBad + n)}) ? " · now low, reorder" : ""), 3500);
    });
}
async function sheetSortBad(i){
  if (!await needAuth()) return;
  const nb = Number(i.qtyBad || 0); if (!nb) return;
  openSheet(`<h3>Sort the broken ${esc(i.name)}</h3><p class="sub">${nb} broken · ${usable(i)} usable</p>
    <label class="fld"><span>How many?</span><input id="sN" inputmode="numeric" value="${nb}"></label>
    <button class="btn pri full" id="sFix">Fixed · back in use</button>
    <button class="btn full" id="sBin" style="margin-top:10px">Binned · take off stock</button>`, b => {
    const n = () => { const x = parseInt(b.querySelector("#sN").value, 10); if (!(x > 0) || x > nb){ toast("Between 1 and " + nb); return 0; } return x; };
    b.querySelector("#sFix").onclick = () => { const x = n(); if (!x) return; queueOp({a:"update", id:i.id, set:{}, inc:{qtyBad:-x}, log:{action:"fix", detail:plural(x, "repaired", "repaired") + " · back in use"}}); closeSheet(); toast(x + " back in use"); };
    b.querySelector("#sBin").onclick = () => { const x = n(); if (!x) return; queueOp({a:"update", id:i.id, set:{}, inc:{qtyBad:-x, qty:-x}, log:{action:"fix", detail:plural(x, "binned", "binned") + " · off stock"}}); closeSheet(); toast(x + " binned · " + (Number(i.qty || 0) - x) + " left in total"); };
  });
}

/* ---------------- router ---------------- */
const route = () => decodeURIComponent(location.hash.slice(1)) || "home";
const sheetOpen = () => $("#sheet").classList.contains("on");
function render(){
  if (!S.loaded) return;
  rebuildLocs();
  const r = route(), v = $("#view");
  const focusQ = document.activeElement?.id === "q";
  const same = render.last === r, y = scrollY;
  if (S.ctx?.type === "audit") v.innerHTML = vAudit();
  else if (r === "more") v.innerHTML = vMore();
  else if (r === "today") v.innerHTML = vToday();
  else if (r === "bookings") v.innerHTML = vBookings();
  else if (r.startsWith("booking-")) v.innerHTML = vBooking(r.slice(8));
  else if (r === "loans") v.innerHTML = vLoans();
  else if (r.startsWith("loan-")) v.innerHTML = vLoan(r.slice(5));
  else if (r === "checks") v.innerHTML = vChecks();
  else if (r.startsWith("run-")) v.innerHTML = vRun(r.slice(4));
  else if (r === "compliance") v.innerHTML = vCompliance();
  else if (r.startsWith("session-")) v.innerHTML = vSession(r.slice(8));
  else if (r === "stock") v.innerHTML = vStock();
  else if (r === "cases") v.innerHTML = vCases();
  else if (r === "reports") v.innerHTML = vReports();
  else if (r === "import") v.innerHTML = vImport();
  else if (r === "home") v.innerHTML = vHome();
  else if (r === "kit") v.innerHTML = vKit();
  else if (r === "shows") v.innerHTML = vShows();
  else if (r.startsWith("show-")) v.innerHTML = vShow(r.slice(5));
  else if (r === "faults") v.innerHTML = vFaults2();
  else if (r === "labels") v.innerHTML = vLabels();
  else if (r === "locs") v.innerHTML = vLocs();
  else if (r.startsWith("loc-")) v.innerHTML = vLoc(r.slice(4));
  else if (r === "me") v.innerHTML = vMe();
  else v.innerHTML = vItem(r.toUpperCase());
  const MORE = /^(more|today|faults|booking|loan|checks|run-|compliance|session-|stock|cases|reports|import|labels|locs|loc-|me)/;
  document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.t === r || (a.dataset.t === "kit" && /^FT-/i.test(r)) || (a.dataset.t === "shows" && r.startsWith("show-")) || ((a.dataset.t === "more" || a.dataset.t === "faults") && MORE.test(r))));
  const nf = items().filter(i => i.faultText).length; const b = $("#faultBadge"); if (b){ b.hidden = !nf; b.textContent = nf; }
  if (!same) scrollTo(0, 0); else scrollTo(0, y);
  render.last = r;
  if (focusQ && r === "kit"){ const q = $("#q"); q.focus(); const n = q.value.length; q.setSelectionRange(n, n); }
}
addEventListener("hashchange", () => { if (S.ctx?.type === "audit") S.ctx = null; if (S.ctx?.type === "test" && route() !== "session-" + S.ctx.id) S.ctx = null; if (S.ctx?.type === "show" && route() !== "show-" + S.ctx.id) S.ctx = null; render(); });

/* ---------------- sheets ---------------- */
let onSheetClose = null;
function openSheet(html, onMount, onClose){ $("#sheetBody").onclick = null; $("#sheetBody").innerHTML = html; $("#scrim").classList.add("on"); $("#sheet").classList.add("on"); onSheetClose = onClose || null; onMount?.($("#sheetBody")); }
function closeSheet(){ $("#scrim").classList.remove("on"); $("#sheet").classList.remove("on"); const f = onSheetClose; onSheetClose = null; f?.(); setTimeout(render, 260); }
$("#scrim").addEventListener("click", closeSheet);
const allLocs = () => [...new Set([...LOCS, ...items().map(i => i.loc), ...items().map(i => i.home)].filter(Boolean))].sort();
const locOpts = sel => [...LOCDEF.map(l => `<option value="${esc(l.name)}" ${l.name === sel ? "selected" : ""}>${esc(indent(l.depth) + l.name)}</option>`), ...allLocs().filter(l => !LOCS.includes(l)).map(l => `<option ${l === sel ? "selected" : ""}>${esc(l)}</option>`)].join("");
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
      if (!confirmFaulty([i])) return;
      update(i.id, {status:"out", holder}, "out", "Checked out to " + holder); cascade(i, {status:"out", holder}, "out", "Checked out to " + holder);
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
  cascade(i, {loc:l, ...(set.status ? {status:set.status} : {}), ...(set.holder !== undefined ? {holder:""} : {})}, action, d);
  return d;
}
async function sheetMove(i){
  if (!await needAuth()) return;
  const extra = allLocs().filter(l => !LOCS.includes(l));
  openSheet(`<h3>Place ${esc(i.id)}</h3><p class="sub">${esc(i.name)} · ${i.status === "out" ? "out with " + esc(i.holder) : "now in " + esc(i.loc || "—")}</p>
  <button class="btn pri full" id="mScan">Scan a location tag</button>
  <div class="sec"><h2>Or pick one</h2></div>
  <div class="rows" id="mList">${[...LOCDEF.map(L => [L.name, L.depth]), ...extra.map(l => [l, 0])].map(([l, d]) => `<button class="row" data-place="${esc(l)}" ${d ? `style="padding-left:${14 + d * 18}px"` : ""}><div class="t"><b>${d ? `<span style="color:var(--mute)">↳</span> ` : ""}${esc(l)}</b>${l === i.home ? "<small>Home</small>" : ""}</div>${l === i.loc && i.status !== "out" ? `<span class="r">Here now</span>` : ""}${CHEV}</button>`).join("")}</div>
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
  const it = {id:"", cat:"LX", kind:"", name:"", make:"", model:"", serial:"", barcode:"", loc:"LX store", home:"LX store", status:"store", patLast:"", patEvery:"12", lolerLast:"", lolerEvery:"", value:"", notes:"", qty:"", qtyMin:"", unit:"", own:"", supplier:"", contract:"", returnDue:"", bought:"", warranty:"", licence:"", ip:"", mac:"", host:"", tags:"", parent:"", ...(i || {}), ...preset};
  const cases = active().filter(c => isCase(c) && c.id !== it.id);
  const dt = (id, label, v) => `<label class="fld"><span>${label}</span><input type="date" id="${id}" value="${esc(v || "")}"></label>`;
  openSheet(`<h3>${isNew ? "Add item" : "Edit " + esc(it.id)}</h3>
    <div class="row2"><label class="fld"><span>Category</span><select id="eCat" ${isNew ? "" : "disabled"}>${DEPTS.map(([, dn, cs]) => `<optgroup label="${esc(dn)}">${cs.map(([k, n]) => `<option value="${k}" ${k === it.cat ? "selected" : ""}>${esc(n)} (${k})</option>`).join("")}</optgroup>`).join("")}${CATS[it.cat] ? "" : `<option value="${esc(it.cat)}" selected>${esc(it.cat)}</option>`}</select></label>
    <label class="fld"><span>Tag number</span><input id="eId" value="${esc(it.id)}" ${isNew ? "" : "disabled"} placeholder="Automatic" autocapitalize="characters"></label></div>
    <label class="fld"><span>Name</span><input id="eName" value="${esc(it.name)}" placeholder="e.g. Equinox 260ZR #7"></label>
    <div class="chips" id="eKind">${Object.entries(KIND).map(([k, n]) => `<button type="button" class="chip ${(it.kind || "") === k ? "on" : ""}" data-ekind="${k}">${n}</button>`).join("")}</div>
    <div id="eQty" ${isCons(it) ? "" : "hidden"} class="row2" style="grid-template-columns:repeat(3,minmax(0,1fr))"><label class="fld"><span>In stock</span><input id="eQ" inputmode="decimal" value="${esc(it.qty)}"></label><label class="fld"><span>Reorder at</span><input id="eQm" inputmode="decimal" value="${esc(it.qtyMin)}"></label><label class="fld"><span>Unit</span><input id="eU" value="${esc(it.unit)}" placeholder="packs, rolls"></label></div>
    <div class="row2"><label class="fld"><span>Make</span><input id="eMake" value="${esc(it.make)}"></label><label class="fld"><span>Model</span><input id="eModel" value="${esc(it.model)}"></label></div>
    <div class="row2"><label class="fld"><span>Serial number</span><input id="eSer" value="${esc(it.serial)}"></label><label class="fld"><span>Value £</span><input id="eVal" inputmode="decimal" value="${esc(it.value)}"></label></div>
    <div class="row2" id="eLx" ${it.cat === "LX" || it.dmx || it.chMode ? "" : "hidden"}><label class="fld"><span>Address (Add)</span><input id="eDmx" value="${esc(it.dmx)}" placeholder="e.g. 101 or 2/101" inputmode="text" autocomplete="off"></label><label class="fld"><span>Ch mode</span><input id="eMode" value="${esc(it.chMode)}" placeholder="e.g. 16ch, Extended" autocomplete="off" list="modeList"></label><datalist id="modeList">${[...new Set(items().filter(x => x.chMode && (x.model === it.model || !it.model)).map(x => x.chMode))].slice(0, 20).map(m => `<option value="${esc(m)}">`).join("")}</datalist></div>
    <label class="fld"><span>Home location</span><select id="eLoc">${locOpts(it.home || it.loc)}</select></label>
    <div class="row2"><label class="fld"><span>PAT</span><select id="ePatE">${everyOpts(it.patEvery)}</select></label><label class="fld"><span>Last PAT</span><input type="date" id="ePat" value="${esc(it.patLast)}"></label></div>
    <div class="row2"><label class="fld"><span>LOLER</span><select id="eLolE">${everyOpts(it.lolerEvery)}</select></label><label class="fld"><span>Last LOLER</span><input type="date" id="eLol" value="${esc(it.lolerLast)}"></label></div>
    ${TESTS().filter(T => !T.builtin).map(T => `<div class="row2"><label class="fld"><span>${esc(T.name)}</span><select data-te="${esc(T.k)}">${everyOpts(tEvery(it, T) || (isNew && (T.cats || []).includes(it.cat) ? T.every : ""))}</select></label><label class="fld"><span>Last ${esc(T.short)}</span><input type="date" data-tl="${esc(T.k)}" value="${esc(tLast(it, T))}"></label></div><label class="fld"><span>${esc(T.short)} certificate / reference</span><input data-tc="${esc(T.k)}" value="${esc(tCert(it, T))}" placeholder="optional"></label>`).join("")}
    <label class="fld"><span>Notes</span><textarea id="eNotes" rows="2">${esc(it.notes)}</textarea></label>
    <details class="more"><summary>Ownership & purchase</summary>
      <div class="row2"><label class="fld"><span>Ownership</span><select id="eOwn">${OWN.map(([k, n]) => `<option value="${k}" ${(it.own || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="fld"><span>Supplier / hire company</span><input id="eSup" value="${esc(it.supplier)}"></label></div>
      <div class="row2"><label class="fld"><span>Contract / PO</span><input id="eCon" value="${esc(it.contract)}"></label>${dt("eRet", "Return due (hire / lease)", it.returnDue)}</div>
      <div class="row2">${dt("eBought", "Date bought", it.bought)}${dt("eWar", "Warranty ends", it.warranty)}</div></details>
    <details class="more"><summary>IT & network</summary>
      <div class="row2"><label class="fld"><span>Hostname</span><input id="eHost" value="${esc(it.host)}"></label><label class="fld"><span>IP address</span><input id="eIp" value="${esc(it.ip)}" inputmode="decimal"></label></div>
      <div class="row2"><label class="fld"><span>MAC address</span><input id="eMac" value="${esc(it.mac)}"></label>${dt("eLic", "Licence / subscription ends", it.licence)}</div></details>
    <details class="more"><summary>Case & tags</summary>
      <label class="fld"><span>Packed in case</span><select id="ePar"><option value="">Not in a case</option>${cases.map(c => `<option value="${esc(c.id)}" ${it.parent === c.id ? "selected" : ""}>${esc(c.id + " · " + c.name)}</option>`).join("")}</select></label>
      <label class="fld"><span>Tags (comma separated)</span><input id="eTags" value="${esc(it.tags)}" placeholder="e.g. panto, spare, hire stock"></label></details>
    <button class="btn pri full" id="eGo">${isNew ? "Add item" : "Save"}</button>
    ${!isNew ? `<button class="btn full" id="eRetire" style="margin-top:10px">${it.status === "retired" ? "Bring back into service" : "Retire item"}</button>` : ""}`, b => {
    const g = s => b.querySelector(s).value.trim();
    let kind = it.kind || "";
    if (isNew) b.querySelector("#eCat").addEventListener("change", e => { b.querySelector("#eLx").hidden = e.target.value !== "LX"; });
    if (isNew) b.querySelector("#eCat").onchange = e => { const c = e.target.value; TESTS().filter(T => !T.builtin && (T.cats || []).includes(c)).forEach(T => { const sel = b.querySelector(`[data-te="${T.k}"]`); if (sel && !sel.value) sel.value = T.every; if (c === "DRP") b.querySelector("#ePatE").value = ""; }); };
    b.querySelector("#eKind").onclick = e => { const c = e.target.closest("[data-ekind]"); if (!c) return; kind = c.dataset.ekind; b.querySelectorAll("[data-ekind]").forEach(x => x.classList.toggle("on", x === c)); b.querySelector("#eQty").hidden = kind !== "consumable"; if (kind === "consumable" && isNew){ b.querySelector("#ePatE").value = ""; } };
    b.querySelector("#eGo").onclick = () => {
      const cat = g("#eCat"); let id = it.id, autoId = false;
      if (isNew){
        id = g("#eId").toUpperCase();
        if (!id){ autoId = true; const nums = items().filter(x => x.cat === cat).map(x => parseInt(x.id.split("-").pop(), 10) || 0); id = `FT-${cat}-${String(Math.max(0, ...nums) + 1).padStart(4, "0")}`; }
        if (!/^[A-Z0-9-]{3,40}$/.test(id)) return toast("Tag numbers use letters, numbers and hyphens");
        if (S.items[id]) return toast(id + " is already in use");
      }
      if (!g("#eName")) return toast("Give it a name");
      if (g("#eDmx") && !/^(\d{1,3}\s*[\/.:]\s*)?\d{1,3}$/.test(g("#eDmx")) ) return toast("Address is 1–512, or universe/address like 2/101");
      { const m = g("#eDmx").match(/(\d+)$/); if (m && (+m[1] < 1 || +m[1] > 512)) return toast("DMX addresses run from 1 to 512"); }
      const home = g("#eLoc");
      const set = {name:g("#eName"), make:g("#eMake"), model:g("#eModel"), serial:g("#eSer"), value:g("#eVal"), notes:g("#eNotes"), home,
        patEvery:g("#ePatE"), patLast:g("#ePat"), lolerEvery:g("#eLolE"), lolerLast:g("#eLol"), kind,
        qty:g("#eQ"), qtyMin:g("#eQm"), unit:g("#eU"), own:g("#eOwn"), supplier:g("#eSup"), contract:g("#eCon"), returnDue:g("#eRet"), bought:g("#eBought"), warranty:g("#eWar"),
        host:g("#eHost"), ip:g("#eIp"), mac:g("#eMac").toUpperCase(), dmx:g("#eDmx"), chMode:g("#eMode"), licence:g("#eLic"), parent:g("#ePar"), tags:g("#eTags")};
      if (set.parent && set.parent !== it.parent){ const c = S.items[set.parent]; if (c){ set.loc = c.loc; } }
      { const tj = tjson(it); TESTS().filter(T => !T.builtin).forEach(T => tSet(it, T, {e:b.querySelector(`[data-te="${T.k}"]`).value, l:b.querySelector(`[data-tl="${T.k}"]`).value, c:b.querySelector(`[data-tc="${T.k}"]`).value.trim()}, tj));
        const nt = canonTests(tj); set.tests = nt === canonTests(tjson(it)) ? (it.tests || "") : nt; }
      const owner = serialOwner(set.serial, isNew ? null : id);
      if (owner){ toast(`Serial ${set.serial} is already ${owner.id} (${owner.name}). One item, one record: open that one or fix the serial.`, 6000); b.querySelector("#eSer").focus(); return; }
      if (isNew){ Object.assign(set, {cat, loc:set.loc || home, status:statusForLoc(home), holder:""}); queueOp({a:"update", id, create:true, autoId, set, log:{action:"add", detail:"Added to Forum Kit"}}); }
      else {
        const changed = Object.keys(set).filter(k => String(set[k] ?? "") !== String(it[k] ?? ""));
        if (!changed.length){ closeSheet(); return toast("No changes"); }
        const only = Object.fromEntries(changed.map(k => [k, set[k]])), base = Object.fromEntries(changed.map(k => [k, it[k] ?? ""]));
        queueOp({a:"update", id, set:only, base, log:{action:"edit", detail:"Edited: " + changed.join(", ")}});
      }
      closeSheet(); if (isNew){ location.hash = id; toast(id + " created. Print its tag once it shows as saved."); } else toast("Saved");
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
    <div class="stack" style="margin-top:14px"><button class="btn pri full" id="uNew">Add a new item with this code</button><button class="btn full" id="uScan">Scan something else</button></div>`, b => {
    const isTag = /^FT-/i.test(code);
    b.querySelector("#uNew").onclick = () => { closeSheet(); setTimeout(() => sheetEdit(null, true, isTag ? {id:code.toUpperCase()} : {}), 280); };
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
  if (scanCtx.type === "pack") return "Packing · " + (S.items[scanCtx.id]?.name || scanCtx.id);
  if (scanCtx.type === "collect") return scanCtx.title || "Scan kit";
  if (scanCtx.type === "test") return (scanCtx.kind === "loler" ? "LOLER" : "PAT") + " session · each scan = pass";
  if (scanCtx.type === "show"){ const sh = S.shows[scanCtx.id]; return (scanCtx.key === "out" ? "Load out · " : "Get-out · ") + (sh?.name || ""); }
  return "Scan a tag";
}
function scanCounter(){
  if (scanCtx?.type === "show"){ const sh = S.shows[scanCtx.id]; const n = Object.keys(sh?.[scanCtx.key] || {}).length; return `${n}/${sh?.items.length || 0} ${scanCtx.key === "out" ? "loaded" : "back"}`; }
  if (scanCtx?.type === "audit"){ const exp = active().filter(i => i.loc === scanCtx.loc && i.status !== "out"); return `${exp.filter(i => scanCtx.found[i.id]).length}/${exp.length} found`; }
  if (scanCtx?.type === "pack") return `${kids(scanCtx.id).length} in the case`;
  if (scanCtx?.type === "collect") return `${scanCtx.sel.size} picked`;
  if (scanCtx?.type === "test") return `${Object.keys(scanCtx.results).length} tested`;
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
  if (scanCtx.type === "pack"){
    const c = S.items[scanCtx.id];
    if (it.id === c.id){ beep(false); flash("warn"); scanCard("warn", "That's the case itself", "Scan what goes inside"); return; }
    if (it.parent === c.id){ beep(); flash("warn"); scanCard("warn", "Already in · " + it.id, it.name + " · " + scanCounter()); return; }
    update(it.id, {parent:c.id, loc:c.loc, ...(c.status === "out" ? {status:"out", holder:c.holder} : {})}, "move", "Packed into " + c.id);
    beep(!it.faultText); flash(it.faultText ? "warn" : ""); scanCard(it.faultText ? "warn" : "good", "✓ Packed · " + it.id, (it.faultText ? "Has a fault: " + it.faultText : it.name) + " · " + scanCounter()); $("#scanMode").textContent = modeLabel(); return;
  }
  if (scanCtx.type === "collect"){
    if (scanCtx.sel.has(it.id)){ beep(); flash("warn"); scanCard("warn", "Already picked · " + it.id, it.name + " · " + scanCounter()); return; }
    scanCtx.sel.add(it.id); beep(!it.faultText); flash(it.faultText ? "warn" : ""); scanCard(it.faultText ? "warn" : "good", "✓ " + it.id, (it.faultText ? "Has a fault: " + it.faultText : it.name) + " · " + scanCounter()); return;
  }
  if (scanCtx.type === "test"){
    if (scanCtx.results[it.id]?.r === "pass"){ beep(); flash("warn"); scanCard("warn", "Already passed · " + it.id, it.name + " · " + scanCounter()); return; }
    sessionMark(scanCtx, it.id, "pass"); beep(); flash(); scanCard("good", "✓ PASS · " + it.id, it.name + " · " + scanCounter() + " · fail it from the list"); $("#scanMode").textContent = modeLabel(); return;
  }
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
  if (["show","audit","place","pickLoc","pack","test"].includes(ctx?.type)) if (!await needAuth()) return;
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
  const wasCtx = scanCtx, oneOff = ["pickBarcode","pickLoc","place","pack","collect"].includes(scanCtx?.type);
  if (wasCtx?.type === "collect") setTimeout(() => pickItems(wasCtx.title, wasCtx.sel, wasCtx.done), 200);
  if (wasCtx?.type === "pack") toast(kids(wasCtx.id).length + " in " + (S.items[wasCtx.id]?.name || "the case"));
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
    const go = id => { closeSheet(); if (!ctx){ location.hash = id; return; } scanCtx = ctx; onDecoded(id); if (ctx.type === "collect"){ scanCtx = null; setTimeout(() => pickItems(ctx.title, ctx.sel, ctx.done), 300); return; } if (["pickBarcode","pickLoc","place","pack"].includes(ctx.type)){ if (ctx.type === "place") toast($("#scanCard b")?.textContent || "Done"); scanCtx = null; } render(); };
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
  if (key === "out"){ update(id, {status:"out", holder:sh.name}, "out", "Loaded for " + sh.name); cascade(it, {status:"out", holder:sh.name}, "out", "Loaded for " + sh.name); }
  else { const home = it.home || it.loc; update(id, {status:it.status === "fault" ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Back from " + sh.name); cascade(it, {status:statusForLoc(home), holder:"", loc:home}, "in", "Back from " + sh.name); }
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
  if (t.dataset.kf !== undefined){ S.kit.f = t.dataset.kf; S.kit.loc = ""; return render(); }
  if (t.dataset.bsel){ const k = t.dataset.bsel; S.bulk.has(k) ? S.bulk.delete(k) : S.bulk.add(k); return render(); }
  if (t.dataset.bulk) return runBulk(t.dataset.bulk);
  if (t.dataset.view){ const v = S.views[+t.dataset.view]; if (v){ S.kit = {...S.kit, ...v.kit}; render(); } return; }
  if (t.dataset.qty){ return qtyChange(t.dataset.qty, +t.dataset.d); }
  if (t.dataset.badstock) return sheetBadStock(S.items[t.dataset.badstock]);
  if (t.dataset.sortbad) return sheetSortBad(S.items[t.dataset.sortbad]);
  if ("addplace" in t.dataset) return sheetPlace(null, t.dataset.addplace);
  if (t.dataset.editplace) return sheetPlace(locByCode(t.dataset.editplace));
  if (t.dataset.runcheck) return sheetRunCheck(t.dataset.runcheck);
  if (t.dataset.tsession) return startSession(t.dataset.tsession);
  if (t.dataset.tpass){ const i = S.items[route().toUpperCase()], T = testByK(t.dataset.tpass); if (!i || !T || !await needAuth()) return; const d = todayIso(); let c; if (!T.builtin){ c = prompt(T.name + " certificate / reference (optional)", tCert(i, T)); if (c === null) return; } update(i.id, tSet(i, T, {l:d, ...(c != null ? {c:c.trim()} : {})}), T.k === "loler" ? "loler" : "pat", T.name + " passed" + (c ? " · " + c.trim() : "")); return toast(T.short + " logged · next due " + uk(due(d, tEvery(i, T)).date)); }
  if (t.dataset.editcheck) return sheetEditCheck(t.dataset.editcheck);
  if (t.dataset.flip && S.ctx?.type === "test"){ const x = S.ctx.results[t.dataset.flip]; sessionMark(S.ctx, t.dataset.flip, x?.r === "pass" ? "fail" : "pass"); return render(); }
  if (t.dataset.lnback){ const l = doc("loan", route().slice(5)); if (l && !l.returned){ if (!await needAuth()) return; loanReturn(l, [t.dataset.lnback]); } return; }
  switch (t.id){
    case "bulkToggle": S.bulk = S.bulk ? null : new Set(); return render();
    case "saveView": { const name = prompt("Name this view", S.kit.f || S.kit.cat || "My view"); if (!name) return; S.views.push({name, kit:{dept:S.kit.dept, cat:S.kit.cat, loc:S.kit.loc, f:S.kit.f, q:S.kit.q, sort:S.kit.sort}}); ls.set("fk_views", S.views); toast("View saved · tap ★ to use it"); return render(); }
    case "newBooking": return sheetBooking(null);
    case "bkAdd": return bookingAdd(doc("booking", route().slice(8)));
    case "bkEdit": return sheetBooking(doc("booking", route().slice(8)));
    case "bkDel": { const b = doc("booking", route().slice(8)); if (!b || !confirm("Delete the booking " + b.title + "?")) return; if (!await needAuth()) return; queueOp({a:"doc", type:"booking", id:b.id, del:true, log:{id:"ALL", action:"booking", detail:"Booking deleted: " + b.title}}); location.hash = "bookings"; return; }
    case "bkOut": { const b = doc("booking", route().slice(8)); if (!await needAuth()) return; const list = (b.items || []).map(id => S.items[id]).filter(x => x && x.status !== "out"); if (!confirmFaulty(list)) return; list.forEach(i => { update(i.id, {status:"out", holder:b.title}, "out", "Out for booking: " + b.title); cascade(i, {status:"out", holder:b.title}, "out", "Out for booking"); }); return toast(plural(list.length, "item") + " checked out"); }
    case "bkIn": { const b = doc("booking", route().slice(8)); if (!await needAuth()) return; const list = (b.items || []).map(id => S.items[id]).filter(x => x && x.status === "out"); list.forEach(i => { const home = i.home || i.loc; update(i.id, {status:i.faultText ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Back from booking: " + b.title); cascade(i, {status:statusForLoc(home), holder:"", loc:home}, "in", "Back from booking"); }); return toast(plural(list.length, "item") + " checked in"); }
    case "bkPrint": case "lnPrint": case "compPrint": case "repPrint": case "shPrint": return window.print();
    case "newLoan": return sheetLoan(null);
    case "newHire": return sheetEdit(null, true, {own:"hired", returnDue:addDays(todayIso(), 14)});
    case "lnEdit": return sheetLoan(doc("loan", route().slice(5)));
    case "lnBack": { const l = doc("loan", route().slice(5)); if (!await needAuth()) return; return loanReturn(l, l.items || []); }
    case "newCheck": return sheetEditCheck(null);
    case "patSession": return startSession("pat");
    case "testTypes": return sheetTests();
    case "lolerSession": return startSession("loler");
    case "addCons": return sheetEdit(null, true, {kind:"consumable", cat:"CON", patEvery:"", home:"Sound store", qty:"0", unit:"packs"});
    case "addCase": return sheetEdit(null, true, {kind:"case", cat:"CAS", patEvery:""});
    case "caseAdd": { const c = S.items[route().toUpperCase()]; const sel = new Set(kids(c.id).map(k => k.id)); return pickItems("Inside " + c.name, sel, s2 => { [...s2].filter(id => id !== c.id && S.items[id]?.parent !== c.id).forEach(id => update(id, {parent:c.id, loc:c.loc}, "move", "Packed into " + c.id)); kids(c.id).filter(k => !s2.has(k.id)).forEach(k => update(k.id, {parent:""}, "move", "Taken out of " + c.id)); }, x => x.id !== c.id && !isCase(x)); }
    case "caseEmpty": { const c = S.items[route().toUpperCase()]; if (!await needAuth() || !confirm("Take everything out of " + c.name + "?")) return; kids(c.id).forEach(k => update(k.id, {parent:""}, "move", "Taken out of " + c.id)); return toast("Unpacked"); }
    case "unpackMe": { const i = S.items[route().toUpperCase()]; if (!await needAuth()) return; update(i.id, {parent:""}, "move", "Taken out of " + i.parent); return toast("Taken out of the case"); }
    case "qtySet": { const i = S.items[route().toUpperCase()]; if (!await needAuth()) return; const v = prompt("How many are there now?", i.qty || "0"); if (v == null || isNaN(+v)) return; update(i.id, {qty:String(+v)}, "audit", "Stock counted: " + +v + " " + (i.unit || "")); return; }
    case "expItems": return exportItems();
    case "expAll": return exportAll();
    case "impGo": return impRead($("#impTxt").value);
    case "impTpl": return download("forum-kit-import-template.csv", "Tag,Name,Category,Make,Model,Serial,Location,Value,Date bought,Ownership,Supplier,Return due,Warranty ends,Last PAT,Quantity,Min,Unit,Hostname,IP,MAC,Tags,Notes\n,Equinox 260ZR,Lighting,Equinox,260ZR,ABC123,LX store,180,01/03/2024,Owned,,,,14/03/2026,,,,,,,,\n");
    case "impBack": S.imp = null; return render();
    case "impRun": { if (!await needAuth()) return; if (!DEMO && !S.me?.admin) return toast("Only admins can bulk import. Ask Ross to add you to ADMINS."); const plan = importPlan(); const list = plan.out.map(x => x.it); for (let n = 0; n < list.length; n += 150) queueOp({a:"upsert", items:list.slice(n, n + 150)}); S.imp = null; location.hash = "kit"; return toast(`Importing ${plural(list.length, "item")}…`, 4000); }
    case "shEdit": return sheetShowEdit(S.shows[route().slice(5)]);
    case "shMics": return sheetMics(S.shows[route().slice(5)]);
    case "shCheck": { const sh = S.shows[route().slice(5)]; const cs = allChecks(); return openSheet(`<h3>Which check?</h3><div class="rows">${cs.map(c => `<button class="row" data-runcheck2="${esc(c.id)}"><div class="t"><b>${esc(c.name)}</b></div>${CHEV}</button>`).join("")}</div>`, b => b.onclick = e => { const r = e.target.closest("[data-runcheck2]"); if (!r) return; closeSheet(); setTimeout(() => sheetRunCheck(r.dataset.runcheck2, sh.id), 280); }); }
    case "shCopy": { const sh = S.shows[route().slice(5)]; if (!await needAuth()) return; const name = prompt("Name for the copy", sh.name + " (copy)"); if (!name) return; const id = (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "show") + "-" + Date.now().toString(36).slice(-4); queueOp({a:"show", show:{id, name, company:sh.company, dates:"", items:sh.items.slice()}}); const x = doc("showx", sh.id); if (x) docOp("showx", id, {mics:x.mics || [], micUrl:x.micUrl || "", checks:x.checks || []}); location.hash = "show-" + id; return toast("Copied · set the new dates"); }
    case "shDel": { const sh = S.shows[route().slice(5)]; if (!await needAuth() || !confirm("Delete the show " + sh.name + "? Kit isn't affected.")) return; queueOp({a:"show", show:{id:sh.id}, delete:true}); delete S.shows[sh.id]; location.hash = "shows"; return; }
    case "shMicsAdd": { const sh = S.shows[route().slice(5)]; if (!await needAuth()) return; const packs = (doc("showx", sh.id)?.mics || []).map(m => m.pack).filter(Boolean); queueOp({a:"show", show:{id:sh.id, items:[...new Set([...sh.items, ...packs])]}}); return toast(plural(packs.length, "pack") + " on the pull list"); }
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
    if (a === "fault") return isCons(i) ? sheetBadStock(i) : sheetFault(i);
    if (a === "edit") return sheetEdit(i, false);
    if (a === "print") return printNow({[i.id]:1});
    if (a === "stage") return sheetStage(i);
    if (a === "book"){ const bks = docs("booking").filter(b => (b.end || b.start) >= todayIso()); return openSheet(`<h3>Book ${esc(i.id)}</h3><div class="rows">${bks.map(x => `<button class="row" data-ibook="${esc(x.id)}"><div class="t"><b>${esc(x.title)}</b><small>${uk(x.start)}</small></div>${CHEV}</button>`).join("")}</div><button class="btn pri full" id="ibNew" style="margin-top:10px">New booking</button>`, b => { b.onclick = e => { const r = e.target.closest("[data-ibook]"); if (!r) return; const x = doc("booking", r.dataset.ibook); const cl = clashes([i.id], x.start, x.end, x.id); if (cl[i.id] && !confirm(cl[i.id].join("\n") + "\n\nBook anyway?")) return; docOp("booking", x.id, {...x, items:[...new Set([...(x.items || []), i.id])]}); closeSheet(); toast("Booked for " + x.title); }; b.querySelector("#ibNew").onclick = () => { closeSheet(); setTimeout(() => sheetBooking(null), 280); }; }); }
    if (a === "loan") return sheetLoan(null, {borrower:"", contact:"", phone:"", email:"", out:todayIso(), due:addDays(todayIso(), 7), items:[i.id], terms:LOAN_TERMS});
    if (a === "note") return sheetNote(i);
    if (a === "photo") return itemPhoto(i);
    if (a === "dup") return sheetEdit(null, true, {...i, id:"", serial:"", photo:"", faultText:"", faultStage:"", repairCost:"", patLast:"", lolerLast:"", parent:"", status:"store", holder:""});
    if (a === "pack") return openScanner({type:"pack", id:i.id, n:0});
    if (a === "barcode"){ if (!await needAuth()) return; return openScanner({type:"pickBarcode", cb: code => { const clash = items().find(x => x.barcode === code && x.id !== i.id); if (clash) return toast("That barcode is already on " + clash.id); update(i.id, {barcode:code}, "edit", "Barcode linked: " + code); toast("Barcode linked"); }}); }
    if (!await needAuth()) return;
    if (a === "in"){ const home = i.home || i.loc; update(i.id, {status:i.faultText ? "fault" : statusForLoc(home), holder:"", loc:home}, "in", "Checked in from " + (i.holder || "out")); cascade(i, {status:statusForLoc(home), holder:"", loc:home}, "in", "Checked in"); Object.values(S.shows).forEach(sh => { if (sh.out?.[i.id] && !sh.back?.[i.id]) queueOp({a:"tick", show:sh.id, key:"back", item:i.id, on:true}); }); return toast("Back home: " + home); }
    if (a === "fix") return sheetFix(i);
    if (a === "pat" || a === "loler"){ const T = testByK(a); const d = todayIso(); update(i.id, tSet(i, T, {l:d}), a, T.name + " passed"); return toast(T.short + " logged · next due " + uk(due(d, tEvery(i, T)).date)); }
    if (a === "patX"){ const d = iso(today()); update(i.id, {patLast:d}, "pat", "PAT passed"); return toast("PAT logged · next due " + uk(due(d, i.patEvery).date)); }
    if (a === "loler"){ const d = iso(today()); update(i.id, {lolerLast:d}, "loler", "LOLER inspection passed"); return toast("LOLER logged · next due " + uk(due(d, i.lolerEvery).date)); }
    if (a === "found"){ update(i.id, {status:statusForLoc(i.loc)}, "audit", "Found"); return toast("Marked as found"); }
  }
  const sid = r.startsWith("show-") ? r.slice(5) : null;
  if (t.dataset.mode && sid){ if (!await needAuth()) return; S.ctx = {type:"show", id:sid, key:t.dataset.mode}; return render(); }
  if (t.id === "addToShow" && sid) return sheetAddToShow(S.shows[sid]);
  if (t.dataset.tickshow && sid && S.ctx?.type === "show"){ const k = S.ctx.key, on = !S.shows[sid][k]?.[t.dataset.tickshow]; return tickShow(sid, t.dataset.tickshow, k, on); }
  if (t.dataset.tickaudit && S.ctx?.type === "audit"){ const k = t.dataset.tickaudit; S.ctx.found[k] ? delete S.ctx.found[k] : S.ctx.found[k] = 1; return render(); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "kSort"){ S.kit.sort = t.value; return render(); }
  if (t.dataset.imap !== undefined){ S.imp.map[+t.dataset.imap] = t.value; return render(); }
  if (t.id === "impCat"){ S.imp.cat = t.value; return render(); }
  if (t.id === "impLoc"){ S.imp.loc = t.value; return render(); }
  if (t.id === "impMatch"){ S.imp.match = t.checked; return render(); }
  if (t.id === "impFile" && t.files[0]){ const r = new FileReader(); r.onload = () => impRead(String(r.result)); r.readAsText(t.files[0]); }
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
window.FK = {S, resolve, onDecoded, openScanner, closeScanner, clashSheet, renameLocal, importPlan};
})();
