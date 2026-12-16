import React from 'react';
import {
  Pause,
  Wrench,
  Briefcase,
  Shirt,
  Home,
  Fuel,
  ShieldAlert,
  MapPin,
  Award,
  Zap,
} from 'lucide-react';
import { DISCOVERY_ZONES, WORLD_HALF_SIZE } from '../game/config';
import { GameScreen, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onOpenMenu: (screen: GameScreen) => void;
  onCancelMission: () => void;
  onAcceptDynamicEvent: (missionId: string) => void;
}

const MAP_SIZE = 92;
function toMapCoord(val: number): number {
  const norm = (val + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2);
  return Math.max(4, Math.min(MAP_SIZE - 4, norm * MAP_SIZE));
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onOpenMenu,
  onCancelMission,
  onAcceptDynamicEvent,
}) => {
  const px = toMapCoord(hud.playerPos.x);
  const pz = toMapCoord(hud.playerPos.z);
  const rotDeg = (-hud.playerPos.rotY * 180) / Math.PI;
  const bx = toMapCoord(hud.bikePos.x);
  const bz = toMapCoord(hud.bikePos.z);
  const tx = hud.activeMission?.targetPos ? toMapCoord(hud.activeMission.targetPos.x) : null;
  const tz = hud.activeMission?.targetPos ? toMapCoord(hud.activeMission.targetPos.z) : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-3 px-4 pt-3 safe-top safe-left safe-right">
        {/* Top-Left: Economy + Level + Mini-Radar + Mission */}
        <div className="flex flex-col gap-2 max-w-[64vw] sm:max-w-sm">
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-white/10 bg-slate-950/88 px-3.5 py-2 text-xs sm:text-sm">
            <span className="font-mono-num font-bold text-emerald-400 text-sm sm:text-base">
              {hud.money.toLocaleString('tr-TR')} ₺
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-num font-semibold text-amber-400">
              Sv.{hud.level}
            </span>
            <span className="hidden sm:inline font-mono-num text-[11px] text-slate-400">
              ({hud.xp}/{hud.nextLevelXp})
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-num text-xs text-slate-300">{hud.timeLabel}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs text-sky-300">{hud.weatherLabel}</span>
            {hud.wantedStars > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {'★'.repeat(hud.wantedStars)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-start gap-2">
            {/* Compact Mini-Map Radar */}
            <div
              className="pointer-events-auto shrink-0 rounded-xl border border-white/12 bg-slate-950/88 p-1 shadow-lg"
              aria-label="Mahalle Mini Harita"
            >
              <svg width={MAP_SIZE} height={MAP_SIZE} viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}>
                <rect width={MAP_SIZE} height={MAP_SIZE} rx="8" fill="#0f172a" />
                {/* Southern Coastal Sea Strip */}
                <rect x={0} y={toMapCoord(148)} width={MAP_SIZE} height={MAP_SIZE - toMapCoord(148)} fill="#0c4a6e" opacity="0.65" />
                {/* Outer Boulevard Ring & Eastern Dirt Road */}
                <line x1={toMapCoord(-130)} y1={toMapCoord(-112)} x2={toMapCoord(130)} y2={toMapCoord(-112)} stroke="#334155" strokeWidth="2.5" />
                <line x1={toMapCoord(-134)} y1={toMapCoord(126)} x2={toMapCoord(134)} y2={toMapCoord(126)} stroke="#475569" strokeWidth="3" />
                <line x1={toMapCoord(-112)} y1={toMapCoord(-118)} x2={toMapCoord(-112)} y2={toMapCoord(132)} stroke="#334155" strokeWidth="2.5" />
                <line x1={toMapCoord(112)} y1={toMapCoord(-118)} x2={toMapCoord(112)} y2={toMapCoord(132)} stroke="#334155" strokeWidth="2.5" />
                <polyline
                  points={`${toMapCoord(112)},${toMapCoord(-68)} ${toMapCoord(166)},${toMapCoord(-68)} ${toMapCoord(166)},${toMapCoord(44)} ${toMapCoord(112)},${toMapCoord(44)}`}
                  fill="none"
                  stroke="#785834"
                  strokeWidth="2"
                />
                {/* Main cross roads & inner ring roads */}
                <line x1={toMapCoord(-160)} y1={toMapCoord(0)} x2={toMapCoord(166)} y2={toMapCoord(0)} stroke="#475569" strokeWidth="3" />
                <line x1={toMapCoord(0)} y1={toMapCoord(-120)} x2={toMapCoord(0)} y2={toMapCoord(132)} stroke="#475569" strokeWidth="3" />
                <line x1={toMapCoord(-48)} y1={toMapCoord(-48)} x2={toMapCoord(48)} y2={toMapCoord(-48)} stroke="#1e293b" strokeWidth="2" />
                <line x1={toMapCoord(-48)} y1={toMapCoord(48)} x2={toMapCoord(48)} y2={toMapCoord(48)} stroke="#1e293b" strokeWidth="2" />
                <line x1={toMapCoord(-48)} y1={toMapCoord(-48)} x2={toMapCoord(-48)} y2={toMapCoord(48)} stroke="#1e293b" strokeWidth="2" />
                <line x1={toMapCoord(48)} y1={toMapCoord(-48)} x2={toMapCoord(48)} y2={toMapCoord(48)} stroke="#1e293b" strokeWidth="2" />

                {/* Discovery zones */}
                {DISCOVERY_ZONES.map((z) => {
                  const found = hud.discoveredZoneIds.includes(z.id);
                  return (
                    <circle
                      key={z.id}
                      cx={toMapCoord(z.x)}
                      cy={toMapCoord(z.z)}
                      r={found ? 1.8 : 2.3}
                      fill={found ? '#14b8a6' : '#f59e0b'}
                      opacity={found ? 0.45 : 0.85}
                    />
                  );
                })}

                {/* Parked bike marker when on foot */}
                {!hud.onBike && (
                  <rect
                    x={bx - 2.5}
                    y={bz - 2.5}
                    width={5}
                    height={5}
                    rx={1}
                    fill="#38bdf8"
                    stroke="#0f172a"
                    strokeWidth="0.8"
                  />
                )}

                {/* Active mission target marker */}
                {tx !== null && tz !== null && (
                  <g>
                    <circle cx={tx} cy={tz} r={5} fill="none" stroke="#10b981" strokeWidth="1.5" />
                    <circle cx={tx} cy={tz} r={2.3} fill="#34d399" />
                  </g>
                )}

                {/* Player directional arrow */}
                <g transform={`translate(${px}, ${pz}) rotate(${rotDeg})`}>
                  <polygon points="0,5 -3.6,-3.5 0,-1.5 3.6,-3.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.7" />
                </g>
              </svg>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              {hud.activeMission && (
                <div className="pointer-events-auto rounded-xl border border-emerald-500/35 bg-slate-950/90 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-400 truncate">
                      {hud.activeMission.title}
                    </span>
                    <button
                      type="button"
                      onClick={onCancelMission}
                      className="text-[11px] text-slate-400 hover:text-rose-400 shrink-0"
                    >
                      İptal
                    </button>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-slate-200">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{hud.activeMission.objectiveText}</span>
                    {hud.activeMission.distanceToTargetM > 0 && (
                      <span className="font-mono-num text-slate-400 shrink-0">
                        · {hud.activeMission.distanceToTargetM}m
                      </span>
                    )}
                    {hud.activeMission.timeRemainingSec !== null && (
                      <span
                        className={`font-mono-num font-semibold shrink-0 ${
                          hud.activeMission.timeRemainingSec <= 15
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }`}
                      >
                        · {hud.activeMission.timeRemainingSec}s
                      </span>
                    )}
                  </div>
                </div>
              )}

              {!hud.activeMission && hud.dynamicEvent && (
                <div className="pointer-events-auto rounded-xl border border-amber-400/40 bg-slate-950/92 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                      <Zap className="h-3.5 w-3.5 shrink-0" />
                      {hud.dynamicEvent.title}
                    </span>
                    <span className="font-mono-num text-slate-400 shrink-0">
                      {hud.dynamicEvent.expiresInSec}s
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono-num font-bold text-emerald-400">
                      +{hud.dynamicEvent.rewardMoney} ₺
                    </span>
                    <button
                      type="button"
                      onClick={() => onAcceptDynamicEvent(hud.dynamicEvent!.missionId)}
                      className="rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                    >
                      Kabul Et
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Top-Right: Quick Menu Strip + Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenMenu('progression')}
            title="Ödüller & Profil"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Award className="h-4 w-4 text-amber-400" />
            <span className="hidden lg:inline">Ödüller</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('missions')}
            title="Görevler"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Briefcase className="h-4 w-4 text-emerald-400" />
            <span className="hidden md:inline">Görevler</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('garage')}
            title="Garaj & Modifiye"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Wrench className="h-4 w-4 text-amber-400" />
            <span className="hidden md:inline">Garaj</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('clothes')}
            title="Kıyafet"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Shirt className="h-4 w-4 text-sky-400" />
            <span className="hidden lg:inline">Kıyafet</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('houses')}
            title="Evler"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Home className="h-4 w-4 text-teal-400" />
            <span className="hidden lg:inline">Evler</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('paused')}
            aria-label="Duraklat"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-950/88 text-slate-100 hover:bg-slate-900"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Toast Notification (Top-Center, non-blocking) */}
      {hud.notification && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-30">
          <div
            className={`rounded-xl border px-4 py-2 text-xs sm:text-sm font-medium shadow-xl whitespace-nowrap ${
              hud.notification.tone === 'success'
                ? 'border-emerald-500/40 bg-slate-950/92 text-emerald-300'
                : hud.notification.tone === 'error'
                ? 'border-rose-500/40 bg-slate-950/92 text-rose-300'
                : hud.notification.tone === 'warn'
                ? 'border-amber-500/40 bg-slate-950/92 text-amber-300'
                : 'border-white/15 bg-slate-950/92 text-slate-100'
            }`}
          >
            {hud.notification.text}
          </div>
        </div>
      )}

      {/* Bottom Center: Clean Floating Speedometer & Fuel Bar (when riding) */}
      <div className="flex flex-col items-center gap-1.5 pb-4 safe-bottom">
        {hud.onBike && (
          <div className="flex flex-col items-center gap-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {(hud.wheelieAngleDeg > 8 || hud.isDrifting || hud.bikeHealth < 35) && (
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                {hud.wheelieAngleDeg > 8 && (
                  <span className="text-amber-300">Tek Teker {hud.wheelieAngleDeg}°</span>
                )}
                {hud.isDrifting && <span className="text-sky-300">Drift</span>}
                {hud.bikeHealth < 35 && <span className="text-rose-400">Hasarlı %{hud.bikeHealth}</span>}
              </div>
            )}

            <div className="flex items-baseline gap-1">
              <span className="font-mono-num text-3xl sm:text-4xl font-extrabold leading-none text-white">
                {hud.speedKmh}
              </span>
              <span className="text-xs font-semibold text-slate-200/90">km/sa</span>
            </div>

            <div className="flex items-center gap-1.5">
              <Fuel className={`h-3.5 w-3.5 ${hud.fuel < 20 ? 'text-rose-400' : 'text-slate-200/90'}`} />
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-900/80 ring-1 ring-white/25">
                <div
                  className={`h-full rounded-full transition-all ${
                    hud.fuel < 20 ? 'bg-rose-400' : 'bg-white'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
                />
              </div>
            </div>
          </div>
        )}

        <p className="hidden md:block text-[11px] text-slate-300/75 bg-slate-950/60 px-3 py-1 rounded-lg">
          WASD Sürüş · Space Drift/Zıpla · Shift Tek Teker · F Bin/İn · E Etkileşim · H Korna · L Far · C Kamera · R Kurtar
        </p>
      </div>
    </div>
  );
};
