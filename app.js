/* Organizer MO — un solo file JS, niente librerie.
   Dati: Firebase Realtime Database via REST, sotto u/<uid>/<collezione>/<id> (JSON come testo).
   Le regole del database permettono lettura e scrittura solo all'utente proprietario (vedi database.rules.json).
   Nel codice non c'è nessun dato personale: tutto arriva dal database dopo il login. */
'use strict';

/* ================= costanti ================= */
const AREAS = {
  famiglia: {n:'Famiglia', i:'🏠'},
  scuola:   {n:'Scuola', i:'🏫'},
  u16:      {n:'Nazionale U16', i:'🇨🇭'},
  scout:    {n:'Scout ASF', i:'🔭'},
  u15:      {n:'Partenariato Ticino U15', i:'⚽'},
  cas:      {n:'CAS Formatore digitale', i:'💻'},
  dfa:      {n:'DFA · Pratica professionale', i:'🎓'},
  altro:    {n:'Altro', i:'📌'},
};
const AREA_KEYS = Object.keys(AREAS);
const COLLS = ['events','deadlines','classes','students','tests','notes','judg','program','raduni','players','pnotes','dfalog','visits','links','meta','marks','lessons'];
const CLASSES = ['1D','2C','2D','2E','3F','3G','4A','4B','4D','4F'];
const PEOPLE = ['Valentina','Gloria','Giulia'];
const WD = ['lun','mar','mer','gio','ven','sab','dom'];
const WDL = ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
const NOTE_TYPES = ['Comportamento','Compiti non fatti','Materiale dimenticato','Positiva','Colloquio genitori','Consiglio di classe','Altro'];
const TEST_STATES = ['da preparare','preparata','svolta','corretta','restituita'];
const PERIODS = ['1° semestre','2° semestre'];
const CFGK = 'org.cfg', AUTHK = 'org.auth', DATAK = 'org.data', PENDK = 'org.pend', UIK = 'org.ui';

/* ================= utilità ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const diffD = (a, b) => Math.round((Date.UTC(...ymdParts(b)) - Date.UTC(...ymdParts(a))) / 864e5);   // b - a in giorni
function ymdParts(s){ const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; }
const mondayOf = s => { const d = parseD(s); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return ymd(d); };
const wdIdx = s => (parseD(s).getDay() + 6) % 7;
const fmtD = s => { if(!s) return ''; const d = parseD(s); return `${WD[wdIdx(s)]} ${d.getDate()} ${MESI[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`; };
const fmtShort = s => { const d = parseD(s); return d.getDate() + '.' + (d.getMonth() + 1) + '.'; };
const areaVar = a => `var(--${AREAS[a] ? a : 'altro'})`;
const tagA = a => `<span class="tag" style="--c:${areaVar(a)}">${esc((AREAS[a] || AREAS.altro).n)}</span>`;
const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.start || '').localeCompare(b.start || '');
const collator = new Intl.Collator('it', {sensitivity:'base'});
const stuSort = (a, b) => collator.compare(a.last || '', b.last || '') || collator.compare(a.first || '', b.first || '');
const stuName = s => s ? `${s.last || ''} ${s.first || ''}`.trim() : '?';
function toast(t){ const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); }
function relDays(s){
  const n = diffD(today(), s);
  if(n < 0) return `<span class="late">${-n === 1 ? 'ieri' : (-n) + ' giorni fa'}</span>`;
  if(n === 0) return `<span class="late">oggi</span>`;
  if(n === 1) return `<span class="soon">domani</span>`;
  if(n <= 7) return `<span class="soon">tra ${n} giorni</span>`;
  return `<span class="muted">tra ${n} giorni</span>`;
}

/* ================= stato ================= */
/* progetto Firebase «organizer-mo» (la apiKey di Firebase non è segreta: la protezione la fanno le regole del database) */
const CFG_DEFAULT = {apiKey:'AIzaSyABFG0IqCDTEK960SZwBVOEJpu5kwiLYRU', db:'https://organizer-mo-default-rtdb.europe-west1.firebasedatabase.app'};
let CFG = load(CFGK) || CFG_DEFAULT;
let AUTH = load(AUTHK) || {};
let D = load(DATAK) || {};
let PEND = load(PENDK) || {};
let UI = Object.assign({week:0, hide:[], cls:'1D', ctab:'allievi', period:PERIODS[0]}, load(UIK) || {});
COLLS.forEach(c => { if(!D[c] || typeof D[c] !== 'object') D[c] = {}; });
const all = c => Object.values(D[c] || {});
const saveUI = () => store(UIK, UI);
let saveT = null;
const saveLocal = () => { clearTimeout(saveT); saveT = setTimeout(() => { store(DATAK, D); store(PENDK, PEND); }, 200); };

function put(coll, obj){
  if(!obj.id) obj.id = uid();
  obj.upd = Date.now();
  D[coll][obj.id] = obj; PEND[coll + '/' + obj.id] = 1; RECENT[coll + '/' + obj.id] = Date.now();
  saveLocal(); queueFlush();
  return obj;
}
function del(coll, id){ delete D[coll][id]; PEND[coll + '/' + id] = 1; RECENT[coll + '/' + id] = Date.now(); saveLocal(); queueFlush(); }
/* un'altra scheda dell'app ha salvato: unisco le sue novità invece di sovrascriverle */
window.addEventListener('storage', e => {
  if(e.key !== DATAK || !e.newValue || !AUTH.uid) return;
  try{
    const o = JSON.parse(e.newValue), op = load(PENDK) || {};
    let ch = false;
    Object.entries(o).forEach(([c, m]) => { if(!D[c]) D[c] = {}; Object.entries(m || {}).forEach(([id, x]) => { const y = D[c][id]; if(!y || (x.upd || 0) > (y.upd || 0)){ D[c][id] = x; ch = true; } }); });
    Object.keys(op).forEach(k => PEND[k] = 1);
    if(ch && $('#modal').classList.contains('hidden')) render();
  }catch(err){}
});
/* ultime modifiche locali: una lettura dal cloud partita PRIMA di una modifica non deve cancellarla */
const RECENT = {};

/* ================= Firebase (REST, senza librerie) ================= */
const FB_ERR = {
  EMAIL_NOT_FOUND:'utente non trovato', INVALID_PASSWORD:'password sbagliata', INVALID_LOGIN_CREDENTIALS:'email o password sbagliate',
  USER_DISABLED:'utente disattivato', TOO_MANY_ATTEMPTS_TRY_LATER:'troppi tentativi, riprova più tardi', INVALID_EMAIL:'email non valida',
  API_KEY_INVALID:'apiKey non valida', TOKEN_EXPIRED:'accesso scaduto', INVALID_REFRESH_TOKEN:'accesso scaduto',
};
const fbErr = j => { const c = String((j && j.error && (j.error.message || j.error)) || 'errore').split(' ')[0]; return FB_ERR[c] || c; };
const dbURL = () => String(CFG.db || '').trim().replace(/\/+$/, '');
let SYNC = {state:'', busy:false, t:null};

async function token(){
  if(AUTH.id && Date.now() < AUTH.exp - 60000) return AUTH.id;
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(CFG.apiKey)}`, {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:'grant_type=refresh_token&refresh_token=' + encodeURIComponent(AUTH.refresh || '')});
  const j = await r.json().catch(() => ({}));
  if(!r.ok){ const e = new Error(fbErr(j)); e.auth = r.status === 400; throw e; }
  AUTH.id = j.id_token; AUTH.exp = Date.now() + (+j.expires_in || 3600) * 1000;
  if(j.refresh_token) AUTH.refresh = j.refresh_token;
  store(AUTHK, AUTH);
  return AUTH.id;
}
async function login(email, pass){
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(CFG.apiKey)}`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email, password:pass, returnSecureToken:true})});
  const j = await r.json().catch(() => ({}));
  if(!r.ok) throw new Error(fbErr(j));
  const prev = AUTH.uid || load('org.prevUid');
  if(prev && prev !== j.localId) wipeLocal();
  localStorage.removeItem('org.prevUid');
  AUTH = {uid:j.localId, email:j.email, refresh:j.refreshToken, id:j.idToken, exp:Date.now() + (+j.expiresIn || 3600) * 1000};
  store(AUTHK, AUTH);
}
function wipeLocal(){ D = {}; COLLS.forEach(c => D[c] = {}); PEND = {}; localStorage.removeItem(DATAK); localStorage.removeItem(PENDK); }
function logout(){ AUTH = {}; localStorage.removeItem(AUTHK); localStorage.removeItem('org.prevUid'); wipeLocal(); boot(); }
/* accesso scaduto: si chiede di nuovo la password ma si tengono i dati locali e le modifiche non ancora inviate */
function reauth(){ store('org.prevUid', AUTH.uid); AUTH = {}; localStorage.removeItem(AUTHK); toast('Accesso scaduto: rientra'); boot(); }
function setSync(s){ SYNC.state = s; const e = $('#sync'); if(e) e.innerHTML = syncText(); }
function syncText(){
  const n = Object.keys(PEND).length;
  if(SYNC.state === 'denied') return '<span class="late">● accesso negato dal database: controlla le regole</span>';
  if(SYNC.state === 'offline') return `<span class="soon">● senza rete</span>${n ? ` · ${n} modifiche in attesa` : ''}`;
  if(n) return `<span class="soon">● salvataggio…</span>`;
  if(SYNC.state === 'ok') return '<span style="color:var(--ok)">● salvato nel cloud</span>';
  return '● collegamento…';
}
async function api(method, path, body){
  const t = await token();
  const r = await fetch(`${dbURL()}/u/${AUTH.uid}${path}.json?auth=${encodeURIComponent(t)}`, {method, headers:{'Content-Type':'application/json'}, body:body === undefined ? undefined : JSON.stringify(body)});
  if(r.status === 401 || r.status === 403){ const e = new Error('denied'); e.denied = true; throw e; }
  if(!r.ok) throw new Error('server ' + r.status);
  return r.json();
}
async function pull(){
  const t0 = Date.now();
  try{
    const j = await api('GET', '') || {};
    const nd = {}; COLLS.forEach(c => nd[c] = {});
    Object.entries(j).forEach(([c, m]) => { if(!nd[c]) nd[c] = {}; Object.entries(m || {}).forEach(([id, v]) => { try{ nd[c][id] = typeof v === 'string' ? JSON.parse(v) : v; }catch(e){} }); });
    const keep = new Set([...Object.keys(PEND), ...Object.keys(RECENT).filter(k => RECENT[k] >= t0 - 2000)]);
    keep.forEach(k => { const [c, id] = k.split('/'); if(!nd[c]) nd[c] = {}; if(D[c] && D[c][id]) nd[c][id] = D[c][id]; else delete nd[c][id]; });   // le modifiche locali non ancora inviate (o fatte mentre leggevo) vincono
    D = nd; saveLocal(); setSync('ok');
    return true;
  }catch(e){
    if(e.denied) setSync('denied'); else if(e.auth) reauth(); else setSync('offline');
    return false;
  }
}
function queueFlush(){ setSync(SYNC.state); clearTimeout(SYNC.t); SYNC.t = setTimeout(flush, 150); }
async function flush(){
  if(SYNC.busy || !AUTH.uid) return;
  const keys = Object.keys(PEND); if(!keys.length){ setSync('ok'); return; }
  SYNC.busy = true;
  const body = {}, sent = {};
  keys.forEach(k => { const [c, id] = k.split('/'); const v = D[c] && D[c][id] ? JSON.stringify(D[c][id]) : null; body[k] = v; sent[k] = v; });
  try{
    await api('PATCH', '', body);
    keys.forEach(k => { const [c, id] = k.split('/'); const v = D[c] && D[c][id] ? JSON.stringify(D[c][id]) : null; if(v === sent[k]) delete PEND[k]; });
    saveLocal(); SYNC.err = ''; setSync('ok');
  }catch(e){
    if(e.auth){ SYNC.busy = false; reauth(); return; }
    SYNC.err = e.message;
    if(e.denied) setSync('denied'); else setSync('offline');
    clearTimeout(SYNC.t); SYNC.t = setTimeout(flush, 15000);
  }finally{ SYNC.busy = false; if(Object.keys(PEND).length && SYNC.state === 'ok') queueFlush(); }
}
window.addEventListener('online', () => flush());
document.addEventListener('visibilitychange', async () => {
  if(!AUTH.uid) return;
  if(document.visibilityState === 'visible'){ await flush(); if(await pull()) render(); }
  else { clearTimeout(saveT); store(DATAK, D); store(PENDK, PEND); flush(); }   /* app chiusa o messa in background: invia subito */
});
window.addEventListener('pagehide', () => { if(AUTH.uid){ clearTimeout(saveT); store(DATAK, D); store(PENDK, PEND); flush(); } });

/* ================= dati iniziali ================= */
function seed(){
  const ev = (o) => put('events', Object.assign({recur:'', skip:[]}, o));
  ev({title:'Gloria · Hip-Hop', area:'famiglia', who:'Gloria', date:'2026-12-07', start:'17:00', end:'18:45', recur:'weekly'});
  ev({title:'Gloria · ASA Sport', area:'famiglia', who:'Gloria', date:'2026-12-10', start:'17:00', end:'18:00', recur:'weekly'});
  ev({title:'Giulia · ASA Sport', area:'famiglia', who:'Giulia', date:'2026-12-10', start:'16:00', end:'17:00', recur:'weekly'});
  ev({title:'Incontro online con Nikolas', area:'dfa', date:'2026-12-07', start:'17:00', end:'18:00', recur:'weekly', note:'Incontro settimanale DPP'});
  ev({title:'Scouting: partita da definire', area:'scout', date:'2026-12-12', recur:'weekly', note:'Scrivi qui la partita (categoria, squadre, luogo, ora). Salta i sabati della pausa invernale.'});
  const dl = (o) => put('deadlines', Object.assign({done:false, check:[]}, o));
  dl({title:'Modulo B «Spiegalo con un Tutorial»: prima consegna', area:'cas', date:'2027-01-07', note:'Lavoro di gruppo con Filippo e Cristina.'});
  dl({title:'Modulo A: consegna artefatto multimediale su Moodle', area:'cas', date:'2027-02-01',
      note:'Sintesi del percorso del modulo A. Consultazione 10-15 minuti (video/audio: tempo effettivo; testo ≈ 780 caratteri al minuto, spazi esclusi). Consegna due settimane prima del colloquio.',
      check:['Da dove sono partito (obiettivi, autovalutazione)?','In che misura le tecnologie possono influenzare il mio contesto formativo?','Quali modelli sono più pertinenti per il mio contesto?','Quali strumenti del modulo ritengo pertinenti e perché?','Quali artefatti ho sviluppato/implementato? Con quali risultati?','Dove vedo criticità e valori aggiunti di questi strumenti?','Bilancio del modulo A e piste di sviluppo per il modulo B','Verifica durata: 10-15 minuti di consultazione'].map(t => ({t, ok:false}))});
  dl({title:'Modulo A: colloquio orale (17, 18 o 25 febbraio)', area:'cas', date:'2027-02-17',
      note:'10-15 min di presentazione (scelte per l\'artefatto, strumenti, principi della didattica multimediale, punti forti e deboli) + 10-15 min di domande. Correggi la data quando conosci la tua.',
      check:['Argomentare le scelte e il valore aggiunto degli strumenti','Collegare ai principi della didattica multimediale','Analisi critica: punti forti e deboli'].map(t => ({t, ok:false}))});
  dl({title:'Concordare la data della 2ª visita sommativa di Nikolas', area:'dfa', date:'2027-01-31', note:'Da fissare entro l\'inizio del semestre primaverile (data qui indicativa: verificala). Alla visita partecipano DPP e docente di didattica disciplinare.'});
  dl({title:'Nikolas consegna il lavoro di documentazione (LDMPS) su iCorsi', area:'dfa', date:'2027-04-12', note:'Documento definitivo in PDF.'});
  dl({title:'Rapporto finale DPP su Nikolas', area:'dfa', date:'2027-04-26', note:'Lo redigi tu come DPP.'});
  dl({title:'Verificare la data del colloquio finale MPS', area:'dfa', date:'2027-05-31', note:'La commissione comunica la data entro maggio.'});
  CLASSES.forEach((n, i) => {
    const c = put('classes', {name:n, ord:i});
    for(let k = 1; k <= 4; k++) put('tests', {classId:c.id, n:k, title:'', date:'', state:TEST_STATES[0], grades:{}});
  });
  put('visits', {type:'formativa', date:'', done:true, report:true, note:''});
  put('visits', {type:'sommativa', date:'', done:true, report:true, note:'1ª visita sommativa'});
  put('visits', {type:'sommativa', date:'', done:false, report:false, note:'2ª visita sommativa: data da concordare'});
  const ln = (area, title, url) => put('links', {area, title, url});
  ln('famiglia', 'Google Calendar', 'https://calendar.google.com/calendar/');
  ln('u16', 'CoachingEleven', 'https://app.coachingeleven.ch/it/home');
  ln('scout', 'Scout Manager', 'https://mo-foot.github.io/scout-manager/scout-manager.html');
  ln('dfa', 'iCorsi', 'https://www.icorsi.ch/');
  ln('cas', 'Sito SUFFP', 'https://www.suffp.swiss/');
  put('meta', {id:'seed', v:1});
}

/* aggiunte successive ai dati iniziali: ognuna gira una sola volta (meta/seed2, …) */
function seedUpdates(){
  if(!D.meta.seed2){
    /* calendario CAS FD 2026-27 (giornate del giovedì pomeriggio, SUFFP Lugano) */
    const P = '🏠 Lugano', O = '🌐 online';
    [['2026-12-10','A.3: Digital Lab',P], ['2026-12-17','A.3: Creare sussidi digitali',P],
     ['2027-01-07','Seminario di progettazione',P], ['2027-01-14','B.1: Coinvolgere e monitorare',O], ['2027-01-21','B.1: Digital Lab',P], ['2027-01-28','B.1: Digital Lab',P],
     ['2027-02-04','B.1: Video interattivi',P],
     ['2027-03-04','B.2: IA e progettazione didattica',P], ['2027-03-11','B.2: IA e Literacy allievi',P], ['2027-03-18','B.4: Media education',P], ['2027-03-25','B.3: Dispositivi collaborativi',O],
     ['2027-04-08','B.4: Media education',P], ['2027-04-15','B.5: Gamification',O], ['2027-04-22','B.5: Digital Lab',P], ['2027-04-28','B.6: Artigianato digitale',P + ' (sul calendario è il 28, che è un mercoledì: verifica)'],
     ['2027-05-13','B.7: Processi riflessivi',P]]
      .forEach(([date, t, where]) => put('events', {title:'CAS · ' + t + (where ? ' · ' + where.split(' (')[0] : ''), area:'cas', date, recur:'', skip:[], note:(where.includes('Lugano') ? 'In presenza alla SUFFP di Lugano. ' : where ? 'Online. ' : '') + (where.includes('(') ? where.slice(where.indexOf('(') + 1, -1) + '. ' : '') + 'Pomeriggio: correggi l\'orario se serve.'}));
    const col = all('deadlines').find(x => /^Modulo A: colloquio orale/.test(x.title || ''));
    if(col){ col.title = 'Modulo A: colloquio orale certificativo (18, 20 o 25 febbraio)'; col.date = '2027-02-18'; col.note = (col.note || '') + '\nDate aggiornate dal calendario CAS (il PDF diceva 17/18/25). Correggi la data quando conosci la tua.'; put('deadlines', col); }
    put('deadlines', {title:'Modulo B: consegna certificazione', area:'cas', date:'2027-07-07', note:'Dal calendario CAS FD 2026-27.', done:false, check:[]});
    put('meta', {id:'seed2', v:1});
  }
}

/* ================= calendario: occorrenze ================= */
function occurs(e, d){
  if(!e.date) return false;
  if(e.skip && e.skip.includes(d)) return false;
  if(!e.recur) return d === e.date;
  const n = diffD(e.date, d);
  if(n < 0) return false;
  if(e.until && d > e.until) return false;
  return e.recur === 'weekly' ? n % 7 === 0 : e.recur === 'biweekly' ? n % 14 === 0 : false;
}
/* tutto ciò che cade in una data, da tutte le sezioni */
function itemsOn(d){
  const out = [];
  all('events').forEach(e => { if(occurs(e, d)) out.push({k:'ev', area:e.area, start:e.start, end:e.end, title:e.title, who:e.who, mo:e.mo, ref:e, d}); });
  all('deadlines').forEach(x => { if(x.date === d) out.push({k:'dl', area:x.area, start:x.time || '', title:x.title, done:x.done, ref:x}); });
  all('tests').forEach(t => { if(t.date === d){ const c = D.classes[t.classId]; out.push({k:'test', area:'scuola', title:`Verifica ${t.n} · ${c ? c.name : ''}${t.title ? ' · ' + t.title : ''}`, ref:t}); } });
  all('raduni').forEach(r => { if(r.from && d >= r.from && d <= (r.to || r.from)) out.push({k:'rad', area:'u16', title:'Raduno' + (r.title ? ': ' + r.title : ''), ref:r}); });
  all('visits').forEach(v => { if(v.date === d) out.push({k:'vis', area:'dfa', start:v.time, title:`Visita ${v.type} Nikolas`, ref:v}); });
  gcalOn(d).forEach(g => out.push(g));
  gtasksOn(d).forEach(g => out.push(g));
  out.sort((a, b) => (a.start ? 1 : 0) - (b.start ? 1 : 0) || (a.start || '').localeCompare(b.start || ''));
  /* sovrapposizioni: solo impegni tuoi (in famiglia solo se accompagni tu) */
  const mine = out.filter(x => x.start && x.end && (x.area !== 'famiglia' || x.mo));
  mine.forEach(a => mine.forEach(b => { if(a !== b && a.start < b.end && b.start < a.end){ a.clash = true; b.clash = true; } }));
  return out;
}
function openItem(x){
  if(x.k === 'ev') editEvent(x.ref, x.d);
  else if(x.k === 'dl') editDeadline(x.ref);
  else if(x.k === 'test'){ UI.cls = x.ref.classId; UI.ctab = 'verifiche'; saveUI(); go('scuola/' + x.ref.classId); }
  else if(x.k === 'rad') editRaduno(x.ref);
  else if(x.k === 'vis') editVisit(x.ref);
  else if(x.k === 'g') gcalShow(x);
  else if(x.k === 'gt') go('scadenze');
}

