import React, { useState } from 'react';
import {
  Wrench,
  Warehouse,
  Settings,
  ShoppingBasket,
  RotateCcw,
  Home,
  Volume2,
  VolumeX,
  Download,
  Share,
  Gamepad2,
  Award,
  Flag,
  X,
  Bird,
  Crown,
  Sparkles,
  Music,
} from 'lucide-react';
import { APP_VERSION } from '../game/changelog';
import { HOUSES, MOTORCYCLES, xpForNextLevel } from '../game/config';
import { SaveData } from '../game/types';
import { usePWAInstall } from './PWAInstallBanner';

const MENU_BG_URL = '/src/assets/images/mahalle_gece_menu_1797707108339.jpg';

interface TitleMenuProps {
  saveData: SaveData;
  recoveryNotice: boolean;
  pendingUpdateVersion?: string | null;
  onStartOrContinue: () => void;
  onNewGame: () => void;
  onOpenGarage: (tab: 'bikes' | 'mod') => void;
  onOpenClothes: () => void;
  onOpenHouses: () => void;
  onOpenPetShop: () => void;
  onOpenChangelog: () => void;
  onOpenMissions: () => void;
  onOpenProgression: (tab?: 'daily' | 'profile' | 'themes') => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  menuMusicPlaying?: boolean;
  onToggleMenuMusic?: () => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  saveData,
  recoveryNotice,
  pendingUpdateVersion = null,
  onStartOrContinue,
  onNewGame,
  onOpenGarage,
  onOpenClothes,
  onOpenHouses,
  onOpenPetShop,
  onOpenChangelog,
  onOpenMissions,
  onOpenProgression,
  onOpenSettings,
  onToggleMute,
  menuMusicPlaying = false,
  onToggleMenuMusic,
}) => {
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const hasExistingProgress =
    saveData.totalDistanceKm > 0.05 ||
    saveData.totalMissionsCompleted > 0 ||
    saveData.xp > 0 ||
    saveData.level > 1 ||
    saveData.ownedBikeIds.length > 1 ||
    saveData.ownedHouseIds.length > 0;

  const activeBike =
    MOTORCYCLES.find((b) => b.id === saveData.activeBikeId) ?? MOTORCYCLES[0];

  // Pick a real next milestone from the player's save state
  const nextHouse = HOUSES.find((h) => !saveData.ownedHouseIds.includes(h.id));
  const nextBike = MOTORCYCLES.find((b) => !saveData.ownedBikeIds.includes(b.id));
  const nextXp = xpForNextLevel(saveData.level);

  let goalLabel = `Sonraki Sv: ${Math.max(0, nextXp - saveData.xp)} XP`;
  if (nextHouse) {
    goalLabel = `${nextHouse.name}: ${nextHouse.price.toLocaleString('tr-TR')} ₺`;
  } else if (nextBike) {
    goalLabel = `${nextBike.name}: ${nextBike.price.toLocaleString('tr-TR')} ₺`;
  }

  const handleInstallOrControls = () => {
    if (!isInstalled && isInstallable) {
      void install();
      return;
    }
    if (!isInstalled && isIOS) {
      setShowIOSGuide(true);
      return;
    }
    setShowControlsGuide(true);
  };

  const navTileClass =
    'flex min-h-[46px] sm:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300/18 bg-gradient-to-b from-[#17243c]/90 to-[#0b1322]/94 px-3 py-2 text-slate-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_8px_18px_rgba(2,6,23,0.45)] backdrop-blur-md transition-all duration-150 hover:from-[#1f304f]/94 hover:to-[#101c30]/96 hover:border-amber-300/40 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer';

  const dockItemClass =
    'relative flex min-h-[50px] sm:min-w-[66px] flex-col items-center justify-center gap-1 px-2 py-1.5 text-slate-100 transition-colors duration-150 hover:bg-white/10 active:bg-white/15 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-300 cursor-pointer';

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#070d19] via-[#0c1626] to-[#060b14]">
      {/* Sharp, realistic Turkish neighborhood night scene (no blur) */}
      {!bgFailed && (
        <img
          src={MENU_BG_URL}
          alt="Gece aydınlatmalı Türk mahallesi"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[60%_center] sm:object-[64%_center] select-none"
        />
      )}

      {/* Measured natural dark scrims for crisp legibility while keeping the street scene open */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#050912]/84 via-[#050912]/22 to-[#050912]/38"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#050912]/78 via-transparent to-[#050912]/34"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-7xl flex-col justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-6 safe-top safe-bottom safe-left safe-right">
        {/* MAIN CONTENT: Left Clean Hub + Right Compact Status Card */}
        <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-start">
          {/* LEFT COLUMN: Signboard + Single Primary CTA + Organized Grid */}
          <div className="mx-auto flex w-full max-w-[348px] flex-col gap-2 sm:mx-0 sm:w-[316px] md:w-[336px] lg:w-[348px]">
            {/* Hanging Red-Trimmed Cream Signboard */}
            <div className="relative pt-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-9 right-9 flex justify-between"
              >
                <div className="flex flex-col items-center">
                  <span className="h-1.5 w-1.5 rounded-full border border-amber-200/75 bg-slate-800 shadow-sm" />
                  <span className="h-2 w-[2px] bg-gradient-to-b from-slate-300/90 to-slate-500/80" />
                </div>
                <div className="flex flex-col items-center">
                  <span className="h-1.5 w-1.5 rounded-full border border-amber-200/75 bg-slate-800 shadow-sm" />
                  <span className="h-2 w-[2px] bg-gradient-to-b from-slate-300/90 to-slate-500/80" />
                </div>
              </div>

              <div className="relative rounded-2xl border border-[#7f1d1d] bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#88131d] p-[5px] shadow-[inset_0_1px_0_rgba(255,220,220,0.4),0_14px_30px_rgba(2,6,23,0.68)]">
                <span aria-hidden="true" className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/90" />
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/90" />
                <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/90" />
                <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/90" />

                <div className="rounded-[11px] border border-[#b91c1c]/30 bg-gradient-to-b from-[#fffdf6] via-[#fef9e6] to-[#f8e9b8] px-3 py-2 sm:py-2.5 text-center shadow-[inset_0_1px_4px_rgba(120,53,15,0.16)]">
                  <h1 className="font-display text-[32px] sm:text-[34px] lg:text-[38px] font-extrabold tracking-wide leading-none">
                    <span className="text-slate-900">MAHALLE </span>
                    <span className="text-[#dc2626]">KRALI</span>
                  </h1>
                  <p className="mt-0.5 text-[11px] sm:text-xs font-semibold italic tracking-wide text-[#78350f]">
                    bir mahalle hikâyesi
                  </p>
                </div>
              </div>
            </div>

            {/* Compact mobile-only balance strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-300/18 bg-[#0e1729]/88 px-3 py-2 shadow-lg backdrop-blur-md sm:hidden">
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold tracking-wide text-white leading-none">
                  SEVİYE {saveData.level}
                </div>
                <div className="mt-0.5 truncate text-[11px] font-medium text-amber-300">
                  {goalLabel}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 shadow-inner">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-3.5 rounded-[2px] border border-emerald-700/45 bg-emerald-500"
                />
                <span className="font-mono-num text-sm font-extrabold text-slate-900">
                  {saveData.money.toLocaleString('tr-TR')} ₺
                </span>
              </div>
            </div>

            {recoveryNotice && (
              <p className="rounded-lg border border-amber-400/35 bg-amber-950/90 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 shadow-lg">
                Önceki bozuk kayıt dosyası varsayılanlarla yenilendi.
              </p>
            )}

            {/* SINGLE FOCAL PRIMARY CTA */}
            <button
              type="button"
              onClick={onStartOrContinue}
              className="group relative flex min-h-[54px] sm:min-h-[58px] items-center justify-between rounded-xl border border-yellow-100/85 bg-gradient-to-b from-[#fde047] via-[#facc15] to-[#eab308] px-4 py-2 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_12px_26px_rgba(2,6,23,0.52),0_4px_16px_rgba(234,179,8,0.24)] transition-all duration-150 hover:brightness-105 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 cursor-pointer"
            >
              <svg
                viewBox="0 0 48 48"
                className="h-10 w-10 shrink-0 drop-shadow-[0_2px_3px_rgba(15,23,42,0.25)] transition-transform duration-150 group-hover:scale-105"
                aria-hidden="true"
              >
                <path d="M17 13c1-5 12-6 14 0 1 2 0 4-1 5H18c-1-1-2-3-1-5Z" fill="#1e293b" />
                <rect x="19" y="13" width="10" height="8" rx="4" fill="#f3c6a5" />
                <rect x="19" y="15" width="4.5" height="2.6" rx="1" fill="#0f172a" />
                <rect x="24.5" y="15" width="4.5" height="2.6" rx="1" fill="#0f172a" />
                <line x1="23.5" y1="16" x2="24.5" y2="16" stroke="#0f172a" strokeWidth="1" />
                <path d="M16 22c0-1.5 2-2.5 8-2.5s8 1 8 2.5l1.5 9.5h-19L16 22Z" fill="#dc2626" />
                <line x1="24" y1="20" x2="24" y2="31.5" stroke="#991b1b" strokeWidth="1.2" />
                <rect x="17.5" y="31.5" width="5" height="9" rx="1.5" fill="#1e293b" />
                <rect x="25.5" y="31.5" width="5" height="9" rx="1.5" fill="#1e293b" />
                <rect x="16.5" y="40" width="6.5" height="3" rx="1.5" fill="#f8fafc" />
                <rect x="25" y="40" width="6.5" height="3" rx="1.5" fill="#f8fafc" />
              </svg>

              <span className="flex-1 pr-6 text-center font-display text-[26px] sm:text-[29px] font-extrabold tracking-wide leading-none text-slate-950 whitespace-nowrap">
                {hasExistingProgress ? 'DEVAM ET' : 'OYUNA BAŞLA'}
              </span>
            </button>

            {/* ORGANIZED 2x3 CLEAN NAVIGATION GRID */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenGarage('bikes')}
                className={navTileClass}
              >
                <Warehouse className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  GARAJ
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenGarage('mod')}
                className={navTileClass}
              >
                <Wrench className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MODİFİYE
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMissions}
                className="flex min-h-[46px] sm:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-rose-300/35 bg-gradient-to-b from-[#dc2626]/92 to-[#991b1b]/95 px-3 py-2 text-white shadow-[inset_0_1px_0_rgba(255,220,220,0.3),0_8px_18px_rgba(2,6,23,0.45)] backdrop-blur-md transition-all duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 whitespace-nowrap cursor-pointer"
              >
                <Flag className="h-4 w-4 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  GÖREVLER
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenClothes}
                className={navTileClass}
              >
                <ShoppingBasket className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MAĞAZA
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenProgression('daily')}
                className="flex min-h-[46px] sm:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-300/40 bg-gradient-to-b from-[#1e2d48]/92 to-[#0e172a]/95 px-3 py-2 text-amber-200 shadow-[inset_0_1px_0_rgba(253,224,71,0.18),0_8px_18px_rgba(2,6,23,0.45)] backdrop-blur-md transition-all duration-150 hover:border-amber-300/65 hover:text-amber-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer"
              >
                <Award className="h-4 w-4 text-amber-300 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  ÖDÜLLER
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className={navTileClass}
              >
                <Settings className="h-4 w-4 text-slate-300 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  AYARLAR
                </span>
              </button>
            </div>

            {/* Quiet secondary reset control */}
            <div className="flex items-center justify-between px-1 pt-0.5">
              <button
                type="button"
                onClick={() => setConfirmNewGame(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-200/90 transition-colors hover:bg-slate-950/60 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>YENİ OYUN</span>
              </button>
              <span className="hidden sm:inline max-w-[180px] truncate text-[11px] font-medium text-slate-300/85 drop-shadow-[0_1px_2px_rgba(2,6,23,0.9)]">
                {activeBike.name}
              </span>
            </div>
          </div>

          {/* TOP-RIGHT COMPACT STATUS CARD (Tablet & Desktop) */}
          <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
            <div className="min-w-[208px] rounded-2xl border border-slate-300/20 bg-gradient-to-b from-[#152136]/88 to-[#0a1220]/92 px-4 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_30px_rgba(2,6,23,0.62)] backdrop-blur-md">
              <div className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                SEVİYE {saveData.level}
              </div>

              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-gradient-to-b from-white to-slate-100 px-3 py-1.5 shadow-inner">
                <svg viewBox="0 0 28 18" className="h-4 w-6 shrink-0" aria-hidden="true">
                  <rect x="1" y="2" width="26" height="14" rx="2" fill="#22c55e" stroke="#15803d" strokeWidth="1.2" />
                  <circle cx="14" cy="9" r="3.5" fill="#bbf7d0" />
                  <line x1="4" y1="5" x2="7" y2="5" stroke="#bbf7d0" strokeWidth="1.2" strokeLinecap="round" />
                  <line x1="21" y1="13" x2="24" y2="13" stroke="#bbf7d0" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                <span className="font-mono-num text-base font-extrabold text-slate-900">
                  {saveData.money.toLocaleString('tr-TR')} ₺
                </span>
              </div>

              <div className="mt-2 max-w-[186px] mx-auto truncate text-xs font-bold text-rose-300">
                {goalLabel}
              </div>
              <div className="mt-0.5 max-w-[186px] mx-auto truncate text-[11px] font-medium text-slate-300">
                {saveData.playerName} · {activeBike.name}
              </div>
              {saveData.founderMode && (
                <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                  <Crown className="h-3 w-3" /> KURUCU MODU AKTİF
                </div>
              )}
            </div>

            {pendingUpdateVersion && (
              <button
                type="button"
                onClick={onOpenChangelog}
                className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-[#0d1628]/92 px-3.5 py-2 text-left shadow-xl backdrop-blur-md transition-colors hover:bg-[#16233b] cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-extrabold text-amber-300">
                    Güncelleme Hazır · v{pendingUpdateVersion}
                  </div>
                  <div className="text-[10px] text-slate-300">
                    Detayları gör ve güvenle güncelle
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM BAR: Subtle Version + Music Trigger + Single Unified Responsive Dock */}
        <div className="flex flex-col-reverse items-stretch gap-2 pt-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center justify-center gap-2.5 text-[11px] font-medium text-slate-200/85 drop-shadow-[0_1px_2px_rgba(2,6,23,0.9)] sm:justify-start">
            <span>sürüm {APP_VERSION} · StorexDev</span>
            {onToggleMenuMusic && (
              <button
                type="button"
                data-audio-control="true"
                onClick={onToggleMenuMusic}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap ${
                  menuMusicPlaying
                    ? 'border-amber-300/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                    : 'border-white/15 bg-slate-950/65 text-slate-200 hover:border-amber-300/40 hover:text-white'
                }`}
              >
                <Music className="h-3 w-3 shrink-0" />
                <span>{menuMusicPlaying ? 'Müziği Durdur' : 'Müziği Çal'}</span>
              </button>
            )}
            {saveData.founderMode && (
              <span className="inline-flex items-center gap-1 font-bold text-amber-300 sm:hidden">
                <Crown className="h-3 w-3" /> Kurucu
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Hızlı erişim menüsü"
            className="grid w-full grid-cols-5 divide-x divide-white/10 overflow-hidden rounded-2xl border border-slate-300/20 bg-gradient-to-b from-[#142036]/90 to-[#0a1220]/94 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_rgba(2,6,23,0.58)] backdrop-blur-md sm:flex sm:w-auto"
          >
            <button
              type="button"
              onClick={onOpenHouses}
              className={dockItemClass}
            >
              <Home className="h-4 w-4 sm:h-5 sm:w-5 text-teal-400" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                Evler
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenPetShop}
              className={dockItemClass}
            >
              <Bird className="h-4 w-4 sm:h-5 sm:w-5 text-pink-400" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                Kuşçu
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenChangelog}
              className={dockItemClass}
            >
              {pendingUpdateVersion && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-amber-400"
                />
              )}
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-amber-200 leading-none whitespace-nowrap">
                {pendingUpdateVersion ? 'Güncelle' : 'Yenilik'}
              </span>
            </button>

            <button
              type="button"
              data-audio-control="true"
              onClick={onToggleMute}
              className={dockItemClass}
            >
              {saveData.settings.muted ? (
                <VolumeX className="h-4 w-4 sm:h-5 sm:w-5 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 sm:h-5 sm:w-5 text-slate-100" />
              )}
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                {saveData.settings.muted ? 'Sessiz' : 'Ses'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleInstallOrControls}
              className={dockItemClass}
            >
              {!isInstalled && isInstallable ? (
                <>
                  <Download className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-400" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                    Kur
                  </span>
                </>
              ) : !isInstalled && isIOS ? (
                <>
                  <Share className="h-4 w-4 sm:h-5 sm:w-5 text-sky-400" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                    Ekle
                  </span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                    Kontrol
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* NEW GAME SIGNBOARD CONFIRMATION MODAL */}
      {confirmNewGame && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border-4 border-[#b91c1c] bg-gradient-to-b from-[#fffdf5] to-[#fef3c7] p-5 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-wide text-slate-900">
              YENİ OYUN
            </h2>
            <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-700">
              Mevcut paran, motorların, evlerin ve görev ilerlemen sıfırlanacak. Sıfırdan başlamak istiyor musun?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmNewGame(false);
                  onNewGame();
                }}
                className="min-h-[46px] w-full rounded-xl border border-amber-600/40 bg-gradient-to-b from-[#fde047] to-[#eab308] font-display text-xl font-extrabold tracking-wide text-slate-950 shadow-md hover:brightness-105 active:scale-[0.98] cursor-pointer"
              >
                EVET, YENİDEN BAŞLA
              </button>
              <button
                type="button"
                onClick={() => setConfirmNewGame(false)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white/80 font-display text-base font-bold tracking-wide text-slate-700 hover:bg-white cursor-pointer"
              >
                VAZGEÇ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS PWA ADD TO HOME SCREEN GUIDE */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white">
                iPhone Ana Ekranına Ekle
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
              <li>1. Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokun.</li>
              <li>2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine dokun.</li>
              <li>3. Sağ üstten <strong>Ekle</strong>&apos;ye bas; oyun tam ekran açılır.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full min-h-[42px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Anladım
            </button>
          </div>
        </div>
      )}

      {/* CONTROLS GUIDE MODAL */}
      {showControlsGuide && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-white">
                KONTROLLER
              </h3>
              <button
                type="button"
                onClick={() => setShowControlsGuide(false)}
                aria-label="Kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-xs text-slate-300">
              <div className="flex justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Dokunmatik</span>
                <span className="font-semibold text-white">Sol Yön + Sinyal · Sağ Pedallar</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Kamera Bakışı</span>
                <span className="font-semibold text-white">Ekranda Parmağını Kaydır</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Klavye Sürüş</span>
                <span className="font-semibold text-white">WASD / Ok Tuşları</span>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Kaydırma &amp; Tek Teker</span>
                <span className="font-semibold text-white">Boşluk &amp; Shift</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">İn / Bin &amp; Etkileşim</span>
                <span className="font-semibold text-white">F / E · R (Kurtar)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowControlsGuide(false)}
              className="mt-4 w-full min-h-[42px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Tamam
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
