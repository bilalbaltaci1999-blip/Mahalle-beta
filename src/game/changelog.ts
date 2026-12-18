export const APP_VERSION = '2.4.0';
export const CHANGELOG_STORAGE_KEY = 'mahalle_krali_seen_version';

export interface ChangelogRelease {
  version: string;
  dateLabel: string;
  title: string;
  highlights: Array<{
    category: string;
    text: string;
  }>;
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '2.4.0',
    dateLabel: 'Yeni Güncelleme',
    title: 'Girilebilir Evler, Geniş Teras Çatılar, Süspansiyon & Plaka',
    highlights: [
      {
        category: 'Geniş ve Gerçekçi Çatı Terasları',
        text: 'Tüm evlerin çatıları konsollu geniş teraslara dönüştürüldü; çatı çıkış odası, ahşap pergolalı çay köşesi, saksılı çiçeklikler, mangal alanı, günısı sistemi ve düzenli güvercin kümesi eklendi.',
      },
      {
        category: 'Girilebilir Eşyalı Evler',
        text: 'Artık mahalledeki evlerin kapısından içeri yürüyebilir, koltuklu, TV’li, mutfaklı, halılı ve yataklı iç mekanları gezebilir, köşedeki merdivenle doğrudan çatı terasına çıkabilirsin.',
      },
      {
        category: 'Ön Süspansiyon & MAHALLE Plakası',
        text: 'Tüm motosikletlerin ön teleskopik süspansiyonları fren ve hızlanmada net çalışacak şekilde düzeltildi; her motorun arkasına ışıklı MAHALLE plakası eklendi.',
      },
      {
        category: 'Tek Teker, Sağ Kontroller & Canlı Sinyaller',
        text: 'Ön kaldırma butonuna basılı tutunca otomatik gaz verip tek tekere kalkar; yön ve yardımcı tuşlar sağ tarafa düzenli biçimde yerleştirildi ve canlı panelde sinyaller netleştirildi.',
      },
    ],
  },
  {
    version: '2.3.2',
    dateLabel: 'Önceki Sürüm',
    title: 'Elcikleri Tutan Eller, Canlı Kokpit Paneli & 60 FPS Akıcılık',
    highlights: [
      {
        category: 'Elcikleri Tutan Eller',
        text: 'Birinci şahıs kokpit kamerasında karakterin eldivenli elleri gaz ve fren elciklerini kavrar, gaz verdikçe bilek döner ve fren sıkılır. Üçüncü şahısta da kollar direksiyonla birlikte elciklere tam oturur.',
      },
      {
        category: 'Canlı Kokpit Paneli & Grafikler',
        text: 'Motosiklet üzerindeki 3D gösterge ekranı artık gerçek hız, devir çubukları, vites, yakıt seviyesi, far ve sinyal ikazlarını anlık olarak canlı gösterir.',
      },
      {
        category: 'Kasma Giderildi (60 FPS)',
        text: 'Sokak lambası ışık shaderları, yaya gölgeleri, güneş gölge frustumu ve mobil piksel ölçeklemesi optimize edilerek oyundaki kasma tamamen azaltıldı.',
      },
      {
        category: 'Anlık Güncelleme Uyarısı',
        text: 'Oyundayken yeni bir sürüm yayınlandığında oyun güvenle duraklatılır ve bu güncelleme uyarı paneli otomatik olarak karşına çıkar.',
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
        text: 'Garaj arayüzü yan/alt panel düzenine geçirildi; seçili motosiklet baştan sona engelsiz şekilde sahnenin ortasında görünür hale getirildi ve tüm motor kartları çakışmasız düzenlendi.',
      },
      {
        category: 'Arka Kuyruk & Alt Şasi',
        text: 'Motorun altında sarkan yan ayaklık kaldırıldı; arka maşa, zincir, arka çamurluk, entegre LED stop, plaka tutucu ve egzoz hatları yeniden düzenlendi.',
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
        text: 'Birinci şahıs kamera açısı kask hizasına indirildi; yüksek çözünürlüklü TFT/analog gösterge paneli, gidon, manetler, fren hidrolik kabı, kontak anahtarı, yansımalı aynalar ve ön cam içi kaplama sorunsuz görünüyor.',
      },
      {
        category: 'Şasi, Motor & Arka Maşa',
        text: 'Sele altı boşluklar kapatıldı; motor bloğu, radyatör, kıvrımlı egzoz boruları ve susturucu bağlantıları, alüminyum arka maşa, zincir koruması ve merkezlenmiş arka amortisör eklendi.',
      },
      {
        category: 'Dokunmatik Arayüz',
        text: 'Yatay telefon ekranlarında alttaki klavye kısayol yazısının pedalların üstüne binme hatası giderildi.',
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
        text: 'Mahalle Pet Shop açıldı ve 3 yeni ev eklendi. Evlerin çatısına kümes kurup güvercin sahiplenebilir, çatıya çıkıp yem vererek para ve XP kazanabilirsin.',
      },
      {
        category: 'Motor Modelleri',
        text: '8 motosikletin tamamındaki eksik veya ters kaporta, çamurluk, ön cam, far ve egzoz parçaları baştan sona tamamlandı.',
      },
      {
        category: 'Tek Teker Fiziği',
        text: 'Ön kaldırırken arka tekerin yerin dibine girme hatası düzeltildi. Artık gaz + ön kaldırma tuşuna basılı tuttuğun sürece istediğin kadar yüksekte tek teker gidebilirsin.',
      },
      {
        category: 'Kurucu Modu',
        text: 'Kurucu hesabına özel Kurucu Modu eklendi: Mağaza ve Garajdan dilediğin motosikleti, parçayı ve evi ücretsiz (0 ₺) olarak hemen alabilirsin.',
      },
      {
        category: 'Gerçekçi Zemin & Harita',
        text: 'Yol kesişimleri, kaldırım taşları, rampa tabanı ve sahil şeridindeki doku titremeleri ile Z-fighting zemin hataları tamamen giderildi.',
      },
    ],
  },
];
