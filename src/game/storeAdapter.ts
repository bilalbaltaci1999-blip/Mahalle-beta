// Modular extension boundaries for future real-money Store / Rewarded Ads (Capacitor/Google Play)
// and future Online Multiplayer (WebSocket / Server-authoritative rooms).
// Currently offline single-player only; no fake payment or fake online claims are made.

export interface StoreProductInfo {
  sku: string;
  title: string;
  description: string;
  priceDisplay: string;
  kind: 'cosmetic_pack' | 'vip_pass';
}

export interface PurchaseReceiptResult {
  supported: boolean;
  message: string;
}

export interface MonetizationProvider {
  isBillingAvailable(): boolean;
  getCatalog(): StoreProductInfo[];
  requestPurchase(sku: string): Promise<PurchaseReceiptResult>;
  requestRewardedAd(): Promise<PurchaseReceiptResult>;
}

export const FUTURE_STORE_CATALOG: StoreProductInfo[] = [
  {
    sku: 'mahalle_cosmetic_pack_1',
    title: 'Anadolu Özel Boya & Kask Paketi',
    description: 'Planlanan kozmetik paket — yalnızca mağaza altyapısı bağlandığında aktif olur.',
    priceDisplay: 'Bağlı Değil',
    kind: 'cosmetic_pack',
  },
  {
    sku: 'mahalle_vip_seasonal',
    title: 'Sezonluk Destekçi Paketi',
    description: 'Planlanan isteğe bağlı destekçi kozmetikleri (oyun içi dengeyi bozmaz).',
    priceDisplay: 'Bağlı Değil',
    kind: 'vip_pass',
  },
];

export const OfflineMonetizationAdapter: MonetizationProvider = {
  isBillingAvailable: () => false,
  getCatalog: () => FUTURE_STORE_CATALOG,
  requestPurchase: async () => ({
    supported: false,
    message: 'Gerçek ödeme sağlayıcısı (Google Play / App Store) henüz bu tarayıcı sürümüne bağlı değildir.',
  }),
  requestRewardedAd: async () => ({
    supported: false,
    message: 'Ödüllü reklam ağı henüz bağlı değildir. Oyun içi tüm eşyalar görevlerle kazanılabilir.',
  }),
};

export interface MultiplayerSessionState {
  connected: boolean;
  roomCode: string | null;
  players: Array<{ id: string; name: string; x: number; z: number; rotY: number; bikeId: string }>;
}

export interface MultiplayerAdapter {
  isAvailable(): boolean;
  getStatusText(): string;
}

export const OfflineMultiplayerStub: MultiplayerAdapter = {
  isAvailable: () => false,
  getStatusText: () =>
    'Çevrim içi çok oyunculu mod için sunucu bağlantısı henüz aktif değil (Tek Oyunculu mod çalışıyor).',
};
