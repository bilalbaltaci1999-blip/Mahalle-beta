export const APP_VERSION = '3.0.0';
export const MAINTENANCE_LOCK = false;
export const CHANGELOG_STORAGE_KEY = 'mahalle_krali_seen_version';
export const PREVIOUS_VERSION_STORAGE_KEY = 'mahalle_krali_prev_version';

export interface MaintenanceState {
  enabled: boolean;
  title?: string;
  message?: string;
  estimatedEnd?: string | null;
}

export type ChangelogTag = 'yeni' | 'iyilestirme' | 'duzeltme';

export interface ChangelogHighlight {
  category: string;
  tag?: ChangelogTag;
  text: string;
  details?: string[];
}

export interface ChangelogRelease {
  version: string;
  dateLabel: string;
  title: string;
  summary?: string;
  highlights: ChangelogHighlight[];
  maintenance?: MaintenanceState;
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '3.0.0',
    dateLabel: 'Güncel Sürüm',
    title: 'Mahalle Yönetimi, Çete, Mevsimler ve Mini Oyunlar',
    summary:
      'Resmi v2.12.0 altyapısı korunarak üzerine işletme sahipliği ve pasif gelir, özel çete kurma ve bölge hakimiyeti, zamanlı soygunlar, nezarethane ve kefalet, banka kredisi, 5 kariyer yolu, 6 hızlı mahalle işi, 4 mevsim ile sis/kar hava durumu, 3 mini oyun, 9 uygulamalı akıllı telefon ve donanıma göre otomatik grafik optimizasyonu eklendi.',
    highlights: [
      { category: 'İşletme ve Pasif Gelir', tag: 'yeni', text: '6 mahalle işletmesini satın alıp periyodik pasif gelir biriktirebilir ve tek dokunuşla tahsil edebilirsin.' },
      { category: 'Çete ve Bölge Hakimiyeti', tag: 'yeni', text: 'Kendi adını, rengini ve sloganını belirleyip çeteni kur; üye al, karargahı yükselt ve 6 bölgeyi kontrol altına al.' },
      { category: 'Zamanlı Soygun ve Nezarethane', tag: 'yeni', text: '6 soygundan birini başlatıp zabıta takibine dayan. Yüksek aranma seviyesinde yakalanırsan nezarethaneye düşer, süren dolunca çıkar veya kefalet ödersin.' },
      { category: 'Kariyer, İşler ve Kredi', tag: 'yeni', text: '5 kariyer yolundan birini seç, 6 hızlı mahalle işinde enerji harcayarak kazan ve Mahalle Bankası\'ndan taksitli kredi çek.' },
      { category: 'Mevsimler, Sis ve Kar', tag: 'yeni', text: 'İlkbahar, Yaz, Sonbahar ve Kış döngüsüyle sisli ve karlı hava koşulları, ıslak/buzlu yol tutuşu ve canlı kar taneleri eklendi.' },
      { category: 'Mini Oyunlar ve 9 Uygulamalı Telefon', tag: 'yeni', text: 'Balık tutma, penaltı ve Kıraathane 21 mini oyunları ile telefona Sosyal akış, Yönetim ve Aktivite kısayolları eklendi.' },
      { category: 'Performans ve Ayarlar', tag: 'iyilestirme', text: 'Otomatik grafik optimizasyonu, canlı FPS sayacı, kamera hassasiyeti, ortam sesleri, mobil titreşim, altyazı seçeneği ve anlık manuel kayıt eklendi.' },
    ],
  },
  {
    version: '2.12.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Garaj ve Modifiye Baştan Düzenlendi',
    summary:
      'Telefon ekranlarında 3D motosiklet önizlemesi, satın alma/uygulama alanı ve motor listesi ayrı, görünür bölümlere alındı. Motor kartları büyütüldü; modifiye seçenekleri kaydırılabilir alanda kaldı ve uygulama düğmesi sabit görünür bölgeye taşındı. Masaüstü iki sütun düzeni korundu.',
    highlights: [
      { category: 'Mobil Garaj Yerleşimi', tag: 'iyilestirme', text: '3D motosiklet, satın alma/seçme düğmeleri ve kaydırılabilir motosiklet listesi telefonda birbirinin üstüne binmeden görünür.' },
      { category: 'Daha Belirgin Motor Kartları', tag: 'iyilestirme', text: 'Motor çizimleri büyütüldü; model adı, hacmi, sahiplik ve fiyat bilgileri daha kolay ayırt edilir.' },
      { category: 'Modifiye Seçenekleri', tag: 'duzeltme', text: 'Modifiye ekranında canlı motor önizlemesi ve Uygula düğmesi üstte görünür kalır; boya, egzoz, jant, far ve diğer seçenekler alt kaydırma alanında erişilebilir.' },
      { category: 'Masaüstü Düzeni', tag: 'iyilestirme', text: 'Geniş ekranlarda önceki yan yana showroom düzeni korunur; mobil sıralama yalnızca dar ekranlarda devreye girer.' },
    ],
  },
  {
    version: '2.10.3',
    dateLabel: 'Önceki Sürüm',
    title: 'Yeni Gece Mahallesi Müziği ve Sinematik Açılış',
    summary:
      'Tamamen özgün Web Audio müziği daha derin bas, saz esintili yeni melodi ve geniş gece armonileriyle yenilendi. Açılış ekranına şehir silüeti, yol ışıkları, animasyonlu amblem ve dokunarak başlat göstergesi eklendi.',
    highlights: [
      { category: 'Özgün Menü Müziği', tag: 'iyilestirme', text: 'Eski melodi değiştirildi; yeni Gece Mahallesi teması dış ses dosyası veya telifli müzik gerektirmeden cihazda üretilir.' },
      { category: 'Sinematik Açılış', tag: 'iyilestirme', text: 'Yeni amblem, şehir silüeti, hareketli yol ışıkları, atmosferik parıltılar ve daha belirgin oyun sloganı eklendi.' },
      { category: 'Mobil Açılış Deneyimi', tag: 'iyilestirme', text: 'Dikey ve yatay ekranlara uyumlu açılış, dokunma veya klavyeyle hemen geçilebilir; hareket azaltma tercihi korunur.' },
    ],
  },
  {
    version: '2.10.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Daha Doğal Motosiklet Animasyonları ve Kararlı Derleme',
    summary:
      'Motora binme ve motordan inme hareketleri ayrı zamanlamalarla iyileştirildi; inişte el bırakma, bacak savurma ve ayağı yere indirme aşamaları daha doğal sıraya alındı. Sürüm geçmişindeki sözdizimi hatası düzeltildi ve CI kontrolleri güçlendirildi.',
    highlights: [
      {
        category: 'Motora Binme ve Motordan İnme',
        tag: 'iyilestirme',
        text: 'Binme hareketi seleye yaklaşma ve oturma akışını korurken, inme hareketi artık ters oynatılan aynı animasyon değil; gidonu bırakma, bacağı sele üzerinden çıkarma ve yere basma aşamalarını ayrı zamanlar.',
      },
      {
        category: 'Tekrarlayan Güncelleme Döngüsü',
        tag: 'duzeltme',
        text: 'Aynı güncelleme denemesi sonuç vermediğinde otomatik yeniden yükleme durur; kullanıcı isterse bir kez elle tekrar deneyebilir.',
      },
      {
        category: 'Sürüm Bilgisi Tutarlılığı',
        tag: 'duzeltme',
        text: 'Uygulama sürümü, changelog ve public/version.json aynı sürüm ve açıklamayı kullanır; daha eski bir sürüm dosyası güncelleme döngüsü başlatmaz.',
      },
      {
        category: 'Otomatik Yayın Kontrolü',
        tag: 'iyilestirme',
        text: 'GitHub Actions sürüm numarası biçimini, yinelenen sürümleri, sürüm sırasını ve güncel yayın açıklamasını üretim derlemesinden önce kontrol eder.',
      },
    ],
  },
  {
    version: '2.10.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Kararlı Güncelleme, Doğru Sürüm Bilgisi ve Daha Güvenli Yenileme',
    summary:
      'Sürüm numarası ile uzaktaki sürüm dosyası tek kaynakla eşleştirildi. Eski sürüm bilgisi yeni güncelleme gibi algılanmaz; aynı güncelleme tekrar tekrar yüklenmeye çalışırsa otomatik döngü durur. CI, sürüm ve changelog tutarlılığını her değişiklikte denetler.',
    highlights: [
      { category: 'Tekrarlayan Güncelleme Döngüsü', tag: 'duzeltme', text: 'Aynı güncelleme denemesi sonuç vermediğinde otomatik yeniden yükleme durur; kullanıcı isterse bir kez elle tekrar deneyebilir.' },
      { category: 'Sürüm Bilgisi Tutarlılığı', tag: 'duzeltme', text: 'Uygulama sürümü, changelog ve public/version.json aynı sürüm ve açıklamayı kullanır; daha eski bir sürüm dosyası güncelleme döngüsü başlatmaz.' },
      { category: 'Otomatik Yayın Kontrolü', tag: 'iyilestirme', text: 'GitHub Actions sürüm numarası biçimini, yinelenen sürümleri, sürüm sırasını ve güncel yayın açıklamasını üretim derlemesinden önce kontrol eder.' },
    ],
  },
  {
    version: '2.10.0',
    dateLabel: 'Güncel Sürüm',
    title: 'Büyüyen Şehir, Daha Yoğun Mahalleler ve Açık Yol Ağı',
    summary:
      'Şehir blokları sıklaştırıldı ve güneye yeni alçak katlı mahalle blokları eklendi. Üretilen binalar mevcut yol koridorlarına göre yerleştirildi; yolların ve kayıt sisteminin korunması hedeflendi.',
    highlights: [
      {
        category: 'Genişletilmiş Şehir Dokusu',
        tag: 'yeni',
        text: 'Batı Siteleri, Doğu Konutları, Tepe Mahallesi, Sanayi Siteleri ve sahil mahallelerinde daha fazla bina yerleştirildi; güneyde iki yeni alçak katlı yerleşim şeridi oluşturuldu.',
      },
      {
        category: 'Yol Ağı ve Çarpışma Güvenliği',
        tag: 'iyilestirme',
        text: 'Yeni bina üretimi ana bulvarları ve bağlantılı ara yolları kontrol ederek yol koridorlarına taşmayı azaltır. Bina çarpışma kutuları yalnızca yerleştirilen binalar için eklenir.',
      },
      {
        category: 'Mobil Performans',
        tag: 'iyilestirme',
        text: 'Binalar InstancedMesh gruplarıyla çizilmeye devam eder; böylece yoğunluk artışı için ayrı ayrı çizim çağrıları oluşturulmaz.',
      },
    ],
  },
  {
    version: '2.9.3',
    dateLabel: 'Önceki Sürüm',
    title: 'Gelişmiş Yürüyüş Sesi, Otomatik Açılan Dükkan Kapıları, Canlı Karakter & Gerçekçi Mekanikler',
    summary:
      'Mevcut HUD barları ve tüm v2.9.2 özellikleri korunarak; zemine göre değişen gerçekçi yürüyüş ve iniş sesleri, tüm 6 dükkânda otomatik açılan camlı menteşeli çift kapılar ve pirinç kapı zili, daha canlı karakter animasyonları, ağırlık tepkili motora binme/inme ve geliştirilmiş vites/egzoz mekanikleri eklendi.',
    highlights: [
      {
        category: 'Gelişmiş Zemine Duyarlı Yürüyüş & İniş Sesleri',
        tag: 'yeni',
        text: 'Asfalt, toprak, çim, dükkân seramiği ve ev parkesi için ayrı katmanlı gerçekçi adım sesleri eklendi. Koşarken ritim/ağırlık artar, sağ-sol adım tonu değişir ve zıplamadan inişte tok zemin sesi çalar.',
      },
      {
        category: 'Otomatik Açılan Menteşeli Dükkan Kapıları & Kapı Zili',
        tag: 'yeni',
        text: 'Market, Berber, Pet Shop, Usta Garaj & Galeri, Tamirhane & Modifiye ve Moda Tekstil kapıları sabit kutu yerine yaklaşınca yumuşakça açılıp kapanan camlı çift kanatlı kapılara dönüştürüldü. Giriş-çıkışta klasik dükkân pirinç kapı zili çalar.',
      },
      {
        category: 'Daha Canlı Karakter & Gerçekçi Binme/İnme',
        tag: 'iyilestirme',
        text: 'Beklemede göğüs nefesi ve doğal bakış gezdirme; yürüyüş/koşuda kalça-gövde karşı dönüşü; sürüşte viraja bakış eklendi. Motora binerken/inerken motosiklet sürücünün ağırlığına göre hafifçe yatar, bacak arkadan yüksek kavisle aşar, ayaklık ve sele sesleri tam zamanında çalar ve marş oturunca basılır.',
      },
      {
        category: 'Gelişmiş Vites, Egzoz & Hız Dengesi',
        tag: 'iyilestirme',
        text: 'Vites geçişlerinde hafif debriyaj/tork geçişi ve mekanik şanzıman sesi eklendi. Modifiye egzozlarda gazı bırakınca yüksek devirde patlama/burble tetiklenir; hız ve ivme eğrileri ayrıştırılıp güvenli tavanla dengelendi.',
      },
    ],
  },
  {
    version: '2.9.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Anında Otomatik Güncelleme, Büyük Gerçekçi Dükkan İçleri & Katı Çarpışmalar',
    summary:
      'Önbellekte takılı kalan sürüm sorunu kökten çözüldü; GitHub’a gönderilen her güncelleme artık oyun açılır açılmaz otomatik devreye giriyor. Tüm 6 dükkan ve apartman lobisi büyütülüp dokulu zeminler, aydınlatma, gerçekçi raflar/tezgahlar/liftlerle baştan tasarlandı ve içerideki tüm öğelere katı çarpışma eklendi.',
    highlights: [
      {
        category: 'Anında GitHub Güncelleme Sistemi',
        tag: 'duzeltme',
        text: 'index.html artık her açılışta ağdan taze kontrol ediliyor; eski Service Worker/önbellek otomatik temizlenip buildId ve sürüm farkında yeni yayın doğrudan açılıyor.',
      },
      {
        category: 'Büyütülmüş & Gerçekçi 6 Dükkan İçi',
        tag: 'yeni',
        text: 'Market, Berber, Pet Shop, Usta Garaj & Galeri, Tamirhane & Modifiye, Moda Tekstil ve Çınar Apartmanı lobisi ~%50 büyütüldü; desenli seramik/parke/epoksi zeminler, ürünlü reyonlar, dolaplar, hidrolik liftler, koltuklar, deneme kabinleri ve güçlü LED aydınlatma eklendi.',
      },
      {
        category: 'Dükkan İçi Katı Eşya Çarpışmaları',
        tag: 'duzeltme',
        text: 'Artık reyonların, dolapların, masaların, berber koltuklarının, kuş kafeslerinin, akvaryumun, kıyafet askılarının ve liftteki motorların içinden geçilmiyor.',
      },
      {
        category: 'Sade Ana Menü, Hata Analizi & Performans',
        tag: 'iyilestirme',
        text: 'Ana menü sadeleştirildi, sağ tarafa otomatik Hata Analizi butonu eklendi, oyun içi HUD ve simgeli motor kontrolleri düzenlendi ve mobilde kasma/donma önlemleri güçlendirildi.',
      },
    ],
  },
  {
    version: '2.9.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Yenilenen Mahalle, Görünür Dükkan İçleri, Kasiyer NPC\'ler, Farlar & Simge Kontroller',
    summary:
      'Motocross ve diğer tüm motorların ön farları düzeltildi, sinyal kalıntıları temizlendi. Dükkan içleri harita sınırlarının içine taşınıp temalı hale getirildi ve her dükkana konuşup alışveriş yapılabilen kasiyer NPC eklendi. Mahalle yolları, kaldırımlar, balkonlu evler ve ağaçlar yenilendi; motor/engel çarpışmaları sağlamlaştırıldı ve motor kontrollerindeki yazılar özel simgelerle değiştirildi.',
    highlights: [
      {
        category: 'Motocross & Tüm Motor Farları + Sinyal Temizliği',
        tag: 'duzeltme',
        text: 'Motocross modellerinin ön çamurluğu, numara plakası ve LED farları yeniden tasarlandı; sport ve maxi-scooter far lensleri hizalandı. Far ışığı doğru far noktasından çıkıyor ve tüm sinyal kalıntıları temizlendi.',
      },
      {
        category: 'Görünür Temalı Dükkan İçleri & Kasiyer NPC\'ler',
        tag: 'yeni',
        text: '6 dükkan ve apartman lobisi harita sınırlarının içine, düz zemine taşınıp LED tavan aydınlatması ve temalı dekorlarla yenilendi. Her dükkanda kasa arkasında konuşup doğrudan alışveriş veya modifiye açabileceğin kasiyer NPC yer alıyor.',
      },
      {
        category: 'Yenilenen Mahalle Yolları, Kaldırımlar & Evler',
        tag: 'iyilestirme',
        text: 'Dış bulvar şerit çizgileri ve yaya geçitleri eklendi. Yükseltilmiş kilit taşı kaldırımlar, kırmızı-beyaz bordürler, balkonlu apartmanlar, çatılarda güneş enerjisi panelleri, ağaçlar ve park etmiş mahalle arabaları ile sokaklar çok daha canlı.',
      },
      {
        category: 'Katı Motor & Engel Çarpışmaları',
        tag: 'duzeltme',
        text: 'Artık yaya iken park halindeki kendi motorunun, sergilenen motocrossların, benzinlik direklerinin, çardak sütunlarının, taksinin ve garaj/tamirhane içi araçların içinden geçilmiyor.',
      },
      {
        category: 'Yazısız Özel Simge Motor Kontrolleri',
        tag: 'iyilestirme',
        text: 'Motor kontrol butonlarındaki metinler (YAT, KALDIR vb.) kaldırıldı; sürüş, yatma, tek teker ve ara gaz butonları özel ve anlaşılır simgelerle yenilendi.',
      },
    ],
  },
  {
    version: '2.9.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Dev Mahalle, İçine Girilebilir Dükkanlar, Zabıta Sistemi & Dengeli Motorlar',
    summary:
      'Harita uçma hataları kaldırıldı, mahalle yan yana apartmanlar ve ara sokaklarla dev gibi büyütüldü. Dükkanların içine yürüyerek girilebiliyor, motor hızları ve sesleri dengelendi, YAT butonu sağ motor kontrollerine taşındı, NPC dövüş/Zabıta uyarı sistemi ve garaj/modifiye istatistikleri yenilendi.',
    highlights: [
      {
        category: 'Dengeli Motor Hızları, Sesleri & Akıcı Müzik',
        tag: 'iyilestirme',
        text: '13 motosikletin hız, ivme, fren ve devir sesleri mahalle sürüşüne göre uyumlu hale getirildi; müzik zamanlayıcısı kasmadan çalışacak şekilde güçlendirildi ve YAT butonu sağ motor kontrollerinin üstüne taşındı.',
      },
      {
        category: 'Dev Gerçekçi Türk Mahallesi & Uçma Düzeltmesi',
        tag: 'yeni',
        text: 'Haritadaki görünmez rampa/tepe kaynaklı uçma hataları tamamen kaldırıldı. Yan yana renkli Türk apartmanları, esnaf tabelaları, ara sokaklar ve genişletilmiş yaya rotaları eklendi.',
      },
      {
        category: 'İçine Girilebilir 6 Gerçek 3D Dükkan',
        tag: 'yeni',
        text: 'Market/Bakkal, Makas Berber, Pet Shop, Usta Garaj & Galeri, Tamirhane & Modifiye ve Moda Tekstil mağazalarına artık kapıdan yürüyerek giriliyor; tezgâh/kasa içinden alışveriş veya modifiye açılıyor.',
      },
      {
        category: 'NPC Karşılık Verme, Ölüm & Zabıta Uyarısı',
        tag: 'yeni',
        text: 'Vurulan yetişkin NPC\'ler artık karşılık verip dövüşüyor ve yeterli darbede yere yığılıp ölüyor. Bir NPC öldüğünde ekranda ZABITA GELİYOR! uyarısı çıkıyor ve lacivert üniformalı 2 Zabıta memuru oyuncuyu kovalayıp ceza kesiyor.',
      },
      {
        category: 'Garaj & Modifiye İstatistik Düzeltmesi',
        tag: 'duzeltme',
        text: 'Garaj ve Modifiye panellerindeki taşan ivme/fren çubukları düzeltildi; takılı motor, egzoz, fren, lastik ve özel modifiye parçaları artık gerçek hız/performans değerleriyle birebir senkron gösteriliyor.',
      },
    ],
  },
  {
    version: '2.8.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Mahalle Simülatör Yeni Logo, StorexDev İntro & Akıcı Müzik',
    summary:
      'Oyun adı ve logosu Mahalle Simülatör olarak yenilendi. Açılış introsuna Developed by StorexDev imzası ve kasmayan, motor sesiyle uyumlu arka plan müziği eklendi.',
    highlights: [
      {
        category: 'Yeni İsim, Logo & StorexDev İntro',
        tag: 'yeni',
        text: 'Yeni taçlı ve gün batımlı Mahalle Simülatör logosu giriş ekranına ve ana menüye eklendi. Açılış introsu Mahalle Simülatör başlığı ve Developed by StorexDev imzasıyla yenilendi.',
      },
      {
        category: 'Akıcı & Uyumlu Arka Plan Müziği',
        tag: 'yeni',
        text: 'FPS düşüşlerinden etkilenmeyen, kasmayan ve kesintisiz çalan gün batımı mahalle müziği eklendi. Müzik menü ve sürüş arasında yumuşak geçiş yapar, yüksek devirde motor sesine yer açar ve Ayarlar > Ses bölümünden yönetilebilir.',
      },
      {
        category: 'Motor Sesleri, Akıcı Fizik & Sade Ekran',
        tag: 'iyilestirme',
        text: '13 motosikletin her birine özel motor/marş/korna/patlatma sesi ve pürüzsüz vites/süspansiyon mekaniği korundu; sağ/sol sinyaller ekranlardan ve motorlardan tamamen kaldırıldı.',
      },
    ],
  },
  {
    version: '2.7.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Her Motora Özel Ses & Akıcı Sürüş + Sinyaller Kaldırıldı',
    summary:
      'Motorlardaki kesik kesik çalışma ve ses sorunları giderildi. Tüm 13 motosiklet artık kendine özgü ses, devir karakteri ve sürüş hissiyatına sahip. Sağ/sol sinyaller ekranlardan ve motor modellerinden tamamen kaldırıldı.',
    highlights: [
      {
        category: 'Her Motora Ayrı Ses & Karakter',
        tag: 'yeni',
        text: '50cc scooter, 125/155cc CVT scooter, YBR 125, R25 çift silindir, Duke 390, BMW S1000RR sıralı 4 silindir ve 5 motocross/enduro motorun her biri artık farklı ses profili, marş, korna ve egzoz patlamasına sahip.',
      },
      {
        category: 'Akıcı Mekanik, Vites & Süspansiyon',
        tag: 'duzeltme',
        text: 'Sert kesici ses kopmaları, anlık vites/devir düşüşleri ve süspansiyon yayındaki titreşim giderildi. Scooterlar akıcı CVT eğrisine, vitesli motorlar 5/6 vites geçiş histerezisine kavuştu; motocross modellerindeki çift çamurluk ve havada duran far sorunu düzeltildi.',
      },
      {
        category: 'Sağ/Sol Sinyaller Kaldırıldı',
        tag: 'iyilestirme',
        text: 'Ekranı daraltan sağ/sol sinyal düğmeleri, hız göstergesi yanındaki oklar, klavye kısayolları ve motor üzerindeki fiziksel/gösterge sinyal lambaları tamamen kaldırıldı.',
      },
    ],
  },
  {
    version: '2.7.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Kamera & Ekran Kayması Kökten Çözüldü + Kararlılık Taraması',
    summary:
      'Oyuna girerken motosikletin ekranın altında kaybolmasına ve karakterin sadece başının görünmesine neden olan iPhone/mobil ekran boyutu hatası kökten giderildi. Kamera, önizleme ve döngü koruma iyileştirmeleri eklendi.',
    highlights: [
      {
        category: '3D Ekran & Kamera Kayması Düzeltmesi',
        tag: 'duzeltme',
        text: 'Dikey/yatay geçişlerde ve Safari/PWA tam ekran değişimlerinde 3D tuvalin eski yükseklikte takılı kalması engellendi. Ekran kökü ve tuval boyutu her karede canlı viewport ölçüsüne kilitlendi.',
      },
      {
        category: 'Kamera Hizalama & NaN Koruması',
        tag: 'iyilestirme',
        text: 'Oyuna giriş, ışınlanma, çatı, kurtarma ve önizleme çıkışlarında kamera doğrudan oyuncunun ve motorun arkasına sabitleniyor; olası kayık görünüm ofsetleri otomatik temizleniyor.',
      },
      {
        category: 'Oyun Döngüsü & Hata Raporlama Güçlendirmesi',
        tag: 'duzeltme',
        text: 'Geçici çizim hatalarının oyun döngüsünü tamamen durdurması engellendi ve çizim hataları sınırlı hızda canlı hata raporlayıcıya bağlandı.',
      },
    ],
  },
  {
    version: '2.7.0',
    dateLabel: 'Önceki Sürüm',
    title: '5 Motocross/Enduro Motor, Yatış Modu, Stoppie, Yeni Modifiye & Kurucu Kasa Paneli',
    summary:
      'Önceki tüm bulut destek, sigara modu, hayatta kalma barları ve online özellikler korunarak 5 detaylı motocross/enduro motor, aero yatış modu (X), stoppie, livery/koruma/neon modifiyesi, kokpit kamerası, hızlı kask aç/kapa ve Storex Kurucu Kasa Paneli oyuna tam olarak entegre edildi.',
    highlights: [
      {
        category: '5 Yeni Motocross / Enduro Motosiklet & Gelişmiş Fizik',
        tag: 'yeni',
        text: 'Stealth 450 MX Karbon, Turuncu 450 SX-F Enduro, Mavi WR450F Ralli, Yeşil KX450 Yarış ve Kırmızı CRF250F Klasik başlangıç meydanında yan yana park edildi ve galeriye eklendi. Dişli lastik, telli jant, altın ters maşa, büyük ön disk, stoppie, zıplama havada kalma süresi ve toprak tozu efektleri aktif.',
      },
      {
        category: 'Aero Yatış Modu (X)',
        tag: 'yeni',
        text: 'Tüm iki tekerlekli araçlarda X tuşu veya mobilde YAT butonuyla depoya yatıp +%15 maksimum hız ve +%12 hızlanma kazanılır; Q tuşu ve mobilde ÖN KALDIR ile tek teker yapılır.',
      },
      {
        category: 'Livery, Koruma Aksesuarı, Alt Neon & Kokpit Kamera',
        tag: 'yeni',
        text: 'Modifiye ekranına özel kaplama serileri, elcik koruma/koruma demiri, alt neon aydınlatma ve Kokpit kamera açısı eklendi. Garaj döner platformu aktif neon rengiyle senkronize parlar.',
      },
      {
        category: 'Hızlı Kask Aç/Kapa & Storex Kurucu Kasa Paneli',
        tag: 'iyilestirme',
        text: 'Gardırop kask sekmesine tek dokunuşlu Kask: Açık/Kapalı anahtarı eklendi. Ayarlar içine kurucu hesaplar için canlı Nakit/Banka yönetimi, hızlı yükleme (+10M/+100M), özel tutar ekleme ve Sınırsız Bakiye Doldur paneli getirildi.',
      },
      {
        category: 'Tüm v2.6.0 Özellikleri Korundu & Hasan Dayı Taksi',
        tag: 'duzeltme',
        text: 'Firebase bulut hata raporlama, çok oyunculu altyapı, sigara modu (T/Y/U/B), Enerji-Yemek-Su barları, berber, gardırop, Hasan Dayı Taksi Durağı ve otomatik sürüm güncelleme koruması eksiksiz birleştirildi.',
      },
    ],
  },
  {
    version: '2.6.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Bulut Destek, Gerçekçi Sigara Modu, Hayatta Kalma Barları & Donma Çözümü',
    summary:
      'Performans ve donma sorunları kökten giderildi, sorunlu arka plan müziği kaldırıldı, Firebase bulut hata raporlama sistemi açıldı, yürüyüş/oturma için gerçekçi sigara içme modu eklendi, Enerji-Yemek-Su barları getirildi, zaman akışı dengelendi ve Garaj/Modifiye/Ayarlar yatay ekran için yenilendi.',
    highlights: [
      {
        category: 'Firebase Bulut Hata Raporlama & Destek',
        tag: 'yeni',
        text: 'Canlı hata kalkanı artık Google ile giriş yapan oyuncuların raporlarını ve canlı takılma kayıtlarını doğrudan bulut destek kutusuna gönderiyor. Yönetici hesabı gelen tüm raporları inceleyip durumlarını güncelleyebiliyor.',
      },
      {
        category: 'Gerçekçi Sigara İçme Modu',
        tag: 'yeni',
        text: 'Yürürken veya otururken T tuşu ya da ekrandaki simgeyle açılıp kapanabilen sigara modu eklendi; çakmak sesi, parlayan kor, yavaşça kısalan kâğıt, kül silkme animasyonu ve ince yükselen duman/nefes bulutları içerir.',
      },
      {
        category: 'Enerji, Yemek ve Su Barları & Dengeli Zaman',
        tag: 'yeni',
        text: 'Sol üst panelde yalnızca Enerji, Yemek ve Su barları gösterilecek şekilde sadeleştirildi. Market ürünleri açlık ve susuzluğu yeniler; gün/gece döngüsü 16 gerçek dakikaya çekilerek gün sayacı (Gün X) eklendi.',
      },
      {
        category: 'Garaj, Modifiye, Gardırop & Ayarlar',
        tag: 'iyilestirme',
        text: 'Garaj ve Modifiye ayrı ekranlara bölündü ve yatay telefon ekranlarında 3D motosiklet solda net görünecek şekilde düzenlendi. Gardırop daha detaylı hale getirildi; Ayarlar 3 temiz sekmeye (Genel, Sürüş, Ses) sadeleştirildi.',
      },
      {
        category: 'Donma Çözümü, Müzik Kaldırma & Sokak Düzeltmesi',
        tag: 'duzeltme',
        text: 'Açılış ve oyun içi takılmalara yol açan işlemler ile sorunlu arka plan müziği kaldırıldı, menülerde gereksiz bulanıklık efektleri temizlendi ve sokak lambalarının altındaki beyaz yuvarlak lekeler kaldırıldı.',
      },
    ],
  },
  {
    version: '2.5.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Hasan Dayı Taksi Durağı & Tamamen Engelsiz Ağaçsız Harita',
    summary:
      'Taksi durağı tuğla duvarlı, kırmızı-beyaz çizgili tenteli, sarı HASAN DAYI TAKSİ tabelalı, kırmızı halılı, radyolu sehpalı ve kasketli Hasan Dayı’lı yeni tasarıma kavuştu. Haritadaki ağaçlar dahil tüm engeller tamamen kaldırıldı.',
    highlights: [
      {
        category: 'Hasan Dayı Taksi Durağı (Açık Meydan)',
        tag: 'yeni',
        text: 'Ana caddenin hemen kenarındaki tamamen açık alanda tuğla duvar, kırmızı-beyaz çizgili tente, sarı HASAN DAYI TAKSİ tabelası, koltukta oturan kasketli ve bıyıklı Hasan Dayı, kırmızı halı, radyolu sehpa, mavi kasa, variller ve tabureyle yenilendi. Sarı taksi engelsiz düz yolda hazır bekliyor.',
      },
      {
        category: 'Ağaçlar Dahil Tüm Engeller Kaldırıldı',
        tag: 'iyilestirme',
        text: 'Tüm ağaçlar, palmiyeler, selviler, çalılar, çiçeklikler, fıskiye, kamelya, banklar, otobüs durakları, sokak direkleri, hız radarı direkleri, konteynerler, çöp kutuları, variller, kasalar, saman balyaları ve kayalar haritadan ve şehir haritasından tamamen kaldırıldı.',
      },
    ],
  },
  {
    version: '2.5.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Mahalle Taksi Durağı, Evde Oturma/Uyuma & Mobil Yatay Ekran Düzeltmeleri',
    summary:
      'Yatay ekranda kesilen Günlük Ödüller ve Duraklatma menüleri düzeltildi, BMW S 1000 RR ön tasarımı ile Garaj başlığı iyileştirildi, ev içi koltuk ve yatak konumları yenilendi, tüm semtler Mahalle olarak güncellendi ve Amca’nın sandalyede oturduğu Taksi Durağı ile sürülebilir sarı taksi eklendi.',
    highlights: [
      {
        category: 'Mahalle Taksi Durağı & Sürülebilir Sarı Taksi',
        tag: 'yeni',
        text: 'Ana caddede Taksi Durağı kuruldu; durağın önündeki sandalyede çay içen Amca oturuyor. Park halindeki sarı taksiye binip mahallede yolcu taşıma görevleri yapabilirsin.',
      },
      {
        category: 'Tüm Harita Bölgeleri Mahalle Oldu',
        tag: 'iyilestirme',
        text: 'Haritadaki tüm bölge ve keşif noktası isimleri (Çarşı, Sanayi, Eğitim, Zeytinlik, Sahil, Villalar ve daha fazlası) Mahalle olarak düzenlendi.',
      },
      {
        category: 'Ev İçi Koltukta Oturma & Yatakta Uyuma',
        tag: 'duzeltme',
        text: 'Koltukta otururken sehpa içine girme sorunu giderildi; doğal oturma pozu, güvenli kalkma noktası ve başı yastığa gelen yatay uyuma pozu eklendi.',
      },
      {
        category: 'Yatay Ekran Menüleri & Garaj Motor Görünümü',
        tag: 'duzeltme',
        text: 'Günlük Ödüller ve Duraklatma menüleri yatay telefon ekranına taşmadan sığacak şekilde yenilendi. BMW S 1000 RR ön çamurluk, far, grenaj boşluğu ve cam hatları inceltilip düzeltildi.',
      },
    ],
  },
  {
    version: '2.5.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Büyük Mahalle Güncellemesi: Engelsiz Yollar, Gerçekçi Ses, 7 Günlük Ödül & Evde Yaşam',
    summary:
      'Kapsamlı bakım tamamlandı! Mahalle yollarındaki tüm engeller kaldırıldı, zemin ve ev detayları iyileştirildi, motor sesleri dengelenip gerçekçileştirildi, kontroller sadeleştirildi, 7 günlük seri sıfırlamalı giriş ödülleri ile evde koltuğa oturma ve akşamları yatakta uyuma eklendi.',
    highlights: [
      {
        category: 'Engelsiz Mahalle Yolları & Gerçekçi Zemin',
        tag: 'iyilestirme',
        text: 'Yollardaki tüm kasisler, rampalar ve trafik konileri kaldırıldı. Asfalt ve kaldırım dokuları daha derin, gerçekçi hale getirildi; ev girişlerine taş yürüyüş yolları ve sıcak kapı aydınlatması eklendi.',
      },
      {
        category: 'Gerçekçi ve Dengeli Motor Sesleri',
        tag: 'iyilestirme',
        text: 'Aşırı yüksek ve tiz motor sesi düşürülerek daha tok, yumuşak ve gerçekçi egzoz tonuyla yeniden ayarlandı. Lastik kayma, rüzgâr ve korna seviyeleri dengelendi.',
      },
      {
        category: 'Sadeleştirilmiş Sürüş Kontrolleri',
        tag: 'iyilestirme',
        text: 'Sinyaller sol yönlendirme alanının üstüne taşındı; sağ taraftaki sıkışık 3×2 düğme kutusu sade tek satır araç çubuğuna dönüştürüldü ve gaz/fren pedalları büyütülüp rahatlatıldı.',
      },
      {
        category: '7 Günlük Giriş Ödülleri (Seri Sıfırlamalı)',
        tag: 'yeni',
        text: 'Oyuna girişte açılan 7 günlük ödül takvimiyle her gün artan para ve XP kazanırsın. Bir gün giriş yapmazsan seri 1. günden baştan başlar.',
      },
      {
        category: 'Enerji Sistemi, Koltuk & Akşam Uykusu',
        tag: 'yeni',
        text: 'Sürüş ve koşu enerji harcar. Evlerin içindeki koltuklara oturup dinlenerek enerjini doldurabilir, sadece akşamları (18:00 sonrası) yatağa yatıp uyuyarak sabaha %100 enerjiyle uyanabilirsin.',
      },
    ],
  },
  {
    version: '2.4.3',
    dateLabel: 'Önceki Sürüm',
    title: 'Canlı Bakım Modu Ekranı & Otomatik Kayıt Koruması',
    summary:
      'Oyun bakıma alındığında yeni giriş yapan veya halihazırda oyunda olan herkes otomatik kayıt sonrası tam ekran Bakım Ekranına yönlendirilir.',
    highlights: [
      {
        category: 'Otomatik Bakım Ekranı',
        tag: 'yeni',
        text: 'Bakım modu açıldığında oyuna girenler doğrudan, oyunda olanlar ise oyunları güvenle duraklatılıp ilerlemeleri kaydedilerek Bakım Ekranına düşer. Bakım kapandığında herkes otomatik olarak geri döner.',
      },
    ],
  },
  {
    version: '2.4.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Gerçekçi Gece Sokağı, Dükkan Detayları, Xenon Far Hüzmesi & Işıklı MAHALLE Plakası',
    summary:
      'Gece atmosferi, Türk mahalle dükkanları (berber direği, çizgili tenteler, manav kasaları, kepenkler, ışıklı apartman pencereleri ve klimalar) ve motosiklet far/plaka/stop ışıkları baştan aşağı güçlendirildi.',
    highlights: [
      {
        category: 'Işıklı MAHALLE Plakası & Gece Far Hüzmesi',
        tag: 'iyilestirme',
        text: 'Motosikletin arkasındaki Türk tipi MAHALLE plakası daha büyük ve net hale getirildi; gece LED plaka aydınlatması, güçlü kırmızı stop halesi ve asfaltı aydınlatan mavi/beyaz xenon far hüzmesi eklendi.',
      },
      {
        category: 'Gerçekçi Türk Esnaf Cepheleri',
        tag: 'yeni',
        text: 'Makas Berber önüne dönen kırmızı-beyaz-mavi berber direği ve sıcak vitrin, Yıldız Bakkal önüne ahşap manav kasaları ve sebze-meyve, tüm dükkanlara çizgili tente, kepenk ve ışıklı tabela eklendi.',
      },
      {
        category: 'Canlı Gece Apartmanları & Klima Üniteleri',
        tag: 'iyilestirme',
        text: 'Apartman daire pencereleri gece rastgele sıcak sarı ve TV mavisi tonlarında aydınlanır; cephelere dış klima üniteleri eklendi ve sokak lambalarının asfalt aydınlatması güçlendirildi.',
      },
    ],
  },
  {
    version: '2.4.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Şehir Haritası, Adım Adım GPS Navigasyon, Kırmızı-Beyaz Bordür & Yıldızlı Gece',
    summary:
      'İnteraktif tam ekran Şehir Haritası, yol ağını takip eden mor GPS rota çizgisi, adım adım dönüş yönlendirmesi, kırmızı-beyaz kaldırım taşları ve yıldızlı gece gökyüzü eklendi.',
    highlights: [
      {
        category: 'İnteraktif Şehir Haritası (M)',
        tag: 'yeni',
        text: 'Mini haritaya tıklayarak veya M tuşuyla tüm mahalleyi detaylı gösteren tam ekran Şehir Haritası açılır; sürükleyip yakınlaştırabilir, haritaya dokunarak özel GPS rotası çizebilirsin.',
        details: [
          'Semt adları (MEYDAN, ÇARŞI, PARK, SANAYİ, SİTELER, VİLLALAR, OTOPARK), gölgeli binalar, ağaçlar ve tüm evler/mekanlar listesi yer alır.',
          'Sahip olduğun evler mavi (Evin), satılık evler kırmızı (fiyatıyla birlikte) işaretlenir; yürürken MOTOR GETİR ile motosikletini yanına çağırabilirsin.',
        ],
      },
      {
        category: 'Yuvarlak Mini Harita & Adım Adım GPS',
        tag: 'yeni',
        text: 'Sol üstteki yuvarlak mini harita artık gerçek yol ağını ve mor GPS rotasını gösterir; yanında canlı dönüş bildirimi yer alır.',
        details: [
          'Görev veya özel hedef seçildiğinde en kısa yol rotası hesaplanır ve "35 m sonra sağa" gibi yönlendirmelerle kalan mesafe gösterilir.',
        ],
      },
      {
        category: 'Kırmızı-Beyaz Bordürler & Yıldızlı Gece Gökyüzü',
        tag: 'iyilestirme',
        text: 'Mahalledeki tüm kaldırım kenarları gerçekçi kırmızı-beyaz boyalı taş bordürlerle yenilendi; gece olduğunda gökyüzünde yıldızlar belirir.',
      },
    ],
  },
  {
    version: '2.4.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Güncelleme Merkezi, Geniş Çatı Terasları, Girilebilir Evler & Plaka',
    summary:
      'Oyundayken güncelleme geldiğinde oyundan atılmadan kayıtların korunur ve doğrudan detaylı Güncelleme Merkezi açılır. Evler, çatılar ve motosiklet detayları yenilendi.',
    highlights: [
      {
        category: 'Kesintisiz Güncelleme Merkezi',
        tag: 'yeni',
        text: 'Önceden oyunda olan oyuncular artık güncelleme sırasında ani şekilde oyundan atılmaz; oyun güvenle duraklatılır ve detaylı güncelleme paneline yönlendirilir.',
        details: [
          'Oyundayken yeni sürüm algılandığında ilerlemen otomatik kaydedilir ve Güncelleme Merkezi açılır.',
          'İstersen tek dokunuşla güncellemeyi yükleyebilir veya "Sonra" deyip sağ üstteki bildirimden dilediğin an dönebilirsin.',
          'Ayarlar, Duraklatma Menüsü ve Ana Menü içinden canlı sürüm denetimi yapabilir ve tüm sürüm geçmişini inceleyebilirsin.',
        ],
      },
      {
        category: 'Geniş ve Gerçekçi Çatı Terasları',
        tag: 'yeni',
        text: 'Tüm evlerin çatıları konsollu geniş teraslara dönüştürüldü; çatı çıkış odası, ahşap pergolalı çay köşesi, çiçeklikler, mangal alanı ve düzenli güvercin kümesi eklendi.',
        details: [
          'Çatı yüzeyi ~%80 büyütüldü; temperli cam korkuluklar, taş parapet ve köşe aydınlatmaları eklendi.',
          'Arka bölümde güneş enerjisi (günısı) ve klima dış ünitesi, ön kısımda sedir pergolalı oturma grubu konumlandırıldı.',
          'Güvercin kümesi uçurma tahtası, yemlik, suluk ve kuşçu bayrağıyla terasta rahat yürüyüş alanı bırakacak şekilde düzenlendi.',
        ],
      },
      {
        category: 'Girilebilir Eşyalı Evler',
        tag: 'yeni',
        text: 'Artık mahalledeki evlerin kapısından içeri yürüyebilir, koltuklu, TV’li, mutfaklı, halılı ve yataklı iç mekanları gezebilir, merdivenden doğrudan çatıya çıkabilirsin.',
        details: [
          'Tüm 6 mahalle evinin içi boşaltılıp gerçekçi mobilya, zemin, pencere ışığı ve tavan kapağı ile döşendi.',
          'İçerideki ahşap merdivenden çatı terasına, çatı çıkış odası kapısından da tekrar sokağa çıkabilirsin.',
        ],
      },
      {
        category: 'Ön Süspansiyon, MAHALLE Plakası & Kontroller',
        tag: 'duzeltme',
        text: 'Tüm motorların ön teleskopik süspansiyonu görünür ve aktif çalışır hale getirildi; her motorun arkasına ışıklı MAHALLE plakası eklendi.',
        details: [
          'Ön kaldırma butonuna basılı tuttuğunda artık otomatik gaz vererek doğrudan tek tekere kalkar.',
          'Yön ve yardımcı sürüş butonları sağ tarafta düzenli konumlandırıldı; canlı kokpit ve HUD sinyalleri netleştirildi.',
        ],
      },
    ],
  },
  {
    version: '2.3.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Elcikleri Tutan Eller, Canlı Kokpit Paneli & 60 FPS Akıcılık',
    summary: 'Birinci ve üçüncü şahıs elcik tutuşu, canlı 3D gösterge ekranı ve kapsamlı performans optimizasyonları.',
    highlights: [
      {
        category: 'Elcikleri Tutan Eller',
        tag: 'yeni',
        text: 'Birinci şahıs kokpit kamerasında karakterin eldivenli elleri gaz ve fren elciklerini kavrar, gaz verdikçe bilek döner ve fren sıkılır.',
      },
      {
        category: 'Canlı Kokpit Paneli & Grafikler',
        tag: 'iyilestirme',
        text: 'Motosiklet üzerindeki 3D gösterge ekranı artık gerçek hız, devir çubukları, vites, yakıt seviyesi, far ve sinyal ikazlarını canlı gösterir.',
      },
      {
        category: 'Kasma Giderildi (60 FPS)',
        tag: 'duzeltme',
        text: 'Sokak lambası ışık shaderları, yaya gölgeleri, güneş gölge frustumu ve mobil piksel ölçeklemesi optimize edildi.',
      },
    ],
  },
  {
    version: '2.3.1',
    dateLabel: 'Önceki Sürüm',
    title: 'Garaj Düzeni & Arka Kuyruk / Alt Şasi İyileştirmesi',
    highlights: [
      {
        category: 'Garaj & Galeri Görünümü',
        tag: 'iyilestirme',
        text: 'Garaj arayüzü yan/alt panel düzenine geçirildi; seçili motosiklet engelsiz şekilde sahnenin ortasında görünür hale getirildi.',
      },
      {
        category: 'Arka Kuyruk & Alt Şasi',
        tag: 'duzeltme',
        text: 'Motorun altında sarkan yan ayaklık kaldırıldı; arka maşa, zincir, arka çamurluk, LED stop ve egzoz hatları yeniden düzenlendi.',
      },
    ],
  },
  {
    version: '2.3.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Gerçekçi Kokpit (1. Şahıs) & Motor Dış Tasarım Yenilemesi',
    highlights: [
      {
        category: 'Kokpit & 1. Şahıs Kamera',
        tag: 'yeni',
        text: 'Birinci şahıs kamera açısı kask hizasına indirildi; TFT/analog gösterge paneli, gidon, manetler, kontak anahtarı ve yansımalı aynalar eklendi.',
      },
      {
        category: 'Şasi, Motor & Arka Maşa',
        tag: 'iyilestirme',
        text: 'Sele altı boşluklar kapatıldı; motor bloğu, radyatör, kıvrımlı egzoz boruları ve merkezlenmiş arka amortisör eklendi.',
      },
    ],
  },
  {
    version: '2.2.0',
    dateLabel: 'Önceki Sürüm',
    title: 'Çatı Kuşçuluğu, Eksiksiz Motorlar & Sınırsız Tek Teker',
    highlights: [
      {
        category: 'Pet Shop & Evler',
        tag: 'yeni',
        text: 'Mahalle Pet Shop açıldı ve 3 yeni ev eklendi. Evlerin çatısına kümes kurup güvercin sahiplenebilir, yem vererek para ve XP kazanabilirsin.',
      },
      {
        category: 'Motor Modelleri & Kurucu Modu',
        tag: 'iyilestirme',
        text: '8 motosikletin tamamındaki parçalar tamamlandı; tek teker fiziği düzeltildi ve Kurucu Modu (0 ₺) eklendi.',
      },
    ],
  },
];