/* ================= navigazione ================= */
const ROUTES = [
  ['settimana', '📅', 'Settimana'], ['scadenze', '✓', 'Da fare'], null,
  ['famiglia'], ['scuola'], ['u16'], ['scout'], ['u15'], ['cas'], ['dfa'], null, ['impostazioni', '⚙︎', 'Impostazioni'],
];
function go(h){ location.hash = '#' + h; }
window.addEventListener('hashchange', () => { if(location.hash === '#nuovo') bootCapture(); else render(); });
function renderNav(){
  const cur = (location.hash.slice(1) || 'settimana').split('/')[0];
  $('#side').innerHTML = `<div class="brand">Organizer MO</div>` + ROUTES.map(r => {
    if(!r) return '<div class="sep"></div>';
    const [k, ic, n] = r; const a = AREAS[k];
    return `<a href="#${k}" class="${cur === k ? 'on' : ''}">${a ? `<span class="dot" style="--c:${areaVar(k)}"></span>` : `<span>${ic}</span>`}<span class="lbl">${esc(a ? a.n : n)}</span></a>`;
  }).join('') + `<div id="sync">${syncText()}</div>`;
}
function render(){
  if(!AUTH.uid){ boot(); return; }
  renderNav();
  const [r, a1] = (location.hash.slice(1) || 'settimana').split('/');
  const V = {settimana:vWeek, scadenze:vDeadlines, famiglia:vFamily, scuola:vSchool, u16:vU16, scout:vScout, u15:vU15, cas:vCas, dfa:vDfa, impostazioni:vSettings}[r] || vWeek;
  const y = window.scrollY;
  $('#main').innerHTML = V(a1);
  if(render.last === location.hash) window.scrollTo(0, y); else window.scrollTo(0, 0);
  render.last = location.hash;
  if(typeof markSlots === 'function') markSlots();
  const fl = $('.li.flash'); if(fl){ fl.scrollIntoView({block:'center', behavior:'smooth'}); clearTimeout(render.ft); render.ft = setTimeout(() => { FLASH = ''; }, 4000); }
}
/* clic delegati: data-act="nome" data-id="…" */
const ACT = {};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if(!t) return;
  const f = ACT[t.dataset.act]; if(f){ e.preventDefault(); f(t.dataset, t, e); }
});
document.addEventListener('change', e => {
  const t = e.target.closest('[data-chg]'); if(!t) return;
  const f = ACT[t.dataset.chg]; if(f) f(t.dataset, t, e);
});

/* ================= modale ================= */
function modal(html, onSave){
  $('#mbox').innerHTML = html; $('#modal').classList.remove('hidden');
  $('#mbox').classList.remove('wide');
  const f = $('#mbox form');
  if(f) f.onsubmit = ev => { ev.preventDefault(); const fd = Object.fromEntries(new FormData(f)); let r; try{ r = onSave(fd, f); }catch(e){ console.error(e); toast('Non salvato, errore: ' + e.message); return; } if(r !== false) closeModal(); };
  const first = $('#mbox input:not([type=hidden]), #mbox textarea'); if(first && window.innerWidth > 820) first.focus();
}
function closeModal(){ $('#modal').classList.add('hidden'); $('#mbox').classList.remove('wide'); $('#mbox').innerHTML = ''; render(); }
$('#modal').addEventListener('mousedown', e => { if(e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });
ACT.close = () => closeModal();
const areaSel = (v, only) => `<select name="area">${(only || AREA_KEYS).map(k => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(AREAS[k].i + ' ' + AREAS[k].n)}</option>`).join('')}</select>`;
const btns = (delAct, id) => `<div class="row" style="margin-top:6px">${delAct ? `<button type="button" class="btn bad" data-act="${delAct}" data-id="${id}">Elimina</button>` : ''}<span class="grow"></span><button type="button" class="btn" data-act="close">Annulla</button><button class="btn pri">Salva</button></div>`;

/* ---------- evento ---------- */
function editEvent(e, occ, preset){
  e = e || Object.assign({area:'altro', date:today(), recur:'', skip:[]}, preset || {});
  const isNew = !e.id;
  modal(`<form><h2 style="margin-top:0">${isNew ? 'Nuovo · impegno' : 'Impegno'}</h2>
    ${!isNew && e.recur && occ ? `<div class="card small" style="margin-bottom:10px">Si ripete ${e.recur === 'weekly' ? 'ogni settimana' : 'ogni 2 settimane'}. Stai guardando il ${fmtD(occ)}.
      <div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-act="skipOcc" data-id="${e.id}" data-d="${occ}">Salta solo questa data</button></div></div>` : ''}
    <label class="fld"><span>Titolo</span><input name="title" value="${esc(e.title)}" required></label>
    <div class="two"><label class="fld"><span>Ambito</span>${areaSel(e.area)}</label>
      <label class="fld"><span>${e.recur ? 'Prima data' : 'Data'}</span><input type="date" name="date" value="${esc(e.date)}" required></label></div>
    <div class="two"><label class="fld"><span>Dalle (vuoto = tutto il giorno)</span><input type="time" name="start" value="${esc(e.start)}"></label>
      <label class="fld"><span>Alle</span><input type="time" name="end" value="${esc(e.end)}"></label></div>
    <div class="two"><label class="fld"><span>Si ripete</span><select name="recur"><option value="">no</option><option value="weekly" ${e.recur === 'weekly' ? 'selected' : ''}>ogni settimana</option><option value="biweekly" ${e.recur === 'biweekly' ? 'selected' : ''}>ogni 2 settimane</option></select></label>
      <label class="fld"><span>Fino al (facoltativo)</span><input type="date" name="until" value="${esc(e.until)}"></label></div>
    <div class="two"><label class="fld"><span>Per chi (famiglia)</span><select name="who"><option value="">—</option>${['Tutti', ...PEOPLE].map(p => `<option ${e.who === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <label class="fld"><span>&nbsp;</span><label class="row small"><input type="checkbox" name="mo" ${e.mo ? 'checked' : ''}> ci devo essere io (accompagno/prendo)</label></label></div>
    <div class="two"><label class="fld"><span>Classe (facoltativa)</span><select name="classId" id="ev-cls"><option value="">—</option>${clsList().map(c => `<option value="${c.id}" ${c.id === e.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>Allievo/a (facoltativo)</span><select name="studentId" id="ev-stu">${stuOpts(e.classId, e.studentId)}</select></label></div>
    <label class="fld"><span>Note</span><textarea name="note">${esc(e.note)}</textarea></label>
    ${e.skip && e.skip.length ? `<p class="small muted">Date saltate: ${e.skip.sort().map(fmtShort).join(', ')} <button type="button" class="btn sm ghost" data-act="unskip" data-id="${e.id}">ripristina</button></p>` : ''}
    ${btns(isNew ? '' : 'delEvent', e.id)}</form>`, fd => {
    if(fd.end && fd.start && fd.end <= fd.start){ toast('L\'orario di fine è prima dell\'inizio'); return false; }
    Object.assign(e, {title:fd.title.trim(), area:fd.classId ? 'scuola' : fd.area, date:fd.date, start:fd.start, end:fd.end, recur:fd.recur, until:fd.until, who:fd.who, mo:!!fd.mo, classId:fd.classId || '', studentId:fd.studentId || '', note:fd.note});
    put('events', e); toast('Salvato');
  });
  const cs = $('#ev-cls'); if(cs) cs.onchange = () => { $('#ev-stu').innerHTML = stuOpts(cs.value, ''); };
}
ACT.delEvent = d => { if(confirm('Eliminare questo impegno' + (D.events[d.id].recur ? ' e tutte le ripetizioni' : '') + '?')){ del('events', d.id); closeModal(); } };
ACT.skipOcc = d => { const e = D.events[d.id]; e.skip = [...(e.skip || []), d.d]; put('events', e); closeModal(); toast('Data saltata'); };
ACT.unskip = d => { const e = D.events[d.id]; e.skip = []; put('events', e); closeModal(); };

/* ---------- scadenza ---------- */
function editDeadline(x, preset){
  x = x || Object.assign({area:'altro', date:'', done:false, check:[]}, preset || {});
  const isNew = !x.id;
  modal(`<form><h2 style="margin-top:0">${isNew ? 'Nuovo · da fare' : 'Da fare'}</h2>
    <label class="fld"><span>Cosa</span><input name="title" value="${esc(x.title)}" required></label>
    <div class="two"><label class="fld"><span>Ambito</span>${areaSel(x.area)}</label>
      <label class="fld"><span>Entro il (vuoto = senza data)</span><input type="date" name="date" value="${esc(x.date)}"></label></div>
    <div class="two"><label class="fld"><span>Classe (facoltativa)</span><select name="classId" id="dl-cls"><option value="">—</option>${clsList().map(c => `<option value="${c.id}" ${c.id === x.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>Allievo/a (facoltativo)</span><select name="studentId" id="dl-stu">${stuOpts(x.classId, x.studentId)}</select></label></div>
    <label class="fld"><span>Ora (facoltativa, per un appuntamento)</span><input type="time" name="time" value="${esc(x.time)}" style="width:auto"></label>
    <label class="fld"><span>Note</span><textarea name="note">${esc(x.note)}</textarea></label>
    <label class="fld"><span>Link (facoltativo)</span><input name="url" type="url" value="${esc(x.url)}" placeholder="https://…"></label>
    <label class="fld"><span>Sotto-passi (uno per riga; metti [x] davanti a quelli fatti)</span><textarea name="check" rows="5">${esc((x.check || []).map(c => (c.ok ? '[x] ' : '') + c.t).join('\n'))}</textarea></label>
    <label class="row small fld"><input type="checkbox" name="done" ${x.done ? 'checked' : ''}> Fatto</label>
    ${btns(isNew ? '' : 'delDeadline', x.id)}</form>`, fd => {
    const check = fd.check.split('\n').map(s => s.trim()).filter(Boolean).map(s => /^\[x\]/i.test(s) ? {t:s.replace(/^\[x\]\s*/i, ''), ok:true} : {t:s, ok:false});
    if(!!fd.done && !x.done) x.doneAt = today();
    Object.assign(x, {title:fd.title.trim(), area:fd.classId ? 'scuola' : fd.area, date:fd.date, time:fd.time || '', classId:fd.classId || '', studentId:fd.studentId || '', note:fd.note, url:fd.url, check, done:!!fd.done});
    put('deadlines', x); toast('Salvato');
  });
  const cs = $('#dl-cls'); if(cs) cs.onchange = () => { $('#dl-stu').innerHTML = stuOpts(cs.value, ''); };
}
const stuOpts = (cid, sid) => `<option value="">—</option>${cid ? stuOf(cid).map(s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(stuName(s))}</option>`).join('') : ''}`;
/* etichetta «3F · Cognome Nome» di un promemoria collegato */
function dlLink(x){
  const c = x.classId && D.classes[x.classId], s = x.studentId && D.students[x.studentId];
  if(!c && !s) return '';
  return ` <a href="#" class="tag" style="--c:var(--scuola);text-decoration:none" data-act="${s ? 'stu' : 'goCls'}" data-id="${s ? s.id : c.id}">${esc([c && c.name, s && stuName(s)].filter(Boolean).join(' · '))}</a>`;
}
ACT.goCls = d => go('scuola/' + d.id);
/* riconosce classe e allievo nel testo: «parlare con <Nome> 3F» → 3F · <Cognome Nome> */
function linkGuess(t){
  const n = ' ' + nrm(t).replace(/[^a-z0-9 ]/g, ' ') + ' ';
  const has = w => w && n.includes(' ' + nrm(w).replace(/[^a-z0-9 ]/g, ' ') + ' ');
  const m = String(t).match(/\b([1-4][a-zA-Z])\b/); const c = m ? clsByName(m[1]) : null;
  let S = [];
  const fn = s => String(s.first || '').split(' ')[0];
  if(c){ const L = stuOf(c.id); S = L.filter(s => has(s.last)); if(S.length !== 1){ const F = L.filter(s => has(fn(s)) && (!S.length || S.includes(s))); if(F.length) S = F; } }
  else S = all('students').filter(s => has(s.last) && has(fn(s)));
  const st = S.length === 1 ? S[0] : null;
  return {classId:c ? c.id : st ? st.classId : '', studentId:st ? st.id : ''};
}
ACT.delDeadline = d => { if(confirm('Eliminare questa scadenza?')){ del('deadlines', d.id); closeModal(); } };
ACT.dlDone = (d, t) => { const x = D.deadlines[d.id]; x.done = t.checked; x.doneAt = t.checked ? today() : ''; put('deadlines', x); render();
  const sb = $('#mbox [data-act="editStuB"]'); if(sb && !$('#modal').classList.contains('hidden')) ACT.stu({id:sb.dataset.id}); };
ACT.dlCheck = (d, t) => { const x = D.deadlines[d.id]; x.check[+d.i].ok = t.checked; if(x.check.every(c => c.ok) && !x.done && confirm('Tutti i sotto-passi sono fatti: segno la scadenza come fatta?')) x.done = true; put('deadlines', x); render(); };
ACT.editDl = d => editDeadline(D.deadlines[d.id]);

function evTodo(x){
  return `<div class="li ${FLASH === x.id ? 'flash' : ''}" style="border-left:4px solid ${areaVar(x.area)}">
    <span style="width:18px;text-align:center" title="Impegno con orario (è anche nella Settimana)">🕒</span>
    <div class="body"><div class="row"><span class="ttl grow" data-act="editEv" data-id="${x.id}" style="cursor:pointer">${esc(x.title)}</span><span class="when">${fmtD(x.date)} · ${relDays(x.date)}</span></div>
      <div class="row small">${tagA(x.area)}${dlLink(x)} <span class="muted">ore ${esc(x.start)}${x.end ? '–' + esc(x.end) : ''}${x.gcal ? ' · anche su Google' : ''}</span></div></div></div>`;
}
function dlItem(x){
  const nOk = (x.check || []).filter(c => c.ok).length, n = (x.check || []).length;
  return `<div class="li ${x.done ? 'done' : ''} ${FLASH === x.id ? 'flash' : ''}" style="border-left:4px solid ${areaVar(x.area)}">
    <input type="checkbox" data-chg="dlDone" data-id="${x.id}" ${x.done ? 'checked' : ''} title="Fatto">
    <div class="body"><div class="row"><span class="ttl grow" data-act="editDl" data-id="${x.id}" style="cursor:pointer">${esc(x.title)}</span>
      ${x.date ? `<span class="when">${fmtD(x.date)} · ${x.done ? '' : relDays(x.date)}</span>` : '<span class="when muted">senza data</span>'}</div>
      <div class="row small">${tagA(x.area)}${x.src === 'excel' ? ' <span class="muted" title="Arriva dalla lista «da fare» del tuo file Excel della scuola">da Excel</span>' : ''}${dlLink(x)}${x.time ? ` <span class="muted">ore ${esc(x.time)}</span>` : ''}${x.url ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">apri link ↗</a>` : ''}${n ? ` <span class="muted">${nOk}/${n} passi</span>` : ''}</div>
      ${x.note ? `<div class="small muted" style="margin-top:3px;white-space:pre-wrap">${esc(x.note)}</div>` : ''}
      ${n && !x.done ? `<ul class="check">${x.check.map((c, i) => `<li class="${c.ok ? 'ok' : ''}"><input type="checkbox" data-chg="dlCheck" data-id="${x.id}" data-i="${i}" ${c.ok ? 'checked' : ''}><span>${esc(c.t)}</span></li>`).join('')}</ul><div class="bar" style="--c:${areaVar(x.area)}"><i style="width:${Math.round(nOk / n * 100)}%"></i></div>` : ''}
    </div></div>`;
}
function dlBlock(area, opts = {}){
  const list = all('deadlines').filter(x => !area || x.area === area).sort(byDate);
  const open = list.filter(x => !x.done), done = list.filter(x => x.done);
  return `<div class="row"><h2 class="grow">${opts.title || 'Scadenze e cose da fare'}</h2><button class="btn sm" data-act="quick" data-area="${area || ''}">+ Nuovo</button></div>
    <div class="list">${open.map(dlItem).join('') || '<p class="muted">Niente in sospeso.</p>'}</div>
    ${done.length ? `<details style="margin-top:8px"><summary class="muted small">Fatte (${done.length})</summary><div class="list" style="margin-top:6px">${done.map(dlItem).join('')}</div></details>` : ''}`;
}
/* link utili per ambito */
function linksBar(area){
  const L = all('links').filter(l => l.area === area);
  return `<div class="links">${L.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title)} ↗</a>`).join('')}<button class="btn sm ghost" data-act="editLinks" data-area="${area}">✎ link</button></div>`;
}
ACT.editLinks = d => {
  const L = all('links').filter(l => l.area === d.area);
  modal(`<form><h2 style="margin-top:0">Link · ${esc(AREAS[d.area].n)}</h2>
    <p class="small muted">Uno per riga: <code>Nome | https://indirizzo</code></p>
    <textarea name="t" rows="6">${esc(L.map(l => l.title + ' | ' + l.url).join('\n'))}</textarea>${btns()}</form>`, fd => {
    L.forEach(l => del('links', l.id));
    fd.t.split('\n').map(s => s.trim()).filter(Boolean).forEach(s => { const [t, u] = s.includes('|') ? s.split('|').map(x => x.trim()) : [s, s]; if(u) put('links', {area:d.area, title:t, url:/^https?:/.test(u) ? u : 'https://' + u}); });
  });
};
function areaHead(k, sub){
  const a = AREAS[k];
  return `<div class="ahead"><span class="ic">${a.i}</span><div class="grow"><h1 style="color:${areaVar(k)}">${esc(a.n)}</h1>${sub ? `<div class="muted small">${sub}</div>` : ''}</div></div>${linksBar(k)}`;
}
function upcoming(area, days, filter){
  const out = [];
  for(let i = 0; i < days; i++){ const d = addD(today(), i); itemsOn(d).filter(x => x.area === area && x.k !== 'dl' && (!filter || filter(x))).forEach(x => out.push(Object.assign({d}, x))); }
  return out;
}
function upList(items, empty){
  if(!items.length) return `<p class="muted">${empty || 'Niente in programma.'}</p>`;
  return `<div class="list">${items.map((x, i) => `<div class="li" data-act="openUp" data-i="${i}" style="cursor:pointer;border-left:4px solid ${areaVar(x.area)}"><span class="when" style="width:105px">${fmtD(x.d)}</span><div class="body">${x.start ? `<span class="muted small">${x.start}${x.end ? '–' + x.end : ''}</span> ` : ''}${esc(x.title)}${x.ref && x.ref.note && x.k === 'ev' ? `<div class="small muted">${esc(x.ref.note)}</div>` : ''}</div></div>`).join('')}</div>`;
}
let UPCACHE = [];
ACT.openUp = d => openItem(UPCACHE[+d.i]);
const withUp = (items, empty) => { UPCACHE = items; return upList(items, empty); };

