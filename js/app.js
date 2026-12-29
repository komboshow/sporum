{
"use strict";
const LS = 'sporum.v1';
const KINDS = [['Ağırlık',5,'🏋️'],['Kardiyo',7,'❤️'],['Koşu',9.8,'🏃'],['Bisiklet',7.5,'🚴'],['Yüzme',7,'🏊'],['HIIT',8,'⚡'],['Futbol / basket',7,'⚽'],['Yoga / pilates',3,'🧘'],['Diğer',5,'✨']];
const emoOf = l => l.type === 'yuruyus' ? '🚶' : ((KINDS.find(k => k[0] === l.kind) || KINDS[KINDS.length-1])[2]);
const WALK_MET = 3.5;
const DAYS = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz']; // gösterim sırası; getDay değerleri 1..6,0
const DOW = [1,2,3,4,5,6,0];
const BLANK = () => ({v:1, start:'', goals:{spor:150, walk:210, days:[1,3,5]}, profile:{height:0, target:0}, logs:[], weights:[], excused:{}, plans:[],
  meals:[], favs:[], water:{}, body:[], nut:{kcal:0, protein:0, water:2500, sex:'', age:0, act:1.375, pace:0}});
const SLOTS = [['kahvalti','Kahvaltı','🍳'],['ogle','Öğle','🥗'],['aksam','Akşam','🍲'],['ara','Ara öğün','🍎']];
const ACTS = [[1.2,'Az hareketli (masa başı, spor yok)'],[1.375,'Hafif (haftada 1–3 gün spor)'],[1.55,'Orta (haftada 3–5 gün spor)'],[1.725,'Çok (haftada 6–7 gün yoğun spor)']];
const PACES = [[-500,'Kilo vermek (~0,5 kg/hafta)'],[-250,'Yavaş kilo vermek (~0,25 kg/hafta)'],[0,'Kilomu korumak'],[250,'Yavaş kilo almak (kas için)']];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2,'0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const weekStart = s => { const d = parse(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const nf = new Intl.NumberFormat('tr-TR', {maximumFractionDigits:1});
const nf0 = new Intl.NumberFormat('tr-TR', {maximumFractionDigits:0});
const dLong = s => parse(s).toLocaleDateString('tr-TR', {day:'numeric', month:'long', weekday:'long'});
const dShort = s => parse(s).toLocaleDateString('tr-TR', {day:'numeric', month:'short'});
const cap = s => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const withTimeout = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg || 'timeout')), ms); })]).finally(() => clearTimeout(t)); };

let data = null, calMonth = today().slice(0, 7), wRange = 90, logFilter = 'all', logLimit = 8, nDay = today();
let ai = null, dict = null, dictTarget = null;   // yapay zekâ (yemek tahmini, js/platform.js) ve sesle yazma; yoksa null

