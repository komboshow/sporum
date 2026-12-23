# Spor Takip — Antigravity'de devam etmek için

Bu klasör, Claude'daki **Spor Takip** sayfasının bilgisayarında çalışan kopyası. Antigravity'de açıp Gemini ile geliştirmeye devam edebilirsin. Ayrıntılı teknik açıklama `GEMINI.md` dosyasında; Gemini onu kendisi okur.

## 1. Projeyi aç
1. Zip'i bir klasöre çıkar (ör. `Belgeler\sporum-antigravity`).
2. Antigravity'yi aç → **Open Folder** → bu klasörü seç.
3. Gemini'ye ilk mesaj olarak şunu yazabilirsin: *"GEMINI.md dosyasını oku ve projeyi bana özetle."*
4. Uygulamayı görmek için Gemini'den sayfayı tarayıcıda açmasını iste ya da terminalde `python -m http.server 8000` çalıştırıp http://localhost:8000 adresine git. (`index.html`'e çift tıklamak da genelde çalışır.)

## 2. Verilerini taşı
1. Claude'daki **Spor Takip** sayfasını aç → **İlerleme** sekmesi → **💾 Yedek** kartı → **Yedeği indir**. (İndirme çıkmazsa **Yedeği kopyala** de olur.)
2. Bu yeni sürümü aç → **İlerleme** → **💾 Yedek** → **Yedekten geri yükle** → indirdiğin `sporum-yedek-….json` dosyasını seç (ya da kopyaladığın metni yapıştır) → **Geri yükle**.
3. Antrenmanların, kiloların, öğünlerin, su kayıtların, hedeflerin ve vücut ölçülerin gelir.

**İlerleme fotoğrafları taşınmaz:** gizlilik için yalnızca çekildikleri cihazda saklanıyorlar ve yedeğe girmiyorlar. Yeni sürümde fotoğrafları yeniden eklemen gerekir.

**Önemli:** Bu sürümde veriler yalnızca o bilgisayarın tarayıcısında durur (Claude'daki gibi hesaba ve telefona eşitlenmez). Ara sıra **Yedeği indir** ile yedek al.

## 3. Yemek kalorisi tahmini (Gemini)
Fotoğraftan/yazıdan kalori tahmini için Gemini API anahtarı gerekir:
1. Google AI Studio'da (aistudio.google.com) **Get API key** ile ücretsiz bir anahtar oluştur.
2. Uygulamada **İlerleme → 💾 Yedek → 🔑 Gemini anahtarı gir** düğmesine bas, anahtarı yapıştır.
Anahtar yalnızca bu tarayıcıda saklanır. Bu klasörü internette herkese açık bir siteye koyarsan anahtarını oraya yazma. Anahtar olmadan da her şey çalışır; kaloriyi elle girersin.
Model adı `js/platform.js` dosyasında (`DEFAULT_MODEL`, şu an `gemini-3.8-flash`); Google adı değiştirirse oradan güncelle.

## Claude'a özgü olup değiştirilenler
| Claude'da | Bu sürümde |
|---|---|
| Veriler Claude hesabında (telefon + bilgisayar aynı) | Tarayıcıda (`localStorage`); taşımak için yedek |
| Yapay zekâ tahmini: Claude | Google Gemini API (kendi anahtarınla) |
| Sesle yazma: Claude | Tarayıcının konuşma tanıması (Chrome / Edge) |
| Yedeği indir: Claude'un indirme özelliği | Normal dosya indirme |

Hepsi `js/platform.js` içinde; uygulama kodu (`js/app.js`) aynı.

## Sonra ne eklenebilir (fikir)
- Haftalık hedef: haftada kaç gün gideceğini yazıp kaçını tamamladığını görmek (takvimde kısmen var).
- Fotoğrafları da içeren ayrı bir "tam yedek" dosyası.
- Telefona kurulabilen uygulama (PWA: manifest + service worker).