/* ================= vista: settimana ================= */
function vWeek(){
  syncAllTestTodos();
  const mon = addD(mondayOf(today()), UI.week * 7), sun = addD(mon, 6);
  gcalEnsure(mon, addD(mon, 7));
  gtasksEnsure();
  const hide = new Set(UI.hide || []);
  const days = [...Array(7)].map((_, i) => addD(mon, i));
  const t = today();
  const overdue = all('deadlines').filter(x => !x.done && x.date && x.date < t);
  const soon = all('deadlines').filter(x => !x.done && x.date && x.date >= t).sort(byDate).slice(0, 5);
  const flat = [];
  const html = days.map(d => {
    const its = itemsOn(d).filter(x => !hide.has(x.area));
    return `<div class="day ${d === t ? 'today' : ''} ${its.length ? '' : 'empty'}"><div class="dh"><span><b>${WD[wdIdx(d)]}</b> ${fmtShort(d)}</span><button class="add" data-act="quick" data-date="${d}" title="Aggiungi impegno">＋</button></div>
      ${its.map(x => { flat.push(x); return `<div class="it ${x.k === 'dl' ? 'dl' : ''} ${x.done ? 'done' : ''} ${x.clash ? 'clash' : ''}" style="--c:${areaVar(x.area)}" data-act="openW" data-i="${flat.length - 1}" title="${x.clash ? 'Si sovrappone a un altro impegno' : ''}">${x.start ? `<div class="t">${x.start}${x.end ? '–' + x.end : ''}${x.clash ? ' ⚠' : ''}</div>` : ''}${x.k === 'dl' ? '⚑ ' : ''}${esc(x.title)}${x.mo ? ' <span title="ci sei tu">🚗</span>' : ''}${x.k === 'g' ? ' <span class="muted" title="da Google Calendar">ᴳ</span>' : ''}</div>`; }).join('')}</div>`;
  }).join('');
  WCACHE = flat;
  const m1 = parseD(mon), m2 = parseD(sun);
  return `<div class="weekbar"><h1 class="grow">Settimana ${m1.getDate()} ${MESI[m1.getMonth()]} – ${m2.getDate()} ${MESI[m2.getMonth()]} ${m2.getFullYear()}</h1>
      <button class="btn" data-act="wk" data-d="-1">‹</button><button class="btn" data-act="wk" data-d="0">Oggi</button><button class="btn" data-act="wk" data-d="1">›</button>
      ${gcalBtn()}<button class="btn pri" data-act="quick">+ Nuovo</button></div>
    <div class="chips" style="margin-bottom:10px">${AREA_KEYS.map(k => `<span class="chip ${hide.has(k) ? 'off' : ''}" data-act="hideA" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    ${overdue.length ? `<div class="card" style="border-color:var(--bad);margin-bottom:10px"><b class="late">In ritardo:</b> ${overdue.map(x => `<a href="#" data-act="editDl" data-id="${x.id}">${esc(x.title)}</a>`).join(' · ')}</div>` : ''}
    ${UI.week === 0 ? todaySchool() : ''}<div class="week">${html}</div>
    <div class="row"><h2 class="grow">Prossime scadenze</h2>${(n => n ? `<a href="#scadenze" class="small" style="margin-right:12px">+ ${n} da fare senza data</a>` : '')(all('deadlines').filter(x => !x.done && !x.date).length)}<a href="#scadenze" class="small">tutte ›</a></div>
    <div class="list">${soon.map(dlItem).join('') || '<p class="muted">Nessuna scadenza in arrivo.</p>'}</div>`;
}
let WCACHE = [];
ACT.openW = d => openItem(WCACHE[+d.i]);
ACT.wk = d => { UI.week = +d.d === 0 ? 0 : UI.week + (+d.d); saveUI(); render(); };
ACT.hideA = d => { const s = new Set(UI.hide || []); s.has(d.a) ? s.delete(d.a) : s.add(d.a); UI.hide = [...s]; saveUI(); render(); };

/* ================= vista: scadenze ================= */
function vDeadlines(){
  syncAllTestTodos();
  gcalEnsure(addD(today(), -30), addD(today(), 120));   /* per la ricerca */
  const t = today(), list = all('deadlines').filter(x => !x.done && (!UI.dlArea || x.area === UI.dlArea)).sort(byDate);
  const g = {late:[], two:[], later:[], none:[]};
  list.forEach(x => { if(!x.date) g.none.push(x); else if(x.date < t) g.late.push(x); else if(diffD(t, x.date) <= 14) g.two.push(x); else g.later.push(x); });
  /* impegni con orario creati con «+ Nuovo» (o legati a una classe): compaiono anche qui, finché non sono passati */
  all('events').filter(e => !e.recur && e.date >= t && (e.quick || e.gcal || e.classId) && (!UI.dlArea || e.area === UI.dlArea))
    .forEach(e => { const x = Object.assign({}, e, {isEv:true}); (diffD(t, e.date) <= 14 ? g.two : g.later).push(x); });
  ['two', 'later'].forEach(k => g[k].sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || '')));
  const done = all('deadlines').filter(x => x.done && (!UI.dlArea || x.area === UI.dlArea)).sort(byDate).reverse();
  const one = x => x.isEv ? evTodo(x) : dlItem(x);
  /* separatore per giorno (Mo: «capire dove finisce un giorno e comincia l'altro») */
  const dayHead = d => { const n = diffD(t, d), dd = parseD(d); return `<div class="daysep"><b>${n === 0 ? 'Oggi · ' : n === 1 ? 'Domani · ' : ''}${WDL[wdIdx(d)]} ${dd.getDate()} ${MESI[dd.getMonth()]}</b>${n > 1 ? ` <span class="muted">tra ${n} giorni</span>` : n < 0 ? ` <span class="muted">${-n} ${n === -1 ? 'giorno' : 'giorni'} fa</span>` : ''}</div>`; };
  const byDay = arr => { let last = null; return arr.map(x => { const h = x.date !== last ? dayHead(x.date) : ''; last = x.date; return h + one(x); }).join(''); };
  const sec = (h, arr, days) => arr.length ? `<h2>${h} <span class="muted small">(${arr.length})</span></h2><div class="list">${days ? byDay(arr) : arr.map(one).join('')}</div>` : '';
  return `<div class="row"><h1 class="grow">Da fare e scadenze</h1><button class="btn pri" data-act="quick" data-area="${UI.dlArea || ''}">+ Nuovo</button></div>
    <div class="chips" style="margin:8px 0"><span class="chip ${UI.dlArea ? 'off' : ''}" data-act="dlArea" data-a="">Tutte</span>${AREA_KEYS.map(k => `<span class="chip ${UI.dlArea === k ? '' : 'off'}" data-act="dlArea" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    <input type="search" id="dlq" placeholder="🔍 Cerca in da fare, impegni e Google Calendar…" style="margin-bottom:6px" autocomplete="off">
    <div id="dlres" class="hidden"></div><div id="dlmain">
    ${gtasksBlock()}${sec('In ritardo', g.late, true)}${sec('Prossimi 14 giorni', g.two, true)}${sec('Senza data', g.none)}${sec('Più avanti', g.later)}
    ${!list.length ? '<p class="muted">Niente in sospeso. 🎉</p>' : ''}
    ${done.length ? `<details style="margin-top:14px"><summary class="muted">Fatte (${done.length})</summary><div class="list" style="margin-top:6px">${done.map(dlItem).join('')}</div></details>` : ''}</div>`;
}
/* ricerca: da fare (anche fatti), impegni dell'organizer e eventi Google già caricati */
let SRCH = [];
ACT.openSr = d => openItem(SRCH[+d.i]);
document.addEventListener('input', e => {
  if(e.target.id !== 'dlq') return;
  const q = nrm(e.target.value), res = $('#dlres'), main = $('#dlmain');
  if(q.length < 2){ res.classList.add('hidden'); main.classList.remove('hidden'); return; }
  const hit = o => nrm([o.title, o.note, o.where, o.desc].filter(Boolean).join(' ')).includes(q);
  const D1 = all('deadlines').filter(hit).sort(byDate);
  const E1 = all('events').filter(hit).sort(byDate).map(e => ({k:'ev', area:e.area, title:e.title, start:e.start, end:e.end, ref:e, d:e.date}));
  const seen = new Set(), G1 = [];
  Object.values(GC.cache).forEach(L => L.forEach(g => { if(hit(g) && !seen.has(g.gid + g.cal)){ seen.add(g.gid + g.cal); G1.push(Object.assign({}, g, {d:g.from})); } }));
  SRCH = [...E1, ...G1.sort((a, b) => a.d.localeCompare(b.d))];
  main.classList.add('hidden'); res.classList.remove('hidden');
  res.innerHTML = (D1.length ? `<h2>Da fare <span class="muted small">(${D1.length})</span></h2><div class="list">${D1.map(dlItem).join('')}</div>` : '')
    + (SRCH.length ? `<h2>Impegni <span class="muted small">(${SRCH.length})</span></h2><div class="list">${SRCH.map((x, i) => `<div class="li" data-act="openSr" data-i="${i}" style="cursor:pointer;border-left:4px solid ${areaVar(x.area)}"><span class="when" style="width:105px">${x.ref && x.ref.recur ? 'ogni ' + WD[wdIdx(x.d)] : fmtD(x.d)}</span><div class="body">${x.start ? `<span class="muted small">${x.start}${x.end ? '–' + x.end : ''}</span> ` : ''}${esc(x.title)}${x.k === 'g' ? ` <span class="muted small">· Google ${esc(x.cal)}</span>` : ''}</div></div>`).join('')}</div>` : '')
    + (!D1.length && !SRCH.length ? `<p class="muted">Niente trovato per «${esc(e.target.value)}».${gcalLive() ? ' (Google Calendar: cercati gli eventi da un mese fa a 4 mesi avanti.)' : ' Google Calendar non è collegato in questo momento: i suoi eventi non sono compresi.'}</p>` : '');
});
ACT.dlArea = d => { UI.dlArea = d.a; saveUI(); render(); };

/* ================= vista: famiglia ================= */
function vFamily(){
  const ev = all('events').filter(e => e.area === 'famiglia');
  const card = p => {
    const mine = ev.filter(e => e.who === p || e.who === 'Tutti');
    const rec = mine.filter(e => e.recur).sort((a, b) => wdIdx(a.date) - wdIdx(b.date) || (a.start || '').localeCompare(b.start || ''));
    return `<div class="card"><div class="row"><h3 class="grow" style="margin:0">${esc(p)}</h3><button class="btn sm" data-act="quick" data-area="famiglia" data-who="${esc(p)}">+ Nuovo</button></div>
      ${rec.length ? `<div class="list" style="margin-top:8px">${rec.map(e => `<div class="li" data-act="editEv" data-id="${e.id}" style="cursor:pointer"><div class="body"><b>${WDL[wdIdx(e.date)]}</b> ${e.start ? e.start + (e.end ? '–' + e.end : '') : ''}<br>${esc(e.title)} ${e.mo ? '🚗' : ''}</div></div>`).join('')}</div>` : '<p class="muted small">Nessuna attività fissa.</p>'}</div>`;
  };
  return areaHead('famiglia', 'Attività fisse e variabili di Valentina, Gloria e Giulia. 🚗 = ci devi essere tu (e conta nei conflitti di orario).')
    + `<div class="grid">${PEOPLE.map(card).join('')}</div>
    <div class="row"><h2 class="grow">Prossimi 14 giorni</h2>${gcalBtn()}</div>${(gcalEnsure(today(), addD(today(), 14)), withUp(upcoming('famiglia', 14)))}
    ${dlBlock('famiglia', {title:'Da ricordare'})}`;
}
ACT.editEv = d => editEvent(D.events[d.id]);

/* ================= vista: scuola ================= */
const clsList = () => all('classes').sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99) || collator.compare(a.name, b.name));
const stuOf = cid => all('students').filter(s => s.classId === cid).sort(stuSort);
const testsOf = cid => all('tests').filter(t => t.classId === cid).sort((a, b) => a.n - b.n);
function vSchool(cid){
  syncAllTestTodos();
  if(cid && D.classes[cid]) return vClass(D.classes[cid]);
  const t = today();
  const cards = clsList().map(c => {
    const st = stuOf(c.id).length, ts = testsOf(c.id), done = ts.filter(x => TEST_STATES.indexOf(x.state) >= 2).length;
    const next = ts.filter(x => x.date && x.date >= t).sort(byDate)[0];
    const nn = all('notes').filter(n => n.classId === c.id && n.date && diffD(n.date, t) <= 30).length;
    return `<a class="card" href="#scuola/${c.id}" style="text-decoration:none;color:inherit;border-top:4px solid var(--scuola)">
      <div class="row"><h2 style="margin:0" class="grow">${esc(c.name)}</h2><span class="muted small">${st} allievi</span></div>${c.mine ? '<div class="small"><b>⭐ La tua classe</b> (sei il docente di classe)</div>' : c.dc ? `<div class="small muted">DC ${esc(c.dc)}</div>` : ''}
      <div class="small" style="margin-top:6px">Verifiche: ${done}/${ts.length} svolte${next ? ` · prossima ${fmtD(next.date)}` : ''}</div>
      ${nn ? `<div class="small muted">${nn} segnalazioni negli ultimi 30 giorni</div>` : ''}
      <div class="bar" style="--c:var(--scuola)"><i style="width:${ts.length ? Math.round(done / ts.length * 100) : 0}%"></i></div></a>`;
  }).join('');
  const nextTests = all('tests').filter(x => x.date && x.date >= t).sort(byDate).slice(0, 8);
  return areaHead('scuola', 'Le tue classi. I nomi degli allievi stanno solo nel database protetto dal tuo login.')
    + todaySchool() + `<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="newClass">+ Classe</button></div>
    <div class="grid">${cards}</div>
    <h2>Prossime verifiche</h2>${nextTests.length ? `<div class="list">${nextTests.map(x => `<a class="li" href="#scuola/${x.classId}" data-act="goTests" data-id="${x.classId}" style="text-decoration:none;color:inherit"><span class="when" style="width:105px">${fmtD(x.date)}</span><div class="body"><b>${esc((D.classes[x.classId] || {}).name)}</b> · Verifica ${x.n}${x.title ? ' · ' + esc(x.title) : ''} <span class="muted small">(${x.state})</span></div></a>`).join('')}</div>` : '<p class="muted">Nessuna verifica con data. Aprile una classe e metti le date.</p>'}
    ${dlBlock('scuola')}`;
}
ACT.goTests = d => { UI.ctab = 'verifiche'; saveUI(); go('scuola/' + d.id); };
ACT.newClass = () => modal(`<form><h2 style="margin-top:0">Nuova classe</h2><label class="fld"><span>Nome</span><input name="n" required></label>${btns()}</form>`, fd => {
  const c = put('classes', {name:fd.n.trim(), ord:clsList().length});
  for(let k = 1; k <= 4; k++) put('tests', {classId:c.id, n:k, title:'', date:'', state:TEST_STATES[0], grades:{}});
});
const CTABS = [['allievi','Allievi'],['cdc','Consiglio di classe'],['diario','Diario lezioni'],['registro','Registro'],['verifiche','Verifiche e voti'],['segnalazioni','Note e colloqui'],['giudizi','Giudizi'],['programma','Programma annuale']];
function vClass(c){
  const tab = CTABS.some(t => t[0] === UI.ctab) ? UI.ctab : 'allievi';
  const body = {allievi:cAllievi, cdc:cCdc, diario:cDiario, registro:cRegistro, verifiche:cVerifiche, segnalazioni:cNote, giudizi:cGiudizi, programma:cProgramma}[tab](c);
  return `<div class="row"><a href="#scuola" class="btn sm">‹ Classi</a><h1 class="grow" style="color:var(--scuola)">Classe ${esc(c.name)}${c.mine ? ` <span class="tag" style="--c:var(--scuola)">la tua classe</span>` : c.dc ? ` <span class="muted small" style="font-weight:400">· docente di classe ${esc(c.dc)}</span>` : ''}</h1>
      ${onLink(c, 'btn sm')}<button class="btn sm ghost" data-act="clsInfo" data-id="${c.id}" title="Docente di classe, link OneNote">✎ Classe</button>
      <select style="width:auto" data-chg="jumpCls">${clsList().map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    ${cdcLine(c)}${remBlock(c.id)}
    <div class="tabs">${CTABS.map(([k, n]) => `<a href="#" data-act="ctab" data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}</div>${body}`;
}
ACT.jumpCls = (d, t) => go('scuola/' + t.value);
/* ---------- consiglio di classe (docenti ed email: solo nel database, arrivano dall'import) ---------- */
const myMail = () => String((D.meta.school || {}).me || '').toLowerCase();
const isSupport = r => /sostegno|differenziazione/i.test(r.subj);
const splitMails = e => String(e || '').split(/[;,]\s*/).map(x => x.trim().toLowerCase()).filter(Boolean);
const cdcMails = rows => [...new Set(rows.flatMap(r => splitMails(r.email)))].filter(x => x !== myMail());
const mailA = (m, t) => m ? `<a href="mailto:${esc(m)}">${esc(t || m)}</a>` : '';
function cdcLine(c){
  const R = c.cdc || []; if(!R.length) return '';
  const dc = R.find(r => r.dc), sup = R.filter(isSupport);
  return `<div class="card small" style="margin-top:8px;${c.mine ? 'border-left:4px solid var(--scuola)' : ''}">
    ${c.mine ? '<b>⭐ Sei il docente di classe.</b> ' : dc ? `<span class="muted">DC:</span> ${mailA(splitMails(dc.email)[0], dc.name)} · ` : ''}
    ${sup.map(r => `<span class="muted">${esc(r.subj)}:</span> <b>${mailA(splitMails(r.email)[0], r.name)}</b>`).join(' · ')}
    · <a href="#" data-act="ctab" data-t="cdc">consiglio di classe (${cdcMails(R).length} docenti) ›</a></div>`;
}
function cCdc(c){
  const R = c.cdc || [];
  if(!R.length) return `<p class="muted">Nessun consiglio di classe. Importalo con il file di import (Impostazioni → Scuola) o inseriscilo a mano.</p><button class="btn sm" data-act="cdcEdit" data-id="${c.id}">Inserisci a mano</button>`;
  const first = R.filter(r => r.dc || isSupport(r)), rest = R.filter(r => !r.dc && !isSupport(r));
  const row = r => { const me = splitMails(r.email).includes(myMail()) && splitMails(r.email).length === 1;
    return `<tr style="${r.dc ? 'font-weight:600;' : ''}${isSupport(r) ? 'background:var(--surface-2)' : ''}"><td><input type="checkbox" class="cdc-sel" value="${esc(r.email)}" ${me ? 'disabled' : ''}></td><td>${r.dc ? 'Docenza di classe' : esc(r.subj)}${r.grp ? ` <span class="muted small">${esc(r.grp)}</span>` : ''}</td><td>${esc(r.name)}${me ? ' <span class="tag" style="--c:var(--scuola)">tu</span>' : ''}</td><td class="small">${splitMails(r.email).map(m => mailA(m)).join(', ')}</td></tr>`; };
  return `<div class="row" style="flex-wrap:wrap"><button class="btn sm pri" data-act="cdcCopy" data-id="${c.id}" data-w="all">Copia email di tutti</button><button class="btn sm" data-act="cdcCopy" data-id="${c.id}" data-w="sel">Copia selezionate</button>
      <button class="btn sm" data-act="cdcMail" data-id="${c.id}" data-w="all">✉ Scrivi a tutti</button><button class="btn sm" data-act="cdcMail" data-id="${c.id}" data-w="sel">✉ Scrivi ai selezionati</button><span class="grow"></span><button class="btn sm ghost" data-act="cdcEdit" data-id="${c.id}">✎ Modifica</button></div>
    <p class="small muted">${cdcMails(R).length} indirizzi diversi${myMail() ? ' (il tuo è escluso)' : ''}. In evidenza docente di classe e sostegno.</p>
    <div class="scroll"><table class="tbl"><tr><th style="width:30px"><input type="checkbox" data-chg="cdcAll"></th><th>Materia</th><th>Docente</th><th>Email</th></tr>${first.concat(rest).map(row).join('')}</table></div>`;
}
const cdcPick = (c, w) => w === 'all' ? cdcMails(c.cdc || []) : [...new Set($$('.cdc-sel:checked').flatMap(x => splitMails(x.value)))].filter(x => x !== myMail());
ACT.cdcAll = (d, el) => $$('.cdc-sel:not(:disabled)').forEach(x => x.checked = el.checked);
ACT.cdcCopy = async d => { const L = cdcPick(D.classes[d.id], d.w); if(!L.length){ toast('Nessuna email selezionata'); return; }
  try{ await navigator.clipboard.writeText(L.join('; ')); toast(L.length + ' email copiate'); }catch(e){ prompt('Copia le email:', L.join('; ')); } };
ACT.cdcMail = d => { const L = cdcPick(D.classes[d.id], d.w); if(!L.length){ toast('Nessuna email selezionata'); return; } location.href = 'mailto:' + L.join(','); };
ACT.cdcEdit = d => { const c = D.classes[d.id]; modal(`<form><h2 style="margin-top:0">Consiglio di classe · ${esc(c.name)}</h2>
  <p class="small muted">Una riga per docente: <code>Materia | gruppo | Cognome Nome | email</code>. Metti <code>*</code> davanti al docente di classe.</p>
  <textarea name="t" rows="14">${esc((c.cdc || []).map(r => (r.dc ? '*' : '') + [r.subj, r.grp || '', r.name, r.email].join(' | ')).join('\n'))}</textarea>${btns()}</form>`, fd => {
  c.cdc = fd.t.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const dc = x.startsWith('*'); const [subj, grp, name, email] = x.replace(/^\*/, '').split('|').map(y => (y || '').trim()); const r = {subj, grp, name, email:(email || '').toLowerCase()}; if(dc) r.dc = true; return r; });
  put('classes', c); }); };
/* promemoria della classe (vanno anche nei «Da fare») */
function remBlock(cid, sid){
  const R = all('deadlines').filter(x => sid ? x.studentId === sid : x.classId === cid).sort(byDate);
  const E = all('events').filter(e => (sid ? e.studentId === sid : e.classId === cid) && (e.recur || e.date >= today())).sort(byDate);
  const open = R.filter(x => !x.done), done = R.filter(x => x.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  return `<div class="row" style="margin-top:8px"><h3 class="grow" style="margin:0">Da fare e appuntamenti${open.length ? ` <span class="muted small">(${open.length})</span>` : ''}</h3><button class="btn sm pri" data-act="quick" data-c="${cid}" data-s="${sid || ''}">+ Nuovo</button></div>
    ${open.length ? `<div class="list" style="margin-top:6px">${open.map(dlItem).join('')}</div>` : E.length ? '' : `<p class="muted small" style="margin:4px 0">Niente in sospeso${sid ? ' per questo allievo' : ' per questa classe'}. Quello che aggiungi qui finisce anche nei «Da fare» o nella Settimana.</p>`}
    ${E.length ? `<div class="list" style="margin-top:6px">${E.map(e => `<div class="li" data-act="editEv" data-id="${e.id}" style="cursor:pointer;border-left:4px solid ${areaVar(e.area)}"><span class="when" style="width:105px">${e.recur ? 'ogni ' + WD[wdIdx(e.date)] : fmtD(e.date)}</span><div class="body">${e.start ? `<span class="muted small">${e.start}${e.end ? '–' + e.end : ''}</span> ` : ''}${esc(e.title)}</div></div>`).join('')}</div>` : ''}
    ${done.length ? `<details><summary class="muted small">Fatti (${done.length})</summary><div class="list" style="margin-top:6px">${done.map(dlItem).join('')}</div></details>` : ''}`;
}
ACT.newRem = d => quickAdd('', {classId:d.c, studentId:d.s || ''});
ACT.clsInfo = d => { const c = D.classes[d.id]; modal(`<form><h2 style="margin-top:0">Classe ${esc(c.name)}</h2>
  <label class="fld"><span>Docente di classe</span><input name="dc" value="${esc(c.dc)}"></label>
  <label class="row small fld"><input type="checkbox" name="mine" ${c.mine ? 'checked' : ''}> Sono io il docente di classe</label>
  <label class="fld"><span>Link al blocco appunti OneNote della classe (copialo dalla barra degli indirizzi)</span><input name="onenote" type="url" value="${esc(c.onenote)}" placeholder="https://edutich-my.sharepoint.com/…"></label>${btns()}</form>`, fd => {
  if(fd.mine) clsList().forEach(x => { if(x.mine && x.id !== c.id){ x.mine = false; put('classes', x); } });
  c.dc = fd.dc.trim(); c.mine = !!fd.mine; c.onenote = cleanUrl(fd.onenote); put('classes', c); }); };
const cleanUrl = u => String(u || '').trim().replace(/&amp;/g, '&');
/* link al OneNote della classe: si apre in una nuova scheda */
const onLink = (c, cls) => c && c.onenote ? `<a href="${esc(c.onenote)}" target="_blank" rel="noopener" class="${cls || ''}" title="Apri il OneNote della classe ${esc(c.name)}">📓 OneNote ↗</a>` : '';
ACT.ctab = d => { UI.ctab = d.t; saveUI(); render(); };

function cAllievi(c){
  const S = stuOf(c.id);
  return `<div class="row"><span class="grow muted">${S.length} allievi</span><button class="btn sm" data-act="importStu" data-id="${c.id}">Incolla elenco</button><button class="btn sm pri" data-act="newStu" data-id="${c.id}">+ Allievo</button></div>
    <div class="list" style="margin-top:8px">${S.map((s, i) => {
      const nn = all('notes').filter(n => n.studentId === s.id), mm = all('marks').filter(m => m.studentId === s.id);
      return `<div class="li" data-act="stu" data-id="${s.id}" style="cursor:pointer"><span class="muted" style="width:22px">${i + 1}</span><div class="body"><b>${esc(s.last)}</b> ${esc(s.first)}${s.info ? `<div class="small muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(s.info)}</div>` : ''}</div><span class="small muted" style="text-align:right">${nn.length ? nn.length + ' note' : ''}${mm.length ? `<br>${mm.length} sigle` : ''}</span></div>`;
    }).join('') || '<p class="muted">Nessun allievo. Usa «Incolla elenco»: un allievo per riga, «Cognome Nome».</p>'}</div>
    <h2>Note sulla classe</h2><textarea data-chg="clsNote" data-id="${c.id}" rows="4" placeholder="Dinamiche, accordi, cose da ricordare…">${esc(c.note)}</textarea>`;
}
ACT.clsNote = (d, t) => { const c = D.classes[d.id]; c.note = t.value; put('classes', c); toast('Salvato'); };
ACT.importStu = d => modal(`<form><h2 style="margin-top:0">Incolla elenco · ${esc(D.classes[d.id].name)}</h2>
  <p class="small muted">Un allievo per riga. Formati accettati: <code>Cognome Nome</code>, <code>Cognome, Nome</code>, <code>Cognome;Nome</code> oppure due colonne copiate da Excel. Con cognomi doppi senza virgola, controlla dopo l'importazione.</p>
  <textarea name="t" rows="12"></textarea>${btns()}</form>`, fd => {
  const have = new Set(stuOf(d.id).map(s => (s.last + '|' + s.first).toLowerCase()));
  let n = 0;
  fd.t.split('\n').map(s => s.trim()).filter(Boolean).forEach(line => {
    let last, first;
    const m = line.split(/\t|;|,/).map(x => x.trim()).filter(Boolean);
    if(m.length >= 2){ [last, first] = m; }
    else { const w = line.split(/\s+/); first = w.length > 1 ? w.pop() : ''; last = w.join(' '); }
    if(have.has((last + '|' + first).toLowerCase())) return;
    put('students', {classId:d.id, last, first}); n++;
  });
  toast(n + ' allievi aggiunti');
});
ACT.newStu = d => editStu({classId:d.id});
function editStu(s){
  const isNew = !s.id;
  modal(`<form><h2 style="margin-top:0">${isNew ? 'Nuovo allievo' : esc(stuName(s))}</h2>
    <div class="two"><label class="fld"><span>Cognome</span><input name="last" value="${esc(s.last)}" required></label><label class="fld"><span>Nome</span><input name="first" value="${esc(s.first)}"></label></div>
    <label class="fld"><span>Info utili (es. misure, PEP, allergie)</span><textarea name="info" rows="4">${esc(s.info)}</textarea></label>
    <div class="two"><label class="fld"><span>Data di nascita</span><input type="date" name="dob" value="${esc(s.dob)}"></label><label class="fld"><span>Nazionalità</span><input name="nat" value="${esc(s.nat)}"></label></div>
    <div class="two"><label class="fld"><span>Indirizzo</span><input name="addr" value="${esc(s.addr)}"></label><label class="fld"><span>Località</span><input name="town" value="${esc(s.town)}"></label></div>
    <div class="two"><label class="fld"><span>Telefono di casa</span><input name="tel" value="${esc(s.tel)}"></label><label class="fld"><span>Autorità parentale</span><input name="auth" value="${esc(s.auth)}"></label></div>
    ${['father','mother'].map(k => { const p = s[k] || {}; return `<div class="two"><label class="fld"><span>${k === 'father' ? 'Padre' : 'Madre'}: nome e cognome</span><input name="${k}_n" value="${esc([p.first, p.last].filter(x => x && x !== '-').join(' | '))}" placeholder="Nome | Cognome"></label><label class="fld"><span>${k === 'father' ? 'Padre' : 'Madre'}: cellulare</span><input name="${k}_c" value="${esc(p.cel)}"></label></div>`; }).join('')}
    <label class="fld"><span>Gruppi (lingue, religione, opzioni…)</span><input name="groups" value="${esc(s.groups)}"></label>
    <label class="fld"><span>Classe</span><select name="classId">${clsList().map(c => `<option value="${c.id}" ${c.id === s.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    ${btns(isNew ? '' : 'delStu', s.id)}</form>`, fd => {
      const par = k => { const [first, last] = String(fd[k + '_n'] || '').split('|').map(x => x.trim()); return {first:first || '', last:last || '', cel:(fd[k + '_c'] || '').trim()}; };
      Object.assign(s, {last:fd.last.trim(), first:fd.first.trim(), info:fd.info, classId:fd.classId, dob:fd.dob, nat:fd.nat, addr:fd.addr, town:fd.town, tel:fd.tel, auth:fd.auth, groups:fd.groups, father:par('father'), mother:par('mother')}); put('students', s); });
}
ACT.delStu = d => { if(confirm('Eliminare l\'allievo e le sue segnalazioni e giudizi?')){ all('notes').filter(n => n.studentId === d.id).forEach(n => del('notes', n.id)); all('judg').filter(j => j.studentId === d.id).forEach(j => del('judg', j.id)); del('students', d.id); closeModal(); } };
/* scheda allievo */
ACT.stu = d => {
  const s = D.students[d.id]; if(!s) return;
  const N = all('notes').filter(n => n.studentId === s.id).sort(byDate).reverse();
  const T = testsOf(s.classId);
  const J = all('judg').filter(j => j.studentId === s.id);
  $('#mbox').innerHTML = `<div class="row"><h2 class="grow" style="margin:0">${esc(stuName(s))}</h2><button class="btn sm" data-act="editStuB" data-id="${s.id}">✎ Modifica</button><button class="btn sm" data-act="close">✕</button></div>
    ${stuContacts(s)}
    ${(() => { const c = D.classes[s.classId]; const sup = ((c && c.cdc) || []).filter(isSupport); return sup.length ? `<div class="small" style="margin-top:6px">${sup.map(r => `<span class="muted">${esc(r.subj)}:</span> ${mailA(splitMails(r.email)[0], r.name)}`).join(' · ')}</div>` : ''; })()}
    ${remBlock(s.classId, s.id)}
    ${s.info ? `<h3>Info</h3><p class="small" style="white-space:pre-wrap">${esc(s.info)}</p>` : ''}
    <h3>Voti</h3><div class="row" style="flex-wrap:wrap">${T.map(t => `<span class="chip" title="${esc(t.title)}">${esc(testLbl(t))}: <b>${esc(fmtG((t.grades || {})[s.id]) || '–')}</b></span>`).join('')}<span class="chip">Media: <b>${avg(T.map(t => (t.grades || {})[s.id]))}</b></span></div>
    ${T.filter(t => (t.com || {})[s.id]).map(t => `<div class="small"><b>${esc(testLbl(t))}:</b> ${esc(t.com[s.id])}</div>`).join('')}
    ${(() => { const M = all('marks').filter(m => m.studentId === s.id).sort(byDate); if(!M.length) return ''; const k = {}; M.forEach(m => k[m.code] = (k[m.code] || 0) + 1);
      return `<h3>Registro</h3><div class="row" style="flex-wrap:wrap">${Object.entries(k).map(([c, n]) => `<span class="chip">${esc(c)}: <b>${n}</b></span>`).join('')}</div><div class="small muted">${M.map(m => fmtShort(m.date) + ' ' + esc(m.code)).join(' · ')}</div>`; })()}
    <div class="row"><h3 class="grow">Note e colloqui</h3><button class="btn sm" data-act="newNote" data-c="${s.classId}" data-s="${s.id}">+ Nota</button></div>
    <div class="list">${N.map(noteItem).join('') || '<p class="muted small">Nessuna.</p>'}</div>
    <h3>Giudizi</h3>${PERIODS.map(p => { const j = J.find(x => x.period === p); return `<div class="small"><b>${p}:</b> ${j && j.text ? esc(j.text) : '<span class="muted">—</span>'}</div>`; }).join('')}`;
  $('#modal').classList.remove('hidden');
};
ACT.editStuB = d => editStu(D.students[d.id]);
function avg(v){ const n = v.map(x => parseFloat(String(x || '').replace(',', '.'))).filter(x => !isNaN(x)); return n.length ? (n.reduce((a, b) => a + b, 0) / n.length).toFixed(2) : '–'; }

