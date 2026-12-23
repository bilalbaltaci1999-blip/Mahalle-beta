import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bike,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  DoorOpen,
  Eye,
  Gamepad2,
  Gauge,
  Gift,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Minus,
  Music,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { isSupportAdmin, type CloudPlayerGift, type CloudPlayerProfile } from '../firebase';
import { APP_VERSION } from '../game/changelog';
import { MARKET_ITEMS, MOTORCYCLES } from '../game/config';
import type { GameSettings } from '../game/types';
import { PWAInstallButton } from './PWAInstallBanner';

type SettingsTab = 'game' | 'graphics' | 'other' | 'account' | 'data';

function formatGiftRewardLabel(gift: CloudPlayerGift): string {
  switch (gift.giftType) {
    case 'money':
      return `${gift.amount.toLocaleString('tr-TR')} ₺`;
    case 'xp':
      return `${gift.amount.toLocaleString('tr-TR')} XP`;
    case 'bird_feed':
      return `${gift.amount} Kuş Yemi`;
    case 'bike': {
      const bike = MOTORCYCLES.find((b) => b.id === gift.itemId);
      return bike ? bike.name : 'Motosiklet';
    }
    case 'market_item': {
      const item = MARKET_ITEMS.find((i) => i.id === gift.itemId);
      return `${gift.amount}x ${item ? item.name : 'Market Ürünü'}`;
    }
    case 'message':
    default:
      return 'Mesaj';
  }
}

function cycleNext<T extends string>(options: readonly T[], current: T): T {
  const idx = options.indexOf(current);
  return options[(idx + 1) % options.length];
}

const Rivets: React.FC<{ color?: 'dark' | 'cream' | 'brass' }> = ({ color = 'dark' }) => {
  const cls =
    color === 'cream'
      ? 'bg-[#C8BEAA] border-[#0C2F38]'
      : color === 'brass'
      ? 'bg-[#8A671A] border-[#423008]'
      : 'bg-[#7A6B54] border-[#3B3022]';
  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] left-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] right-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] left-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] right-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
    </>
  );
};

const EnamelRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint?: string;
  control: React.ReactNode;
}> = ({ icon, label, hint, control }) => (
  <div className="flex min-h-[54px] items-center justify-between gap-3 border-b border-[#B4A280]/70 py-2 last:border-b-0">
    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[#AD9A76] bg-[#C8BA9E] text-[#261D15]">
        {icon}
      </span>
      <div className="min-w-0">
        <div className="truncate text-sm sm:text-[15px] font-extrabold tracking-tight text-[#231B13]">
          {label}
        </div>
        {hint && (
          <div className="truncate text-[10.5px] sm:text-[11px] font-semibold text-[#544634]">
            {hint}
          </div>
        )}
      </div>
    </div>
    <div className="shrink-0">{control}</div>
  </div>
);

const EnamelStepper: React.FC<{
  value: number;
  min: number;
  max: number;
  valueText: string;
  onChange: (next: number) => void;
  decLabel: string;
  incLabel: string;
}> = ({ value, min, max, valueText, onChange, decLabel, incLabel }) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1, max - min)) * 100));
  return (
    <div className="flex items-center gap-2 sm:gap-2.5">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={decLabel}
        className="relative flex h-[40px] w-[42px] items-center justify-center rounded-[7px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] text-[#231B13] shadow-[0_2px_0_#591B14] transition-transform active:translate-y-[1px] hover:bg-[#E7DCC6] disabled:opacity-40 disabled:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5463]"
      >
        <Minus className="h-5 w-5 stroke-[3]" />
      </button>

      <div className="flex min-w-[54px] flex-col items-center gap-1">
        <span className="font-display text-[26px] font-extrabold leading-none text-[#231B13] tabular-nums">
          {valueText}
        </span>
        <div className="h-[5px] w-[48px] overflow-hidden rounded-full border border-[#9E8B67] bg-[#C4B597]">
          <div
            className="h-full bg-[#1A5463] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={incLabel}
        className="relative flex h-[40px] w-[42px] items-center justify-center rounded-[7px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] text-[#231B13] shadow-[0_2px_0_#591B14] transition-transform active:translate-y-[1px] hover:bg-[#E7DCC6] disabled:opacity-40 disabled:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5463]"
      >
        <Plus className="h-5 w-5 stroke-[3]" />
      </button>
    </div>
  );
};

