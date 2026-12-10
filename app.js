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
const COLLS = ['events','deadlines','classes','students','tests','notes','judg','program','raduni','players','pnotes','dfalog','visits','links','meta'];
const CLASSES = ['1D','2C','2D','2E','3F','3G','4A','4B','4D','4F'];
const PEOPLE = ['Valentina','Gloria','Giulia'];
const WD = ['lun','mar','mer','gio','ven','sab','dom'];
const WDL = ['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
const NOTE_TYPES = ['Comportamento','Compiti non fatti','Materiale dimenticato','Positiva','Colloquio genitori','Altro'];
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
  D[coll][obj.id] = obj; PEND[coll + '/' + obj.id] = 1;
  saveLocal(); queueFlush();
  return obj;
}
function del(coll, id){ delete D[coll][id]; PEND[coll + '/' + id] = 1; saveLocal(); queueFlush(); }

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
  try{
    const j = await api('GET', '') || {};
    const nd = {}; COLLS.forEach(c => nd[c] = {});
    Object.entries(j).forEach(([c, m]) => { if(!nd[c]) nd[c] = {}; Object.entries(m || {}).forEach(([id, v]) => { try{ nd[c][id] = typeof v === 'string' ? JSON.parse(v) : v; }catch(e){} }); });
    Object.keys(PEND).forEach(k => { const [c, id] = k.split('/'); if(D[c] && D[c][id]) nd[c][id] = D[c][id]; else delete nd[c][id]; });   // le modifiche locali non ancora inviate vincono
    D = nd; saveLocal(); setSync('ok');
    return true;
  }catch(e){
    if(e.denied) setSync('denied'); else if(e.auth) reauth(); else setSync('offline');
    return false;
  }
}
function queueFlush(){ setSync(SYNC.state); clearTimeout(SYNC.t); SYNC.t = setTimeout(flush, 400); }
async function flush(){
  if(SYNC.busy || !AUTH.uid) return;
  const keys = Object.keys(PEND); if(!keys.length){ setSync('ok'); return; }
  SYNC.busy = true;
  const body = {}, sent = {};
  keys.forEach(k => { const [c, id] = k.split('/'); const v = D[c] && D[c][id] ? JSON.stringify(D[c][id]) : null; body[k] = v; sent[k] = v; });
  try{
    await api('PATCH', '', body);
    keys.forEach(k => { const [c, id] = k.split('/'); const v = D[c] && D[c][id] ? JSON.stringify(D[c][id]) : null; if(v === sent[k]) delete PEND[k]; });
    saveLocal(); setSync('ok');
  }catch(e){
    if(e.auth){ SYNC.busy = false; reauth(); return; }
    if(e.denied) setSync('denied'); else setSync('offline');
    clearTimeout(SYNC.t); SYNC.t = setTimeout(flush, 15000);
  }finally{ SYNC.busy = false; if(Object.keys(PEND).length && SYNC.state === 'ok') queueFlush(); }
}
window.addEventListener('online', () => flush());
document.addEventListener('visibilitychange', async () => { if(document.visibilityState === 'visible' && AUTH.uid){ await flush(); if(await pull()) render(); } });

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
  all('deadlines').forEach(x => { if(x.date === d) out.push({k:'dl', area:x.area, title:x.title, done:x.done, ref:x}); });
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
  const f = $('#mbox form');
  if(f) f.onsubmit = ev => { ev.preventDefault(); const fd = Object.fromEntries(new FormData(f)); if(onSave(fd, f) !== false) closeModal(); };
  const first = $('#mbox input:not([type=hidden]), #mbox textarea'); if(first && window.innerWidth > 820) first.focus();
}
function closeModal(){ $('#modal').classList.add('hidden'); $('#mbox').innerHTML = ''; render(); }
$('#modal').addEventListener('mousedown', e => { if(e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });
ACT.close = () => closeModal();
const areaSel = (v, only) => `<select name="area">${(only || AREA_KEYS).map(k => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(AREAS[k].i + ' ' + AREAS[k].n)}</option>`).join('')}</select>`;
const btns = (delAct, id) => `<div class="row" style="margin-top:6px">${delAct ? `<button type="button" class="btn bad" data-act="${delAct}" data-id="${id}">Elimina</button>` : ''}<span class="grow"></span><button type="button" class="btn" data-act="close">Annulla</button><button class="btn pri">Salva</button></div>`;

/* ---------- evento ---------- */
function editEvent(e, occ, preset){
  e = e || Object.assign({area:'altro', date:today(), recur:'', skip:[]}, preset || {});
  const isNew = !e.id;
  modal(`<form><h2 style="margin-top:0">${isNew ? 'Nuovo impegno' : 'Impegno'}</h2>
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
    <label class="fld"><span>Note</span><textarea name="note">${esc(e.note)}</textarea></label>
    ${e.skip && e.skip.length ? `<p class="small muted">Date saltate: ${e.skip.sort().map(fmtShort).join(', ')} <button type="button" class="btn sm ghost" data-act="unskip" data-id="${e.id}">ripristina</button></p>` : ''}
    ${btns(isNew ? '' : 'delEvent', e.id)}</form>`, fd => {
    if(fd.end && fd.start && fd.end <= fd.start){ toast('L\'orario di fine è prima dell\'inizio'); return false; }
    Object.assign(e, {title:fd.title.trim(), area:fd.area, date:fd.date, start:fd.start, end:fd.end, recur:fd.recur, until:fd.until, who:fd.who, mo:!!fd.mo, note:fd.note});
    put('events', e); toast('Salvato');
  });
}
ACT.delEvent = d => { if(confirm('Eliminare questo impegno' + (D.events[d.id].recur ? ' e tutte le ripetizioni' : '') + '?')){ del('events', d.id); closeModal(); } };
ACT.skipOcc = d => { const e = D.events[d.id]; e.skip = [...(e.skip || []), d.d]; put('events', e); closeModal(); toast('Data saltata'); };
ACT.unskip = d => { const e = D.events[d.id]; e.skip = []; put('events', e); closeModal(); };

/* ---------- scadenza ---------- */
function editDeadline(x, preset){
  x = x || Object.assign({area:'altro', date:'', done:false, check:[]}, preset || {});
  const isNew = !x.id;
  modal(`<form><h2 style="margin-top:0">${isNew ? 'Nuova scadenza o cosa da fare' : 'Scadenza'}</h2>
    <label class="fld"><span>Cosa</span><input name="title" value="${esc(x.title)}" required></label>
    <div class="two"><label class="fld"><span>Ambito</span>${areaSel(x.area)}</label>
      <label class="fld"><span>Entro il (vuoto = senza data)</span><input type="date" name="date" value="${esc(x.date)}"></label></div>
    <label class="fld"><span>Note</span><textarea name="note">${esc(x.note)}</textarea></label>
    <label class="fld"><span>Link (facoltativo)</span><input name="url" type="url" value="${esc(x.url)}" placeholder="https://…"></label>
    <label class="fld"><span>Sotto-passi (uno per riga; metti [x] davanti a quelli fatti)</span><textarea name="check" rows="5">${esc((x.check || []).map(c => (c.ok ? '[x] ' : '') + c.t).join('\n'))}</textarea></label>
    <label class="row small fld"><input type="checkbox" name="done" ${x.done ? 'checked' : ''}> Fatto</label>
    ${btns(isNew ? '' : 'delDeadline', x.id)}</form>`, fd => {
    const check = fd.check.split('\n').map(s => s.trim()).filter(Boolean).map(s => /^\[x\]/i.test(s) ? {t:s.replace(/^\[x\]\s*/i, ''), ok:true} : {t:s, ok:false});
    Object.assign(x, {title:fd.title.trim(), area:fd.area, date:fd.date, note:fd.note, url:fd.url, check, done:!!fd.done});
    put('deadlines', x); toast('Salvato');
  });
}
ACT.delDeadline = d => { if(confirm('Eliminare questa scadenza?')){ del('deadlines', d.id); closeModal(); } };
ACT.dlDone = (d, t) => { const x = D.deadlines[d.id]; x.done = t.checked; put('deadlines', x); render(); };
ACT.dlCheck = (d, t) => { const x = D.deadlines[d.id]; x.check[+d.i].ok = t.checked; if(x.check.every(c => c.ok) && !x.done && confirm('Tutti i sotto-passi sono fatti: segno la scadenza come fatta?')) x.done = true; put('deadlines', x); render(); };
ACT.newDl = d => editDeadline(null, {area:d.area || 'altro'});
ACT.editDl = d => editDeadline(D.deadlines[d.id]);
ACT.newEv = d => editEvent(null, null, {area:d.area || 'altro', date:d.date || today(), who:d.who || ''});

function dlItem(x){
  const nOk = (x.check || []).filter(c => c.ok).length, n = (x.check || []).length;
  return `<div class="li ${x.done ? 'done' : ''}" style="border-left:4px solid ${areaVar(x.area)}">
    <input type="checkbox" data-chg="dlDone" data-id="${x.id}" ${x.done ? 'checked' : ''} title="Fatto">
    <div class="body"><div class="row"><span class="ttl grow" data-act="editDl" data-id="${x.id}" style="cursor:pointer">${esc(x.title)}</span>
      ${x.date ? `<span class="when">${fmtD(x.date)} · ${x.done ? '' : relDays(x.date)}</span>` : '<span class="when muted">senza data</span>'}</div>
      <div class="row small">${tagA(x.area)}${x.url ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">apri link ↗</a>` : ''}${n ? ` <span class="muted">${nOk}/${n} passi</span>` : ''}</div>
      ${x.note ? `<div class="small muted" style="margin-top:3px;white-space:pre-wrap">${esc(x.note)}</div>` : ''}
      ${n && !x.done ? `<ul class="check">${x.check.map((c, i) => `<li class="${c.ok ? 'ok' : ''}"><input type="checkbox" data-chg="dlCheck" data-id="${x.id}" data-i="${i}" ${c.ok ? 'checked' : ''}><span>${esc(c.t)}</span></li>`).join('')}</ul><div class="bar" style="--c:${areaVar(x.area)}"><i style="width:${Math.round(nOk / n * 100)}%"></i></div>` : ''}
    </div></div>`;
}
function dlBlock(area, opts = {}){
  const list = all('deadlines').filter(x => !area || x.area === area).sort(byDate);
  const open = list.filter(x => !x.done), done = list.filter(x => x.done);
  return `<div class="row"><h2 class="grow">${opts.title || 'Scadenze e cose da fare'}</h2><button class="btn sm" data-act="newDl" data-area="${area || ''}">+ Aggiungi</button></div>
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
    return `<div class="day ${d === t ? 'today' : ''} ${its.length ? '' : 'empty'}"><div class="dh"><span><b>${WD[wdIdx(d)]}</b> ${fmtShort(d)}</span><button class="add" data-act="newEv" data-date="${d}" title="Aggiungi impegno">＋</button></div>
      ${its.map(x => { flat.push(x); return `<div class="it ${x.k === 'dl' ? 'dl' : ''} ${x.done ? 'done' : ''} ${x.clash ? 'clash' : ''}" style="--c:${areaVar(x.area)}" data-act="openW" data-i="${flat.length - 1}" title="${x.clash ? 'Si sovrappone a un altro impegno' : ''}">${x.start ? `<div class="t">${x.start}${x.end ? '–' + x.end : ''}${x.clash ? ' ⚠' : ''}</div>` : ''}${x.k === 'dl' ? '⚑ ' : ''}${esc(x.title)}${x.mo ? ' <span title="ci sei tu">🚗</span>' : ''}${x.k === 'g' ? ' <span class="muted" title="da Google Calendar">ᴳ</span>' : ''}</div>`; }).join('')}</div>`;
  }).join('');
  WCACHE = flat;
  const m1 = parseD(mon), m2 = parseD(sun);
  return `<div class="weekbar"><h1 class="grow">Settimana ${m1.getDate()} ${MESI[m1.getMonth()]} – ${m2.getDate()} ${MESI[m2.getMonth()]} ${m2.getFullYear()}</h1>
      <button class="btn" data-act="wk" data-d="-1">‹</button><button class="btn" data-act="wk" data-d="0">Oggi</button><button class="btn" data-act="wk" data-d="1">›</button>
      ${gcalBtn()}<button class="btn pri" data-act="newEv">+ Impegno</button></div>
    <div class="chips" style="margin-bottom:10px">${AREA_KEYS.map(k => `<span class="chip ${hide.has(k) ? 'off' : ''}" data-act="hideA" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    ${overdue.length ? `<div class="card" style="border-color:var(--bad);margin-bottom:10px"><b class="late">In ritardo:</b> ${overdue.map(x => `<a href="#" data-act="editDl" data-id="${x.id}">${esc(x.title)}</a>`).join(' · ')}</div>` : ''}
    <div class="week">${html}</div>
    <div class="row"><h2 class="grow">Prossime scadenze</h2><a href="#scadenze" class="small">tutte ›</a></div>
    <div class="list">${soon.map(dlItem).join('') || '<p class="muted">Nessuna scadenza in arrivo.</p>'}</div>`;
}
let WCACHE = [];
ACT.openW = d => openItem(WCACHE[+d.i]);
ACT.wk = d => { UI.week = +d.d === 0 ? 0 : UI.week + (+d.d); saveUI(); render(); };
ACT.hideA = d => { const s = new Set(UI.hide || []); s.has(d.a) ? s.delete(d.a) : s.add(d.a); UI.hide = [...s]; saveUI(); render(); };

/* ================= vista: scadenze ================= */
function vDeadlines(){
  const t = today(), list = all('deadlines').filter(x => !x.done && (!UI.dlArea || x.area === UI.dlArea)).sort(byDate);
  const g = {late:[], two:[], later:[], none:[]};
  list.forEach(x => { if(!x.date) g.none.push(x); else if(x.date < t) g.late.push(x); else if(diffD(t, x.date) <= 14) g.two.push(x); else g.later.push(x); });
  const done = all('deadlines').filter(x => x.done && (!UI.dlArea || x.area === UI.dlArea)).sort(byDate).reverse();
  const sec = (h, arr) => arr.length ? `<h2>${h} <span class="muted small">(${arr.length})</span></h2><div class="list">${arr.map(dlItem).join('')}</div>` : '';
  return `<div class="row"><h1 class="grow">Da fare e scadenze</h1><button class="btn pri" data-act="quick">+ Da fare</button></div>
    <div class="chips" style="margin:8px 0"><span class="chip ${UI.dlArea ? 'off' : ''}" data-act="dlArea" data-a="">Tutte</span>${AREA_KEYS.map(k => `<span class="chip ${UI.dlArea === k ? '' : 'off'}" data-act="dlArea" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    ${gtasksBlock()}${sec('In ritardo', g.late)}${sec('Prossimi 14 giorni', g.two)}${sec('Più avanti', g.later)}${sec('Senza data', g.none)}
    ${!list.length ? '<p class="muted">Niente in sospeso. 🎉</p>' : ''}
    ${done.length ? `<details style="margin-top:14px"><summary class="muted">Fatte (${done.length})</summary><div class="list" style="margin-top:6px">${done.map(dlItem).join('')}</div></details>` : ''}`;
}
ACT.dlArea = d => { UI.dlArea = d.a; saveUI(); render(); };

/* ================= vista: famiglia ================= */
function vFamily(){
  const ev = all('events').filter(e => e.area === 'famiglia');
  const card = p => {
    const mine = ev.filter(e => e.who === p || e.who === 'Tutti');
    const rec = mine.filter(e => e.recur).sort((a, b) => wdIdx(a.date) - wdIdx(b.date) || (a.start || '').localeCompare(b.start || ''));
    return `<div class="card"><div class="row"><h3 class="grow" style="margin:0">${esc(p)}</h3><button class="btn sm" data-act="newEv" data-area="famiglia" data-who="${esc(p)}">+ attività</button></div>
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
  if(cid && D.classes[cid]) return vClass(D.classes[cid]);
  const t = today();
  const cards = clsList().map(c => {
    const st = stuOf(c.id).length, ts = testsOf(c.id), done = ts.filter(x => TEST_STATES.indexOf(x.state) >= 2).length;
    const next = ts.filter(x => x.date && x.date >= t).sort(byDate)[0];
    const nn = all('notes').filter(n => n.classId === c.id && n.date && diffD(n.date, t) <= 30).length;
    return `<a class="card" href="#scuola/${c.id}" style="text-decoration:none;color:inherit;border-top:4px solid var(--scuola)">
      <div class="row"><h2 style="margin:0" class="grow">${esc(c.name)}</h2><span class="muted small">${st} allievi</span></div>
      <div class="small" style="margin-top:6px">Verifiche: ${done}/${ts.length} svolte${next ? ` · prossima ${fmtD(next.date)}` : ''}</div>
      ${nn ? `<div class="small muted">${nn} segnalazioni negli ultimi 30 giorni</div>` : ''}
      <div class="bar" style="--c:var(--scuola)"><i style="width:${ts.length ? Math.round(done / ts.length * 100) : 0}%"></i></div></a>`;
  }).join('');
  const nextTests = all('tests').filter(x => x.date && x.date >= t).sort(byDate).slice(0, 8);
  return areaHead('scuola', 'Le tue classi. I nomi degli allievi stanno solo nel database protetto dal tuo login.')
    + `<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="newClass">+ Classe</button></div>
    <div class="grid">${cards}</div>
    <h2>Prossime verifiche</h2>${nextTests.length ? `<div class="list">${nextTests.map(x => `<a class="li" href="#scuola/${x.classId}" data-act="goTests" data-id="${x.classId}" style="text-decoration:none;color:inherit"><span class="when" style="width:105px">${fmtD(x.date)}</span><div class="body"><b>${esc((D.classes[x.classId] || {}).name)}</b> · Verifica ${x.n}${x.title ? ' · ' + esc(x.title) : ''} <span class="muted small">(${x.state})</span></div></a>`).join('')}</div>` : '<p class="muted">Nessuna verifica con data. Aprile una classe e metti le date.</p>'}
    ${dlBlock('scuola')}`;
}
ACT.goTests = d => { UI.ctab = 'verifiche'; saveUI(); go('scuola/' + d.id); };
ACT.newClass = () => modal(`<form><h2 style="margin-top:0">Nuova classe</h2><label class="fld"><span>Nome</span><input name="n" required></label>${btns()}</form>`, fd => {
  const c = put('classes', {name:fd.n.trim(), ord:clsList().length});
  for(let k = 1; k <= 4; k++) put('tests', {classId:c.id, n:k, title:'', date:'', state:TEST_STATES[0], grades:{}});
});
const CTABS = [['allievi','Allievi'],['verifiche','Verifiche e voti'],['segnalazioni','Segnalazioni'],['giudizi','Giudizi'],['programma','Programma annuale']];
function vClass(c){
  const tab = CTABS.some(t => t[0] === UI.ctab) ? UI.ctab : 'allievi';
  const body = {allievi:cAllievi, verifiche:cVerifiche, segnalazioni:cNote, giudizi:cGiudizi, programma:cProgramma}[tab](c);
  return `<div class="row"><a href="#scuola" class="btn sm">‹ Classi</a><h1 class="grow" style="color:var(--scuola)">Classe ${esc(c.name)}</h1>
      <select style="width:auto" data-chg="jumpCls">${clsList().map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div class="tabs">${CTABS.map(([k, n]) => `<a href="#" data-act="ctab" data-t="${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}</div>${body}`;
}
ACT.jumpCls = (d, t) => go('scuola/' + t.value);
ACT.ctab = d => { UI.ctab = d.t; saveUI(); render(); };

function cAllievi(c){
  const S = stuOf(c.id);
  return `<div class="row"><span class="grow muted">${S.length} allievi</span><button class="btn sm" data-act="importStu" data-id="${c.id}">Incolla elenco</button><button class="btn sm pri" data-act="newStu" data-id="${c.id}">+ Allievo</button></div>
    <div class="list" style="margin-top:8px">${S.map((s, i) => {
      const nn = all('notes').filter(n => n.studentId === s.id);
      return `<div class="li" data-act="stu" data-id="${s.id}" style="cursor:pointer"><span class="muted" style="width:22px">${i + 1}</span><div class="body"><b>${esc(s.last)}</b> ${esc(s.first)}${s.info ? `<div class="small muted">${esc(s.info)}</div>` : ''}</div>${nn.length ? `<span class="small muted">${nn.length} segn.</span>` : ''}</div>`;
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
    <label class="fld"><span>Info utili (es. misure, PDP, contatti)</span><textarea name="info">${esc(s.info)}</textarea></label>
    <label class="fld"><span>Classe</span><select name="classId">${clsList().map(c => `<option value="${c.id}" ${c.id === s.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    ${btns(isNew ? '' : 'delStu', s.id)}</form>`, fd => { Object.assign(s, {last:fd.last.trim(), first:fd.first.trim(), info:fd.info, classId:fd.classId}); put('students', s); });
}
ACT.delStu = d => { if(confirm('Eliminare l\'allievo e le sue segnalazioni e giudizi?')){ all('notes').filter(n => n.studentId === d.id).forEach(n => del('notes', n.id)); all('judg').filter(j => j.studentId === d.id).forEach(j => del('judg', j.id)); del('students', d.id); closeModal(); } };
/* scheda allievo */
ACT.stu = d => {
  const s = D.students[d.id]; if(!s) return;
  const N = all('notes').filter(n => n.studentId === s.id).sort(byDate).reverse();
  const T = testsOf(s.classId);
  const J = all('judg').filter(j => j.studentId === s.id);
  $('#mbox').innerHTML = `<div class="row"><h2 class="grow" style="margin:0">${esc(stuName(s))}</h2><button class="btn sm" data-act="editStuB" data-id="${s.id}">✎ Modifica</button><button class="btn sm" data-act="close">✕</button></div>
    ${s.info ? `<p class="small" style="white-space:pre-wrap">${esc(s.info)}</p>` : ''}
    <h3>Voti</h3><div class="row">${T.map(t => `<span class="chip">V${t.n}: <b>${esc((t.grades || {})[s.id] || '–')}</b></span>`).join('')}<span class="chip">Media: <b>${avg(T.map(t => (t.grades || {})[s.id]))}</b></span></div>
    <div class="row"><h3 class="grow">Segnalazioni</h3><button class="btn sm" data-act="newNote" data-c="${s.classId}" data-s="${s.id}">+ Segnalazione</button></div>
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
      <div class="small muted">Media classe: ${avg(S.map(s => (t.grades || {})[s.id]))}</div></div>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="addTest" data-id="${c.id}">+ Verifica extra</button></div>
    <h2>Voti</h2>${S.length ? `<div class="scroll"><table class="tbl"><tr><th>Allievo</th>${T.map(t => `<th>V${t.n}</th>`).join('')}<th>Media</th></tr>
      ${S.map(s => `<tr><td>${esc(stuName(s))}</td>${T.map(t => `<td class="num"><input inputmode="decimal" data-chg="grade" data-t="${t.id}" data-s="${s.id}" value="${esc((t.grades || {})[s.id])}"></td>`).join('')}<td><b>${avg(T.map(t => (t.grades || {})[s.id]))}</b></td></tr>`).join('')}</table></div>` : '<p class="muted">Aggiungi prima gli allievi.</p>'}`;
}
ACT.testF = (d, el) => { const t = D.tests[d.id]; t[d.f] = el.value; put('tests', t); toast('Salvato'); if(d.f !== 'title') render(); };
ACT.grade = (d, el) => { const t = D.tests[d.t]; t.grades = t.grades || {}; const v = el.value.trim().replace(',', '.'); if(v) t.grades[d.s] = v; else delete t.grades[d.s]; put('tests', t); render(); };
ACT.addTest = d => { const n = Math.max(0, ...testsOf(d.id).map(t => t.n)) + 1; put('tests', {classId:d.id, n, title:'', date:'', state:TEST_STATES[0], grades:{}}); render(); };
ACT.delTest = d => { if(confirm('Eliminare questa verifica e i suoi voti?')){ del('tests', d.id); render(); } };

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
    + `<div class="row"><h2 class="grow">Prossime 8 settimane</h2><button class="btn sm" data-act="newEv" data-area="scout">+ Partita</button></div>
    ${(gcalEnsure(today(), addD(today(), 56)), withUp(upcoming('scout', 56), 'Nessuna partita in programma.'))}
    ${dlBlock('scout')}`;
}

/* ================= vista: Partenariato U15 ================= */
function vU15(){
  return areaHead('u15', 'Partenariato Ticino U15. Gli eventi arrivano anche dal calendario Google «Calcio».')
    + `<div class="row"><h2 class="grow">Prossime 8 settimane</h2>${gcalBtn()}<button class="btn sm" data-act="newEv" data-area="u15">+ Impegno</button></div>
    ${(gcalEnsure(today(), addD(today(), 56)), withUp(upcoming('u15', 56), 'Niente in programma.'))}
    ${dlBlock('u15')}`;
}

/* ================= vista: CAS ================= */
function vCas(){
  return areaHead('cas', 'SUFFP Lugano. Per il modulo serve almeno l\'80% di presenza ai corsi in presenza/sincroni.')
    + dlBlock('cas', {title:'Consegne e certificazioni'})
    + `<div class="row"><h2 class="grow">Giornate in programma</h2><button class="btn sm" data-act="newEv" data-area="cas">+ Giornata SUFFP</button></div>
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
try{ const t = JSON.parse(sessionStorage.getItem('org.gtok')); if(t && t.exp > Date.now()){ GC.tok = t.tok; GC.exp = t.exp; GC.tasksOk = !!t.tasks; } }catch(e){}
const gcfg = () => D.meta.gcal || {id:'gcal', clientId:'', cals:[]};
const gcalLive = () => GC.tok && Date.now() < GC.exp - 30000;
function gsiLoad(){
  if(window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return gsiLoad.p || (gsiLoad.p = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = ok; sc.onerror = () => { gsiLoad.p = null; ko(new Error('Google non raggiungibile')); }; document.head.appendChild(sc); }));
}
async function gcalConnect(){
  const c = gcfg();
  if(!c.clientId){ go('impostazioni'); toast('Prima inserisci l\'ID client Google'); return; }
  try{ await gsiLoad(); }catch(e){ toast(e.message); return; }
  const tc = google.accounts.oauth2.initTokenClient({client_id:c.clientId, scope:'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks', prompt:'',
    callback: async r => {
      if(r.error){ GC.err = r.error; toast('Google: ' + r.error); return; }
      GC.tok = r.access_token; GC.exp = Date.now() + (+r.expires_in || 3600) * 1000; GC.err = ''; GC.cache = {};
      GC.tasksOk = /auth\/tasks/.test(r.scope || ''); GT.list = null;
      try{ sessionStorage.setItem('org.gtok', JSON.stringify({tok:GC.tok, exp:GC.exp, tasks:GC.tasksOk})); }catch(e){}
      if(!c.auto3){
        await gcalList(); c.cals = c.cals || []; const added = [];
        [[/famiglia/i, 'famiglia'], [/calcio/i, 'auto'], [/scuola/i, 'scuola']].forEach(([re, area]) => { const k = (GC.cals || []).find(x => re.test(x.name)); if(k && !c.cals.some(x => x.id === k.id)){ c.cals.push({id:k.id, name:k.name, area}); added.push(k.name); } });
        c.auto2 = c.auto3 = true; put('meta', c);
        if(added.length) toast('Collegati: ' + added.join(', ')); else if(!c.cals.length){ go('impostazioni'); toast('Scegli quali calendari mostrare'); }
      }
      render();
    },
    error_callback: e => toast('Accesso Google annullato'),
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
  if(GC.cache[key] || GC.loading[key]) return;
  GC.loading[key] = true;
  const tMin = parseD(from).toISOString(), tMax = parseD(to).toISOString();
  Promise.all(c.cals.map(cal => gget(`calendars/${encodeURIComponent(cal.id)}/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(tMin)}&timeMax=${encodeURIComponent(tMax)}`)
    .then(j => (j.items || []).filter(e => e.status !== 'cancelled').map(e => gcalMap(e, cal)))))
    .then(r => { GC.cache[key] = r.flat(); delete GC.loading[key]; render(); })
    .catch(e => { delete GC.loading[key]; GC.cache[key] = []; if(e.message !== 'scaduto') toast(e.message); render(); });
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
  const seen = new Set(), out = [];
  Object.values(GC.cache).forEach(list => list.forEach(g => {
    if(d < g.from || d > g.to || seen.has(g.gid + g.cal)) return; seen.add(g.gid + g.cal);
    out.push(Object.assign({}, g, {start:d === g.from ? g.start : '', end:d === g.from ? g.end : '', d}));
  }));
  return out;
}
function gcalBtn(){
  const c = gcfg();
  if(!c.clientId) return '';
  if(gcalLive()) return `<span class="chip" title="Google Calendar collegato fino alle ${hm(new Date(GC.exp))}" data-act="gcalRefresh">● Google</span>`;
  return `<button class="btn" data-act="gcalConnect" title="Mostra gli eventi di Google Calendar">↻ Google Calendar</button>`;
}
ACT.gcalConnect = () => gcalConnect();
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
  ['scout', /\b(scout\w*|osservazione|scout manager)\b/i],
  ['scuola', /\b(sm|scuola media|scuola|collegio docenti|plenum)\b/i],
  ['scuola', new RegExp('\\b(' + CLASSES.join('|') + '|sostegno|docente di sostegno|verific\\w*|allievo|allieva|allievi|classe|consiglio di classe|giudiz\\w*|genitori|direzione|sede)\\b', 'i')],
  ['famiglia', /\b(valentina|gloria|giulia|bimbe|famiglia|casa|nonn[aio]|zi[aoe]|cpl|compleanno|dentista|igienista|pediatra|medico|dottore|ortodontista)\b/i],
];
function guessArea(t){ for(const [a, re] of GUESS) if(re.test(t)) return a; return 'altro'; }
function quickAdd(text){
  text = text || '';
  const t = today(), wdN = n => { const d = parseD(t); const w = (d.getDay() + 6) % 7; return addD(t, (n - w + 7) % 7 || 7); };
  const quick = [['', 'Senza data'], [t, 'Oggi'], [addD(t, 1), 'Domani'], [wdN(4), 'Venerdì'], [wdN(0), 'Lunedì'], [addD(t, 7), 'Tra 1 settimana']];
  modal(`<form><h2 style="margin-top:0">Da fare</h2>
    <label class="fld"><textarea name="title" rows="2" required placeholder="es. Scrivere alla docente di sostegno per l'allievo di 2C" style="min-height:56px">${esc(text)}</textarea></label>
    <div class="chips" id="qa-area">${AREA_KEYS.map(k => `<span class="chip" data-act="qaArea" data-a="${k}"><span class="dot" style="--c:${areaVar(k)}"></span>${esc(AREAS[k].n)}</span>`).join('')}</div>
    <input type="hidden" name="area" value="altro">
    <div class="chips" id="qa-date" style="margin-top:10px">${quick.map(([d, n]) => `<span class="chip" data-act="qaDate" data-d="${d}">${n}</span>`).join('')}<input type="date" name="date" style="width:auto;padding:3px 8px"></div>
    <p class="small muted">L'ambito si sceglie da solo dalle parole che scrivi (classe, Nikolas, CAS, U16…): toccalo per cambiarlo. Invio per salvare.</p>
    <div class="row"><button type="button" class="btn sm ghost" data-act="qaMore">Più dettagli…</button><span class="grow"></span><button type="button" class="btn" data-act="close">Annulla</button><button class="btn pri">Salva</button></div></form>`, fd => {
    put('deadlines', {title:fd.title.trim().replace(/\s+/g, ' '), area:fd.area, date:fd.date, note:'', done:false, check:[]}); toast('Aggiunto ai «Da fare»');
  });
  const ta = $('#mbox textarea'), f = $('#mbox form'); let manual = false;
  const paint = () => { const a = f.area.value; $$('#qa-area .chip').forEach(c => c.classList.toggle('off', c.dataset.a !== a)); $$('#qa-date .chip').forEach(c => c.classList.toggle('off', c.dataset.d !== f.date.value)); };
  const auto = () => { if(!manual){ f.area.value = guessArea(ta.value); paint(); } };
  ta.addEventListener('input', auto); f.date.addEventListener('change', paint);
  ta.addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); f.requestSubmit(); } });
  ACT.qaArea = d => { manual = true; f.area.value = d.a; paint(); };
  ACT.qaDate = d => { f.date.value = d.d; paint(); };
  ACT.qaMore = () => { const fd = Object.fromEntries(new FormData(f)); editDeadline(null, {title:fd.title, area:fd.area, date:fd.date}); };
  auto(); paint(); ta.focus();
}
ACT.quick = () => quickAdd();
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
function vSettings(){
  const n = COLLS.reduce((a, c) => a + all(c).length, 0);
  return `<h1>Impostazioni</h1>
    <div class="card"><h3 style="margin-top:0">Account</h3><p>Collegato come <b>${esc(AUTH.email)}</b>. Stato: ${syncText()}</p>
      <p class="small muted">Database: ${esc(dbURL())}<br>${n} elementi salvati.</p>
      <div class="row"><button class="btn" data-act="sync">Sincronizza ora</button><button class="btn bad" data-act="logout">Esci da questo dispositivo</button></div>
      <p class="small muted">«Esci» cancella anche la copia dei dati su questo dispositivo (i dati restano nel cloud).</p></div>
    ${gcalSettings()}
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
        if(ok && !D.meta.seed) seed();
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
if(AUTH.uid && CFG.apiKey){ flush().then(() => pull()).then(ok => { if(ok){ if(!D.meta.seed) seed(); render(); } }); }
if('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
