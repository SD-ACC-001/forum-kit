/* FORUM KIT — app */
(() => {
"use strict";

const CFG = window.FK_CONFIG || {};
const DEMO = !CFG.API_URL;
const SITE = (CFG.SITE_URL || (location.origin + location.pathname)).replace(/#.*$/, "");
const VERSION = "1.0.0";

/* ---------------- reference data ---------------- */
const CATS = {LX:["Lighting","#ff2d78"],SND:["Sound","#3d8bff"],RF:["Radio mics","#8b5cf6"],VID:["Video","#00a3c4"],RIG:["Rigging","#f97316"],PWR:["Power","#ca8a04"],COM:["Comms","#16b37a"],STG:["Staging","#a16207"],IT:["IT","#64748b"],FUR:["Furniture & props","#0d9488"]};
const ST = {store:["In store","#16b37a"],rig:["In rig","#3d8bff"],out:["Checked out","#8b5cf6"],fault:["Fault","#ff4d4d"],missing:["Missing","#d99a00"],retired:["Retired","#64748b"]};
const LOCS = ["Rig · FOH bar","Rig · LX1","Rig · LX2","Rig · LX3","Stage","Control room","RF rack","LX store","Sound store","Rigging store","Rehearsal room"];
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
const ico = it => `<span class="ico" style="background:${CATS[it.cat]?.[1] || "#64748b"}">${esc(it.cat || "?")}</span>`;
const pill = st => `<span class="pill" style="background:${ST[st]?.[1] || "#64748b"}">${esc(ST[st]?.[0] || st)}</span>`;

/* ---------------- state ---------------- */
const S = {
  items: {}, shows: {}, log: [], loaded: false, lastSync: null, online: navigator.onLine,
  me: ls.get("fk_me", null),
  queue: ls.get("fk_queue", []),
  kit: {cat:"ALL", loc:"", f:"", q:""},
  ctx: null,      // {type:'show', id, key:'out'|'back'} or {type:'audit', loc, found:{}, stray:{}}
  labelCat: "ALL", labelSize: "l21", labelIds: null,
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
  const pct = comps.length ? Math.round(ok / comps.length * 100) : 100;
  const R = 46, C = 2 * Math.PI * R, tot = Math.max(comps.length, 1);
  const seg = (n, off, col) => n ? `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${col}" stroke-width="14" stroke-dasharray="${C*n/tot} ${C}" stroke-dashoffset="${-C*off/tot}" transform="rotate(-90 60 60)"/>` : "";
  const real = S.log.filter(h => h.action !== "add" && h.action !== "import");
  const feed = (real.length >= 4 ? real : S.log).slice(0, 8);
  const locs = {}; all.forEach(i => { const l = i.status === "out" ? "Out: " + (i.holder || "?") : i.loc || "Unknown"; (locs[l] ||= {n:0, f:0}); locs[l].n++; if (i.status === "fault" || i.status === "missing") locs[l].f++; });
  const shows = Object.values(S.shows);
  const headline = c("fault") ? `${c("fault")} item${c("fault")>1?"s":""} down${overItems.length ? `, ${overItems.length} overdue a test` : ""}` : overItems.length ? `${overItems.length} item${overItems.length>1?"s":""} overdue a test` : "Every item accounted for";
  return `
  <section class="hero">
    <h1>${headline}</h1>
    <p>${all.length} tagged items across ${Object.keys(locs).length} locations. Scan any tag to see what it is, where it lives and when it was last tested.</p>
    <div class="big">
      <a href="#kit" data-filter="rig"><b>${c("rig")}</b><small>In the rig</small></a>
      <a href="#kit" data-filter="store"><b>${c("store")}</b><small>In store</small></a>
      <a href="#kit" data-filter="out"><b>${c("out")}</b><small>Checked out</small></a>
      <a href="#faults"><b style="${c("fault") ? "color:#ff8fb1" : ""}">${c("fault")}</b><small>Faulty</small></a>
    </div>
  </section>
  <div class="alerts">
    ${S.queue.length ? `<button class="alert" id="flushNow"><i style="background:var(--warn)"></i><div><b>${S.queue.length} change${S.queue.length>1?"s":""} waiting for signal</b><small>Saved on this phone. They'll send automatically.</small></div><span class="go">Send</span></button>` : ""}
    ${overItems.length ? `<a class="alert" href="#kit" data-filter="due"><i style="background:var(--bad)"></i><div><b>${overItems.length} item${overItems.length>1?"s":""} overdue PAT or LOLER</b><small>${esc(overItems.slice(0, 3).map(i => i.name).join(", "))}${overItems.length > 3 ? "…" : ""}</small></div><span class="go">Fix</span></a>` : ""}
    ${c("missing") ? `<a class="alert" href="#kit" data-filter="missing"><i style="background:var(--warn)"></i><div><b>${c("missing")} item${c("missing")>1?"s":""} missing</b><small>Not found at the last audit</small></div><span class="go">Find</span></a>` : ""}
    ${c("out") ? `<a class="alert" href="#kit" data-filter="out"><i style="background:var(--out)"></i><div><b>${c("out")} item${c("out")>1?"s":""} out of the building</b><small>${esc([...new Set(all.filter(i => i.status === "out").map(i => i.holder))].join(", "))}</small></div><span class="go">View</span></a>` : ""}
    ${shows.map(sh => `<a class="alert" href="#show-${esc(sh.id)}"><i style="background:var(--acc)"></i><div><b>${esc(sh.name)} pull list</b><small>${Object.keys(sh.out||{}).length}/${sh.items.length} loaded${sh.dates ? " · " + esc(sh.dates) : ""}</small></div><span class="go">Open</span></a>`).join("")}
  </div>
  <div class="grid2">
    <div class="card"><h2>Compliance</h2>
      <div class="comp">
        <svg viewBox="0 0 120 120" role="img" aria-label="${pct}% of PAT and LOLER checks in date"><circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--panel2)" stroke-width="14"/>${seg(ok,0,"var(--ok)")}${seg(soon,ok,"var(--warn)")}${seg(over,ok+soon,"var(--bad)")}<text x="60" y="60" text-anchor="middle" font-size="26" font-weight="800" fill="currentColor">${pct}%</text><text x="60" y="77" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">in date</text></svg>
        <div class="legend"><div><i style="background:var(--ok)"></i>${ok} in date</div><div><i style="background:var(--warn)"></i>${soon} due within 30 days</div><div><i style="background:var(--bad)"></i>${over} overdue</div></div>
      </div>
    </div>
    <div class="card"><h2>Live activity</h2>
      <ul class="feed">${feed.map(h => { const it = S.items[h.id] || {cat:"", name:h.id}; return `<li><span class="ico" style="background:${ACT_COL[h.action] || "#64748b"}">${esc((h.action || "").slice(0,3).toUpperCase())}</span><div><a href="#${esc(h.id)}"><b>${esc(h.detail)}</b></a><small><span class="id">${esc(h.id)}</span> · ${esc(it.name)} · ${esc(h.by)} · ${ago(h.time)}</small></div></li>`; }).join("") || "<li>No activity yet.</li>"}</ul>
    </div>
  </div>
  <div class="sec"><h2>Where everything is</h2><a href="#labels">Print tags</a></div>
  <div class="locs">${Object.entries(locs).sort((a,b) => b[1].n - a[1].n).map(([l, v]) => `<button class="loc" data-loc="${esc(l)}"><span class="n">${v.n}</span><b>${esc(l)}</b><div class="bar"><span style="width:${(v.n-v.f)/v.n*100}%;background:var(--ok)"></span><span style="width:${v.f/v.n*100}%;background:var(--bad)"></span></div></button>`).join("")}</div>
  ${DEMO ? `<p class="note">Demo mode: changes are kept on this device only.</p>` : ""}`;
}

function kitMatch(i){
  const k = S.kit, q = k.q.toLowerCase().trim();
  if (k.cat !== "ALL" && i.cat !== k.cat) return false;
  if (k.loc){ const l = i.status === "out" ? "Out: " + (i.holder || "?") : i.loc; if (l !== k.loc) return false; }
  if (k.f === "due" && ![pat(i), loler(i)].some(x => x && x.state !== "ok")) return false;
  if (k.f && k.f !== "due" && i.status !== k.f) return false;
  if (!k.f && i.status === "retired" && !q) return false;
  return !q || [i.id, i.name, i.make, i.model, i.serial, i.barcode, i.loc, i.holder, i.notes].join(" ").toLowerCase().includes(q);
}
function itemRow(i, extra = ""){
  const d = [pat(i), loler(i)].filter(Boolean).sort((a, b) => a.days - b.days)[0];
  return `<a class="it" href="#${esc(i.id)}">${ico(i)}<div><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.status === "out" ? i.holder : i.loc)}</small></div><div class="st">${pill(i.status)}${d && d.state !== "ok" ? `<br><small style="color:${COMPC[d.state]};font-weight:700">${d.state === "over" ? "Test overdue" : "Test due " + uk(d.date)}</small>` : ""}${extra}</div></a>`;
}
function vKit(){
  const list = items().filter(kitMatch), k = S.kit;
  const fname = {due:"Tests due or overdue", out:"Checked out", rig:"In the rig", store:"In store", fault:"Faulty", missing:"Missing", retired:"Retired"};
  const cats = ["ALL", ...Object.keys(CATS).filter(c => items().some(i => i.cat === c))];
  const canAudit = k.loc && !k.loc.startsWith("Out:");
  return `
  <div class="search"><input id="q" type="search" placeholder="Search ${items().length} items, tags, serials…" value="${esc(k.q)}" autocomplete="off" aria-label="Search kit" enterkeyhint="search">
  <div class="chips">${cats.map(c => `<button class="chip ${k.cat === c ? "on" : ""}" data-cat="${c}">${c === "ALL" ? "All" : CATS[c][0]}</button>`).join("")}</div></div>
  ${k.loc || k.f ? `<div class="alert" style="margin:8px 0"><div><b>${esc(k.loc || fname[k.f])}</b><small>${list.length} item${list.length === 1 ? "" : "s"}</small></div><span style="margin-left:auto;display:flex;gap:8px">${canAudit ? `<button class="btn pri" id="auditGo">Audit</button>` : ""}<button class="btn" id="clrF">Clear</button></span></div>` : ""}
  <div class="sec" style="margin-top:12px"><h2>${list.length} item${list.length === 1 ? "" : "s"}</h2><button id="addItem">+ Add item</button></div>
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
  return `<dt>${label}</dt><dd><b style="color:${COMPC[d.state]}">${d.never ? "Never tested" : d.state === "over" ? "Overdue" : d.state === "soon" ? "Due soon" : "In date"}</b>${d.never ? "" : ` · last ${uk(last)}, next ${uk(d.date)}`}</dd>`;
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
    <div class="tagrow">${ico(i)}${pill(i.status)}<span>${esc(CATS[i.cat]?.[0] || i.cat)}</span></div>
    <div class="id idbig">${esc(i.id)}</div>
    <h1>${esc(i.name)}</h1>
    <div class="meta">${esc([i.make, i.model].filter(Boolean).join(" "))}${i.serial ? ` · S/N ${esc(i.serial)}` : ""}</div>
    <div class="stat"><div><small>Now</small><b>${esc(i.status === "out" ? i.holder : i.loc)}</b></div><div><small>Home</small><b>${esc(i.home || "—")}</b></div><div><small>Last touched</small><b>${ago(i.updatedAt || h[0]?.time)}</b></div></div>
  </section>
  ${i.faultText ? `<div class="faultbox"><b style="color:var(--bad)">Fault reported ${ago(i.faultAt)}${i.faultBy ? " by " + esc(i.faultBy) : ""}</b><div>${esc(i.faultText)}</div>${photo}</div>` : ""}
  <div class="acts">
    ${i.status === "out" ? actBtn("in", "Check in") : actBtn("out", "Check out")}
    ${actBtn("move", "Move")}
    ${i.faultText ? actBtn("fix", "Mark fixed") : actBtn("fault", "Report fault")}
    ${+i.patEvery ? actBtn("pat", "PAT passed") : ""}
    ${+i.lolerEvery ? actBtn("loler", "LOLER passed") : ""}
    ${i.status === "missing" ? actBtn("found", "Found it", "move") : ""}
    ${actBtn("edit", "Edit")}
    ${actBtn("print", "Print tag")}
    ${actBtn("barcode", i.barcode ? "Barcode linked" : "Link barcode", "link")}
  </div>
  <div class="grid2">
    <div class="card"><h2>Details</h2><dl class="kv">
      ${compRow("PAT", pat(i), i.patLast)}${compRow("LOLER", loler(i), i.lolerLast)}
      ${i.barcode ? `<dt>Barcode</dt><dd>${esc(i.barcode)}</dd>` : ""}
      <dt>Value</dt><dd>${+i.value ? "£" + Number(i.value).toLocaleString("en-GB") : "—"}</dd>
      <dt>Notes</dt><dd>${esc(i.notes || "—")}</dd></dl>
      <div class="qrmini"><div class="q">${qrSvg(tagUrl(i.id))}</div><small style="color:var(--mute)">This item's tag. Any phone camera pointed at it lands on this page.</small></div>
    </div>
    <div class="card"><h2>History</h2><ul class="feed">${h.slice(0, 60).map(l => `<li><span class="ico" style="background:${ACT_COL[l.action] || "#64748b"}">${esc((l.action || "").slice(0,3).toUpperCase())}</span><div><b>${esc(l.detail)}</b><small>${esc(l.by)} · ${ukT(l.time)}</small></div></li>`).join("") || "<li>No history yet.</li>"}</ul></div>
  </div>`;
}
async function loadHist(id){
  if (loadHist.busy?.[id]) return; (loadHist.busy ||= {})[id] = 1;
  try { S.hist[id] = await api.hist(id); if (route() === id && !sheetOpen()) render(); } catch(e){} finally { delete loadHist.busy[id]; }
}

function vShows(){
  const list = Object.values(S.shows).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  return `<div class="sec"><h2>Shows & pull lists</h2><button id="newShow">+ New show</button></div>
  ${list.map(sh => { const n = sh.items.length || 1, o = Object.keys(sh.out || {}).length, b = Object.keys(sh.back || {}).length;
    return `<a class="show" href="#show-${esc(sh.id)}"><h3>${esc(sh.name)}</h3><small style="color:var(--mute)">${esc([sh.company, sh.dates, sh.items.length + " items"].filter(Boolean).join(" · "))}</small>
    <div class="prog"><span>Loaded</span><div class="bar"><span style="width:${o/n*100}%;background:var(--acc)"></span></div><b>${o}/${sh.items.length}</b><span>Back</span><div class="bar"><span style="width:${b/n*100}%;background:var(--ok)"></span></div><b>${b}/${sh.items.length}</b></div></a>`; }).join("") || `<div class="card">No shows yet. Create one to build a pull list.</div>`}`;
}
function vShow(id){
  const sh = S.shows[id]; if (!sh) return `<div class="card" style="margin-top:20px">Show not found.</div>`;
  const mode = S.ctx?.type === "show" && S.ctx.id === id ? S.ctx.key : null;
  const rows = sh.items.map(x => S.items[x] || {id:x, name:"Unknown tag", cat:"", status:"missing", loc:"?"});
  const notBack = rows.filter(r => sh.out?.[r.id] && !sh.back?.[r.id]);
  const nOut = Object.keys(sh.out || {}).length, nBack = Object.keys(sh.back || {}).length;
  return `
  ${mode ? `<div class="modebar"><div><b>${mode === "out" ? "Loading out" : "Get-out: checking back in"}</b><small>${mode === "out" ? nOut : nBack}/${sh.items.length} · tap or scan</small></div><span class="sp"><button class="btn" data-scanctx>Scan</button><button class="btn ghost" id="endMode">Done</button></span></div>` : ""}
  <section class="ihead"><h1 style="font-size:clamp(28px,7vw,44px);margin:0">${esc(sh.name)}</h1><div class="meta">${esc([sh.company, sh.dates].filter(Boolean).join(" · "))}</div>
  <div class="stat"><div><small>On list</small><b>${sh.items.length}</b></div><div><small>Loaded</small><b>${nOut}</b></div><div><small>Back</small><b>${nBack}</b></div></div></section>
  ${!mode ? `<div class="acts"><button class="act" data-mode="out"><svg viewBox="0 0 24 24">${IC.out}</svg>Load out</button><button class="act" data-mode="back"><svg viewBox="0 0 24 24">${IC.in}</svg>Get-out</button><button class="act" id="addToShow"><svg viewBox="0 0 24 24">${IC.plus}</svg>Add kit</button></div>` : ""}
  ${notBack.length && nBack ? `<div class="faultbox" style="margin-top:0"><b style="color:var(--bad)">${notBack.length} still not back</b><div>${esc(notBack.map(m => m.id + " " + m.name).join(", "))}</div></div>` : ""}
  <div class="list" style="margin-top:12px">${rows.map(r => {
    const on = mode === "back" ? !!sh.back?.[r.id] : !!sh.out?.[r.id];
    return mode ? `<button class="it" data-tickshow="${esc(r.id)}">${ico(r)}<div><b>${esc(r.name)}</b><small><span class="id">${esc(r.id)}</span> · ${esc(r.loc)}</small></div><span class="st"><span class="tick ${on ? "on" : ""}">${on ? "✓" : ""}</span></span></button>`
      : itemRow(r, sh.back?.[r.id] ? `<br><small style="color:var(--ok);font-weight:700">Back</small>` : sh.out?.[r.id] ? `<br><small style="color:var(--acc);font-weight:700">Loaded</small>` : "");
  }).join("") || `<p style="color:var(--mute)">No kit on this list yet. Tap Add kit, or start Load out and scan things as they go in the van.</p>`}</div>`;
}

function vFaults(){
  const f = items().filter(i => i.faultText || i.status === "fault").sort((a, b) => (b.faultAt || "").localeCompare(a.faultAt || ""));
  const m = items().filter(i => i.status === "missing");
  return `<div class="sec"><h2>${f.length} open fault${f.length === 1 ? "" : "s"}</h2></div>
  <div class="list">${f.map(i => `<a class="it" href="#${esc(i.id)}">${ico(i)}<div><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span> · ${esc(i.faultText || "")}</small></div><div class="st"><small>${ago(i.faultAt)}</small><br><small>${esc(i.faultBy || "")}</small></div></a>`).join("") || `<div class="card"><b>No open faults.</b> Everything's working.</div>`}</div>
  ${m.length ? `<div class="sec"><h2>${m.length} missing</h2></div><div class="list">${m.map(i => itemRow(i)).join("")}</div>` : ""}`;
}

function vAudit(){
  const a = S.ctx, exp = active().filter(i => i.loc === a.loc && i.status !== "out");
  const found = exp.filter(i => a.found[i.id]).length, strays = Object.keys(a.stray);
  return `<div class="modebar"><div><b>Auditing ${esc(a.loc)}</b><small>${found}/${exp.length} found${strays.length ? ` · ${strays.length} from elsewhere` : ""}</small></div><span class="sp"><button class="btn" data-scanctx>Scan</button></span></div>
  <div class="bar" style="height:10px;margin:14px 0"><span style="width:${exp.length ? found/exp.length*100 : 0}%;background:var(--ok)"></span></div>
  <div class="list">${exp.map(i => `<button class="it" data-tickaudit="${esc(i.id)}">${ico(i)}<div><b>${esc(i.name)}</b><small><span class="id">${esc(i.id)}</span></small></div><span class="st"><span class="tick ${a.found[i.id] ? "on" : ""}">${a.found[i.id] ? "✓" : ""}</span></span></button>`).join("")}
  ${strays.map(id => S.items[id] ? `<div class="it">${ico(S.items[id])}<div><b>${esc(S.items[id].name)}</b><small>Found here, logged at ${esc(S.items[id].loc)}</small></div><span class="st">${pill("missing").replace("Missing", "Stray")}</span></div>` : "").join("")}</div>
  <div class="stack" style="margin:18px 0"><button class="btn pri full" id="auditEnd">Finish audit</button><button class="btn full" id="auditCancel">Cancel</button></div>`;
}

function vLabels(){
  const pick = S.labelCat;
  const list = S.labelIds ? S.labelIds.map(id => S.items[id]).filter(Boolean) : active().filter(i => pick === "ALL" || i.cat === pick);
  const cats = ["ALL", ...Object.keys(CATS).filter(c => items().some(i => i.cat === c))];
  return `<div class="noprint"><div class="sec"><h2>Print tags</h2></div>
  <div class="chips">${[["l21","Large · 21 per sheet"],["l65","Small · 65 per sheet"]].map(([k, l]) => `<button class="chip ${S.labelSize === k ? "on" : ""}" data-lsize="${k}">${l}</button>`).join("")}</div>
  ${S.labelIds ? `<p>${list.length} selected tag${list.length === 1 ? "" : "s"}. <button class="chip" id="lblAll">Show all</button></p>` : `<div class="chips">${cats.map(c => `<button class="chip ${pick === c ? "on" : ""}" data-lcat="${c}">${c === "ALL" ? "All" : CATS[c][0]}</button>`).join("")}</div>`}
  <p class="note">Large: Avery L7160 (63.5 × 38.1 mm). Small: L7651 (38.1 × 21.2 mm), for radio mic packs and small kit. Use polyester labels on anything that gets hot. Print at 100% scale, no fit-to-page.</p>
  <button class="btn pri" id="printBtn" style="margin-top:8px">Print ${list.length} tag${list.length === 1 ? "" : "s"}</button></div>
  <div class="sheetwrap"><div class="labels ${S.labelSize}">${list.map(i => `<div class="lab"><div class="q">${qrSvg(tagUrl(i.id))}</div><div><div class="id">${esc(i.id)}</div><small>${esc(i.name)}</small><em>${esc((CFG.VENUE || "").toUpperCase())} · SCAN ME</em></div></div>`).join("")}</div></div>`;
}

function vMe(){
  const signed = !!S.me && (DEMO || tokenOk());
  return `<div class="sec"><h2>You</h2></div>
  <div class="card">${S.me ? `<div class="who">${S.me.picture ? `<img src="${esc(S.me.picture)}" alt="">` : `<span class="av">${esc((S.me.name || "?")[0])}</span>`}<div><b>${esc(S.me.name)}</b><br><small style="color:var(--mute)">${esc(S.me.email)}${S.me.admin ? " · admin" : ""}${signed ? "" : " · session expired"}</small></div></div>
    <div class="stack" style="margin-top:14px">${signed ? "" : `<button class="btn pri full" id="doSignIn">Sign in again</button>`}<button class="btn full" id="signOut">Sign out</button></div>`
    : `<p style="margin-top:0">You can scan and look at anything. Sign in with your NK Google account to make changes.</p><button class="btn pri full" id="doSignIn">Sign in</button>`}</div>
  <div class="sec"><h2>Put it on your home screen</h2></div>
  <div class="card"><b>iPhone:</b> open this page in Safari, tap Share, then <b>Add to Home Screen</b>.<br><b>Android:</b> Chrome menu ⋮, then <b>Install app</b>.<p class="note">It opens full screen like a normal app and works with no signal. Changes send when you're back in range.</p></div>
  <div class="sec"><h2>System</h2></div>
  <div class="card"><dl class="kv">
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
async function sheetMove(i){
  if (!await needAuth()) return;
  openSheet(`<h3>Move ${esc(i.id)}</h3><p class="sub">${esc(i.name)}</p><label class="fld"><span>Now at</span><select id="mLoc">${locOpts(i.loc)}</select></label><label class="fld"><span>Or a new location</span><input id="mNew" placeholder="e.g. Dressing room 2"></label>
  <label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="mHome" style="width:24px;height:24px;min-height:0"><span style="margin:0;font-size:15px">Make this its home</span></label>
  <button class="btn pri full" id="mGo">Move</button>`, b => b.querySelector("#mGo").onclick = () => {
    const l = b.querySelector("#mNew").value.trim() || b.querySelector("#mLoc").value;
    const set = {loc:l}; if (b.querySelector("#mHome").checked) set.home = l;
    if (["store","rig","missing"].includes(i.status)) set.status = statusForLoc(l);
    update(i.id, set, "move", "Moved to " + l); closeSheet(); toast("Moved to " + l);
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
    <div class="row2"><label class="fld"><span>Category</span><select id="eCat" ${isNew ? "" : "disabled"}>${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${k === it.cat ? "selected" : ""}>${v[0]}</option>`).join("")}</select></label>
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
  const rows = q => active().filter(i => !q || [i.id, i.name, i.model, CATS[i.cat]?.[0]].join(" ").toLowerCase().includes(q)).slice(0, 200).map(i => `<button class="it" data-pick="${esc(i.id)}">${ico(i)}<div><b>${esc(i.name)}</b><small class="id">${esc(i.id)}</small></div><span class="st"><span class="tick ${sel.has(i.id) ? "on" : ""}">${sel.has(i.id) ? "✓" : ""}</span></span></button>`).join("");
  openSheet(`<h3>Add kit to ${esc(sh.name)}</h3><div class="search" style="position:static;padding-top:0"><input id="pq" type="search" placeholder="Search kit" aria-label="Search kit"></div><div class="list" id="plist">${rows("")}</div><button class="btn pri full" id="pDone" style="margin-top:12px;position:sticky;bottom:0">Done</button>`, b => {
    b.querySelector("#pq").oninput = e => b.querySelector("#plist").innerHTML = rows(e.target.value.toLowerCase());
    b.querySelector("#plist").onclick = e => { const p = e.target.closest("[data-pick]"); if (!p) return; const id = p.dataset.pick; sel.has(id) ? sel.delete(id) : sel.add(id); const t = p.querySelector(".tick"); t.classList.toggle("on", sel.has(id)); t.textContent = sel.has(id) ? "✓" : ""; };
    b.querySelector("#pDone").onclick = () => { queueOp({a:"show", show:{id:sh.id, items:[...sel]}}); closeSheet(); };
  });
}
function sheetUnknown(code){
  openSheet(`<h3>Unknown code</h3><p class="sub">That isn't on any item yet:</p><div class="card id" style="font-size:20px;word-break:break-all">${esc(code)}</div>
    <div class="stack" style="margin-top:14px"><button class="btn pri full" id="uNew">Add a new item with this code</button><button class="btn full" id="uLink">Link it to an existing item</button><button class="btn full" id="uScan">Scan something else</button></div>`, b => {
    const isTag = /^FT-/i.test(code);
    b.querySelector("#uNew").onclick = () => { closeSheet(); setTimeout(() => sheetEdit(null, true, isTag ? {id:code.toUpperCase()} : {barcode:code}), 280); };
    b.querySelector("#uLink").onclick = () => sheetLink(code);
    b.querySelector("#uScan").onclick = () => { closeSheet(); openScanner(); };
  });
}
async function sheetLink(code){
  if (!await needAuth()) return;
  const rows = q => active().filter(i => !q || [i.id, i.name, i.model, i.serial].join(" ").toLowerCase().includes(q)).slice(0, 80).map(i => `<button class="it" data-link="${esc(i.id)}">${ico(i)}<div><b>${esc(i.name)}</b><small class="id">${esc(i.id)}</small></div></button>`).join("");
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
  if (scanCtx.type === "audit") return "Audit · " + scanCtx.loc;
  if (scanCtx.type === "show"){ const sh = S.shows[scanCtx.id]; return (scanCtx.key === "out" ? "Load out · " : "Get-out · ") + (sh?.name || ""); }
  return "Scan a tag";
}
function scanCounter(){
  if (scanCtx?.type === "show"){ const sh = S.shows[scanCtx.id]; const n = Object.keys(sh?.[scanCtx.key] || {}).length; return `${n}/${sh?.items.length || 0} ${scanCtx.key === "out" ? "loaded" : "back"}`; }
  if (scanCtx?.type === "audit"){ const exp = active().filter(i => i.loc === scanCtx.loc && i.status !== "out"); return `${exp.filter(i => scanCtx.found[i.id]).length}/${exp.length} found`; }
  return "";
}
async function onDecoded(text){
  const now = Date.now();
  if (scanBusy || (text === lastCode && now - lastAt < 2500)) return;
  lastCode = text; lastAt = now;
  const r = resolve(text);
  if (scanCtx?.type === "pickBarcode"){ beep(); flash(); const cb = scanCtx.cb; closeScanner(); cb(text); return; }
  if (!scanCtx){
    scanBusy = true; beep(!!r.id); flash(r.id ? "" : "warn");
    closeScanner();
    if (r.id && S.items[r.id]){ location.hash = r.id; if (r.via) toast(`Matched by ${r.via}`); }
    else if (r.id) location.hash = r.id;
    else sheetUnknown(r.code);
    scanBusy = false; return;
  }
  // rapid modes: stay open
  if (!r.id || !S.items[r.id]){ beep(false); flash("bad"); scanCard("bad", "Not in the database", text + " · add it from the Kit tab"); return; }
  const it = S.items[r.id];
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
  if (ctx?.type === "show" || ctx?.type === "audit") if (!await needAuth()) return;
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
  const wasCtx = scanCtx; scanCtx = scanCtx?.type === "pickBarcode" ? null : scanCtx;
  if (wasCtx && wasCtx.type !== "pickBarcode") render();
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
    m.oninput = () => { const q = m.value.trim().toUpperCase(); sg.innerHTML = q ? items().filter(i => i.id.includes(q) || i.id.endsWith("-" + q.padStart(4, "0")) || i.name.toUpperCase().includes(q) || (i.serial || "").toUpperCase().includes(q)).slice(0, 8).map(i => `<button class="it" data-hit="${esc(i.id)}">${ico(i)}<div><b class="id">${esc(i.id)}</b><small>${esc(i.name)}</small></div></button>`).join("") : ""; };
    const go = id => { closeSheet(); if (ctx){ scanCtx = ctx; onDecoded(id); scanCtx = ctx.type === "pickBarcode" ? null : ctx; render(); } else location.hash = id; };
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
  if (t.dataset.filter){ S.kit = {cat:"ALL", loc:"", f:t.dataset.filter, q:""}; if (route() === "kit") render(); return; }
  if (t.dataset.loc){ S.kit = {cat:"ALL", loc:t.dataset.loc, f:"", q:""}; location.hash = "kit"; return; }
  if (t.dataset.cat){ S.kit.cat = t.dataset.cat; return render(); }
  if (t.dataset.lcat){ S.labelCat = t.dataset.lcat; return render(); }
  if (t.dataset.lsize){ S.labelSize = t.dataset.lsize; return render(); }
  switch (t.id){
    case "clrF": S.kit.loc = ""; S.kit.f = ""; return render();
    case "addItem": return sheetEdit(null, true);
    case "claimTag": return sheetEdit(null, true, {id:t.dataset.id});
    case "newShow": return sheetNewShow();
    case "printBtn": return window.print();
    case "lblAll": S.labelIds = null; return render();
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
    if (a === "print"){ S.labelIds = [i.id]; location.hash = "labels"; return; }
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
document.addEventListener("input", e => { if (e.target.id === "q"){ S.kit.q = e.target.value; render(); } });
$("#sync").onclick = () => { flush(); refresh(); toast("Syncing…"); };

/* ---------------- boot ---------------- */
paintMe(); setSync();
const cached = ls.get("fk_cache", null);
if (cached && !DEMO){ ingest(cached); render(); }
refresh(true).then(() => flush());
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
window.FK = {S, resolve, onDecoded, openScanner, closeScanner};
})();
