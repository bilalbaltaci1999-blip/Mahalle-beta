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
  Bird,
  Crown,
  RefreshCw,
} from 'lucide-react';
import { DISCOVERY_ZONES, HOUSES } from '../game/config';
import { GameScreen, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  founderMode?: boolean;
  pendingUpdateVersion?: string | null;
  onOpenUpdateCenter?: () => void;
  onOpenMenu: (screen: GameScreen) => void;
  onCancelMission: () => void;
  onAcceptDynamicEvent: (missionId: string) => void;
}

const RADAR_SIZE = 96;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 45;
const RADAR_RANGE_M = 115; // Visible radius in world meters
const RADAR_SCALE = RADAR_RADIUS / RADAR_RANGE_M;

interface RadarPoi {
  id: string;
  x: number;
  z: number;
  color: string;
  label?: string;
  isHouse?: boolean;
}

const RADAR_POIS: RadarPoi[] = [
  { id: 'poi_garage', x: -28, z: 12.5, color: '#f97316', label: 'G' },
  { id: 'poi_repair', x: -22, z: 12.5, color: '#38bdf8', label: 'T' },
  { id: 'poi_repair_west', x: -128, z: 12, color: '#38bdf8', label: 'T' },
  { id: 'poi_fuel', x: -22, z: 30.5, color: '#facc15', label: 'P' },
  { id: 'poi_fuel_east', x: 124, z: 14, color: '#facc15', label: 'P' },
  { id: 'poi_clothes', x: -9.5, z: -33, color: '#60a5fa', label: 'M' },
  { id: 'poi_petshop', x: 39.8, z: -36, color: '#ec4899', label: 'K' },
  { id: 'poi_bakkal', x: -24, z: -17.5, color: '#22c55e', label: 'B' },
  { id: 'poi_kahve', x: 24, z: -19.5, color: '#22c55e', label: 'K' },
  { id: 'poi_tea', x: 58, z: 133, color: '#f87171', label: 'Ç' },
  ...HOUSES.map((h) => ({
    id: `poi_${h.id}`,
    x: h.spawnPos.x,
    z: h.spawnPos.z,
    color: '#14b8a6',
    isHouse: true,
  })),
];

function worldToRadar(wx: number, wz: number, px: number, pz: number): { x: number; y: number; distPx: number } {
  const dx = (wx - px) * RADAR_SCALE;
  const dy = (wz - pz) * RADAR_SCALE;
  return {
    x: RADAR_CENTER + dx,
    y: RADAR_CENTER + dy,
    distPx: Math.hypot(dx, dy),
  };
}

