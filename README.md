# ZİHİN OYUNLARI

## ▶ [Oyna: 16erkan26.github.io/memory-grid](https://16erkan26.github.io/memory-grid/)

Telefonda veya bilgisayarda linke dokun, oyun açılır. Kurulum gerekmez.

Premium minimalist, 2.5D mobil hafıza oyunu. PixiJS 8 (WebGL 2) + TypeScript + GSAP + Vite.

## Çalıştırma

```bash
npm install
npm run dev        # geliştirme sunucusu → /dev.html (LAN'dan telefonla açılabilir)
npm run build      # tip kontrolü + üretim derlemesi → dist/
npm run preview    # üretim derlemesini yerelde sun
```

`dist/` klasörü statik olarak herhangi bir sunucuda yayınlanabilir (göreli yollar, `base: './'`).

## Sürümler

| Paket | Sürüm |
|---|---|
| pixi.js | 8.23.0 |
| gsap | 3.15.1 |
| vite | 8.4.1 |
| typescript | 7.0.2 |

## Oyun kuralları

- Seviye 1'de 3 kare, her seviyede +1 (en fazla 16; dizide aynı kare asla tekrarlanmaz).
- Seviye 1–5: her kare tam 500 ms açık kalır. Sonrasında süre kademeli kısalır (en az 300 ms).
- Gösterim sırasında dokunmalar donanım düzeyinde kilitlidir (`interactiveChildren = false` + faz kontrolü).
- Son kabul edilen kareye 300 ms içinde tekrar dokunmak (kazara çift dokunma) yok sayılır.
- Puan: doğru seçim `10 + 2×(seviye−1)`, seviye bonusu `25×seviye`, her 10'luk seride +5.

## Modlar

| Mod | Kural | Hak |
|---|---|---|
| Klasik | Her seviyede yeni sıra, sırayla tekrarla (3 kare + seviye başına 1) | 3 |
| Ters | Aynı sıra, sondan başa girilir; ×1,25 puan | 3 |
| Süreli | Her seviyede süre sınırı; kalan her saniye +10 puan; süre biterse hak gider | 3 |
| Sonsuz | Kümülatif sıra (her seviyede sona 1 kare eklenir) — ilk hatada biter | 1 |
| Görsel Hafıza | Kareler aynı anda yanar, sıra fark etmez | 3 |
| Günlük | Tarihe göre herkes için aynı 6 seviye; günlük skor, seri, takvim | 3 |
| Ayna | Gösterilen karelerin yatay aynasına (sol↔sağ) sırayla dokunulur; ×1,25 puan | 3 |
| Renkli Hafıza | Kareler 2–4 farklı renkte yanar; yalnızca istenen renktekiler sırayla girilir; ×1,2 puan | 3 |
| Izgara Yolculuğu | 2×2'den başlar, seviyeler ilerledikçe 3×3, 4×4, 5×5 ve 6×6'ya büyür | 3 |
| Rahat | Hata hak götürmez, aynı sıra tekrar gösterilir; "Bitir ve kaydet" ile biter; yarım XP | ∞ |
| Antrenman | Izgara (2×2–6×6), sıra uzunluğu, hız, yön (ileri/ters/ayna), büyüme ve zayıf karelere odak seçilir | ∞ |
| Zen (v2) | Hata yok; sıra geçtikçe uzar, yanıldıkça kısalır; ortam sesi; rekorlara sayılmaz | ∞ |

Her modun skoru, rekoru ve devam eden oyunu ayrı tutulur. Rahat ve Antrenman genel rekora ve en yüksek
seviyeye sayılmaz (yalnızca kendi istatistiklerine işlenir).

### Ödüller ve ilerleme

- 5×5 ızgara oyuncu seviyesi 3'te, 6×6 seviye 5'te açılır (Antrenman); Piyano ses paketi seviye 7'de, Kristal seviye 9'da.
- Yeni rozetler: "Izgara Ustası" (Izgara Yolculuğu'nda 6×6'ya ulaş), "Antrenman Sever" (antrenmanda 50 seviye).
- Yeni görevler: günlük "Antrenmanda 5 tur tamamla", haftalık "Izgara Yolculuğu'nda 5×5'e ulaş" ve "Ayna, Renkli ve Yolculuk modlarını oyna".

### Öğrenmeye yardım

