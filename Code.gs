/**
 * FORUM KIT — back end
 * Google Sheet database + JSON API for the Forum Kit app.
 *
 * Bound to the "FORUM KIT DATABASE" spreadsheet.
 * Deploy: Deploy > New deployment > Web app
 *          Execute as: Me   ·   Who has access: Anyone
 * Reading is open (anyone who scans a tag can see the item).
 * Every change needs a Google sign-in from an @nktheatrearts.org.uk account,
 * verified here on the server.
 *
 * Script properties (Project settings > Script properties):
 *   CLIENT_ID   OAuth web client ID used by the app's "Sign in with Google"
 *   DOMAIN      nktheatrearts.org.uk
 *   ADMINS      comma-separated emails allowed to import / manage (owner is always admin)
 */

const SHEETS = {
  Items: ['id','name','cat','make','model','serial','barcode','loc','home','status','holder',
          'patLast','patEvery','lolerLast','lolerEvery','value','notes',
          'faultText','faultAt','faultBy','faultPhoto','updatedAt','updatedBy'],
  Log:   ['time','id','action','detail','by'],
  Shows: ['id','name','company','dates','items','out','back','updatedAt'],
  Users: ['email','name','firstSeen','lastSeen','actions']
};
const TZ = 'Europe/London';
const PHOTO_FOLDER = 'FORUM KIT PHOTOS';

/* ------------------------------------------------------------------ */
/* Set-up                                                              */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('FORUM KIT')
    .addItem('Set up / repair sheets', 'setup')
    .addItem('Show web app status', 'status_')
    .addToUi();
}

/** Creates the tabs, headers and formatting. Safe to run again. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const h = SHEETS[name];
    const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
    h.forEach((col, i) => { if (cur[i] !== col) sh.getRange(1, i + 1).setValue(col); });
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, h.length).setFontWeight('bold').setBackground('#13245a').setFontColor('#ffffff');
    if (sh.getMaxColumns() > h.length) sh.deleteColumns(h.length + 1, sh.getMaxColumns() - h.length);
    // store everything as plain text so IDs/dates never get auto-converted
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);

  const items = ss.getSheetByName('Items');
  const statusCol = SHEETS.Items.indexOf('status') + 1;
  const rng = items.getRange(2, statusCol, items.getMaxRows() - 1, 1);
  const cf = [['fault', '#ffd6d6'], ['missing', '#fff1c2'], ['out', '#e6dcff'], ['rig', '#dce9ff'], ['store', '#d7f5e8']]
    .map(([t, c]) => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(t).setBackground(c).setRanges([rng]).build());
  items.setConditionalFormatRules(cf);

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DOMAIN')) props.setProperty('DOMAIN', 'nktheatrearts.org.uk');
  if (!props.getProperty('ADMINS')) props.setProperty('ADMINS', '');
  photoFolder_();
  return 'ok';
}

function status_() {
  const p = PropertiesService.getScriptProperties().getProperties();
  SpreadsheetApp.getUi().alert('FORUM KIT\n\nDomain: ' + (p.DOMAIN || '—') +
    '\nClient ID set: ' + (p.CLIENT_ID ? 'yes' : 'NO') +
    '\nItems: ' + Math.max(0, sheet_('Items').getLastRow() - 1) +
    '\nOwner: ' + Session.getEffectiveUser().getEmail());
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

function doGet(e) {
  try {
    const a = (e.parameter.a || 'all');
    if (a === 'ping') return json_({ok: true, time: now_()});
    if (a === 'all') return json_(all_());
    if (a === 'hist') return json_({ok: true, log: hist_(String(e.parameter.id || ''))});
    return json_({ok: false, error: 'Unknown action'});
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  }
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); }
  catch (err) { return json_({ok: false, error: 'Bad request'}); }
  try {
    const user = auth_(body.token);
    if (!user) return json_({ok: false, auth: false, error: 'Sign in with your NK Google account'});
    if (body.a === 'whoami') { touchUser_(user, 0); return json_({ok: true, user: user}); }
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      if (body.a === 'batch') {
        const results = (body.ops || []).map(op => { try { return run_(op, user); } catch (err) { return {ok: false, error: String(err.message || err), op: op.qid}; } });
        touchUser_(user, results.length);
        return json_({ok: true, results: results});
      }
      const r = run_(body, user);
      touchUser_(user, 1);
      return json_(r);
    } finally { lock.releaseLock(); }
  } catch (err) {
    return json_({ok: false, error: String(err && err.message || err)});
  }
}

function run_(op, user) {
  switch (op.a) {
    case 'update':  return updateItem_(op, user);
    case 'show':    return saveShow_(op, user);
    case 'tick':    return tickShow_(op, user);
    case 'photo':   return savePhoto_(op, user);
    case 'import':  return importAll_(op, user);
    default: throw new Error('Unknown action ' + op.a);
  }
}

/* ------------------------------------------------------------------ */
/* Auth: verify the Google ID token from the app                       */
/* ------------------------------------------------------------------ */