function clampToRadarEdge(wx: number, wz: number, px: number, pz: number, inset = 4): { x: number; y: number; clamped: boolean } {
  const p = worldToRadar(wx, wz, px, pz);
  const maxR = RADAR_RADIUS - inset;
  if (p.distPx <= maxR) {
    return { x: p.x, y: p.y, clamped: false };
  }
  const dx = p.x - RADAR_CENTER;
  const dy = p.y - RADAR_CENTER;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  return {
    x: RADAR_CENTER + (dx / len) * maxR,
    y: RADAR_CENTER + (dy / len) * maxR,
    clamped: true,
  };
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  founderMode = false,
  pendingUpdateVersion = null,
  onOpenUpdateCenter,
  onOpenMenu,
  onCancelMission,
  onAcceptDynamicEvent,
}) => {
  const px = hud.playerPos.x;
  const pz = hud.playerPos.z;
  const rotDeg = (-hud.playerPos.rotY * 180) / Math.PI;
  const bikePt = clampToRadarEdge(hud.bikePos.x, hud.bikePos.z, px, pz, 5);
  const missionPt = hud.activeMission?.targetPos
    ? clampToRadarEdge(hud.activeMission.targetPos.x, hud.activeMission.targetPos.z, px, pz, 5)
    : null;

  const worldOffsetX = RADAR_CENTER - px * RADAR_SCALE;
  const worldOffsetY = RADAR_CENTER - pz * RADAR_SCALE;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-4 sm:pt-3 safe-top safe-left safe-right">
        {/* Top-Left: Economy Strip + Circular Mini-Radar + Mission */}
        <div className="flex flex-col gap-2 min-w-0 max-w-[calc(100vw-142px)] sm:max-w-md">
          <div className="pointer-events-auto inline-flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-white/12 bg-slate-950/88 px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-sm shadow-lg">
            <span className="font-mono-num font-bold text-emerald-400 text-xs sm:text-base">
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
            <span className="font-mono-num text-[11px] sm:text-xs text-slate-200">{hud.timeLabel}</span>
            <span className="hidden min-[400px]:inline text-slate-600" aria-hidden="true">·</span>
            <span className="hidden min-[400px]:inline text-[11px] sm:text-xs text-sky-300">{hud.weatherLabel}</span>
            {founderMode && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                  <Crown className="h-3 w-3" />
                  <span className="hidden sm:inline">KURUCU</span>
                </span>
              </>
            )}
            {hud.wantedStars > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-[11px] sm:text-xs font-semibold text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {'★'.repeat(hud.wantedStars)}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start gap-2">
            {/* Circular Mini-Map Radar */}
            <div
              className="pointer-events-auto relative shrink-0 h-[96px] w-[96px] rounded-full border-2 border-white/25 bg-slate-950/92 shadow-xl"
              aria-label="Mahalle Mini Harita"
            >
              {/* North Badge centered cleanly at top rim */}
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-white/30 bg-slate-900 text-[9px] font-extrabold text-white shadow"
              >
                K
              </span>

              <svg width={RADAR_SIZE} height={RADAR_SIZE} viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`} className="rounded-full">
                <defs>
                  <clipPath id="hudRadarClip">
                    <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} />
                  </clipPath>
                </defs>

                <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} fill="#0f172a" />

                <g clipPath="url(#hudRadarClip)">
                  {/* Moving World Map Layer */}
                  <g transform={`translate(${worldOffsetX}, ${worldOffsetY}) scale(${RADAR_SCALE})`}>
                    {/* Southern Sea Strip */}
                    <rect x={-260} y={148} width={520} height={140} fill="#0c4a6e" opacity="0.75" />
                    {/* Parks & Sidewalk Blocks */}
                    <rect x={-42} y={-42} width={36} height={36} rx={2} fill="#1e293b" />
                    <rect x={6} y={-42} width={36} height={36} rx={2} fill="#1e293b" />
                    <rect x={-42} y={6} width={36} height={36} rx={2} fill="#1e293b" />
                    <rect x={6} y={6} width={36} height={36} rx={2} fill="#14532d" opacity="0.55" />

                    {/* Outer Boulevard & Eastern Dirt Loop */}
                    <line x1={-130} y1={-112} x2={130} y2={-112} stroke="#475569" strokeWidth={11} />
                    <line x1={-138} y1={126} x2={138} y2={126} stroke="#64748b" strokeWidth={13} />
                    <line x1={-112} y1={-118} x2={-112} y2={132} stroke="#475569" strokeWidth={11} />
                    <line x1={112} y1={-118} x2={112} y2={132} stroke="#475569" strokeWidth={11} />
                    <polyline
                      points="112,-68 166,-68 166,44 112,44"
                      fill="none"
                      stroke="#855e36"
                      strokeWidth={8}
                    />
                    <line x1={112} y1={0} x2={166} y2={0} stroke="#855e36" strokeWidth={8} />

                    {/* Main Cross Roads & Inner Ring */}
                    <line x1={-160} y1={0} x2={120} y2={0} stroke="#64748b" strokeWidth={12} />
                    <line x1={0} y1={-120} x2={0} y2={132} stroke="#64748b" strokeWidth={12} />
                    <rect x={-48} y={-48} width={96} height={96} fill="none" stroke="#475569" strokeWidth={9} />
                    {/* Training Pad */}
                    <rect x={-172} y={-96} width={54} height={48} rx={3} fill="#334155" />
                  </g>

                  {/* Undiscovered Zones */}
                  {DISCOVERY_ZONES.map((z) => {
                    if (hud.discoveredZoneIds.includes(z.id)) return null;
                    const pt = worldToRadar(z.x, z.z, px, pz);
                    if (pt.distPx > RADAR_RADIUS - 2) return null;
                    return (
                      <circle
                        key={z.id}
                        cx={pt.x}
                        cy={pt.y}
                        r={2.2}
                        fill="#f59e0b"
                        stroke="#090d16"
                        strokeWidth="0.6"
                      />
                    );
                  })}

                  {/* Static Neighborhood POIs (Compact labeled service pins + subtle house dots) */}
                  {RADAR_POIS.map((poi) => {
                    const pt = worldToRadar(poi.x, poi.z, px, pz);
                    if (pt.distPx > RADAR_RADIUS - 3) return null;
                    if (poi.isHouse) {
                      return (
                        <circle
                          key={poi.id}
                          cx={pt.x}
                          cy={pt.y}
                          r={2.5}
                          fill={poi.color}
                          stroke="#090d16"
                          strokeWidth="0.7"
                        />
                      );
                    }
                    return (
                      <g key={poi.id} transform={`translate(${pt.x}, ${pt.y})`}>
                        <circle r={3.6} fill={poi.color} stroke="#090d16" strokeWidth="0.8" />
                        <text
                          y={1.5}
                          textAnchor="middle"
                          fontSize="4.5"
                          fontWeight="800"
                          fontFamily="sans-serif"
                          fill="#090d16"
                        >
                          {poi.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Parked Bike Marker when on foot */}
                  {!hud.onBike && (
                    <g transform={`translate(${bikePt.x}, ${bikePt.y})`}>
                      <rect
                        x={-3.2}
                        y={-3.2}
                        width={6.4}
                        height={6.4}
                        rx={1.5}
                        fill="#38bdf8"
                        stroke="#090d16"
                        strokeWidth="0.9"
                      />
                    </g>
                  )}

                  {/* Active Mission Target (clamps cleanly to radar perimeter when far) */}
                  {missionPt && (
                    <g transform={`translate(${missionPt.x}, ${missionPt.y})`}>
                      <circle r={missionPt.clamped ? 4.5 : 5.5} fill="none" stroke="#10b981" strokeWidth="1.5" />
                      <circle r={2.5} fill="#34d399" />
                    </g>
                  )}

                  {/* Player Centered Directional Arrow */}
                  <g transform={`translate(${RADAR_CENTER}, ${RADAR_CENTER}) rotate(${rotDeg})`}>
                    <polygon points="0,5.5 -4,-3.8 0,-1.5 4,-3.8" fill="#ffffff" stroke="#090d16" strokeWidth="0.9" />
                  </g>
                </g>

                <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
              </svg>
            </div>

            {/* Active Mission or Dynamic Event Card */}
            <div className="flex flex-col gap-1.5 min-w-0 max-w-full sm:max-w-[260px]">
              {hud.activeMission && (
                <div className="pointer-events-auto rounded-xl border border-emerald-500/35 bg-slate-950/90 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs shadow-lg">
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
                <div className="pointer-events-auto rounded-xl border border-amber-400/40 bg-slate-950/92 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs shadow-lg">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-300 truncate">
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

        {/* Top-Right: Responsive Quick Menu Strip */}
        <div className="pointer-events-auto grid grid-cols-4 sm:flex items-center gap-1 sm:gap-1.5 shrink-0">
          {pendingUpdateVersion && onOpenUpdateCenter && (
            <button
              type="button"
              onClick={onOpenUpdateCenter}
              title={`Güncelleme Hazır (v${pendingUpdateVersion})`}
              aria-label="Güncelleme Merkezi"
              className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 sm:px-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4 text-amber-300" />
              <span className="hidden md:inline">v{pendingUpdateVersion}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenMenu('progression')}
            title="Ödüller & Profil"
            aria-label="Ödüller ve Profil"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Award className="h-4 w-4 text-amber-400" />
            <span className="hidden lg:inline">Ödüller</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('missions')}
            title="Görevler"
            aria-label="Görevler"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Briefcase className="h-4 w-4 text-emerald-400" />
            <span className="hidden md:inline">Görevler</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('petshop')}
            title="Pet Shop & Kuşlar"
            aria-label="Pet Shop"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Bird className="h-4 w-4 text-pink-400" />
            <span className="hidden lg:inline">Kuşçu</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('paused')}
            aria-label="Duraklat"
            title="Menü / Duraklat"
            className="flex h-9 w-9 sm:h-10 sm:w-10 sm:order-last items-center justify-center rounded-xl border border-white/15 bg-slate-950/92 text-slate-100 hover:bg-slate-900"
          >
            <Pause className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('garage')}
            title="Garaj & Modifiye"
            aria-label="Garaj"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Wrench className="h-4 w-4 text-amber-400" />
            <span className="hidden md:inline">Garaj</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('clothes')}
            title="Kıyafet"
            aria-label="Kıyafet"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Shirt className="h-4 w-4 text-sky-400" />
            <span className="hidden lg:inline">Kıyafet</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMenu('houses')}
            title="Evler"
            aria-label="Evler"
            className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/88 sm:px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-900 whitespace-nowrap"
          >
            <Home className="h-4 w-4 text-teal-400" />
            <span className="hidden lg:inline">Evler</span>
          </button>
        </div>
      </div>

      {/* Toast Notification (Top-Center, non-blocking) */}
      {hud.notification && (
        <div className="pointer-events-none fixed top-24 sm:top-16 left-1/2 -translate-x-1/2 z-30 max-w-[90vw]">
          <div
            className={`rounded-xl border px-4 py-2 text-xs sm:text-sm font-medium shadow-xl text-center ${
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

            <div className="flex items-center gap-3">
              <span
                aria-label="Sol Sinyal Göstergesi"
                className={`text-sm font-bold transition-opacity ${
                  hud.turnSignal === 'left' ? 'text-amber-400 animate-pulse opacity-100' : 'text-slate-500/30 opacity-40'
                }`}
              >
                ◄
              </span>
              <div className="flex items-baseline gap-1">
                <span className="font-mono-num text-3xl sm:text-4xl font-extrabold leading-none text-white">
                  {hud.speedKmh}
                </span>
                <span className="text-xs font-semibold text-slate-200/90">km/sa</span>
              </div>
              <span
                aria-label="Sağ Sinyal Göstergesi"
                className={`text-sm font-bold transition-opacity ${
                  hud.turnSignal === 'right' ? 'text-amber-400 animate-pulse opacity-100' : 'text-slate-500/30 opacity-40'
                }`}
              >
                ►
              </span>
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

        <p className="hidden [@media(hover:hover)_and_(pointer:fine)]:block text-[11px] text-slate-300/75 bg-slate-950/60 px-3 py-1 rounded-lg">
          WASD Sürüş · Space Drift/Zıpla · Shift Tek Teker · Z/X Sinyal · F Bin/İn · E Etkileşim · H Korna · L Far · C Kamera · R Kurtar
        </p>
      </div>
    </div>
  );
};
