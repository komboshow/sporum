# Spor Takip (Sporum) — Gemini için proje rehberi

Bu dosya, projede çalışan yapay zekâ asistanı (Antigravity içindeki Gemini) içindir. Önce bunu oku, sonra koda dokun.

## Uygulama ne yapar
Kişisel spor, beslenme ve kilo takip uygulaması. Tek sayfalık, sunucusuz bir web uygulaması; derleme adımı yok, çerçeve (React vb.) yok. Saf HTML + CSS + JavaScript. Arayüz dili Türkçe, sayı ve tarih biçimi `tr-TR`.

Dört sekme var (üstte; telefonda altta):
- **Bugün:** hedef kiloya giden "dağ yolu" çizimi, haftalık halkalar (spor dk, yürüyüş dk, spor günü), hızlı düğmeler (🏋️ Spor, 🚶 Yürüyüş, ⚖️ Kilo, 🍽️ Öğün), bu haftanın takvimi, son kayıtlar, bugün yenenler, sıradaki rozetler.
- **Beslenme:** günlük kalori halkası ve makrolar, su takibi (bardak = 250 ml), son 7 gün kalori çubukları, öğün listesi, favori öğünler, son 14 gün su geçmişi. Öğün eklerken fotoğraf ya da yazı → yapay zekâ kalori/makro tahmini → kullanıcı düzeltir → kaydeder. "Günü yaz": bütün günü tek metinle yazınca öğünlere ayırır.
- **Antrenman:** aylık takvim (gittim / gitmedim / plan / izinli / yürüdüm), ay özeti, seriler, son 8 hafta çubukları, antrenman günlüğü (hareket, set, tekrar, kilo, rekorlar, Epley ile tahmini 1 tekrar maks.), dinlenme sayacı, **📈 Antrenman geçmişi** (haftalık/aylık hareket grafiği, spor türleri, hareket gelişimi grafiği: en yüksek kilo / tahmini maks. / toplam hacim).
- **İlerleme:** kilo grafiği (7 günlük ortalama, hedef çizgisi), kilo özeti ve hedefe tahmini tarih, **📏 vücut ölçüleri** (bel, göğüs, kalça, kol, bacak, boyun; cm; grafik), **📸 ilerleme fotoğrafları** (galeri + iki tarihi yan yana karşılaştırma), rozetler, hedefler ve bilgilerim, 💾 yedek.

## Dosyalar
- `index.html` — işaretleme (sekmeler `data-tab="bugun|beslenme|antrenman|ilerleme"` ile, `showTab()` gizler/gösterir).
- `css/styles.css` — bütün stiller. Renkler `:root` değişkenlerinde (`--blue`, `--hot`, `--walk` …). Hep açık tema.
- `js/platform.js` — platform katmanı (aşağıda). `app.js`'ten **önce** yüklenir.
- `js/app.js` — uygulamanın tamamı. Tek bir `{ "use strict"; … }` bloğu içinde; global değişken yaratmaz.

`app.js` içindeki bölümler (yorum başlıklarıyla): sabitler → veri doğrulama (`cleanLog`, `migrate`, `cleanItem`, `cleanMeal`) → üç yönlü birleştirme (`mergeData`) → depolama (`Store`, `doSave`, `persist`) → hesaplar (`idx`, `weekStats`, seriler) → çizim (`render*` fonksiyonları) → pencere (`openDlg`) → bildirim (`toast`) → `change()` → antrenman günlüğü → öğün ekleme ve yapay zekâ → olaylar → antrenman geçmişi grafikleri → vücut ölçüleri → su geçmişi → ilerleme fotoğrafları → başlat (`boot`).

## Veri modeli
Bütün veriler tek bir JSON nesnesi (`data`) olarak `localStorage['sporum.v1']` içinde durur. Yedek dosyası da aynı JSON'dur.

```
{
  v: 1,                         // şema sürümü (SCHEMA = 1). Artırırsan eski sayfalar kaydı kilitler.
  start: "2026-06-01",          // takip başlangıcı (YYYY-MM-DD)
  goals: {spor: 150, walk: 210, days: [1,3,5]},   // haftalık dk hedefleri; days = getDay() değerleri (0 = Pazar)
  profile: {height: 178, target: 80},             // cm, hedef kg
  plans: [{from: "0000-01-01", days: [1,3,5]}],    // spor günleri değişince eski haftalar eski plana göre değerlendirilir
  logs: [ {id, date, type: "spor"|"yuruyus", min, at, kind?, steps?, note?,
           ex?: [{name, sets: [{r: tekrar, kg}]}]} ],
  weights: [ {date, kg, at} ],                    // gün başına bir tartı
  excused: { "2026-12-01": 1 },                    // izinli / hasta günler
  meals: [ {id, date, slot: "kahvalti"|"ogle"|"aksam"|"ara", items: [{name, g, kcal, p, c, f}], at, note?} ],
  favs: [ {id, name, items: [...]} ],
  water: { "2026-12-23": 2000 },                   // ml, gün başına
  nut: {kcal, protein, water: 2500, sex: "k"|"e"|"", age, act, pace},   // beslenme hedefleri (su ml)
  body: [ {date, at, waist?, chest?, hips?, arm?, thigh?, neck?} ]       // vücut ölçüleri, cm, gün başına bir kayıt
}
```

