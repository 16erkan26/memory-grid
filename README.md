# MEMORY GRID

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

## Mimari

```
src/
  core/      Game (orkestratör, ekran akışı, yaşam döngüsü), Renderer (Pixi Application, çözünürlük),
             GameLoop (tek rAF döngüsü, oyun saati, PerfMonitor), AssetManager (prosedürel dokular)
  game/      GameState, GameController (kurallar/fazlar), SequenceEngine, LevelManager, ScoreManager
  grid/      GridManager (yerleşim, 2.5D kamera, katmanlar), Tile (2.5D kare), TileAnimations (GSAP)
  effects/   ShaderManager (GLSL), Lighting (dinamik ortam ışığı), Particles (havuzlu parçacıklar)
  ui/        MainMenu, GameHUD, ResultScreen, Settings, StatsPanel, DevOverlay, Sheet, i18n, dom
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
kilitler, çift dokunma, kayıt, sekme gizleme/devam, döndürme, üretim derlemesi. Konsol hatası yok.

Bu ortamda **yapılamayanlar:** gerçek iPhone Safari (WebKit) ve gerçek Android cihaz testi, gerçek
120 Hz ölçümü, ses çıkışının kulakla dinlenmesi, titreşimin hissedilmesi. Bunlar gerçek cihazda
doğrulanmalıdır (`npm run dev` sonrası telefondan LAN adresiyle açılabilir).

## Tek dosya (çift tıkla çalışan HTML)

```bash
npm run build:single   # → dist-single/MemoryGrid.html
```

Tüm JS, CSS ve ikon tek bir HTML dosyasına gömülür; sunucu gerekmez, dosyaya çift tıklamak yeterli.

## GitHub Pages

Kökteki `index.html` ve `docs/index.html`, oyunun tek dosyalık (her şey gömülü) sürümüdür; kaynak giriş
dosyası `dev.html`'dir. Pages ayarında `main` dalı ile `/ (root)` veya `/docs` seçilmesi fark etmez, ikisi de çalışır.
Güncellemek için: `npm run build:single`, sonra commit + push.