/* ---------- veri doğrulama: yüklenen, eşitlenen ve geri yüklenen her veri buradan geçer ---------- */
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const numIn = (v, lo, hi, d = 0) => { v = Number(v); return Number.isFinite(v) && v >= lo && v <= hi ? v : d; };
const txt = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const daysOk = a => Array.isArray(a) ? [...new Set(a.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))] : [];
function cleanLog(l, i){
  if (!l || typeof l !== 'object' || !isDate(l.date) || (l.type !== 'spor' && l.type !== 'yuruyus')) return null;
  const min = Math.round(numIn(l.min, 1, 1440, 0)); if (!min) return null;
  const id = typeof l.id === 'string' && /^[\w-]{1,40}$/.test(l.id) ? l.id : 'x' + l.date + '-' + i;
  const o = {id, date: l.date, type: l.type, min, at: numIn(l.at, 0, 9e15, 0)};
  if (l.type === 'spor') o.kind = txt(l.kind, 40) || 'Diğer';
  const steps = Math.round(numIn(l.steps, 1, 200000, 0)); if (l.type === 'yuruyus' && steps) o.steps = steps;
  const note = txt(l.note, 200); if (note) o.note = note;
  if (l.type === 'spor' && Array.isArray(l.ex)) {
    const ex = l.ex.filter(e => e && typeof e === 'object').map(e => ({name: txt(e.name, 60),
      sets: (Array.isArray(e.sets) ? e.sets : []).filter(x => x && typeof x === 'object').map(x => ({r: Math.round(numIn(x.r, 1, 999, 0)), kg: Math.round(numIn(x.kg, -500, 1000, 0) * 100) / 100})).filter(x => x.r > 0)
    })).filter(e => e.name && e.sets.length);
    if (ex.length) o.ex = ex;
  }
  return o;
}
function migrate(raw){
  const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, out = BLANK();
  out.start = isDate(d.start) ? d.start : '';
  const g = d.goals && typeof d.goals === 'object' ? d.goals : {};
  out.goals = {spor: Math.round(numIn(g.spor, 0, 10000, 150)), walk: Math.round(numIn(g.walk, 0, 10000, 210)), days: daysOk(g.days)};
  if (!out.goals.days.length) out.goals.days = [1,3,5];
  const p = d.profile && typeof d.profile === 'object' ? d.profile : {};
  out.profile = {height: Math.round(numIn(p.height, 100, 250, 0)), target: Math.round(numIn(p.target, 30, 300, 0) * 10) / 10};
  const seen = new Set();
  out.logs = (Array.isArray(d.logs) ? d.logs : []).map(cleanLog).filter(Boolean).map((l, i) => { if (seen.has(l.id)) l.id += '-' + i; seen.add(l.id); return l; });
  const wm = new Map();
  (Array.isArray(d.weights) ? d.weights : []).forEach(w => { if (!w || !isDate(w.date)) return; const kg = Math.round(numIn(w.kg, 20, 400, 0) * 10) / 10; if (kg) wm.set(w.date, {date: w.date, kg, at: numIn(w.at, 0, 9e15, 0)}); });
  out.weights = [...wm.values()];
  if (d.excused && typeof d.excused === 'object') for (const k of Object.keys(d.excused)) if (isDate(k) && d.excused[k]) out.excused[k] = 1;
  out.plans = (Array.isArray(d.plans) ? d.plans : []).filter(x => x && (isDate(x.from) || x.from === '0000-01-01')).map(x => ({from: x.from, days: daysOk(x.days)})).filter(x => x.days.length).sort((a,b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
  if (!out.plans.length) out.plans = [{from: '0000-01-01', days: [...out.goals.days]}];
  // beslenme
  const mseen = new Set();
  out.meals = (Array.isArray(d.meals) ? d.meals : []).map(cleanMeal).filter(Boolean).map((m, i) => { if (mseen.has(m.id)) m.id += '-' + i; mseen.add(m.id); return m; });
  out.favs = (Array.isArray(d.favs) ? d.favs : []).map(f => {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !/^[\w-]{1,40}$/.test(f.id)) return null;
    const items = (Array.isArray(f.items) ? f.items : []).map(cleanItem).filter(Boolean).slice(0, 40);
    return items.length ? {id: f.id, name: txt(f.name, 60) || items.map(x => x.name).join(', ').slice(0, 60), items} : null;
  }).filter(Boolean).slice(0, 50);
  if (d.water && typeof d.water === 'object') for (const k of Object.keys(d.water)) { const v = Math.round(numIn(d.water[k], 0, 20000, 0)); if (isDate(k) && v) out.water[k] = v; }
  const n = d.nut && typeof d.nut === 'object' ? d.nut : {};
  out.nut = {kcal: Math.round(numIn(n.kcal, 0, 10000, 0)), protein: Math.round(numIn(n.protein, 0, 1000, 0)), water: Math.round(numIn(n.water, 0, 20000, 2500)) || 2500,
    sex: n.sex === 'k' || n.sex === 'e' ? n.sex : '', age: Math.round(numIn(n.age, 10, 110, 0)), act: numIn(n.act, 1, 2.5, 1.375), pace: Math.round(numIn(n.pace, -1500, 1500, 0))};
  // vücut ölçüleri: tarih başına bir kayıt, cm
  const bm = new Map();
  (Array.isArray(d.body) ? d.body : []).forEach(x => { if (!x || typeof x !== 'object' || !isDate(x.date)) return; const o = {date: x.date, at: numIn(x.at, 0, 9e15, 0)}; let n = 0;
    for (const k of ['waist','chest','hips','arm','thigh','neck']) { const v = Math.round(numIn(x[k], 10, 300, 0) * 10) / 10; if (v) { o[k] = v; n++; } }
    if (n) bm.set(x.date, o); });
  out.body = [...bm.values()];
  // bu sürümün tanımadığı üst düzey alanlar (daha yeni bir sürümün eklediği) olduğu gibi korunur, silinmez
  for (const k of Object.keys(d)) if (!(k in out) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = clone(d[k]);
  return out;
}
const KNOWN = Object.keys(BLANK());
// veriyi bu sayfanın daha yeni bir sürümü kaydetmişse, eski sayfa üstüne yazmasın
const SCHEMA = 1;
const isNewer = d => !!(d && typeof d === 'object' && Number(d.v) > SCHEMA);
let newer = false;
const r1 = v => Math.round(v * 10) / 10;
function cleanItem(x){
  if (!x || typeof x !== 'object') return null;
  const o = {name: txt(x.name, 60), g: Math.round(numIn(x.g, 0, 5000, 0)), kcal: Math.round(numIn(x.kcal, 0, 5000, 0)), p: r1(numIn(x.p, 0, 1000, 0)), c: r1(numIn(x.c, 0, 1000, 0)), f: r1(numIn(x.f, 0, 1000, 0))};
  if (!o.name && !o.kcal) return null;
  if (!o.name) o.name = 'Yiyecek';
  return o;
}
function cleanMeal(m, i){
  if (!m || typeof m !== 'object' || !isDate(m.date)) return null;
  const items = (Array.isArray(m.items) ? m.items : []).map(cleanItem).filter(Boolean).slice(0, 40);
  if (!items.length) return null;
  const id = typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id) ? m.id : 'm' + m.date + '-' + i;
  const o = {id, date: m.date, slot: SLOTS.some(s => s[0] === m.slot) ? m.slot : 'ara', items, at: numIn(m.at, 0, 9e15, 0)};
  const note = txt(m.note, 200); if (note) o.note = note;
  return o;
}
const parseJSON = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

/* üç yönlü birleştirme: b = ortak taban, l = bu cihaz, r = sunucu. Bu cihazda değişmeyen her şey sunucudan gelir. */
function mergeData(b, l, r){
  const J = JSON.stringify, out = BLANK();
  for (const k of ['v','start','goals','profile','plans','nut']) out[k] = clone(J(l[k]) === J(b[k]) ? r[k] : l[k]);
  const list = (name, key) => {
    const B = new Map(b[name].map(x => [key(x), x])), L = new Map(l[name].map(x => [key(x), x])), R = new Map(r[name].map(x => [key(x), x])), res = [];
    for (const k of new Set([...R.keys(), ...L.keys(), ...B.keys()])) { const v = J(L.get(k)) === J(B.get(k)) ? R.get(k) : L.get(k); if (v) res.push(clone(v)); }
    return res;
  };
  out.logs = list('logs', x => x.id); out.weights = list('weights', x => x.date);
  for (const k of new Set([...Object.keys(r.excused), ...Object.keys(l.excused), ...Object.keys(b.excused)])) {
    if (l.excused[k] === b.excused[k] ? r.excused[k] : l.excused[k]) out.excused[k] = 1;
  }
  out.meals = list('meals', x => x.id); out.favs = list('favs', x => x.id); out.body = list('body', x => x.date);
  for (const k of new Set([...Object.keys(r.water), ...Object.keys(l.water), ...Object.keys(b.water)])) {
    const v = l.water[k] === b.water[k] ? r.water[k] : l.water[k]; if (v) out.water[k] = v;
  }
  // tanınmayan alanlar da aynı kuralla birleşir
  for (const k of new Set([...Object.keys(r), ...Object.keys(l), ...Object.keys(b)])) {
    if (KNOWN.includes(k)) continue;
    const v = J(l[k]) === J(b[k]) ? r[k] : l[k]; if (v !== undefined) out[k] = clone(v);
  }
  return out;
}

/* ---------- depolama: claude.ai'de hesaba (telefon + bilgisayar aynı), başka yerde bu tarayıcıya ---------- */
const Store = {
  kind: 'local', ref: null, ready: false, remote: undefined, retry: 0,
  async init(onSlow){
    if (this.ready) return;
    if (window.claude && typeof window.claude.use === 'function') {
      const slow = setTimeout(onSlow, 8000);
      try {
        // süre sınırı: cevap hiç gelmezse "Tekrar dene" düğmesi çıksın (use() memoize, yeniden denemek ucuz)
        const db = await withTimeout(window.claude.use('db'), 45000);   // null: oturum kapalı ya da db yok → bu tarayıcı
        if (db) {
          const user = await withTimeout(window.claude.use('user'), 20000);
          const id = user && await withTimeout(user.id(), 20000);
          if (!id) throw new Error('kimlik yok');           // db var ama kimlik yok: sessizce yerele düşme
          this.ref = db.doc('data/users/' + id + '/sporum'); this.kind = 'db';
        }
      } finally { clearTimeout(slow); }
    }
    this.ready = true;
  },
  async load(){
    if (this.kind === 'db') {
      const snap = await withTimeout(this.ref.get(), 10000);
      const cached = !!(snap.metadata && snap.metadata.fromCache);
      if (!snap.exists && cached) throw new Error('offline');
      const json = snap.exists ? snap.data().json : null;
      if (!cached) this.remote = json;
      return json;
    }
    try { return localStorage.getItem(LS); } catch { return null; }
  },
  async fresh(){
    // sunucudaki güncel hali; önbellekten geldiyse bilinmiyor say
    try { const s = await withTimeout(this.ref.get(), 10000); if (!(s.metadata && s.metadata.fromCache)) this.remote = s.exists ? s.data().json : null; } catch {}
    return this.remote;
  },
  watch(fn){
    if (this.kind !== 'db') return;
    const sub = () => {
      try {
        this.ref.onSnapshot(s => {
          this.retry = 0;
          // önbellekten gelen görüntü sunucuyla eşit olduğunu kanıtlamaz: durumu "eşit" yapma
          if (s.metadata && (s.metadata.hasPendingWrites || s.metadata.fromCache)) return;
          if (!saving && !newer) setSync('ok');
          fn(s.exists ? s.data().json : null);
        }, () => { setSync('lost'); setTimeout(sub, Math.min(60000, 2000 * 2 ** this.retry++)); });
      } catch { setSync('lost'); setTimeout(sub, Math.min(60000, 2000 * 2 ** this.retry++)); }
    };
    sub();
  }
};
function setSync(st){
  const m = {ok: 'Hesabına kaydedildi · cihazlar eşit', saving: 'Kaydediliyor…', lost: 'Eşitleme koptu, yeniden bağlanıyor…', err: 'Son kayıt yapılamadı', local: 'Bu tarayıcıya kaydediliyor', off: 'Bağlantı yok',
    bad: 'Kayıtlı veri okunamadı', newer: 'Sayfanın yeni sürümü var · yenile'};
  const el = $('sync'); el.textContent = m[st] || st; el.classList.toggle('bad', ['lost','err','off','bad','newer'].includes(st));
}

let base = null, saving = false, pendingRemote = false, queue = Promise.resolve();
// kullanıcıya gösterilecek mesajı taşıyan hata
const userErr = msg => Object.assign(new Error(msg), {userMsg: msg});
const NEWER_MSG = 'Bu veriler sayfanın daha yeni bir sürümüyle kaydedilmiş. Üzerine yazılmaması için kayıt kapalı; sayfayı yenile.';
function markNewer(){ newer = true; setSync('newer'); }
async function doSave(){
  saving = true;
  try {
    if (newer) throw userErr(NEWER_MSG);
    if (!data.start) data.start = today();
    if (Store.kind === 'db') {
      setSync('saving');
      const remote = await Store.fresh();
      if (remote === undefined) throw userErr('Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
      if (remote !== null && remote !== base) {
        const r = parseJSON(remote);
        if (isNewer(r)) { markNewer(); throw userErr(NEWER_MSG); }
        data = mergeData(migrate(parseJSON(base)), data, migrate(r));
      }
      const str = JSON.stringify(data);
      try { await withTimeout(Store.ref.set({json: str, updated: Date.now()}), 15000); }
      catch (e) {
        const c = String(e && (e.code || e.message) || '');
        if (/permission|denied|not_granted|forbidden/i.test(c)) throw userErr('Bu sayfada kayıt yapma yetkin yok. Sayfanın sahibinden düzenleme izni iste.');
        throw userErr('Kaydedilemedi (sunucu cevap vermedi). İnternet bağlantını kontrol edip tekrar dene.');
      }
      base = str; Store.remote = str; setSync('ok');
    } else {
      // başka bir sekme yazdıysa önce onunla birleştir, sonra yaz
      let cur = null; try { cur = localStorage.getItem(LS); } catch {}
      if (cur && cur !== base) {
        const r = parseJSON(cur);
        if (isNewer(r)) { markNewer(); throw userErr(NEWER_MSG); }
        if (r) data = mergeData(migrate(parseJSON(base)), data, migrate(r));
      }
      const str = JSON.stringify(data);
      try { localStorage.setItem(LS, str); }
      catch { throw userErr('Bu tarayıcıya kaydedilemedi: depolama dolu ya da gizli pencerede kayıt kapalı. Yedeği kopyalayıp yer aç.'); }
      base = str;
      dispatchEvent(new CustomEvent('sporum:saved', {detail: {json: str}}));
    }
  } catch (e) { if (Store.kind === 'db' && !newer) setSync('err'); throw e; }
  finally { saving = false; if (!$('dlg').open) setTimeout(applyRemote, 0); }
}
// kayıtlar sırayla, biri bitmeden diğeri başlamaz
const persist = () => { const run = queue.then(doSave); queue = run.catch(() => {}); return run; };
function onRemote(json){
  Store.remote = json;
  if (!data || json == null || json === base) return;
  if ($('dlg').open || saving) { pendingRemote = true; return; }
  applyRemote();
}
function applyRemote(){
  pendingRemote = false;
  const json = Store.remote;
  if (!data || saving || json == null || json === base) return;
  if ($('dlg').open) { pendingRemote = true; return; }
  const r = parseJSON(json); if (!r) return;
  if (isNewer(r)) { markNewer(); return; }
  data = mergeData(migrate(parseJSON(base)), data, migrate(r)); base = json;
  if (!$('goalForm').contains(document.activeElement)) renderGoals();
  render();
}

/* ---------- hesaplar ---------- */
/* hesap önbelleği: her render'da bir kez kurulur; veri değişince (change, render) sıfırlanır.
   Hareket geçmişi, sıralı tartılar ve takip başlangıcı her seferinde tüm kayıtları taramasın. */
let IDX = null;
const dirtyIdx = () => { IDX = null; };
function idx(){
  if (IDX && IDX.d === data) return IDX;
  const ex = new Map();
  let start = data.start || today();
  for (const l of data.logs) {
    if (l.date < start) start = l.date;     // geriye dönük girilen kayıtlar da takibe dahil
    if (l.type !== 'spor' || !l.ex) continue;
    for (const e of l.ex) { const k = exKey(e.name); if (!ex.has(k)) ex.set(k, []); ex.get(k).push({date: l.date, at: l.at || 0, id: l.id, sets: e.sets}); }
  }
  for (const a of ex.values()) a.sort((a,b) => a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.at - b.at);
  const w = [...data.weights].sort((a,b) => a.date < b.date ? -1 : 1);
  return IDX = {d: data, ex, w, start};
}
const startDay = () => idx().start;
const lastKg = (upTo) => { const w = idx().w; for (let i = w.length - 1; i >= 0; i--) if (!upTo || w[i].date <= upTo) return w[i].kg; return 0; };
const metOf = l => l.type === 'yuruyus' ? WALK_MET : ((KINDS.find(k => k[0] === l.kind) || KINDS[KINDS.length-1])[1]);
const kcalOf = l => { const kg = lastKg(l.date) || lastKg(); return kg ? Math.round(metOf(l) * kg * l.min / 60) : 0; };
const logsOn = s => data.logs.filter(l => l.date === s);
const sporOn = s => data.logs.some(l => l.date === s && l.type === 'spor');
function weekStats(ws){
  const we = addDays(ws, 6), list = data.logs.filter(l => l.date >= ws && l.date <= we);
  const spor = list.filter(l => l.type === 'spor').reduce((a,l) => a + l.min, 0);
  const walk = list.filter(l => l.type === 'yuruyus').reduce((a,l) => a + l.min, 0);
  const days = new Set(list.filter(l => l.type === 'spor').map(l => l.date)).size;
  const kcal = list.reduce((a,l) => a + kcalOf(l), 0);
  return {spor, walk, days, kcal};
}
// spor günleri değişince eski haftalar eski plana göre değerlendirilir
const isPlanned = s => { let p = data.plans[0]; for (const x of data.plans) if (x.from <= s) p = x; return p.days.includes(parse(s).getDay()); };
// o hafta gereken spor günü: başlangıçtan sonraki planlı günler eksi izinli işaretlenenler
const weekNeed = ws => { const st = startDay(); return Array.from({length:7}, (_,i) => addDays(ws, i)).filter(s => s >= st && isPlanned(s) && !data.excused[s]).length; };
const weekMet = ws => { const n = weekNeed(ws); return n === 0 ? null : weekStats(ws).days >= n; };
function dayState(s){
  const t = today(), start = startDay();
  if (sporOn(s)) return 'done';
  if (data.excused[s]) return 'excused';
  const planned = isPlanned(s);
  if (planned && s < t && s >= start) return 'miss';
  if (planned && s >= t) return 'plan';
  if (data.logs.some(l => l.date === s && l.type === 'yuruyus')) return 'walk';
  return '';
}
function weekStreak(){
  // hedef: haftada en az "spor günlerim" kadar gün spor. Bu hafta tutmuşsa sayılır, tutmamışsa bozulmaz.
  // tamamen izinli haftalar (tatil, hastalık) seriyi ne artırır ne bozar.
  let ws = weekStart(today()), n = 0;
  if (weekMet(ws)) n++;
  ws = addDays(ws, -7);
  const start = weekStart(startDay());
  while (ws >= start) { const m = weekMet(ws); if (m === false) break; if (m) n++; ws = addDays(ws, -7); }
  return n;
}
function dayStreak(){
  // üst üste kaçırılmayan spor günü sayısı (izinli günler seriyi bozmaz)
  let s = today(), n = 0, guard = 0;
  if (dayState(s) !== 'done') s = addDays(s, -1);
  while (guard++ < 1000) {
    const st = dayState(s);
    if (st === 'done') n++;
    else if (st === 'miss') break;
    if (s <= startDay()) break;
    s = addDays(s, -1);
  }
  return n;
}
function bestWeekStreak(){
  if (!data.logs.length) return 0;
  const first = weekStart(data.logs.reduce((a,l) => l.date < a ? l.date : a, today()));
  let ws = first, run = 0, best = 0;
  const end = weekStart(today());
  while (ws <= end) { const m = weekMet(ws); if (m) best = Math.max(best, ++run); else if (m === false && ws !== end) run = 0; ws = addDays(ws, 7); }
  return best;
}

/* ---------- hareket ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ringPrev = [0, 0, 0];
let barsShown = false;
const grow = () => requestAnimationFrame(() => requestAnimationFrame(() => {
  document.querySelectorAll('[data-da]').forEach(el => { el.setAttribute('stroke-dasharray', el.dataset.da); el.removeAttribute('data-da'); });
  document.querySelectorAll('[data-w]').forEach(el => { el.style.width = el.dataset.w; el.removeAttribute('data-w'); });
}));
function confetti(n = 120){
  if (calm) return;
  const c = document.createElement('canvas'), W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  c.className = 'fx'; c.width = W * dpr; c.height = H * dpr; document.body.appendChild(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const cols = ['#ff5a36','#1f45e0','#14b8a6','#ffd166','#a855f7','#f43f5e'];
  const ps = Array.from({length: n}, (_, i) => { const a = -Math.PI/2 + (Math.random() - .5) * 1.5, v = 8 + Math.random() * 8;
    return {x: W/2, y: H * .7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - .5) * .3, s: 6 + Math.random() * 6, c: cols[i % cols.length]}; });
  const t0 = performance.now();
  const f = now => { const age = now - t0; g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, Math.min(1, (3200 - age) / 600));
    for (const p of ps) { p.vy += .25; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s/2, -p.s/4, p.s, p.s/2); g.restore(); }
    if (age < 3200) requestAnimationFrame(f); else c.remove(); };
  requestAnimationFrame(f);
}
function pop(text, from){
  if (calm) return;
  let r = (from || $('qSpor')).getBoundingClientRect();
  if (!r.width) r = {left: innerWidth / 2, width: 0, top: innerHeight / 2};   // düğme başka sekmede
  const el = document.createElement('div');
  el.className = 'pop'; el.textContent = text; el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = r.top + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
}

/* ---------- çizim ---------- */
function ringSVG(p, color, i){
  const R = 48, C = 2 * Math.PI * R, len = Math.min(1, Math.max(0, p)) * C, from = calm ? len : ringPrev[i];
  ringPrev[i] = len;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="13"/>
    <circle class="arc" cx="60" cy="60" r="${R}" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="${len < .5 ? 'butt' : 'round'}" stroke-dasharray="${from.toFixed(1)} ${C.toFixed(1)}" data-da="${len.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/>
    <text x="60" y="68" text-anchor="middle" fill="#fff" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="26">%${Math.round(p*100)}</text></svg>`;
}
/* sekmeler: tek sayfa, dört bölüm */
let tab = 'bugun';
function renderHead(){
  const t = today(), k = data ? dayTot(t).kcal : 0, g = data ? data.nut.kcal : 0, w = data ? weekStats(weekStart(t)) : null;
  const cur = data ? lastKg() : 0, tg = data ? data.profile.target : 0;
  const H = {bugun: ['Spor Takip', cap(dLong(t))],
    beslenme: ['Beslenme', !g ? 'Günlük kalori hedefini gir, kalanını göstereyim.' : k > g ? `Bugün hedefini ${nf0.format(k - g)} kcal geçtin.` : `Bugün ${nf0.format(g - k)} kcal hakkın var.`],
    antrenman: ['Antrenman', w ? `Bu hafta ${w.days} gün, ${nf0.format(w.spor)} dakika spor yaptın.` : ''],
    ilerleme: ['İlerleme', cur && tg ? (cur === tg ? 'Hedef kilondasın.' : `Hedef kilona ${nf.format(Math.abs(cur - tg))} kg var.`) : 'Kilonu ve hedefini gir, yolunu çizeyim.']}[tab];
  $('tabTitle').textContent = H[0]; $('dateLine').textContent = H[1];
}
function showTab(k){
  tab = k; document.body.dataset.tab = k;
  document.querySelectorAll('div[data-tab],section[data-tab]').forEach(e => { e.hidden = e.dataset.tab !== k; });
  $('nav').querySelectorAll('button').forEach(b => { if (b.dataset.go === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  renderHead(); scrollTo(0, 0);
}
/* hedef yolu: ilk tartıdan hedef kiloya çıkan dağ patikası */
const TRAIL = [[.08,.85],[.19,.78],[.31,.72],[.43,.60],[.56,.54],[.69,.38],[.80,.21]];
function trailAt(p){
  // Catmull-Rom: noktalardan geçen yumuşak eğri
  const n = TRAIL.length - 1, q = Math.max(0, Math.min(1, p)) * n, i = Math.min(n - 1, Math.floor(q)), u = q - i;
  const P = k => TRAIL[Math.max(0, Math.min(n, k))], a = P(i-1), b = P(i), c = P(i+1), d = P(i+2);
  return [0, 1].map(k => .5 * (2*b[k] + (c[k]-a[k])*u + (2*a[k]-5*b[k]+4*c[k]-d[k])*u*u + (3*b[k]-a[k]-3*c[k]+d[k])*u*u*u));
}
function etaShort(all, cur, tg){
  if (cur <= tg) return '';
  const tr = trendSlope(all), pl = tr ? null : planEta(cur, tg);
  const d = tr ? (tr.slope < -.005 ? Math.ceil((cur - tg) / -tr.slope) : 0) : pl && pl.days || 0;
  return d && d <= 1100 ? (tr ? 'Bu gidişle' : 'Kalori hedefine uyarsan') + ' tahmini varış: ' + monthTxt(addDays(today(), d)) : '';
}
function renderScene(){
  const svg = $('scene'), W = svg.clientWidth, H = svg.clientHeight;
  const all = idx().w, cur = all.length ? all[all.length-1].kg : 0, st = all.length ? all[0].kg : 0, tg = +data.profile.target || 0;
  const on = !!(cur && tg), full = st - tg, p = !on ? 0 : full ? Math.max(0, Math.min(1, (st - cur) / full)) : 1, left = Math.abs(cur - tg);
  const there = on && (full >= 0 ? cur <= tg : cur >= tg);
  $('sceneText').innerHTML = there ? `<div class="big">Zirvedesin!</div><p>${esc(nf.format(tg))} kg hedefine ulaştın.</p>`
    : on ? `<div class="big">${esc(nf.format(left))} kg</div><p><b>hedefine kaldı</b></p><p>${esc(etaShort(all, cur, tg) || `Hedefin ${nf.format(tg)} kg. Her tartı seni yolda ilerletir.`)}</p>`
    : `<div class="big">Yolun burada</div><p>${cur ? 'Hedef kilonu gir, zirveyi işaretleyeyim.' : 'İlk kilonu gir, başlangıç noktanı koyayım.'}</p><button type="button" data-scene="${cur ? 'hedef' : 'kilo'}">${cur ? 'Hedef kilomu gir' : 'Kilomu gir'}</button>`;
  svg.setAttribute('aria-label', on ? `Hedef yolu: ${nf.format(st)} kg ile başladın, şimdi ${nf.format(cur)} kg, hedef ${nf.format(tg)} kg.` : 'Hedef kiloya giden yol');
  if (!W) return;
  const f = v => v.toFixed(1), at = q => { const [x, y] = trailAt(q); return [x * W, y * H]; };
  const line = (a, b) => Array.from({length: 41}, (_, i) => at(a + (b - a) * i / 40).map(f).join(',')).join(' ');
  const poly = a => a.map(([x, y]) => f(x * W) + ',' + f(y * H)).join(' ');
  const mount = `0,${H} 0,${f(.89*H)} ${line(0, 1)} ${poly([[.85,.31],[.89,.36],[.94,.50],[1,.56],[1,1]])}`;
  const tree = (x, y, s) => `<g transform="translate(${f(x*W)} ${f(y*H)}) scale(${s})"><path d="M0-44 13-20H7L18 0H-18L-7-20H-13Z" fill="#0d1a57"/><path d="M0-44 13-20H7L18 0H0Z" fill="#0a1446"/></g>`;
  const cloud = (x, y, s) => `<path transform="translate(${f(x*W)} ${f(y*H)}) scale(${s})" d="M-46 12a14 14 0 0 1 4-27 22 22 0 0 1 41-6 17 17 0 0 1 28 12 11 11 0 0 1 3 21Z" fill="#fff" opacity=".75"/>`;
  const [sx, sy] = at(1), [mx, my] = at(p);
  let marks = '';
  if (on && full) {
    const n = Math.abs(full), step = n > 40 ? 10 : n > 12 ? 5 : n > 5 ? 2 : 1, dir = Math.sign(full);
    const lab = (q, t) => { const [x, y] = at(q); marks += `<circle cx="${f(x)}" cy="${f(y)}" r="4.5" fill="#fff"/><text x="${f(x)}" y="${f(y + 24)}" text-anchor="middle" font-size="13" font-weight="600" fill="#fff">${esc(nf.format(t))}</text>`; };
    if (p > .05) lab(0, st);
    for (let k = dir > 0 ? Math.ceil(st / step - 1) * step : Math.floor(st / step + 1) * step; dir > 0 ? k > tg : k < tg; k -= dir * step) { const q = (st - k) / full; if (q > .1 && q < .93) lab(q, k); }
  }
  const flag = `<g transform="translate(${f(sx)} ${f(sy)})"><path d="M0 2V-40" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M1-40Q15-47 27-38T${on ? 52 : 40}-38V-17Q38-11 27-17T1-18Z" fill="#ff5a36"/>${on ? `<text x="26" y="-23" text-anchor="middle" font-size="14" font-weight="700" fill="#fff" stroke="#a52c0e" stroke-width="2.5" paint-order="stroke">${esc(nf.format(tg))}</text>` : ''}</g>`;
  const hiker = on && !there ? `<g transform="translate(${f(mx)} ${f(my)})"><ellipse cy="1" rx="15" ry="3.5" fill="#0a1446" opacity=".45"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M1-17-6-1M1-17 5-9 9-1" stroke="#0d1a57" stroke-width="5"/><path d="M1-18 3-31" stroke="#ff5a36" stroke-width="9"/><path d="M4-29 13-21" stroke="#ff5a36" stroke-width="4"/><path d="M14-26 17 0" stroke="#fff" stroke-width="2"/></g><rect x="-10" y="-34" width="9" height="15" rx="4" fill="#ffc43d"/><circle cx="5" cy="-41" r="6" fill="#ffd9b8"/><path d="M-2-42a7 7 0 0 1 14 0Z" fill="#fff"/></g>` : '';
  const tip = on && !there ? `<g transform="translate(${f(Math.max(48, mx))} ${f(my - 68)})"><rect x="-38" y="-15" width="76" height="28" rx="14" fill="#fff"/><text y="4.5" text-anchor="middle" font-size="15" font-weight="700" fill="#111628">${esc(nf.format(cur))} kg</text></g>` : '';
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><linearGradient id="gSky" x2="0" y2="1"><stop stop-color="#1f45e0"/><stop offset="1" stop-color="#86b4ff"/></linearGradient>
    <linearGradient id="gMt" x2="0" y2="1"><stop stop-color="#3355d8"/><stop offset="1" stop-color="#14246e"/></linearGradient><clipPath id="cMt"><polygon points="${mount}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#gSky)"/><circle cx="${f(.62*W)}" cy="${f(.24*H)}" r="${f(H*.085)}" fill="#ffd166"/>
    ${W > 600 ? cloud(.93, .17, .8) + cloud(.52, .36, .6) : ''}
    <polygon fill="#7ba4fb" points="${poly([[0,.72],[.1,.6],[.17,.66],[.28,.5],[.38,.6],[.5,.44],[.62,.56],[.92,.4],[1,.46],[1,1],[0,1]])}"/>
    <polygon fill="#5580ee" points="${poly([[0,.8],[.08,.72],[.2,.7],[.34,.62],[.46,.52],[.6,.5],[1,.52],[1,1],[0,1]])}"/>
    <polygon points="${mount}" fill="url(#gMt)"/>
    <g clip-path="url(#cMt)"><polygon fill="#0d1a57" opacity=".38" points="${poly([[.8,.18],[1,.4],[1,1],[.76,1],[.81,.72],[.775,.5],[.805,.36]])}"/>
      <polygon fill="#fff" points="${poly([[.8,.15],[.72,.33],[.755,.315],[.772,.36],[.795,.31],[.815,.37],[.835,.31],[.87,.34]])}"/></g>
    <polyline points="${line(0, 1)}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${p > 0 ? `<polyline points="${line(0, p)}" fill="none" stroke="#ff5a36" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${tree(.9, .96, 1)}${tree(.95, .92, .8)}${tree(.62, .98, .75)}${marks}${flag}${hiker}${tip}`;
}
function renderToday(){
  const t = today(), ws = weekStart(t), label = {done:'gittim', miss:'gitmedim', plan:'plan', excused:'izinli', walk:'yürüdüm'}, icon = {miss:'✗', excused:'💤', walk:'🚶'};
  $('week').innerHTML = DAYS.map(d => `<div class="dn" aria-hidden="true">${d}</div>`).join('') + DAYS.map((_, i) => {
    const s = addDays(ws, i), st = dayState(s), e = st === 'done' ? emoOf(data.logs.find(l => l.date === s && l.type === 'spor')) : icon[st] || '';
    return `<button type="button" class="day ${st} ${s === t ? 'now' : ''}" data-d="${s}" aria-label="${esc(dLong(s))}${st ? ', ' + label[st] : ''}"${s === t ? ' aria-current="date"' : ''}>${parse(s).getDate()}${e ? `<span class="e" aria-hidden="true">${e}</span>` : ''}${st ? `<span class="t" aria-hidden="true">${label[st]}</span>` : ''}</button>`; }).join('');
  const x = dayTot(t), n = data.nut, wc = data.water[t] || 0, wg = n.water || 2500;
  const bar = (l, v, g, u, c) => `<div class="mbar"><div class="row" style="justify-content:space-between;gap:6px"><span>${l}</span><span><b>${nf0.format(v)}</b>${g ? ` / ${nf0.format(g)}` : ''} ${u}</span></div><div class="pbar" style="margin:0" aria-hidden="true"><i style="width:${g ? Math.min(100, v / g * 100) : 0}%;background:${c}"></i></div></div>`;
  $('tNut').innerHTML = `<div class="tk"><span class="num">${nf0.format(x.kcal)}</span><span class="muted">${n.kcal ? `/ ${nf0.format(n.kcal)} kcal` : 'kcal'}</span></div>
    <div class="macro">${bar('Protein', x.p, n.protein, 'g', 'var(--hot)')}${bar('Su', wc, wg, 'ml', '#38bdf8')}</div>
    <div class="row" style="margin-top:14px"><button type="button" class="mini" data-tw>💧 +250 ml su</button><button type="button" class="mini" data-go2="beslenme">Öğünlerimi gör</button></div>`;
}
function renderHero(){
  const t = today(), ws = weekStart(t), w = weekStats(ws), g = data.goals, need = weekNeed(ws);
  renderHead(); renderScene(); renderToday();
  $('rings').innerHTML = [
    [w.spor / (g.spor || 1), 'var(--hot)', `${w.spor}<small style="font-size:16px"> / ${g.spor} dk</small>`, '🏋️ Bu hafta spor'],
    [w.walk / (g.walk || 1), '#5eead4', `${w.walk}<small style="font-size:16px"> / ${g.walk} dk</small>`, '🚶 Bu hafta yürüyüş'],
    [need ? w.days / need : 1, '#ffd166', `${w.days}<small style="font-size:16px"> / ${need} gün</small>`, '📅 Spora gittiğim gün']
  ].map(([p,c,v,l], i) => `<div class="ring ${p >= 1 ? 'full' : ''}">${ringSVG(p,c,i)}<b>${v}</b><div class="lbl">${l}</div></div>`).join('');
  grow();
  const st = dayState(t), planned = isPlanned(t);
  const todayLogs = logsOn(t), tMin = todayLogs.reduce((a,l) => a + l.min, 0);
  let m;
  if (st === 'done') m = `💪 Bugün spor yaptın: <strong>${tMin} dk</strong> hareket. Eline sağlık.`;
  else if (st === 'excused') m = '💤 Bugünü izinli işaretledin. Dinlen, seri bozulmaz.';
  else if (planned) m = `🔥 Bugün <strong>spor günü</strong>. Gittiğinde 🏋️ Spor düğmesine bas, takvimde işaretlensin.`;
  else if (todayLogs.length) m = `👏 Bugün <strong>${tMin} dk</strong> hareket ettin. Spor günü değil, keyfine bak.`;
  else m = '☕ Bugün dinlenme günü. Kısa bir yürüyüş de sayılır.';
  const left = Math.max(0, g.spor - w.spor);
  const dLeft = 7 - ((parse(t).getDay() + 6) % 7) - 1;
  if (left > 0 && st !== 'excused') m += ` Haftalık spor hedefine <strong>${left} dk</strong> kaldı${dLeft ? `, haftanın bitmesine ${dLeft} gün var` : ', hafta bugün bitiyor'}.`;
  else if (w.spor >= g.spor && g.spor) m += ' 🎉 Bu haftanın spor hedefi tamam.';
  const eat = Math.round(dayTot(t).kcal), kg = data.nut.kcal;
  if (kg && eat) m += eat <= kg ? ` 🍽️ Bugün <strong>${nf0.format(kg - eat)} kcal</strong> hakkın kaldı.` : ` 🍽️ Bugün kalori hedefini <strong>${nf0.format(eat - kg)} kcal</strong> aştın.`;
  $('msg').innerHTML = m;
}
function renderCal(){
  const [y, mo] = calMonth.split('-').map(Number);
  const first = new Date(y, mo-1, 1), n = new Date(y, mo, 0).getDate(), lead = (first.getDay() + 6) % 7, t = today();
  $('calTitle').textContent = '📅 ' + cap(first.toLocaleDateString('tr-TR', {month:'long', year:'numeric'}));
  const label = {done:'gittim', miss:'gitmedim', plan:'plan', excused:'izinli', walk:'yürüdüm'};
  const icon = {miss:'✗', excused:'💤', walk:'🚶'};
  let h = DAYS.map(d => `<div class="dn" aria-hidden="true">${d}</div>`).join('') + '<div class="day out"></div>'.repeat(lead);
  for (let d = 1; d <= n; d++) {
    const s = `${y}-${pad(mo)}-${pad(d)}`, st = dayState(s);
    const walked = st !== 'walk' && data.logs.some(l => l.date === s && l.type === 'yuruyus');
    const e = st === 'done' ? emoOf(data.logs.find(l => l.date === s && l.type === 'spor')) : icon[st] || '';
    h += `<button type="button" class="day ${st} ${s === t ? 'now' : ''}" data-d="${s}" aria-label="${esc(dLong(s))}${st ? ', ' + label[st] : ''}${walked ? ', yürüyüş de var' : ''}"${s === t ? ' aria-current="date"' : ''}>${d}${e ? `<span class="e" aria-hidden="true">${e}</span>` : ''}${st ? `<span class="t" aria-hidden="true">${label[st]}</span>` : ''}${walked ? '<span class="w"></span>' : ''}</button>`;
  }
  $('cal').innerHTML = h;
  // ay özeti
  const mk = calMonth, monthDays = Array.from({length:n}, (_,i) => `${mk}-${pad(i+1)}`);
  const past = monthDays.filter(s => s <= t && s >= startDay());
  const planned = past.filter(s => isPlanned(s) && !data.excused[s]);
  const went = planned.filter(sporOn).length;
  const extra = past.filter(s => sporOn(s) && !isPlanned(s)).length;
  const ml = data.logs.filter(l => l.date.startsWith(mk));
  const sMin = ml.filter(l => l.type === 'spor').reduce((a,l) => a + l.min, 0), wMin = ml.filter(l => l.type === 'yuruyus').reduce((a,l) => a + l.min, 0);
  const kcal = ml.reduce((a,l) => a + kcalOf(l), 0);
  const rate = planned.length ? Math.round(went / planned.length * 100) : null;
  $('monTitle').textContent = '🗓️ ' + cap(first.toLocaleDateString('tr-TR', {month:'long'}));
  $('monFigs').innerHTML = [
    [rate === null ? '—' : '%' + rate, `devam (${went}/${planned.length} gün)`, rate === null ? '' : rate >= 80 ? 'pos' : rate < 50 ? 'neg' : ''],
    [extra, 'ekstra spor günü', ''],
    [`${nf0.format(sMin)}<small> dk</small>`, 'spor', 'hot'],
    [`${nf0.format(wMin)}<small> dk</small>`, 'yürüyüş', 'pos'],
    [kcal ? `~${nf0.format(kcal)}` : '—', 'kcal (tahmini)', '']
  ].map(([v,l,c]) => `<div class="fig"><div class="num ${c}">${v}</div><span>${l}</span></div>`).join('');
  const ws = weekStreak(), ds = dayStreak(), best = Math.max(bestWeekStreak(), ws);
  $('streakFigs').innerHTML = [
    [(ws ? '🔥' : '') + ws, 'hafta üst üste hedef', 'hot'], [(ds ? '⚡' : '') + ds, 'spor günü kaçırmadan', ''], [(best ? '🏆' : '') + best, 'en iyi haftalık seri', '']
  ].map(([v,l,c]) => `<div class="fig"><div class="num ${c}">${v}</div><span>${l}</span></div>`).join('');
}
function renderBars(){
  const end = weekStart(today()), total = data.goals.spor + data.goals.walk;
  const w0 = weekStart(startDay()), weeks = Array.from({length:8}, (_,i) => addDays(end, -7 * (7 - i))).filter(w => w >= w0 || w === end);
  $('barsTitle').textContent = weeks.length > 1 ? `📊 Son ${weeks.length} hafta` : '📊 Bu haftanın dakikaları';
  const st = weeks.map(weekStats), max = Math.max(total * 1.15, ...st.map(s => s.spor + s.walk), 1);
  $('bars').innerHTML = weeks.map((ws, i) => {
    const s = st[i];
    return `<div class="bar"><span class="muted">${ws === end ? 'Bu hafta' : esc(dShort(ws))}</span>
      <div class="tr" role="img" aria-label="${s.spor} dk spor, ${s.walk} dk yürüyüş"><div class="s" style="width:${barsShown || calm ? s.spor/max*100 : 0}%" data-w="${s.spor/max*100}%"></div><div class="y" style="width:${barsShown || calm ? s.walk/max*100 : 0}%" data-w="${s.walk/max*100}%"></div>${total ? `<div class="goal" style="left:${total/max*100}%"></div>` : ''}</div>
      <span class="v">${s.spor + s.walk >= total && total ? '✅ ' : ''}${s.spor + s.walk} dk</span></div>`;
  }).join('');
  if (!barsShown) { barsShown = true; grow(); }
}
let wPts = [], wSel = -1;
function renderWeight(){
  const svg = $('wchart'), W = svg.clientWidth || 600, H = 240, t = today();
  const all = [...data.weights].sort((a,b) => a.date < b.date ? -1 : 1);
  const from = wRange ? addDays(t, -wRange) : (all[0] ? all[0].date : t);
  const pts = all.filter(x => x.date >= from);
  const target = +data.profile.target || 0;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  wPts = []; wSel = -1;
  const few = all.length < 2;
  svg.toggleAttribute('hidden', few); $('wRange').hidden = few; $('wTip').hidden = few; $('wEmpty').hidden = !few;
  if (few) $('wEmpty').innerHTML = all.length ? `<b>${esc(nf.format(all[0].kg))} kg ile başladın</b><span class="muted">İkinci tartından sonra grafiğin burada çizilmeye başlar. Haftada 2–3 kez, sabah tartılmak yeter.</span>` : '<b>Henüz tartı yok</b><span class="muted">Bugün sekmesindeki ⚖️ Kilo düğmesiyle ilk kilonu gir.</span>';
  if (pts.length < 1) {
    const msg = all.length ? `Bu aralıkta kilo kaydı yok. Son kayıt ${dShort(all[all.length-1].date)}; “Tümü”ne bak.` : 'Henüz kilo kaydı yok.';
    svg.innerHTML = `<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--muted)" font-size="14">${esc(msg)}</text>`;
    svg.setAttribute('aria-label', 'Kilo grafiği: ' + msg); $('wTip').textContent = '';
  } else {
    const kgs = pts.map(p => p.kg).concat(target ? [target] : []);
    let lo = Math.min(...kgs), hi = Math.max(...kgs); if (hi - lo < 2) { lo -= 1; hi += 1; }
    // eksen yuvarlak sayılardan oluşsun ve en üstteki noktayı da kapsasın
    const step = [1, 2, 5, 10, 20, 50].find(q => (hi - lo) / q <= 6) || 100;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const t0 = parse(pts[0].date).getTime(), t1 = Math.max(parse(t).getTime(), parse(pts[pts.length-1].date).getTime());
    const L = 40, R = 12, T = 14, B = 26, span = Math.max(1, t1 - t0);
    const X = s => L + (parse(s).getTime() - t0) / span * (W - L - R), Y = kg => T + (hi - kg) / (hi - lo) * (H - T - B);
    let h = '';
    for (let v = lo; v <= hi; v += step) h += `<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" font-size="12" fill="var(--muted)">${v}</text>`;
    if (target) h += `<line x1="${L}" x2="${W-R}" y1="${Y(target)}" y2="${Y(target)}" stroke="var(--walk)" stroke-dasharray="5 4" stroke-width="2"/><text x="${W-R}" y="${Y(target)-6}" text-anchor="end" font-size="12" fill="var(--walk-ink)" font-weight="600">hedef ${esc(nf.format(target))}</text>`;
    // 7 günlük ortalama
    const avg = pts.map(p => { const w = all.filter(x => x.date <= p.date && x.date > addDays(p.date, -7)); return w.reduce((a,x) => a + x.kg, 0) / w.length; });
    if (avg.length > 1) h += `<polyline fill="none" stroke="var(--blue2)" stroke-width="3" stroke-linejoin="round" points="${pts.map((p,i) => X(p.date).toFixed(1) + ',' + Y(avg[i]).toFixed(1)).join(' ')}"/>`;
    wPts = pts.map((p,i) => ({x: X(p.date), p, avg: avg[i]}));
    h += pts.map((p,i) => `<circle data-i="${i}" cx="${X(p.date).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="4" fill="var(--hot)"/>`).join('');
    h += `<text x="${L}" y="${H-6}" font-size="12" fill="var(--muted)">${esc(dShort(pts[0].date))}</text><text x="${W-R}" y="${H-6}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(dShort(t))}</text>`;
    svg.innerHTML = h;
    const lastP = pts[pts.length-1];
    svg.setAttribute('aria-label', `Kilo grafiği: ${pts.length} kayıt, ${dShort(pts[0].date)} ile ${dShort(lastP.date)} arası, en düşük ${nf.format(Math.min(...pts.map(p => p.kg)))} kg, en yüksek ${nf.format(Math.max(...pts.map(p => p.kg)))} kg, son ${nf.format(lastP.kg)} kg. Sol ve sağ ok tuşlarıyla kayıtlar arasında gez.`);
    $('wTip').textContent = 'Bir noktaya dokun ya da üzerinde gez; o günün kilosu burada görünür.';
  }
  // özet
  const cur = all.length ? all[all.length-1].kg : 0, first = all.length ? all[0].kg : 0;
  const prev30 = all.filter(x => x.date <= addDays(t, -30)).pop();
  const ch = cur - first, ch30 = prev30 ? cur - prev30.kg : null;
  const hM = (+data.profile.height || 0) / 100, bmi = cur && hM ? cur / (hM * hM) : 0;
  const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + nf.format(Math.abs(v));
  $('wFigs').innerHTML = [
    [cur ? nf.format(cur) + '<small> kg</small>' : '—', 'güncel', ''],
    [all.length > 1 ? sign(ch) + '<small> kg</small>' : '—', 'başlangıçtan beri', ch < 0 ? 'pos' : ch > 0 ? 'neg' : ''],
    [ch30 === null ? '—' : sign(ch30) + '<small> kg</small>', 'son 30 gün', ch30 < 0 ? 'pos' : ch30 > 0 ? 'neg' : ''],
    [target && cur ? nf.format(Math.abs(cur - target)) + '<small> kg</small>' : '—', target && cur ? (cur > target ? 'hedefe kalan' : 'hedefin altında') : 'hedef girilmedi', 'hot'],
    [bmi ? nf.format(bmi) : '—', 'vücut kitle indeksi', '']
  ].map(([v,l,c]) => `<div class="fig"><div class="num ${c}">${v}</div><span>${l}</span></div>`).join('');
  const band = bmi ? (bmi < 18.5 ? 'zayıf' : bmi < 25 ? 'normal' : bmi < 30 ? 'fazla kilolu' : 'obez') : '';
  renderEta(all, cur, target);
  $('bmiNote').textContent = bmi ? `VKİ ${nf.format(bmi)}: Dünya Sağlık Örgütü sınıflamasında “${band}” aralığı (18,5–24,9 normal). VKİ kas oranını hesaba katmaz.` : (hM ? '' : 'Boyunu “Hedefler” bölümüne girersen vücut kitle indeksini de gösteririm.');
}
/* hedef kiloya tahmini tarih: yeterli tartı varsa gerçek gidişten, yoksa kalori hedefi ve plandan */
const monthTxt = s => parse(s).toLocaleDateString('tr-TR', {month:'long', year:'numeric'});
function trendSlope(all){
  // son 6 haftadaki tartılardan en küçük kareler eğimi (kg/gün); en az 4 tartı ve 14 gün gerekir
  const from = addDays(today(), -42), pts = all.filter(x => x.date >= from);
  if (pts.length < 4) return null;
  const t0 = parse(pts[0].date).getTime(), xs = pts.map(p => (parse(p.date).getTime() - t0) / 864e5), ys = pts.map(p => p.kg);
  if (xs[xs.length-1] < 14) return null;
  const mx = xs.reduce((a,b) => a + b, 0) / xs.length, my = ys.reduce((a,b) => a + b, 0) / ys.length;
  const sxx = xs.reduce((a,x) => a + (x - mx) ** 2, 0); if (!sxx) return null;
  return {slope: xs.reduce((a,x,i) => a + (x - mx) * (ys[i] - my), 0) / sxx, n: pts.length};
}
function planEta(cur, tg){
  const n = data.nut, h = data.profile.height;
  if (!n.kcal || !n.sex || !n.age || !h) return null;
  const base = 6.25 * h - 5 * n.age + (n.sex === 'e' ? 5 : -161), stall = (n.kcal / n.act - base) / 10;
  if (stall >= tg) return {stall: Math.max(stall, 0)};
  let w = cur, d = 0;
  // kilo indikçe günlük harcama da azalır; 1 kg yağ ≈ 7.700 kcal
  while (w > tg && d < 2000) { w -= ((10 * w + base) * n.act - n.kcal) / 7700; d++; }
  return {days: d};
}
function renderEta(all, cur, tg){
  const el = $('wEta');
  if (!cur || !tg || cur <= tg) { el.innerHTML = cur && tg && cur <= tg ? '<p class="muted small" style="margin:14px 0 0">🎯 Hedef kilonun altındasın.</p>' : ''; return; }
  const left = cur - tg, tr = trendSlope(all), pl = planEta(cur, tg);
  let big = '', note = '';
  if (tr) {
    const wk = tr.slope * 7;
    if (tr.slope < -0.005) {
      const d = Math.ceil(left / -tr.slope);
      big = d > 1100 ? '3 yıldan uzun' : cap(monthTxt(addDays(today(), d)));
      note = `Son 6 haftadaki ${tr.n} tartına göre haftada ${nf.format(-wk)} kg veriyorsun; bu gidişle kalan ${nf.format(left)} kg ~${nf0.format(d / 7)} haftada gider.`;
    } else {
      big = 'Gidiş durmuş';
      note = `Son 6 haftada kilon ${tr.slope > 0.005 ? 'haftada ' + nf.format(wk) + ' kg artıyor' : 'yerinde sayıyor'}. Kalori hedefini ve öğün kayıtlarını gözden geçir.`;
    }
  } else if (pl && pl.days) {
    big = pl.days > 1100 ? '3 yıldan uzun' : cap(monthTxt(addDays(today(), pl.days)));
    note = `Henüz yeterli tartı yok; bu tahmin ${nf0.format(data.nut.kcal)} kcal hedefine ve hareket düzeyine göre (~${nf0.format(pl.days / 7)} hafta). Kilo verdikçe harcaman da azalır; her 5 kg’da bir 🎯 Hedefler’den yeniden hesaplarsan bu tarih öne gelir. Haftada 2–3 kez tartıl, 2 hafta ve 4 tartıdan sonra gerçek gidişine göre hesaplarım.`;
  } else if (pl && pl.stall) {
    big = 'Bu hedefle ulaşılmaz';
    note = `Günde ${nf0.format(data.nut.kcal)} kcal yersen kilon tahminen ~${nf0.format(pl.stall)} kg civarında durur. Beslenme hedefini düşür ya da hareketi artır.`;
  } else {
    note = 'Tahmini tarih için 2 hafta içinde en az 4 kez tartıl ya da 🍽️ Beslenme → 🎯 Hedefler’i doldur.';
  }
  el.innerHTML = `<div style="margin-top:16px;padding:14px 16px;border-radius:14px;background:var(--bg)">${big ? `<div class="muted small">🗓️ ${nf.format(tg)} kg hedefine tahmini</div><div class="num" style="font:700 30px/1.1 'Barlow Condensed',Inter,sans-serif;color:var(--blue2)">${esc(big)}</div>` : ''}<div class="muted small" style="margin-top:4px">${esc(note)}</div></div>`;
}
function wShow(i){
  const q = wPts[i]; if (!q) return;
  wSel = i;
  $('wTip').textContent = `${cap(dLong(q.p.date))}: ${nf.format(q.p.kg)} kg` + (q.avg && Math.abs(q.avg - q.p.kg) >= .05 ? ` · 7 günlük ortalama ${nf.format(q.avg)} kg` : '');
  $('wchart').querySelectorAll('circle[data-i]').forEach(c => { const on = +c.dataset.i === i; c.setAttribute('r', on ? 7 : 4); c.setAttribute('stroke', on ? 'var(--ink)' : 'none'); c.setAttribute('stroke-width', 2); });
}
// [ad, şu anki değer, gereken, simge, birim]
const BADGES = [
  ['İlk antrenman', d => d.sporN, 1, '🌱', ''], ['10 antrenman', d => d.sporN, 10, '💪', ''], ['50 antrenman', d => d.sporN, 50, '🦾', ''], ['100 antrenman', d => d.sporN, 100, '👑', ''],
  ['1.000 dk spor', d => d.sporMin, 1000, '⏱️', ' dk'], ['5.000 dk spor', d => d.sporMin, 5000, '🚀', ' dk'], ['1.200 dk yürüyüş', d => d.walkMin, 1200, '🥾', ' dk'],
  ['4 hafta üst üste hedef', d => d.best, 4, '🔥', ' hafta'], ['12 hafta üst üste hedef', d => d.best, 12, '🌋', ' hafta'], ['Kusursuz ay', d => d.perfect ? 1 : 0, 1, '💎', ''],
  ['İlk kişisel rekor', d => d.prs, 1, '🥇', ''], ['10 rekor', d => d.prs, 10, '🎖️', ''], ['İlk 1 kg', d => d.lost, 1, '🪶', ' kg'], ['5 kg gitti', d => d.lost, 5, '🎈', ' kg'], ['10 kg gitti', d => d.lost, 10, '🏆', ' kg'], ['Hedef kiloya ulaştım', d => d.atTarget ? 1 : 0, 1, '🎯', ''],
  ['İlk öğün kaydı', d => d.meals, 1, '🍽️', ''], ['7 gün üst üste öğün kaydı', d => d.mealBest, 7, '🥗', ' gün'], ['30 gün öğün kaydı', d => d.mealDays, 30, '📒', ' gün']
];
const badgePct = (b, d) => Math.max(0, Math.min(100, b[1](d) / b[2] * 100));
const badgeTxt = (b, d) => `${nf.format(Math.min(b[1](d), b[2]))} / ${nf0.format(b[2])}${b[4]}`;
function badgeData(){
  const sp = data.logs.filter(l => l.type === 'spor'), w = [...data.weights].sort((a,b) => a.date < b.date ? -1 : 1);
  const lost = w.length ? Math.max(0, w[0].kg - Math.min(...w.map(x => x.kg))) : 0;
  const tg = +data.profile.target, cur = w.length ? w[w.length-1].kg : 0;
  // kusursuz ay: geçmiş tam bir ayda planlanan günlerin hepsine gidildi (en az 8 gün)
  let perfect = false;
  const months = new Set(data.logs.map(l => l.date.slice(0,7)));
  for (const mk of months) {
    if (mk >= today().slice(0,7)) continue;
    const [y,m] = mk.split('-').map(Number), n = new Date(y, m, 0).getDate();
    const pl = Array.from({length:n}, (_,i) => `${mk}-${pad(i+1)}`).filter(s => s >= startDay() && isPlanned(s) && !data.excused[s]);
    if (pl.length >= 8 && pl.every(sporOn)) { perfect = true; break; }
  }
  return {sporN: new Set(sp.map(l => l.date)).size, sporMin: sp.reduce((a,l) => a + l.min, 0), walkMin: data.logs.filter(l => l.type === 'yuruyus').reduce((a,l) => a + l.min, 0),
    best: Math.max(bestWeekStreak(), weekStreak()), perfect, lost, prs: data.logs.reduce((a,l) => a + (l.ex || []).filter(e => isPR(l, e)).length, 0), atTarget: !!(tg && cur && w.length > 1 && w[0].kg > tg && cur <= tg),
    meals: data.meals.length, mealBest: bestMealRun(), mealDays: new Set(data.meals.map(m => m.date)).size};
}
let badgesBefore = null;
function renderBadges(){
  const d = badgeData(), got = BADGES.filter(b => b[1](d) >= b[2]).map(b => b[0]);
  const nw = badgesBefore ? got.filter(g => !badgesBefore.includes(g)) : [];
  $('badges').innerHTML = BADGES.map(b => { const g = got.includes(b[0]);
    return `<div class="badge ${g ? 'got' : ''} ${nw.includes(b[0]) ? 'new' : ''}"><span class="medal" aria-hidden="true"><span>${b[3]}</span></span><span>${esc(b[0])}</span>${g ? '<small>Kazanıldı</small>' : b[2] > 1 ? `<div class="pbar" aria-hidden="true"><i style="width:${badgePct(b, d)}%"></i></div><small>${badgeTxt(b, d)}</small>` : '<small>Seni bekliyor</small>'}</div>`; }).join('');
  // en yakın üç rozet: önce ilerlemesi en çok olanlar
  $('nextB').innerHTML = BADGES.filter(b => !got.includes(b[0])).sort((x, y) => badgePct(y, d) - badgePct(x, d)).slice(0, 3).map(b =>
    `<div class="nb1"><span class="medal" aria-hidden="true">${b[3]}</span><div><b>${esc(b[0])}</b> <span class="muted small">${badgeTxt(b, d)}</span><div class="pbar" aria-hidden="true"><i style="width:${badgePct(b, d)}%"></i></div></div></div>`).join('') || '<p class="muted" style="margin:0">Bütün rozetleri topladın 👑</p>';
  $('badgeSub').textContent = `${got.length} / ${BADGES.length} rozet kazandın.`;
  if (nw.length) setTimeout(() => { confetti(); toast('🏅 Yeni rozet: ' + nw.join(', ')); }, 900);
  badgesBefore = got;
}
function renderLog(){
  const rows = [
    ...data.logs.map(l => ({...l, k: l.type})),
    ...data.weights.map(w => ({date: w.date, k: 'kilo', kg: w.kg, at: w.at || 0})),
    ...data.meals.map(m => ({...m, k: 'ogun'}))
  ].filter(r => logFilter === 'all' || r.k === logFilter).sort((a,b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.at||0) - (a.at||0));
  const color = {spor:'var(--hot)', yuruyus:'var(--walk)', kilo:'var(--blue2)'};
  $('log').innerHTML = rows.length ? rows.slice(0, logLimit).map(r => {
    if (r.k === 'ogun') return mealRow(r, true);
    let main, what;
    if (r.k === 'kilo') { main = `<b>${nf.format(r.kg)} kg</b>`; what = `${nf.format(r.kg)} kg kilo kaydı`; }
    else { const kc = kcalOf(r), name = r.k === 'spor' ? (r.kind || 'Spor') : 'Yürüyüş'; what = `${name}, ${r.min} dk`;
      main = `<b>${esc(name)}</b> · ${r.min} dk${r.steps ? ` · ${nf0.format(r.steps)} adım` : ''}${kc ? ` · ~${kc} kcal` : ''}${r.ex ? `<div class="d">${exSummary(r)}</div>` : ''}${r.note ? `<div class="d">${esc(r.note)}</div>` : ''}`; }
    const when = cap(dLong(r.date));
    return `<div class="item"><span class="em" style="--c:${color[r.k]}" aria-hidden="true">${r.k === 'kilo' ? '⚖️' : emoOf(r)}</span><div>${main}<div class="d">${esc(when)}</div></div><span class="acts">${r.k !== 'kilo' ? `<button class="mini" type="button" data-edit="${esc(r.id)}" aria-label="${esc('Düzenle: ' + what + ', ' + when)}">Düzenle</button><button class="mini" type="button" data-del="${esc(r.id)}" aria-label="${esc('Sil: ' + what + ', ' + when)}">Sil</button>` : `<button class="mini" type="button" data-delw="${esc(r.date)}" aria-label="${esc('Sil: ' + what + ', ' + when)}">Sil</button>`}</span></div>`;
  }).join('') : '<p class="muted" style="margin:0">Henüz kayıt yok. Üstteki düğmelerle ilk kaydını ekle.</p>';
  $('logMore').hidden = rows.length <= logLimit;
}
function renderGoals(){
  const g = data.goals, p = data.profile;
  $('gSpor').value = g.spor; $('gWalk').value = g.walk; $('gHeight').value = p.height || ''; $('gTarget').value = p.target ? String(p.target).replace('.', ',') : '';
  $('gDays').innerHTML = DAYS.map((d,i) => `<label><input type="checkbox" id="gd${DOW[i]}" value="${DOW[i]}" ${g.days.includes(DOW[i]) ? 'checked' : ''}>${d}</label>`).join('');
  $('storeNote').textContent = Store.kind === 'db'
    ? 'Veriler hesabında saklanıyor.'
    : 'Veriler yalnızca bu tarayıcıda duruyor. Başka cihaza taşımak ya da kaybetmemek için ara sıra “Yedeği indir” ile yedek al.';
}
/* ---------- beslenme: hesap ve çizim ---------- */
const slotOf = k => SLOTS.find(s => s[0] === k) || SLOTS[3];
const defSlot = () => { const h = new Date().getHours(); return h < 11 ? 'kahvalti' : h < 15 ? 'ogle' : h >= 17 && h < 22 ? 'aksam' : 'ara'; };
const sumItems = items => items.reduce((a,i) => ({kcal: a.kcal + (+i.kcal || 0), p: a.p + (+i.p || 0), c: a.c + (+i.c || 0), f: a.f + (+i.f || 0)}), {kcal:0, p:0, c:0, f:0});
const slotIx = k => SLOTS.findIndex(s => s[0] === k);
const mealsOn = s => data.meals.filter(m => m.date === s).sort((a,b) => slotIx(a.slot) - slotIx(b.slot) || (a.at || 0) - (b.at || 0));
const dayTot = s => sumItems(mealsOn(s).flatMap(m => m.items));
const mealName = m => m.items.map(i => i.name).join(', ');
const dec = v => String(v).replace('.', ',');
const pnum = s => { const v = parseFloat(String(s).replace(',', '.')); return isFinite(v) ? v : 0; };
const fig = ([v,l,c]) => `<div class="fig"><div class="num ${c}">${v}</div><span>${l}</span></div>`;
function mealStreak(){
  const has = new Set(data.meals.map(m => m.date));
  let s = today(), n = 0;
  if (!has.has(s)) s = addDays(s, -1);
  while (has.has(s) && n < 4000) { n++; s = addDays(s, -1); }
  return n;
}
function bestMealRun(){
  const ds = [...new Set(data.meals.map(m => m.date))].sort();
  let best = 0, run = 0, prev = '';
  for (const d of ds) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}
// her öğünün kalori ve makroları
const mealLine = m => { const s = sumItems(m.items); return `protein ${nf.format(s.p)} g · karb. ${nf.format(s.c)} g · yağ ${nf.format(s.f)} g`; };
function mealRow(m, withDate){
  const s = sumItems(m.items), sl = slotOf(m.slot), what = `${sl[1]}, ${nf0.format(s.kcal)} kcal`;
  return `<div class="item"><span class="em" style="--c:var(--blue)" aria-hidden="true">${sl[2]}</span><div><b>${sl[1]}</b> · ${nf0.format(s.kcal)} kcal<div class="d">${esc(mealName(m))}</div><div class="d">${mealLine(m)}${withDate ? ' · ' + esc(cap(dLong(m.date))) : ''}</div></div><span class="acts"><button class="mini" type="button" data-editm="${esc(m.id)}" aria-label="${esc('Düzenle: ' + what)}">Düzenle</button><button class="mini" type="button" data-delm="${esc(m.id)}" aria-label="${esc('Sil: ' + what)}">Sil</button></span></div>`;
}
const isLow = (k, g) => !!(g && k && k < Math.max(g * .6, Math.min(1200, g * .9)));
let kPrev = 0;
function kRing(e, g){
  const R = 64, C = 2 * Math.PI * R, p = g ? Math.min(1, e / g) : (e ? 1 : 0), len = p * C, from = calm ? len : kPrev, over = g && e > g;
  kPrev = len;
  const main = g ? nf0.format(Math.abs(g - e)) : nf0.format(e), lbl = g ? (over ? 'kcal fazla' : 'kcal kaldı') : 'kcal yedin';
  return `<svg viewBox="0 0 160 160" role="img" aria-label="${esc(g ? `${nf0.format(e)} / ${nf0.format(g)} kcal yedin, ${main} ${lbl}` : `${main} kcal yedin`)}"><circle cx="80" cy="80" r="${R}" fill="none" stroke="var(--track)" stroke-width="14"/>
    <circle class="arc" cx="80" cy="80" r="${R}" fill="none" stroke="${over ? 'var(--miss)' : 'var(--blue)'}" stroke-width="14" stroke-linecap="${len < .5 ? 'butt' : 'round'}" stroke-dasharray="${from.toFixed(1)} ${C.toFixed(1)}" data-da="${len.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 80 80)"/>
    <text x="80" y="84" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="40" fill="${over ? 'var(--miss)' : 'var(--ink)'}">${main}</text>
    <text x="80" y="106" text-anchor="middle" font-size="13" fill="var(--muted)">${lbl}</text></svg>`
    + (g ? `<div class="muted small" style="text-align:center">${nf0.format(e)} / ${nf0.format(g)} kcal</div>` : '');
}
function renderNut(){
  const t = today(), s = nDay, n = data.nut, tot = dayTot(s), g = n.kcal;
  $('nDate').textContent = s === t ? 'Bugün · ' + dLong(s) : cap(dLong(s));
  $('nNext').disabled = s >= t;
  $('kRing').innerHTML = kRing(tot.kcal, g);
  // makro hedefleri: protein senin hedefin, yağ kalorinin %30'u, kalanı karbonhidrat
  const pg = n.protein, fg = g ? Math.round(g * .3 / 9) : 0, cg = g ? Math.max(0, Math.round((g - pg * 4 - fg * 9) / 4)) : 0;
  $('macros').innerHTML = [['Protein', tot.p, pg, 'var(--hot)'], ['Karbonhidrat', tot.c, cg, '#f5b301'], ['Yağ', tot.f, fg, 'var(--walk)']].map(([l,v,goal,c]) =>
    `<div class="mbar"><div class="row" style="justify-content:space-between;gap:6px"><span>${l}</span><span><b>${nf0.format(v)}</b>${goal ? ` / ${nf0.format(goal)} g` : ' g'}</span></div><div class="tr" aria-hidden="true"><i style="width:${calm ? (goal ? Math.min(100, v / goal * 100) : 0) : 0}%;background:${c}" data-w="${goal ? Math.min(100, v / goal * 100) : 0}%"></i></div></div>`).join('')
    + (g ? '' : '<p class="muted small" style="margin:0">Günlük hedefin yok. <button class="link" type="button" data-ngoal>Hedefimi hesapla</button></p>');
  const burn = logsOn(s).reduce((a,l) => a + kcalOf(l), 0), ms = mealStreak();
  $('nFigs').innerHTML = [
    [`${nf0.format(tot.kcal)}<small> kcal</small>`, 'yediğin', ''],
    [burn ? `~${nf0.format(burn)}<small> kcal</small>` : '—', 'sporla yaktığın', 'hot'],
    [(ms ? '🔥' : '') + ms, 'gün üst üste öğün kaydı', '']
  ].map(fig).join('');
  // su
  const wg = n.water || 2500, wc = data.water[s] || 0, gl = Math.min(16, Math.ceil(wg / 250));
  $('wLbl').textContent = `· ${nf0.format(wc)} / ${nf0.format(wg)} ml`;
  $('water').innerHTML = Array.from({length: gl}, (_, i) => { const f = Math.max(0, Math.min(1, (wc - i * 250) / 250)), top = (i + 1) * 250;
      // etiket dokununca ne olacağını söyler (tıklama mantığı: data-gl işleyicisi)
      const lbl = wc >= top && wc < top + 250 ? `Su: ${nf0.format(i * 250)} ml'ye düşür` : `Su: ${nf0.format(top)} ml'ye ayarla`;
      return `<button type="button" class="glass" data-gl="${i}" style="--f:${Math.round(f * 100)}%" aria-label="${lbl}"></button>`; }).join('')
    + `<button type="button" class="mini" data-wadd="250">+250 ml</button>${wc ? '<button type="button" class="mini" data-wadd="-250" aria-label="250 ml azalt">−</button>' : ''}`;
  // son 7 gün
  const m0 = data.meals.reduce((a,m) => m.date < a ? m.date : a, t), days = Array.from({length: 7}, (_, i) => addDays(t, i - 6)).filter(d => d >= m0 || d === s), tots = days.map(d => Math.round(dayTot(d).kcal)), mx = Math.max(g * 1.15, ...tots, 1);
  $('nBars').innerHTML = days.map((d, i) => { const low = d < t && isLow(tots[i], g), ok = d < t && g && tots[i] && !low && tots[i] <= g * 1.05;
    return `<button type="button" class="bar nb" data-nd="${d}" aria-label="${esc(cap(dLong(d)))}: ${tots[i]} kcal${low ? ', çok düşük, eksik kayıt olabilir' : ''}"${d === s ? ' aria-current="date"' : ''}><span class="${d === s ? '' : 'muted'}">${d === t ? 'Bugün' : esc(dShort(d))}</span>
      <div class="tr"><div class="${g && tots[i] > g * 1.05 ? 's' : 'k'}" style="width:${tots[i] / mx * 100}%"></div>${g ? `<div class="goal" style="left:${g / mx * 100}%"></div>` : ''}</div>
      <span class="v">${tots[i] ? (ok ? '✅ ' : low ? '⚠️ ' : '') + nf0.format(tots[i]) : '—'}</span></button>`; }).join('');
  // çok düşük günler başarı sayılmaz: ya kayıt eksiktir ya da gerçekten az yenmiştir
  const lows = days.filter((d, i) => d < t && isLow(tots[i], g));
  $('nLow').hidden = !lows.length;
  $('nLow').textContent = lows.length ? `⚠️ ${lows.map(dShort).join(', ')}: hedefinin çok altında. Kayıt eksikse güne dokunup tamamla. Gerçekten bu kadar yediysen bu çok az; sık oluyorsa bir diyetisyene danış.` : '';
  // öğünler ve favoriler
  const list = mealsOn(s);
  $('meals').innerHTML = list.length ? list.map(m => mealRow(m)).join('') : `<p class="muted" style="margin:0">${s === t ? 'Bugün' : 'Bu gün'} öğün yok. “+ Öğün ekle”ye bas: fotoğraf çek ya da ne yediğini yaz.</p>`;
  $('favRow').innerHTML = data.favs.length ? `<div class="muted small" style="margin-bottom:6px">⭐ Favoriler: dokun, ${s === t ? 'bugüne' : 'bu güne'} ekle</div><div class="chips" style="margin-bottom:12px">${data.favs.slice(0, 12).map(f =>
    `<span class="fav"><button type="button" data-fav="${esc(f.id)}">${esc(f.name)} · ${nf0.format(sumItems(f.items).kcal)}</button><button type="button" data-unfav="${esc(f.id)}" aria-label="${esc(f.name)}: favorilerden çıkar">✕</button></span>`).join('')}</div>` : '';
  $('nDayW').hidden = !ai;
  $('aiNote').textContent = ai ? '📝 Gün içinde telefon kullanamıyorsan akşam “Günü yaz”a bas, bütün günü tek seferde yaz ya da söyle. 📸 Fotoğraf çek ya da ne yediğini yaz (veya söyle); Gemini kaloriyi tahmin eder, sen kontrol edip düzeltirsin. Fotoğraflar saklanmaz.'
    : 'Yapay zekâ tahmini kapalı; değerleri elle girebilirsin. İlerleme → 💾 Yedek kartındaki 🔑 düğmesiyle Gemini anahtarını girince açılır.';
  grow();
}
function render(){
  dirtyIdx();
  renderHero(); renderCal(); renderNut(); renderJournal(); renderHistory(); renderBars(); renderWeight(); renderBody(); renderWaterHist(); renderBadges(); renderLog(); renderCoach();
}

/* ---------- pencere ---------- */
let dlgSubmit = null, dlgSeq = 0, dlgBusy = false, dlgDirty = false, dlgSure = false, dlgOkLabel = 'Kaydet', dlgOnClose = null;
function openDlg(title, body, ok, onSubmit){
  if ($('dlg').open) closeDlg();
  dlgSeq++; dlgDirty = false; dlgSure = false;
  $('dlg').classList.remove('wide');
  $('dlgTitle').textContent = title; $('dlgBody').innerHTML = body; $('dlgErr').textContent = '';
  dlgOkLabel = ok || 'Kaydet'; $('dlgOk').textContent = dlgOkLabel; $('dlgOk').hidden = !onSubmit; dlgSubmit = onSubmit;
  $('dlgCancel').textContent = onSubmit ? 'Vazgeç' : 'Kapat';
  setBusy(false);
  $('dlg').showModal();
  const f = $('dlgBody').querySelector('input:not([type=date]):not([type=file]),select,textarea'); if (f && matchMedia('(pointer:fine)').matches) f.focus();
}
function setBusy(b){
  dlgBusy = b; $('dlgOk').disabled = b; $('dlgCancel').disabled = b;
  $('dlgOk').textContent = b ? 'Kaydediliyor…' : dlgOkLabel; $('dlgForm').setAttribute('aria-busy', b);
}
// temizlik burada, eşzamanlı yapılır: "close" olayı geç gelir ve yeni açılan pencereye denk gelebilir
function dlgCleanup(){ dlgSeq++; if (dlgOnClose) { const f = dlgOnClose; dlgOnClose = null; f(); } if (pendingRemote) setTimeout(applyRemote, 0); }
function closeDlg(){ if (!$('dlg').open) return; $('dlg').close(); dlgCleanup(); }
// kaydedilmemiş değişiklik varsa ilk denemede uyar, ikincide kapat
function tryClose(){
  if (dlgBusy) return;
  if (dlgDirty && !dlgSure) { dlgSure = true; $('dlgErr').textContent = 'Kaydedilmemiş değişiklikler var. Yine de kapatmak için bir daha bas.'; return; }
  closeDlg();
}
const markDirty = () => { dlgDirty = true; dlgSure = false; };
$('dlgBody').addEventListener('input', markDirty);
$('dlgForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (dlgBusy || !dlgSubmit) return;
  const seq = dlgSeq; setBusy(true);
  try { await dlgSubmit(); }
  catch (err) { if (seq === dlgSeq) { setBusy(false); $('dlgErr').textContent = err.message; } return; }
  if (seq === dlgSeq) { setBusy(false); closeDlg(); }
});
$('dlgCancel').addEventListener('click', tryClose);
$('dlg').addEventListener('cancel', e => { e.preventDefault(); tryClose(); });
// tarayıcı pencereyi bizim dışımızda kapatırsa (ör. art arda Esc) yine temizle; yeniden açıldıysa dokunma
$('dlg').addEventListener('close', () => { if (!$('dlg').open) dlgCleanup(); });

/* bildirim: geri al düğmeli bildirim, ardından gelen bilgi bildirimleriyle ezilmez */
let toastCur = null, toastT = 0;
const toastQ = [];
function toast(msg, act){
  const item = {msg, act};
  if (toastCur && toastCur.act && !act) { toastQ.push(item); return; }
  showToast(item);
}
function showToast(item){
  const t = $('toast'); toastCur = item; t.textContent = item.msg;
  if (item.act) { const b = document.createElement('button'); b.type = 'button'; b.textContent = item.act.label; b.addEventListener('click', () => { hideToast(); item.act.fn(); }); t.appendChild(b); }
  t.classList.add('show'); armToast();
}
const armToast = () => { clearTimeout(toastT); if (toastCur) toastT = setTimeout(hideToast, toastCur.act ? 10000 : 3500); };
function hideToast(){
  clearTimeout(toastT); $('toast').classList.remove('show'); toastCur = null;
  if (toastQ.length) setTimeout(() => { if (!toastCur) showToast(toastQ.shift()); }, 300);
}
for (const ev of ['mouseenter','focusin']) $('toast').addEventListener(ev, () => clearTimeout(toastT));
for (const ev of ['mouseleave','focusout']) $('toast').addEventListener(ev, armToast);

async function change(fn, msg){
  if (!data) throw new Error('Veriler henüz yüklenmedi.');
  const before = clone(data);
  fn(); dirtyIdx();
  const after = clone(data);
  try { await persist(); }
  catch (e) {
    // yalnızca bu değişikliği geri al; araya giren diğer değişiklikler kalsın
    data = mergeData(migrate(after), data, migrate(before)); render();
    throw new Error((e && e.userMsg) || 'Kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.');
  }
  render();
  if (msg) toast(msg, {label:'Geri al', fn: async () => {
    const cur = clone(data);
    data = mergeData(migrate(after), data, migrate(before));
    try { await persist(); render(); toast('Geri alındı'); }
    catch (e) { data = mergeData(migrate(clone(data)), data, migrate(cur)); render(); toast('Geri alınamadı. ' + ((e && e.userMsg) || 'İnternet bağlantını kontrol et.')); }
  }});
}
const num = id => { const v = parseFloat(String($(id).value).replace(',', '.')); return isFinite(v) ? v : NaN; };
const need = () => { if (data) return true; toast('Veriler henüz yüklenmedi.'); return false; };

/* ---------- antrenman günlüğü ---------- */
const EX_COMMON = ['Bench press','Incline dumbbell press','Squat','Deadlift','Romanian deadlift','Leg press','Lunge','Hip thrust','Leg curl','Leg extension','Calf raise','Omuz press','Lateral raise','Face pull','Barfiks','Lat pulldown','Barbell row','Dumbbell row','Cable row','Biceps curl','Hammer curl','Triceps pushdown','Dips','Şınav','Cable fly','Mekik','Plank'];
const exKey = s => String(s || '').trim().toLocaleLowerCase('tr-TR');
const kgTxt = v => nf.format(v);
const topKg = sets => Math.max(0, ...sets.map(x => x.kg || 0));
// tahmini 1 tekrar maksimum (Epley); 12 tekrarın üstündeki setler güvenilir değil, sayılmaz
const e1rm = sets => Math.max(0, ...(sets || []).filter(x => x.kg > 0 && x.r > 0 && x.r <= 12).map(x => x.r === 1 ? x.kg : x.kg * (1 + x.r / 30)));
const volOf = ex => (ex || []).reduce((a,e) => a + e.sets.reduce((b,x) => b + x.r * (x.kg || 0), 0), 0);
function fmtSets(sets){
  if (!sets || !sets.length) return '';
  const same = sets.every(x => x.r === sets[0].r && (x.kg || 0) === (sets[0].kg || 0));
  if (same) return `${sets.length}×${sets[0].r}${sets[0].kg ? ' · ' + kgTxt(sets[0].kg) + ' kg' : ''}`;
  const anyKg = sets.some(x => x.kg);
  return sets.map(x => anyKg ? `${x.r}×${x.kg ? kgTxt(x.kg) : '0'}` : x.r).join(', ') + (anyKg ? ' kg' : ' tekrar');
}
// bir hareketin geçmişi, eskiden yeniye
function exHistory(name, exceptId){
  return (idx().ex.get(exKey(name)) || []).filter(h => h.id !== exceptId);
}
const before = (a, b) => a.date !== b.date ? a.date < b.date : (a.at || 0) < (b.at || 0);
// o kayıtta bu hareketin en yüksek kilosu, öncekilerin hepsini geçti mi
function isPR(l, e){
  const top = topKg(e.sets); if (!top) return false;
  const prev = exHistory(e.name, l.id).filter(h => before(h, l));
  const pm = prev.length ? Math.max(...prev.map(h => topKg(h.sets))) : 0;
  return pm > 0 && top > pm;
}
function exNames(){
  const m = new Map();
  [...data.logs].sort((a,b) => before(a,b) ? 1 : -1).forEach(l => (l.ex || []).forEach(e => { const k = exKey(e.name); if (!m.has(k)) m.set(k, e.name); }));
  return m;
}
const exSummary = l => (l.ex || []).map(e => `${esc(e.name)} ${esc(fmtSets(e.sets))}${isPR(l, e) ? ' <span class="pr">🏆 rekor</span>' : ''}`).join(' · ');
function renderJournal(){
  const names = exNames();
  $('jLastBox').hidden = !names.size;
  if (!names.size) {
    $('jEx').innerHTML = '<p class="muted" style="margin:0">Henüz hareket kaydın yok. “+ Antrenman yaz”a bas, hareket adını yaz (ör. Bench press), set set tekrar ve kilonu gir. Bir dahaki sefere geçen seferki rakamların hazır gelir.</p>';
    $('jLast').innerHTML = '<p class="muted" style="margin:0">—</p>';
    return;
  }
  $('jEx').innerHTML = [...names.values()].slice(0, 12).map(n => {
    const h = exHistory(n), last = h[h.length-1], best = Math.max(...h.map(x => topKg(x.sets))), bestE = Math.max(...h.map(x => e1rm(x.sets)));
    const tr = h.slice(-8).map(x => topKg(x.sets) || x.sets.reduce((a,y) => a + y.r, 0)), mx = Math.max(...tr, 1);
    const prev = h.length > 1 ? topKg(h[h.length-2].sets) : 0, cur = topKg(last.sets);
    const arrow = prev && cur > prev ? ' <span class="pos">↑ ' + kgTxt(cur - prev) + ' kg</span>' : prev && cur < prev ? ' <span class="neg">↓</span>' : '';
    return `<button type="button" class="exrow" data-ex="${esc(n)}"><span><b>${esc(n)}</b>${arrow}</span>
      <span class="spark" aria-hidden="true">${tr.map(v => `<i style="height:${Math.max(12, v / mx * 100)}%"></i>`).join('')}</span>
      <span class="d">Son: ${esc(fmtSets(last.sets))} · ${esc(dShort(last.date))} · ${h.length} kez${best ? ` · en iyi ${kgTxt(best)} kg` : ''}${bestE && Math.round(bestE * 10) !== Math.round(best * 10) ? ` · tahmini maks. ~${kgTxt(bestE)} kg` : ''}</span></button>`;
  }).join('');
  const lastW = data.logs.filter(l => l.type === 'spor' && l.ex && l.ex.length).sort((a,b) => before(a,b) ? 1 : -1).slice(0, 4);
  $('jLast').innerHTML = lastW.map(l => { const v = volOf(l.ex);
    return `<div class="wk"><b>${emoOf(l)} ${esc(l.kind || 'Spor')}</b> <span class="d">· ${esc(cap(dLong(l.date)))} · ${l.min} dk${v ? ' · ' + nf0.format(v) + ' kg toplam' : ''}</span>
      <ul>${l.ex.map(e => `<li>${esc(e.name)}: ${esc(fmtSets(e.sets))}${isPR(l, e) ? ' <span class="pr">🏆</span>' : ''}</li>`).join('')}</ul></div>`; }).join('');
}
function openExercise(name){
  const h = exHistory(name), mx = Math.max(1, ...h.map(x => topKg(x.sets))), bestE = Math.max(0, ...h.map(x => e1rm(x.sets)));
  let best = 0;
  const marks = h.map(x => { const t = topKg(x.sets), pr = t > best && best > 0; best = Math.max(best, t); return pr; });
  openDlg('🏋️ ' + name, `
    <div class="muted small">Her çubuk bir antrenmandaki en yüksek kilo. Sarı çubuklar rekor kırdığın günler.${bestE ? ` Tahmini maksimum (1 tekrar): <b>~${esc(kgTxt(bestE))} kg</b>.` : ''}</div>
    <div class="hist" aria-hidden="true">${h.slice(-20).map((x,i,arr) => `<i class="${marks[h.length - arr.length + i] ? 'pr' : ''}" style="height:${Math.max(6, topKg(x.sets) / mx * 100)}%"></i>`).join('')}</div>
    <div class="log">${[...h].reverse().map((x,i) => { const pr = marks[h.length - 1 - i]; const v = x.sets.reduce((a,y) => a + y.r * (y.kg || 0), 0), e = e1rm(x.sets);
      return `<div class="item"><span class="em" style="--c:var(--hot)" aria-hidden="true">${pr ? '🏆' : '💪'}</span><div><b>${esc(fmtSets(x.sets))}</b>${pr ? ' <span class="pr">rekor</span>' : ''}<div class="d">${esc(cap(dLong(x.date)))}${v ? ' · ' + nf0.format(v) + ' kg toplam' : ''}${e ? ' · tahmini maks. ~' + esc(kgTxt(e)) + ' kg' : ''}</div></div><span></span></div>`; }).join('')}</div>`, null, null);
}

function addActivity(type, date, edit){
  if (!need()) return;
  const isS = type === 'spor', t = today(), E = edit || null, entryId = E ? E.id : uid();
  const lastKind = E ? (E.kind || 'Diğer') : (data.logs.filter(l => l.type === 'spor').sort((a,b) => (b.at||0) - (a.at||0))[0] || {}).kind || 'Ağırlık';
  const presets = isS ? [30,45,60,75,90] : [15,20,30,45,60];
  let ex = E && E.ex ? clone(E.ex) : [];
  const known = [...new Set([...exNames().values(), ...EX_COMMON])];
  openDlg(E ? (isS ? 'Antrenmanı düzenle' : 'Yürüyüşü düzenle') : (isS ? 'Spor ekle' : 'Yürüyüş ekle'), `
    ${isS ? `<div><div class="muted small" style="margin-bottom:6px" id="kindsLbl">Ne yaptın?</div><div class="chips" id="kinds" role="group" aria-labelledby="kindsLbl">${KINDS.map(k => `<button type="button" data-k="${esc(k[0])}" aria-pressed="${k[0] === lastKind}">${k[2]} ${esc(k[0])}</button>`).join('')}</div></div>` : ''}
    <label class="f">Süre (dakika)<input id="aMin" type="number" min="1" max="1440" step="1" inputmode="numeric" required value="${E ? E.min : ''}"></label>
    <div class="chips" id="mins" role="group" aria-label="Hazır süreler">${presets.map(m => `<button type="button" data-m="${m}">${m} dk</button>`).join('')}</div>
    ${isS ? `<div class="exbox"><div class="exh"><b>🏋️ Hareketler <span class="muted small" style="font-weight:400">isteğe bağlı</span></b><button type="button" class="mini" id="exRepeat">↻ Son antrenmanı getir</button></div>
      <div class="rest" id="rest" role="group" aria-label="Dinlenme sayacı"><span class="muted small">⏱️ Dinlenme</span>${[60,90,120,180].map(s => `<button type="button" data-s="${s}" aria-pressed="false">${s < 120 ? s + ' sn' : s / 60 + ' dk'}</button>`).join('')}<output id="restOut" aria-hidden="true"></output><span class="sr" id="restSr" aria-live="assertive"></span></div>
      <div id="exList" style="display:grid;gap:10px"></div>
      <div class="exadd"><input id="exName" list="exDl" placeholder="Hareket ekle, ör. Bench press" aria-label="Hareket adı" autocomplete="off" enterkeyhint="done"><button type="button" class="mini go" id="exAdd">Ekle</button></div>
      <datalist id="exDl">${known.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>` : '<label class="f">Adım (varsa)<input id="aSteps" type="number" min="0" max="200000" step="1" inputmode="numeric" value="' + (E && E.steps ? E.steps : '') + '"></label>'}
    <label class="f">Tarih<input id="aDate" type="date" value="${E ? E.date : (date || t)}" max="${t}" required></label>
    <label class="f">Not (isteğe bağlı)<input id="aNote" type="text" maxlength="120" value="${E && E.note ? esc(E.note) : ''}" placeholder="${isS ? 'ör. bacak günü, 5 km koşu' : 'ör. sahil yolu'}"></label>`,
    E ? 'Güncelle' : 'Kaydet', async () => {
      const min = Math.round(num('aMin')), d = $('aDate').value;
      if (!(min > 0 && min <= 1440)) throw new Error('Kaç dakika olduğunu yaz.');
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      const kindBtn = isS && $('kinds').querySelector('[aria-pressed=true]');
      const entry = {id: entryId, date: d, type, min, at: E ? (E.at || Date.now()) : Date.now()};
      if (isS) entry.kind = kindBtn ? kindBtn.dataset.k : 'Diğer';
      const steps = !isS && Math.round(num('aSteps')); if (steps > 0) entry.steps = Math.min(steps, 200000);
      const note = $('aNote').value.trim(); if (note) entry.note = note.slice(0, 200);
      if (isS) {
        const clean = ex.map(e => ({name: String(e.name).trim().slice(0, 60), sets: e.sets.map(x => ({r: Math.min(999, Math.round(+x.r || 0)), kg: Math.round(Math.max(-500, Math.min(1000, +x.kg || 0)) * 100) / 100})).filter(x => x.r > 0)})).filter(e => e.name && e.sets.length);
        if (clean.length) entry.ex = clean;
      }
      const prs = (entry.ex || []).filter(e => isPR(entry, e)).map(e => e.name);
      const wasDone = data.logs.some(l => l.date === d && l.type === 'spor' && l.id !== entryId), ws = weekStart(d), bw = weekStats(ws), g = data.goals;
      // aynı kimlikle yaz: bağlantı kopup yeniden denenirse çift kayıt oluşmaz
      const put = () => { data.logs = data.logs.filter(l => l.id !== entryId); data.logs.push(entry); delete data.excused[d]; };
      if (E) await change(put, '✏️ Kayıt güncellendi');
      else {
        await change(put, isS ? (wasDone ? `💪 ${min} dk eklendi` : `💪 Spora gittin, takvime işlendi (${min} dk)`) : `🚶 ${min} dk yürüyüş eklendi`);
        pop(isS ? emoOf(entry) + ' +' + min : '🚶 +' + min, $(isS ? 'qSpor' : 'qWalk'));
      }
      const aw = weekStats(ws), hit = (a, b, goal) => goal && a < goal && b >= goal;
      if (prs.length) setTimeout(() => { confetti(160); toast('🏆 Yeni rekor: ' + prs.join(', ')); }, 500);
      else if (!E && (hit(bw.spor, aw.spor, g.spor) || hit(bw.walk, aw.walk, g.walk) || hit(bw.days, aw.days, weekNeed(ws)))) {
        setTimeout(() => { confetti(); toast('🎉 Bu haftanın hedeflerinden birini tamamladın!'); }, 500);
      }
    });
  $('dlg').classList.toggle('wide', isS);
  if (isS) {
    $('kinds').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; markDirty(); $('kinds').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    const lastOf = name => { const h = exHistory(name, E && E.id); return h[h.length-1]; };
    const renderEx = focus => {
      $('exList').innerHTML = ex.map((e,i) => {
        const h = exHistory(e.name, E && E.id), last = h[h.length-1], best = h.length ? Math.max(...h.map(x => topKg(x.sets))) : 0;
        return `<div class="ex"><div class="exh"><b>${esc(e.name)}</b><button type="button" class="link" data-rmex="${i}" aria-label="${esc(e.name)} hareketini kaldır">Kaldır</button></div>
          <div class="exlast">${last ? `Geçen sefer (${esc(dShort(last.date))}): <b>${esc(fmtSets(last.sets))}</b>${best ? ` · en iyi ${kgTxt(best)} kg` : ''}${topKg(last.sets) ? ' · hepsini rahat yaptıysan bu sefer biraz artır' : ''}` : 'İlk kez kaydediyorsun 🌱'}</div>
          ${e.sets.map((x,j) => `<div class="set"><span class="sn" aria-hidden="true">${j+1}</span><label>Tekrar<input inputmode="numeric" enterkeyhint="next" data-r="${i}.${j}" value="${esc(x.r || '')}" aria-label="${esc(e.name)} ${j+1}. set tekrar"></label><label>Kilo (kg)<input inputmode="decimal" enterkeyhint="next" data-kg="${i}.${j}" value="${x.kg ? esc(String(x.kg).replace('.', ',')) : ''}" placeholder="vücut" aria-label="${esc(e.name)} ${j+1}. set kilo"></label><button type="button" class="mini" data-rmset="${i}.${j}" aria-label="${esc(e.name)} ${j+1}. seti sil">✕</button></div>`).join('')}
          <div class="row"><button type="button" class="mini" data-addset="${i}">+ Set</button>${last ? `<button type="button" class="mini" data-copy="${i}">Geçen seferkini yaz</button>` : ''}</div></div>`;
      }).join('');
      if (focus) { const f = $('exList').querySelector(focus); if (f) f.focus(); }
    };
    const addEx = () => {
      const name = $('exName').value.trim().slice(0, 60); if (!name) return;
      const k = exKey(name), known2 = exNames().get(k) || EX_COMMON.find(n => exKey(n) === k) || name;
      if (!ex.some(e => exKey(e.name) === k)) {
        const last = lastOf(known2);
        ex.push({name: known2, sets: last ? last.sets.map(x => ({r: x.r, kg: x.kg})) : [{r: '', kg: ''}]});
        markDirty();
      }
      $('exName').value = '';
      renderEx(`[data-r="${ex.findIndex(e => exKey(e.name) === k)}.0"]`);
    };
    $('exAdd').addEventListener('click', addEx);
    $('exName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addEx(); } });
    // set alanlarında Enter formu göndermesin, sonraki alana geçsin
    $('exList').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      const fs = [...$('dlgBody').querySelectorAll('#exList input, #exName')], i = fs.indexOf(e.target);
      if (fs[i + 1]) fs[i + 1].focus();
    });
    let repeatSure = false;
    $('exRepeat').addEventListener('click', () => {
      const kb = $('kinds').querySelector('[aria-pressed=true]'), kind = kb ? kb.dataset.k : '';
      const cand = data.logs.filter(l => l.type === 'spor' && l.ex && l.ex.length && (!E || l.id !== E.id)).sort((a,b) => before(a,b) ? 1 : -1);
      const src = cand.find(l => l.kind === kind) || cand[0];
      if (!src) { $('dlgErr').textContent = 'Henüz hareket kaydettiğin bir antrenman yok.'; return; }
      if (ex.length && !repeatSure) { repeatSure = true; $('dlgErr').textContent = 'Yazdığın hareketlerin yerine geçecek. Emin isen bir daha bas.'; return; }
      repeatSure = false; markDirty();
      ex = clone(src.ex); $('dlgErr').textContent = '';
      if (!$('aMin').value) $('aMin').value = src.min;
      renderEx();
    });
    $('exList').addEventListener('input', e => {
      const el = e.target, r = el.dataset.r, k = el.dataset.kg;
      if (r) { const [i,j] = r.split('.').map(Number); ex[i].sets[j].r = parseInt(el.value, 10) || ''; }
      if (k) { const [i,j] = k.split('.').map(Number); const v = parseFloat(el.value.replace(',', '.')); ex[i].sets[j].kg = isFinite(v) ? v : ''; }
    });
    $('exList').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rmex) { markDirty(); ex.splice(+b.dataset.rmex, 1); renderEx(); }
      else if (b.dataset.rmset) { markDirty(); const [i,j] = b.dataset.rmset.split('.').map(Number); ex[i].sets.splice(j, 1); if (!ex[i].sets.length) ex.splice(i, 1); renderEx(); }
      else if (b.dataset.addset) { markDirty(); const i = +b.dataset.addset, s0 = ex[i].sets[ex[i].sets.length-1] || {r:'', kg:''}; ex[i].sets.push({r: s0.r, kg: s0.kg}); renderEx(`[data-r="${i}.${ex[i].sets.length-1}"]`); }
      else if (b.dataset.copy) { const i = +b.dataset.copy, last = lastOf(ex[i].name); if (last) { markDirty(); ex[i].sets = last.sets.map(x => ({r: x.r, kg: x.kg})); renderEx(); } }
    });
    // dinlenme sayacı: arka planda da doğru kalsın diye bitiş zamanına göre sayar
    let restEnd = 0, restInt = 0, actx = null;
    const restStop = () => { clearInterval(restInt); restInt = 0; restEnd = 0; if ($('rest')) $('rest').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); };
    dlgOnClose = () => { restStop(); try { actx && actx.close(); } catch {} };
    $('rest').addEventListener('click', e => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      const on = b.getAttribute('aria-pressed') === 'true';
      restStop(); $('restOut').textContent = ''; $('restSr').textContent = '';
      if (on) return;
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.resume) actx.resume(); } catch { actx = null; }
      b.setAttribute('aria-pressed', 'true'); restEnd = Date.now() + b.dataset.s * 1000;
      $('restSr').textContent = `Dinlenme sayacı başladı: ${b.textContent}`;
      const tick = () => {
        if (!$('restOut')) { restStop(); return; }
        const left = Math.ceil((restEnd - Date.now()) / 1000);
        if (left > 0) { $('restOut').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`; return; }
        restStop(); $('restOut').textContent = 'Süre doldu 💪'; $('restSr').textContent = 'Dinlenme bitti, sıradaki sete geç.';
        try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch {}
        try { if (actx) [0, .45].forEach(dt => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.value = .15; o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + dt); o.stop(actx.currentTime + dt + .3); }); } catch {}
      };
      tick(); restInt = setInterval(tick, 250);
    });
    renderEx();
  }
  $('mins').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { markDirty(); $('aMin').value = b.dataset.m; } });
}
const editLog = id => { if (!need()) return; const l = data.logs.find(x => x.id === id); if (l) addActivity(l.type, l.date, l); };
function addWeight(date){
  if (!need()) return;
  const t = today(), d0 = date || t, last = lastKg(d0) || lastKg(), had = data.weights.find(w => w.date === d0);
  openDlg('Kilo ekle', `
    <label class="f">Kilon (kg)<input id="kKg" type="text" inputmode="decimal" autocomplete="off" value="${had ? String(had.kg).replace('.', ',') : last ? String(last).replace('.', ',') : ''}" required></label>
    <label class="f">Tarih<input id="kDate" type="date" value="${d0}" max="${t}" required></label>
    <p class="muted small" style="margin:0">Aynı güne ikinci kez girersen eskisinin yerine geçer. En doğrusu her gün aynı saatte, sabah tartılmak.</p>`,
    'Kaydet', async () => {
      const kg = Math.round(num('kKg') * 10) / 10, d = $('kDate').value;
      if (!(kg >= 30 && kg <= 300)) throw new Error('30 ile 300 arasında bir kilo yaz.');
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      const prev = lastKg();
      await change(() => { data.weights = data.weights.filter(w => w.date !== d); data.weights.push({date: d, kg, at: Date.now()}); },
        `⚖️ ${nf.format(kg)} kg kaydedildi` + (prev && d === t ? ` (${kg - prev > 0 ? '+' : kg - prev < 0 ? '−' : ''}${nf.format(Math.abs(kg - prev))})` : ''));
      if (prev && d === t) pop(kg < prev ? '📉 −' + nf.format(prev - kg) : kg > prev ? '📈 +' + nf.format(kg - prev) : '⚖️ =', $('qKilo'));
    });
}
function openDay(s){
  if (!need()) return;
  const t = today(), list = logsOn(s), w = data.weights.find(x => x.date === s), st = dayState(s);
  const planned = isPlanned(s);
  const lines = list.map(l => { const name = l.type === 'spor' ? (l.kind || 'Spor') : 'Yürüyüş';
      return `<div class="item"><span class="dot" style="background:${l.type === 'spor' ? 'var(--hot)' : 'var(--walk)'}"></span><div><b>${emoOf(l)} ${esc(name)}</b> · ${l.min} dk${l.ex ? `<div class="d">${exSummary(l)}</div>` : ''}${l.note ? `<div class="d">${esc(l.note)}</div>` : ''}</div><span class="acts"><button class="mini" type="button" data-edit="${esc(l.id)}" aria-label="${esc('Düzenle: ' + name + ', ' + l.min + ' dk')}">Düzenle</button><button class="mini" type="button" data-del="${esc(l.id)}" aria-label="${esc('Sil: ' + name + ', ' + l.min + ' dk')}">Sil</button></span></div>`; }).join('')
    + (w ? `<div class="item"><span class="dot" style="background:var(--blue2)"></span><div><b>${nf.format(w.kg)} kg</b></div><button class="mini" type="button" data-delw="${esc(s)}" aria-label="${esc('Sil: ' + nf.format(w.kg) + ' kg kilo kaydı')}">Sil</button></div>` : '')
    + mealsOn(s).map(m => mealRow(m)).join('');
  const future = s > t;
  openDlg(cap(dLong(s)), `
    <div class="muted small">${planned ? 'Spor günün.' : 'Spor günün değil.'} ${st === 'miss' ? 'Bu gün spor kaydı yok.' : ''}</div>
    <div class="log" id="dayLog">${lines || '<p class="muted" style="margin:0">Bu güne ait kayıt yok.</p>'}</div>
    ${future ? '<p class="muted small" style="margin:0">İleri tarihe kayıt eklenmez; günü izinli işaretleyebilirsin.</p>' : `<div class="row"><button class="go mini" type="button" id="dS">🏋️ Spor</button><button class="mini" type="button" id="dW">🚶 Yürüyüş</button><button class="mini" type="button" id="dK">⚖️ ${w ? 'Kiloyu değiştir' : 'Kilo'}</button><button class="mini" type="button" id="dM">🍽️ Öğün</button></div>`}
    ${sporOn(s) ? '' : `<button class="mini" type="button" id="dX">${data.excused[s] ? 'İzinli işaretini kaldır' : 'İzinli / hasta olarak işaretle'}</button>`}`, null, null);
  if (!future) {
    $('dS').addEventListener('click', () => { closeDlg(); addActivity('spor', s); });
    $('dW').addEventListener('click', () => { closeDlg(); addActivity('yuruyus', s); });
    $('dK').addEventListener('click', () => { closeDlg(); addWeight(s); });
    $('dM').addEventListener('click', () => { closeDlg(); openMeal(s); });
  }
  if ($('dX')) $('dX').addEventListener('click', async () => {
    const on = !data.excused[s]; closeDlg();
    try { await change(() => { if (on) data.excused[s] = 1; else delete data.excused[s]; }, on ? 'İzinli işaretlendi, seri bozulmaz' : 'İzinli işareti kaldırıldı'); } catch (e) { toast(e.message); }
  });
  $('dayLog').addEventListener('click', e => {
    const b = e.target.closest('[data-del]'), bw = e.target.closest('[data-delw]'), ed = e.target.closest('[data-edit]');
    const em = e.target.closest('[data-editm]'), dm = e.target.closest('[data-delm]');
    if (b) { closeDlg(); del(b.dataset.del); } else if (bw) { closeDlg(); delWeight(bw.dataset.delw); } else if (ed) { closeDlg(); editLog(ed.dataset.edit); }
    else if (em) { closeDlg(); editMeal(em.dataset.editm); } else if (dm) { closeDlg(); delMeal(dm.dataset.delm); }
  });
}
async function del(id){
  try { await change(() => { data.logs = data.logs.filter(l => l.id !== id); }, 'Kayıt silindi'); } catch (e) { toast(e.message); }
}
async function delWeight(d){
  try { await change(() => { data.weights = data.weights.filter(w => w.date !== d); }, 'Kilo kaydı silindi'); } catch (e) { toast(e.message); }
}

/* ---------- öğün ekleme: fotoğraf / yazı / ses → yapay zekâ tahmini → düzelt → kaydet ---------- */
// fotoğrafı küçült: daha hızlı gider, kalite tahmine yeter
async function shrink(file){
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const s = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('blob')), 'image/jpeg', .85));
  } finally { URL.revokeObjectURL(url); }
}
function aiPrompt(text, nPhotos){
  return `Sen deneyimli bir diyetisyensin. Görevin: kullanıcının ${nPhotos ? `gönderdiği ${nPhotos} yemek fotoğrafındaki` : ''}${nPhotos && text ? ' ve ' : ''}${text ? 'aşağıdaki açıklamasındaki' : ''} yiyecek ve içecekleri tek tek belirleyip besin değerlerini tahmin etmek.
Kurallar:
- Türk mutfağını ve Türkiye'deki tipik porsiyonları esas al (kepçe, kase, dilim, su bardağı, yemek kaşığı gibi).
- Fotoğrafta tabak, çatal, el gibi ipuçlarından porsiyonu tahmin et. Açıklamada miktar yazıyorsa o miktar fotoğraftan önceliklidir.
- Birden fazla fotoğraf aynı öğünün farklı açıları olabilir; aynı yiyeceği iki kez sayma.
- Görünmeyen yağ, şeker ve sosu makul varsay ve bunu notta kısaca söyle.
- Her kalem için ad (miktarıyla, ör. "Mercimek çorbası (1 kase)"), gram (g), kcal, protein (p), karbonhidrat (c) ve yağ (f) gram olarak ver. Her sayı tek bir değer olsun, aralık değil.
- Yiyecek göremiyor ya da anlayamıyorsan items boş olsun ve notta nedenini yaz.
Kullanıcının açıklaması: «${text ? text.replace(/[«»]/g, '"') : 'yok'}»
Yalnızca şu biçimde geçerli JSON döndür, başka hiçbir şey yazma:
{"items":[{"name":"Mercimek çorbası (1 kase)","g":250,"kcal":180,"p":9,"c":26,"f":5}],"guven":"düşük|orta|yüksek","not":"kısa Türkçe not"}`;
}
function openMeal(date, E, fav){
  if (!need()) return;
  const t = today(), id = E ? E.id : uid();
  let slot = E ? E.slot : defSlot(), photos = [], urls = [], ctrl = null;
  let items = (E ? E.items : fav ? fav.items : []).map(x => ({...x, b: {...x}}));
  const favs = data.favs.filter(f => !fav || f.id !== fav.id).slice(0, 12);
  openDlg(E ? 'Öğünü düzenle' : '🍽️ Öğün ekle', `
    ${!E && !fav && ai ? '<button type="button" class="mini" id="toDayW">📝 Bütün günü tek seferde yaz →</button>' : ''}
    <div class="chips" id="slots" role="group" aria-label="Öğün">${SLOTS.map(s => `<button type="button" data-sl="${s[0]}" aria-pressed="${s[0] === slot}">${s[2]} ${s[1]}</button>`).join('')}</div>
    ${favs.length ? `<div><div class="muted small" style="margin-bottom:6px">⭐ Favorilerden ekle</div><div class="chips" id="mFavs">${favs.map(f => `<button type="button" data-mf="${esc(f.id)}">${esc(f.name)} · ${nf0.format(sumItems(f.items).kcal)}</button>`).join('')}</div></div>` : ''}
    <div class="exbox" id="aiBox"${ai ? '' : ' hidden'}>
      <b>✨ Fotoğraf çek ya da anlat</b>
      <div class="row"><label class="btnlike" for="mPhoto">📷 Fotoğraf ekle</label><input id="mPhoto" class="sr" type="file" accept="image/*" multiple><span class="muted small">en fazla 3; aynı tabağın farklı açıları da olur</span></div>
      <div class="photos" id="mPh"></div>
      <div class="mtext"><textarea id="mText" rows="2" maxlength="300" aria-label="Ne yedin?" placeholder="ör. 1 kase mercimek çorbası, 2 dilim ekmek, çoban salata (az yağlı)">${E && E.note ? esc(E.note) : ''}</textarea><button type="button" class="mini" id="mMic" hidden aria-pressed="false" aria-label="Sesle anlat">🎤</button></div>
      <div class="muted small" id="mPart" aria-live="polite"></div>
      <button type="button" class="go" id="mAi">✨ Kaloriyi hesapla</button>
      <div class="small" id="mAiOut" aria-live="polite"></div>
    </div>
    <div style="display:grid;gap:8px"><div class="exh"><b>Yediklerin</b><button type="button" class="mini" id="mAddItem">+ Elle ekle</button></div><div id="mItems" style="display:grid;gap:8px"></div></div>
    <div class="mtot" id="mTot" aria-live="polite"></div>
    <label class="f">Tarih<input id="mDate" type="date" value="${E ? E.date : (date || t)}" max="${t}" required></label>
    ${E ? '' : '<div class="wd"><label><input type="checkbox" id="mFav"> ⭐ Favorilere de kaydet</label></div>'}`,
    E ? 'Güncelle' : 'Kaydet', async () => {
      const d = $('mDate').value;
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      const clean = items.map(cleanItem).filter(Boolean);
      if (!clean.length) throw new Error(ai ? 'Önce ✨ Kaloriyi hesapla’ya bas ya da “+ Elle ekle” ile yiyecek gir.' : '“+ Elle ekle” ile en az bir yiyecek gir.');
      const meal = {id, date: d, slot, items: clean, at: E ? (E.at || Date.now()) : Date.now()};
      const note = $('mText').value.trim().slice(0, 200); if (note) meal.note = note;
      const tot = sumItems(clean), addFav = !!($('mFav') && $('mFav').checked), sl = slotOf(slot);
      await change(() => {
        data.meals = data.meals.filter(m => m.id !== id); data.meals.push(meal);
        if (addFav) { const nm = mealName(meal).slice(0, 60); data.favs = [{id: uid(), name: nm, items: clone(clean)}, ...data.favs.filter(f => f.name !== nm)].slice(0, 50); }
      }, E ? '✏️ Öğün güncellendi' : `${sl[2]} ${sl[1]}: ${nf0.format(tot.kcal)} kcal eklendi`);
      if (nDay !== d) { nDay = d; renderNut(); }
      if (!E) pop('🍽️ +' + nf0.format(tot.kcal), $('qMeal'));
    });
  $('dlg').classList.add('wide');
  if ($('toDayW')) $('toDayW').addEventListener('click', () => { const d = $('mDate').value; closeDlg(); openDayWrite(isDate(d) ? d : t); });
  const showTot = () => { const s = sumItems(items); $('mTot').innerHTML = `Toplam <b>${nf0.format(s.kcal)} kcal</b> · protein ${nf.format(s.p)} g · karb. ${nf.format(s.c)} g · yağ ${nf.format(s.f)} g`; };
  const KEYS = [['g','Gram'],['kcal','kcal'],['p','Protein g'],['c','Karb. g'],['f','Yağ g']];
  const renderItems = focus => {
    $('mItems').innerHTML = items.length ? items.map((x, i) => `<div class="fi"><div class="exadd"><input data-n="${i}" value="${esc(x.name)}" maxlength="60" aria-label="${i + 1}. yiyeceğin adı" placeholder="Yiyecek adı"><button type="button" class="link" data-rm="${i}" aria-label="${esc((x.name || 'Yiyecek') + ' kaldır')}">Kaldır</button></div>
      <div class="nums">${KEYS.map(([k,l]) => `<label>${l}<input inputmode="decimal" data-k="${k}" data-i="${i}" value="${x[k] ? esc(dec(x[k])) : ''}" aria-label="${esc((x.name || 'Yiyecek') + ' ' + l)}"></label>`).join('')}</div></div>`).join('')
      : `<p class="muted small" style="margin:0">${ai ? 'Henüz yiyecek yok. Fotoğraf ekle ya da ne yediğini yaz, sonra ✨ Kaloriyi hesapla. ' : ''}İstersen “+ Elle ekle” ile kendin de girebilirsin.</p>`;
    showTot();
    if (focus) { const f = $('mItems').querySelector(focus); if (f) f.focus(); }
  };
  // gramı değiştirince kalori ve makrolar orantılı değişir; kaloriyi elle yazarsan o esas alınır
  $('mItems').addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.n !== undefined) { items[+el.dataset.n].name = el.value; return; }
    const k = el.dataset.k; if (!k) return;
    const i = +el.dataset.i, x = items[i], v = pnum(el.value);
    if (k === 'g' && x.b.g > 0 && v > 0) {
      const s = v / x.b.g; x.g = v;
      for (const q of ['kcal','p','c','f']) { x[q] = q === 'kcal' ? Math.round(x.b[q] * s) : r1(x.b[q] * s); const inp = $('mItems').querySelector(`[data-k="${q}"][data-i="${i}"]`); if (inp) inp.value = x[q] ? dec(x[q]) : ''; }
    } else { x[k] = v; x.b = {g: x.g, kcal: x.kcal, p: x.p, c: x.c, f: x.f}; }
    showTot();
  });
  $('mItems').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { markDirty(); items.splice(+b.dataset.rm, 1); renderItems(); } });
  $('mAddItem').addEventListener('click', () => { markDirty(); items.push({name: '', g: 0, kcal: 0, p: 0, c: 0, f: 0, b: {g: 0, kcal: 0, p: 0, c: 0, f: 0}}); renderItems(`[data-n="${items.length - 1}"]`); });
  $('slots').addEventListener('click', e => { const b = e.target.closest('[data-sl]'); if (!b) return; markDirty(); slot = b.dataset.sl; $('slots').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  if ($('mFavs')) $('mFavs').addEventListener('click', e => { const b = e.target.closest('[data-mf]'); if (!b) return; const f = data.favs.find(x => x.id === b.dataset.mf); if (!f) return; markDirty(); items.push(...f.items.map(x => ({...x, b: {...x}}))); renderItems(); });
  // fotoğraflar
  const renderPh = () => {
    urls.forEach(u => URL.revokeObjectURL(u)); urls = photos.map(p => URL.createObjectURL(p));
    $('mPh').innerHTML = urls.map((u, i) => `<div class="ph"><img src="${u}" alt="${i + 1}. fotoğraf"><button type="button" data-rp="${i}" aria-label="${i + 1}. fotoğrafı kaldır">✕</button></div>`).join('');
  };
  $('mPhoto').addEventListener('change', async e => {
    const files = [...e.target.files].slice(0, Math.max(0, 3 - photos.length)); e.target.value = '';
    if (!files.length) { $('dlgErr').textContent = 'En fazla 3 fotoğraf eklenebilir.'; return; }
    for (const f of files) { try { photos.push(await shrink(f)); markDirty(); } catch { $('dlgErr').textContent = 'Bir fotoğraf açılamadı. Başka bir fotoğraf ya da ekran görüntüsü dene.'; } }
    renderPh();
  });
  $('mPh').addEventListener('click', e => { const b = e.target.closest('[data-rp]'); if (b) { photos.splice(+b.dataset.rp, 1); renderPh(); } });
  // sesle anlat
  if (dict) {
    $('mMic').hidden = false;
    $('mMic').addEventListener('click', () => {
      if ($('mMic').getAttribute('aria-pressed') === 'true') { dict.stop().catch(() => {}); return; }
      dictTarget = $('mText');
      dict.start().catch(err => { if (err && err.code === 'not_granted') { $('mMic').hidden = true; dict = null; } else if (!(err && err.code === 'dismissed')) $('dlgErr').textContent = 'Mikrofon açılamadı; yazarak anlatabilirsin.'; });
    });
  }
  // yapay zekâ tahmini
  $('mAi').addEventListener('click', async () => {
    const text = $('mText').value.trim().slice(0, 300), seq = dlgSeq, out = $('mAiOut');
    $('dlgErr').textContent = '';
    if (!ai) return;
    if (!text && !photos.length) { $('dlgErr').textContent = 'Fotoğraf ekle ya da ne yediğini yaz.'; return; }
    if (items.length && !$('mAi').dataset.sure) { $('mAi').dataset.sure = '1'; $('dlgErr').textContent = 'Listedeki yiyeceklerin yerine yeni tahmin gelecek. Emin isen bir daha bas.'; return; }
    delete $('mAi').dataset.sure;
    // limits okunamazsa fotoğrafı engelleme; asıl istek sonucu belirlesin
    let lim = null; try { lim = await ai.limits(); } catch {}
    if (photos.length && lim && lim.images === false) { $('dlgErr').textContent = 'Bu görünümde fotoğraf gönderilemiyor; ne yediğini yazarak dene.'; return; }
    $('mAi').disabled = true; $('mAi').textContent = 'Hesaplanıyor…'; out.textContent = '';
    ctrl = new AbortController();
    try {
      const opts = {modelTier: 'default', signal: ctrl.signal};
      if (photos.length) opts.images = photos;
      const res = await ai(aiPrompt(text, photos.length), opts);
      if (seq !== dlgSeq) return;
      const raw = String(res && res.text || ''), a = raw.indexOf('{'), z = raw.lastIndexOf('}');
      let j = null; try { j = JSON.parse(raw.slice(a, z + 1)); } catch {}
      if (!j || !Array.isArray(j.items)) throw {code: 'parse'};
      const got = j.items.map(cleanItem).filter(Boolean).slice(0, 30);
      if (!got.length) { out.textContent = 'Yiyecek bulunamadı. ' + txt(j.not, 240); return; }
      items = got.map(x => ({...x, b: {...x}})); markDirty(); renderItems();
      const gv = txt(j.guven, 20);
      out.textContent = `${gv ? 'Tahmin güveni: ' + gv + '. ' : ''}${txt(j.not, 240)} Değerleri kontrol et; gramı değiştirince diğerleri orantılı güncellenir.`;
    } catch (err) {
      if (seq !== dlgSeq || (err && err.name === 'AbortError')) return;
      const c = err && err.code;
      $('dlgErr').textContent = c === 'not_granted' ? 'Yapay zekâya izin verilmedi; değerleri elle girebilirsin.'
        : c === 'rate_limited' ? 'Çok sık istek gönderildi; biraz bekleyip tekrar dene.'
        : c === 'parse' ? 'Cevap okunamadı; bir kez daha dene.' : 'Tahmin alınamadı. Tekrar dene ya da elle gir.';
    } finally {
      if (seq === dlgSeq) { $('mAi').disabled = false; $('mAi').textContent = '✨ Kaloriyi hesapla'; }
    }
  });
  dlgOnClose = () => {
    try { ctrl && ctrl.abort(); } catch {}
    try { if (dict && $('mMic') && $('mMic').getAttribute('aria-pressed') === 'true') dict.stop().catch(() => {}); } catch {}
    dictTarget = null; urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  };
  renderItems();
}
/* ---------- günü tek seferde yaz: tek metin → öğünlere ayrılmış tahmin → hepsini kaydet ---------- */
function dayPrompt(text){
  return `Sen deneyimli bir diyetisyensin. Kullanıcı bir günde yiyip içtiklerini tek bir metinde anlattı. Görevin: yiyecekleri öğünlere ayırmak ve her kalemin besin değerini tahmin etmek.
Kurallar:
- Öğün kodları: "kahvalti", "ogle", "aksam", "ara". Metindeki sabah / öğle / akşam / gece ifadelerine göre ayır; belirsizse en olası öğünü seç. Hiç bahsedilmeyen öğünü ekleme (ör. "kahvaltı yapmadım" diyorsa kahvaltı yok).
- Türk mutfağını ve Türkiye'deki tipik porsiyonları esas al (kepçe, kase, kaşık, dilim, su bardağı). Kurum, iş yeri ya da yemekhane yemeği için standart toplu yemek porsiyonunu düşün.
- "az", "yarım", "birkaç kaşık", "3-4 tane" gibi ifadeleri makul miktara çevir; aralık söylendiyse ortasını al.
- Görünmeyen yağı makul varsay ve notta kısaca söyle.
- Su, sade soda, şekersiz çay ve kahve gibi kalorisiz içecekleri kalem olarak ekleme. Kullanıcı gün boyu içtiği su miktarını söylediyse "su_ml" alanına mililitre olarak yaz, söylemediyse 0.
- Her kalem için ad (miktarıyla, ör. "Tavuk sote (1 porsiyon)"), gram (g), kcal, protein (p), karbonhidrat (c), yağ (f) gram olarak ver. Her sayı tek değer olsun.
Kullanıcının anlatımı: «${text.replace(/[«»]/g, '"')}»
Yalnızca şu biçimde geçerli JSON döndür, başka hiçbir şey yazma:
{"meals":[{"slot":"ogle","items":[{"name":"Mercimek çorbası (1 kase)","g":250,"kcal":180,"p":9,"c":26,"f":5}]}],"su_ml":0,"guven":"düşük|orta|yüksek","not":"kısa Türkçe not"}`;
}
function openDayWrite(date){
  if (!need()) return;
  const t = today();
  let meals = [], water = 0, ctrl = null;
  openDlg('📝 Günü tek seferde yaz', `
    <label class="f">Hangi gün?<input id="dwDate" type="date" value="${date || t}" max="${t}" required></label>
    <div class="muted small" id="dwExist"></div>
    <div class="mtext"><textarea id="dwText" rows="5" maxlength="1200" aria-label="Bugün neler yedin ve içtin?" placeholder="ör. Kahvaltı yapmadım. Öğlen kurumda mercimek çorbası, tavuk sote bir tabak, yarım tabak pilav, ayran. Akşam evde kuru fasulye 1 tabak, 3 kaşık pilav, cacık. Gün içinde 3 litre su."></textarea><button type="button" class="mini" id="mMic" hidden aria-pressed="false" aria-label="Sesle anlat">🎤</button></div>
    <div class="muted small" id="mPart" aria-live="polite"></div>
    <button type="button" class="go" id="dwAi">✨ Öğünlere ayır ve hesapla</button>
    <div class="small" id="dwOut" aria-live="polite"></div>
    <div id="dwPrev" style="display:grid;gap:8px"></div>`, 'Hepsini kaydet', async () => {
      const d = $('dwDate').value;
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      if (!meals.length && !water) throw new Error('Önce ✨ Öğünlere ayır ve hesapla’ya bas.');
      const note = $('dwText').value.trim().slice(0, 200), tot = sumItems(meals.flatMap(m => m.items)), now = Date.now();
      await change(() => {
        // kimlikler tahmin gelince bir kez üretilir: kayıt zaman aşımına uğrayıp yeniden denenirse çift kayıt olmaz
        const ids = new Set(meals.map(m => m.id));
        data.meals = data.meals.filter(x => !ids.has(x.id));
        meals.forEach((m, i) => data.meals.push({id: m.id, date: d, slot: m.slot, items: clone(m.items), at: now + i, ...(note ? {note} : {})}));
        if (water) data.water[d] = water;
      }, `📝 ${meals.length} öğün kaydedildi · ${nf0.format(tot.kcal)} kcal${water ? ` · 💧 ${nf0.format(water)} ml` : ''}`);
      if (nDay !== d) { nDay = d; renderNut(); }
    });
  $('dlg').classList.add('wide');
  const showExist = () => { const d = $('dwDate').value, n = isDate(d) ? mealsOn(d).length : 0;
    $('dwExist').textContent = n ? `Bu güne zaten ${n} öğün kayıtlı; yenileri onlara eklenir (silinmez).` : ''; };
  const renderPrev = () => {
    const tot = sumItems(meals.flatMap(m => m.items));
    $('dwPrev').innerHTML = meals.map((m, i) => { const s = sumItems(m.items);
        return `<div class="fi"><div class="exh"><select data-msl="${i}" aria-label="${i + 1}. öğün" style="width:auto">${SLOTS.map(x => `<option value="${x[0]}"${x[0] === m.slot ? ' selected' : ''}>${x[2]} ${x[1]}</option>`).join('')}</select><span><b>${nf0.format(s.kcal)} kcal</b> · protein ${nf.format(s.p)} g</span><button type="button" class="link" data-rmm="${i}" aria-label="${i + 1}. öğünü kaldır">Kaldır</button></div>
          <div class="muted small">${m.items.map(x => `${esc(x.name)} · ${nf0.format(x.kcal)} kcal`).join('<br>')}</div></div>`; }).join('')
      + (water ? `<div class="mtot">💧 Su: <b>${nf0.format(water)} ml</b> <button type="button" class="link" id="dwNoWater">kaydetme</button></div>` : '')
      + (meals.length ? `<div class="mtot">Toplam <b>${nf0.format(tot.kcal)} kcal</b> · protein ${nf.format(tot.p)} g · karb. ${nf.format(tot.c)} g · yağ ${nf.format(tot.f)} g<div class="muted small">Kaydettikten sonra her öğünü Beslenme kartında “Düzenle” ile gram gram düzeltebilirsin.</div></div>` : '');
  };
  $('dwDate').addEventListener('change', showExist);
  $('dwPrev').addEventListener('change', e => { const s = e.target.closest('[data-msl]'); if (s) { markDirty(); meals[+s.dataset.msl].slot = s.value; } });
  $('dwPrev').addEventListener('click', e => {
    const b = e.target.closest('[data-rmm]'); if (b) { markDirty(); meals.splice(+b.dataset.rmm, 1); renderPrev(); }
    if (e.target.id === 'dwNoWater') { water = 0; renderPrev(); }
  });
  if (dict) {
    $('mMic').hidden = false;
    $('mMic').addEventListener('click', () => {
      if ($('mMic').getAttribute('aria-pressed') === 'true') { dict.stop().catch(() => {}); return; }
      dictTarget = $('dwText');
      dict.start().catch(err => { if (err && err.code === 'not_granted') { $('mMic').hidden = true; dict = null; } else if (!(err && err.code === 'dismissed')) $('dlgErr').textContent = 'Mikrofon açılamadı; yazarak anlatabilirsin.'; });
    });
  }
  $('dwAi').addEventListener('click', async () => {
    const text = $('dwText').value.trim().slice(0, 1200), seq = dlgSeq;
    $('dlgErr').textContent = '';
    if (!ai) return;
    if (text.length < 8) { $('dlgErr').textContent = 'Gün içinde neler yediğini birkaç cümleyle yaz ya da söyle.'; return; }
    if (meals.length && !$('dwAi').dataset.sure) { $('dwAi').dataset.sure = '1'; $('dlgErr').textContent = 'Aşağıdaki tahminin yerine yenisi gelecek. Emin isen bir daha bas.'; return; }
    delete $('dwAi').dataset.sure;
    $('dwAi').disabled = true; $('dwAi').textContent = 'Hesaplanıyor…'; $('dwOut').textContent = '';
    ctrl = new AbortController();
    try {
      const res = await ai(dayPrompt(text), {modelTier: 'default', signal: ctrl.signal});
      if (seq !== dlgSeq) return;
      const raw = String(res && res.text || ''), a = raw.indexOf('{'), z = raw.lastIndexOf('}');
      let j = null; try { j = JSON.parse(raw.slice(a, z + 1)); } catch {}
      if (!j || !Array.isArray(j.meals)) throw {code: 'parse'};
      meals = j.meals.filter(m => m && typeof m === 'object').map(m => ({slot: SLOTS.some(s => s[0] === m.slot) ? m.slot : 'ara',
        items: (Array.isArray(m.items) ? m.items : []).map(cleanItem).filter(Boolean).slice(0, 30)})).filter(m => m.items.length).slice(0, 8)
        .sort((x, y) => slotIx(x.slot) - slotIx(y.slot)).map((m, i) => ({...m, id: uid() + i}));
      water = Math.round(numIn(j.su_ml, 0, 10000, 0) / 50) * 50;
      markDirty(); renderPrev();
      const gv = txt(j.guven, 20);
      $('dwOut').textContent = meals.length || water ? `${gv ? 'Tahmin güveni: ' + gv + '. ' : ''}${txt(j.not, 240)} Öğünleri kontrol et, yanlış ayrıldıysa öğün adını değiştir.` : 'Yiyecek bulunamadı. ' + txt(j.not, 240);
    } catch (err) {
      if (seq !== dlgSeq || (err && err.name === 'AbortError')) return;
      const c = err && err.code;
      $('dlgErr').textContent = c === 'not_granted' ? 'Yapay zekâya izin verilmedi; öğünleri “+ Öğün ekle” ile elle girebilirsin.'
        : c === 'rate_limited' ? 'Çok sık istek gönderildi; biraz bekleyip tekrar dene.'
        : c === 'parse' ? 'Cevap okunamadı; bir kez daha dene.' : 'Tahmin alınamadı. Tekrar dene.';
    } finally {
      if (seq === dlgSeq) { $('dwAi').disabled = false; $('dwAi').textContent = '✨ Öğünlere ayır ve hesapla'; }
    }
  });
  dlgOnClose = () => {
    try { ctrl && ctrl.abort(); } catch {}
    try { if (dict && $('mMic') && $('mMic').getAttribute('aria-pressed') === 'true') dict.stop().catch(() => {}); } catch {}
    dictTarget = null;
  };
  showExist();
}
const editMeal = id => { if (!need()) return; const m = data.meals.find(x => x.id === id); if (m) openMeal(m.date, m); };
async function delMeal(id){
  try { await change(() => { data.meals = data.meals.filter(m => m.id !== id); }, 'Öğün silindi'); } catch (e) { toast(e.message); }
}
async function setWater(v, d = nDay){
  v = Math.max(0, Math.min(20000, Math.round(v)));
  try { await change(() => { if (v) data.water[d] = v; else delete data.water[d]; }); } catch (e) { toast(e.message); }
}
function openNutGoals(){
  if (!need()) return;
  const n = data.nut, kg = lastKg(), h = data.profile.height, tg = +data.profile.target;
  const pace = n.kcal ? n.pace : (tg && kg && kg > tg ? -500 : 0);
  let sex = n.sex;
  openDlg('🎯 Beslenme hedefleri', `
    <div class="goals">
      <label class="f">Günlük kalori (kcal)<input id="nK" inputmode="numeric" value="${n.kcal || ''}" placeholder="ör. 2100"></label>
      <label class="f">Günlük protein (g)<input id="nP" inputmode="numeric" value="${n.protein || ''}" placeholder="ör. 130"></label>
      <label class="f">Günlük su (ml)<input id="nW" inputmode="numeric" value="${n.water || 2500}"></label>
    </div>
    <div class="exbox"><b>Bilmiyorsan hesaplayayım</b>
      <div class="muted small">Günlük harcamanı Mifflin-St Jeor formülüyle tahmin eder. Sonuç bir başlangıç noktası; 2–3 haftada kilona bakıp ayarlarsın.</div>
      <div class="seg" id="nSex" role="group" aria-label="Cinsiyet (formül için)"><button type="button" data-s="k" aria-pressed="${sex === 'k'}">Kadın</button><button type="button" data-s="e" aria-pressed="${sex === 'e'}">Erkek</button></div>
      <div class="goals">
        <label class="f">Yaş<input id="nAge" inputmode="numeric" value="${n.age || ''}"></label>
        <label class="f">Boy (cm)<input id="nH" inputmode="numeric" value="${h || ''}"></label>
        <label class="f">Kilo (kg)<input id="nKg" inputmode="decimal" value="${kg ? esc(dec(kg)) : ''}"></label>
      </div>
      <label class="f">Hareket düzeyi<select id="nAct">${ACTS.map(([v,l]) => `<option value="${v}"${v === n.act ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">Amacın<select id="nPace">${PACES.map(([v,l]) => `<option value="${v}"${v === pace ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <button type="button" class="mini go" id="nCalc">Hesapla ve doldur</button>
      <div class="small" id="nCalcOut" aria-live="polite"></div>
    </div>`, 'Kaydet', async () => {
      const kcal = Math.round(pnum($('nK').value)), prot = Math.round(pnum($('nP').value)), water = Math.round(pnum($('nW').value)) || 2500;
      if (kcal && (kcal < 800 || kcal > 6000)) throw new Error('Kalori hedefini 800 ile 6.000 arasında yaz.');
      if (prot < 0 || prot > 400) throw new Error('Protein hedefini 0 ile 400 g arasında yaz.');
      if (water < 500 || water > 8000) throw new Error('Su hedefini 500 ile 8.000 ml arasında yaz.');
      const hh = Math.round(pnum($('nH').value)), age = Math.round(pnum($('nAge').value));
      // boş bırakılabilir; yazıldıysa geçerli olmalı (sessizce silinmesin)
      if (age && (age < 15 || age > 100)) throw new Error('Yaşı 15 ile 100 arasında yaz ya da boş bırak.');
      if (hh && (hh < 100 || hh > 250)) throw new Error('Boyu 100 ile 250 cm arasında yaz ya da boş bırak.');
      await change(() => {
        data.nut = {kcal, protein: prot, water, sex, age: age || 0, act: +$('nAct').value, pace: +$('nPace').value};
        if (hh >= 100 && hh <= 250) data.profile = {...data.profile, height: hh};
      }, '🎯 Beslenme hedefleri kaydedildi');
      renderGoals();
    });
  $('nSex').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; markDirty(); sex = b.dataset.s; $('nSex').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('nCalc').addEventListener('click', () => {
    const age = pnum($('nAge').value), hh = pnum($('nH').value), w = pnum($('nKg').value), act = +$('nAct').value, pc = +$('nPace').value;
    $('dlgErr').textContent = '';
    if (!sex) { $('dlgErr').textContent = 'Formül için Kadın ya da Erkek seç.'; return; }
    if (!(age >= 15 && age <= 100)) { $('dlgErr').textContent = 'Yaşını yaz (15–100).'; return; }
    if (!(hh >= 100 && hh <= 250)) { $('dlgErr').textContent = 'Boyunu cm olarak yaz.'; return; }
    if (!(w >= 30 && w <= 300)) { $('dlgErr').textContent = 'Kilonu yaz.'; return; }
    const bmr = 10 * w + 6.25 * hh - 5 * age + (sex === 'e' ? 5 : -161), tdee = bmr * act, floor = sex === 'e' ? 1500 : 1200;
    // fazla kiloda protein hedef kiloya göre (hedef yoksa ya da üstündeyse şu anki kiloya göre)
    const pw = tg && tg < w ? tg : w;
    const raw = Math.round((tdee + pc) / 50) * 50, kcal = Math.max(floor, raw), prot = Math.round(pw * 1.6);
    $('nK').value = kcal; $('nP').value = prot; markDirty();
    $('nCalcOut').innerHTML = `Bazal metabolizma ~<b>${nf0.format(bmr)}</b> kcal, günlük harcama ~<b>${nf0.format(tdee)}</b> kcal. Hedef <b>${nf0.format(kcal)} kcal</b>${kcal > raw ? ` (çok düşük kalori sağlıksız olduğu için ${nf0.format(floor)} kcal alt sınırı uygulandı)` : ''}, protein <b>${prot} g</b> (${pw < w ? 'hedef kilon ' + nf0.format(pw) + ' kg' : 'kilon'} × 1,6 g; kas korumak için). Kaydet’e basmayı unutma.`;
  });
}

/* ---------- olaylar ---------- */
$('nav').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) showTab(b.dataset.go); });
$('week').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) openDay(b.dataset.d); });
$('tNut').addEventListener('click', e => {
  if (e.target.closest('[data-tw]')) setWater((data.water[today()] || 0) + 250, today());
  else if (e.target.closest('[data-go2]')) { nDay = today(); renderNut(); showTab('beslenme'); }
});
$('sceneText').addEventListener('click', e => { const b = e.target.closest('[data-scene]'); if (!b) return;
  if (b.dataset.scene === 'kilo') addWeight(); else { showTab('ilerleme'); $('gTarget').scrollIntoView({block: 'center'}); $('gTarget').focus({preventScroll: true}); } });
$('qSpor').addEventListener('click', () => addActivity('spor'));
$('qWalk').addEventListener('click', () => addActivity('yuruyus'));
$('qKilo').addEventListener('click', () => addWeight());
$('qMeal').addEventListener('click', () => openMeal(today()));
$('nAdd').addEventListener('click', () => openMeal(nDay));
$('nGoal').addEventListener('click', openNutGoals);
$('nDayW').addEventListener('click', () => openDayWrite(nDay));
const shiftDay = n => { if (!data) return; const d = addDays(nDay, n); if (d > today()) return; nDay = d; renderNut(); };
$('nPrev').addEventListener('click', () => shiftDay(-1));
$('nNext').addEventListener('click', () => shiftDay(1));
$('nToday').addEventListener('click', () => { if (!data) return; nDay = today(); renderNut(); });
$('nutSec').addEventListener('click', e => {
  if (!data) return;
  const q = s => e.target.closest(s);
  let b;
  if ((b = q('[data-gl]'))) { const i = +b.dataset.gl, cur = data.water[nDay] || 0, top = (i + 1) * 250; setWater(cur >= top && cur < top + 250 ? i * 250 : top); }
  else if ((b = q('[data-wadd]'))) setWater((data.water[nDay] || 0) + +b.dataset.wadd);
  else if ((b = q('[data-nd]'))) { nDay = b.dataset.nd; renderNut(); }
  else if (q('[data-ngoal]')) openNutGoals();
  else if ((b = q('[data-fav]'))) { const f = data.favs.find(x => x.id === b.dataset.fav); if (f) openMeal(nDay, null, f); }
  else if ((b = q('[data-unfav]'))) { const id = b.dataset.unfav; change(() => { data.favs = data.favs.filter(f => f.id !== id); }, 'Favorilerden çıkarıldı').catch(err => toast(err.message)); }
  else if ((b = q('[data-editm]'))) editMeal(b.dataset.editm);
  else if ((b = q('[data-delm]'))) delMeal(b.dataset.delm);
});
$('cal').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) openDay(b.dataset.d); });
const shiftMonth = n => { if (!data) return; let [y,m] = calMonth.split('-').map(Number); m += n; if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; } calMonth = `${y}-${pad(m)}`; renderCal(); };
$('calPrev').addEventListener('click', () => shiftMonth(-1));
$('calNext').addEventListener('click', () => shiftMonth(1));
$('calToday').addEventListener('click', () => { if (!data) return; calMonth = today().slice(0,7); renderCal(); });
$('wRange').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; wRange = +b.dataset.r; $('wRange').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (data) renderWeight(); });
const wNear = e => { const svg = $('wchart'), r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * ((svg.clientWidth || r.width) / r.width); let bi = -1, bd = Infinity; wPts.forEach((q,i) => { const d = Math.abs(q.x - x); if (d < bd) { bd = d; bi = i; } }); return bi; };
$('wchart').addEventListener('pointermove', e => { if (wPts.length) wShow(wNear(e)); });
$('wchart').addEventListener('click', e => { if (wPts.length) wShow(wNear(e)); });
$('wchart').addEventListener('keydown', e => {
  if (!wPts.length || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
  e.preventDefault();
  const i = e.key === 'Home' ? 0 : e.key === 'End' ? wPts.length - 1 : wSel < 0 ? wPts.length - 1 : wSel + (e.key === 'ArrowRight' ? 1 : -1);
  wShow(Math.max(0, Math.min(wPts.length - 1, i)));
});
$('logFilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; logFilter = b.dataset.f; logLimit = 8; $('logFilter').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (data) renderLog(); });
$('logMore').addEventListener('click', () => { logLimit += 30; renderLog(); });
$('log').addEventListener('click', e => {
  const b = e.target.closest('[data-del]'), bw = e.target.closest('[data-delw]'), ed = e.target.closest('[data-edit]');
  const em = e.target.closest('[data-editm]'), dm = e.target.closest('[data-delm]');
  if (b) del(b.dataset.del); else if (bw) delWeight(bw.dataset.delw); else if (ed) editLog(ed.dataset.edit);
  else if (em) editMeal(em.dataset.editm); else if (dm) delMeal(dm.dataset.delm);
});
$('jNew').addEventListener('click', () => addActivity('spor'));
$('jEx').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b && need()) openExercise(b.dataset.ex); });
$('goalForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!need()) return;
  const days = DOW.filter(d => $('gd' + d) && $('gd' + d).checked);
  const sp = Math.min(10000, Math.max(0, Math.round(num('gSpor')) || 0)), wk = Math.min(10000, Math.max(0, Math.round(num('gWalk')) || 0));
  const h = num('gHeight'), tg = num('gTarget');
  if (!days.length) { $('goalMsg').textContent = 'En az bir spor günü seç.'; return; }
  if (h > 0 && (h < 100 || h > 250)) { $('goalMsg').textContent = 'Boyunu 100 ile 250 cm arasında yaz.'; return; }
  if (tg > 0 && (tg < 30 || tg > 300)) { $('goalMsg').textContent = 'Hedef kiloyu 30 ile 300 arasında yaz.'; return; }
  $('gSave').disabled = true;
  try {
    await change(() => {
      const t = today(), same = data.goals.days.length === days.length && days.every(d => data.goals.days.includes(d));
      if (!same) { data.plans = data.plans.filter(p => p.from < t); data.plans.push({from: t, days: [...days]}); }
      data.goals = {spor: sp, walk: wk, days}; data.profile = {height: h > 0 ? Math.round(h) : 0, target: tg > 0 ? Math.round(tg * 10) / 10 : 0}; });
    $('goalMsg').textContent = 'Kaydedildi.'; setTimeout(() => $('goalMsg').textContent = '', 2500);
  } catch (err) { $('goalMsg').textContent = err.message; }
  finally { $('gSave').disabled = false; }
});
$('copyBtn').addEventListener('click', async () => {
  if (!need()) return;
  try { await navigator.clipboard.writeText(JSON.stringify(data)); toast('Yedek panoya kopyalandı. Notlar uygulamasına yapıştırıp saklayabilirsin.'); }
  catch {
    openDlg('Yedek', `<p class="muted small" style="margin:0">Kopyalama izni verilmedi. Aşağıdaki metnin tamamını seçip kopyala.</p><textarea id="bkOut" rows="8" readonly aria-label="Yedek metni">${esc(JSON.stringify(data))}</textarea>`, null, null);
    $('bkOut').select();
  }
});
$('pasteBtn').addEventListener('click', () => {
  if (!need()) return;
  openDlg('Yedekten geri yükle', `<p class="muted small" style="margin:0">İndirdiğin yedek dosyasını seç ya da kopyaladığın yedek metnini yapıştır. Şu anki verilerin yerine geçer (hemen ardından “Geri al” ile dönebilirsin). Yalnızca kendi aldığın yedekleri yükle.</p><label class="f">Yedek dosyası<input id="bkFile" type="file" accept=".json,application/json"></label><textarea id="bkIn" rows="6" placeholder="ya da yedek metnini buraya yapıştır" aria-label="Yedek metni"></textarea>`, 'Geri yükle', async () => {
    let d; try { d = JSON.parse($('bkIn').value); } catch { throw new Error('Bu metin bir yedek gibi görünmüyor.'); }
    if (!d || typeof d !== 'object' || !Array.isArray(d.logs)) throw new Error('Bu metin bir yedek gibi görünmüyor.');
    const m = migrate(d), dropped = d.logs.length - m.logs.length;
    await change(() => { data = m; }, 'Yedek geri yüklendi' + (dropped > 0 ? ` (${dropped} bozuk kayıt atlandı)` : ''));
    renderGoals();
  });
  $('bkFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 5e6) { $('dlgErr').textContent = 'Dosya bir yedek için fazla büyük.'; return; }
    try { $('bkIn').value = await f.text(); markDirty(); } catch { $('dlgErr').textContent = 'Dosya okunamadı.'; }
  });
});
let downloads = null;
$('dlBtn').addEventListener('click', async () => {
  if (!downloads || !need()) return;
  try {
    await downloads.save({filename: `sporum-yedek-${today()}.json`, data: JSON.stringify(data, null, 1)});
    toast('Yedek indirildi. Geri yüklemek için “Yedekten geri yükle”de bu dosyayı seç.');
  } catch (err) {
    const c = err && err.code;
    if (c === 'declined') return;
    if (c === 'rate_limited') toast('Biraz bekleyip tekrar dene.');
    else if (c === 'host_unavailable') toast('Bu uygulama dosya kaydedemiyor. Sayfayı tarayıcıdan aç ya da “Yedeği kopyala”yı kullan.');
    else { toast('İndirme şu an yapılamıyor. “Yedeği kopyala”yı kullanabilirsin.'); $('dlBtn').hidden = true; }
  }
});
if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then(d => { downloads = d; $('dlBtn').hidden = !d; }).catch(() => {});
// yemek tahmini için Claude ve sesle yazma: yoksa sayfa elle girişle çalışır
if (window.claude && typeof window.claude.use === 'function') {
  window.claude.use('sample').then(s => { ai = s; if (data) { renderNut(); renderCoach(); } if (s && $('aiBox')) $('aiBox').hidden = false; }).catch(() => {});
  window.claude.use('dictation').then(d => {
    if (!d) return;
    dict = d;
    d.onPartial(({text}) => { const p = $('mPart'); if (p) p.textContent = text ? '🎤 ' + text : ''; });
    d.onFinal(({text}) => {
      const p = $('mPart'); if (p) p.textContent = '';
      if (!dictTarget || !document.contains(dictTarget) || !text) return;
      const v = dictTarget.value; dictTarget.value = (v && !/\s$/.test(v) ? v + ' ' : v) + text;
      dictTarget.dispatchEvent(new Event('input', {bubbles: true}));
    });
    d.onState(({state}) => { const b = $('mMic'); if (!b) return; const on = state === 'listening'; b.setAttribute('aria-pressed', on); b.textContent = on ? '⏹️' : '🎤'; b.setAttribute('aria-label', on ? 'Dinlemeyi durdur' : 'Sesle anlat'); });
  }).catch(() => {});
}
const sro = new ResizeObserver(() => { if (data) renderScene(); });
sro.observe($('scene'));
const wro = new ResizeObserver(() => { if (data) renderWeight(); });
wro.observe($('wchart'));


/* ---------- antrenman geçmişi: grafikler ---------- */
let hRange = 12, hExSel = '', hMetric = 'top', hBuckets = [], hProgPts = [];
const monthKey = s => s.slice(0, 7);
const monShort = k => parse(k + '-01').toLocaleDateString('tr-TR', {month:'short', year:'2-digit'});
function hBucketList(){
  // seçili aralığı haftalara böler; 26 haftadan uzunsa aylara
  const t = today(), endW = weekStart(t);
  let weeks = hRange;
  if (!weeks) {
    const first = [startDay(), ...data.logs.map(l => l.date)].sort()[0] || t;
    weeks = Math.max(1, Math.round((parse(endW) - parse(weekStart(first))) / (7 * 864e5)) + 1);
  }
  if (weeks <= 26) return Array.from({length: weeks}, (_, i) => { const ws = addDays(endW, -7 * (weeks - 1 - i)); return {from: ws, to: addDays(ws, 6), label: i === weeks - 1 ? 'Bu hafta' : dShort(ws), mon: false}; });
  const from = addDays(endW, -7 * (weeks - 1)), res = [];
  let k = monthKey(from);
  while (k <= monthKey(t)) {
    const [y, m] = k.split('-').map(Number), last = iso(new Date(y, m, 0));
    res.push({from: k < monthKey(from) ? from : (k + '-01' < from ? from : k + '-01'), to: last, label: monShort(k), mon: true});
    k = iso(new Date(y, m, 1)).slice(0, 7);
  }
  return res;
}
function renderHistory(){
  if (!$('hVol')) return;
  const B = hBuckets = hBucketList(), from = B[0].from, to = B[B.length - 1].to;
  const list = data.logs.filter(l => l.date >= from && l.date <= to);
  const spor = list.filter(l => l.type === 'spor');
  const sporMin = spor.reduce((a,l) => a + l.min, 0), walkMin = list.filter(l => l.type === 'yuruyus').reduce((a,l) => a + l.min, 0);
  const vol = spor.reduce((a,l) => a + volOf(l.ex), 0), kcal = list.reduce((a,l) => a + kcalOf(l), 0);
  const nW = Math.max(1, Math.round((parse(to) - parse(from)) / (7 * 864e5)));
  $('hFigs').innerHTML = [
    [nf0.format(spor.length), 'antrenman', 'hot'],
    [nf.format(spor.length / nW), 'haftada ortalama', ''],
    [nf0.format(sporMin + walkMin) + '<small> dk</small>', 'toplam hareket', ''],
    [vol ? nf0.format(vol) + '<small> kg</small>' : '—', 'kaldırılan toplam', ''],
    [kcal ? nf0.format(kcal) + '<small> kcal</small>' : '—', 'tahmini yakılan', 'pos']
  ].map(fig).join('');
  // haftalık / aylık sütunlar
  const svg = $('hVol'), W = svg.clientWidth || 600, H = 220, L = 38, R = 8, T = 12, Bt = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  $('hVolTitle').textContent = B[0].mon ? 'Aylık hareket' : 'Haftalık hareket';
  const st = B.map(b => { const ls = list.filter(l => l.date >= b.from && l.date <= b.to);
    return {spor: ls.filter(l => l.type === 'spor').reduce((a,l) => a + l.min, 0), walk: ls.filter(l => l.type === 'yuruyus').reduce((a,l) => a + l.min, 0), n: ls.filter(l => l.type === 'spor').length}; });
  const goal = B[0].mon ? 0 : data.goals.spor + data.goals.walk;
  const max = Math.max(goal, ...st.map(s => s.spor + s.walk), 30);
  const Y = v => T + (1 - v / max) * (H - T - Bt), bw = (W - L - R) / B.length, gap = Math.min(6, bw * .25);
  let h = '';
  const step = max > 600 ? 200 : max > 300 ? 100 : max > 120 ? 60 : 30;
  for (let v = 0; v <= max; v += step) h += `<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`;
  st.forEach((s, i) => {
    const x = L + i * bw + gap / 2, w = Math.max(2, bw - gap), ys = Y(s.spor), yw = Y(s.spor + s.walk);
    if (s.spor) h += `<rect x="${x.toFixed(1)}" y="${ys.toFixed(1)}" width="${w.toFixed(1)}" height="${(Y(0) - ys).toFixed(1)}" fill="var(--hot)" rx="3"/>`;
    if (s.walk) h += `<rect x="${x.toFixed(1)}" y="${yw.toFixed(1)}" width="${w.toFixed(1)}" height="${(ys - yw).toFixed(1)}" fill="var(--walk)" rx="3"/>`;
    h += `<rect data-i="${i}" x="${(L + i * bw).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - T - Bt}" fill="transparent"/>`;
  });
  if (goal) h += `<line x1="${L}" x2="${W-R}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--ink)" stroke-opacity=".5" stroke-width="2" stroke-dasharray="5 4"/>`;
  const every = Math.max(1, Math.ceil(B.length / Math.max(2, Math.floor((W - L - R) / 64))));
  B.forEach((b, i) => { if (i % every === 0 || i === B.length - 1) h += `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H-8}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(b.label)}</text>`; });
  svg.innerHTML = h;
  svg.setAttribute('aria-label', `${B[0].mon ? 'Aylık' : 'Haftalık'} hareket grafiği: ${B.length} ${B[0].mon ? 'ay' : 'hafta'}, toplam ${sporMin} dk spor ve ${walkMin} dk yürüyüş.`);
  hBuckets.forEach((b, i) => { b.s = st[i]; });
  $('hVolTip').textContent = list.length ? 'Bir sütuna dokun; o dönemin dakikaları burada görünür.' : 'Bu aralıkta kayıt yok.';
  // spor türleri
  const kinds = new Map(); spor.forEach(l => { const k = l.kind || 'Diğer'; const o = kinds.get(k) || {min: 0, n: 0}; o.min += l.min; o.n++; kinds.set(k, o); });
  const kl = [...kinds.entries()].sort((a,b) => b[1].min - a[1].min), km = Math.max(1, ...kl.map(k => k[1].min));
  $('hKinds').innerHTML = kl.length ? kl.map(([k,o]) => `<div class="hkind"><span>${(KINDS.find(x => x[0] === k) || KINDS[KINDS.length-1])[2]} ${esc(k)}</span><div class="tr" role="img" aria-label="${esc(k)}: ${o.min} dakika"><i style="width:${o.min / km * 100}%"></i></div><span class="muted">${o.n} kez · ${nf0.format(o.min)} dk</span></div>`).join('')
    : '<p class="muted" style="margin:0">Bu aralıkta spor kaydı yok.</p>';
  renderProg(from);
}
function renderProg(from){
  const names = exNames(), sel = $('hEx');
  if (!names.size) {
    sel.innerHTML = '<option value="">—</option>'; sel.disabled = true;
    const svg = $('hProg'), W = svg.clientWidth || 600; svg.setAttribute('viewBox', `0 0 ${W} 220`);
    svg.innerHTML = `<text x="${W/2}" y="110" text-anchor="middle" fill="var(--muted)" font-size="14">Henüz hareket kaydı yok. Antrenman yazarken hareket ve set ekle.</text>`;
    $('hProgTip').textContent = ''; hProgPts = []; return;
  }
  sel.disabled = false;
  const keys = [...names.keys()];
  if (!keys.includes(hExSel)) hExSel = keys[0];
  sel.innerHTML = keys.map(k => `<option value="${esc(k)}" ${k === hExSel ? 'selected' : ''}>${esc(names.get(k))}</option>`).join('');
  const name = names.get(hExSel), all = exHistory(name);
  const val = x => hMetric === 'e1' ? e1rm(x.sets) : hMetric === 'vol' ? x.sets.reduce((a,y) => a + y.r * (y.kg || 0), 0) : topKg(x.sets);
  const unit = 'kg';
  let pts = all.filter(x => x.date >= from).map(x => ({x, v: val(x)})).filter(p => p.v > 0);
  const svg = $('hProg'), W = svg.clientWidth || 600, H = 220, L = 44, R = 12, T = 14, Bt = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  hProgPts = [];
  if (!pts.length) {
    const why = all.some(x => val(x) > 0) ? 'Bu aralıkta bu hareketin kaydı yok; “Tümü”ne bak.' : (hMetric === 'e1' ? 'Tahmini maksimum için 12 tekrar ve altında kilolu set gerekir.' : 'Bu harekette kilo girilmemiş.');
    svg.innerHTML = `<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--muted)" font-size="14">${esc(why)}</text>`;
    $('hProgTip').textContent = ''; return;
  }
  const vs = pts.map(p => p.v); let lo = Math.min(...vs), hi = Math.max(...vs);
  const padv = Math.max((hi - lo) * .15, hi * .05, 1); lo = Math.max(0, Math.floor(lo - padv)); hi = Math.ceil(hi + padv);
  const t0 = parse(pts[0].x.date).getTime(), t1 = Math.max(t0 + 864e5, parse(pts[pts.length-1].x.date).getTime());
  const X = s => pts.length === 1 ? (L + W - R) / 2 : L + (parse(s).getTime() - t0) / (t1 - t0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - Bt);
  let h = '';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; h += `<line x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${L-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--muted)">${nf0.format(v)}</text>`; }
  let best = 0;
  hProgPts = pts.map(p => { const pr = p.v > best && best > 0; best = Math.max(best, p.v); return {...p, pr, cx: X(p.x.date), cy: Y(p.v)}; });
  if (pts.length > 1) h += `<polyline fill="none" stroke="var(--blue2)" stroke-width="3" stroke-linejoin="round" points="${hProgPts.map(p => p.cx.toFixed(1) + ',' + p.cy.toFixed(1)).join(' ')}"/>`;
  h += hProgPts.map((p, i) => `<circle data-i="${i}" cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${p.pr ? 6 : 4.5}" fill="${p.pr ? '#f5b301' : 'var(--hot)'}" stroke="var(--card)" stroke-width="1.5"/>`).join('');
  h += `<text x="${L}" y="${H-6}" font-size="11" fill="var(--muted)">${esc(dShort(pts[0].x.date))}</text>${pts.length > 1 ? `<text x="${W-R}" y="${H-6}" text-anchor="end" font-size="11" fill="var(--muted)">${esc(dShort(pts[pts.length-1].x.date))}</text>` : ''}`;
  svg.innerHTML = h;
  const first = pts[0].v, last = pts[pts.length-1].v, diff = last - first;
  const mName = hMetric === 'e1' ? 'tahmini maksimum' : hMetric === 'vol' ? 'toplam hacim' : 'en yüksek kilo';
  svg.setAttribute('aria-label', `${name} ${mName} grafiği: ${pts.length} antrenman, ilki ${nf.format(first)} ${unit}, sonuncusu ${nf.format(last)} ${unit}.`);
  $('hProgTip').innerHTML = pts.length > 1
    ? `${esc(name)}: ${esc(mName)} ${esc(nf.format(first))} → <b>${esc(nf.format(last))} ${unit}</b> (${diff > 0 ? '<span class="pos">+' + esc(nf.format(diff)) + '</span>' : diff < 0 ? '<span class="neg">−' + esc(nf.format(-diff)) + '</span>' : '±0'} ${unit}). Sarı noktalar rekor.`
    : `${esc(name)}: ${esc(mName)} ${esc(nf.format(last))} ${unit}. Bir antrenman daha girince çizgi oluşur.`;
}
function hVolShow(i){
  const b = hBuckets[i]; if (!b || !b.s) return;
  const lbl = b.mon ? cap(parse(b.to).toLocaleDateString('tr-TR', {month:'long', year:'numeric'})) : `${dShort(b.from)} – ${dShort(b.to)} haftası`;
  $('hVolTip').textContent = `${lbl}: ${b.s.n} antrenman, ${b.s.spor} dk spor, ${b.s.walk} dk yürüyüş.`;
}
function hProgShow(i){
  const p = hProgPts[i]; if (!p) return;
  const e = e1rm(p.x.sets), v = p.x.sets.reduce((a,y) => a + y.r * (y.kg || 0), 0);
  $('hProgTip').textContent = `${cap(dLong(p.x.date))}: ${fmtSets(p.x.sets)}${v ? ' · ' + nf0.format(v) + ' kg toplam' : ''}${e ? ' · tahmini maks. ~' + kgTxt(e) + ' kg' : ''}${p.pr ? ' · 🏆 rekor' : ''}`;
  $('hProg').querySelectorAll('circle[data-i]').forEach(c => c.setAttribute('stroke', +c.dataset.i === i ? 'var(--ink)' : 'var(--card)'));
}
$('hRange').addEventListener('click', e => { const b = e.target.closest('button[data-r]'); if (!b || !data) return; hRange = +b.dataset.r; $('hRange').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderHistory(); });
$('hMetric').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b || !data) return; hMetric = b.dataset.m; $('hMetric').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderHistory(); });
$('hEx').addEventListener('change', e => { hExSel = e.target.value; if (data) renderHistory(); });
$('hVol').addEventListener('click', e => { const r = e.target.closest('rect[data-i]'); if (r) hVolShow(+r.dataset.i); });
$('hProg').addEventListener('click', e => { const c = e.target.closest('circle[data-i]'); if (c) hProgShow(+c.dataset.i); });
const hro = new ResizeObserver(() => { if (data) renderHistory(); });
hro.observe($('hVol'));

