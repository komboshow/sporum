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
      let res;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(getModel())}:generateContent`, {
          method: 'POST', signal: opts.signal,
          headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
          body: JSON.stringify({contents: [{role: 'user', parts}], generationConfig: {responseMimeType: 'application/json', temperature: 0.2}})
        });
      } catch (e) { if (e && e.name === 'AbortError') throw e; throw err('network', 'Gemini’ye ulaşılamadı'); }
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

  // Yedek kartına Gemini anahtarı düğmesi
  addEventListener('DOMContentLoaded', () => {
    const row = document.getElementById('copyBtn') && document.getElementById('copyBtn').parentElement; if (!row) return;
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
  });
})();