const EnamelToggleButton: React.FC<{
  label: string;
  onClick: () => void;
  tone?: 'teal' | 'yellow' | 'crimson';
  minWidthClass?: string;
  stepCount?: number;
  activeStep?: number;
  showCycleHint?: boolean;
}> = ({
  label,
  onClick,
  tone = 'teal',
  minWidthClass = 'min-w-[144px] sm:min-w-[186px]',
  stepCount = 0,
  activeStep = 0,
  showCycleHint = false,
}) => {
  const toneClass =
    tone === 'yellow'
      ? 'border-[#4A360A] bg-[#D9AE3A] text-[#211A10] shadow-[0_3px_0_#4A360A] hover:bg-[#E1B94A]'
      : tone === 'crimson'
      ? 'border-[#4F1711] bg-[#943025] text-[#EFE7D8] shadow-[0_3px_0_#4F1711] hover:bg-[#A6382C]'
      : 'border-[#0E3640] bg-[linear-gradient(180deg,#1F6172_0%,#144450_100%)] text-[#EFE8DA] shadow-[0_3px_0_#0B2C34] hover:bg-[linear-gradient(180deg,#256F82_0%,#184F5E_100%)]';

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        className={`relative inline-flex min-h-[40px] ${minWidthClass} items-center justify-center gap-1 rounded-[8px] border-[2.5px] px-4 py-1.5 font-display text-base sm:text-lg font-extrabold uppercase tracking-wider transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AE3A] ${toneClass}`}
      >
        <Rivets color={tone === 'yellow' ? 'brass' : 'cream'} />
        <span className="truncate px-1">{label}</span>
        {showCycleHint && (
          <ChevronRight className="h-4 w-4 shrink-0 opacity-75 stroke-[2.8]" />
        )}
      </button>
      {stepCount > 1 && (
        <div className="flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: stepCount }, (_, i) => (
            <span
              key={i}
              className={`h-[4px] rounded-full transition-all ${
                i === activeStep ? 'w-4 bg-[#8A2B20]' : 'w-[5px] bg-[#A79472]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export interface SettingsModalProps {
  settings: GameSettings;
  money?: number;
  pendingUpdateVersion?: string | null;
  playerId?: string;
  authUser?: User | null;
  playerProfile?: CloudPlayerProfile | null;
  unclaimedGifts?: CloudPlayerGift[];
  authBusy?: boolean;
  authError?: string | null;
  canTryRedirect?: boolean;
  claimingGiftId?: string | null;
  onSignInGoogle?: () => void;
  onSignInGoogleRedirect?: () => void;
  onSignOutGoogle?: () => void;
  onClaimGift?: (gift: CloudPlayerGift) => void;
  onClaimAllGifts?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenUpdateCenter?: () => void;
  onOpenSupport?: () => void;
  onReturnToMenu?: () => void;
  onClose: () => void;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  money,
  pendingUpdateVersion = null,
  playerId = '',
  authUser = null,
  playerProfile = null,
  unclaimedGifts = [],
  authBusy = false,
  authError = null,
  canTryRedirect = false,
  claimingGiftId = null,
  onSignInGoogle,
  onSignInGoogleRedirect,
  onSignOutGoogle,
  onClaimGift,
  onClaimAllGifts,
  onOpenAdminPanel,
  onOpenUpdateCenter,
  onOpenSupport,
  onReturnToMenu,
  onClose,
  onChange,
  onResetSave,
}) => {
  const [tab, setTab] = useState<SettingsTab>('game');
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopyPlayerId = async () => {
    const idToCopy = playerProfile?.playerId ?? playerId;
    if (!idToCopy) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(idToCopy);
      } else {
        const el = document.createElement('textarea');
        el.value = idToCopy;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const displayPlayerId = playerProfile?.playerId ?? playerId;
  const isAdmin = isSupportAdmin(authUser);

  const volumeLevel = settings.muted ? 0 : Math.round(settings.masterVolume * 10);
  const engineLevel = Math.round(settings.engineVolume * 10);
  const sfxLevel = Math.round(settings.sfxVolume * 10);
  const musicLevel = Math.round((settings.musicVolume ?? 0.55) * 10);
  const camSpeedLevel = Math.round(settings.steeringSensitivity * 10);

  const setVolumeLevel = (lvl: number) => {
    const clamped = Math.max(0, Math.min(10, lvl));
    onChange({ ...settings, masterVolume: clamped / 10, muted: clamped === 0 });
  };

  const applyQuickPreset = (preset: 'low' | 'medium' | 'high' | 'ultra') => {
    if (preset === 'low') {
      onChange({
        ...settings,
        graphicsQuality: 'low',
        shadowQuality: 'off',
        viewDistance: 'near',
        targetFps: 30,
      });
    } else if (preset === 'medium') {
      onChange({
        ...settings,
        graphicsQuality: 'medium',
        shadowQuality: 'normal',
        viewDistance: 'normal',
        targetFps: 60,
      });
    } else if (preset === 'high') {
      onChange({
        ...settings,
        graphicsQuality: 'high',
        shadowQuality: 'high',
        viewDistance: 'normal',
        targetFps: 60,
      });
    } else {
      onChange({
        ...settings,
        graphicsQuality: 'ultra',
        shadowQuality: 'high',
        viewDistance: 'far',
        targetFps: 60,
      });
    }
  };

  const graphicsOptions = ['low', 'medium', 'high', 'ultra'] as const;
  const shadowOptions = ['off', 'normal', 'high'] as const;
  const viewDistOptions = ['near', 'normal', 'far'] as const;
  const timeOptions = ['auto', 'day', 'evening', 'night'] as const;
  const weatherOptions = ['auto', 'clear', 'cloudy', 'rain'] as const;
  const trafficOptions = ['low', 'medium', 'high'] as const;
  const suspensionOptions = ['soft', 'balanced', 'sport'] as const;

  const graphicsLabel: Record<GameSettings['graphicsQuality'], string> = {
    low: 'AKICI',
    medium: 'DENGELİ',
    high: 'YÜKSEK',
    ultra: 'ULTRA',
  };

  const shadowLabel: Record<NonNullable<GameSettings['shadowQuality']>, string> = {
    off: 'KAPALI',
    normal: 'ORTA',
    high: 'KESKİN',
  };

  const viewDistLabel: Record<NonNullable<GameSettings['viewDistance']>, string> = {
    near: 'YAKIN',
    normal: 'ORTA',
    far: 'UZAK',
  };

  const timeLabel: Record<GameSettings['timeMode'], string> = {
    auto: 'OTO',
    day: 'GÜNDÜZ',
    evening: 'AKŞAM',
    night: 'GECE',
  };

  const weatherLabel: Record<GameSettings['weatherMode'], string> = {
    auto: 'OTO',
    clear: 'AÇIK',
    cloudy: 'BULUTLU',
    rain: 'YAĞMUR',
  };

  const trafficLabel: Record<GameSettings['trafficDensity'], string> = {
    low: 'SAKİN',
    medium: 'NORMAL',
    high: 'KALABALIK',
  };

  const suspensionLabel: Record<GameSettings['suspensionMode'], string> = {
    soft: 'KONFOR',
    balanced: 'DENGELİ',
    sport: 'SPOR',
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'game', label: 'OYUN', icon: Gamepad2 },
    { id: 'graphics', label: 'GÖRÜNTÜ', icon: Gauge },
    { id: 'other', label: 'DİĞER', icon: Settings },
    { id: 'account', label: 'HESAP', icon: Lock, badge: unclaimedGifts.length },
    { id: 'data', label: 'VERİ', icon: Shield },
  ];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0E0A07]/85 px-3 py-9 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-enamel-title"
    >
      {/* Money readout anchored cleanly near the top-right edge */}
      {typeof money === 'number' && (
        <div className="pointer-events-none fixed top-1 right-3 sm:top-1.5 sm:right-4 font-display text-xl sm:text-2xl font-extrabold leading-none tracking-wide text-[#66BD72] hud-outline tabular-nums">
          ₺{money.toLocaleString('tr-TR')}
        </div>
      )}

      {/* Muted Matte Brick-Red Framed Aged-Parchment Enamel Board */}
      <div className="relative flex w-full max-w-[820px] max-h-[86vh] flex-col rounded-[12px] border-[4px] border-[#8A2B20] bg-[#CFC1A7] shadow-[0_24px_56px_rgba(0,0,0,0.72),0_0_0_2px_#4C1610]">
        {/* Outer frame rivets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />

        {/* Floating Antique Brass-Ochre Header Plaque */}
        <div className="pointer-events-none absolute -top-[33px] left-1/2 z-20 -translate-x-1/2">
          <div className="relative flex flex-col items-center rounded-[10px] border-[3px] border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] px-6 sm:px-9 py-1 shadow-[0_4px_0_#4A360A,0_10px_20px_rgba(0,0,0,0.4)]">
            <Rivets color="brass" />
            <span className="font-display text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#453208] leading-tight">
              Mahalle Simülatör
            </span>
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 sm:h-6 sm:w-6 text-[#211A10] stroke-[2.7]" />
              <h2
                id="settings-enamel-title"
                className="font-display text-2xl sm:text-[32px] font-extrabold leading-none tracking-wider text-[#211A10]"
              >
                AYARLAR
              </h2>
            </div>
          </div>
        </div>

        {/* Inner Matte Aged-Parchment Panel */}
        <div className="flex min-h-0 flex-1 flex-col rounded-[8px] border-[2px] border-[#A63D2F] bg-[linear-gradient(180deg,#D8CCB2_0%,#CBBBA0_100%)] px-3.5 sm:px-7 pt-9 sm:pt-11 pb-4 sm:pb-5 shadow-[inset_0_2px_12px_rgba(62,42,16,0.18)]">
          {/* 5 Riveted Enamel Tabs */}
          <div className="mb-3.5 grid grid-cols-5 gap-1.5 sm:gap-2.5">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex min-h-[40px] sm:min-h-[44px] items-center justify-center gap-1 sm:gap-1.5 rounded-[8px] border-[2.5px] px-1 sm:px-3 font-display text-sm sm:text-lg font-extrabold tracking-wide transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5463] ${
                    active
                      ? 'border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] text-[#211A10] shadow-[0_3px_0_#4A360A]'
                      : 'border-[#8A2B20] bg-[#DFD3BA] text-[#2B2118] shadow-[0_2px_0_#591B14] hover:bg-[#E7DCC6]'
                  }`}
                >
                  <Rivets color={active ? 'brass' : 'dark'} />
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 stroke-[2.6]" />
                  <span className="truncate">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-2 -right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#4F1711] bg-[#943025] px-1 text-[10px] font-bold leading-none text-[#EFE7D8]">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Framed Inner Content Sheet */}
          <div className="min-h-[220px] flex-1 overflow-y-auto rounded-[9px] border-[1.5px] border-[#AF9C79] bg-[#D6C9AF] px-3 sm:px-4 py-1 shadow-[inset_0_1px_6px_rgba(62,42,16,0.12)]">
            {/* OYUN TAB */}
            {tab === 'game' && (
              <div>
                <EnamelRow
                  icon={
                    volumeLevel === 0 ? (
                      <VolumeX className="h-5 w-5 stroke-[2.5]" />
                    ) : (
                      <Volume2 className="h-5 w-5 stroke-[2.5]" />
                    )
                  }
                  label="Ses"
                  hint="Ana oyun ses seviyesi"
                  control={
                    <EnamelStepper
                      value={volumeLevel}
                      min={0}
                      max={10}
                      valueText={String(volumeLevel)}
                      onChange={setVolumeLevel}
                      decLabel="Sesi azalt"
                      incLabel="Sesi artır"
                    />
                  }
                />

                <EnamelRow
                  icon={<Gamepad2 className="h-5 w-5 stroke-[2.5]" />}
                  label="Sürüş"
                  hint="Mobil yön kontrol tipi"
                  control={
                    <EnamelToggleButton
                      label={settings.steeringControlStyle === 'joystick' ? 'JOYSTICK' : 'YÖN TUŞLARI'}
                      showCycleHint
                      stepCount={2}
                      activeStep={settings.steeringControlStyle === 'joystick' ? 0 : 1}
                      onClick={() =>
                        onChange({
                          ...settings,
                          steeringControlStyle:
                            settings.steeringControlStyle === 'joystick' ? 'buttons' : 'joystick',
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<Eye className="h-5 w-5 stroke-[2.5]" />}
                  label="Kamera"
                  hint="Bakış açısı seçimi"
                  control={
                    <EnamelToggleButton
                      label={settings.cameraMode === 'third' ? '3. ŞAHIS' : '1. ŞAHIS'}
                      showCycleHint
                      stepCount={2}
                      activeStep={settings.cameraMode === 'third' ? 0 : 1}
                      onClick={() =>
                        onChange({
                          ...settings,
                          cameraMode: settings.cameraMode === 'third' ? 'first' : 'third',
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<RefreshCw className="h-5 w-5 stroke-[2.5]" />}
                  label="Kamera hızı"
                  hint="Direksiyon ve dönüş tepkisi"
                  control={
                    <EnamelStepper
                      value={camSpeedLevel}
                      min={6}
                      max={16}
                      valueText={String(camSpeedLevel)}
                      onChange={(lvl) =>
                        onChange({
                          ...settings,
                          steeringSensitivity: Number((lvl / 10).toFixed(1)),
                        })
                      }
                      decLabel="Kamera hızını azalt"
                      incLabel="Kamera hızını artır"
                    />
                  }
                />

                <EnamelRow
                  icon={<Bike className="h-5 w-5 stroke-[2.5]" />}
                  label="Süspansiyon"
                  hint="Yol tutuş ve esneme sertliği"
                  control={
                    <EnamelToggleButton
                      label={suspensionLabel[settings.suspensionMode]}
                      showCycleHint
                      stepCount={suspensionOptions.length}
                      activeStep={suspensionOptions.indexOf(settings.suspensionMode)}
                      onClick={() =>
                        onChange({
                          ...settings,
                          suspensionMode: cycleNext(suspensionOptions, settings.suspensionMode),
                        })
                      }
                    />
                  }
                />
              </div>
            )}

            {/* GÖRÜNTÜ TAB */}
            {tab === 'graphics' && (
              <div>
                <div className="border-b border-[#B4A280]/70 py-2.5 space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#544634]">
                    Hızlı Görüntü Profili
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {graphicsOptions.map((preset) => {
                      const active = settings.graphicsQuality === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyQuickPreset(preset)}
                          className={`min-h-[36px] rounded-[7px] border-[2px] font-display text-sm sm:text-base font-extrabold tracking-wide transition-transform active:translate-y-[1px] ${
                            active
                              ? 'border-[#4A360A] bg-[#D9AE3A] text-[#211A10] shadow-[0_2px_0_#4A360A]'
                              : 'border-[#A89674] bg-[#C9BBA0] text-[#3B3022] hover:bg-[#DFD3BA]'
                          }`}
                        >
                          {graphicsLabel[preset]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <EnamelRow
                  icon={<Sun className="h-5 w-5 stroke-[2.5]" />}
                  label="Gölge kalitesi"
                  hint="Güneş ve nesne gölgeleri"
                  control={
                    <EnamelToggleButton
                      label={shadowLabel[settings.shadowQuality ?? 'normal']}
                      showCycleHint
                      stepCount={shadowOptions.length}
                      activeStep={shadowOptions.indexOf(settings.shadowQuality ?? 'normal')}
                      onClick={() =>
                        onChange({
                          ...settings,
                          shadowQuality: cycleNext(shadowOptions, settings.shadowQuality ?? 'normal'),
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<Eye className="h-5 w-5 stroke-[2.5]" />}
                  label="Görüş mesafesi"
                  hint="Uzak bina ve yol çizimi"
                  control={
                    <EnamelToggleButton
                      label={viewDistLabel[settings.viewDistance ?? 'normal']}
                      showCycleHint
                      stepCount={viewDistOptions.length}
                      activeStep={viewDistOptions.indexOf(settings.viewDistance ?? 'normal')}
                      onClick={() =>
                        onChange({
                          ...settings,
                          viewDistance: cycleNext(viewDistOptions, settings.viewDistance ?? 'normal'),
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<Gauge className="h-5 w-5 stroke-[2.5]" />}
                  label="FPS hedefi"
                  hint="Pil tasarrufu veya akıcı görüntü"
                  control={
                    <EnamelToggleButton
                      label={settings.targetFps === 30 ? '30 FPS' : '60 FPS'}
                      showCycleHint
                      stepCount={2}
                      activeStep={settings.targetFps === 30 ? 0 : 1}
                      onClick={() =>
                        onChange({ ...settings, targetFps: settings.targetFps === 30 ? 60 : 30 })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<Sun className="h-5 w-5 stroke-[2.5]" />}
                  label="Gün / Gece"
                  hint="Mahalle ışık saati"
                  control={
                    <EnamelToggleButton
                      label={timeLabel[settings.timeMode]}
                      showCycleHint
                      stepCount={timeOptions.length}
                      activeStep={timeOptions.indexOf(settings.timeMode)}
                      onClick={() =>
                        onChange({
                          ...settings,
                          timeMode: cycleNext(timeOptions, settings.timeMode),
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<Wind className="h-5 w-5 stroke-[2.5]" />}
                  label="Hava durumu"
                  hint="Açık, bulutlu veya yağmur"
                  control={
                    <EnamelToggleButton
                      label={weatherLabel[settings.weatherMode]}
                      showCycleHint
                      stepCount={weatherOptions.length}
                      activeStep={weatherOptions.indexOf(settings.weatherMode)}
                      onClick={() =>
                        onChange({
                          ...settings,
                          weatherMode: cycleNext(weatherOptions, settings.weatherMode),
                        })
                      }
                    />
                  }
                />

                <EnamelRow
                  icon={<SlidersHorizontal className="h-5 w-5 stroke-[2.5]" />}
                  label="Mahalle yoğunluğu"
                  hint="Trafik ve araç sayısı"
                  control={
                    <EnamelToggleButton
                      label={trafficLabel[settings.trafficDensity]}
                      showCycleHint
                      stepCount={trafficOptions.length}
                      activeStep={trafficOptions.indexOf(settings.trafficDensity)}
                      onClick={() =>
                        onChange({
                          ...settings,
                          trafficDensity: cycleNext(trafficOptions, settings.trafficDensity),
                        })
                      }
                    />
                  }
                />
              </div>
            )}

            {/* DİĞER TAB */}
            {tab === 'other' && (
              <div>
                <EnamelRow
                  icon={
                    settings.muted ? (
                      <VolumeX className="h-5 w-5 stroke-[2.5]" />
                    ) : (
                      <Volume2 className="h-5 w-5 stroke-[2.5]" />
                    )
                  }
                  label="Tüm sesler"
                  hint={settings.muted ? 'Oyun şu an sessizde' : 'Ses kanalları aktif'}
                  control={
                    <EnamelToggleButton
                      label={settings.muted ? 'KAPALI' : 'AÇIK'}
                      tone={settings.muted ? 'crimson' : 'teal'}
                      onClick={() => onChange({ ...settings, muted: !settings.muted })}
                    />
                  }
                />

                <EnamelRow
                  icon={<Wrench className="h-5 w-5 stroke-[2.5]" />}
                  label="Motor & egzoz"
                  hint="Motor devir ve egzoz sesi"
                  control={
                    <EnamelStepper
                      value={engineLevel}
                      min={0}
                      max={10}
                      valueText={String(engineLevel)}
                      onChange={(lvl) => onChange({ ...settings, engineVolume: lvl / 10 })}
                      decLabel="Motor sesini azalt"
                      incLabel="Motor sesini artır"
                    />
                  }
                />

                <EnamelRow
                  icon={<Wind className="h-5 w-5 stroke-[2.5]" />}
                  label="Efekt & rüzgar"
                  hint="Ortam, korna ve yol sesi"
                  control={
                    <EnamelStepper
                      value={sfxLevel}
                      min={0}
                      max={10}
                      valueText={String(sfxLevel)}
                      onChange={(lvl) => onChange({ ...settings, sfxVolume: lvl / 10 })}
                      decLabel="Efekt sesini azalt"
                      incLabel="Efekt sesini artır"
                    />
                  }
                />

                <EnamelRow
                  icon={<Music className="h-5 w-5 stroke-[2.5]" />}
                  label="Arka plan müziği"
                  hint="Menü ve oyun müziği"
                  control={
                    <EnamelStepper
                      value={musicLevel}
                      min={0}
                      max={10}
                      valueText={String(musicLevel)}
                      onChange={(lvl) => onChange({ ...settings, musicVolume: lvl / 10 })}
                      decLabel="Müzik sesini azalt"
                      incLabel="Müzik sesini artır"
                    />
                  }
                />

                <EnamelRow
                  icon={<RefreshCw className="h-5 w-5 stroke-[2.5]" />}
                  label="Kamera sarsıntısı"
                  hint="Yüksek hız ve tümsek titreşimi"
                  control={
                    <EnamelToggleButton
                      label={settings.cameraShake ? 'AÇIK' : 'KAPALI'}
                      tone={settings.cameraShake ? 'teal' : 'crimson'}
                      onClick={() => onChange({ ...settings, cameraShake: !settings.cameraShake })}
                    />
                  }
                />
              </div>
            )}

            {/* HESAP TAB */}
            {tab === 'account' && (
              <div className="space-y-3 py-2.5">
                <div className="relative rounded-[9px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] p-3.5 shadow-[0_2px_0_#591B14]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E2118]">
                      Oyuncu Kimlik Plakası
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        authUser ? 'text-[#124F38]' : 'text-[#733D09]'
                      }`}
                    >
                      {authUser ? 'Buluta Kayıtlı' : 'Yerel · Hediye için Google bağla'}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex h-[48px] overflow-hidden rounded-[7px] border-[2.5px] border-[#261E16] bg-[#DFE3E8] shadow-[0_3px_0_rgba(34,25,18,0.22)]">
                      <div className="flex w-8 flex-col items-center justify-end bg-[#1E4B94] pb-1.5 text-[10px] font-extrabold tracking-tight text-[#EEF2F7]">
                        TR
                      </div>
                      <div className="flex items-center px-3.5 font-mono-num text-xl sm:text-2xl font-extrabold tracking-wider text-[#1B1611]">
                        {displayPlayerId || 'MKP------'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyPlayerId()}
                      className="relative inline-flex min-h-[42px] items-center gap-1.5 rounded-[7px] border-[2.5px] border-[#4A360A] bg-[#D9AE3A] px-4 font-display text-base font-extrabold uppercase tracking-wide text-[#211A10] shadow-[0_2px_0_#4A360A] hover:bg-[#E1B94A]"
                    >
                      <Rivets color="brass" />
                      {copiedId ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedId ? 'Kopyalandı' : 'Kopyala'}
                    </button>
                  </div>

                  <p className="mt-2 text-[11px] font-medium text-[#473A2B]">
                    {authUser
                      ? 'Bu ID buluta kayıtlıdır; yönetici sana hediye, para, motosiklet veya mesaj gönderebilir.'
                      : 'Yöneticinin bu ID’yi bulup hediye gönderebilmesi için aşağıdan "Google ile Bağla" düğmesine bas.'}
                  </p>
                </div>

                {playerProfile?.status === 'warned' && (
                  <div className="flex items-start gap-2.5 rounded-[9px] border-[2.5px] border-[#7D5810] bg-[#D9BF73] p-3 text-xs text-[#332406]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#6B4506]" />
                    <div>
                      <div className="font-extrabold">Hesap Uyarısı</div>
                      <p className="font-medium">
                        {playerProfile.banReason || 'Yönetici tarafından hesabına uyarı verildi.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="rounded-[9px] border-[2px] border-[#A89674] bg-[#DFD3BA] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#231B13]">
                        Google Hesap Bağlantısı
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#4D3E2E]">
                        {authUser
                          ? authUser.email || 'Doğrulanmış hesap'
                          : 'ID numaranı korumak ve hediye almak için Google hesabını bağla.'}
                      </div>
                    </div>
                    {authUser ? (
                      onSignOutGoogle && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onSignOutGoogle}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#8A2B20] bg-[#CFC1A7] px-3 text-xs font-extrabold text-[#6E2118] hover:bg-[#D8CCB2] disabled:opacity-60"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Çıkış Yap
                        </button>
                      )
                    ) : (
                      onSignInGoogle && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={onSignInGoogle}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#0E3640] bg-[#1A5463] px-3.5 text-xs font-extrabold text-[#EFE8DA] shadow-[0_2px_0_#0B2C34] hover:bg-[#216678] disabled:opacity-60"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          {authBusy ? 'Bağlanıyor...' : 'Google ile Bağla'}
                        </button>
                      )
                    )}
                  </div>

                  {!authUser && canTryRedirect && onSignInGoogleRedirect && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onSignInGoogleRedirect}
                      className="min-h-[36px] w-full rounded-[7px] border-[2px] border-[#0E3640] bg-[#C5D6D8] px-3 text-[11px] font-bold text-[#0E3640] hover:bg-[#B8CDD0]"
                    >
                      Yönlendirmeyle Giriş Yap
                    </button>
                  )}

                  {authError && (
                    <div className="rounded-[7px] border-[2px] border-[#8A2B20] bg-[#DEC0BA] px-3 py-2 text-[11px] font-semibold text-[#5E1A13]">
                      {authError}
                    </div>
                  )}
                </div>

                <div className="rounded-[9px] border-[2px] border-[#A89674] bg-[#DFD3BA] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#231B13]">
                      <Gift className="h-4 w-4 text-[#8A2B20]" />
                      <span>Gelen Hediyeler & Mesajlar</span>
                      {unclaimedGifts.length > 0 && (
                        <span className="font-mono-num text-[11px] font-extrabold text-[#8A2B20]">
                          · {unclaimedGifts.length}
                        </span>
                      )}
                    </div>
                    {unclaimedGifts.length > 1 && onClaimAllGifts && (
                      <button
                        type="button"
                        disabled={claimingGiftId !== null}
                        onClick={onClaimAllGifts}
                        className="min-h-[32px] rounded-[6px] border-[2px] border-[#4A360A] bg-[#D9AE3A] px-2.5 text-[11px] font-extrabold text-[#211A10] hover:bg-[#E1B94A] disabled:opacity-60"
                      >
                        Tümünü Al
                      </button>
                    )}
                  </div>

                  {!authUser ? (
                    <p className="text-[11px] font-medium text-[#4D3E2E]">
                      Gelen hediye ve mesajları görmek için Google hesabını bağla.
                    </p>
                  ) : unclaimedGifts.length === 0 ? (
                    <p className="text-[11px] font-medium text-[#4D3E2E]">
                      Şu anda alınmayı bekleyen bir hediye veya mesaj yok.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {unclaimedGifts.map((gift) => (
                        <div
                          key={gift.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border-[2px] border-[#B4A280] bg-[#D2C4A8] p-2.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-extrabold text-[#211A10]">{gift.title}</span>
                              <span aria-hidden="true" className="text-[#78684D]">·</span>
                              <span className="font-bold text-[#114A59]">
                                {formatGiftRewardLabel(gift)}
                              </span>
                            </div>
                            {gift.message && (
                              <p className="text-[11px] font-medium text-[#423526]">
                                {gift.message}
                              </p>
                            )}
                          </div>
                          {onClaimGift && (
                            <button
                              type="button"
                              disabled={claimingGiftId !== null}
                              onClick={() => onClaimGift(gift)}
                              className="min-h-[34px] shrink-0 rounded-[6px] border-[2px] border-[#0E3640] bg-[#1A5463] px-3 text-xs font-extrabold text-[#EFE8DA] hover:bg-[#216678] disabled:opacity-60"
                            >
                              {claimingGiftId === gift.id
                                ? 'Alınıyor...'
                                : gift.giftType === 'message'
                                ? 'Okudum'
                                : 'Al'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {isAdmin && onOpenAdminPanel && (
                  <button
                    type="button"
                    onClick={onOpenAdminPanel}
                    className="relative flex min-h-[46px] w-full items-center justify-between rounded-[8px] border-[2.5px] border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] px-4 font-display text-lg font-extrabold tracking-wide text-[#211A10] shadow-[0_3px_0_#4A360A] hover:bg-[#E1B94A]"
                  >
                    <Rivets color="brass" />
                    <span className="flex items-center gap-2">
                      <Shield className="h-4 w-4" />
                      YÖNETİCİ PANELİ
                    </span>
                    <ArrowUpRight className="h-5 w-5" />
                  </button>
                )}
              </div>
            )}

            {/* VERİ TAB */}
            {tab === 'data' && (
              <div>
                {onOpenUpdateCenter && (
                  <EnamelRow
                    icon={<RefreshCw className="h-5 w-5 stroke-[2.5]" />}
                    label="Sürüm & güncelleme"
                    hint={`Mevcut sürüm: v${APP_VERSION}`}
                    control={
                      <EnamelToggleButton
                        tone={pendingUpdateVersion ? 'yellow' : 'teal'}
                        label={pendingUpdateVersion ? `v${pendingUpdateVersion}` : `v${APP_VERSION}`}
                        onClick={onOpenUpdateCenter}
                      />
                    }
                  />
                )}

                <EnamelRow
                  icon={<Shield className="h-5 w-5 stroke-[2.5]" />}
                  label="Uygulamayı yükle"
                  hint="Ana ekrana kısayol ekle"
                  control={<PWAInstallButton />}
                />

                {onOpenSupport && (
                  <EnamelRow
                    icon={<LifeBuoy className="h-5 w-5 stroke-[2.5]" />}
                    label="Destek & hata bildir"
                    hint="Sorun bildir veya talepleri gör"
                    control={<EnamelToggleButton label="DESTEK AÇ" onClick={onOpenSupport} />}
                  />
                )}

                <EnamelRow
                  icon={<Trash2 className="h-5 w-5 stroke-[2.5] text-[#8A2B20]" />}
                  label="Kaydı sıfırla"
                  hint="Tüm ilerlemeyi başlangıca döndürür"
                  control={
                    confirmReset ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onResetSave();
                            setConfirmReset(false);
                            onClose();
                          }}
                          className="min-h-[40px] rounded-[7px] border-[2.5px] border-[#4F1711] bg-[#943025] px-3.5 font-display text-base font-extrabold uppercase tracking-wide text-[#EFE7D8] shadow-[0_2px_0_#4F1711] hover:bg-[#A6382C]"
                        >
                          ONAYLA
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="min-h-[40px] rounded-[7px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] px-3 font-display text-base font-extrabold uppercase tracking-wide text-[#231B13] hover:bg-[#E7DCC6]"
                        >
                          İPTAL
                        </button>
                      </div>
                    ) : (
                      <EnamelToggleButton
                        tone="crimson"
                        label="SIFIRLA"
                        onClick={() => setConfirmReset(true)}
                      />
                    )
                  }
                />
              </div>
            )}
          </div>

          {/* Bottom 3-Button Enamel Action Bar */}
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 border-t border-[#B4A280]/80 pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="relative inline-flex min-h-[44px] min-w-[132px] sm:min-w-[158px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] px-5 font-display text-xl font-extrabold uppercase tracking-wider text-[#211A10] shadow-[0_3px_0_#4A360A] transition-transform active:translate-y-[1px] hover:bg-[#E1B94A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5463]"
            >
              <Rivets color="brass" />
              <CheckCircle2 className="h-5 w-5 stroke-[2.7]" />
              <span>TAMAM</span>
            </button>

            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="relative inline-flex min-h-[44px] min-w-[122px] sm:min-w-[146px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] px-5 font-display text-xl font-extrabold uppercase tracking-wider text-[#231B13] shadow-[0_3px_0_#591B14] transition-transform active:translate-y-[1px] hover:bg-[#E7DCC6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5463]"
              >
                <Rivets color="dark" />
                <LifeBuoy className="h-5 w-5 stroke-[2.5]" />
                <span>DESTEK</span>
              </button>
            )}

            {onReturnToMenu && (
              <button
                type="button"
                onClick={onReturnToMenu}
                className="relative inline-flex min-h-[44px] min-w-[138px] sm:min-w-[164px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#0E3640] bg-[linear-gradient(180deg,#1F6172_0%,#144450_100%)] px-5 font-display text-xl font-extrabold uppercase tracking-wider text-[#EFE8DA] shadow-[0_3px_0_#0B2C34] transition-transform active:translate-y-[1px] hover:bg-[linear-gradient(180deg,#256F82_0%,#184F5E_100%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AE3A]"
              >
                <Rivets color="cream" />
                <DoorOpen className="h-5 w-5 stroke-[2.5]" />
                <span>ANA MENÜ</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