/* ---------- vücut ölçüleri: hesaba ve yedeğe kaydedilir (data.body) ---------- */
const BODY = [['waist','Bel'],['chest','Göğüs'],['hips','Kalça'],['arm','Kol'],['thigh','Bacak (uyluk)'],['neck','Boyun']];
let bSel = 'waist', bPts = [];
const bodySorted = () => [...data.body].sort((a,b) => a.date < b.date ? -1 : 1);
const whrFmt = new Intl.NumberFormat('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
function whrStatus(r){
  const sex = data && data.nut && data.nut.sex;
  if (sex === 'e') return r < 0.9 ? ['İdeal aralık', 'pos'] : r < 1.0 ? ['Orta risk', 'hot'] : ['Yüksek risk', 'neg'];
  if (sex === 'k') return r < 0.8 ? ['İdeal aralık', 'pos'] : r < 0.85 ? ['Orta risk', 'hot'] : ['Yüksek risk', 'neg'];
  return ['Ref: E <0,90 · K <0,80', ''];
}
function renderBody(){
  if (!$('bFigs')) return;
  const all = bodySorted();
  const cards = BODY.map(([k,l]) => {
    const h = all.filter(x => x[k]), last = h[h.length-1], first = h[0];
    const d = last && first && h.length > 1 ? last[k] - first[k] : null;
    return `<div class="mbox"><span>${l}</span><b>${last ? nf.format(last[k]) + '<small style="font-size:15px"> cm</small>' : '—'}</b><span>${d === null ? (last ? dShort(last.date) : 'kayıt yok') : (d < 0 ? '<span class="pos">−' + nf.format(-d) + '</span>' : d > 0 ? '+' + nf.format(d) : '±0') + ' cm, ilk ölçümden beri'}</span></div>`;
  });
  const lw = all.filter(x => x.waist).pop(), lh = all.filter(x => x.hips).pop();
  if (lw && lh) {
    const r = lw.waist / lh.hips, [st, cls] = whrStatus(r);
    cards.push(`<div class="mbox"><span>Bel / Kalça (WHR)</span><b class="${cls}">${whrFmt.format(r)}</b><span>${esc(st)}</span></div>`);
  } else {
    cards.push(`<div class="mbox"><span>Bel / Kalça (WHR)</span><b>—</b><span>bel ve kalça girince hesaplanır</span></div>`);
  }
  $('bFigs').innerHTML = cards.join('');
  const sel = $('bSel');
  sel.innerHTML = BODY.map(([k,l]) => `<option value="${k}" ${k === bSel ? 'selected' : ''}>${l}</option>`).join('');
  const svg = $('bChart'), W = svg.clientWidth || 600, H = 220, L = 40, R = 12, T = 14, Bt = 26;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const pts = all.filter(x => x[bSel]), lbl = BODY.find(b => b[0] === bSel)[1];
  bPts = [];
  if (!pts.length) {
    svg.innerHTML = `<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--muted)" font-size="14">${esc(all.length ? lbl + ' için henüz ölçü yok.' : 'Henüz ölçü yok. “+ Ölçü ekle”ye bas.')}</text>`;
    $('bTip').textContent = '';
  } else {
    const vs = pts.map(p => p[bSel]); let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < 4) { lo -= 2; hi += 2; }
    lo = Math.floor(lo - 1); hi = Math.ceil(hi + 1);
    const t0 = parse(pts[0].date).getTime(), t1 = Math.max(t0 + 864e5, parse(pts[pts.length-1].date).getTime());
    const X = s => pts.length === 1 ? (L + W - R) / 2 : L + (parse(s).getTime() - t0) / (t1 - t0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - Bt);
    let h = '';
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; h += `<line x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)"/><text x="${L-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--muted)">${nf.format(Math.round(v * 10) / 10)}</text>`; }
    bPts = pts.map(p => ({p, cx: X(p.date), cy: Y(p[bSel])}));
    if (pts.length > 1) h += `<polyline fill="none" stroke="var(--walk)" stroke-width="3" stroke-linejoin="round" points="${bPts.map(q => q.cx.toFixed(1) + ',' + q.cy.toFixed(1)).join(' ')}"/>`;
    h += bPts.map((q, i) => `<circle data-i="${i}" cx="${q.cx.toFixed(1)}" cy="${q.cy.toFixed(1)}" r="5" fill="var(--walk-ink)" stroke="var(--card)" stroke-width="1.5"/>`).join('');
    h += `<text x="${L}" y="${H-6}" font-size="11" fill="var(--muted)">${esc(dShort(pts[0].date))}</text>${pts.length > 1 ? `<text x="${W-R}" y="${H-6}" text-anchor="end" font-size="11" fill="var(--muted)">${esc(dShort(pts[pts.length-1].date))}</text>` : ''}`;
    svg.innerHTML = h;
    svg.setAttribute('aria-label', `${lbl} grafiği: ${pts.length} ölçüm, ilki ${nf.format(vs[0])} cm, sonuncusu ${nf.format(vs[vs.length-1])} cm.`);
    $('bTip').textContent = 'Bir noktaya dokun; o günün ölçüsü burada görünür.';
  }
  const rec = [...all].reverse().slice(0, 6);
  $('bLog').innerHTML = rec.map(x => `<div class="item"><span class="dot" style="background:var(--walk)"></span><div><b>${esc(cap(dLong(x.date)))}</b><div class="d">${BODY.filter(([k]) => x[k]).map(([k,l]) => `${l} ${nf.format(x[k])}`).join(' · ')} cm</div></div><span class="row" style="gap:6px"><button class="mini" type="button" data-bed="${esc(x.date)}">Düzelt</button><button class="mini" type="button" data-bdel="${esc(x.date)}" aria-label="${esc('Sil: ' + dShort(x.date) + ' ölçüleri')}">Sil</button></span></div>`).join('');
}
function addBody(date){
  if (!need()) return;
  const t = today(), d0 = date || t, had = data.body.find(x => x.date === d0), last = bodySorted().pop();
  const val = k => had && had[k] ? dec(had[k]) : '';
  openDlg(had ? 'Ölçüleri düzelt' : 'Ölçü ekle', `
    <label class="f">Tarih<input id="bDate" type="date" value="${d0}" max="${t}" required></label>
    <div class="mfields">${BODY.map(([k,l]) => `<label class="f">${l} (cm)<input id="b_${k}" type="text" inputmode="decimal" autocomplete="off" value="${val(k)}" placeholder="${last && last[k] ? 'son: ' + dec(last[k]) : ''}"></label>`).join('')}</div>
    <div id="bWhrLive" class="muted small" style="margin:0" aria-live="polite"></div>
    <p class="muted small" style="margin:0">İstediğin kadarını doldur, boş bırakılanlar kaydedilmez. Aynı güne yeniden girersen o günün ölçüleri güncellenir.</p>`,
    'Kaydet', async () => {
      const d = $('bDate').value;
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      const o = {date: d, at: Date.now()}; let n = 0;
      for (const [k,l] of BODY) {
        const raw = $('b_' + k).value.trim(); if (!raw) continue;
        const v = Math.round(pnum(raw) * 10) / 10;
        if (!(v >= 10 && v <= 300)) throw new Error(`${l} için 10 ile 300 cm arasında bir değer yaz.`);
        o[k] = v; n++;
      }
      if (!n) throw new Error('En az bir ölçü yaz.');
      await change(() => { data.body = data.body.filter(x => x.date !== d); data.body.push(o); }, `📏 ${n} ölçü kaydedildi`);
    });
  const updWhr = () => {
    const w = pnum($('b_waist').value), h = pnum($('b_hips').value), el = $('bWhrLive');
    if (!el) return;
    if (w >= 10 && w <= 300 && h >= 10 && h <= 300) {
      const r = w / h, [st, cls] = whrStatus(r);
      el.innerHTML = `📐 Bel / Kalça Oranı (WHR): <b class="${cls}">${whrFmt.format(r)}</b> · ${esc(st)}`;
    } else el.textContent = '';
  };
  $('b_waist').addEventListener('input', updWhr);
  $('b_hips').addEventListener('input', updWhr);
  updWhr();
}
$('bAdd').addEventListener('click', () => addBody());
$('bSel').addEventListener('change', e => { bSel = e.target.value; if (data) renderBody(); });
$('bChart').addEventListener('click', e => {
  const c = e.target.closest('circle[data-i]'); if (!c) return; const q = bPts[+c.dataset.i]; if (!q) return;
  $('bTip').textContent = `${cap(dLong(q.p.date))}: ${BODY.find(b => b[0] === bSel)[1]} ${nf.format(q.p[bSel])} cm`;
  $('bChart').querySelectorAll('circle[data-i]').forEach(x => x.setAttribute('stroke', x === c ? 'var(--ink)' : 'var(--card)'));
});
$('bLog').addEventListener('click', async e => {
  const ed = e.target.closest('[data-bed]'), dl = e.target.closest('[data-bdel]');
  if (ed) addBody(ed.dataset.bed);
  else if (dl) { const d = dl.dataset.bdel; try { await change(() => { data.body = data.body.filter(x => x.date !== d); }, 'Ölçü kaydı silindi'); } catch (err) { toast(err.message); } }
});
new ResizeObserver(() => { if (data) renderBody(); }).observe($('bChart'));