function cVerifiche(c){
  const T = testsOf(c.id), S = stuOf(c.id);
  return `<div class="grid">${T.map(t => `<div class="card" style="border-top:4px solid var(--scuola)">
      <div class="row"><h3 class="grow" style="margin:0">Verifica ${t.n}</h3>${T.length > 4 ? `<button class="btn sm ghost bad" data-act="delTest" data-id="${t.id}">✕</button>` : ''}</div>
      <label class="fld" style="margin-top:6px"><span>Argomento</span><input data-chg="testF" data-id="${t.id}" data-f="title" value="${esc(t.title)}"></label>
      <div class="two"><label class="fld"><span>Data</span><input type="date" data-chg="testF" data-id="${t.id}" data-f="date" value="${esc(t.date)}"></label>
      <label class="fld"><span>Stato</span><select data-chg="testF" data-id="${t.id}" data-f="state">${TEST_STATES.map(s => `<option ${s === t.state ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
      <div class="row small"><span class="grow muted">Media classe: ${avg(S.map(s => (t.grades || {})[s.id]))}</span><button class="btn sm" data-act="testPts" data-id="${t.id}">${t.ex && t.ex.length ? `Punti (${t.ex.length} es.)` : 'Inserisci punti'}</button></div>
      ${t.note ? `<div class="small muted" style="white-space:pre-wrap;margin-top:4px">${esc(t.note)}</div>` : ''}</div>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="addTest" data-id="${c.id}">+ Verifica extra</button></div>
    <h2>Voti</h2>${S.length ? `<div class="scroll"><table class="tbl"><tr><th>Allievo</th>${T.map(t => `<th title="${esc(t.title)}">${esc(testLbl(t))}</th>`).join('')}<th>Media</th></tr>
      ${S.map(s => `<tr><td>${esc(stuName(s))}</td>${T.map(t => `<td class="num"><input inputmode="decimal" data-chg="grade" data-t="${t.id}" data-s="${s.id}" value="${esc(fmtG((t.grades || {})[s.id]))}" title="${esc(((t.com || {})[s.id]) || '')}">${(t.man || {})[s.id] ? '<span class="small muted" title="nota scritta a mano">✎</span>' : ''}</td>`).join('')}<td><b>${avg(T.map(t => (t.grades || {})[s.id]))}</b></td></tr>`).join('')}</table></div>` : '<p class="muted">Aggiungi prima gli allievi.</p>'}`;
}
ACT.testF = (d, el) => {
  const t = D.tests[d.id]; t[d.f] = el.value; put('tests', t);
  const x = D.deadlines['T' + t.id];
  if(d.f === 'state' && t.state === TEST_STATES[0] && x && x.done){ x.done = false; x.doneAt = ''; put('deadlines', x); }   /* tornata «da preparare»: riapre il da fare */
  const n = syncTestTodo(t);
  toast(n === 'new' ? 'Salvato · aggiunto ai «Da fare»' : n === 'done' ? 'Salvato · da fare chiuso' : 'Salvato'); if(d.f !== 'title') render(); };
/* una verifica con data e «da preparare» crea un da fare collegato (2 giorni prima), chiuso quando la verifica è preparata */
const TEST_LEAD = 2;
function syncTestTodo(t){
  const id = 'T' + t.id, x = D.deadlines[id], c = D.classes[t.classId];
  if(!c) return '';
  const want = t.date && t.state === TEST_STATES[0];
  const title = `Preparare la verifica ${t.n} · ${c.name}${t.title ? ' · ' + t.title : ''}`;
  const due = t.date ? (addD(t.date, -TEST_LEAD) < today() ? (t.date < today() ? t.date : today()) : addD(t.date, -TEST_LEAD)) : '';
  if(!x){
    if(!want) return '';
    put('deadlines', {id, title, area:'scuola', classId:t.classId, studentId:'', testId:t.id, testDate:t.date, date:due, note:`Verifica il ${fmtD(t.date)}.`, done:false, check:[]});
    return 'new';
  }
  if(x.done){
    if(t.state === TEST_STATES[0] && x.testDate === t.date){ t.state = TEST_STATES[1]; put('tests', t); }   /* spuntato nei «Da fare» → verifica preparata */
    return '';
  }
  if(!t.date){ del('deadlines', id); return 'del'; }
  if(t.state !== TEST_STATES[0]){ x.done = true; x.doneAt = today(); put('deadlines', x); return 'done'; }
  if(x.testDate !== t.date || x.title !== title){ Object.assign(x, {title, testDate:t.date, date:due, note:`Verifica il ${fmtD(t.date)}.`}); put('deadlines', x); }
  return '';
}
function syncAllTestTodos(){ all('tests').forEach(syncTestTodo); }
ACT.grade = (d, el) => {
  const t = D.tests[d.t]; t.grades = t.grades || {}; const v = el.value.trim().replace(',', '.');
  if(t.ex && t.ex.length){ t.man = t.man || {}; const calc = gradeFrom((t.pts || {})[d.s], t.ex);
    if(!v){ delete t.man[d.s]; if(calc != null) t.grades[d.s] = String(calc); else delete t.grades[d.s]; }   /* vuoto = torna alla nota calcolata */
    else { t.grades[d.s] = v; if(calc == null || Math.abs(calc - parseFloat(v)) > 0.001) t.man[d.s] = true; else delete t.man[d.s]; } }
  else if(v) t.grades[d.s] = v; else delete t.grades[d.s];
  put('tests', t); render(); };
const testLbl = t => t.title && (t.n > 4 || t.src && !t.src.endsWith(':main')) ? (t.title.length > 14 ? t.title.slice(0, 13) + '…' : t.title) : 'V' + t.n;
function stuContacts(s){
  const tel = n => n ? `<a href="tel:${esc(String(n).replace(/[^\d+]/g, '').replace(/^00/, '+'))}">${esc(n)}</a>` : '';
  const par = (lbl, p) => p && (p.first || p.last || p.cel) && p.first !== '-' ? `<div><span class="muted">${lbl}:</span> ${esc([p.first, p.last].filter(Boolean).join(' '))} ${tel(p.cel)}</div>` : '';
  const age = s.dob ? Math.floor(diffD(s.dob, today()) / 365.25) : '';
  const rows = [
    s.dob ? `<div><span class="muted">Nato/a il</span> ${esc(parseD(s.dob).toLocaleDateString('it-CH'))} (${age} anni)${s.nat ? ' · ' + esc(s.nat) : ''}</div>` : '',
    s.addr || s.town ? `<div><span class="muted">Indirizzo:</span> ${esc([s.addr, s.town].filter(Boolean).join(', '))}${s.tel ? ' · casa ' + tel(s.tel) : ''}</div>` : '',
    par('Padre', s.father), par('Madre', s.mother),
    s.auth ? `<div><span class="muted">Autorità parentale:</span> ${esc(s.auth)}</div>` : '',
    s.groups ? `<div><span class="muted">Gruppi:</span> ${esc(s.groups)}</div>` : ''].join('');
  return rows ? `<div class="card small" style="margin-top:8px">${rows}</div>` : '';
}
ACT.addTest = d => { const n = Math.max(0, ...testsOf(d.id).map(t => t.n)) + 1; put('tests', {classId:d.id, n, title:'', date:'', state:TEST_STATES[0], grades:{}}); render(); };
ACT.delTest = d => { if(confirm('Eliminare questa verifica e i suoi voti?')){ del('tests', d.id); if(D.deadlines['T' + d.id]) del('deadlines', 'T' + d.id); render(); } };

function noteItem(n){
  const s = D.students[n.studentId];
  return `<div class="li" data-act="editNote" data-id="${n.id}" style="cursor:pointer"><span class="when" style="width:80px">${n.date ? fmtShort(n.date) : ''}</span><div class="body"><b>${s ? esc(stuName(s)) : 'Classe'}</b> <span class="tag" style="--c:${n.type === 'Positiva' ? 'var(--ok)' : n.type === 'Colloquio genitori' ? 'var(--accent)' : 'var(--warn)'}">${esc(n.type)}</span>${n.followup && !n.closed ? ' <span class="soon small">da seguire</span>' : ''}<div class="small" style="white-space:pre-wrap">${esc(n.text)}</div></div></div>`;
}
function cNote(c){
  const N = all('notes').filter(n => n.classId === c.id).sort(byDate).reverse();
  return `<div class="row"><span class="grow muted">${N.length} segnalazioni</span><button class="btn sm pri" data-act="newNote" data-c="${c.id}">+ Segnalazione</button></div>
    <div class="list" style="margin-top:8px">${N.map(noteItem).join('') || '<p class="muted">Nessuna segnalazione.</p>'}</div>`;
}
ACT.newNote = d => editNote({classId:d.c, studentId:d.s || '', date:today(), type:NOTE_TYPES[0]});
ACT.editNote = d => editNote(D.notes[d.id]);
function editNote(n){
  const isNew = !n.id;
  modal(`<form><h2 style="margin-top:0">Segnalazione</h2>
    <div class="two"><label class="fld"><span>Allievo</span><select name="studentId"><option value="">— tutta la classe —</option>${stuOf(n.classId).map(s => `<option value="${s.id}" ${s.id === n.studentId ? 'selected' : ''}>${esc(stuName(s))}</option>`).join('')}</select></label>
    <label class="fld"><span>Data</span><input type="date" name="date" value="${esc(n.date)}"></label></div>
    <label class="fld"><span>Tipo</span><select name="type">${NOTE_TYPES.map(t => `<option ${t === n.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="fld"><span>Testo</span><textarea name="text" required>${esc(n.text)}</textarea></label>
    <div class="row small fld"><label class="row"><input type="checkbox" name="followup" ${n.followup ? 'checked' : ''}> da seguire</label><label class="row"><input type="checkbox" name="closed" ${n.closed ? 'checked' : ''}> chiusa</label></div>
    ${btns(isNew ? '' : 'delNote', n.id)}</form>`, fd => { Object.assign(n, {studentId:fd.studentId, date:fd.date, type:fd.type, text:fd.text, followup:!!fd.followup, closed:!!fd.closed}); put('notes', n); });
}
ACT.delNote = d => { if(confirm('Eliminare la segnalazione?')){ del('notes', d.id); closeModal(); } };

function cGiudizi(c){
  const S = stuOf(c.id), p = UI.period;
  const J = all('judg').filter(j => j.classId === c.id && j.period === p);
  const doneN = J.filter(j => j.text && j.text.trim()).length;
  return `<div class="row"><select style="width:auto" data-chg="period">${PERIODS.map(x => `<option ${x === p ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="grow muted">${doneN}/${S.length} giudizi scritti</span></div>
    <div class="bar" style="--c:var(--scuola)"><i style="width:${S.length ? Math.round(doneN / S.length * 100) : 0}%"></i></div>
    <div class="list" style="margin-top:10px">${S.map(s => { const j = J.find(x => x.studentId === s.id); const T = testsOf(c.id);
      return `<div class="card"><div class="row"><b class="grow">${esc(stuName(s))}</b><span class="small muted">media ${avg(T.map(t => (t.grades || {})[s.id]))} · ${all('notes').filter(n => n.studentId === s.id).length} segn.</span></div>
        <textarea data-chg="judg" data-c="${c.id}" data-s="${s.id}" rows="3" style="margin-top:6px" placeholder="Giudizio ${esc(p)}…">${esc(j ? j.text : '')}</textarea></div>`; }).join('') || '<p class="muted">Aggiungi prima gli allievi.</p>'}</div>`;
}
ACT.period = (d, t) => { UI.period = t.value; saveUI(); render(); };
ACT.judg = (d, t) => { const id = d.s + '_' + UI.period.replace(/\W/g, ''); const j = D.judg[id] || {id, classId:d.c, studentId:d.s, period:UI.period}; j.text = t.value; put('judg', j); toast('Salvato'); };

function cProgramma(c){
  const P = all('program').filter(p => p.classId === c.id).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0));
  const done = P.filter(p => p.state === 'fatto').length;
  return `<div class="row"><span class="grow muted">${done}/${P.length} unità fatte</span><button class="btn sm" data-act="copyProg" data-id="${c.id}">Copia da un'altra classe</button><button class="btn sm pri" data-act="newProg" data-id="${c.id}">+ Unità</button></div>
    <div class="bar" style="--c:var(--scuola)"><i style="width:${P.length ? Math.round(done / P.length * 100) : 0}%"></i></div>
    ${P.length ? `<div class="scroll" style="margin-top:10px"><table class="tbl"><tr><th>Periodo</th><th>Unità / argomento</th><th>Obiettivi, materiali</th><th>Stato</th><th></th></tr>
    ${P.map((p, i) => `<tr><td style="width:120px"><input data-chg="progF" data-id="${p.id}" data-f="when" value="${esc(p.when)}" placeholder="es. set–ott"></td>
      <td><input data-chg="progF" data-id="${p.id}" data-f="title" value="${esc(p.title)}"></td>
      <td><input data-chg="progF" data-id="${p.id}" data-f="goal" value="${esc(p.goal)}"></td>
      <td style="width:130px"><select data-chg="progF" data-id="${p.id}" data-f="state">${['pianificato','in corso','fatto'].map(s => `<option ${s === p.state ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td style="white-space:nowrap"><button class="btn sm ghost" data-act="progMv" data-id="${p.id}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-act="progMv" data-id="${p.id}" data-d="1">↓</button><button class="btn sm ghost bad" data-act="delProg" data-id="${p.id}">✕</button></td></tr>`).join('')}</table></div>`
    : '<p class="muted">Nessuna unità. Aggiungile, oppure copia il programma da una classe parallela (es. 4A → 4B).</p>'}`;
}
ACT.newProg = d => { const P = all('program').filter(p => p.classId === d.id); put('program', {classId:d.id, ord:P.length, when:'', title:'Nuova unità', goal:'', state:'pianificato'}); render(); };
ACT.progF = (d, el) => { const p = D.program[d.id]; p[d.f] = el.value; put('program', p); toast('Salvato'); };
ACT.delProg = d => { if(confirm('Eliminare questa unità?')){ del('program', d.id); render(); } };
ACT.progMv = d => {
  const p = D.program[d.id], P = all('program').filter(x => x.classId === p.classId).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0));
  const i = P.indexOf(p), j = i + (+d.d); if(j < 0 || j >= P.length) return;
  [P[i], P[j]] = [P[j], P[i]]; P.forEach((x, k) => { if(x.ord !== k){ x.ord = k; put('program', x); } }); render();
};
ACT.copyProg = d => modal(`<form><h2 style="margin-top:0">Copia programma</h2><label class="fld"><span>Da quale classe?</span><select name="from">${clsList().filter(c => c.id !== d.id).map(c => `<option value="${c.id}">${esc(c.name)} (${all('program').filter(p => p.classId === c.id).length} unità)</option>`).join('')}</select></label>
  <p class="small muted">Le unità vengono aggiunte in fondo, con stato «pianificato».</p>${btns()}</form>`, fd => {
  const base = all('program').filter(p => p.classId === d.id).length;
  all('program').filter(p => p.classId === fd.from).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)).forEach((p, k) => put('program', {classId:d.id, ord:base + k, when:p.when, title:p.title, goal:p.goal, state:'pianificato'}));
});

/* ================= scuola: orario, diario lezioni, registro rapido, punti, import ================= */
/* Le impostazioni della scuola (orario, vacanze, sigle) stanno nel database (meta/school), non nel codice. */
const SCHOOL_DEF = {
  start:'2026-08-31', end:'2027-06-16', minGrade:3, maxGrade:6,
  codes:['MATERIALE','FIRMA','RITARDO','MAT+','MAT-','ASSENTE','STAGE'],
  /* calendario scolastico cantonale 2026/27 (DECS): vacanze e festivi */
  holidays:[['2026-10-31','2026-11-08','Vacanze autunnali'],['2026-12-08','2026-12-08','Immacolata'],['2026-12-24','2027-01-06','Vacanze di Natale'],
    ['2027-02-06','2027-02-14','Carnevale'],['2027-03-19','2027-03-19','San Giuseppe'],['2027-03-26','2027-04-04','Vacanze di Pasqua'],
    ['2027-05-06','2027-05-07','Ascensione'],['2027-05-17','2027-05-17','Lunedì di Pentecoste'],['2027-05-27','2027-05-27','Corpus Domini']],
  tt:[],
};
const SC = () => Object.assign({}, SCHOOL_DEF, D.meta.school || {});
const holidayOf = d => (SC().holidays || []).find(h => d >= h[0] && d <= (h[1] || h[0]));
const isSchoolDay = d => d >= SC().start && d <= SC().end && wdIdx(d) < 5 && !holidayOf(d);
const clsByName = n => clsList().find(c => c.name.toUpperCase() === String(n || '').toUpperCase());
/* lezioni di un giorno dall'orario: [{start,end,cls,what,room,classId}] */
function slotsOn(d){
  if(!isSchoolDay(d)) return [];
  return (SC().tt || []).filter(s => s.wd === wdIdx(d)).sort((a, b) => a.start.localeCompare(b.start)).map(s => Object.assign({classId:(clsByName(s.cls) || {}).id}, s));
}
/* date di lezione di una classe in un intervallo */
function lessonDates(cid, from, to){
  const c = D.classes[cid]; if(!c) return [];
  const wds = new Set((SC().tt || []).filter(s => String(s.cls).toUpperCase() === c.name.toUpperCase()).map(s => s.wd));
  const out = [];
  for(let d = from; d <= to; d = addD(d, 1)) if(wds.has(wdIdx(d)) && isSchoolDay(d)) out.push(d);
  return out;
}
const lesId = (cid, d) => 'L' + cid + '_' + d.replace(/-/g, '');
const lessonOf = (cid, d) => D.lessons[lesId(cid, d)];
function setLesson(cid, d, patch){
  const l = lessonOf(cid, d) || {id:lesId(cid, d), classId:cid, date:d, text:''};
  Object.assign(l, patch);
  if(!l.text && !l.print && !l.sub && !l.done) del('lessons', l.id); else put('lessons', l);
}
const lastLesson = (cid, before) => all('lessons').filter(l => l.classId === cid && l.date < before && l.text).sort((a, b) => b.date.localeCompare(a.date))[0];
const flags = l => `${l && l.print ? '<span class="tag" style="--c:var(--warn)">da stampare</span>' : ''}${l && l.sub ? '<span class="tag" style="--c:var(--accent)">supplenza</span>' : ''}`;

/* ---------- Oggi a scuola (in apertura) ---------- */
function nextSchoolDay(d){ for(let i = 0; i < 14; i++){ const x = addD(d, i); if(slotsOn(x).length) return x; } return ''; }
function todaySchool(){
  if(!(SC().tt || []).length) return '';
  const t = today(), d = nextSchoolDay(t); if(!d) return '';
  const S = slotsOn(d);
  const toPrint = [];
  for(let i = 0; i <= 7; i++){ const x = addD(t, i); slotsOn(x).forEach(s => { const l = s.classId && lessonOf(s.classId, x); if(l && l.print && !l.done) toPrint.push({d:x, s, l}); }); }
  const head = d === t ? 'Oggi a scuola' : `Prossimo giorno di scuola: ${fmtD(d)}`;
  return `<div class="card" style="border-top:4px solid var(--scuola);margin-bottom:12px"><div class="row"><h2 class="grow" style="margin:0">🏫 ${head}</h2><a href="#scuola" class="small">classi ›</a></div>
    <div class="list" style="margin-top:8px">${S.map(s => {
      if(!s.classId) return `<div class="li slot" data-s="${s.start}" data-e="${s.end}" data-today="${d === t ? 1 : ''}"><span class="when" style="width:92px">${s.start}–${s.end}<span class="slot-st small"></span></span><div class="body"><b>${esc(s.what || s.cls)}</b></div></div>`;
      const l = lessonOf(s.classId, d), prev = lastLesson(s.classId, d);
      return `<div class="li slot" data-s="${s.start}" data-e="${s.end}" data-today="${d === t ? 1 : ''}"><span class="when" style="width:92px">${s.start}–${s.end}<span class="slot-st small"></span></span><div class="body">
        <div class="row"><a href="#" data-act="goDiario" data-id="${s.classId}"><b>${esc(s.cls)}</b></a>${onLink(D.classes[s.classId], 'small')}<span class="muted small">${esc(s.what || '')}${s.room ? ' · ' + esc(s.room) : ''}${(D.classes[s.classId] || {}).mine ? ' · la tua classe' : (D.classes[s.classId] || {}).dc ? ' · DC ' + esc(D.classes[s.classId].dc) : ''}</span>${flags(l)}</div>
        ${prev ? `<div class="small muted">Ultima volta (${fmtShort(prev.date)}): ${esc(prev.text)}</div>` : ''}
        <textarea rows="1" data-chg="lesTxt" data-c="${s.classId}" data-d="${d}" placeholder="Cosa fai oggi / cosa preparare…" style="margin-top:4px;min-height:38px">${esc(l ? l.text : '')}</textarea></div></div>`;
    }).join('')}</div>
    ${toPrint.length ? `<h3 style="margin-bottom:4px">🖨 Da stampare (prossimi 7 giorni)</h3><div class="list">${toPrint.map(x => `<div class="li"><input type="checkbox" data-chg="lesDone" data-c="${x.s.classId}" data-d="${x.d}" title="Stampato"><span class="when" style="width:80px">${fmtShort(x.d)}</span><div class="body"><b>${esc(x.s.cls)}</b> ${esc(x.l.text)}</div></div>`).join('')}</div>` : ''}</div>`;
}
/* lezione in corso: evidenziata; passate attenuate; la prossima con i minuti che mancano. Si aggiorna ogni minuto senza ridisegnare la pagina. */
function markSlots(){
  const now = new Date(), hm = pad(now.getHours()) + ':' + pad(now.getMinutes()), mins = x => +x.slice(0, 2) * 60 + +x.slice(3, 5);
  const L = $$('.slot[data-today="1"]'); let nextDone = false;
  L.forEach(el => {
    const a = el.dataset.s, b = el.dataset.e, st = $('.slot-st', el);
    const cur = a <= hm && hm < b, past = b <= hm, next = !cur && !past && !nextDone && !L.some(x => x.dataset.s <= hm && hm < x.dataset.e);
    if(next) nextDone = true;
    el.classList.toggle('now', cur); el.classList.toggle('past', past); el.classList.toggle('next', next);
    st.innerHTML = cur ? `<br><b>in corso</b><br>ancora ${mins(b) - mins(hm)} min` : next ? `<br>tra ${mins(a) - mins(hm)} min` : past ? '<br>fatta' : '';
  });
}
setInterval(() => { if(document.visibilityState === 'visible') markSlots(); }, 30000);
ACT.goDiario = d => { UI.ctab = 'diario'; saveUI(); go('scuola/' + d.id); };
ACT.lesTxt = (d, el) => { const v = el.value; setLesson(d.c, d.d, {text:v, print:/da stampare|stampar/i.test(v) || (lessonOf(d.c, d.d) || {}).print || false, sub:/supplenz/i.test(v) || (lessonOf(d.c, d.d) || {}).sub || false}); toast('Salvato'); };
ACT.lesDone = (d, el) => { setLesson(d.c, d.d, {done:el.checked}); render(); };
ACT.lesFlag = (d, el) => { setLesson(d.c, d.d, {[d.f]:el.checked}); render(); };

/* ---------- diario lezioni di una classe ---------- */
function cDiario(c){
  const sc = SC(), t = today();
  const hasTT = (sc.tt || []).some(s => String(s.cls).toUpperCase() === c.name.toUpperCase());
  const dates = new Set(hasTT ? lessonDates(c.id, sc.start, sc.end) : []);
  all('lessons').filter(l => l.classId === c.id).forEach(l => dates.add(l.date));
  let list = [...dates].sort();
  const from = addD(t, -21), to = addD(t, 21);
  const short = !UI.diarioAll;
  if(short) list = list.filter(d => d >= from && d <= to);
  const nPrint = all('lessons').filter(l => l.classId === c.id && l.print && !l.done && l.date >= t).length;
  return `<div class="row"><span class="grow muted small">${hasTT ? 'Le date vengono dal tuo orario, senza vacanze e festivi.' : 'Questa classe non è nell\'orario: aggiungila in Impostazioni → Scuola, oppure aggiungi una data a mano.'}${nPrint ? ` · <b>${nPrint} da stampare</b>` : ''}</span>
      <button class="btn sm" data-act="diarioAll">${short ? 'Tutto l\'anno' : 'Solo ±3 settimane'}</button><button class="btn sm" data-act="lesNew" data-id="${c.id}">+ Data</button></div>
    <div class="scroll" style="margin-top:8px"><table class="tbl"><tr><th style="width:110px">Data</th><th>Cosa ho fatto / cosa preparare</th><th style="width:70px" title="Da stampare">🖨</th><th style="width:70px" title="Supplenza">Suppl.</th></tr>
    ${list.map(d => { const l = lessonOf(c.id, d) || all('lessons').find(x => x.classId === c.id && x.date === d);
      return `<tr style="${d === t ? 'background:var(--surface-2)' : ''}"><td class="small">${d === t ? '<b>oggi</b><br>' : ''}${fmtD(d)}</td>
      <td><textarea rows="1" data-chg="lesTxt" data-c="${c.id}" data-d="${d}" style="min-height:34px">${esc(l ? l.text : '')}</textarea></td>
      <td><input type="checkbox" data-chg="lesFlag" data-f="print" data-c="${c.id}" data-d="${d}" ${l && l.print ? 'checked' : ''}>${l && l.print && l.done ? ' ✓' : ''}</td>
      <td><input type="checkbox" data-chg="lesFlag" data-f="sub" data-c="${c.id}" data-d="${d}" ${l && l.sub ? 'checked' : ''}></td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">Nessuna lezione in questo periodo.</td></tr>'}</table></div>`;
}
ACT.diarioAll = () => { UI.diarioAll = !UI.diarioAll; saveUI(); render(); };
ACT.lesNew = d => modal(`<form><h2 style="margin-top:0">Aggiungi una data al diario</h2><label class="fld"><span>Data</span><input type="date" name="d" value="${today()}" required></label><label class="fld"><span>Testo</span><textarea name="t"></textarea></label>${btns()}</form>`, fd => { setLesson(d.id, fd.d, {text:fd.t || '(lezione)'}); });

/* ---------- registro rapido (sigle per data, come il foglio «Comportamento») ---------- */
const marksOf = cid => all('marks').filter(m => m.classId === cid);
/* sigle aggiunte dopo: si aggiungono una volta anche a chi ha già salvato le sue sigle */
const NEW_CODES = ['ASSENTE','STAGE'];
function codesUpgrade(){
  const sc = D.meta.school; if(!sc || !sc.codes || sc.codesV >= 2) return;
  NEW_CODES.forEach(k => { if(!sc.codes.includes(k)) sc.codes.push(k); }); sc.codesV = 2; put('meta', sc);
}
function cRegistro(c){
  codesUpgrade();
  const S = stuOf(c.id), M = marksOf(c.id), codes = SC().codes || [];
  const code = UI.regCode && codes.includes(UI.regCode) ? UI.regCode : codes[0];
  const day = UI.regDate || today();
  const dates = [...new Set(M.map(m => m.date).concat([day]))].sort().reverse().slice(0, UI.regAll ? 999 : 8);
  const cell = (s, d) => M.filter(m => m.studentId === s.id && m.date === d);
  const tot = (s, k) => M.filter(m => m.studentId === s.id && m.code === k).length;
  return `<div class="card small" style="margin-bottom:8px">Scegli la sigla e la data, poi tocca il <b>nome</b> dell'allievo per segnarla. Tocca una sigla nella tabella per toglierla.</div>
    <div class="row" style="flex-wrap:wrap">${codes.map(k => `<span class="chip ${k === code ? '' : 'off'}" data-act="regCode" data-k="${esc(k)}"><b>${esc(k)}</b></span>`).join('')}
      <input type="date" value="${day}" data-chg="regDate" style="width:auto"><span class="grow"></span><button class="btn sm ghost" data-act="regAll">${UI.regAll ? 'Ultime 8 date' : 'Tutte le date'}</button></div>
    ${S.length ? `<div class="scroll" style="margin-top:8px"><table class="tbl"><tr><th>Allievo</th>${dates.map(d => `<th class="small" style="${d === day ? 'color:var(--scuola)' : ''}">${fmtShort(d)}</th>`).join('')}${codes.map(k => `<th class="small" title="totale ${esc(k)}">Σ ${esc(k)}</th>`).join('')}</tr>
      ${S.map(s => `<tr><td><a href="#" data-act="regMark" data-s="${s.id}" data-c="${c.id}">${esc(stuName(s))}</a></td>
        ${dates.map(d => `<td class="small">${cell(s, d).map(m => `<span class="tag" data-act="regDel" data-id="${m.id}" style="cursor:pointer;--c:${/\+$/.test(m.code) ? 'var(--ok)' : /^(ASSENTE|STAGE)$/.test(m.code) ? 'var(--altro)' : 'var(--warn)'}">${esc(m.code)}</span>`).join(' ')}</td>`).join('')}
        ${codes.map(k => { const n = tot(s, k); return `<td class="small" style="text-align:center">${n || ''}</td>`; }).join('')}</tr>`).join('')}</table></div>` : '<p class="muted">Aggiungi prima gli allievi.</p>'}`;
}
ACT.regCode = d => { UI.regCode = d.k; saveUI(); render(); };
ACT.regDate = (d, el) => { UI.regDate = el.value === today() ? '' : el.value; saveUI(); render(); };
ACT.regAll = () => { UI.regAll = !UI.regAll; saveUI(); render(); };
ACT.regMark = d => { const codes = SC().codes || []; const code = UI.regCode && codes.includes(UI.regCode) ? UI.regCode : codes[0]; put('marks', {classId:d.c, studentId:d.s, date:UI.regDate || today(), code}); toast(code + ' segnato'); render(); };
ACT.regDel = d => { const m = D.marks[d.id]; if(m && confirm(`Togliere ${m.code} del ${fmtShort(m.date)}?`)){ del('marks', d.id); render(); } };

/* ---------- verifiche a punti ---------- */
function gradeFrom(pts, ex){
  const sc = SC();
  const maxTot = (ex || []).reduce((a, e) => a + (+e.max || 0), 0);
  const vals = (pts || []).map(x => x === '' || x == null ? null : +x);
  if(!maxTot || !vals.some(x => x != null && !isNaN(x))) return null;
  const got = vals.reduce((a, x) => a + (x && !isNaN(x) ? x : 0), 0);
  const g = Math.floor((1 + 5 * got / maxTot) * 4 + 0.5 + 1e-9) / 4;
  return Math.min(sc.maxGrade || 6, Math.max(sc.minGrade || 1, g));
}
const fmtG = g => g == null || g === '' ? '' : String(+(+g).toFixed(2));
ACT.testPts = d => {
  const t = D.tests[d.id], S = stuOf(t.classId);
  const ex = t.ex && t.ex.length ? t.ex : [{t:'Es. 1', max:10}];
  modal(`<form><h2 style="margin-top:0">Punti · Verifica ${t.n}${t.title ? ' · ' + esc(t.title) : ''}</h2>
    <label class="fld"><span>Esercizi: uno per riga, <code>nome | punti massimi</code> (massimo 0 = bonus)</span><textarea name="ex" rows="4">${esc(ex.map(e => e.t + ' | ' + fmtG(e.max)).join('\n'))}</textarea></label>
    <p class="small muted">Scala: nota = 1 + 5 × percentuale, arrotondata al quarto (30% = 2.5, 80% = 5, 100% = 6), minimo ${SC().minGrade}. Se cambi gli esercizi, salva e riapri per vedere le nuove colonne. Una nota scritta a mano nella tabella «Voti» resta com'è (✎).</p>
    <div class="scroll"><table class="tbl"><tr><th>Allievo</th>${ex.map((e, i) => `<th class="small">${esc(e.t)}<br><span class="muted">/${fmtG(e.max)}</span></th>`).join('')}<th>Nota</th></tr>
    ${S.map(s => `<tr><td class="small">${esc(stuName(s))}</td>${ex.map((e, i) => `<td class="num"><input inputmode="decimal" name="p_${s.id}_${i}" value="${esc(fmtG(((t.pts || {})[s.id] || [])[i]))}"></td>`).join('')}<td><b>${esc(fmtG((t.grades || {})[s.id]))}</b>${(t.man || {})[s.id] ? ' ✎' : ''}</td></tr>`).join('')}</table></div>
    ${btns()}</form>`, fd => {
    const nex = fd.ex.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [n, m] = s.split('|').map(x => x.trim()); return {t:n, max:parseFloat(String(m || '0').replace(',', '.')) || 0}; });
    t.ex = nex; t.pts = t.pts || {}; t.grades = t.grades || {}; t.man = t.man || {};
    S.forEach(s => {
      const p = ex.map((e, i) => { const v = String(fd[`p_${s.id}_${i}`] ?? '').trim().replace(',', '.'); return v === '' ? null : +v; });
      if(p.some(x => x != null)) t.pts[s.id] = p.slice(0, nex.length); else delete t.pts[s.id];
      if(!t.man[s.id]){ const g = gradeFrom(t.pts[s.id], nex); if(g != null) t.grades[s.id] = String(g); else delete t.grades[s.id]; }
    });
    put('tests', t); toast('Punti salvati');
  });
  $('#mbox').classList.add('wide');
};

/* ---------- impostazioni scuola ---------- */
const WDS = ['lun','mar','mer','gio','ven'];
function schoolSettings(){
  const sc = SC();
  return `<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Scuola</h3>
    <p class="small">Importa i dati delle classi (allievi, contatti, info, colloqui, registro, diario, verifiche) dal file <code>organizer-scuola-import.json</code>. Puoi ripetere l'import: gli elementi già importati vengono aggiornati, non duplicati.</p>
    <div class="row"><label class="btn pri">Importa dati scuola<input type="file" accept=".json" data-chg="importSchool" class="hidden"></label></div>
    <form id="scf" style="margin-top:10px">
    <label class="fld"><span>Orario (una lezione per riga: <code>giorno inizio-fine classe materia aula</code>, es. <code>lun 08:00-08:45 4D Geografia G3</code>)</span><textarea name="tt" rows="8">${esc((sc.tt || []).map(s => `${WDS[s.wd]} ${s.start}-${s.end} ${s.cls || '-'} ${s.what || ''}${s.room ? ' ' + s.room : ''}`).join('\n'))}</textarea></label>
    <label class="fld"><span>Vacanze e festivi (una riga: <code>dal al descrizione</code>, date AAAA-MM-GG)</span><textarea name="hol" rows="5">${esc((sc.holidays || []).map(h => `${h[0]} ${h[1] || h[0]} ${h[2] || ''}`).join('\n'))}</textarea></label>
    <div class="two"><label class="fld"><span>Inizio lezioni</span><input type="date" name="start" value="${esc(sc.start)}"></label><label class="fld"><span>Fine lezioni</span><input type="date" name="end" value="${esc(sc.end)}"></label></div>
    <div class="two"><label class="fld"><span>Sigle del registro (separate da virgola)</span><input name="codes" value="${esc((sc.codes || []).join(', '))}"></label><label class="fld"><span>Nota minima nelle verifiche a punti</span><input name="min" inputmode="decimal" value="${esc(sc.minGrade)}"></label></div>
    <div class="row"><span class="grow"></span><button class="btn">Salva impostazioni scuola</button></div></form></div>`;
}
function parseTT(txt){
  return String(txt || '').split('\n').map(s => s.trim()).filter(Boolean).map(line => {
    const m = line.match(/^(\w{3})\w*\s+(\d{1,2}[:.]\d{2})\s*-\s*(\d{1,2}[:.]\d{2})\s+(\S+)\s*(.*)$/); if(!m) return null;
    const wd = WDS.indexOf(m[1].toLowerCase()); if(wd < 0) return null;
    const hm = x => x.replace('.', ':').padStart(5, '0');
    const rest = m[5].trim().split(/\s+/); const room = rest.length > 1 && /^[A-Z]?\d+$|^[A-Z]\d*$/.test(rest[rest.length - 1]) ? rest.pop() : '';
    return {wd, start:hm(m[2]), end:hm(m[3]), cls:m[4] === '-' ? '' : m[4], what:rest.join(' '), room};
  }).filter(Boolean);
}
function saveSchoolSettings(fd){
  const sc = Object.assign({id:'school'}, D.meta.school || {});
  sc.tt = parseTT(fd.tt);
  sc.holidays = String(fd.hol || '').split('\n').map(s => s.trim()).filter(Boolean).map(s => { const m = s.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{4}-\d{2}-\d{2})?\s*(.*)$/); return m ? [m[1], m[2] || m[1], m[3]] : null; }).filter(Boolean);
  sc.start = fd.start || SCHOOL_DEF.start; sc.end = fd.end || SCHOOL_DEF.end;
  sc.codes = String(fd.codes || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  sc.codesV = 2;
  sc.minGrade = parseFloat(String(fd.min).replace(',', '.')) || 1;
  put('meta', sc); toast('Impostazioni scuola salvate'); render();
}
document.addEventListener('submit', e => { if(e.target.id === 'scf'){ e.preventDefault(); saveSchoolSettings(Object.fromEntries(new FormData(e.target))); } });

/* ---------- import dal file generato dagli Excel ----------
   Il file non sta nel repository: lo scegli dal tuo computer e i dati vanno solo nel tuo database. */
const nrm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/\s+/g, ' ').trim();
ACT.importSchool = async (d, el) => {
  const f = el.files[0]; el.value = ''; if(!f) return;
  let j; try{ j = JSON.parse(await f.text()); }catch(e){ toast('File non valido'); return; }
  if(j.kind !== 'organizer-mo-scuola'){ toast('Non è un file di import scuola'); return; }
  const nS = j.classes.reduce((a, c) => a + c.students.length, 0);
  if(!confirm(`Importare ${j.classes.length} classi e ${nS} allievi, con info, colloqui, registro, diario e verifiche?`)) return;
  const r = importSchool(j); toast(`Importati: ${r.s} allievi, ${r.n} note, ${r.m} sigle, ${r.l} lezioni, ${r.t} verifiche`); render();
};
function importSchool(j){
  const R = {s:0, n:0, m:0, l:0, t:0};
  if(j.timetable || j.holidays || j.me){
    const sc = Object.assign({id:'school'}, D.meta.school || {});
    if(j.timetable && !(sc.tt || []).length) sc.tt = j.timetable;
    if(j.holidays) sc.holidays = j.holidays;
    if(j.me) sc.me = j.me;
    put('meta', sc);
  }
  /* le cose da fare del file Excel si importano una volta sola: se le cancelli o le segni fatte, un nuovo import non le rimette */
  if((j.todos || []).length){
    const sc = Object.assign({id:'school'}, D.meta.school || {}), seen = new Set(sc.todoSeen || []);
    all('deadlines').filter(x => x.src === 'excel' || (x.area === 'scuola' && !x.date && (j.todos || []).includes(x.title))).forEach(x => seen.add(x.title));
    (j.todos || []).forEach(t => { if(seen.has(t)) return; put('deadlines', {title:t, area:guessArea(t) !== 'altro' ? guessArea(t) : 'scuola', date:'', done:false, check:[], src:'excel'}); seen.add(t); });
    sc.todoSeen = [...seen]; put('meta', sc);
  }
  j.classes.forEach(jc => {
    let c = clsByName(jc.name);
    if(!c){ c = put('classes', {name:jc.name, ord:clsList().length}); for(let k = 1; k <= 4; k++) put('tests', {classId:c.id, n:k, title:'', date:'', state:TEST_STATES[0], grades:{}}); }
    if(jc.cdc){ c.cdc = jc.cdc; put('classes', c); }
    if(jc.onenote && !c.onenote){ c.onenote = cleanUrl(jc.onenote); put('classes', c); }
    if(jc.dc || jc.note || jc.mine){ if(jc.dc) c.dc = jc.dc; if(jc.mine) c.mine = true; if(jc.note && !(c.note || '').includes(jc.note)) c.note = ((c.note || '') + '\n' + jc.note).trim(); put('classes', c); }
    const map = {};
    jc.students.forEach(js => {
      const full = nrm(js.key);
      let s = stuOf(c.id).find(x => nrm(x.last + ' ' + x.first) === full) || stuOf(c.id).find(x => nrm(x.imp) === full);
      if(!s) s = {classId:c.id, last:js.last, first:js.first};
      const keep = s.info || '';
      Object.assign(s, {imp:js.key, dob:s.dob || js.dob || '', nat:s.nat || js.nat || '', addr:s.addr || js.addr || '', town:s.town || js.town || '', tel:s.tel || js.tel || '',
        father:s.father || js.father || null, mother:s.mother || js.mother || null, auth:s.auth || js.auth || '', groups:s.groups || js.groups || ''});
      if(js.info && !keep.includes(js.info)) s.info = (keep + '\n' + js.info).trim();
      put('students', s); map[js.key] = s.id; R.s++;
    });
    const sid = k => map[k];
    jc.notes.forEach(n => {
      const s = sid(n.key); if(!s) return;
      if(all('notes').some(x => x.studentId === s && x.date === n.date && x.text === n.text)) return;
      put('notes', {classId:c.id, studentId:s, date:n.date || '', type:n.type, text:n.text, followup:false, closed:false}); R.n++;
    });
    jc.marks.forEach(m => {
      const s = sid(m.key); if(!s) return;
      if(all('marks').some(x => x.studentId === s && x.date === m.date && x.code === m.code)) return;
      put('marks', {classId:c.id, studentId:s, date:m.date, code:m.code}); R.m++;
    });
    jc.lessons.forEach(l => {
      const cur = lessonOf(c.id, l.date);
      if(cur && cur.text && cur.text.includes(l.text)) return;
      setLesson(c.id, l.date, {text:((cur && cur.text ? cur.text + '\n' : '') + l.text), print:/stampa/i.test(l.text) || !!(cur && cur.print), sub:/supplenz/i.test(l.text) || !!(cur && cur.sub)}); R.l++;
    });
    jc.tests.forEach(jt => {
      const T = testsOf(c.id);
      let t = T.find(x => x.src === jt.src);
      if(!t && jt.src.endsWith(':main')) t = T.find(x => !x.src && !Object.keys(x.grades || {}).length);
      if(!t) t = {classId:c.id, n:Math.max(0, ...T.map(x => x.n)) + 1, title:'', date:'', state:TEST_STATES[0], grades:{}};
      const again = t.src === jt.src;   /* già importata: si aggiunge solo ciò che manca */
      t.src = jt.src; if(jt.title && (!again || !t.title)) t.title = jt.title; if(jt.date && !t.date) t.date = jt.date; if(jt.note && !t.note) t.note = jt.note;
      if(!again) t.state = jt.state || t.state; t.grades = t.grades || {};
      if(jt.ex){ if(!again || !(t.ex || []).length) t.ex = jt.ex; t.pts = t.pts || {}; t.man = t.man || {}; }
      Object.entries(jt.pts || {}).forEach(([k, p]) => { if(sid(k) && !t.pts[sid(k)]) t.pts[sid(k)] = p; });
      Object.entries(jt.grades || {}).forEach(([k, g]) => {
        const s = sid(k); if(!s || t.grades[s] != null && again) return; t.grades[s] = String(g);
        if(t.ex){ const calc = gradeFrom(t.pts[s], t.ex); if(calc == null || Math.abs(calc - g) > 0.001) t.man[s] = true; else delete t.man[s]; }
      });
      if(jt.com){ t.com = t.com || {}; Object.entries(jt.com).forEach(([k, v]) => { if(sid(k) && !t.com[sid(k)]) t.com[sid(k)] = v; }); }
      put('tests', t); R.t++;
    });
  });
  return R;
}

/* ================= vista: U16 ================= */
function vU16(){
  const R = all('raduni').sort((a, b) => (a.from || '9').localeCompare(b.from || '9'));
  const P = all('players').sort((a, b) => collator.compare(a.name, b.name));
  const t = today();
  return areaHead('u16', 'Raduni e note sui giocatori. La gestione ufficiale resta su CoachingEleven.')
    + `<div class="row"><h2 class="grow">Raduni <span class="muted small">(${R.length}/6)</span></h2><button class="btn sm" data-act="newRad">+ Raduno</button></div>
    <div class="list">${R.map(r => { const past = (r.to || r.from) && (r.to || r.from) < t;
      return `<div class="li ${past ? 'done' : ''}" data-act="editRad" data-id="${r.id}" style="cursor:pointer;border-left:4px solid var(--u16)"><div class="body"><div class="row"><span class="ttl grow">${esc(r.title || 'Raduno')}</span><span class="when">${r.from ? fmtD(r.from) + (r.to && r.to !== r.from ? ' → ' + fmtD(r.to) : '') : 'data da fissare'}${r.from && !past ? ' · ' + relDays(r.from) : ''}</span></div>
        <div class="small muted">${esc(r.place || '')}${r.note ? ' · ' + esc(r.note) : ''}</div></div></div>`; }).join('') || '<p class="muted">Nessun raduno inserito.</p>'}</div>
    <div class="row"><h2 class="grow">Prossimi impegni</h2>${gcalBtn()}</div>${(gcalEnsure(today(), addD(today(), 56)), withUp(upcoming('u16', 56, x => x.k !== 'rad'), 'Niente nelle prossime 8 settimane.'))}
    <div class="row"><h2 class="grow">Giocatori <span class="muted small">(${P.length})</span></h2><button class="btn sm" data-act="newPl">+ Giocatore</button></div>
    <div class="grid">${P.map(p => { const N = all('pnotes').filter(n => n.playerId === p.id).sort(byDate).reverse();
      return `<div class="card" data-act="pl" data-id="${p.id}" style="cursor:pointer;border-top:4px solid var(--u16)"><div class="row"><b class="grow">${esc(p.name)}</b><span class="small muted">${esc(p.role || '')}</span></div>
        <div class="small muted">${esc([p.club, p.year].filter(Boolean).join(' · '))}</div>
        ${N[0] ? `<div class="small" style="margin-top:6px">${fmtShort(N[0].date)}: ${esc(N[0].text.slice(0, 120))}</div>` : ''}<div class="small muted">${N.length} note</div></div>`; }).join('') || '<p class="muted">Nessun giocatore. Aggiungi la rosa per prendere note durante i raduni.</p>'}</div>
    ${dlBlock('u16')}`;
}
function editRaduno(r){
  r = r || {}; const isNew = !r.id;
  modal(`<form><h2 style="margin-top:0">Raduno</h2>
    <label class="fld"><span>Titolo</span><input name="title" value="${esc(r.title)}" placeholder="es. Raduno 3 · amichevoli con Austria"></label>
    <div class="two"><label class="fld"><span>Dal</span><input type="date" name="from" value="${esc(r.from)}"></label><label class="fld"><span>Al</span><input type="date" name="to" value="${esc(r.to)}"></label></div>
    <label class="fld"><span>Luogo</span><input name="place" value="${esc(r.place)}"></label>
    <label class="fld"><span>Note e compiti miei</span><textarea name="note">${esc(r.note)}</textarea></label>
    ${btns(isNew ? '' : 'delRad', r.id)}</form>`, fd => { Object.assign(r, fd); if(r.to && r.from && r.to < r.from) r.to = r.from; put('raduni', r); });
}
ACT.newRad = () => editRaduno();
ACT.editRad = d => editRaduno(D.raduni[d.id]);
ACT.delRad = d => { if(confirm('Eliminare il raduno?')){ del('raduni', d.id); closeModal(); } };
function editPlayer(p){
  p = p || {}; const isNew = !p.id;
  modal(`<form><h2 style="margin-top:0">Giocatore</h2>
    <label class="fld"><span>Nome e cognome</span><input name="name" value="${esc(p.name)}" required></label>
    <div class="three"><label class="fld"><span>Club</span><input name="club" value="${esc(p.club)}"></label><label class="fld"><span>Ruolo</span><input name="role" value="${esc(p.role)}"></label><label class="fld"><span>Anno</span><input name="year" value="${esc(p.year)}"></label></div>
    ${btns(isNew ? '' : 'delPl', p.id)}</form>`, fd => { Object.assign(p, fd); put('players', p); });
}
ACT.newPl = () => editPlayer();
ACT.delPl = d => { if(confirm('Eliminare il giocatore e le sue note?')){ all('pnotes').filter(n => n.playerId === d.id).forEach(n => del('pnotes', n.id)); del('players', d.id); closeModal(); } };
ACT.pl = d => {
  const p = D.players[d.id]; const N = all('pnotes').filter(n => n.playerId === p.id).sort(byDate).reverse();
  const R = all('raduni').sort((a, b) => (b.from || '').localeCompare(a.from || ''));
  $('#mbox').innerHTML = `<div class="row"><h2 class="grow" style="margin:0">${esc(p.name)}</h2><button class="btn sm" data-act="editPl" data-id="${p.id}">✎</button><button class="btn sm" data-act="close">✕</button></div>
    <div class="small muted">${esc([p.club, p.role, p.year].filter(Boolean).join(' · '))}</div>
    <form id="pnf" style="margin-top:10px"><div class="two"><input type="date" name="date" value="${today()}"><select name="radId"><option value="">— nessun raduno —</option>${R.map(r => `<option value="${r.id}">${esc(r.title || 'Raduno')} ${r.from ? fmtShort(r.from) : ''}</option>`).join('')}</select></div>
      <textarea name="text" rows="3" style="margin-top:6px" placeholder="Osservazione…" required></textarea><div class="row" style="margin-top:6px"><span class="grow"></span><button class="btn pri sm">Aggiungi nota</button></div></form>
    <div class="list" style="margin-top:8px">${N.map(n => `<div class="li"><span class="when" style="width:60px">${fmtShort(n.date)}</span><div class="body small" style="white-space:pre-wrap">${n.radId && D.raduni[n.radId] ? `<span class="muted">${esc(D.raduni[n.radId].title || 'Raduno')}</span><br>` : ''}${esc(n.text)}</div><button class="btn sm ghost bad" data-act="delPn" data-id="${n.id}" data-p="${p.id}">✕</button></div>`).join('')}</div>`;
  $('#modal').classList.remove('hidden');
  $('#pnf').onsubmit = ev => { ev.preventDefault(); const fd = Object.fromEntries(new FormData(ev.target)); put('pnotes', {playerId:p.id, date:fd.date, radId:fd.radId, text:fd.text}); ACT.pl({id:p.id}); };
};
ACT.editPl = d => editPlayer(D.players[d.id]);
ACT.delPn = d => { del('pnotes', d.id); ACT.pl({id:d.p}); };

/* ================= vista: scout ================= */
function vScout(){
  return areaHead('scout', 'Le valutazioni stanno in Scout Manager. Qui pianifichi i sabati: apri il sabato e scrivi la partita; salta quelli della pausa invernale.')
    + `<div class="row"><h2 class="grow">Prossime 8 settimane</h2><button class="btn sm" data-act="quick" data-area="scout">+ Nuovo</button></div>
    ${(gcalEnsure(today(), addD(today(), 56)), withUp(upcoming('scout', 56), 'Nessuna partita in programma.'))}
    ${dlBlock('scout')}`;
}

/* ================= vista: Partenariato U15 ================= */
function vU15(){
  return areaHead('u15', 'Partenariato Ticino U15. Gli eventi arrivano anche dal calendario Google «Calcio».')
    + `<div class="row"><h2 class="grow">Prossime 8 settimane</h2>${gcalBtn()}<button class="btn sm" data-act="quick" data-area="u15">+ Nuovo</button></div>
    ${(gcalEnsure(today(), addD(today(), 56)), withUp(upcoming('u15', 56), 'Niente in programma.'))}
    ${dlBlock('u15')}`;
}

/* ================= vista: CAS ================= */
function vCas(){
  return areaHead('cas', 'SUFFP Lugano. Per il modulo serve almeno l\'80% di presenza ai corsi in presenza/sincroni.')
    + dlBlock('cas', {title:'Consegne e certificazioni'})
    + `<div class="row"><h2 class="grow">Giornate in programma</h2><button class="btn sm" data-act="quick" data-area="cas">+ Nuovo</button></div>
    ${withUp(upcoming('cas', 60), 'Nessuna giornata di corso inserita. Aggiungile con «+ Giornata SUFFP» (spesso giovedì pomeriggio).')}`;
}

/* ================= vista: DFA ================= */
function vDfa(){
  const V = all('visits').sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || (a.date || 'z').localeCompare(b.date || 'z'));
  const L = all('dfalog').sort(byDate).reverse();
  return areaHead('dfa', 'Docente di pratica professionale di Nikolas (MPS 2026/27). Incontri ogni lunedì alle 17:00 online.')
    + `<div class="row"><h2 class="grow">Visite</h2><button class="btn sm" data-act="newVis">+ Visita</button></div>
    <div class="list">${V.map(v => `<div class="li ${v.done ? 'done' : ''}" data-act="editVis" data-id="${v.id}" style="cursor:pointer;border-left:4px solid var(--dfa)"><div class="body"><div class="row"><span class="ttl grow">Visita ${esc(v.type)}${v.note ? ' · ' + esc(v.note) : ''}</span><span class="when">${v.date ? fmtD(v.date) : 'data da fissare'}</span></div>
      <div class="small muted">${v.done ? 'svolta' : 'da svolgere'} · rapporto ${v.report ? 'inviato ✓' : '<span class="soon">da scrivere</span>'}</div></div></div>`).join('')}</div>
    <p class="small muted">Visita sommativa: Nikolas invia piano lezione e materiali almeno 24 ore prima; il rapporto della commissione va trasmesso entro 21 giorni (quando salvi una sommativa con data, la scadenza viene creata da sola).</p>
    ${dlBlock('dfa')}
    <div class="row"><h2 class="grow">Diario degli incontri</h2><button class="btn sm" data-act="newLog">+ Incontro</button></div>
    <div class="list">${L.map(l => `<div class="li" data-act="editLog" data-id="${l.id}" style="cursor:pointer"><span class="when" style="width:90px">${fmtD(l.date)}</span><div class="body small" style="white-space:pre-wrap">${esc(l.text)}${l.next ? `<div><b>Prossimi passi:</b> ${esc(l.next)}</div>` : ''}</div></div>`).join('') || '<p class="muted">Nessun incontro annotato. Dopo il lunedì scrivi 2 righe: temi e accordi. Ti serviranno per il rapporto finale.</p>'}</div>`;
}
function editVisit(v){
  v = v || {type:'sommativa'}; const isNew = !v.id;
  modal(`<form><h2 style="margin-top:0">Visita</h2>
    <div class="three"><label class="fld"><span>Tipo</span><select name="type">${['formativa','sommativa'].map(t => `<option ${t === v.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="fld"><span>Data</span><input type="date" name="date" value="${esc(v.date)}"></label><label class="fld"><span>Ora</span><input type="time" name="time" value="${esc(v.time)}"></label></div>
    <label class="fld"><span>Note</span><input name="note" value="${esc(v.note)}"></label>
    <div class="row small fld"><label class="row"><input type="checkbox" name="done" ${v.done ? 'checked' : ''}> svolta</label><label class="row"><input type="checkbox" name="report" ${v.report ? 'checked' : ''}> rapporto inviato</label></div>
    ${btns(isNew ? '' : 'delVis', v.id)}</form>`, fd => {
    Object.assign(v, {type:fd.type, date:fd.date, time:fd.time, note:fd.note, done:!!fd.done, report:!!fd.report});
    put('visits', v);
    if(v.type === 'sommativa' && v.date && !v.report){
      const t = 'Rapporto visita sommativa del ' + fmtShort(v.date);
      const x = all('deadlines').find(x => x.visitId === v.id) || {area:'dfa', visitId:v.id, check:[]};
      Object.assign(x, {title:t, date:addD(v.date, 21), note:'La commissione trasmette il rapporto entro 21 giorni dalla visita (Acquisito / Non acquisito).', done:false});
      put('deadlines', x);
    }
    if(v.report){ const x = all('deadlines').find(x => x.visitId === v.id); if(x && !x.done){ x.done = true; put('deadlines', x); } }
  });
}
ACT.newVis = () => editVisit();
ACT.editVis = d => editVisit(D.visits[d.id]);
ACT.delVis = d => { if(confirm('Eliminare la visita?')){ del('visits', d.id); closeModal(); } };
function editLog(l){
  l = l || {date:today()}; const isNew = !l.id;
  modal(`<form><h2 style="margin-top:0">Incontro con Nikolas</h2>
    <label class="fld"><span>Data</span><input type="date" name="date" value="${esc(l.date)}"></label>
    <label class="fld"><span>Temi, osservazioni</span><textarea name="text" rows="5" required>${esc(l.text)}</textarea></label>
    <label class="fld"><span>Prossimi passi / accordi</span><textarea name="next" rows="2">${esc(l.next)}</textarea></label>
    ${btns(isNew ? '' : 'delLog', l.id)}</form>`, fd => { Object.assign(l, fd); put('dfalog', l); });
}
ACT.newLog = () => editLog();
ACT.editLog = d => editLog(D.dfalog[d.id]);
ACT.delLog = d => { if(confirm('Eliminare l\'incontro?')){ del('dfalog', d.id); closeModal(); } };

/* ================= Google Calendar (sola lettura) =================
   Accesso con Google Identity Services direttamente dal browser: il token resta in memoria su questo dispositivo
   (non va nel database) e dura un'ora; poi basta un clic su «Google» per rinnovarlo.
   Nel database si salvano solo l'ID client OAuth e quali calendari mostrare (meta/gcal). */
const GC = {tok:null, exp:0, cache:{}, loading:{}, cals:null, err:''};
/* ultima lettura di Google salvata su questo dispositivo: se l'accesso scade gli eventi restano visibili */
GC.old = {}; GC.oldAt = 0;
try{ const o = JSON.parse(localStorage.getItem('org.gcache') || 'null'); if(o){ GC.old = o.c || {}; GC.oldAt = o.at || 0; } }catch(e){}
function gcacheSave(){ try{ const m = Object.assign({}, GC.old, GC.cache), keys = Object.keys(m).slice(-10), c = {}; keys.forEach(k => c[k] = m[k]); GC.old = c; GC.oldAt = Date.now(); localStorage.setItem('org.gcache', JSON.stringify({at:GC.oldAt, c})); }catch(e){} }
try{ const t = JSON.parse(localStorage.getItem('org.gtok')); if(t && t.exp > Date.now()){ GC.tok = t.tok; GC.exp = t.exp; GC.tasksOk = !!t.tasks; GC.writeOk = !!t.write; } }catch(e){}
const gcfg = () => D.meta.gcal || {id:'gcal', clientId:'', cals:[]};
const gcalLive = () => GC.tok && Date.now() < GC.exp - 30000;
function gsiLoad(){
  if(window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return gsiLoad.p || (gsiLoad.p = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = ok; sc.onerror = () => { gsiLoad.p = null; ko(new Error('Google non raggiungibile')); }; document.head.appendChild(sc); }));
}
/* restituisce una promessa: true se l'accesso è riuscito */
function gcalConnect(){ return new Promise(done => gcalConnect0(done)); }
async function gcalConnect0(done){
  const c = gcfg();
  if(!c.clientId){ go('impostazioni'); toast('Prima inserisci l\'ID client Google'); return done(false); }
  try{ await gsiLoad(); }catch(e){ toast(e.message); return done(false); }
  const tc = google.accounts.oauth2.initTokenClient({client_id:c.clientId, scope:'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks', prompt:'',
    callback: async r => {
      if(r.error){ GC.err = r.error; toast('Google: ' + r.error); return done(false); }
      GC.tok = r.access_token; GC.exp = Date.now() + (+r.expires_in || 3600) * 1000; GC.err = ''; GC.cache = {};
      GC.tasksOk = /auth\/tasks/.test(r.scope || ''); GC.writeOk = /auth\/calendar\.events(\s|$)|auth\/calendar(\s|$)/.test(r.scope || ''); GT.list = null;
      try{ localStorage.setItem('org.gtok', JSON.stringify({tok:GC.tok, exp:GC.exp, tasks:GC.tasksOk, write:GC.writeOk})); }catch(e){}
      if(!c.auto3){
        await gcalList(); c.cals = c.cals || []; const added = [];
        [[/famiglia/i, 'famiglia'], [/calcio/i, 'auto'], [/scuola/i, 'scuola']].forEach(([re, area]) => { const k = (GC.cals || []).find(x => re.test(x.name)); if(k && !c.cals.some(x => x.id === k.id)){ c.cals.push({id:k.id, name:k.name, area}); added.push(k.name); } });
        c.auto2 = c.auto3 = true; put('meta', c);
        if(added.length) toast('Collegati: ' + added.join(', ')); else if(!c.cals.length){ go('impostazioni'); toast('Scegli quali calendari mostrare'); }
      }
      done(true); render();
    },
    error_callback: e => { toast('Accesso Google annullato'); done(false); },
  });
  tc.requestAccessToken();
}
async function gget(url){
  const r = await fetch('https://www.googleapis.com/calendar/v3/' + url, {headers:{Authorization:'Bearer ' + GC.tok}});
  if(r.status === 401){ GC.tok = null; throw new Error('scaduto'); }
  if(!r.ok) throw new Error('Google ' + r.status);
  return r.json();
}
async function gcalList(){ try{ const j = await gget('users/me/calendarList?minAccessRole=reader&maxResults=250'); GC.cals = (j.items || []).map(x => ({id:x.id, name:x.summaryOverride || x.summary, primary:!!x.primary})); }catch(e){ GC.cals = []; toast(e.message); } }
/* scarica gli eventi di [from, to) per i calendari scelti; poi ridisegna */
function gcalEnsure(from, to){
  const c = gcfg(); if(!gcalLive() || !c.cals || !c.cals.length) return;
  const key = from + '|' + to;
  if(GC.cache[key] || GC.loading[key] || Date.now() - ((GC.fail || {})[key] || 0) < 120000) return;
  GC.loading[key] = true;
  const tMin = parseD(from).toISOString(), tMax = parseD(to).toISOString();
  Promise.all(c.cals.map(cal => gget(`calendars/${encodeURIComponent(cal.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(tMin)}&timeMax=${encodeURIComponent(tMax)}`)
    .then(j => (j.items || []).filter(e => e.status !== 'cancelled').map(e => gcalMap(e, cal)))))
    .then(r => { GC.cache[key] = r.flat(); delete GC.loading[key]; gcacheSave(); render(); })
    /* errore o accesso scaduto: NON svuoto la lista, resta visibile l'ultima lettura */
    .catch(e => { delete GC.loading[key]; (GC.fail = GC.fail || {})[key] = Date.now(); if(e.message !== 'scaduto') toast(e.message); render(); });
}
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
/* calendario «automatico» (es. Calcio): l'ambito si sceglie dalle parole chiave nel titolo e nella descrizione */
const KW_AREAS = ['u15', 'u16', 'scout'];
const KW_DEFAULT = {u15:'partenariato, u15, u-15', u16:'u16, u-16, nazionale, raduno, tyt', scout:'scout, scouting, osservazione, visionare'};
const kwOf = a => String((gcfg().kw || {})[a] ?? KW_DEFAULT[a]).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const isCalcio = cal => /calcio/i.test(cal.name || '');
/* automatico: prima le parole chiave del calcio, poi le partite («FC X - FC Y» → scout), poi le parole degli altri ambiti, infine la riserva */
function gcalArea(cal, txt){
  if(cal.area !== 'auto') return cal.area || 'famiglia';
  const t = ' ' + String(txt).toLowerCase() + ' ';
  for(const a of KW_AREAS) if(kwOf(a).some(k => t.includes(k))) return a;
  if(/\b(fc|ac|sc|us|fc[a-z]*)\b.*\s[-–]\s/i.test(t) || /\b(u-?1[78]|u-?21|super league|challenge league|promotion league)\b/i.test(t)) return 'scout';
  const g = guessArea(t); if(g !== 'altro') return g;
  return isCalcio(cal) ? (gcfg().fallback || 'scout') : (cal.fb || 'altro');
}
function gcalMap(e, cal){
  const o = {k:'g', area:gcalArea(cal, (e.summary || '') + ' ' + (e.description || '')), title:e.summary || '(senza titolo)', url:e.htmlLink, where:e.location || '', desc:e.description || '', cal:cal.name, gid:e.id};
  if(e.start && e.start.dateTime){ const a = new Date(e.start.dateTime), b = new Date(e.end.dateTime); o.from = ymd(a); o.to = ymd(b); o.start = hm(a); o.end = o.to === o.from ? hm(b) : ''; }
  else { o.from = e.start.date; o.to = addD(e.end.date, -1); }
  return o;
}
function gcalOn(d){
  const seen = new Set(), out = [], mineG = new Set(all('events').filter(e => e.gid).map(e => e.gid));
  const covers = k => { const [a, b] = k.split('|'); return d >= a && d < b; };
  const fresh = Object.keys(GC.cache).some(covers), cals = gcfg().cals || [];
  /* se Google non è stato letto per quel giorno uso l'ultima lettura salvata (ambito ricalcolato) */
  const src = fresh ? Object.values(GC.cache) : Object.keys(GC.old).filter(covers).map(k => GC.old[k].filter(g => cals.some(c => c.name === g.cal)).map(g => Object.assign({}, g, {area:gcalArea(cals.find(c => c.name === g.cal), g.title + ' ' + (g.desc || '')), old:true})));
  src.forEach(list => list.forEach(g => {
    if(d < g.from || d > g.to || seen.has(g.gid + g.cal) || mineG.has(g.gid)) return; seen.add(g.gid + g.cal);
    out.push(Object.assign({}, g, {start:d === g.from ? g.start : '', end:d === g.from ? g.end : '', d}));
  }));
  return out;
}
function gcalBtn(){
  const c = gcfg();
  if(!c.clientId) return '';
  if(gcalLive()) return `<span class="chip" title="Google Calendar collegato fino alle ${hm(new Date(GC.exp))}" data-act="gcalRefresh">● Google</span>`;
  return `<button class="btn" data-act="gcalConnect" title="Accesso a Google scaduto: tocca per rileggere i calendari">↻ Aggiorna Google${GC.oldAt ? ` <span class="small muted">(letto ${fmtD(ymd(new Date(GC.oldAt)))} ${hm(new Date(GC.oldAt))})</span>` : ''}</button>`;
}
/* accesso scaduto o in scadenza (meno di 5 min): al primo tocco nell'app ricollego Google da solo.
   Il browser non permette di rinnovarlo senza un tocco (Google apre una finestrella). */
let GC_AUTO = 0;
document.addEventListener('pointerdown', e => {
  if(Date.now() - GC_AUTO < 10 * 60000 || (gcalLive() && GC.exp - Date.now() > 5 * 60000) || !AUTH.uid) return;
  const c = gcfg(); if(!c.clientId || !(c.cals || []).length || !localStorage.getItem('org.gtok')) return;
  if(e.target.closest('[data-act=gcalConnect]')) return;
  GC_AUTO = Date.now(); gcalConnect();
}, true);
ACT.gcalConnect = () => gcalConnect();
/* rilettura automatica di Google ogni 10 minuti e quando torni sull'app */
function gcalAutoRefresh(){ if(!gcalLive() || document.hidden || $('#modal:not(.hidden)')) return; GC.cache = {}; GT.list = null; render(); }
setInterval(gcalAutoRefresh, 10 * 60000);
document.addEventListener('visibilitychange', () => { if(!document.hidden && Date.now() - (GC.lastVis || 0) > 60000){ GC.lastVis = Date.now(); gcalAutoRefresh(); } });
ACT.gcalRefresh = () => { GC.cache = {}; render(); };
function gcalShow(x){
  modal(`<div><div class="row"><h2 class="grow" style="margin:0">${esc(x.title)}</h2><button class="btn sm" data-act="close">✕</button></div>
    <p class="small muted">Google Calendar · ${esc(x.cal)}</p>
    <p>${fmtD(x.from)}${x.to !== x.from ? ' → ' + fmtD(x.to) : ''}${x.start ? ' · ' + x.start + (x.end ? '–' + x.end : '') : ''}</p>
    ${x.where ? `<p class="small">📍 ${esc(x.where)}</p>` : ''}${x.desc ? `<p class="small" style="white-space:pre-wrap">${esc(x.desc.replace(/<[^>]+>/g, ' '))}</p>` : ''}
    <p class="small muted">Per modificarlo aprilo in Google Calendar.</p>
    <div class="row"><span class="grow"></span>${x.url && /^https:\/\/(www\.)?google\.com\//.test(x.url) ? `<a class="btn pri" href="${esc(x.url)}" target="_blank" rel="noopener">Apri in Google Calendar ↗</a>` : ''}</div></div>`);
}
function gcalSettings(){
  const c = gcfg(), sel = new Map((c.cals || []).map(x => [x.id, x]));
  return `<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Google Calendar</h3>
    <p class="small">Mostra nella Settimana gli eventi dei tuoi calendari Google (es. «Famiglia»), in sola lettura. Gli eventi non vengono copiati nel database: si leggono da Google quando apri l'app.</p>
    <label class="fld"><span>ID client OAuth (finisce con .apps.googleusercontent.com)</span><input data-chg="gcalId" value="${esc(c.clientId)}" placeholder="123…apps.googleusercontent.com"></label>
    ${c.clientId ? `<div class="row"><button class="btn" data-act="gcalConnect">${gcalLive() ? 'Ricollega' : 'Collega Google Calendar'}</button>${gcalLive() ? `<button class="btn" data-act="gcalLoadCals">Scegli calendari</button>` : ''}</div>` : ''}
    ${gcalLive() && GC.cals ? `<div class="list" style="margin-top:10px">${GC.cals.map(k => { const s = sel.get(k.id); return `<div class="li"><input type="checkbox" data-chg="gcalPick" data-id="${esc(k.id)}" data-n="${esc(k.name)}" ${s ? 'checked' : ''}><div class="body">${esc(k.name)}</div>
      <select style="width:auto" data-chg="gcalArea" data-id="${esc(k.id)}" ${s ? '' : 'disabled'}><option value="auto" ${s && s.area === 'auto' ? 'selected' : ''}>✨ Automatico (parole chiave)</option>${AREA_KEYS.map(a => `<option value="${a}" ${(s ? s.area : 'famiglia') === a ? 'selected' : ''}>${esc(AREAS[a].n)}</option>`).join('')}</select></div>`; }).join('')}</div>`
      : (c.cals || []).length ? `<p class="small">Calendari mostrati: ${c.cals.map(x => `<b>${esc(x.name)}</b> (${esc(x.area === 'auto' ? 'automatico' : AREAS[x.area] ? AREAS[x.area].n : x.area)})`).join(', ')}</p>` : ''}
    ${(c.cals || []).some(x => x.area === 'auto') ? `<h3>Smistamento automatico</h3>
      <p class="small muted">Parole separate da virgola, cercate nel titolo e nella descrizione dell'evento. Vince il primo ambito che corrisponde, nell'ordine qui sotto.</p>
      ${KW_AREAS.map(a => `<label class="fld"><span>${esc(AREAS[a].n)}</span><input data-chg="gcalKw" data-a="${a}" value="${esc(kwOf(a).join(', '))}"></label>`).join('')}
      <label class="fld"><span>Calendario Calcio: se nessuna parola corrisponde (per gli altri calendari automatici: «Altro»)</span><select data-chg="gcalFb">${AREA_KEYS.map(a => `<option value="${a}" ${(c.fallback || 'scout') === a ? 'selected' : ''}>${esc(AREAS[a].n)}</option>`).join('')}</select></label>` : ''}
    <details class="small" style="margin-top:8px"><summary>Come ottenere l'ID client (una volta sola)</summary><ol>
      <li>Apri <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=organizer-mo" target="_blank" rel="noopener">Google Calendar API</a> nel progetto <b>organizer-mo</b> e premi <i>Abilita</i>.</li>
      <li>Per la lista «Da fare» abilita anche la <a href="https://console.cloud.google.com/apis/library/tasks.googleapis.com?project=organizer-mo" target="_blank" rel="noopener">Google Tasks API</a>.</li>
      <li><a href="https://console.cloud.google.com/auth/overview?project=organizer-mo" target="_blank" rel="noopener">Schermata di consenso OAuth</a>: tipo <i>Esterno</i>, nome «Organizer MO», la tua email; in <i>Pubblico / Utenti di test</i> aggiungi il tuo indirizzo Gmail.</li>
      <li><a href="https://console.cloud.google.com/auth/clients?project=organizer-mo" target="_blank" rel="noopener">Client</a> → <i>Crea client</i> → <i>Applicazione web</i>; in <i>Origini JavaScript autorizzate</i> metti <code>https://mo-foot.github.io</code>. Copia l'ID client qui sopra.</li></ol></details></div>`;
}
ACT.gcalKw = (d, el) => { const c = gcfg(); c.kw = Object.assign({}, c.kw, {[d.a]:el.value}); put('meta', c); GC.cache = {}; toast('Salvato'); render(); };
ACT.gcalFb = (d, el) => { const c = gcfg(); c.fallback = el.value; put('meta', c); GC.cache = {}; render(); };
ACT.gcalId = (d, el) => { const c = gcfg(); c.clientId = el.value.trim(); put('meta', c); render(); };
ACT.gcalLoadCals = async () => { await gcalList(); render(); };
ACT.gcalPick = (d, el) => { const c = gcfg(); c.cals = (c.cals || []).filter(x => x.id !== d.id); if(el.checked) c.cals.push({id:d.id, name:d.n, area:/famiglia/i.test(d.n) ? 'famiglia' : 'auto'}); put('meta', c); GC.cache = {}; render(); };
ACT.gcalArea = (d, el) => { const c = gcfg(); const x = (c.cals || []).find(x => x.id === d.id); if(x){ x.area = el.value; put('meta', c); GC.cache = {}; render(); } };

/* ================= Google Tasks =================
   Le «attività» che crei in Google Calendar, Gmail o con l'assistente vocale entrano nella lista «Da fare».
   Spuntarle qui le completa anche in Google. */
const GT = {list:null, loading:false};
async function tget(url, opt){
  const r = await fetch('https://tasks.googleapis.com/tasks/v1/' + url, Object.assign({headers:{Authorization:'Bearer ' + GC.tok, 'Content-Type':'application/json'}}, opt || {}));
  if(r.status === 401){ GC.tok = null; throw new Error('scaduto'); }
  if(r.status === 403){ GC.tasksOk = false; throw new Error('Google Tasks non autorizzato: attiva la Tasks API e ricollega'); }
  if(!r.ok) throw new Error('Google Tasks ' + r.status);
  return r.status === 204 ? {} : r.json();
}
function gtasksEnsure(){
  if(!gcalLive() || !GC.tasksOk || GT.list || GT.loading) return;
  GT.loading = true;
  tget('users/@me/lists?maxResults=100').then(j => Promise.all((j.items || []).map(l => tget(`lists/${encodeURIComponent(l.id)}/tasks?showCompleted=false&showHidden=false&maxResults=100`)
      .then(t => (t.items || []).filter(x => x.title && x.status !== 'completed').map(x => ({id:x.id, list:l.id, listName:l.title, title:x.title, notes:x.notes || '', due:x.due ? x.due.slice(0, 10) : '', area:guessArea(x.title + ' ' + (x.notes || '') + ' ' + l.title)}))))))
    .then(r => { GT.list = r.flat(); GT.loading = false; render(); })
    .catch(e => { GT.loading = false; GT.list = []; if(e.message !== 'scaduto') toast(e.message); render(); });
}
function gtasksOn(d){ return (GT.list || []).filter(t => t.due === d).map(t => ({k:'gt', area:t.area, title:'☐ ' + t.title, ref:t})); }
function gtasksBlock(){
  if(!gcfg().clientId) return '';
  if(!gcalLive()) return `<div class="card small" style="margin:8px 0">Le attività di Google (Calendar, Gmail, assistente vocale) compaiono qui quando colleghi Google. ${gcalBtn()}</div>`;
  if(!GC.tasksOk) return `<div class="card small" style="margin:8px 0">Per vedere qui le attività di Google ricollega Google e consenti l'accesso a Google Tasks. <button class="btn sm" data-act="gcalConnect">Ricollega</button></div>`;
  gtasksEnsure();
  const L = (GT.list || []).filter(t => !UI.dlArea || t.area === UI.dlArea).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  if(!GT.list) return '<p class="muted small">Carico le attività di Google…</p>';
  if(!L.length) return '';
  return `<h2>Da Google Tasks <span class="muted small">(${L.length})</span> <button class="btn sm ghost" data-act="gtReload">↻</button></h2><div class="list">${L.map(t => `<div class="li" style="border-left:4px solid ${areaVar(t.area)}">
    <input type="checkbox" data-chg="gtDone" data-id="${esc(t.id)}" title="Fatto (anche in Google)"><div class="body"><div class="row"><span class="ttl grow">${esc(t.title)}</span>${t.due ? `<span class="when">${fmtD(t.due)} · ${relDays(t.due)}</span>` : ''}</div>
    <div class="row small">${tagA(t.area)} <span class="muted">lista «${esc(t.listName)}»</span> <a href="#" data-act="gtMove" data-id="${esc(t.id)}">sposta nell'organizer</a></div>${t.notes ? `<div class="small muted" style="white-space:pre-wrap">${esc(t.notes)}</div>` : ''}</div></div>`).join('')}</div>`;
}
ACT.gtReload = () => { GT.list = null; render(); };
ACT.gtDone = async (d, el) => {
  const t = (GT.list || []).find(x => x.id === d.id); if(!t) return;
  try{ await tget(`lists/${encodeURIComponent(t.list)}/tasks/${encodeURIComponent(t.id)}`, {method:'PATCH', body:JSON.stringify({status:'completed'})}); GT.list = GT.list.filter(x => x !== t); toast('Fatto ✓'); render(); }
  catch(e){ el.checked = false; toast(e.message); }
};
ACT.gtMove = async d => {
  const t = (GT.list || []).find(x => x.id === d.id); if(!t) return;
  put('deadlines', {title:t.title, area:t.area, date:t.due, note:t.notes, done:false, check:[]});
  try{ await tget(`lists/${encodeURIComponent(t.list)}/tasks/${encodeURIComponent(t.id)}`, {method:'PATCH', body:JSON.stringify({status:'completed'})}); }catch(e){}
  GT.list = GT.list.filter(x => x !== t); toast('Spostato nell\'organizer'); render();
};

/* ================= cattura veloce ================= */
const GUESS = [
  ['dfa', /\b(nikolas|dfa|dpp|mps|ldmps|icorsi|visita (formativa|sommativa))\b/i],
  ['cas', /\b(cas|suffp|moodle|modulo [ab]|tutorial|artefatto|filippo|cristina)\b/i],
  ['u15', /\b(u-?15|partenariato)\b/i],
  ['u16', /\b(u-?16|nazionale|raduno|tyt|coachingeleven)\b/i],
  ['scout', /\b(scout\w*|osservazion\w*|partit[ae]|match|highlights?|week-?end|gol|super league|challenge league|u-?1[78]|u-?21|fc \w+)\b/i],
  ['scuola', /\b(sm|scuola media|scuola|collegio docenti|plenum|prim[ae]|second[ae]|terz[ae]|quart[ae]|lezion[ei]|schede?|compiti|interrogazion[ei]|biom[ia]|programma)\b/i],
  ['scuola', new RegExp('\\b(' + CLASSES.join('|') + '|sostegno|docente di sostegno|verific\\w*|allievo|allieva|allievi|classe|consiglio di classe|giudiz\\w*|genitori|direzione|sede)\\b', 'i')],
  ['famiglia', /\b(valentina|gloria|giulia|bimbe|famiglia|casa|nonn[aio]|zi[aoe]|cpl|compleanno|dentista|igienista|pediatra|medico|dottore|ortodontista)\b/i],
];
function guessArea(t){ for(const [a, re] of GUESS) if(re.test(t)) return a; return 'altro'; }
let FLASH = '';   /* id del da fare appena creato: la lista ci scorre sopra e lo evidenzia */
/* «+ Nuovo»: un solo modulo per tutto. Senza orario → «da fare»; con orario → impegno nella Settimana.
   preset: {area, date, who}; link: {classId, studentId} (aperto da una classe o da un allievo) */
/* in quale calendario Google mettere un impegno di questo ambito (se c'è un calendario collegato adatto) */
function gcalTarget(area){
  const C = gcfg().cals || [];
  const calcio = ['u16', 'u15', 'scout'].includes(area);
  const k = C.find(x => x.area === area) || (calcio ? C.find(x => x.area === 'auto' || /calcio/i.test(x.name)) : null);
  return k ? k.id : '';
}
/* manda a Google; se l'accesso è scaduto apre il collegamento al volo e riprova una volta */
async function gcalSend(calId, ev, name){
  const fail = e => { toast((e && e.message ? e.message : 'Google non collegato') + ': salvato solo nell\'organizer'); render(); };
  try{
    if(!(gcalLive() && GC.writeOk)){ toast('Collego Google…'); if(!(await gcalConnect()) || !GC.writeOk) return fail(new Error('Google non collegato')); }
    toast('Invio a Google Calendar…');
    let g;
    try{ g = await gcalCreate(calId, ev); }
    catch(e){ if(GC.tok) throw e; if(!(await gcalConnect())) throw e; g = await gcalCreate(calId, ev); }
    if(g && g.id){ ev.gid = g.id; put('events', ev); }
    toast('Impegno salvato nella Settimana e in Google Calendar «' + name + '»'); render();
  }catch(e){ fail(e); }
}
async function gcalCreate(calId, ev){
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Zurich';
  const end = ev.end || hm(new Date(parseD(ev.date).setHours(+ev.start.slice(0, 2) + 1, +ev.start.slice(3, 5))));
  const endDate = ev.end || +ev.start.slice(0, 2) < 23 ? ev.date : addD(ev.date, 1);
  const body = {summary:ev.title, description:ev.note || '', start:{dateTime:ev.date + 'T' + ev.start + ':00', timeZone:tz}, end:{dateTime:endDate + 'T' + end + ':00', timeZone:tz}};
  if(ev.recur === 'weekly') body.recurrence = ['RRULE:FREQ=WEEKLY'];
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`, {method:'POST', headers:{Authorization:'Bearer ' + GC.tok, 'Content-Type':'application/json'}, body:JSON.stringify(body)});
  if(r.status === 401){ GC.tok = null; throw new Error('accesso Google scaduto'); }
  if(r.status === 403){ GC.writeOk = false; throw new Error('Google non permette di scrivere: ricollega Google'); }
  if(!r.ok) throw new Error('Google ' + r.status);
  GC.cache = {};
  return r.json();
}

/* data scritta nel testo: «oggi», «domani», «lunedì», «settimana prossima», «15.12», «15/12» */
function parseWhen(txt){
  const t = today(), n = nrm(txt);
  const next = i => { const w = wdIdx(t); return addD(t, (i - w + 7) % 7 || 7); };
  if(/\bdopodomani\b/.test(n)) return addD(t, 2);
  if(/\bdomani\b/.test(n)) return addD(t, 1);
  if(/\b(oggi|stasera|stamattina)\b/.test(n)) return t;
  const m = String(txt).match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if(m){ const d = +m[1], mo = +m[2]; if(d >= 1 && d <= 31 && mo >= 1 && mo <= 12){ let y = m[3] ? +m[3] : new Date().getFullYear(); if(y < 100) y += 2000; let s = y + '-' + pad(mo) + '-' + pad(d); if(!m[3] && s < t) s = (y + 1) + '-' + pad(mo) + '-' + pad(d); return s; } }
  const days = ['lunedi','martedi','mercoledi','giovedi','venerdi','sabato','domenica'];
  for(let i = 0; i < 7; i++) if(new RegExp('\\b' + days[i] + '\\b').test(n)) return next(i);
  if(/\b(settimana prossima|prossima settimana)\b/.test(n)) return next(0);
  return '';
}
function quickAdd(text, link, preset){
  text = text || ''; preset = preset || {}; const fixed = !!(link && link.classId); link = link || {classId:'', studentId:''};
  const t = today(), wdN = n => { const d = parseD(t); const w = (d.getDay() + 6) % 7; return addD(t, (n - w + 7) % 7 || 7); };
  const quick = [['', 'Senza data'], [t, 'Oggi'], [addD(t, 1), 'Domani'], [wdN(4), 'Venerdì'], [wdN(0), 'Lunedì'], [addD(t, 7), 'Tra 1 settimana']];
  const area0 = link.classId ? 'scuola' : (preset.area && AREAS[preset.area] ? preset.area : 'altro');
  modal(`<form autocomplete="off"><h2 style="margin-top:0">Nuovo</h2>
    <label class="fld"><textarea name="title" rows="2" required placeholder="es. Scrivere alla docente di sostegno per un allievo di 2C" style="min-height:56px">${esc(text)}</textarea></label>
    <div class="small muted" style="margin:-4px 0 4px">Ambito</div>
    <div class="chips" id="qa-area">${AREA_KEYS.map(k => `<span class="chip" data-act="qaArea" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    <input type="hidden" name="area" value="${area0}">
    <div class="two hidden" id="qa-sub" style="margin-top:10px"><label class="fld"><span>Classe (facoltativa)</span><select name="classId" id="qa-cls"><option value="">—</option>${clsList().map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <label class="fld"><span>Allievo/a (facoltativo)</span><select name="studentId" id="qa-stu"></select></label></div>
    <div class="small muted" style="margin:10px 0 4px">Quando</div>
    <div class="chips" id="qa-date">${quick.map(([d, n]) => `<span class="chip" data-act="qaDate" data-d="${d}">${n}</span>`).join('')}<input type="date" name="date" value="${esc(preset.date || '')}" style="width:auto;padding:3px 8px"></div>
    <div class="chips" id="qa-tchips" style="margin-top:8px"></div>
    <div class="row small hidden" id="qa-tbox" style="margin-top:8px">Ora <input type="time" name="start" style="width:auto;padding:3px 8px"> – <input type="time" name="end" style="width:auto;padding:3px 8px"> <button type="button" class="btn sm ghost" id="qa-notime" data-act="qaNoTime" title="Togli l'orario">✕ senza ora</button>
      <label class="row hidden" id="qa-rec"><input type="checkbox" name="weekly"> ogni settimana</label></div>
    <label class="fld hidden" id="qa-gc" style="margin-top:8px"><span>Salva in</span><select name="gcal"></select></label>
    <p class="small muted" id="qa-kind"></p>
    <div class="row"><button type="button" class="btn sm ghost" data-act="qaMore">Più dettagli…</button><span class="grow"></span><button type="button" class="btn" data-act="close">Annulla</button><button class="btn pri">Salva</button></div></form>`, fd => {
    const title = fd.title.trim().replace(/\s+/g, ' '), area = fd.classId ? 'scuola' : fd.area, ln = {classId:fd.classId || '', studentId:fd.studentId || ''};
    if(fd.start){
      if(fd.end && fd.end <= fd.start){ toast('L\'orario di fine è prima dell\'inizio'); return false; }
      const ev = Object.assign({title, area, date:fd.date || t, start:fd.start, end:fd.end, recur:fd.weekly ? 'weekly' : '', skip:[], who:preset.who || '', note:'', quick:true}, ln);
      if(fd.gcal){
        const k = (gcfg().cals || []).find(x => x.id === fd.gcal);
        /* lo salvo SEMPRE anche nell'organizer (così lo vedi subito); il doppione che arriva da Google viene nascosto */
        ev.gcal = fd.gcal; put('events', ev);
        gcalSend(fd.gcal, ev, k ? k.name : '');
      } else { put('events', ev); toast('Impegno aggiunto: lo trovi nei «Da fare» e nella Settimana'); }
      if(ev.date >= t && !ev.recur){ FLASH = ev.id; const here = location.hash.slice(1).split('/')[0]; if(here !== 'scadenze' && !(here === 'scuola' && ln.classId)) go('scadenze'); }
    } else {
      const x = put('deadlines', Object.assign({title, area, date:fd.date, note:'', done:false, check:[]}, ln));
      if(UI.dlArea && UI.dlArea !== area){ UI.dlArea = ''; saveUI(); }
      const n = fd.date ? diffD(t, fd.date) : null;
      const sec = !fd.date ? 'Senza data' : n < 0 ? 'In ritardo' : n <= 14 ? 'Prossimi 14 giorni' : 'Più avanti';
      FLASH = x.id;
      const here = location.hash.slice(1).split('/')[0];
      if(here !== 'scadenze' && !(here === 'scuola' && ln.classId)) go('scadenze');
      toast(`Aggiunto ai «Da fare» · ${sec}${fd.date ? ' · ' + fmtD(fd.date) : ''}`);
    }
  });
  const ta = $('#mbox textarea'), f = $('#mbox form'); let manual = fixed, dateManual = !!preset.date, gcTouched = false, timeOpen = false;
  f.gcal.addEventListener('change', () => { gcTouched = true; });
  const setLink = l => { f.classId.value = l.classId || ''; $('#qa-stu').innerHTML = stuOpts(f.classId.value, l.studentId || ''); };
  const paint = () => {
    const a = f.area.value; $$('#qa-area .chip').forEach(c => c.classList.toggle('off', c.dataset.a !== a));
    $$('#qa-date .chip').forEach(c => c.classList.toggle('off', c.dataset.d !== f.date.value));
    $('#qa-sub').classList.toggle('hidden', a !== 'scuola');
    $('#qa-rec').classList.toggle('hidden', !f.start.value);
    const C = gcfg().cals || [], gcBox = $('#qa-gc');
    gcBox.classList.toggle('hidden', !f.start.value || !C.length);
    if(f.start.value && C.length){
      const ok = gcalLive() && GC.writeOk, want = gcTouched ? f.gcal.value : gcalTarget(f.area.value);
      f.gcal.innerHTML = `<option value="">Solo nell'organizer</option>` + C.map(k => `<option value="${esc(k.id)}" ${k.id === want ? 'selected' : ''}>Google Calendar · ${esc(k.name)}${ok ? '' : ' (si ricollega da solo)'}</option>`).join('');
    }
    /* l'ora non si mette mai da sola: si apre con «+ ora» o con il suggerimento della lezione */
    $('#qa-tbox').classList.toggle('hidden', !f.start.value && !timeOpen);
    const les = f.classId.value && f.date.value ? slotsOn(f.date.value).filter(x => x.classId === f.classId.value) : [];
    $('#qa-tchips').innerHTML = f.start.value || timeOpen ? '' : `<span class="chip off" data-act="qaTime">＋ ora</span>` +
      les.map(x => `<span class="chip off" data-act="qaLesson" data-s="${esc(x.start)}" data-e="${esc(x.end || '')}" title="Diventa un impegno a quell'ora">alla lezione ${esc(x.start)}</span>`).join('');
    $('#qa-kind').innerHTML = f.start.value ? `<b>Con l'orario ${esc(f.start.value)} diventa un impegno</b> nella Settimana${f.date.value ? '' : ' (oggi)'}, non un «da fare». Per un da fare togli l'ora.` : 'Senza orario finisce nei «Da fare». Ambito e classe si scelgono da soli da quello che scrivi: toccali per cambiarli. Invio per salvare.';
  };
  const auto = () => { try{ auto0(); }catch(e){ console.error(e); } };
  const auto0 = () => {
    if(!fixed && ta.value.trim()){ const l = linkGuess(ta.value); if(l.classId) setLink(l); }
    if(!dateManual){ f.date.value = parseWhen(ta.value); paint(); }
    if(f.classId.value){ f.area.value = 'scuola'; paint(); return; }
    if(!manual){ const g = guessArea(ta.value); f.area.value = g !== 'altro' ? g : (preset.area && AREAS[preset.area] ? preset.area : 'altro'); paint(); }
  };
  setLink(link);
  ta.addEventListener('input', auto); f.date.addEventListener('change', () => { dateManual = true; paint(); }); f.start.addEventListener('input', paint); f.start.addEventListener('change', paint);
  f.classId.addEventListener('change', () => { $('#qa-stu').innerHTML = stuOpts(f.classId.value, ''); if(f.classId.value) f.area.value = 'scuola'; paint(); });
  ta.addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); if(f.requestSubmit) f.requestSubmit(); else f.querySelector('button.pri').click(); } });
  ACT.qaArea = d => { manual = true; f.area.value = d.a; if(d.a !== 'scuola') setLink({}); paint(); };
  ACT.qaDate = d => { dateManual = true; f.date.value = d.d; paint(); };
  ACT.qaNoTime = () => { f.start.value = ''; f.end.value = ''; timeOpen = false; paint(); };
  ACT.qaTime = () => { timeOpen = true; paint(); f.start.focus(); };
  ACT.qaLesson = d => { f.start.value = d.s; f.end.value = d.e; paint(); };
  ACT.qaMore = () => {
    const fd = Object.fromEntries(new FormData(f)), base = {title:fd.title, area:fd.classId ? 'scuola' : fd.area, classId:fd.classId || '', studentId:fd.studentId || ''};
    if(fd.start) editEvent(null, null, Object.assign(base, {date:fd.date || t, start:fd.start, end:fd.end, recur:fd.weekly ? 'weekly' : '', who:preset.who || ''}));
    else editDeadline(null, Object.assign(base, {date:fd.date}));
  };
  auto(); paint(); ta.focus();
}
ACT.quick = d => quickAdd('', d && d.c ? {classId:d.c, studentId:d.s || ''} : null, d ? {area:d.area, date:d.date, who:d.who} : {});
ACT.newDl = d => ACT.quick(d);
ACT.newEv = d => ACT.quick(d);

document.addEventListener('keydown', e => {
  if(e.key !== 'n' || e.ctrlKey || e.metaKey || e.altKey || !AUTH.uid || !$('#modal').classList.contains('hidden')) return;
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  e.preventDefault(); quickAdd();
});
/* scorciatoia dalla home (#nuovo) e «Condividi» da altre app (?title=&text=&url=) */
function bootCapture(){
  const q = new URLSearchParams(location.search);
  const shared = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join(' ').trim();
  const isNew = location.hash === '#nuovo';
  if(!shared && !isNew) return;
  history.replaceState(null, '', location.pathname + '#scadenze');
  render(); quickAdd(shared);
}

/* ================= impostazioni ================= */
function showVersion(){ if(window.caches) caches.keys().then(k => { const e = $('#appver'); if(e) e.textContent = (k.find(x => x.startsWith('organizer-mo-')) || 'senza cache').replace('organizer-mo-', ''); }); }
function vSettings(){
  setTimeout(showVersion, 0);
  const n = COLLS.reduce((a, c) => a + all(c).length, 0);
  return `<h1>Impostazioni</h1>
    <div class="card"><h3 style="margin-top:0">Account</h3><p>Collegato come <b>${esc(AUTH.email)}</b>. Stato: ${syncText()}</p>
      <p class="small muted">Database: ${esc(dbURL())}<br>${n} elementi salvati. Versione dell'app: <b id="appver">…</b>.</p>
      <details class="small"><summary>Diagnostica</summary>
        <p>Modifiche non ancora inviate al cloud: <b>${Object.keys(PEND).length}</b>${SYNC.err ? ` · ultimo errore: <span class="late">${esc(SYNC.err)}</span>` : ''}</p>
        <p>Ultimi da fare creati o modificati su questo dispositivo:</p>
        <ol>${all('deadlines').sort((a, b) => (b.upd || 0) - (a.upd || 0)).slice(0, 8).map(x => `<li>${esc(x.title.slice(0, 70))} <span class="muted">· ${x.done ? 'fatto' : x.date ? fmtD(x.date) : 'senza data'} · ${esc((AREAS[x.area] || AREAS.altro).n)}${x.classId && D.classes[x.classId] ? ' · ' + esc(D.classes[x.classId].name) : ''} · ${new Date(x.upd || 0).toLocaleString('it-CH')}${PEND['deadlines/' + x.id] ? ' · <b class="soon">non ancora nel cloud</b>' : ''}</span></li>`).join('')}</ol></details>
      <div class="row"><button class="btn" data-act="sync">Sincronizza ora</button><button class="btn bad" data-act="logout">Esci da questo dispositivo</button></div>
      <p class="small muted">«Esci» cancella anche la copia dei dati su questo dispositivo (i dati restano nel cloud).</p></div>
    ${gcalSettings()}
    ${schoolSettings()}
    <div class="card" style="margin-top:12px"><h3 style="margin-top:0">Backup</h3>
      <p class="small">Scarica una copia di tutti i dati in un file JSON. Contiene nomi di allievi: conservalo in un posto sicuro.</p>
      <div class="row"><button class="btn" data-act="export">Scarica backup</button><label class="btn">Ripristina da backup<input type="file" accept=".json" data-chg="import" class="hidden"></label></div></div>`;
}
ACT.logout = () => { if(confirm('Uscire? I dati restano nel cloud, ma vengono tolti da questo dispositivo.')) logout(); };
ACT.sync = async () => { await flush(); if(await pull()){ render(); toast('Aggiornato'); } };
ACT.export = () => {
  const b = new Blob([JSON.stringify({app:'organizer-mo', at:new Date().toISOString(), data:D}, null, 1)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `organizer-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
ACT.import = async (d, el) => {
  const f = el.files[0]; if(!f) return;
  try{
    const j = JSON.parse(await f.text()); if(!j.data) throw 0;
    if(!confirm('Ripristinare il backup? Gli elementi del backup sostituiscono quelli con lo stesso codice.')) return;
    Object.entries(j.data).forEach(([c, m]) => { if(!COLLS.includes(c)) return; Object.values(m || {}).forEach(o => o && o.id && put(c, o)); });
    toast('Backup ripristinato'); render();
  }catch(e){ toast('File non valido'); }
};

/* ================= login e avvio ================= */
function parseCfg(t){
  const g = k => { const m = String(t).match(new RegExp(k + '\\s*["\']?\\s*:\\s*["\']([^"\']+)["\']')); return m ? m[1] : ''; };
  return {apiKey:g('apiKey'), db:g('databaseURL')};
}
function loginView(){
  const hasCfg = CFG.apiKey && CFG.db;
  $('#login').innerHTML = `<h1>Organizer MO</h1><p class="muted">Accesso privato.</p>
    ${hasCfg ? `<form id="lf" class="card"><label class="fld"><span>Email</span><input name="email" type="email" autocomplete="username" required value="${esc(load('org.lastEmail') || '')}"></label>
      <label class="fld"><span>Password</span><input name="pass" type="password" autocomplete="current-password" required></label>
      <div class="row"><span class="grow small" id="lerr" style="color:var(--bad)"></span><button class="btn pri">Entra</button></div></form>
      <p class="small"><a href="#" id="resetCfg">Cambia configurazione Firebase</a></p>`
    : `<form id="cf" class="card"><p class="small">Prima volta su questo dispositivo: incolla il blocco <code>firebaseConfig</code> del progetto Firebase (Impostazioni progetto → Le tue app → App web). Servono <code>apiKey</code> e <code>databaseURL</code>.</p>
      <textarea name="t" rows="7" placeholder="apiKey: &quot;…&quot;,&#10;databaseURL: &quot;https://…firebasedatabase.app&quot;" required></textarea>
      <div class="row" style="margin-top:8px"><span class="grow small" id="cerr" style="color:var(--bad)"></span><button class="btn pri">Continua</button></div></form>`}`;
  if(hasCfg){
    $('#lf').onsubmit = async ev => {
      ev.preventDefault(); const fd = Object.fromEntries(new FormData(ev.target)); const b = $('#lf button'); b.disabled = true; $('#lerr').textContent = '';
      try{
        await login(fd.email.trim(), fd.pass); store('org.lastEmail', fd.email.trim());
        await flush(); const ok = await pull();
        if(ok){ if(!D.meta.seed) seed(); seedUpdates(); }
        boot();
      }catch(e){ $('#lerr').textContent = e.message; b.disabled = false; }
    };
    $('#resetCfg').onclick = e => { e.preventDefault(); if(confirm('Reinserire la configurazione Firebase?')){ CFG = {}; store(CFGK, CFG); loginView(); } };
  } else {
    $('#cf').onsubmit = ev => {
      ev.preventDefault(); const c = parseCfg(new FormData(ev.target).get('t'));
      if(!c.apiKey || !c.db){ $('#cerr').textContent = 'Non trovo apiKey e databaseURL nel testo.'; return; }
      CFG = c; store(CFGK, CFG); loginView();
    };
  }
}
function boot(){
  if(!AUTH.uid || !CFG.apiKey){ const f = $('#fab'); if(f) f.remove(); $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); loginView(); return; }
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  if(!$('#fab')){ const b = document.createElement('button'); b.id = 'fab'; b.title = 'Nuovo da fare (tasto N)'; b.textContent = '+'; b.dataset.act = 'quick'; document.body.appendChild(b); }
  render(); bootCapture();
}
boot();
if(AUTH.uid && CFG.apiKey){ flush().then(() => pull()).then(ok => { if(ok){ if(!D.meta.seed) seed(); seedUpdates(); render(); } }); }
/* service worker: quando ne arriva uno nuovo la pagina si ricarica da sola una volta, così hai subito l'ultima versione */
if('serviceWorker' in navigator && location.protocol === 'https:'){
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if(hadSW && !sessionStorage.getItem('org.swr')){ sessionStorage.setItem('org.swr', '1'); location.reload(); } });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => { r.update(); document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') r.update(); }); }).catch(() => {});
}
