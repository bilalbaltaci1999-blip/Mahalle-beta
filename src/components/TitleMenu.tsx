import React, { useState } from 'react';
import {
  Wrench,
  Warehouse,
  Settings,
  ShoppingBasket,
  RotateCcw,
  Home,
  Download,
  Share,
  Gamepad2,
  Award,
  Flag,
  X,
  Bird,
  Crown,
  Sparkles,
  ChevronRight,
  Bike,
  CheckCircle2,
  UserCheck,
  LogIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  signInWithGoogleForSupport,
  signOutSupportAuth,
  subscribeSupportAuth,
} from '../firebase';
import { APP_VERSION, CHANGELOG_RELEASES } from '../game/changelog';
import { HOUSES, MOTORCYCLES, xpForNextLevel } from '../game/config';
import { SaveData } from '../game/types';
import { usePWAInstall } from './PWAInstallBanner';
import MENU_BG_URL from '../assets/images/mahalle_gece_menu_1797707108339.jpg';

interface TitleMenuProps {
  saveData: SaveData;
  recoveryNotice: boolean;
  pendingUpdateVersion?: string | null;
  onStartOrContinue: () => void;
  onNewGame: () => void;
  onOpenGarage: () => void;
  onOpenModify: () => void;
  onOpenClothes: () => void;
  onOpenHouses: () => void;
  onOpenPetShop: () => void;
  onOpenChangelog: () => void;
  onOpenMissions: () => void;
  onOpenProgression: (tab?: 'daily' | 'profile' | 'themes') => void;
  onOpenSettings: () => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  saveData,
  recoveryNotice,
  pendingUpdateVersion = null,
  onStartOrContinue,
  onNewGame,
  onOpenGarage,
  onOpenModify,
  onOpenClothes,
  onOpenHouses,
  onOpenPetShop,
  onOpenChangelog,
  onOpenMissions,
  onOpenProgression,
  onOpenSettings,
}) => {
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  React.useEffect(() => {
    const unsub = subscribeSupportAuth((u) => setGoogleUser(u));
    return unsub;
  }, []);

  const handleGoogleAccountClick = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      if (googleUser) {
        await signOutSupportAuth();
      } else {
        await signInWithGoogleForSupport();
      }
    } catch {
      // Errors are intentionally ignored on the compact menu badge; full details live in Profile tab
    } finally {
      setAuthBusy(false);
    }
  };

  const hasExistingProgress =
    saveData.totalDistanceKm > 0.05 ||
    saveData.totalMissionsCompleted > 0 ||
    saveData.xp > 0 ||
    saveData.level > 1 ||
    saveData.ownedBikeIds.length > 1 ||
    saveData.ownedHouseIds.length > 0;

  const activeBike =
    MOTORCYCLES.find((b) => b.id === saveData.activeBikeId) ?? MOTORCYCLES[0];

  const latestRelease = CHANGELOG_RELEASES[0];

  // Pick a real next milestone from the player's save state
  const nextHouse = HOUSES.find((h) => !saveData.ownedHouseIds.includes(h.id));
  const nextBike = MOTORCYCLES.find((b) => !saveData.ownedBikeIds.includes(b.id));
  const nextXp = xpForNextLevel(saveData.level);
  const xpPct = Math.max(4, Math.min(100, Math.round((saveData.xp / Math.max(1, nextXp)) * 100)));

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
    'group flex min-h-[46px] sm:min-h-[48px] items-center gap-2.5 rounded-xl border border-slate-300/18 bg-gradient-to-b from-[#182640]/95 to-[#0b1322]/97 px-2.5 sm:px-3 py-2 text-slate-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.13),0_8px_20px_rgba(2,6,23,0.48)] transition-all duration-150 hover:from-[#203252]/97 hover:to-[#101c31]/98 hover:border-amber-300/45 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer';

  const iconSlotBase =
    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-transform duration-150 group-hover:scale-105';

  const dockItemClass =
    'group relative flex min-h-[52px] sm:min-w-[68px] flex-col items-center justify-center gap-1 px-2 py-1.5 text-slate-100 transition-colors duration-150 hover:bg-white/10 active:bg-white/15 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-300 cursor-pointer';

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#070d19] via-[#0c1626] to-[#060b14]">
      {/* Sharp, realistic Turkish neighborhood night scene (zero blur for 60 FPS) */}
      {!bgFailed && (
        <img
          src={MENU_BG_URL}
          alt="Gece aydınlatmalı Türk mahallesi"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[60%_center] sm:object-[64%_center] select-none"
        />
      )}

      {/* Measured cinematic dark scrims preserving street depth & glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#040812]/88 via-[#050912]/28 to-[#040812]/42"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#040812]/84 via-transparent to-[#040812]/38"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-7xl flex-col justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-6 safe-top safe-bottom safe-left safe-right">
        {/* MAIN CONTENT: Left Clean Hub + Right Compact Status Card */}
        <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-start">
          {/* LEFT COLUMN: Handcrafted Signboard + Single Primary CTA + Organized Grid + Latest Update Strip */}
          <div className="mx-auto flex w-full max-w-[356px] flex-col gap-2 sm:mx-0 sm:w-[322px] md:w-[340px] lg:w-[356px]">
            {/* Hanging Red-Trimmed Cream Neighborhood Signboard */}
            <div className="relative pt-2.5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-9 right-9 flex justify-between"
              >
                <div className="flex flex-col items-center">
                  <span className="h-2 w-2 rounded-full border border-amber-200/80 bg-slate-800 shadow-sm" />
                  <span className="h-2.5 w-[2px] bg-gradient-to-b from-amber-100/90 to-slate-500/80" />
                </div>
                <div className="flex flex-col items-center">
                  <span className="h-2 w-2 rounded-full border border-amber-200/80 bg-slate-800 shadow-sm" />
                  <span className="h-2.5 w-[2px] bg-gradient-to-b from-amber-100/90 to-slate-500/80" />
                </div>
              </div>

              <div className="relative rounded-2xl border border-[#7f1d1d] bg-gradient-to-b from-[#ef4444] via-[#b91c1c] to-[#7f1d1d] p-[5px] shadow-[inset_0_1px_0_rgba(255,225,225,0.48),0_16px_34px_rgba(2,6,23,0.74),0_0_28px_rgba(220,38,38,0.18)]">
                {/* Brass corner rivets */}
                <span aria-hidden="true" className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/95 shadow-sm" />
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/95 shadow-sm" />
                <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/95 shadow-sm" />
                <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500/95 shadow-sm" />

                <div className="relative rounded-[11px] border border-[#b45309]/35 bg-gradient-to-b from-[#fffef9] via-[#fef9e6] to-[#f6e3aa] px-3.5 py-2.5 text-center shadow-[inset_0_1px_5px_rgba(120,53,15,0.18)]">
                  <div className="pointer-events-none absolute inset-[3px] rounded-[8px] border border-[#b91c1c]/18" />
                  <h1 className="font-display text-[34px] sm:text-[36px] lg:text-[40px] font-extrabold tracking-wide leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                    <span className="text-slate-900">MAHALLE </span>
                    <span className="text-[#c81e1e]">KRALI</span>
                  </h1>
                  <div className="mt-1 flex items-center justify-center gap-2">
                    <span aria-hidden="true" className="h-[1px] w-7 bg-gradient-to-r from-transparent to-[#92400e]/55" />
                    <p className="text-[11px] sm:text-xs font-semibold italic tracking-wider text-[#78350f]">
                      bir mahalle hikâyesi
                    </p>
                    <span aria-hidden="true" className="h-[1px] w-7 bg-gradient-to-l from-transparent to-[#92400e]/55" />
                  </div>
                </div>
              </div>
            </div>

            {/* Compact mobile-only balance + XP strip */}
            <div className="rounded-xl border border-slate-300/20 bg-gradient-to-b from-[#132036]/94 to-[#0b1322]/96 px-3 py-2 shadow-lg sm:hidden space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display text-base font-extrabold tracking-wide text-white leading-none">
                    SEVİYE {saveData.level}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-medium text-amber-300">
                    {goalLabel}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 shadow-inner">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-3.5 rounded-[2px] border border-emerald-700/45 bg-emerald-500"
                  />
                  <span className="font-mono-num text-sm font-extrabold text-slate-900">
                    {saveData.money.toLocaleString('tr-TR')} ₺
                  </span>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300"
                  style={{ width: `${xpPct}%` }}
                />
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
              className="group relative flex min-h-[58px] sm:min-h-[62px] items-center justify-between overflow-hidden rounded-xl border border-yellow-100/90 bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#eab308] px-3.5 sm:px-4 py-2 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_12px_28px_rgba(2,6,23,0.56),0_4px_18px_rgba(234,179,8,0.28)] transition-all duration-150 hover:brightness-105 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 cursor-pointer"
            >
              {/* Subtle top specular band */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/35 to-transparent"
              />

              <svg
                viewBox="0 0 48 48"
                className="relative h-10 w-10 sm:h-11 sm:w-11 shrink-0 drop-shadow-[0_2px_3px_rgba(15,23,42,0.28)] transition-transform duration-150 group-hover:scale-105"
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

              <div className="relative flex flex-1 flex-col items-center leading-none px-1">
                <span className="font-display text-[26px] sm:text-[29px] font-extrabold tracking-wide leading-none text-slate-950 whitespace-nowrap">
                  {hasExistingProgress ? 'DEVAM ET' : 'OYUNA BAŞLA'}
                </span>
                <span className="mt-1 text-[10px] font-bold tracking-wide text-slate-800/85">
                  {hasExistingProgress ? 'Kaldığın sokaktan devam et' : 'Motoruna atla ve sokağa çık'}
                </span>
              </div>

              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950/12 text-slate-950 transition-transform duration-150 group-hover:translate-x-0.5">
                <ChevronRight className="h-5 w-5" />
              </span>
            </button>

            {/* ORGANIZED 2x3 NAVIGATION GRID (same order, elevated icon badges & bevels) */}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={onOpenGarage} className={navTileClass}>
                <span className={`${iconSlotBase} border-amber-400/25 bg-amber-500/12 text-amber-300`}>
                  <Warehouse className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  GARAJ
                </span>
              </button>

              <button type="button" onClick={onOpenModify} className={navTileClass}>
                <span className={`${iconSlotBase} border-orange-400/25 bg-orange-500/12 text-orange-300`}>
                  <Wrench className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MODİFİYE
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMissions}
                className="group flex min-h-[46px] sm:min-h-[48px] items-center gap-2.5 rounded-xl border border-rose-300/40 bg-gradient-to-b from-[#dc2626]/95 to-[#991b1b]/97 px-2.5 sm:px-3 py-2 text-white shadow-[inset_0_1px_0_rgba(255,220,220,0.34),0_8px_20px_rgba(2,6,23,0.48)] transition-all duration-150 hover:brightness-110 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 whitespace-nowrap cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/14 text-white transition-transform duration-150 group-hover:scale-105">
                  <Flag className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  GÖREVLER
                </span>
              </button>

              <button type="button" onClick={onOpenClothes} className={navTileClass}>
                <span className={`${iconSlotBase} border-sky-400/25 bg-sky-500/12 text-sky-300`}>
                  <ShoppingBasket className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  MAĞAZA
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenProgression('daily')}
                className="group flex min-h-[46px] sm:min-h-[48px] items-center gap-2.5 rounded-xl border border-amber-300/42 bg-gradient-to-b from-[#20304d]/96 to-[#0f182c]/98 px-2.5 sm:px-3 py-2 text-amber-100 shadow-[inset_0_1px_0_rgba(253,224,71,0.22),0_8px_20px_rgba(2,6,23,0.48)] transition-all duration-150 hover:border-amber-300/70 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer"
              >
                <span className={`${iconSlotBase} border-amber-300/35 bg-amber-400/15 text-amber-300`}>
                  <Award className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  ÖDÜLLER
                </span>
              </button>

              <button type="button" onClick={onOpenSettings} className={navTileClass}>
                <span className={`${iconSlotBase} border-slate-300/20 bg-slate-500/14 text-slate-200`}>
                  <Settings className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold tracking-wide leading-none">
                  AYARLAR
                </span>
              </button>
            </div>

            {/* Quiet secondary reset control + active bike label */}
            <div className="flex items-center justify-between px-1 pt-0.5">
              <button
                type="button"
                onClick={() => setConfirmNewGame(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-200/90 transition-colors hover:bg-slate-950/65 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>YENİ OYUN</span>
              </button>
              <span className="hidden sm:inline-flex items-center gap-1 max-w-[190px] truncate text-[11px] font-medium text-slate-200/85 drop-shadow-[0_1px_2px_rgba(2,6,23,0.95)]">
                <Bike className="h-3.5 w-3.5 text-amber-300/90 shrink-0" />
                <span className="truncate">{activeBike.name}</span>
              </span>
            </div>

            {/* Tappable Latest Release Showcase Card (directly from changelog.ts) */}
            {latestRelease && (
              <button
                type="button"
                onClick={onOpenChangelog}
                className="group flex items-center gap-2.5 rounded-xl border border-amber-300/28 bg-gradient-to-r from-[#142038]/92 to-[#0b1322]/94 px-3 py-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_22px_rgba(2,6,23,0.48)] transition-all duration-150 hover:border-amber-300/55 hover:from-[#1a2946]/95 cursor-pointer"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-300/30 bg-amber-500/15 text-amber-300">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    <span>Yenilikler</span>
                    <span className="font-mono-num text-amber-200/90">v{latestRelease.version}</span>
                  </div>
                  <div className="truncate text-[11px] font-semibold text-slate-100">
                    {latestRelease.title}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-amber-300" />
              </button>
            )}
          </div>

          {/* TOP-RIGHT COMPACT STATUS CARD (Tablet & Desktop) */}
          <div className="hidden sm:flex flex-col items-end gap-2 shrink-0">
            <div className="min-w-[222px] rounded-2xl border border-slate-300/22 bg-gradient-to-b from-[#15223a]/94 to-[#0a1220]/96 px-4 py-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_32px_rgba(2,6,23,0.66)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                  SEVİYE {saveData.level}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-amber-300/95">
                  {saveData.xp}/{nextXp} XP
                </span>
              </div>

              {/* Sleek XP Progress Bar */}
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/95 ring-1 ring-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-slate-200/85 bg-gradient-to-b from-white to-slate-100 px-3 py-1.5 shadow-inner">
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

              {/* Compact Garage / House / Mission Counters */}
              <div className="mt-2.5 grid grid-cols-3 divide-x divide-white/10 rounded-lg border border-white/10 bg-slate-950/55 py-1.5 text-[10px]">
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <Bike className="h-3.5 w-3.5 text-amber-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.ownedBikeIds.length}/{MOTORCYCLES.length}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <Home className="h-3.5 w-3.5 text-teal-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.ownedHouseIds.length}/{HOUSES.length}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.totalMissionsCompleted}
                  </span>
                </div>
              </div>

              <div className="mt-2 max-w-[194px] mx-auto truncate text-xs font-bold text-rose-300">
                {goalLabel}
              </div>
              <div className="mt-0.5 max-w-[194px] mx-auto truncate text-[11px] font-medium text-slate-300">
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
                className="flex items-center gap-2 rounded-xl border border-amber-400/55 bg-[#0d1628]/96 px-3.5 py-2 text-left shadow-xl transition-colors hover:bg-[#16233b] cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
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

        {/* BOTTOM BAR: Version, Real Google Sign-In Chip & Clean 4-Item Dock (No Mute Button) */}
        <div className="flex flex-col-reverse items-stretch gap-2 pt-1 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-200/90 drop-shadow-[0_1px_2px_rgba(2,6,23,0.95)] sm:justify-start">
            <span className="font-mono-num font-bold text-amber-300/95">v{APP_VERSION}</span>
            <span className="text-slate-400">·</span>
            <span>StorexDev</span>
            <button
              type="button"
              onClick={() => void handleGoogleAccountClick()}
              disabled={authBusy}
              title={
                googleUser
                  ? `Google Hesabı: ${googleUser.email ?? googleUser.displayName ?? ''} (Çıkış için dokun)`
                  : 'Google Hesabıyla Giriş Yap'
              }
              className={`ml-1 inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                googleUser
                  ? 'border-emerald-400/45 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/80'
                  : 'border-white/20 bg-slate-950/75 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {googleUser ? (
                <>
                  <UserCheck className="h-3 w-3 text-emerald-300" />
                  <span className="max-w-[110px] truncate">
                    {googleUser.displayName?.split(' ')[0] || 'Bağlı'}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="h-3 w-3 text-amber-300" />
                  <span>{authBusy ? 'Bağlanıyor...' : 'Google Giriş'}</span>
                </>
              )}
            </button>
            {saveData.founderMode && (
              <span className="inline-flex items-center gap-1 font-bold text-amber-300 sm:hidden">
                <Crown className="h-3 w-3" /> Kurucu
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Hızlı erişim menüsü"
            className="grid w-full grid-cols-4 divide-x divide-white/10 overflow-hidden rounded-2xl border border-slate-300/22 bg-gradient-to-b from-[#152238]/95 to-[#0a1220]/97 shadow-[inset_0_1px_0_rgba(255,255,255,0.13),0_12px_26px_rgba(2,6,23,0.62)] sm:flex sm:w-auto"
          >
            <button type="button" onClick={onOpenHouses} className={dockItemClass}>
              <Home className="h-4 w-4 sm:h-5 sm:w-5 text-teal-400 transition-transform duration-150 group-hover:scale-110" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                Evler
              </span>
            </button>

            <button type="button" onClick={onOpenPetShop} className={dockItemClass}>
              <Bird className="h-4 w-4 sm:h-5 sm:w-5 text-pink-400 transition-transform duration-150 group-hover:scale-110" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                Kuşçu
              </span>
            </button>

            <button type="button" onClick={onOpenChangelog} className={dockItemClass}>
              {pendingUpdateVersion && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-amber-400 animate-pulse"
                />
              )}
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-amber-300 transition-transform duration-150 group-hover:scale-110" />
              <span className="text-[10px] sm:text-[11px] font-semibold text-amber-200 leading-none whitespace-nowrap">
                {pendingUpdateVersion ? 'Güncelle' : 'Yenilik'}
              </span>
            </button>

            <button type="button" onClick={handleInstallOrControls} className={dockItemClass}>
              {!isInstalled && isInstallable ? (
                <>
                  <Download className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-400 transition-transform duration-150 group-hover:scale-110" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                    Kur
                  </span>
                </>
              ) : !isInstalled && isIOS ? (
                <>
                  <Share className="h-4 w-4 sm:h-5 sm:w-5 text-sky-400 transition-transform duration-150 group-hover:scale-110" />
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-100 leading-none whitespace-nowrap">
                    Ekle
                  </span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 transition-transform duration-150 group-hover:scale-110" />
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/84 p-4">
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/86 p-4">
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

      {/* CONTROLS GUIDE MODAL (updated with all current actions) */}
      {showControlsGuide && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/86 p-4">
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
              <div className="flex justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Dokunmatik</span>
                <span className="font-semibold text-white text-right">Sol Yön · Yat · Hız Sabitle · Pedallar</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Kamera Bakışı</span>
                <span className="font-semibold text-white text-right">Ekranda Kaydır · P Fotoğraf</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Klavye Sürüş</span>
                <span className="font-semibold text-white text-right">WASD · G Ara Gaz · B Lastik Yak</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Sürüş Modları</span>
                <span className="font-semibold text-white text-right">X Yatış · K Sabitle · L Uzun Far · Shift Turbo</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="text-slate-400">Yaya &amp; Etkileşim</span>
                <span className="font-semibold text-white text-right">F Bin/İn · E Etkileşim · T Sigara</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Harita &amp; Kurtar</span>
                <span className="font-semibold text-white text-right">M Harita · C Kamera · R Kurtar</span>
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