/* ---------- su geçmişi: mevcut su kayıtlarından (data.water), son 14 gün ---------- */
function renderWaterHist(){
  if (!$('wHist')) return;
  const g = data.nut.water || 2500, t = today(), days = Array.from({length: 14}, (_, i) => addDays(t, i - 13));
  const v = days.map(d => data.water[d] || 0), ok = v.filter(x => x >= g).length, logged = v.filter(Boolean);
  let run = 0; for (let i = days.length - 1; i >= 0; i--) { if (v[i] >= g) run++; else if (i === days.length - 1) continue; else break; }
  $('wHist').innerHTML = `<h3 style="margin-top:18px">💧 Son 14 gün su</h3>
    <div class="muted small">${logged.length ? `Hedefi ${ok}/14 gün tutturdun · günlük ortalama ${nf.format(logged.reduce((a,x) => a + x, 0) / logged.length / 250)} bardak${run > 1 ? ` · ${run} gündür üst üste hedefte 🔥` : ''}` : 'Henüz su kaydı yok. Yukarıdaki bardaklara dokunarak ekle.'}</div>
    <div class="wh" role="img" aria-label="${esc(`Son 14 günde su hedefi ${ok} gün tutturuldu`)}">${v.map((x, i) => `<i class="${x >= g ? 'ok' : ''}" style="height:${Math.min(100, x / g * 100)}%" title="${esc(dShort(days[i]) + ': ' + nf.format(x / 250) + ' bardak')}"></i>`).join('')}</div>
    <div class="whl"><span>${esc(dShort(days[0]))}</span><span>Bugün</span></div>`;
}