function auth_(token) {
  if (!token) return null;
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)).slice(0, 40);
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), {muteHttpExceptions: true});
  if (res.getResponseCode() !== 200) return null;
  const t = JSON.parse(res.getContentText());
  const p = PropertiesService.getScriptProperties();
  const domain = (p.getProperty('DOMAIN') || '').toLowerCase();
  const email = String(t.email || '').toLowerCase();
  if (t.aud !== p.getProperty('CLIENT_ID')) return null;
  if (String(t.email_verified) !== 'true') return null;
  if (domain && !(t.hd === domain || email.endsWith('@' + domain))) return null;
  const owner = Session.getEffectiveUser().getEmail().toLowerCase();
  const admins = (p.getProperty('ADMINS') || '').toLowerCase().split(',').map(s => s.trim()).filter(String);
  const user = {email: email, name: t.name || email.split('@')[0], picture: t.picture || '', admin: email === owner || admins.indexOf(email) >= 0};
  const ttl = Math.max(60, Math.min(3000, Number(t.exp) - Math.floor(Date.now() / 1000) - 60));
  cache.put(key, JSON.stringify(user), ttl);
  return user;
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function sheet_(name) { return SpreadsheetApp.getActive().getSheetByName(name); }
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss"); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function rows_(name) {
  const sh = sheet_(name), h = SHEETS[name], n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, h.length).getDisplayValues().map(r => {
    const o = {}; h.forEach((k, i) => o[k] = r[i]); return o;
  }).filter(o => o[h[0]] !== '');
}

