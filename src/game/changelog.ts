export const APP_VERSION = '2.2.0';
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
    version: '2.2.0',
    dateLabel: 'Yeni Güncelleme',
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
      {
        category: 'Garaj & Modifiye',
        text: 'Modifiye menüsü dokunmatik uyumlu kartlar ve sele rengi seçenekleriyle yenilendi.',
      },
      {
        category: 'Otomatik Güncelleme',
        text: 'PWA olarak yükleyenler için yeni sürümler otomatik indirilir ve gelen yenilikler bu ekranda gösterilir.',
      },
    ],
  },
];