- **Yavaş tekrar:** Hatadan sonra aynı sıra 1,6 kat yavaş gösterilir (Ayarlar → Oynanış'tan kapatılabilir).
- **Zorlandığın kareler:** Her ızgara boyutu için hangi karenin ne sıklıkla kaçırıldığı ısı haritası ve
  tablo olarak İstatistik sayfasında görünür; "Bu kareleri çalış" antrenmanı bu kareleri daha sık gösterir.

### Ses

Ses paketleri: Yumuşak, Cam, Ahşap, Piyano, Kristal. Doğru seri büyüdükçe cevap tonu majör gamda yükselir;
seviye atlamada kısa bir melodi çalar.

### Erişilebilirlik

- Yüksek Kontrast teması: renk körlüğüne uygun mavi/turuncu (Okabe–Ito) çifti, sarı vurgu.
- Yazı boyutu: Normal / Büyük (tüm yazılar orantılı büyür).
- VoiceOver / TalkBack: kareler görünmez erişilebilir düğmelerle "satır, sütun" olarak okunur ve seçilir;
  gösterilen kareler ve durum değişiklikleri duyurulur.

### Uygulama olarak yükleme (PWA)

- **Android / masaüstü Chrome:** Ana sayfadaki "Uygulama olarak yükle" kartı veya Ayarlar'daki düğme,
  tarayıcının kendi yükleme penceresini açar. Yüklenince tam ekran açılır ve çevrimdışı çalışır.
- **iPhone Safari:** Apple, sitelerin yükleme penceresi açmasına izin vermez; uygulama Paylaş → "Ana Ekrana Ekle"
  adımlarını gösterir.
- Android'de geri tuşu: oyun sırasında duraklatma ekranını açar, açık pencereyi kapatır.

## v12.0.0

- Android: menüde bir pencere (Ayarlar vb.) açıkken telefonun Geri tuşu artık pencereyi kapatıyor,
  uygulamadan çıkmıyor (oyunda zaten duraklatma açıyordu). Sistem çubuğu rengi arka planla aynı.
- Dar ekranlar (320–399 px): üst çubuk, günlük özet ve sekme adları sığıyor; "Günlük Hedef"
  yazısı artık ayraca binmiyor.

## v11.0.0

- iPhone ana ekran uygulamasında alttaki siyah şerit: durum çubuğu opak yapıldı (yarı saydam durum
  çubuğuyla iOS 26 uygulamayı bir durum çubuğu boyu kısa yerleştiriyor). v9'daki yükseklik uzatması
  geri alındı (alt çubuğu kırpılan alana itiyordu). Etkili olması için simge ana ekrandan silinip yeniden eklenmeli.
- Ayarlar ve diğer pencereler ekranın tepesine yapışıyordu (başlık saatin altında kalıyordu): artık
  alttan açılıyor, alt çubuğun üstünde bitiyor; alt çubuk görünür ve dokunulabilir, sekmeye dokununca
  pencere kapanıp o sekmeye geçiliyor.

## v10.0.0

- Mod kartı geçişleri hafifletildi: her karede yalnızca ekrandaki kartlar ve yalnızca değişen değerler
  yazılıyor, katmanlar bir kez bulunup saklanıyor; açıklama satırı aç/kapa yerine yumuşakça soluyor.
- Seçimin kaydı (ses, titreşim, kayıt dosyası) şerit durduktan sonra yapılıyor; hareketin karelerine düşmüyor.
- Ses motoru ilk dokunuşta değil, açılıştan hemen sonra (sessiz) hazırlanıyor: ilk kaydırma takılmıyor.
- Dokunuş, oyun sahnesini gereksiz yere yeniden çizdirmiyor.

## v9.0.0

- Mod şeridi tarayıcı kaydırmasından ayrıldı: kartlar parmağı aynı karede izliyor, bırakınca hız
  korunarak yaylı (geri sekmeyen) bir hareketle karta oturuyor. Seçili kartın mint çerçevesi, parlaması
  ve oynat düğmesi kaydırırken yumuşakça geçiyor. Normal kaydırma 1 kart, hızlı fiske 3 karta kadar.
- iPhone ana ekran uygulamasında alttaki boş şerit: uygulama ekranın gerçek yüksekliğine göre boyutlanıyor.
- Üst çubuk durum çubuğundan biraz aşağı alındı; ortadaki kartın parlaması artık kesilmiyor.
- Renkler daha canlı (nane yeşili, paneller, altın, mavi).

## v8.0.0

- Oyun Modları şeridi yeniden kuruldu: kartlar opak ve eşit boyda; yazı kırpılması ve kartların
  birbirinin içinden görünmesi giderildi. Şerit sonsuz döngülü (iki yanda hep kart var); yan kartların
  dış kenarları geriye dönük. Kartlar büyüdü.
- Üst bölüm sıkılaştırıldı: şerit ve oynat düğmesi iPhone Safari'de alt çubuğun üstünde görünüyor.
- "Uygulama olarak yükle" kartı ve Ayarlar'daki yükleme satırı tamamen kaldırıldı (çevrimdışı çalışma sürüyor).

## v7.0.0

- Oyun Modları şeridi 3B merkez odaklı: ortadaki kart büyük, mint çerçeveli, parlamalı ve oynat düğmeli;
  yakın kartlar arkaya geçip dönüyor, uzak kartlar küçük ve soluk. Kaydırırken boyut sürekli değişiyor,
  bırakınca tam bir karta oturuyor; noktalar senkron. Ok tuşları ve fareyle sürükleme destekleniyor.
- Hızlı erişim kartları (İstatistik, Başarımlar, Yerel Rekorlar, Ödüller) Bugünün Görevleri'nin üstüne alındı.

## v6.0.0

- Mod şeridi: ortadaki kart tam boy; kaydırdıkça yandaki kartlar küçülüp hafifçe dönerek kenara gidiyor.
- Şeridin üstünde parmakla yukarı/aşağı kaydırınca sayfa kayıyor.
- Performans: sabit ekranlarda kare döngüsü tamamen uyuyor; tam ekran SVG doku katmanları kaldırıldı;
  otomatik kalite, kare hızı yenileme hızının %80'inin altına düşünce çözünürlüğü kademeli düşürüyor.

## v5.0.0 — yeni ana sayfa

- Ana sayfa referans görsele göre yeniden tasarlandı: üst çubuk, oyuncu ve XP, günlük özet, **Oyun Modları**
  kaydırmalı şeridi, Bugünün Görevleri, hızlı erişim (İstatistik, Başarımlar, Rekorlar, Ödüller) ve yüzen 5 sekmeli alt çubuk.
- Ana sayfadaki büyük 4×4 ızgara kaldırıldı; ızgara yalnızca oyun içinde var. Ana sayfa artık sabit olduğu için
  kare başına hiçbir şey çizilmiyor.
- **Bölümler** arayüzü, bölüm kutlama ekranı ve ilgili kod kaldırıldı. Kayıtlardaki `rounds` / `chapter` alanları
  geriye dönük uyumluluk için olduğu gibi saklanıyor.
- **Modlar** sekmesi artık Antrenman Merkezi: modlar kategorilere ayrılmış, Antrenman Alanı (2×2–6×6, hız, sıra uzunluğu) burada.
- Grafik kalitesi: Otomatik / Yüksek / Dengeli / Performans. Performans modunda bulanıklık ve gölgeler kapanır.
- Geliştirici FPS paneli yalnızca adres çubuğuna `?dev` eklenince görünür.
- Kullanılmayan CSS kuralları, çeviri anahtarları ve eski ana sayfa kodu temizlendi.

## v4.0.0

- Oyunun adı **Zihin Oyunları** oldu.
- Açılışta 3 saniyelik, animasyonlu giriş görseli.
- Oyun başlarken kareler yukarıdan aşağı kaymıyor, doğrudan yerinde beliriyor.
- Bölüm kartlarına dokunmak artık seçimi gerçekten değiştiriyor (kilit kaldırılınca eski kontrol seçimi yok sayıyordu).
- Performans: tekrarlanan kartlardaki arka plan bulanıklığı ve maske çerçeveleri kaldırıldı; bulanıklık yalnızca açılır panellerde.

## v3.0.0

- Hassas, Hayalet ve Derin Hayalet kaldırıldı; bu modlara ait eski kayıtlar silinmez, kayıtta saklı kalır.
- Tüm kilitler kaldırıldı (modlar, ızgara boyutları, temalar, sesler, bölümler).
- Ana Sayfa'nın yanına **Modlar** sekmesi eklendi; ana sayfadaki mod etiketine dokunmak da buraya götürür.

## v2.0.0 — Liquid Glass

- **Bölümler:** Sinyal, Yankı, Kırılma, Derinlik, Sessizlik (0 / 30 / 80 / 160 / 300 geçilen tur).
  Her biri ortam ışığını ve parçacıkları kendi rengine boyar, ortam sesine bir katman ekler; açılınca cam
  madalyonlu bir kutlama ekranı çıkar. Hiçbir şey kilitli değildir: tüm modlar, ızgaralar, temalar ve sesler baştan açıktır. Eski kayıtlarda tur sayısı yalnızca kayıtlı gerçek veriden hesaplanır.
- **Cam malzeme:** 6 katman (arka plan bulanıklığı + doygunluk, imleci izleyen parlama, maske ile çizilen
  parlak üst / koyu alt kenar, iç ve dış gölge, %3 doku). Paneller tam bulanıklıkla; ekranda çok sayıda tekrar
  eden kartlar performans için bulanıklıksız aynı katmanlarla çizilir.
- **Hareket dili:** settle / spring / breathe eğrileri (CSS ve GSAP), panel açılışı 320 ms / kapanış 220 ms,
  dönen skor rakamları, seviye sonunda ışık yayılması ve ızgaranın hafifçe eğilmesi, hatada 80 ms renk kayması,
  açılış ekranı.
- **Ses:** sınırlayıcı (limiter), ses düzeyi, 55 Hz ortam sesi + bölüm katmanları, hata için gürültü + bas vuruş,
  panel sesi. iPhone'da titreşim olmadığı için (ses açıkken) kısa bir bas vuruşu çalar.
- **Erişilebilirlik:** klavyeyle tam oyun (oklar, Enter/Boşluk, Esc), renk körü yardımı (karelerde şekil ve
  işaret), yüksek kontrast tercihi, panellerde odak yönetimi. Ayarlar → Hakkında'da sürüm numarası.

## Ekranlar

Ana sayfa (günlük hedef, mod kartları, görevler, rozetler, haftalık performans), İstatistik (genel /
30 gün / 7 gün, haftalık ve aylık grafik, aktivite takvimi, doğruluk göstergesi, mod karşılaştırma,
tablo görünümü), Görevler (günlük, haftalık, uzun vadeli, ödül yolu), Profil (seviye, XP, 12 rozet,
modlara göre en iyiler, geçmiş), Ayarlar (7 tema, kare görünümü, efekt, animasyon yoğunluğu, azaltılmış
hareket, yavaş tekrar, yazı boyutu, ses paketi, titreşim, dil, kalite, uygulama yükleme).

## Kayıt (LocalStorage)

`memory-grid:save:v2` — sürümlü şema, her alan doğrulanır. İlk açılışta eski `memory-grid:save:v1`
kaydı taşınır (istatistikler + yarım kalan oyun Klasik moda) ve **v1 kaydı silinmez**.
Bulut senkronizasyonu, liderlik tablosu ve hesap sistemi sunucu gerektirir; uygulamada yoktur.

## Mimari

```
src/
  core/      Game (orkestratör, ekran akışı, yaşam döngüsü), Renderer (Pixi Application, çözünürlük),
             GameLoop (tek rAF döngüsü, oyun saati, PerfMonitor), AssetManager (prosedürel dokular)
  config/    themes (tema token'ları), modes (mod kuralları, seviye eğrileri, tarih/seed yardımcıları)
  progress/  Progression (XP, seviye, rozet, görev, ödüller), Analytics (dönem özetleri, takvim)
  game/      GameState, GameController (kurallar/fazlar), SequenceEngine, ScoreManager
  grid/      GridManager (yerleşim, 2.5D kamera, katmanlar), Tile (2.5D kare), TileAnimations (GSAP)
  effects/   ShaderManager (GLSL), Lighting (dinamik ortam ışığı), Particles (havuzlu parçacıklar)
  ui/        AppShell, pages/ (Home, Stats, Quests, Profile), charts (SVG), GameHUD, ResultScreen,
             Settings, ModeSheet, InboxSheet, Toasts, DevOverlay, Sheet, i18n, dom
  audio/     AudioManager (Web Audio, tamamen prosedürel), Haptics (navigator.vibrate)
  storage/   SaveManager (doğrulanmış LocalStorage kaydı)
  styles/    main.css
```

Önemli teknik kararlar:

- **Tek saat:** GSAP'ın kendi ticker'ı kapatılır; `GameLoop` her karede `gsap.updateRoot(oyunSaati)` çağırır.
  Tüm animasyonlar, dizi gösterimi ve gecikmeli adımlar bu saate bağlıdır → sekme gizlenince/duraklatınca
  hepsi birlikte durur, kaldığı yerden devam eder. Kare başına en fazla 100 ms ilerler (zaman sıçraması yok).
- **FPS bağımsızlığı:** Animasyonlar zamana, parçacıklar delta-time'a dayanır. 120/60/30 Hz adımlarla
  yapılan testte açılma animasyonu değerleri birebir aynı çıktı.
- **Batching:** Karelerin sprite'ları blend moduna göre ortak katmanlarda (gölge / hale / gövde / ışık)
  toplanır; tüm kareler aynı doku setini paylaşır → ızgara birkaç draw call ile çizilir.
- **2.5D:** Her karenin üst yüzü, sanal bir kameraya göre kaydırılır; arada istiflenmiş dilimler gerçek
  bir yan yüzey (kalınlık) oluşturur. Menüde kamera yavaşça gezinir → paralaks derinlik.
- **Render-on-demand:** Sahnede yalnızca yavaş ortam ışığı değişiyorsa (oyuncu düşünürken) ~30 Hz render;
  herhangi bir dokunuş/animasyon anında tam hıza döner.
- **Otomatik kalite:** Ortalama FPS ölçülen yenileme hızının belirgin altında kalırsa render çözünürlüğü
  kademeli düşürülür. Ayarlardan Otomatik / Yüksek / Düşük seçilebilir.
- **WebGL 2 öncelikli:** `preference: 'webgl'`. Özel shader'lar GLSL olduğu için WebGPU kullanılmaz
  (her efekt için paralel WGSL gerektirirdi); WebGPU/Canvas renderer parçaları derlemede ayrı dosyadır ve yüklenmez.

## Geliştirici paneli

Ayarlar → Geliştirici: anlık FPS, ortalama FPS, kare süresi, en kötü kare, ölçülen ekran yenileme hızı,
render/sn, render çözünürlüğü, renderer (ör. "WebGL 2") ve GPU. "FPS göstergesi" açılırsa ekranın üstünde
kalıcı bir sayaç görünür. Değerler gerçek ölçümdür; 120 FPS ancak 120 Hz ekran ve yeterli GPU ile görülür.

## Test edilenler

Headless Chromium (SwiftShader yazılım GPU'su) ile iPhone SE, iPhone 13, iPhone 15 Pro Max, Pixel 7,
iPhone yatay ve iPad Mini emülasyonlarında: düzen/taşma, dokunma hedefi boyutları, tam oyun akışı,
kilitler, çift dokunma, kayıt, sekme gizleme/devam, döndürme, üretim derlemesi. Yeni modlar gerçek dokunma
olaylarıyla oynatıldı; 2×2'den 6×6'ya tüm ızgaralarda dokunuşların doğru kareye gittiği, büyük yazıda taşma
olmadığı, PWA'nın Chrome'da yüklenebilir sayıldığı ve çevrimdışı açıldığı doğrulandı. Konsol hatası yok.

Bu ortamda **yapılamayanlar:** gerçek iPhone Safari (WebKit) ve gerçek Android cihaz testi, gerçek
120 Hz ölçümü, ses çıkışının kulakla dinlenmesi, titreşimin hissedilmesi, gerçek VoiceOver/TalkBack ile
kullanım, Android'de gerçek yükleme. Bunlar gerçek cihazda
doğrulanmalıdır (`npm run dev` sonrası telefondan LAN adresiyle açılabilir).

## Tek dosya (çift tıkla çalışan HTML)

```bash
npm run build:single   # → dist-single/MemoryGrid_v2.html
```

Tüm JS, CSS ve ikon tek bir HTML dosyasına gömülür; sunucu gerekmez, dosyaya çift tıklamak yeterli.

## GitHub Pages

Kökteki `index.html` ve `docs/index.html`, oyunun tek dosyalık (her şey gömülü) sürümüdür; kaynak giriş
dosyası `dev.html`'dir. Pages ayarında `main` dalı ile `/ (root)` veya `/docs` seçilmesi fark etmez, ikisi de çalışır. PWA dosyaları
(`manifest.webmanifest`, `sw.js`, `icons/`) her iki konuma da kopyalanır; `sw.js` her derlemede yeni önbellek adı alır.
Güncellemek için: `npm run build:single`, sonra commit + push.
