import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Bike,
  Check,
  CheckCircle2,
  Cloud,
  CloudFog,
  CloudRain,
  CloudSun,
  Compass,
  Copy,
  DoorOpen,
  Download,
  Eye,
  Flame,
  Gamepad2,
  Gauge,
  Gift,
  Globe,
  Headphones,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Minus,
  Moon,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { isSupportAdmin, type CloudPlayerGift, type CloudPlayerProfile } from '../firebase';
import { APP_VERSION } from '../game/changelog';
import { DEFAULT_SETTINGS, detectOptimalGraphicsProfile, MARKET_ITEMS, MOTORCYCLES, SEASONS } from '../game/config';
import type {
  CameraMode,
  GameSettings,
  GraphicsQuality,
  SeasonId,
  ShadowQuality,
  SteeringControlStyle,
  SuspensionMode,
  TimeOfDayMode,
  ViewDistanceMode,
  WeatherMode,
} from '../game/types';
import { PWAInstallButton } from './PWAInstallBanner';

type SettingsTab = 'game' | 'graphics' | 'audio' | 'world' | 'account' | 'data';

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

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

const Rivets: React.FC<{ color?: 'dark' | 'cream' | 'brass' }> = ({ color = 'dark' }) => {
  const cls =
    color === 'cream'
      ? 'bg-[#A69B86] border-[#082026]'
      : color === 'brass'
      ? 'bg-[#5E4510] border-[#2B1E04]'
      : 'bg-[#5A4D3B] border-[#2A2117]';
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

const EnamelSectionTitle: React.FC<{ title: string; hint?: string }> = ({ title, hint }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <h3 className="font-display text-xs sm:text-[13px] font-extrabold uppercase tracking-[0.1em] text-[#342516]">
      {title}
    </h3>
    {hint && (
      <span className="truncate text-[10.5px] font-semibold text-[#3F3223]">{hint}</span>
    )}
  </div>
);

const EnamelMiniBar: React.FC<{ label: string; value: number; readout: string }> = ({
  label,
  value,
  readout,
}) => {
  const pct = clampPct(value);
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_48px] items-center gap-2">
      <span className="truncate text-[10.5px] font-extrabold text-[#2B2116]">{label}</span>
      <div className="h-[7px] overflow-hidden rounded-full border border-[#62543E] bg-[#7D6F58]">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#164552_0%,#226273_100%)] transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-right font-mono-num text-[10.5px] font-extrabold text-[#1A130D] tabular-nums">
        {readout}
      </span>
    </div>
  );
};

const EnamelRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint?: string;
  control: React.ReactNode;
}> = ({ icon, label, hint, control }) => (
  <div className="flex min-h-[54px] flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 border-b border-[#72634C]/75 py-2 last:border-b-0">
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[#6D5E47] bg-[#8A7B63] text-[#1A130D]">
        {icon}
      </span>
      <div className="min-w-0">
        <div className="truncate text-sm sm:text-[15px] font-extrabold tracking-tight text-[#1A130D]">
          {label}
        </div>
        {hint && (
          <div className="truncate text-[10.5px] font-semibold text-[#362A1D]">{hint}</div>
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
  disabled?: boolean;
  onChange: (next: number) => void;
  decLabel: string;
  incLabel: string;
}> = ({ value, min, max, valueText, disabled = false, onChange, decLabel, incLabel }) => {
  const pct = clampPct(((value - min) / Math.max(1, max - min)) * 100);
  return (
    <div className={`flex items-center gap-2 ${disabled ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={decLabel}
        className="flex h-[38px] w-[40px] items-center justify-center rounded-[7px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] text-[#1A130D] shadow-[0_2px_0_#3D120D] transition-transform active:translate-y-[1px] hover:bg-[#B8A990] disabled:opacity-40"
      >
        <Minus className="h-4 w-4 stroke-[3]" />
      </button>

      <div className="relative flex min-w-[56px] flex-col items-center gap-1">
        <span className="font-display text-[22px] font-extrabold leading-none text-[#1A130D] tabular-nums">
          {valueText}
        </span>
        <div className="h-[6px] w-[52px] overflow-hidden rounded-full border border-[#62543E] bg-[#7E7059]">
          <div
            className="h-full bg-[#164552] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={decLabel}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={incLabel}
        className="flex h-[38px] w-[40px] items-center justify-center rounded-[7px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] text-[#1A130D] shadow-[0_2px_0_#3D120D] transition-transform active:translate-y-[1px] hover:bg-[#B8A990] disabled:opacity-40"
      >
        <Plus className="h-4 w-4 stroke-[3]" />
      </button>
    </div>
  );
};

const EnamelChipButton: React.FC<{
  selected: boolean;
  label: string;
  meta?: string;
  icon?: React.ReactNode;
  onClick: () => void;
}> = ({ selected, label, meta, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[8px] border-[2px] px-2.5 py-1.5 text-center transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164552] ${
      selected
        ? 'border-[#332406] bg-[linear-gradient(180deg,#B28E36_0%,#8D6D1E_100%)] text-[#17110A] shadow-[0_2px_0_#332406]'
        : 'border-[#6A5B44] bg-[#AD9E85] text-[#201810] shadow-[0_2px_0_#62543E] hover:bg-[#B8A990]'
    }`}
  >
    <div className="flex items-center justify-center gap-1">
      {icon && <span className="shrink-0 opacity-90">{icon}</span>}
      <span className="font-display text-sm sm:text-[15px] font-extrabold uppercase leading-none tracking-wide">
        {label}
      </span>
    </div>
    {meta && (
      <span
        className={`text-[9.5px] font-bold leading-none ${
          selected ? 'text-[#261A04]' : 'text-[#3C2F20]'
        }`}
      >
        {selected ? 'SEÇİLİ' : meta}
      </span>
    )}
  </button>
);

const EnamelToggleButton: React.FC<{
  label: string;
  onClick: () => void;
  tone?: 'teal' | 'yellow' | 'crimson';
  minWidthClass?: string;
}> = ({
  label,
  onClick,
  tone = 'teal',
  minWidthClass = 'min-w-[120px] sm:min-w-[144px]',
}) => {
  const toneClass =
    tone === 'yellow'
      ? 'border-[#332406] bg-[#A8842E] text-[#17110A] shadow-[0_3px_0_#332406] hover:bg-[#B8943B]'
      : tone === 'crimson'
      ? 'border-[#36100C] bg-[#75251D] text-[#DDD3C0] shadow-[0_3px_0_#36100C] hover:bg-[#842B22]'
      : 'border-[#0A252C] bg-[linear-gradient(180deg,#1A4D5B_0%,#11343E_100%)] text-[#DDD3C0] shadow-[0_3px_0_#071D22] hover:bg-[linear-gradient(180deg,#205969_0%,#143D48_100%)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative inline-flex min-h-[38px] ${minWidthClass} items-center justify-center gap-1 rounded-[8px] border-[2.5px] px-4 py-1 font-display text-base font-extrabold uppercase tracking-wider transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8842E] ${toneClass}`}
    >
      <Rivets color={tone === 'yellow' ? 'brass' : 'cream'} />
      <span className="truncate px-1">{label}</span>
    </button>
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
  onManualSave?: () => void;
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
  onManualSave,
}) => {
  const [tab, setTab] = useState<SettingsTab>('game');
  const [confirmResetSave, setConfirmResetSave] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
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

  const handleRestoreDefaultSettings = () => {
    onChange({ ...DEFAULT_SETTINGS });
    setResetNotice('Tüm ayarlar varsayılan değerlere döndürüldü.');
    window.setTimeout(() => setResetNotice(null), 2400);
  };

  const displayPlayerId = playerProfile?.playerId ?? playerId;
  const isAdmin = isSupportAdmin(authUser);

  const volumeLevel = settings.muted ? 0 : Math.round(settings.masterVolume * 10);
  const engineLevel = Math.round(settings.engineVolume * 10);
  const sfxLevel = Math.round(settings.sfxVolume * 10);
  const musicLevel = Math.round((settings.musicVolume ?? 0.55) * 10);
  const camSpeedLevel = Math.max(6, Math.min(16, Math.round(settings.steeringSensitivity * 10)));
  const shadowQuality: ShadowQuality = settings.shadowQuality ?? 'normal';
  const viewDistance: ViewDistanceMode = settings.viewDistance ?? 'normal';
  const targetFps: 30 | 60 = settings.targetFps === 30 ? 30 : 60;

  const setVolumeLevel = (lvl: number) => {
    const clamped = Math.max(0, Math.min(10, lvl));
    onChange({ ...settings, masterVolume: clamped / 10, muted: clamped === 0 });
  };

  const applyGraphicsPreset = (preset: GraphicsQuality) => {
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

  const applyAudioPreset = (preset: 'standard' | 'cinema' | 'night' | 'silent') => {
    if (preset === 'standard') {
      onChange({
        ...settings,
        muted: false,
        masterVolume: 0.8,
        engineVolume: 0.7,
        sfxVolume: 0.8,
        musicVolume: 0.6,
      });
    } else if (preset === 'cinema') {
      onChange({
        ...settings,
        muted: false,
        masterVolume: 1.0,
        engineVolume: 0.9,
        sfxVolume: 0.9,
        musicVolume: 0.7,
      });
    } else if (preset === 'night') {
      onChange({
        ...settings,
        muted: false,
        masterVolume: 0.4,
        engineVolume: 0.5,
        sfxVolume: 0.5,
        musicVolume: 0.3,
      });
    } else {
      onChange({ ...settings, muted: true, masterVolume: 0 });
    }
  };

  const activeAudioPreset = useMemo(() => {
    if (settings.muted || volumeLevel === 0) return 'silent';
    if (volumeLevel === 8 && engineLevel === 7 && sfxLevel === 8 && musicLevel === 6) return 'standard';
    if (volumeLevel === 10 && engineLevel === 9 && sfxLevel === 9 && musicLevel === 7) return 'cinema';
    if (volumeLevel === 4 && engineLevel === 5 && sfxLevel === 5 && musicLevel === 3) return 'night';
    return 'custom';
  }, [settings.muted, volumeLevel, engineLevel, sfxLevel, musicLevel]);

  const perfMetrics = useMemo(() => {
    const qScore =
      settings.graphicsQuality === 'ultra'
        ? 98
        : settings.graphicsQuality === 'high'
        ? 78
        : settings.graphicsQuality === 'medium'
        ? 56
        : 32;
    const sScore = shadowQuality === 'high' ? 96 : shadowQuality === 'normal' ? 60 : 12;
    const dScore = viewDistance === 'far' ? 96 : viewDistance === 'normal' ? 64 : 30;
    const fpsHeadroom =
      100 -
      (qScore * 0.34 + sScore * 0.24 + dScore * 0.16) +
      (targetFps === 30 ? 22 : 0);
    return {
      fps: clampPct(Math.max(24, fpsHeadroom)),
      detail: qScore,
      shadow: sScore,
      distance: dScore,
    };
  }, [settings.graphicsQuality, shadowQuality, viewDistance, targetFps]);

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'game', label: 'OYUN', icon: Gamepad2 },
    { id: 'graphics', label: 'GÖRÜNTÜ', icon: Gauge },
    { id: 'audio', label: 'SES', icon: Volume2 },
    { id: 'world', label: 'DÜNYA', icon: Sun },
    { id: 'account', label: 'HESAP', icon: Lock, badge: unclaimedGifts.length },
    { id: 'data', label: 'VERİ', icon: Shield, badge: pendingUpdateVersion ? 1 : 0 },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#17140F]/45 px-2 py-2 safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-enamel-title"
    >
      {/* Safe-area aware matte brick-red riveted aged-parchment signboard */}
      <div className="relative flex h-full max-h-[98dvh] w-full max-w-[900px] flex-col overflow-hidden rounded-[12px] border-[3px] border-[#7C3328] bg-[#E7DDC9] shadow-[0_18px_44px_rgba(0,0,0,0.42),0_0_0_2px_#3B1C16]">
        {/* Outer frame rivets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#2B0C08] bg-[#877C6A]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#2B0C08] bg-[#877C6A]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#2B0C08] bg-[#877C6A]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#2B0C08] bg-[#877C6A]"
        />

        {/* Inner Matte Aged-Parchment Panel */}
        <div className="flex min-h-0 flex-1 flex-col rounded-[8px] border-[2px] border-[#B78D70] bg-[linear-gradient(180deg,#F3EBDD_0%,#E7D9C2_100%)] px-2.5 sm:px-5 pt-2 sm:pt-3 pb-2.5 sm:pb-4 shadow-[inset_0_2px_10px_rgba(62,42,16,0.08)]">
          {/* PINNED TOP BAR: Always-visible ÇIK button + Antique Brass Plaque + Clip-proof Money + Crimson X */}
          <header className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Ayarlardan çık"
              className="relative inline-flex h-[40px] sm:h-[44px] shrink-0 items-center justify-center gap-1 rounded-[8px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] px-2.5 sm:px-3.5 font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#1A130D] shadow-[0_2px_0_#3D120D] transition-transform active:translate-y-[1px] hover:bg-[#B8A990] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164552]"
            >
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.8]" />
              <span className="hidden min-[420px]:inline">ÇIK</span>
            </button>

            <div className="relative flex min-h-[42px] sm:min-h-[46px] min-w-0 flex-col items-center justify-center rounded-[10px] border-[2px] border-[#8B6B2A] bg-[linear-gradient(180deg,#F3D68A_0%,#D6B65F_100%)] px-3 sm:px-7 py-1 shadow-[0_2px_0_#8B6B2A]">
              <Rivets color="brass" />
              <span className="hidden min-[380px]:block font-display text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#2B1E04] leading-tight">
                Mahalle Simülatör
              </span>
              <div className="flex items-center gap-1.5">
                <Settings className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#17110A] stroke-[2.7]" />
                <h2
                  id="settings-enamel-title"
                  className="truncate font-display text-xl sm:text-[26px] font-extrabold leading-none tracking-wider text-[#17110A]"
                >
                  AYARLAR
                </h2>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {typeof money === 'number' && (
                <div className="flex h-[40px] sm:h-[44px] shrink-0 items-center gap-1.5 rounded-[8px] border-[2.5px] border-[#1F3B27] bg-[#9DA898] px-2.5 sm:px-3.5 shadow-[0_2px_0_#122417]">
                  <Banknote className="hidden min-[400px]:block h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#144A24] stroke-[2.5]" />
                  <span className="whitespace-nowrap font-display text-base sm:text-xl font-extrabold leading-none tracking-wide text-[#0F381B] tabular-nums">
                    {money.toLocaleString('tr-TR')} ₺
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                className="relative flex h-[40px] w-[40px] sm:h-[44px] sm:w-[44px] shrink-0 items-center justify-center rounded-[8px] border-[2.5px] border-[#36100C] bg-[#75251D] text-[#DDD3C0] shadow-[0_2px_0_#36100C] transition-transform active:translate-y-[1px] hover:bg-[#842B22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8842E]"
              >
                <X className="h-5 w-5 stroke-[3]" />
              </button>
            </div>
          </header>

          {/* 6 Riveted Enamel Tabs (matches exact Hrt Simulator signboard tabs) */}
          <nav
            aria-label="Ayar kategorileri"
            className="mb-2.5 grid shrink-0 grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2"
          >
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex min-h-[38px] sm:min-h-[42px] items-center justify-center gap-1 sm:gap-1.5 rounded-[8px] border-[2.5px] px-1.5 sm:px-2.5 font-display text-sm sm:text-[16px] font-extrabold uppercase tracking-wide transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164552] ${
                    active
                      ? 'border-[#332406] bg-[linear-gradient(180deg,#B28E36_0%,#8D6D1E_100%)] text-[#17110A] shadow-[0_3px_0_#332406]'
                      : 'border-[#6B2219] bg-[#AD9E85] text-[#1D150E] shadow-[0_2px_0_#3D120D] hover:bg-[#B8A990]'
                  }`}
                >
                  <Rivets color={active ? 'brass' : 'dark'} />
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 stroke-[2.6]" />
                  <span className="truncate">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-2 -right-1.5 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full border border-[#36100C] bg-[#75251D] px-1 text-[9.5px] font-bold leading-none text-[#DDD3C0]">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Framed Inner Content Sheet (touch-pan-y enables smooth mobile scrolling) */}
          <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y rounded-[9px] border-[1.5px] border-[#C6B79E] bg-[#FBF7EE] px-2.5 sm:px-4 py-2.5 shadow-[inset_0_1px_6px_rgba(62,42,16,0.06)]">
            {/* OYUN TAB */}
            {tab === 'game' && (
              <div className="space-y-3">
                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Sürüş Kontrolü" hint="Mobil yön kontrol tipi" />
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'buttons' as SteeringControlStyle,
                          label: 'YÖN TUŞLARI',
                          meta: 'Klasik tuşlar',
                          icon: <SlidersHorizontal className="h-4 w-4" />,
                        },
                        {
                          id: 'joystick' as SteeringControlStyle,
                          label: 'JOYSTICK',
                          meta: 'Yumuşak dönüş',
                          icon: <Gamepad2 className="h-4 w-4" />,
                        },
                      ] as const
                    ).map((opt) => (
                      <EnamelChipButton
                        key={opt.id}
                        selected={settings.steeringControlStyle === opt.id}
                        label={opt.label}
                        meta={opt.meta}
                        icon={opt.icon}
                        onClick={() => onChange({ ...settings, steeringControlStyle: opt.id })}
                      />
                    ))}
                  </div>
                </div>

                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Kamera Modu" hint="Sürüş bakış açısı" />
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'third' as CameraMode,
                          label: '3. ŞAHIS',
                          meta: 'Geniş takip',
                          icon: <Bike className="h-4 w-4" />,
                        },
                        {
                          id: 'first' as CameraMode,
                          label: '1. ŞAHIS',
                          meta: 'Gidon üstü',
                          icon: <Eye className="h-4 w-4" />,
                        },
                      ] as const
                    ).map((opt) => (
                      <EnamelChipButton
                        key={opt.id}
                        selected={settings.cameraMode === opt.id}
                        label={opt.label}
                        meta={opt.meta}
                        icon={opt.icon}
                        onClick={() => onChange({ ...settings, cameraMode: opt.id })}
                      />
                    ))}
                  </div>
                </div>

                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Süspansiyon Ayarı" hint="Yol tutuş ve esneme" />
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'soft' as SuspensionMode, label: 'KONFOR', meta: 'Yumuşak', icon: <Wind className="h-3.5 w-3.5" /> },
                        { id: 'balanced' as SuspensionMode, label: 'DENGELİ', meta: 'Günlük', icon: <Compass className="h-3.5 w-3.5" /> },
                        { id: 'sport' as SuspensionMode, label: 'SPOR', meta: 'Sert viraj', icon: <Flame className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((opt) => (
                      <EnamelChipButton
                        key={opt.id}
                        selected={settings.suspensionMode === opt.id}
                        label={opt.label}
                        meta={opt.meta}
                        icon={opt.icon}
                        onClick={() => onChange({ ...settings, suspensionMode: opt.id })}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <EnamelRow
                    icon={<RefreshCw className="h-5 w-5 stroke-[2.4]" />}
                    label="Direksiyon & Kamera Hızı"
                    hint={`Dönüş hassasiyeti: ${(camSpeedLevel / 10).toFixed(1)}x`}
                    control={
                      <EnamelStepper
                        value={camSpeedLevel}
                        min={6}
                        max={16}
                        valueText={`${(camSpeedLevel / 10).toFixed(1)}`}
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
                    icon={<Smartphone className="h-5 w-5 stroke-[2.4]" />}
                    label="Kamera Sarsıntısı"
                    hint="Hız ve tümsek titreşimi"
                    control={
                      <EnamelToggleButton
                        label={settings.cameraShake ? 'AÇIK' : 'KAPALI'}
                        tone={settings.cameraShake ? 'teal' : 'crimson'}
                        onClick={() =>
                          onChange({ ...settings, cameraShake: !settings.cameraShake })
                        }
                      />
                    }
                  />

                  <EnamelRow
                    icon={<Compass className="h-5 w-5 stroke-[2.4]" />}
                    label="Serbest Kamera Hassasiyeti"
                    hint={`Dokunma/fare oranı: ${(settings.cameraSensitivity ?? 1).toFixed(1)}x`}
                    control={
                      <EnamelStepper
                        value={Math.round((settings.cameraSensitivity ?? 1) * 10)}
                        min={5}
                        max={20}
                        valueText={`${(settings.cameraSensitivity ?? 1).toFixed(1)}`}
                        onChange={(lvl) =>
                          onChange({ ...settings, cameraSensitivity: Number((lvl / 10).toFixed(1)) })
                        }
                        decLabel="Kamera hassasiyetini azalt"
                        incLabel="Kamera hassasiyetini artır"
                      />
                    }
                  />

                  <EnamelRow
                    icon={<Smartphone className="h-5 w-5 stroke-[2.4]" />}
                    label="Mobil Titreşim"
                    hint="Soygun ve darbe geri bildirimi"
                    control={
                      <EnamelToggleButton
                        label={settings.vibrationEnabled !== false ? 'AÇIK' : 'KAPALI'}
                        tone={settings.vibrationEnabled !== false ? 'teal' : 'crimson'}
                        onClick={() =>
                          onChange({
                            ...settings,
                            vibrationEnabled: settings.vibrationEnabled === false,
                          })
                        }
                      />
                    }
                  />

                  <EnamelRow
                    icon={<Eye className="h-5 w-5 stroke-[2.4]" />}
                    label="İpuçları & Altyazı"
                    hint="Ekran içi kısa yönlendirmeler"
                    control={
                      <EnamelToggleButton
                        label={settings.showSubtitles !== false ? 'AÇIK' : 'KAPALI'}
                        tone={settings.showSubtitles !== false ? 'teal' : 'crimson'}
                        onClick={() =>
                          onChange({
                            ...settings,
                            showSubtitles: settings.showSubtitles === false,
                          })
                        }
                      />
                    }
                  />
                </div>
              </div>
            )}

            {/* GÖRÜNTÜ TAB */}
            {tab === 'graphics' && (
              <div className="space-y-3">
                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle
                    title="Hazır Görüntü Profilleri"
                    hint="Tek dokunuşla optimize et"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'low' as GraphicsQuality, label: 'AKICI', meta: '30 FPS · Hafif', icon: <Zap className="h-3.5 w-3.5" /> },
                        { id: 'medium' as GraphicsQuality, label: 'DENGELİ', meta: '60 FPS · Önerilen', icon: <Gauge className="h-3.5 w-3.5" /> },
                        { id: 'high' as GraphicsQuality, label: 'YÜKSEK', meta: 'Keskin gölge', icon: <Sparkles className="h-3.5 w-3.5" /> },
                        { id: 'ultra' as GraphicsQuality, label: 'ULTRA', meta: 'Uzak görüş', icon: <Flame className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((preset) => (
                      <EnamelChipButton
                        key={preset.id}
                        selected={settings.graphicsQuality === preset.id}
                        label={preset.label}
                        meta={preset.meta}
                        icon={preset.icon}
                        onClick={() => applyGraphicsPreset(preset.id)}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const prof = detectOptimalGraphicsProfile();
                        onChange({
                          ...settings,
                          graphicsQuality: prof.graphicsQuality,
                          shadowQuality: prof.shadowQuality,
                          viewDistance: prof.viewDistance,
                          targetFps: prof.targetFps,
                          trafficDensity: prof.trafficDensity,
                        });
                        setResetNotice(prof.summary);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2.5px] border-[#0E3F31] bg-[#1D6B53] px-3.5 font-display text-xs font-extrabold uppercase tracking-wide text-[#EFE9DC] shadow-[0_2px_0_#0E3F31] hover:bg-[#237B60]"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      OTOMATİK OPTİMİZE
                    </button>
                    <EnamelToggleButton
                      label={settings.showFpsCounter ? 'FPS: AÇIK' : 'FPS: KAPALI'}
                      tone={settings.showFpsCounter ? 'teal' : 'yellow'}
                      onClick={() =>
                        onChange({ ...settings, showFpsCounter: !settings.showFpsCounter })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-b border-[#72634C]/75 pb-3">
                  <div>
                    <EnamelSectionTitle title="Gölge Kalitesi" />
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'off' as ShadowQuality, label: 'KAPALI' },
                          { id: 'normal' as ShadowQuality, label: 'ORTA' },
                          { id: 'high' as ShadowQuality, label: 'KESKİN' },
                        ] as const
                      ).map((opt) => (
                        <EnamelChipButton
                          key={opt.id}
                          selected={shadowQuality === opt.id}
                          label={opt.label}
                          onClick={() => onChange({ ...settings, shadowQuality: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <EnamelSectionTitle title="Görüş Mesafesi" />
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'near' as ViewDistanceMode, label: 'YAKIN' },
                          { id: 'normal' as ViewDistanceMode, label: 'ORTA' },
                          { id: 'far' as ViewDistanceMode, label: 'UZAK' },
                        ] as const
                      ).map((opt) => (
                        <EnamelChipButton
                          key={opt.id}
                          selected={viewDistance === opt.id}
                          label={opt.label}
                          onClick={() => onChange({ ...settings, viewDistance: opt.id })}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
                  <div>
                    <EnamelSectionTitle title="FPS Hedefi" hint="Pil ömrü veya akıcılık" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <EnamelChipButton
                        selected={targetFps === 30}
                        label="30 FPS"
                        meta="Pil dostu"
                        onClick={() => onChange({ ...settings, targetFps: 30 })}
                      />
                      <EnamelChipButton
                        selected={targetFps === 60}
                        label="60 FPS"
                        meta="Akıcı"
                        onClick={() => onChange({ ...settings, targetFps: 60 })}
                      />
                    </div>
                  </div>

                  <div className="rounded-[9px] border border-[#6D5E47] bg-[#AD9E85] p-2.5 space-y-1.5">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#342516]">
                      Canlı Performans Tahmini
                    </div>
                    <EnamelMiniBar
                      label="Akıcılık"
                      value={perfMetrics.fps}
                      readout={perfMetrics.fps >= 68 ? 'YÜKSEK' : perfMetrics.fps >= 45 ? 'ORTA' : 'AĞIR'}
                    />
                    <EnamelMiniBar label="Detay" value={perfMetrics.detail} readout={`${perfMetrics.detail}%`} />
                    <EnamelMiniBar
                      label="Gölge"
                      value={perfMetrics.shadow}
                      readout={shadowQuality === 'high' ? 'KESKİN' : shadowQuality === 'normal' ? 'ORTA' : 'YOK'}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SES TAB */}
            {tab === 'audio' && (
              <div className="space-y-3">
                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Hızlı Ses Profilleri" hint="Tek tıkla denge ayarla" />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <EnamelChipButton
                      selected={activeAudioPreset === 'standard'}
                      label="STANDART"
                      meta="Dengeli miks"
                      icon={<Volume2 className="h-3.5 w-3.5" />}
                      onClick={() => applyAudioPreset('standard')}
                    />
                    <EnamelChipButton
                      selected={activeAudioPreset === 'cinema'}
                      label="SİNEMA"
                      meta="Güçlü motor"
                      icon={<Headphones className="h-3.5 w-3.5" />}
                      onClick={() => applyAudioPreset('cinema')}
                    />
                    <EnamelChipButton
                      selected={activeAudioPreset === 'night'}
                      label="GECE"
                      meta="Düşük ses"
                      icon={<Moon className="h-3.5 w-3.5" />}
                      onClick={() => applyAudioPreset('night')}
                    />
                    <EnamelChipButton
                      selected={activeAudioPreset === 'silent'}
                      label="SESSİZ"
                      meta="Tümünü sustur"
                      icon={<VolumeX className="h-3.5 w-3.5" />}
                      onClick={() => applyAudioPreset('silent')}
                    />
                  </div>
                </div>

                <div>
                  <EnamelRow
                    icon={
                      volumeLevel === 0 ? (
                        <VolumeX className="h-5 w-5 stroke-[2.4]" />
                      ) : (
                        <Volume2 className="h-5 w-5 stroke-[2.4]" />
                      )
                    }
                    label="Ana Ses"
                    hint={settings.muted ? 'Oyun şu an sessizde' : 'Tüm kanalların genel gücü'}
                    control={
                      <EnamelStepper
                        value={volumeLevel}
                        min={0}
                        max={10}
                        valueText={String(volumeLevel)}
                        onChange={setVolumeLevel}
                        decLabel="Ana sesi azalt"
                        incLabel="Ana sesi artır"
                      />
                    }
                  />
                  <EnamelRow
                    icon={<Wrench className="h-5 w-5 stroke-[2.4]" />}
                    label="Motor & Egzoz"
                    hint="Devir, vites ve egzoz sesi"
                    control={
                      <EnamelStepper
                        value={engineLevel}
                        min={0}
                        max={10}
                        disabled={settings.muted}
                        valueText={String(engineLevel)}
                        onChange={(lvl) => onChange({ ...settings, engineVolume: lvl / 10 })}
                        decLabel="Motor sesini azalt"
                        incLabel="Motor sesini artır"
                      />
                    }
                  />
                  <EnamelRow
                    icon={<Wind className="h-5 w-5 stroke-[2.4]" />}
                    label="Efekt & Rüzgar"
                    hint="Ortam, korna ve yol sesi"
                    control={
                      <EnamelStepper
                        value={sfxLevel}
                        min={0}
                        max={10}
                        disabled={settings.muted}
                        valueText={String(sfxLevel)}
                        onChange={(lvl) => onChange({ ...settings, sfxVolume: lvl / 10 })}
                        decLabel="Efekt sesini azalt"
                        incLabel="Efekt sesini artır"
                      />
                    }
                  />
                  <EnamelRow
                    icon={<Music className="h-5 w-5 stroke-[2.4]" />}
                    label="Arka Plan Müziği"
                    hint="Menü ve gezinme müziği"
                    control={
                      <EnamelStepper
                        value={musicLevel}
                        min={0}
                        max={10}
                        disabled={settings.muted}
                        valueText={String(musicLevel)}
                        onChange={(lvl) => onChange({ ...settings, musicVolume: lvl / 10 })}
                        decLabel="Müzik sesini azalt"
                        incLabel="Müzik sesini artır"
                      />
                    }
                  />
                  <EnamelRow
                    icon={<Wind className="h-5 w-5 stroke-[2.4]" />}
                    label="Ortam Sesleri"
                    hint="Yağmur, rüzgar ve sokak ambiyansı"
                    control={
                      <EnamelStepper
                        value={Math.round((settings.ambientVolume ?? 0.75) * 10)}
                        min={0}
                        max={10}
                        disabled={settings.muted}
                        valueText={String(Math.round((settings.ambientVolume ?? 0.75) * 10))}
                        onChange={(lvl) => onChange({ ...settings, ambientVolume: lvl / 10 })}
                        decLabel="Ortam sesini azalt"
                        incLabel="Ortam sesini artır"
                      />
                    }
                  />
                </div>
              </div>
            )}

            {/* DÜNYA TAB */}
            {tab === 'world' && (
              <div className="space-y-3">
                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Günün Saati" hint="Mahalle ışık ve gökyüzü" />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'auto' as TimeOfDayMode, label: 'OTOMATİK', meta: 'Canlı döngü', icon: <RefreshCw className="h-3.5 w-3.5" /> },
                        { id: 'day' as TimeOfDayMode, label: 'GÜNDÜZ', meta: 'Parlak güneş', icon: <Sun className="h-3.5 w-3.5" /> },
                        { id: 'evening' as TimeOfDayMode, label: 'AKŞAM', meta: 'Gün batımı', icon: <Sunrise className="h-3.5 w-3.5" /> },
                        { id: 'night' as TimeOfDayMode, label: 'GECE', meta: 'Sokak lambası', icon: <Moon className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((opt) => (
                      <EnamelChipButton
                        key={opt.id}
                        selected={settings.timeMode === opt.id}
                        label={opt.label}
                        meta={opt.meta}
                        icon={opt.icon}
                        onClick={() => onChange({ ...settings, timeMode: opt.id })}
                      />
                    ))}
                  </div>
                </div>

                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Hava Durumu" hint="Atmosfer ve yağış efektleri" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'auto' as WeatherMode, label: 'OTOMATİK', meta: 'Mevsime göre', icon: <RefreshCw className="h-3.5 w-3.5" /> },
                        { id: 'clear' as WeatherMode, label: 'AÇIK', meta: 'Berrak hava', icon: <CloudSun className="h-3.5 w-3.5" /> },
                        { id: 'cloudy' as WeatherMode, label: 'BULUTLU', meta: 'Yumuşak ışık', icon: <Cloud className="h-3.5 w-3.5" /> },
                        { id: 'rain' as WeatherMode, label: 'YAĞMUR', meta: 'Islak asfalt', icon: <CloudRain className="h-3.5 w-3.5" /> },
                        { id: 'fog' as WeatherMode, label: 'SİSLİ', meta: 'Yoğun sis', icon: <CloudFog className="h-3.5 w-3.5" /> },
                        { id: 'snow' as WeatherMode, label: 'KARLI', meta: 'Kar & buz', icon: <Snowflake className="h-3.5 w-3.5" /> },
                      ] as const
                    ).map((opt) => (
                      <EnamelChipButton
                        key={opt.id}
                        selected={settings.weatherMode === opt.id}
                        label={opt.label}
                        meta={opt.meta}
                        icon={opt.icon}
                        onClick={() => onChange({ ...settings, weatherMode: opt.id })}
                      />
                    ))}
                  </div>
                </div>

                <div className="border-b border-[#72634C]/75 pb-3">
                  <EnamelSectionTitle title="Mevsim Döngüsü" hint="Her 3 günde otomatik değişir" />
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <EnamelChipButton
                      selected={(settings.seasonMode ?? 'auto') === 'auto'}
                      label="OTOMATİK"
                      meta="Doğal"
                      onClick={() => onChange({ ...settings, seasonMode: 'auto' })}
                    />
                    {SEASONS.map((s) => (
                      <EnamelChipButton
                        key={s.id}
                        selected={settings.seasonMode === s.id}
                        label={s.label.toUpperCase()}
                        meta={s.tempLabel}
                        onClick={() => onChange({ ...settings, seasonMode: s.id as SeasonId })}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <EnamelSectionTitle title="Mahalle Trafik Yoğunluğu" hint="Caddelerdeki araç sayısı" />
                  <div className="grid grid-cols-3 gap-2">
                    <EnamelChipButton
                      selected={settings.trafficDensity === 'low'}
                      label="SAKİN"
                      meta="Yüksek FPS"
                      icon={<Bike className="h-3.5 w-3.5" />}
                      onClick={() => onChange({ ...settings, trafficDensity: 'low' })}
                    />
                    <EnamelChipButton
                      selected={settings.trafficDensity === 'medium'}
                      label="NORMAL"
                      meta="Doğal akış"
                      icon={<Globe className="h-3.5 w-3.5" />}
                      onClick={() => onChange({ ...settings, trafficDensity: 'medium' })}
                    />
                    <EnamelChipButton
                      selected={settings.trafficDensity === 'high'}
                      label="KALABALIK"
                      meta="Yoğun trafik"
                      icon={<Flame className="h-3.5 w-3.5" />}
                      onClick={() => onChange({ ...settings, trafficDensity: 'high' })}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* HESAP TAB */}
            {tab === 'account' && (
              <div className="space-y-3">
                <div className="relative rounded-[9px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] p-3.5 shadow-[0_2px_0_#3D120D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#4A1510]">
                      Oyuncu Kimlik Plakası
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        authUser ? 'text-[#0D3827]' : 'text-[#4A2605]'
                      }`}
                    >
                      {authUser ? 'Buluta Kayıtlı' : 'Yerel · Hediye için Google bağla'}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex h-[46px] overflow-hidden rounded-[7px] border-[2.5px] border-[#1C150F] bg-[#A9B0B8] shadow-[0_3px_0_rgba(34,25,18,0.22)]">
                      <div className="flex w-8 flex-col items-center justify-end bg-[#183A73] pb-1.5 text-[10px] font-extrabold tracking-tight text-[#DCE2E8]">
                        TR
                      </div>
                      <div className="flex items-center px-3.5 font-mono-num text-xl sm:text-2xl font-extrabold tracking-wider text-[#14100C]">
                        {displayPlayerId || 'MKP------'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyPlayerId()}
                      className="relative inline-flex min-h-[40px] items-center gap-1.5 rounded-[7px] border-[2.5px] border-[#332406] bg-[#A8842E] px-4 font-display text-base font-extrabold uppercase tracking-wide text-[#17110A] shadow-[0_2px_0_#332406] hover:bg-[#B8943B]"
                    >
                      <Rivets color="brass" />
                      {copiedId ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedId ? 'Kopyalandı' : 'Kopyala'}
                    </button>
                  </div>

                  <p className="mt-2 text-[11px] font-medium text-[#2B2218]">
                    {authUser
                      ? 'Bu ID buluta kayıtlıdır; yönetici sana hediye, para, motosiklet veya mesaj gönderebilir.'
                      : 'Yöneticinin bu ID’yi bulup hediye gönderebilmesi için aşağıdan "Google ile Bağla" düğmesine bas.'}
                  </p>
                </div>

                {playerProfile?.status === 'warned' && (
                  <div className="flex items-start gap-2.5 rounded-[9px] border-[2.5px] border-[#5A3F0B] bg-[#A68F50] p-3 text-xs text-[#332406]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#422A03]" />
                    <div>
                      <div className="font-extrabold">Hesap Uyarısı</div>
                      <p className="font-medium">
                        {playerProfile.banReason || 'Yönetici tarafından hesabına uyarı verildi.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="rounded-[9px] border-[2px] border-[#6C5D46] bg-[#AD9E85] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#1A130D]">
                        Google Hesap Bağlantısı
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#2F251A]">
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
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#6B2219] bg-[#8D7F68] px-3 text-xs font-extrabold text-[#4A1510] hover:bg-[#A3957D] disabled:opacity-60"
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
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#0A252C] bg-[#164552] px-3.5 text-xs font-extrabold text-[#DDD3C0] shadow-[0_2px_0_#071D22] hover:bg-[#1C5362] disabled:opacity-60"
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
                      className="min-h-[36px] w-full rounded-[7px] border-[2px] border-[#0A252C] bg-[#8D9EA1] px-3 text-[11px] font-bold text-[#0A252C] hover:bg-[#9AAAB0]"
                    >
                      Yönlendirmeyle Giriş Yap
                    </button>
                  )}

                  {authError && (
                    <div className="rounded-[7px] border-[2px] border-[#6B2219] bg-[#A4817A] px-3 py-2 text-[11px] font-semibold text-[#3A0F0A]">
                      {authError}
                    </div>
                  )}
                </div>

                <div className="rounded-[9px] border-[2px] border-[#6C5D46] bg-[#AD9E85] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[#1A130D]">
                      <Gift className="h-4 w-4 text-[#6B2219]" />
                      <span>Gelen Hediyeler & Mesajlar</span>
                      {unclaimedGifts.length > 0 && (
                        <span className="font-mono-num text-[11px] font-extrabold text-[#6B2219]">
                          · {unclaimedGifts.length}
                        </span>
                      )}
                    </div>
                    {unclaimedGifts.length > 1 && onClaimAllGifts && (
                      <button
                        type="button"
                        disabled={claimingGiftId !== null}
                        onClick={onClaimAllGifts}
                        className="min-h-[32px] rounded-[6px] border-[2px] border-[#332406] bg-[#A8842E] px-2.5 text-[11px] font-extrabold text-[#17110A] hover:bg-[#B8943B] disabled:opacity-60"
                      >
                        Tümünü Al
                      </button>
                    )}
                  </div>

                  {!authUser ? (
                    <p className="text-[11px] font-medium text-[#2F251A]">
                      Gelen hediye ve mesajları görmek için Google hesabını bağla.
                    </p>
                  ) : unclaimedGifts.length === 0 ? (
                    <p className="text-[11px] font-medium text-[#2F251A]">
                      Şu anda alınmayı bekleyen bir hediye veya mesaj yok.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {unclaimedGifts.map((gift) => (
                        <div
                          key={gift.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border-[2px] border-[#72634C] bg-[#94856D] p-2.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-extrabold text-[#17110A]">{gift.title}</span>
                              <span aria-hidden="true" className="text-[#4A3E2D]">·</span>
                              <span className="font-bold text-[#0D3742]">
                                {formatGiftRewardLabel(gift)}
                              </span>
                            </div>
                            {gift.message && (
                              <p className="text-[11px] font-medium text-[#281F15]">
                                {gift.message}
                              </p>
                            )}
                          </div>
                          {onClaimGift && (
                            <button
                              type="button"
                              disabled={claimingGiftId !== null}
                              onClick={() => onClaimGift(gift)}
                              className="min-h-[34px] shrink-0 rounded-[6px] border-[2px] border-[#0A252C] bg-[#164552] px-3 text-xs font-extrabold text-[#DDD3C0] hover:bg-[#1C5362] disabled:opacity-60"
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
                    className="relative flex min-h-[44px] w-full items-center justify-between rounded-[8px] border-[2.5px] border-[#332406] bg-[linear-gradient(180deg,#B28E36_0%,#8D6D1E_100%)] px-4 font-display text-lg font-extrabold tracking-wide text-[#17110A] shadow-[0_3px_0_#332406] hover:bg-[#B8943B]"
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
              <div className="space-y-2">
                {resetNotice && (
                  <div className="flex items-center gap-2 rounded-[8px] border-[2px] border-[#1F3B27] bg-[#9DA898] px-3 py-2 text-xs font-extrabold text-[#0F381B]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{resetNotice}</span>
                  </div>
                )}

                {onOpenUpdateCenter && (
                  <EnamelRow
                    icon={<RefreshCw className="h-5 w-5 stroke-[2.4]" />}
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
                  icon={<Download className="h-5 w-5 stroke-[2.4]" />}
                  label="Uygulamayı yükle"
                  hint="Ana ekrana kısayol ekle"
                  control={<PWAInstallButton />}
                />

                {onManualSave && (
                  <EnamelRow
                    icon={<Save className="h-5 w-5 stroke-[2.4]" />}
                    label="Şimdi Kaydet"
                    hint="İlerlemeni anında yerel diske yaz"
                    control={
                      <EnamelToggleButton
                        tone="teal"
                        label="KAYDET"
                        onClick={onManualSave}
                      />
                    }
                  />
                )}

                {onOpenSupport && (
                  <EnamelRow
                    icon={<LifeBuoy className="h-5 w-5 stroke-[2.4]" />}
                    label="Destek & hata bildir"
                    hint="Sorun bildir veya talepleri gör"
                    control={<EnamelToggleButton label="DESTEK AÇ" onClick={onOpenSupport} />}
                  />
                )}

                <EnamelRow
                  icon={<RotateCcw className="h-5 w-5 stroke-[2.4] text-[#422A03]" />}
                  label="Ayarları varsayılana döndür"
                  hint="Paran ve motorların silinmez"
                  control={
                    <EnamelToggleButton
                      tone="yellow"
                      label="VARSAYILAN"
                      onClick={handleRestoreDefaultSettings}
                    />
                  }
                />

                <EnamelRow
                  icon={<Trash2 className="h-5 w-5 stroke-[2.4] text-[#6B2219]" />}
                  label="Kaydı sıfırla"
                  hint="Tüm ilerlemeyi başlangıca döndürür"
                  control={
                    confirmResetSave ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onResetSave();
                            setConfirmResetSave(false);
                            onClose();
                          }}
                          className="min-h-[38px] rounded-[7px] border-[2.5px] border-[#36100C] bg-[#75251D] px-3.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#DDD3C0] shadow-[0_2px_0_#36100C] hover:bg-[#842B22]"
                        >
                          ONAYLA
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetSave(false)}
                          className="min-h-[38px] rounded-[7px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] px-3 font-display text-sm font-extrabold uppercase tracking-wide text-[#1A130D] hover:bg-[#B8A990]"
                        >
                          İPTAL
                        </button>
                      </div>
                    ) : (
                      <EnamelToggleButton
                        tone="crimson"
                        label="SIFIRLA"
                        onClick={() => setConfirmResetSave(true)}
                      />
                    )
                  }
                />
              </div>
            )}
          </div>

          {/* Bottom 3-Button Enamel Action Bar */}
          <div className="mt-2.5 flex shrink-0 flex-wrap items-center justify-center gap-2 sm:gap-3.5 border-t border-[#72634C]/80 pt-2.5">
            <button
              type="button"
              onClick={onClose}
              className="relative inline-flex min-h-[42px] min-w-[120px] sm:min-w-[152px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#332406] bg-[linear-gradient(180deg,#B28E36_0%,#8D6D1E_100%)] px-4 font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-[#17110A] shadow-[0_3px_0_#332406] transition-transform active:translate-y-[1px] hover:bg-[#B8943B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164552]"
            >
              <Rivets color="brass" />
              <CheckCircle2 className="h-5 w-5 stroke-[2.7]" />
              <span>TAMAM</span>
            </button>

            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="relative inline-flex min-h-[42px] min-w-[114px] sm:min-w-[140px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#6B2219] bg-[#AD9E85] px-4 font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-[#1A130D] shadow-[0_3px_0_#3D120D] transition-transform active:translate-y-[1px] hover:bg-[#B8A990] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164552]"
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
                className="relative inline-flex min-h-[42px] min-w-[128px] sm:min-w-[158px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#0A252C] bg-[linear-gradient(180deg,#1A4D5B_0%,#11343E_100%)] px-4 font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-[#DDD3C0] shadow-[0_3px_0_#071D22] transition-transform active:translate-y-[1px] hover:bg-[linear-gradient(180deg,#205969_0%,#143D48_100%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8842E]"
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