function findRow_(name, id) {
  const sh = sheet_(name), n = sh.getLastRow() - 1;
  if (n < 1) return -1;
  const ids = sh.getRange(2, 1, n, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return -1;
}

function writeRow_(name, rowIdx, obj) {
  const h = SHEETS[name], sh = sheet_(name);
  const vals = [h.map(k => obj[k] == null ? '' : String(obj[k]))];
  if (rowIdx > 0) sh.getRange(rowIdx, 1, 1, h.length).setValues(vals);
  else sh.getRange(sh.getLastRow() + 1, 1, 1, h.length).setValues(vals);
}

function log_(id, action, detail, by) {
  writeRow_('Log', -1, {time: now_(), id: id, action: action, detail: detail, by: by});
}

function showOut_(o) {
  return {id: o.id, name: o.name, company: o.company, dates: o.dates, updatedAt: o.updatedAt,
    items: o.items ? o.items.split(',').filter(String) : [],
    out: o.out ? JSON.parse(o.out) : {}, back: o.back ? JSON.parse(o.back) : {}};
}

function all_() {
  const log = rows_('Log');
  return {
    ok: true, time: now_(),
    items: rows_('Items'),
    shows: rows_('Shows').map(showOut_),
    log: log.slice(-400).reverse()
  };
}

function hist_(id) {
  return rows_('Log').filter(r => r.id === id).slice(-150).reverse();
}

const EDITABLE = SHEETS.Items.filter(k => ['id','updatedAt','updatedBy'].indexOf(k) < 0);

function updateItem_(op, user) {
  const id = String(op.id || '').toUpperCase().trim();
  if (!/^[A-Z0-9-]{3,40}$/.test(id)) throw new Error('Bad tag ID');
  const row = findRow_('Items', id);
  if (row < 0 && !op.create) throw new Error(id + ' is not in the database');
  if (row > 0 && op.create) throw new Error(id + ' already exists');
  const cur = row > 0 ? rows_at_(row) : {id: id};
  const set = op.set || {};
  Object.keys(set).forEach(k => { if (EDITABLE.indexOf(k) >= 0) cur[k] = set[k] == null ? '' : String(set[k]); });
  if (set.faultText && !cur.faultAt) cur.faultAt = now_();
  if ('faultText' in set && set.faultText) { cur.faultBy = user.name; cur.faultAt = set.faultAt || now_(); }
  cur.updatedAt = now_(); cur.updatedBy = user.name;
  writeRow_('Items', row, cur);
  if (op.log) log_(id, op.log.action || 'edit', op.log.detail || '', user.name);
  return {ok: true, item: cur, qid: op.qid};
}

function rows_at_(row) {
  const h = SHEETS.Items, r = sheet_('Items').getRange(row, 1, 1, h.length).getDisplayValues()[0];
  const o = {}; h.forEach((k, i) => o[k] = r[i]); return o;
}

function saveShow_(op, user) {
  const s = op.show || {};
  const id = String(s.id || '').trim();
  if (!/^[a-z0-9-]{2,60}$/.test(id)) throw new Error('Bad show ID');
  const row = findRow_('Shows', id);
  const cur = row > 0 ? showOut_(rowObj_('Shows', row)) : {id: id, items: [], out: {}, back: {}};
  ['name','company','dates'].forEach(k => { if (k in s) cur[k] = String(s[k] || ''); });
  if (Array.isArray(s.items)) cur.items = s.items.map(String);
  if (op.delete) { if (row > 0) sheet_('Shows').deleteRow(row); log_(id, 'show', 'Show deleted', user.name); return {ok: true, qid: op.qid}; }
  writeShow_(row, cur);
  if (row < 0) log_(id, 'show', 'Show created: ' + cur.name, user.name);
  return {ok: true, show: cur, qid: op.qid};
}

function tickShow_(op, user) {
  const row = findRow_('Shows', op.show);
  if (row < 0) throw new Error('Show not found');
  const cur = showOut_(rowObj_('Shows', row));
  const key = op.key === 'back' ? 'back' : 'out';
  if (op.on) { cur[key][op.item] = now_(); if (cur.items.indexOf(op.item) < 0) cur.items.push(op.item); }
  else delete cur[key][op.item];
  writeShow_(row, cur);
  return {ok: true, show: cur, qid: op.qid};
}

function rowObj_(name, row) {
  const h = SHEETS[name], r = sheet_(name).getRange(row, 1, 1, h.length).getDisplayValues()[0];
  const o = {}; h.forEach((k, i) => o[k] = r[i]); return o;
}

function writeShow_(row, s) {
  writeRow_('Shows', row, {id: s.id, name: s.name, company: s.company, dates: s.dates,
    items: s.items.join(','), out: JSON.stringify(s.out || {}), back: JSON.stringify(s.back || {}), updatedAt: now_()});
}

function photoFolder_() {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}

function savePhoto_(op, user) {
  const bytes = Utilities.base64Decode(String(op.data || '').replace(/^data:image\/\w+;base64,/, ''));
  if (bytes.length > 4 * 1024 * 1024) throw new Error('Photo too large');
  const name = (op.id || 'photo') + ' ' + now_().replace(/[:T]/g, '-') + '.jpg';
  const f = photoFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  f.setDescription('Uploaded by ' + user.name);
  return {ok: true, fileId: f.getId(), qid: op.qid};
}

function importAll_(op, user) {
  if (!user.admin) throw new Error('Only admins can import');
  const sh = sheet_('Items');
  if (sh.getLastRow() > 1 && !op.force) throw new Error('Items already exist');
  const items = op.items || [];
  if (items.length) {
    const h = SHEETS.Items;
    sh.getRange(2, 1, items.length, h.length).setValues(items.map(it => h.map(k => it[k] == null ? '' : String(it[k]))));
  }
  (op.shows || []).forEach(s => writeShow_(findRow_('Shows', s.id), s));
  log_('ALL', 'import', 'Imported ' + items.length + ' items', user.name);
  return {ok: true, count: items.length};
}

function touchUser_(user, n) {
  const row = findRow_('Users', user.email);
  const cur = row > 0 ? rowObj_('Users', row) : {email: user.email, firstSeen: now_(), actions: '0'};
  cur.name = user.name; cur.lastSeen = now_(); cur.actions = String((Number(cur.actions) || 0) + n);
  writeRow_('Users', row, cur);
}

/**
 * One-off: load the starter kit list from the live app's seed.json.
 * Run from the editor once the app is online and SITE_URL is set. Only runs on an empty Items tab.
 */
function importStarterData() {
  const site = PropertiesService.getScriptProperties().getProperty('SITE_URL');
  if (!site) throw new Error('Set SITE_URL in Script properties first');
  if (sheet_('Items').getLastRow() > 1) throw new Error('Items tab already has data');
  const j = JSON.parse(UrlFetchApp.fetch(site.replace(/\/?$/, '/') + 'seed.json').getContentText());
  const h = SHEETS.Items;
  sheet_('Items').getRange(2, 1, j.items.length, h.length).setValues(j.items.map(it => h.map(k => it[k] == null ? '' : String(it[k]))));
  (j.shows || []).forEach(s => writeShow_(findRow_('Shows', s.id), s));
  const L = SHEETS.Log, log = (j.log || []).slice().reverse();
  if (log.length) sheet_('Log').getRange(2, 1, log.length, L.length).setValues(log.map(r => L.map(k => r[k] == null ? '' : String(r[k]))));
  return j.items.length + ' items imported';
}