/* ---------- ilerleme fotoğrafları: yalnızca bu cihazda (IndexedDB), hiçbir yere gönderilmez ---------- */
const PDB = {db: null, ok: null,
  open(){
    if (this.ok !== null) return Promise.resolve(this.ok);
    return new Promise(res => {
      try {
        const r = indexedDB.open('sporum-photos', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('photos', {keyPath: 'id'});
        r.onsuccess = () => { this.db = r.result; res(this.ok = true); };
        r.onerror = r.onblocked = () => res(this.ok = false);
      } catch { res(this.ok = false); }
    });
  },
  tx(mode, fn){ return new Promise((ok, no) => { const t = this.db.transaction('photos', mode), s = t.objectStore('photos'), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error('db')); }); },
  all(){ return this.tx('readonly', s => s.getAll()); },
  put(o){ return this.tx('readwrite', s => s.put(o)); },
  del(id){ return this.tx('readwrite', s => s.delete(id)); }
};
let photos = [], pUrls = new Map(), pA = '', pB = '';
const pUrl = p => { if (!pUrls.has(p.id)) pUrls.set(p.id, URL.createObjectURL(p.blob)); return pUrls.get(p.id); };
async function loadPhotos(){
  if (!(await PDB.open())) {
    $('pNote').textContent = '🔒 Bu görünümde tarayıcı fotoğraf saklamaya izin vermiyor. Sayfayı normal bir tarayıcı penceresinde aç (gizli pencere olmasın).';
    $('pAdd').disabled = true; return;
  }
  try { photos = (await PDB.all()).filter(p => p && p.blob && isDate(p.date)).sort((a,b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at); }
  catch { photos = []; }
  renderPhotos();
}
function renderPhotos(){
  const lbl = p => dShort(p.date) + ' ' + parse(p.date).getFullYear();
  if ($('pExp')) $('pExp').hidden = !photos.length;
  if (!photos.length) { $('pCmpBox').innerHTML = ''; $('pGal').innerHTML = '<p class="muted" style="margin:0;grid-column:1/-1">Henüz fotoğraf yok. İlkini ekle; bir ay sonra ikincisiyle yan yana koyarsın.</p>'; return; }
  if (!photos.some(p => p.id === pA)) pA = photos[0].id;
  if (!photos.some(p => p.id === pB)) pB = photos[photos.length-1].id;
  const opts = cur => photos.map(p => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(lbl(p))}</option>`).join('');
  const A = photos.find(p => p.id === pA), Bp = photos.find(p => p.id === pB);
  const days = Math.round((parse(Bp.date) - parse(A.date)) / 864e5);
  $('pCmpBox').innerHTML = photos.length < 2 ? '' : `<h3 style="margin-top:14px">Karşılaştır${days ? ` · ${Math.abs(days)} gün arayla` : ''}</h3><div class="pcmp">
    <div><select id="pSelA" aria-label="Soldaki fotoğraf">${opts(pA)}</select><img src="${pUrl(A)}" alt="${esc('İlerleme fotoğrafı, ' + lbl(A))}"></div>
    <div><select id="pSelB" aria-label="Sağdaki fotoğraf">${opts(pB)}</select><img src="${pUrl(Bp)}" alt="${esc('İlerleme fotoğrafı, ' + lbl(Bp))}"></div></div>`;
  if ($('pSelA')) { $('pSelA').onchange = e => { pA = e.target.value; renderPhotos(); }; $('pSelB').onchange = e => { pB = e.target.value; renderPhotos(); }; }
  $('pGal').innerHTML = [...photos].reverse().map(p => `<figure><img src="${pUrl(p)}" alt="${esc('İlerleme fotoğrafı, ' + lbl(p))}" loading="lazy"><figcaption><span>${esc(lbl(p))}</span><button type="button" data-pdel="${esc(p.id)}" aria-label="${esc('Sil: ' + lbl(p) + ' fotoğrafı')}">Sil</button></figcaption></figure>`).join('');
}
$('pAdd').addEventListener('click', () => {
  const t = today();
  openDlg('İlerleme fotoğrafı ekle', `
    <label class="f">Fotoğraf<input id="pFile" type="file" accept="image/*"></label>
    <label class="f">Tarih<input id="pDate" type="date" value="${t}" max="${t}" required></label>
    <p class="muted small" style="margin:0">Fotoğraf küçültülüp yalnızca bu cihazda saklanır. Telefonu değiştirirsen ya da tarayıcı verilerini silersen fotoğraflar da gider; önemli olanları ayrıca sakla.</p>`,
    'Kaydet', async () => {
      const f = $('pFile').files[0], d = $('pDate').value;
      if (!f) throw new Error('Bir fotoğraf seç.');
      if (!/^image\//.test(f.type)) throw new Error('Bu dosya bir fotoğraf değil.');
      if (!isDate(d) || d > t) throw new Error('Geçerli bir tarih seç.');
      let blob; try { blob = await shrink(f); } catch { throw new Error('Fotoğraf açılamadı. Başka bir fotoğraf dene.'); }
      const p = {id: 'p' + uid(), date: d, at: Date.now(), blob};
      try { await PDB.put(p); } catch { throw new Error('Fotoğraf kaydedilemedi: cihazda yer kalmamış olabilir.'); }
      photos.push(p); photos.sort((a,b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at);
      if (photos.length >= 2) pB = p.id;
      renderPhotos(); toast('📸 Fotoğraf bu cihaza kaydedildi');
    });
});
$('pGal').addEventListener('click', async e => {
  const b = e.target.closest('[data-pdel]'); if (!b) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Emin misin?'; return; }
  try { await PDB.del(b.dataset.pdel); } catch { toast('Silinemedi.'); return; }
  const u = pUrls.get(b.dataset.pdel); if (u) { URL.revokeObjectURL(u); pUrls.delete(b.dataset.pdel); }
  photos = photos.filter(p => p.id !== b.dataset.pdel); renderPhotos(); toast('Fotoğraf silindi');
});
const blobToDataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
if ($('pExp')) $('pExp').addEventListener('click', async () => {
  if (!photos.length) return;
  const btn = $('pExp'); btn.disabled = true; btn.textContent = 'Hazırlanıyor…';
  try {
    const list = [];
    for (const p of photos) list.push({id: p.id, date: p.date, at: p.at || 0, type: p.blob.type || 'image/jpeg', dataUrl: await blobToDataUrl(p.blob)});
    const json = JSON.stringify({v: 1, kind: 'sporum-photos', exported: today(), photos: list});
    const filename = `sporum-fotolar-${today()}.json`;
    if (downloads) await downloads.save({filename, data: json});
    else {
      const url = URL.createObjectURL(new Blob([json], {type: 'application/json'}));
      const a = Object.assign(document.createElement('a'), {href: url, download: filename});
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    toast(`📤 ${list.length} fotoğraf dışa aktarıldı`);
  } catch { toast('Fotoğraflar dışa aktarılamadı.'); }
  finally { btn.disabled = false; btn.textContent = '📤 Dışa aktar'; }
});
if ($('pImp') && $('pImpFile')) {
  $('pImp').addEventListener('click', () => $('pImpFile').click());
  $('pImpFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!(await PDB.open())) { toast('Bu tarayıcıda fotoğraf deposu açılamadı.'); return; }
    try {
      const j = JSON.parse(await f.text());
      if (!j || j.kind !== 'sporum-photos' || !Array.isArray(j.photos)) { toast('Geçerli bir Sporum fotoğraf yedeği değil.'); return; }
      const have = new Set(photos.map(p => p.id));
      let added = 0;
      for (const item of j.photos) {
        if (!item || !isDate(item.date) || typeof item.dataUrl !== 'string' || !/^data:image\/[\w.+-]+;base64,/.test(item.dataUrl)) continue;
        const id = typeof item.id === 'string' && /^[\w-]{1,40}$/.test(item.id) ? item.id : 'p' + uid();
        if (have.has(id)) continue;
        const blob = await (await fetch(item.dataUrl)).blob();
        const rec = {id, date: item.date, at: numIn(item.at, 0, 9e15, Date.now()), blob};
        await PDB.put(rec);
        photos.push(rec); have.add(id); added++;
      }
      photos.sort((a,b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at);
      renderPhotos();
      toast(added ? `📥 ${added} fotoğraf içe aktarıldı` : 'Yeni fotoğraf bulunamadı (hepsi zaten cihazda).');
    } catch { toast('Fotoğraf yedeği okunamadı.'); }
  });
}
loadPhotos();

/* ---------- haftalık yapay zekâ koçu ---------- */
const COACH_LS = 'sporum.coach';
function renderCoach(){
  const body = $('coachBody'), btn = $('coachBtn');
  if (!body || !btn) return;
  if (!ai) {
    btn.disabled = true;
    body.innerHTML = '<span>Gemini anahtarı girilmemiş. <b>İlerleme → 💾 Yedek → 🔑 Gemini anahtarı gir</b> bölümünden anahtarını ekleyince haftalık analiz açılır.</span>';
    return;
  }
  btn.disabled = false;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(COACH_LS) || 'null'); } catch {}
  if (saved && saved.ozet) {
    const dt = saved.at ? new Date(saved.at).toLocaleDateString('tr-TR', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : '';
    body.innerHTML = `<div style="display:grid;gap:8px;color:var(--ink)">
      <div>${esc(saved.ozet)}</div>
      ${saved.guclu ? `<div><b class="pos">👍 İyi giden:</b> ${esc(saved.guclu)}</div>` : ''}
      ${saved.oneri ? `<div><b class="hot">🎯 Bu hafta için öneri:</b> ${esc(saved.oneri)}</div>` : ''}
      ${dt ? `<div class="muted small">Son yorum: ${esc(dt)}</div>` : ''}
    </div>`;
  } else {
    body.textContent = 'Son 7 günlük spor, beslenme, su ve kilo verilerini Gemini ile analiz edip kişisel öneriler al.';
  }
}
function coachPrompt(){
  const t = today(), days = Array.from({length: 7}, (_, i) => addDays(t, i - 6));
  const prevDays = Array.from({length: 7}, (_, i) => addDays(t, i - 13));
  const sumLogs = ds => {
    const s = new Set(ds), ls = data.logs.filter(l => s.has(l.date));
    const spor = ls.filter(l => l.type === 'spor'), walk = ls.filter(l => l.type === 'yuruyus');
    return {
      sporSayi: spor.length,
      sporDk: spor.reduce((a,l) => a + l.min, 0),
      yuruyusDk: walk.reduce((a,l) => a + l.min, 0),
      turler: [...new Set(spor.map(l => l.kind).filter(Boolean))]
    };
  };
  const wNow = sumLogs(days), wPrev = sumLogs(prevDays);
  const mealDays = days.map(d => dayTot(d)).filter(x => x.kcal > 0);
  const avgKcal = mealDays.length ? Math.round(mealDays.reduce((a,x) => a + x.kcal, 0) / mealDays.length) : 0;
  const avgProt = mealDays.length ? Math.round(mealDays.reduce((a,x) => a + x.p, 0) / mealDays.length) : 0;
  const waterVals = days.map(d => data.water[d] || 0).filter(v => v > 0);
  const avgWater = waterVals.length ? Math.round(waterVals.reduce((a,v) => a + v, 0) / waterVals.length) : 0;
  const ws = [...data.weights].sort((a,b) => a.date < b.date ? -1 : 1);
  const lastW = ws.length ? ws[ws.length - 1] : null;
  const oldW = ws.filter(w => w.date <= days[0]).slice(-1)[0] || null;
  const summary = {
    tarih: t,
    hedefler: {haftalikSporDk: data.goals.spor, haftalikYuruyusDk: data.goals.walk, gunlukKcal: data.nut.kcal || null, gunlukProteinG: data.nut.protein || null, gunlukSuMl: data.nut.water || 2500, hedefKiloKg: data.profile.target || null},
    son7Gun: {spor: wNow, ogunGirilenGun: mealDays.length, ortKcal: avgKcal || null, ortProteinG: avgProt || null, ortSuMl: avgWater || null},
    onceki7Gun: {spor: wPrev},
    kilo: {sonKg: lastW ? lastW.kg : null, yediGunOnceKg: oldW ? oldW.kg : null}
  };
  return `Sen samimi, motive edici ve gerçekçi bir Türkçe spor & beslenme koçusun ("sen" diliyle konuş).
Aşağıdaki kullanıcının son 7 günlük verilerini incele ve SADECE şu JSON şemasında kısa, net, somut bir haftalık değerlendirme döndür:
{"ozet":"2-3 cümle genel haftalık değerlendirme","guclu":"1 cümle bu hafta iyi giden şey","oneri":"1-2 cümle önümüzdeki günler için tek bir somut, uygulanabilir öneri"}
Veride eksik olan alanları (null/0) uydurma, sadece mevcut veriye dayan.
Veri: ${JSON.stringify(summary)}`;
}
if ($('coachBtn')) $('coachBtn').addEventListener('click', async () => {
  if (!ai) { toast('Önce İlerleme → Yedek bölümünden Gemini anahtarını gir.'); return; }
  const btn = $('coachBtn'), body = $('coachBody');
  btn.disabled = true; btn.textContent = 'Analiz ediliyor…';
  try {
    const res = await ai(coachPrompt(), {modelTier: 'default'});
    const raw = String(res && res.text || ''), a = raw.indexOf('{'), z = raw.lastIndexOf('}');
    const j = JSON.parse(raw.slice(a, z + 1));
    if (!j || !j.ozet) throw new Error('parse');
    localStorage.setItem(COACH_LS, JSON.stringify({at: Date.now(), ozet: txt(j.ozet, 600), guclu: txt(j.guclu, 300), oneri: txt(j.oneri, 350)}));
    renderCoach();
  } catch (err) {
    const c = err && err.code;
    body.innerHTML = `<span class="neg">${esc(c === 'rate_limited' ? 'Çok sık istek gönderildi; biraz bekleyip tekrar dene.' : c === 'not_granted' ? 'Gemini anahtarı geçersiz veya izin yok.' : 'Haftalık yorum alınamadı. Biraz sonra tekrar dene.')}</span>`;
  } finally {
    btn.disabled = !ai; btn.textContent = '✨ Haftamı yorumla';
  }
});

/* ---------- başlat ---------- */
const ACT = ['qSpor','qWalk','qKilo','qMeal','nAdd','jNew','gSave'];
const setActions = on => ACT.forEach(id => { $(id).disabled = !on; });
function fail(msg, raw){
  setActions(false); setSync(raw ? 'bad' : 'off'); showTab('bugun');
  $('msg').innerHTML = `${esc(msg)}<br><button type="button" id="retry">Tekrar dene</button>${raw ? '<button type="button" id="rawCopy">Ham veriyi kopyala</button>' : ''}`;
  $('retry').addEventListener('click', boot);
  if (raw) $('rawCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(raw); toast('Ham veri panoya kopyalandı.'); } catch { toast('Kopyalanamadı.'); } });
}
let booted = false, booting = false, shownDay = today();
function tick(){
  if (!data || $('dlg').open) return;
  const t = today();
  if (t !== shownDay) { if (calMonth === shownDay.slice(0, 7)) calMonth = t.slice(0, 7); if (nDay === shownDay) nDay = t; shownDay = t; render(); }
  else renderHero();
}
async function boot(){
  if (booting) return; booting = true;
  try {
    $('sync').textContent = 'Yükleniyor…'; $('sync').classList.remove('bad'); $('msg').textContent = 'Veriler yükleniyor…';
    try { await Store.init(() => { $('msg').textContent = 'Hesabına bağlanılıyor… Bu bazen bir dakika sürebilir.'; }); }
    catch { return fail('Hesabına bağlanılamadı. Verilerin güvende; bağlantı gelince tekrar dene.'); }
    let raw;
    try { raw = await Store.load(); }
    catch { return fail('Verilere ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.'); }
    let parsed = null;
    if (raw) { parsed = parseJSON(raw); if (!parsed) return fail('Kayıtlı veriler okunamadı. Hiçbir şeyin üstüne yazılmadı; ham veriyi kopyalayıp saklayabilirsin.', raw); }
    newer = isNewer(parsed);
    data = migrate(parsed); base = raw || null;
    setActions(true); setSync(newer ? 'newer' : Store.kind === 'db' ? 'ok' : 'local');
    renderGoals(); render();
    if (!booted) {
      booted = true;
      Store.watch(onRemote);
      // yerel modda başka sekmede yapılan kayıtlar buraya da gelsin (birbirini ezmesin)
      addEventListener('storage', e => { if (Store.kind === 'local' && e.key === LS && e.newValue) onRemote(e.newValue); });
      // dış senkron (ör. Google Drive) için üç yönlü birleştirme kancası
      addEventListener('sporum:merge', e => {
        if (Store.kind !== 'local' || !data) return;
        const d = e.detail || {}, remoteStr = d.json;
        if (!remoteStr) return;
        const r = parseJSON(remoteStr);
        if (!r) return;
        if (isNewer(r)) { markNewer(); if (d.done) d.done({newer: true}); return; }
        const b = migrate(parseJSON(d.base !== undefined ? d.base : base));
        data = mergeData(b, data, migrate(r));
        const mergedStr = JSON.stringify(data);
        try { localStorage.setItem(LS, mergedStr); base = mergedStr; } catch {}
        if (!$('goalForm').contains(document.activeElement)) renderGoals();
        render();
        if (d.done) d.done({json: mergedStr, changed: mergedStr !== remoteStr});
      });
      setInterval(tick, 60000);
      // uzun süre arka planda kalan sekme önce sunucudaki güncel hali alsın
      document.addEventListener('visibilitychange', async () => {
        if (document.hidden || !data) return;
        tick();
        if (Store.kind === 'db') { const json = await Store.fresh(); if (json !== undefined) onRemote(json); }
      });
    }
  } finally { booting = false; }
}
boot();
}
