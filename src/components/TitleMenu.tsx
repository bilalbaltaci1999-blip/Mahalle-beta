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
} from 'lucide-react';
import { APP_VERSION } from '../game/changelog';
import { HOUSES, MOTORCYCLES, xpForNextLevel } from '../game/config';
import { SaveData } from '../game/types';
import { usePWAInstall } from './PWAInstallBanner';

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
}) => {
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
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

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-slate-950/35 backdrop-blur-[5px]">
      {/* Subtle directional vignette for legibility without hiding the 3D neighborhood */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-slate-950/75 via-slate-950/20 to-slate-950/60"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-7xl flex-col justify-between gap-4 px-4 py-3 sm:px-7 sm:py-5 safe-top safe-bottom safe-left safe-right">
        {/* MAIN CONTENT AREA: Left Menu Stack + Right Status Card */}
        <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-start">
          {/* LEFT COLUMN: Hanging Signboard + Stacked Action Buttons */}
          <div className="mx-auto flex w-full max-w-[340px] flex-col gap-2 sm:mx-0 sm:max-w-[356px]">
            {/* Hanging Red-Trimmed Cream Signboard */}
            <div className="relative pt-2.5">
              {/* Two metallic hanging chains */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-9 right-9 flex justify-between"
              >
                <div className="flex flex-col items-center">
                  <span className="h-1.5 w-1.5 rounded-full border border-amber-200/60 bg-slate-800" />
                  <span className="h-2 w-0.5 bg-slate-400/80" />
                </div>
                <div className="flex flex-col items-center">
                  <span className="h-1.5 w-1.5 rounded-full border border-amber-200/60 bg-slate-800" />
                  <span className="h-2 w-0.5 bg-slate-400/80" />
                </div>
              </div>

              <div className="relative rounded-xl border border-[#7f1d1d] bg-gradient-to-b from-[#dc2626] via-[#b91c1c] to-[#991b1b] p-1.5 shadow-[0_12px_28px_rgba(0,0,0,0.55)]">
                {/* Corner metal rivets */}
                <span aria-hidden="true" className="absolute top-1 left-1 h-1.5 w-1.5 rounded-full bg-amber-200/75" />
                <span aria-hidden="true" className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-200/75" />
                <span aria-hidden="true" className="absolute bottom-1 left-1 h-1.5 w-1.5 rounded-full bg-amber-200/75" />
                <span aria-hidden="true" className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-200/75" />

                <div className="rounded-lg border border-[#b91c1c]/35 bg-gradient-to-b from-[#fffdf5] to-[#fef3c7] px-3 py-2 text-center shadow-inner">
                  <h1 className="font-display text-3xl sm:text-[34px] font-extrabold tracking-wide leading-none">
                    <span className="text-slate-900">MAHALLE </span>
                    <span className="text-[#dc2626]">KRALİ</span>
                  </h1>
                  <p className="mt-0.5 text-[11px] sm:text-xs font-medium italic tracking-wide text-[#78350f]">
                    bir mahalle hikâyesi
                  </p>
                </div>
              </div>
            </div>

            {/* Compact mobile-only status summary right under sign on narrow portrait phones */}
            <div className="flex items-center justify-between rounded-xl border border-white/12 bg-slate-900/90 px-3 py-2 sm:hidden">
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold tracking-wide text-white leading-tight">
                  SEVİYE {saveData.level}
                </div>
                <div className="truncate text-[11px] font-medium text-amber-300">{goalLabel}</div>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 shadow-inner shrink-0">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-4 rounded-[2px] border border-emerald-700/40 bg-emerald-500"
                />
                <span className="font-mono-num text-sm font-extrabold text-slate-900">
                  {saveData.money.toLocaleString('tr-TR')} ₺
                </span>
              </div>
            </div>

            {recoveryNotice && (
              <p className="rounded-lg bg-amber-950/85 px-2.5 py-1 text-[11px] text-amber-200 border border-amber-400/30">
                Önceki bozuk kayıt dosyası varsayılanlarla yenilendi.
              </p>
            )}

            {/* PRIMARY CTA: DEVAM ET / OYUNA BAŞLA (Bright Yellow) */}
            <button
              type="button"
              onClick={onStartOrContinue}
              className="group relative flex min-h-[54px] items-center justify-between rounded-xl border border-yellow-200/70 bg-gradient-to-b from-[#fde047] via-[#facc15] to-[#eab308] px-4 py-2 text-slate-950 shadow-[0_8px_22px_rgba(234,179,8,0.28)] transition-transform hover:brightness-105 active:scale-[0.985]"
            >
              {/* Crisp Stylized Neighborhood Rider SVG */}
              <svg
                viewBox="0 0 48 48"
                className="h-10 w-10 shrink-0 drop-shadow-sm transition-transform group-hover:scale-105"
                aria-hidden="true"
              >
                {/* Hair */}
                <path d="M17 13c1-5 12-6 14 0 1 2 0 4-1 5H18c-1-1-2-3-1-5Z" fill="#1e293b" />
                {/* Face */}
                <rect x="19" y="13" width="10" height="8" rx="4" fill="#f3c6a5" />
                {/* Sunglasses */}
                <rect x="19" y="15" width="4.5" height="2.6" rx="1" fill="#0f172a" />
                <rect x="24.5" y="15" width="4.5" height="2.6" rx="1" fill="#0f172a" />
                <line x1="23.5" y1="16" x2="24.5" y2="16" stroke="#0f172a" strokeWidth="1" />
                {/* Red Jacket */}
                <path d="M16 22c0-1.5 2-2.5 8-2.5s8 1 8 2.5l1.5 9.5h-19L16 22Z" fill="#dc2626" />
                <line x1="24" y1="20" x2="24" y2="31.5" stroke="#991b1b" strokeWidth="1.2" />
                {/* Pants & Shoes */}
                <rect x="17.5" y="31.5" width="5" height="9" rx="1.5" fill="#1e293b" />
                <rect x="25.5" y="31.5" width="5" height="9" rx="1.5" fill="#1e293b" />
                <rect x="16.5" y="40" width="6.5" height="3" rx="1.5" fill="#f8fafc" />
                <rect x="25" y="40" width="6.5" height="3" rx="1.5" fill="#f8fafc" />
              </svg>

              <span className="flex-1 text-center font-display text-2xl sm:text-[27px] font-extrabold tracking-wide leading-none pr-4">
                {hasExistingProgress ? 'DEVAM ET' : 'OYUNA BAŞLA'}
              </span>
            </button>

            {/* ROW 2: MAĞAZA + GÖREVLER (Dark Charcoal + Red Action Card) */}
            <div className="flex min-h-[46px] items-stretch gap-1.5 rounded-xl border border-white/12 bg-slate-900/92 p-1.5 shadow-lg">
              <button
                type="button"
                onClick={onOpenClothes}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-white hover:bg-slate-800/80 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <ShoppingBasket className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MAĞAZA
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMissions}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-300/35 bg-gradient-to-b from-[#ef4444] to-[#dc2626] px-3 py-1.5 text-white shadow-sm hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Flag className="h-3.5 w-3.5 shrink-0" />
                <span className="font-display text-sm font-extrabold tracking-wide leading-none">
                  GÖREVLER
                </span>
              </button>
            </div>

            {/* ROW 3: YENİ OYUN (Clean Crisp White Full Button) */}
            <button
              type="button"
              onClick={() => setConfirmNewGame(true)}
              className="flex min-h-[46px] items-center justify-between rounded-xl border border-white/80 bg-gradient-to-b from-white to-slate-100 px-4 py-2 text-slate-900 shadow-lg hover:brightness-98 active:scale-[0.985] transition-all"
            >
              <RotateCcw className="h-4 w-4 text-slate-700 shrink-0" />
              <span className="flex-1 text-center font-display text-lg font-extrabold tracking-wide leading-none pr-4">
                YENİ OYUN
              </span>
            </button>

            {/* ROW 4: MODİFİYE + GARAJ (Equal Dark Split) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenGarage('mod')}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-slate-900/92 px-3 py-2 text-white shadow-lg hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Wrench className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MODİFİYE
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenGarage('bikes')}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-slate-900/92 px-3 py-2 text-white shadow-lg hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Warehouse className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  GARAJ
                </span>
              </button>
            </div>

            {/* ROW 5: AYARLAR (Dark) + ÖDÜLLER (Bright Yellow) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/12 bg-slate-900/92 px-3 py-2 text-white shadow-lg hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Settings className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  AYARLAR
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenProgression('daily')}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-yellow-200/70 bg-gradient-to-b from-[#fde047] via-[#facc15] to-[#eab308] px-3 py-2 text-slate-950 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Award className="h-4 w-4 text-slate-900 shrink-0" />
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  ÖDÜLLER
                </span>
              </button>
            </div>
          </div>

          {/* TOP-RIGHT STATUS CARD (Tablet / Landscape / Desktop) */}
          <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
            <div className="min-w-[196px] rounded-xl border border-white/12 bg-slate-900/90 px-4 py-3 text-center shadow-2xl backdrop-blur-md">
              <div className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                SEVİYE {saveData.level}
              </div>

              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-1.5 shadow-inner">
                {/* Crisp Banknote SVG */}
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

              <div className="mt-2 text-xs font-bold text-rose-400 truncate max-w-[180px] mx-auto">
                {goalLabel}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-slate-400 truncate max-w-[180px] mx-auto">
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
                className="flex items-center gap-2 rounded-xl border border-amber-400/55 bg-slate-900/95 px-3.5 py-2 text-left shadow-xl hover:bg-slate-800 transition-colors"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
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

        {/* BOTTOM ROW: Subtle Version Left + Compact Action Tiles Right */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300/80">
            <span>sürüm {APP_VERSION} · StorexDev</span>
            {saveData.founderMode && (
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <Crown className="h-3 w-3" /> Kurucu
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenHouses}
              className="flex h-[58px] w-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-white/12 bg-slate-900/90 text-white shadow-lg hover:bg-slate-800 active:scale-95 transition-all"
            >
              <Home className="h-5 w-5 text-teal-400" />
              <span className="text-[11px] font-semibold text-slate-200 leading-none">Evler</span>
            </button>

            <button
              type="button"
              onClick={onOpenPetShop}
              className="flex h-[58px] w-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-white/12 bg-slate-900/90 text-white shadow-lg hover:bg-slate-800 active:scale-95 transition-all"
            >
              <Bird className="h-5 w-5 text-pink-400" />
              <span className="text-[11px] font-semibold text-slate-200 leading-none">Kuşçu</span>
            </button>

            <button
              type="button"
              onClick={onOpenChangelog}
              className={`relative flex h-[58px] w-[64px] flex-col items-center justify-center gap-1 rounded-xl border bg-slate-900/90 text-white shadow-lg hover:bg-slate-800 active:scale-95 transition-all ${
                pendingUpdateVersion ? 'border-amber-400/70' : 'border-amber-400/25'
              }`}
            >
              {pendingUpdateVersion && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400 animate-pulse"
                />
              )}
              <Sparkles className="h-5 w-5 text-amber-300" />
              <span className="text-[11px] font-semibold text-amber-200 leading-none">
                {pendingUpdateVersion ? 'Güncelle' : 'Yenilik'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-[58px] w-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-white/12 bg-slate-900/90 text-white shadow-lg hover:bg-slate-800 active:scale-95 transition-all"
            >
              {saveData.settings.muted ? (
                <VolumeX className="h-5 w-5 text-rose-400" />
              ) : (
                <Volume2 className="h-5 w-5 text-slate-100" />
              )}
              <span className="text-[11px] font-semibold text-slate-200 leading-none">
                {saveData.settings.muted ? 'Sessiz' : 'Ses'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleInstallOrControls}
              className="flex h-[58px] w-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-white/12 bg-slate-900/90 text-white shadow-lg hover:bg-slate-800 active:scale-95 transition-all"
            >
              {!isInstalled && isInstallable ? (
                <>
                  <Download className="h-5 w-5 text-emerald-400" />
                  <span className="text-[11px] font-semibold text-slate-200 leading-none">Kur</span>
                </>
              ) : !isInstalled && isIOS ? (
                <>
                  <Share className="h-5 w-5 text-sky-400" />
                  <span className="text-[11px] font-semibold text-slate-200 leading-none">Ekle</span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-5 w-5 text-amber-400" />
                  <span className="text-[11px] font-semibold text-slate-200 leading-none">Kontrol</span>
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
                className="min-h-[46px] w-full rounded-xl border border-amber-600/40 bg-gradient-to-b from-[#fde047] to-[#eab308] font-display text-xl font-extrabold tracking-wide text-slate-950 shadow-md hover:brightness-105 active:scale-[0.98]"
              >
                EVET, YENİDEN BAŞLA
              </button>
              <button
                type="button"
                onClick={() => setConfirmNewGame(false)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white/80 font-display text-base font-bold tracking-wide text-slate-700 hover:bg-white"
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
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
              className="mt-4 w-full min-h-[42px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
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
                <span className="text-slate-400">Drift & Tek Teker</span>
                <span className="font-semibold text-white">Space & Shift</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">İn / Bin & Etkileşim</span>
                <span className="font-semibold text-white">F / E · R (Kurtar)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowControlsGuide(false)}
              className="mt-4 w-full min-h-[42px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              Tamam
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
