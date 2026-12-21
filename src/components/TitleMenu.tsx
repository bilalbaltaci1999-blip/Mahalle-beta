import React, { useState } from 'react';
import {
  Activity,
  Award,
  Bike,
  CheckCircle2,
  ChevronRight,
  Crown,
  Flag,
  Home,
  Settings,
  ShoppingBasket,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { HOUSES, MOTORCYCLES, xpForNextLevel } from '../game/config';
import { SaveData } from '../game/types';
import MENU_BG_URL from '../assets/images/mahalle_gece_menu_1797707108339.jpg';

interface TitleMenuProps {
  saveData: SaveData;
  recoveryNotice: boolean;
  errorCount?: number;
  onStartOrContinue: () => void;
  onOpenGarage: () => void;
  onOpenModify: () => void;
  onOpenClothes: () => void;
  onOpenMissions: () => void;
  onOpenProgression: (tab?: 'daily' | 'profile' | 'themes') => void;
  onOpenSettings: () => void;
  onOpenErrorAnalyzer: () => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  saveData,
  recoveryNotice,
  errorCount = 0,
  onStartOrContinue,
  onOpenGarage,
  onOpenModify,
  onOpenClothes,
  onOpenMissions,
  onOpenProgression,
  onOpenSettings,
  onOpenErrorAnalyzer,
}) => {
  const [bgFailed, setBgFailed] = useState(false);

  const hasExistingProgress =
    saveData.totalDistanceKm > 0.05 ||
    saveData.totalMissionsCompleted > 0 ||
    saveData.xp > 0 ||
    saveData.level > 1 ||
    saveData.ownedBikeIds.length > 1 ||
    saveData.ownedHouseIds.length > 0;

  const activeBike =
    MOTORCYCLES.find((b) => b.id === saveData.activeBikeId) ?? MOTORCYCLES[0];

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

  const navTileClass =
    'group flex min-h-[48px] sm:min-h-[52px] items-center gap-2.5 rounded-2xl border border-slate-200/16 bg-gradient-to-b from-[#17253e]/95 to-[#0b1322]/97 px-3 sm:px-3.5 py-2 text-slate-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_10px_22px_rgba(2,6,23,0.52)] transition-all duration-150 hover:from-[#1f3150]/97 hover:to-[#101c31]/98 hover:border-amber-300/48 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer';

  const iconSlotBase =
    'flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border transition-transform duration-150 group-hover:scale-105';

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#070d19] via-[#0c1626] to-[#060b14]">
      {/* Sharp Turkish neighborhood night scene (zero blur for smooth 60 FPS) */}
      {!bgFailed && (
        <img
          src={MENU_BG_URL}
          alt="Gece aydınlatmalı Türk mahallesi"
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setBgFailed(true)}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[60%_center] sm:object-[64%_center] select-none"
        />
      )}

      {/* Measured dark scrims keeping street depth & glow crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#040812]/88 via-[#050912]/28 to-[#040812]/48"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-t from-[#040812]/78 via-transparent to-[#040812]/36"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-7xl items-center justify-center px-4 py-4 sm:px-7 sm:py-5 lg:px-10 safe-top safe-bottom safe-left safe-right">
        <div className="flex w-full flex-col justify-between gap-4 sm:flex-row sm:items-start">
          {/* LEFT COLUMN: Hanging Signboard + Primary CTA + 2x3 Navigation Grid */}
          <div className="mx-auto flex w-full max-w-[390px] flex-col gap-2.5 sm:mx-0 sm:w-[348px] md:w-[372px] lg:w-[396px]">
            {/* Hanging Red-Trimmed Cream Signboard */}
            <div className="relative pt-2.5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-10 right-10 flex justify-between"
              >
                <div className="flex flex-col items-center">
                  <span className="h-2.5 w-2.5 rounded-full border border-amber-200/85 bg-slate-800 shadow-sm" />
                  <span className="h-2.5 w-[2px] bg-gradient-to-b from-amber-100/90 to-slate-500/80" />
                </div>
                <div className="flex flex-col items-center">
                  <span className="h-2.5 w-2.5 rounded-full border border-amber-200/85 bg-slate-800 shadow-sm" />
                  <span className="h-2.5 w-[2px] bg-gradient-to-b from-amber-100/90 to-slate-500/80" />
                </div>
              </div>

              <div className="relative rounded-2xl border border-[#7f1d1d] bg-gradient-to-b from-[#ef4444] via-[#b91c1c] to-[#7f1d1d] p-[5px] shadow-[inset_0_1px_0_rgba(255,225,225,0.5),0_18px_36px_rgba(2,6,23,0.78),0_0_28px_rgba(220,38,38,0.2)]">
                <span aria-hidden="true" className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500 shadow-sm" />
                <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500 shadow-sm" />
                <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500 shadow-sm" />
                <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-gradient-to-b from-amber-100 to-amber-500 shadow-sm" />

                <div className="relative rounded-[11px] border border-[#b45309]/35 bg-gradient-to-b from-[#fffef9] via-[#fef9e6] to-[#f5e1a4] px-3.5 py-3 text-center shadow-[inset_0_1px_6px_rgba(120,53,15,0.18)]">
                  <div className="pointer-events-none absolute inset-[3px] rounded-[8px] border border-[#b91c1c]/18" />
                  <h1 className="font-display text-[30px] sm:text-[32px] lg:text-[36px] font-extrabold tracking-wide leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.9)] whitespace-nowrap">
                    <span className="text-slate-900">MAHALLE </span>
                    <span className="text-[#c81e1e]">SİMÜLATÖR</span>
                  </h1>
                  <div className="mt-1.5 flex items-center justify-center gap-2">
                    <span aria-hidden="true" className="h-[1px] w-8 bg-gradient-to-r from-transparent to-[#92400e]/55" />
                    <p className="text-[11px] sm:text-xs font-semibold italic tracking-wider text-[#78350f]">
                      bir mahalle hikâyesi
                    </p>
                    <span aria-hidden="true" className="h-[1px] w-8 bg-gradient-to-l from-transparent to-[#92400e]/55" />
                  </div>
                </div>
              </div>
            </div>

            {/* Compact mobile-only balance + XP strip */}
            <div className="rounded-xl border border-slate-200/20 bg-gradient-to-b from-[#14223a]/95 to-[#0b1322]/97 px-3 py-2 shadow-lg sm:hidden space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display text-base font-extrabold tracking-wide text-white leading-none">
                    SEVİYE {saveData.level}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-rose-300">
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

            {/* SINGLE PRIMARY CTA */}
            <button
              type="button"
              onClick={onStartOrContinue}
              className="group relative flex min-h-[60px] sm:min-h-[66px] items-center justify-between overflow-hidden rounded-2xl border border-yellow-100/90 bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#eab308] px-4 py-2 text-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_14px_30px_rgba(2,6,23,0.6),0_4px_20px_rgba(234,179,8,0.28)] transition-all duration-150 hover:brightness-105 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-200 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/40 to-transparent"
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
                <span className="font-display text-[26px] sm:text-[30px] font-extrabold tracking-wide leading-none text-slate-950 whitespace-nowrap">
                  {hasExistingProgress ? 'DEVAM ET' : 'OYUNA BAŞLA'}
                </span>
                <span className="mt-1 text-[10px] sm:text-[11px] font-bold tracking-wide text-slate-800/85">
                  {hasExistingProgress ? 'Kaldığın sokaktan devam et' : 'Motoruna atla ve sokağa çık'}
                </span>
              </div>

              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950/12 text-slate-950 transition-transform duration-150 group-hover:translate-x-0.5">
                <ChevronRight className="h-5 w-5" />
              </span>
            </button>

            {/* 2x3 NAVIGATION GRID */}
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={onOpenGarage} className={navTileClass}>
                <span className={`${iconSlotBase} border-amber-400/28 bg-amber-500/14 text-amber-300`}>
                  <Warehouse className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  GARAJ
                </span>
              </button>

              <button type="button" onClick={onOpenModify} className={navTileClass}>
                <span className={`${iconSlotBase} border-orange-400/28 bg-orange-500/14 text-orange-300`}>
                  <Wrench className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  MODİFİYE
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMissions}
                className="group flex min-h-[48px] sm:min-h-[52px] items-center gap-2.5 rounded-2xl border border-rose-300/42 bg-gradient-to-b from-[#dc2626]/95 to-[#991b1b]/97 px-3 sm:px-3.5 py-2 text-white shadow-[inset_0_1px_0_rgba(255,220,220,0.36),0_10px_22px_rgba(2,6,23,0.52)] transition-all duration-150 hover:brightness-110 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 whitespace-nowrap cursor-pointer"
              >
                <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/14 text-white transition-transform duration-150 group-hover:scale-105">
                  <Flag className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  GÖREVLER
                </span>
              </button>

              <button type="button" onClick={onOpenClothes} className={navTileClass}>
                <span className={`${iconSlotBase} border-sky-400/28 bg-sky-500/14 text-sky-300`}>
                  <ShoppingBasket className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  MAĞAZA
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenProgression('daily')}
                className="group flex min-h-[48px] sm:min-h-[52px] items-center gap-2.5 rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#20314e]/96 to-[#0f182c]/98 px-3 sm:px-3.5 py-2 text-amber-100 shadow-[inset_0_1px_0_rgba(253,224,71,0.24),0_10px_22px_rgba(2,6,23,0.52)] transition-all duration-150 hover:border-amber-300/72 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap cursor-pointer"
              >
                <span className={`${iconSlotBase} border-amber-300/38 bg-amber-400/15 text-amber-300`}>
                  <Award className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  ÖDÜLLER
                </span>
              </button>

              <button type="button" onClick={onOpenSettings} className={navTileClass}>
                <span className={`${iconSlotBase} border-slate-300/22 bg-slate-500/16 text-slate-200`}>
                  <Settings className="h-4 w-4" />
                </span>
                <span className="font-display text-lg sm:text-[19px] font-extrabold tracking-wide leading-none">
                  AYARLAR
                </span>
              </button>
            </div>

            {/* Mobile-only compact Error Analyzer button */}
            <button
              type="button"
              onClick={onOpenErrorAnalyzer}
              className="sm:hidden flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl border border-cyan-400/35 bg-gradient-to-r from-[#11243b]/95 to-[#0b1524]/95 px-3.5 py-2 text-left text-cyan-100 shadow-lg active:scale-[0.98] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Activity className="h-4 w-4 text-cyan-300 shrink-0" />
                <span className="text-xs font-extrabold tracking-wide">Otomatik Hata Analizi</span>
              </span>
              {errorCount > 0 ? (
                <span className="rounded-md bg-rose-500 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-white">
                  {errorCount}
                </span>
              ) : (
                <ChevronRight className="h-4 w-4 text-cyan-300/80" />
              )}
            </button>
          </div>

          {/* RIGHT COLUMN: Compact Status Card + Automatic Error Analyzer Button */}
          <div className="hidden sm:flex flex-col items-end gap-2.5 shrink-0 pt-2.5">
            <div className="w-[244px] rounded-2xl border border-slate-200/22 bg-gradient-to-b from-[#16243d]/95 to-[#0a1220]/97 px-4 py-3.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_34px_rgba(2,6,23,0.7)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-[25px] font-extrabold tracking-wide text-white leading-none">
                  SEVİYE {saveData.level}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-amber-300/95">
                  {saveData.xp}/{nextXp} XP
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800/95 ring-1 ring-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200/85 bg-gradient-to-b from-white to-slate-100 px-3 py-2 shadow-inner">
                <svg viewBox="0 0 28 18" className="h-4 w-6 shrink-0" aria-hidden="true">
                  <rect x="1" y="2" width="26" height="14" rx="2" fill="#22c55e" stroke="#15803d" strokeWidth="1.2" />
                  <circle cx="14" cy="9" r="3.5" fill="#bbf7d0" />
                  <line x1="4" y1="5" x2="7" y2="5" stroke="#bbf7d0" strokeWidth="1.2" strokeLinecap="round" />
                  <line x1="21" y1="13" x2="24" y2="13" stroke="#bbf7d0" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                <span className="font-mono-num text-[17px] font-extrabold text-slate-900">
                  {saveData.money.toLocaleString('tr-TR')} ₺
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/10 bg-slate-950/60 py-2 text-[11px]">
                <div className="flex flex-col items-center gap-1 px-1">
                  <Bike className="h-3.5 w-3.5 text-amber-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.ownedBikeIds.length}/{MOTORCYCLES.length}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 px-1">
                  <Home className="h-3.5 w-3.5 text-teal-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.ownedHouseIds.length}/{HOUSES.length}
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 px-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="font-mono-num font-extrabold text-white leading-none">
                    {saveData.totalMissionsCompleted}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 max-w-[210px] mx-auto truncate text-xs font-bold text-rose-300">
                {goalLabel}
              </div>
              <div className="mt-0.5 max-w-[210px] mx-auto truncate text-[11px] font-medium text-slate-300">
                {saveData.playerName} · {activeBike.name}
              </div>
              {saveData.founderMode && (
                <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                  <Crown className="h-3 w-3" /> KURUCU MODU
                </div>
              )}
            </div>

            {/* Automatic Error Analyzer Button (Right Side) */}
            <button
              type="button"
              onClick={onOpenErrorAnalyzer}
              className="group flex w-[244px] items-center justify-between gap-2.5 rounded-2xl border border-cyan-400/38 bg-gradient-to-b from-[#132942]/95 to-[#0b1726]/97 px-3.5 py-2.5 text-left shadow-[inset_0_1px_0_rgba(165,243,252,0.18),0_12px_26px_rgba(2,6,23,0.62)] transition-all duration-150 hover:border-cyan-300/70 hover:from-[#183556]/97 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-300/35 bg-cyan-500/16 text-cyan-300 transition-transform duration-150 group-hover:scale-105">
                <Activity className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-xs font-extrabold tracking-wide text-white truncate">
                  Hata Analizi
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-cyan-200/85 truncate">
                  {errorCount > 0 ? `${errorCount} kayıt incelemeye hazır` : 'Otomatik tara & düzelt'}
                </div>
              </div>
              {errorCount > 0 ? (
                <span className="shrink-0 rounded-md bg-rose-500 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-white">
                  {errorCount}
                </span>
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-cyan-300/80 transition-transform duration-150 group-hover:translate-x-0.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
