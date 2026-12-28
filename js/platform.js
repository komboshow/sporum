/* Sporum platform katmanı
   Uygulama ilk olarak Claude'da çalıştı ve oradaki özellikleri window.claude.use(ad) ile istiyordu.
   Bu dosya aynı arayüzü normal tarayıcıda sağlar:
   - db / user  → yok (null). Uygulama verileri localStorage'a ('sporum.v1') kaydeder.
   - downloads  → yedeği .json dosyası olarak indirir.
   - sample     → yemek kalorisi tahmini için Google Gemini API (anahtar kullanıcıdan alınır, bu tarayıcıda saklanır).
   - dictation  → tarayıcının konuşma tanıması (Chrome / Edge), Türkçe.
   Uygulama kodu (js/app.js) bu katmanı bilmeden çalışır; başka bir yapay zekâya geçmek için yalnızca burayı değiştir. */
(() => {
  'use strict';
  const KEY_LS = 'sporum.geminiKey';
  const MODEL_LS = 'sporum.geminiModel';
  const DEFAULT_MODEL = 'gemini-3.8-flash';   // çalışmazsa buraya güncel bir Gemini model adı yaz (ai.google.dev/gemini-api/docs/models)
  const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
  const getKey = () => { try { return localStorage.getItem(KEY_LS) || ''; } catch { return ''; } };
  const getModel = () => { try { return localStorage.getItem(MODEL_LS) || DEFAULT_MODEL; } catch { return DEFAULT_MODEL; } };
  const err = (code, msg) => Object.assign(new Error(msg || code), {code});

  const blobToB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b); });

  // Claude'daki "sample" ile aynı biçim: ai(prompt, {images, signal}) → {text}; ai.limits() → {images}
  function makeGemini(){
    const ai = async (prompt, opts = {}) => {
      const key = getKey(); if (!key) throw err('not_granted', 'Gemini anahtarı girilmemiş');
      const parts = [];
      for (const img of opts.images || []) parts.push({inline_data: {mime_type: img.type || 'image/jpeg', data: await blobToB64(img)}});
      parts.push({text: String(prompt)});
      const primary = getModel();
      const models = primary === FALLBACK_MODEL ? [primary] : [primary, FALLBACK_MODEL];
      const payload = JSON.stringify({contents: [{role: 'user', parts}], generationConfig: {responseMimeType: 'application/json', temperature: 0.2}});
      let res;
      for (let i = 0; i < models.length; i++) {
        try {
          res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(models[i])}:generateContent`, {
            method: 'POST', signal: opts.signal,
            headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
            body: payload
          });
        } catch (e) { if (e && e.name === 'AbortError') throw e; throw err('network', 'Gemini’ye ulaşılamadı'); }
        if (res.ok) break;
        const canFallback = i < models.length - 1 && (res.status === 404 || res.status === 429 || res.status >= 500);
        if (!canFallback) break;
      }
      if (res.status === 429) throw err('rate_limited');
      if (res.status === 400 || res.status === 401 || res.status === 403) throw err('not_granted', 'Gemini anahtarı geçersiz ya da izin yok');
      if (!res.ok) throw err('http_' + res.status);
      const j = await res.json();
      const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).filter(p => !p.thought).map(p => p.text || '').join('');
      return {text};
    };
    ai.limits = async () => ({images: true});
    return ai;
  }

  function makeDownloads(){
    return {save: async ({filename, data}) => {
      const url = URL.createObjectURL(new Blob([data], {type: 'application/json'}));
      const a = Object.assign(document.createElement('a'), {href: url, download: filename || 'sporum-yedek.json'});
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }};
  }

  function makeDictation(){
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const h = {partial: [], final: [], state: []}, emit = (k, v) => h[k].forEach(f => { try { f(v); } catch {} });
    let rec = null;
    return {
      onPartial: f => h.partial.push(f), onFinal: f => h.final.push(f), onState: f => h.state.push(f),
      start: () => new Promise((ok, no) => {
        rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = true; rec.continuous = true;
        rec.onstart = () => { emit('state', {state: 'listening'}); ok(); };
        rec.onresult = e => { let part = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) emit('final', {text: t.trim()}); else part += t; } emit('partial', {text: part}); };
        rec.onerror = e => { emit('state', {state: 'idle'}); no(err(e.error === 'not-allowed' ? 'not_granted' : e.error === 'aborted' ? 'dismissed' : 'failed')); };
        rec.onend = () => emit('state', {state: 'idle'});
        try { rec.start(); } catch (e) { no(err('failed')); }
      }),
      stop: async () => { try { rec && rec.stop(); } catch {} }
    };
  }

  const cache = {};
  window.claude = {use(name){
    if (!(name in cache)) cache[name] = Promise.resolve(
      name === 'downloads' ? makeDownloads() :
      name === 'sample' ? (getKey() ? makeGemini() : null) :
      name === 'dictation' ? makeDictation() : null);   // db, user ve diğerleri: yok
    return cache[name];
  }};

  // Yedek kartına Gemini anahtarı düğmesi + Google Drive otomatik yedekleme
  const GDRIVE_CLIENT_ID = '27770892458-3j60hkhkq4qla36fa72lti14r358j934.apps.googleusercontent.com';
  const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GDRIVE_FILE = 'sporum-yedek.json';
  const LS_DATA = 'sporum.v1';
  const GD_ON = 'sporum.gdriveOn';
  const GD_FILE_ID = 'sporum.gdriveFileId';
  const GD_BASE = 'sporum.gdriveBase';
  const GD_LAST = 'sporum.gdriveLast';
  const GD_TOK = 'sporum.gdriveTok';

  const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} };
  const ssGet = k => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } };
  const ssSet = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch {} };

  let gisPromise = null;
  function loadGIS(){
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true; s.defer = true;
      s.onload = () => ok();
      s.onerror = () => { gisPromise = null; no(new Error('Google giriş betiği yüklenemedi')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  function loadSavedToken(){
    try {
      const raw = lsGet(GD_TOK) || ssGet(GD_TOK);
      const j = JSON.parse(raw || 'null');
      if (j && j.tok && j.exp && Date.now() < j.exp - 60000) {
        if (!lsGet(GD_TOK)) lsSet(GD_TOK, raw);
        return j;
      }
    } catch {}
    return null;
  }

  function fmtClock(ts){
    if (!ts) return '';
    try { return new Date(ts).toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'}); } catch { return ''; }
  }

  function initGDrive(card){
    let tokObj = loadSavedToken();
    let tokenClient = null;
    let syncQueue = Promise.resolve();
    let debounceTimer = null;
    let lastAttempt = 0;
    let state = tokObj ? 'ready' : (lsGet(GD_ON) === '1' ? 'expired' : 'off');
    let errText = '';

    const box = document.createElement('div');
    box.style.cssText = 'margin-top:12px;padding-top:12px;border-top:1px solid var(--line,rgba(0,0,0,.08))';
    const note = document.createElement('p');
    note.className = 'muted small';
    note.style.cssText = 'margin:0 0 8px';
    const row = document.createElement('div');
    row.className = 'row';
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button'; mainBtn.className = 'mini go'; mainBtn.id = 'gdBtn';
    const offBtn = document.createElement('button');
    offBtn.type = 'button'; offBtn.className = 'mini'; offBtn.id = 'gdOffBtn';
    offBtn.textContent = 'Bağlantıyı kes';
    row.appendChild(mainBtn); row.appendChild(offBtn);
    box.appendChild(note); box.appendChild(row);
    card.appendChild(box);

    const hasToken = () => !!(tokObj && tokObj.tok && Date.now() < tokObj.exp - 60000);
    const hasPendingChanges = () => {
      const cur = lsGet(LS_DATA), base = lsGet(GD_BASE);
      return !!(cur && cur !== base);
    };

    const syncEl = document.getElementById('sync');
    function triggerSync(){
      if (state === 'syncing') return;
      if (hasToken()) syncNow();
      else connectAndSync();
    }
    if (syncEl) {
      syncEl.addEventListener('click', () => {
        if (lsGet(GD_ON) === '1' || state === 'err') triggerSync();
      });
      syncEl.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && (lsGet(GD_ON) === '1' || state === 'err')) {
          e.preventDefault();
          triggerSync();
        }
      });
    }

    function setHeader(text, isBad, clickable){
      if (!syncEl) return;
      syncEl.textContent = text;
      syncEl.classList.toggle('bad', !!isBad);
      if (clickable) {
        syncEl.style.cursor = 'pointer';
        syncEl.setAttribute('role', 'button');
        syncEl.setAttribute('tabindex', '0');
        syncEl.title = 'Google Drive ile eşitlemek için dokun';
      } else {
        syncEl.style.cursor = '';
        syncEl.removeAttribute('role');
        syncEl.removeAttribute('tabindex');
        syncEl.removeAttribute('title');
      }
    }

    function updateUI(){
      const lastTs = Number(lsGet(GD_LAST)) || 0;
      const tStr = lastTs ? fmtClock(lastTs) : '';
      const enabled = lsGet(GD_ON) === '1';
      offBtn.hidden = !enabled && !hasToken();
      if (state === 'syncing') {
        note.textContent = '☁️ Google Drive ile eşitleniyor…';
        mainBtn.textContent = '☁️ Eşitleniyor…';
        mainBtn.disabled = true;
        setHeader('☁️ Drive’a yedekleniyor…', false, false);
      } else if (state === 'ok' || (state === 'ready' && hasToken())) {
        note.textContent = '☁️ Google Drive bağlı (' + GDRIVE_FILE + ')' + (tStr ? ' · Son yedek: ' + tStr : '');
        mainBtn.textContent = '☁️ Şimdi eşitle';
        mainBtn.disabled = false;
        setHeader('☁️ Drive’a yedeklendi' + (tStr ? ' · ' + tStr : ''), false, true);
      } else if (state === 'expired') {
        const pending = hasPendingChanges();
        if (pending) {
          note.textContent = '☁️ Yeni değişikliklerin var' + (tStr ? ' (son yedek: ' + tStr + ')' : '') + '. Drive’a yedeklemek için dokun.';
          mainBtn.textContent = '☁️ Drive’a eşitle';
          mainBtn.disabled = false;
          setHeader('☁️ Yedek bekliyor · Dokun', true, true);
        } else {
          note.textContent = '☁️ Son yedek' + (tStr ? ': ' + tStr : ' tamam') + '. Google oturumu ~1 saatte bir yenilenir; bekleyen değişikliğin yok.';
          mainBtn.textContent = '☁️ Drive’ı yenile ve eşitle';
          mainBtn.disabled = false;
          setHeader('☁️ Drive yedekli' + (tStr ? ' · ' + tStr : '') + ' · Yenile', false, true);
        }
      } else if (state === 'err') {
        note.textContent = '☁️ Drive eşitleme hatası: ' + (errText || 'Bağlantı kurulamadı. Verilerin tarayıcıda güvende.');
        mainBtn.textContent = hasToken() ? '☁️ Tekrar dene' : '☁️ Drive’a bağlan';
        mainBtn.disabled = false;
        setHeader('☁️ Drive eşitleme hatası · Dokun', true, true);
      } else {
        note.textContent = '☁️ Google Drive yedeği kapalı. Bağlanırsan verilerin otomatik olarak Drive’ındaki ' + GDRIVE_FILE + ' dosyasına yedeklenir (fotoğraflar hariç).';
        mainBtn.textContent = '☁️ Google Drive’a bağlan';
        mainBtn.disabled = false;
      }
    }

    async function gdFetch(url, opts = {}){
      if (!hasToken()) throw err('expired', 'Oturum süresi doldu');
      const headers = Object.assign({Authorization: 'Bearer ' + tokObj.tok}, opts.headers || {});
      let res;
      try { res = await fetch(url, Object.assign({}, opts, {headers})); }
      catch { throw err('network', 'Google Drive’a ulaşılamadı'); }
      if (res.status === 401) {
        tokObj = null; lsSet(GD_TOK, ''); ssSet(GD_TOK, ''); state = 'expired'; updateUI();
        throw err('expired', 'Oturum süresi doldu');
      }
      return res;
    }

    async function findFileId(){
      const cached = lsGet(GD_FILE_ID);
      if (cached) {
        const chk = await gdFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cached)}?fields=id,trashed`);
        if (chk.ok) {
          const j = await chk.json();
          if (j && j.id && !j.trashed) return j.id;
        }
        lsSet(GD_FILE_ID, '');
      }
      const q = encodeURIComponent(`name='${GDRIVE_FILE}' and trashed=false`);
      const res = await gdFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=5`);
      if (!res.ok) throw err('http_' + res.status, 'Drive dosyası aranamadı (' + res.status + ')');
      const j = await res.json();
      const id = (j.files && j.files[0] && j.files[0].id) || '';
      if (id) lsSet(GD_FILE_ID, id);
      return id;
    }

    async function downloadFile(id){
      const res = await gdFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`);
      if (!res.ok) throw err('http_' + res.status, 'Drive yedeği okunamadı (' + res.status + ')');
      return await res.text();
    }

    async function uploadFile(id, jsonStr){
      if (id) {
        const res = await gdFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media&fields=id`, {
          method: 'PATCH',
          headers: {'Content-Type': 'application/json; charset=UTF-8'},
          body: jsonStr
        });
        if (!res.ok) throw err('http_' + res.status, 'Drive yedeği güncellenemedi (' + res.status + ')');
        return id;
      }
      const boundary = 'sporum_' + Math.random().toString(36).slice(2);
      const meta = JSON.stringify({name: GDRIVE_FILE, mimeType: 'application/json'});
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonStr}\r\n--${boundary}--`;
      const res = await gdFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        headers: {'Content-Type': 'multipart/related; boundary=' + boundary},
        body
      });
      if (!res.ok) throw err('http_' + res.status, 'Drive dosyası oluşturulamadı (' + res.status + ')');
      const j = await res.json();
      if (j && j.id) lsSet(GD_FILE_ID, j.id);
      return (j && j.id) || '';
    }

    function mergeIntoApp(remoteStr){
      let result = null;
      dispatchEvent(new CustomEvent('sporum:merge', {
        detail: {json: remoteStr, base: lsGet(GD_BASE) || null, done: r => { result = r; }}
      }));
      return result;
    }

    function syncNow(){
      if (!hasToken()) {
        if (lsGet(GD_ON) === '1') { state = 'expired'; updateUI(); }
        return Promise.resolve();
      }
      const run = syncQueue.then(async () => {
        if (!hasToken()) { state = 'expired'; updateUI(); return; }
        lastAttempt = Date.now();
        state = 'syncing'; errText = ''; updateUI();
        try {
          let fileId = await findFileId();
          let remoteStr = fileId ? await downloadFile(fileId) : '';
          let localStr = lsGet(LS_DATA);

          if (remoteStr && remoteStr !== localStr) {
            const m = mergeIntoApp(remoteStr);
            if (m && m.newer) {
              state = 'err';
              errText = 'Drive’daki yedek uygulamanın daha yeni bir sürümüyle kaydedilmiş; sayfayı yenile.';
              updateUI();
              return;
            }
            if (m && m.json) localStr = m.json;
            else localStr = lsGet(LS_DATA);
          }

          if (localStr && (!fileId || localStr !== remoteStr)) {
            fileId = await uploadFile(fileId, localStr);
          }

          const synced = localStr || remoteStr || '';
          if (synced) lsSet(GD_BASE, synced);
          lsSet(GD_LAST, String(Date.now()));
          state = 'ok'; errText = ''; updateUI();
        } catch (e) {
          if (e && e.code === 'expired') { state = 'expired'; updateUI(); return; }
          state = 'err'; errText = (e && e.message) || 'Bilinmeyen hata'; updateUI();
        }
      });
      syncQueue = run.catch(() => {});
      return run;
    }

    async function connectAndSync(){
      mainBtn.disabled = true;
      try {
        await loadGIS();
        if (!tokenClient) {
          tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: GDRIVE_CLIENT_ID,
            scope: GDRIVE_SCOPE,
            callback: resp => {
              if (!resp || resp.error) {
                state = lsGet(GD_ON) === '1' ? 'expired' : 'off';
                if (resp && resp.error && resp.error !== 'popup_closed_by_user' && resp.error !== 'access_denied') {
                  state = 'err'; errText = resp.error;
                }
                updateUI();
                return;
              }
              tokObj = {tok: resp.access_token, exp: Date.now() + Number(resp.expires_in || 3500) * 1000};
              lsSet(GD_TOK, JSON.stringify(tokObj));
              ssSet(GD_TOK, '');
              lsSet(GD_ON, '1');
              state = 'ready';
              syncNow();
            },
            error_callback: e => {
              state = lsGet(GD_ON) === '1' ? 'expired' : 'off';
              if (e && e.type && e.type !== 'popup_closed') { state = 'err'; errText = e.type; }
              updateUI();
            }
          });
        }
        tokenClient.requestAccessToken({prompt: lsGet(GD_ON) === '1' ? '' : 'select_account'});
      } catch (e) {
        state = 'err'; errText = (e && e.message) || 'Bağlantı başlatılamadı'; updateUI();
      }
    }

    mainBtn.addEventListener('click', triggerSync);

    offBtn.addEventListener('click', () => {
      clearTimeout(debounceTimer);
      const oldTok = tokObj && tokObj.tok;
      tokObj = null;
      lsSet(GD_TOK, '');
      ssSet(GD_TOK, '');
      lsSet(GD_ON, '');
      lsSet(GD_FILE_ID, '');
      lsSet(GD_BASE, '');
      lsSet(GD_LAST, '');
      state = 'off'; errText = '';
      updateUI();
      setHeader('Bu tarayıcıya kaydediliyor', false, false);
      if (oldTok && window.google && google.accounts && google.accounts.oauth2) {
        try { google.accounts.oauth2.revoke(oldTok, () => {}); } catch {}
      }
    });

    // Her yerel kayıttan sonra (2.5 sn bekleyip) otomatik Drive'a yedekle
    addEventListener('sporum:saved', () => {
      if (lsGet(GD_ON) !== '1') return;
      if (!hasToken()) { state = 'expired'; updateUI(); return; }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => syncNow(), 2500);
    });

    // Sekmeye dönünce veya internet gelince güncel halini eşitle
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || lsGet(GD_ON) !== '1') return;
      if (hasToken() && Date.now() - lastAttempt > 15000) syncNow();
      else if (!hasToken()) { state = 'expired'; updateUI(); }
    });
    addEventListener('online', () => {
      if (lsGet(GD_ON) === '1' && hasToken()) syncNow();
    });

    // Sayfa yüklenince mevcut oturum varsa hemen eşitle, yoksa sadece durumu göster
    setTimeout(() => {
      updateUI();
      if (hasToken()) syncNow();
    }, 600);
  }

  addEventListener('DOMContentLoaded', () => {
    const copyBtn = document.getElementById('copyBtn');
    const row = copyBtn && copyBtn.parentElement; if (!row) return;
    const b = Object.assign(document.createElement('button'), {type: 'button', className: 'mini', id: 'gemBtn'});
    const label = () => { b.textContent = getKey() ? '🔑 Gemini: açık' : '🔑 Gemini anahtarı gir'; };
    b.addEventListener('click', () => {
      const cur = getKey();
      const v = prompt('Yemek kalorisi tahmini için Google AI Studio’dan aldığın Gemini API anahtarını yapıştır.\nAnahtar yalnızca bu tarayıcıda saklanır. Silmek için boş bırakıp Tamam’a bas.', cur);
      if (v === null) return;
      try { if (v.trim()) localStorage.setItem(KEY_LS, v.trim()); else localStorage.removeItem(KEY_LS); } catch {}
      label(); location.reload();
    });
    label(); row.appendChild(b);
    if (row.parentElement) initGDrive(row.parentElement);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