Kurallar (bunları bozma):
- Yüklenen, eşitlenen ve geri yüklenen **her** veri `migrate()` içinden geçer; yeni bir alan eklersen hem `BLANK()`'e, hem `migrate()`'e (doğrulayarak), hem de liste ise `mergeData()`'ya ekle.
- `migrate()` tanımadığı üst düzey alanları **silmez**, olduğu gibi korur. Bu sayede eski sürüm yeni sürümün verisini bozmaz.
- Veriyi değiştiren her işlem `change(() => { … }, 'bildirim')` ile yapılır: kaydeder, yeniden çizer, "Geri al" sunar.
- Tarihler yerel saatle `YYYY-MM-DD` metni; `iso()`, `parse()`, `addDays()`, `weekStart()` yardımcılarını kullan.
- Kullanıcıya görünen metin `esc()` ile kaçışlanır (XSS'e karşı).

## Depolama ve fotoğraflar
- Ana veri: `localStorage['sporum.v1']`. Aynı tarayıcıda iki sekme açıksa `storage` olayıyla birbirini ezmeden birleşir.
- İlerleme fotoğrafları: IndexedDB veritabanı `sporum-photos`, depo `photos`, kayıt `{id, date, at, blob}`. Fotoğraflar küçültülür (`shrink()`, en uzun kenar 1280 px, JPEG). **Fotoğraflar bilerek yedeğe girmez ve hiçbir yere gönderilmez** (özel vücut fotoğrafları). Yedeğe eklemek istenirse bunu ayrı, kullanıcının açıkça seçtiği bir "fotoğrafları da dışa aktar" düğmesiyle ve ayrı bir dosyaya yap; ana JSON'a gömme.
- Gemini anahtarı: `localStorage['sporum.geminiKey']`. İsteğe bağlı model adı: `localStorage['sporum.geminiModel']`.

## Platform katmanı (js/platform.js)
Uygulama ilk olarak Claude'da çalıştı ve oradaki özellikleri `window.claude.use(ad)` ile istiyordu. `platform.js` aynı arayüzü sağlar, böylece `app.js` değişmeden çalışır:
- `use('db')`, `use('user')` → `null` (uygulama `localStorage`'a düşer).
- `use('downloads')` → `{save({filename, data})}`: yedeği dosya olarak indirir.
- `use('sample')` → yapay zekâ fonksiyonu `ai(prompt, {images, signal}) → {text}` ve `ai.limits() → {images}`. Google Gemini API'ye (`generateContent`) gider. Anahtar yoksa `null` döner ve uygulama elle girişle çalışır. Hata kodları: `not_granted`, `rate_limited`, `network`, `http_<kod>`.
- `use('dictation')` → tarayıcının konuşma tanıması (Türkçe). Yoksa `null`.
- Yedek kartına "🔑 Gemini anahtarı" düğmesi ekler.

Yapay zekâ istemleri `app.js` içinde `aiPrompt()` (tek öğün) ve `dayPrompt()` (bütün gün); cevap olarak yalnızca JSON beklenir.

## Çalıştırma
Derleme yok. Bir yerel sunucuyla aç (IndexedDB ve dosya indirme için en sağlıklısı):
- Antigravity'nin önizleme/tarayıcısı ya da
- `python -m http.server 8000` → http://localhost:8000
Doğrudan `index.html`'e çift tıklamak da çoğu tarayıcıda çalışır.

## Çalışma tarzı
- Kullanıcıyla Türkçe konuş; arayüz metinleri sade, samimi Türkçe ("sen" diliyle).
- Mevcut verileri bozacak değişiklik yapma; şemaya ekleme yap, alan adlarını değiştirme.
- Bir değişiklikten sonra: sayfayı aç, konsolda hata olmadığını kontrol et, örnek bir yedek yükleyip ilgili sekmeye bak.
- Telefon genişliğinde (≈380 px) de dene; düğmeler en az 44 px yüksek.
