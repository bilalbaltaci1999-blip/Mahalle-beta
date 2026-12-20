import React, { useMemo } from 'react';
import {
  Fuel,
  ShieldAlert,
  MapPin,
  Heart,
  UtensilsCrossed,
  Droplets,
  Zap,
  Crown,
  CornerUpRight,
  CornerUpLeft,
  ArrowUp,
  Undo2,
  Flag,
  X,
  Moon,
  Users,
} from 'lucide-react';
import { DISCOVERY_ZONES, HOUSES } from '../game/config';
import {
  CityWaypoint,
  computeRoadRoute,
  MAP_BLOCKS,
  MAP_BUILDINGS,
  MAP_ROADS,
} from '../game/navigation';
import { GameScreen, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  ownedHouseIds?: string[];
  founderMode?: boolean;
  pendingUpdateVersion?: string | null;
  customWaypoint?: CityWaypoint | null;
  onClearWaypoint?: () => void;
  onOpenMap?: () => void;
  onOpenOnline?: () => void;
  onOpenUpdateCenter?: () => void;
  onTogglePhotoMode?: () => void;
  onOpenMenu: (screen: GameScreen) => void;
  onCancelMission: () => void;
  onAcceptDynamicEvent: (missionId: string) => void;
}

const RADAR_SIZE = 104;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 49;
const RADAR_RANGE_M = 112;
const RADAR_SCALE = RADAR_RADIUS / RADAR_RANGE_M;

interface RadarPoi {
  id: string;
  x: number;
  z: number;
  color: string;
  label?: string;
  isHouse?: boolean;
  houseId?: string;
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
  { id: 'poi_taxi', x: 10.6, z: 31.5, color: '#facc15', label: 'TX' },
  ...HOUSES.map((h) => ({
    id: `poi_${h.id}`,
    houseId: h.id,
    x: h.spawnPos.x,
    z: h.spawnPos.z,
    color: '#ef4444',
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

const SurvivalBar: React.FC<{
  pct: number;
  label: string;
  children: React.ReactNode;
}> = ({ pct, label, children }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const isLow = clamped <= 22;
  return (
    <div
      title={`${label}: %${clamped}`}
      aria-label={`${label} yüzde ${clamped}`}
      className={`relative flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 bg-slate-950/60 shadow-md ${
        isLow ? 'border-rose-300 animate-pulse' : 'border-white/85'
      }`}
    >
      <div
        className={`absolute inset-x-0 bottom-0 transition-all duration-300 ${
          isLow ? 'bg-rose-500/90' : 'bg-[#65d96a]/90'
        }`}
        style={{ height: `${clamped}%` }}
      />
      <span className="relative z-10 flex items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.7)]">
        {children}
      </span>
    </div>
  );
};

const NotebookMenuIcon: React.FC = () => (
  <svg
    viewBox="0 0 28 28"
    className="h-5 w-5 sm:h-6 sm:w-6"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="5" y="4" width="14" height="20" rx="2" fill="rgba(255,255,255,0.95)" stroke="rgba(15,23,42,0.85)" strokeWidth="1.5" />
    <line x1="8.5" y1="9" x2="15.5" y2="9" stroke="#334155" strokeWidth="1.6" />
    <line x1="8.5" y1="13" x2="15.5" y2="13" stroke="#334155" strokeWidth="1.6" />
    <line x1="8.5" y1="17" x2="13" y2="17" stroke="#334155" strokeWidth="1.6" />
    <path d="M16.5 19.5l5.5-5.5 2.2 2.2-5.5 5.5-3 .8.8-3z" fill="#facc15" stroke="#0f172a" strokeWidth="1.4" />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  ownedHouseIds = [],
  founderMode = false,
  pendingUpdateVersion = null,
  customWaypoint = null,
  onClearWaypoint,
  onOpenMap,
  onOpenOnline,
  onTogglePhotoMode,
  onOpenMenu,
  onCancelMission,
  onAcceptDynamicEvent,
}) => {
  const px = hud.playerPos.x;
  const pz = hud.playerPos.z;
  const rotDeg = (-hud.playerPos.rotY * 180) / Math.PI;
  const bikePt = clampToRadarEdge(hud.bikePos.x, hud.bikePos.z, px, pz, 5);

  const navTarget = hud.activeMission?.targetPos
    ? {
        x: hud.activeMission.targetPos.x,
        z: hud.activeMission.targetPos.z,
        label: hud.activeMission.title,
        isMission: true,
      }
    : customWaypoint
      ? {
          x: customWaypoint.x,
          z: customWaypoint.z,
          label: customWaypoint.label,
          isMission: false,
        }
      : null;

  const qpx = Math.round(px * 0.5) * 2;
  const qpz = Math.round(pz * 0.5) * 2;
  const navRoute = useMemo(() => {
    if (!navTarget) return null;
    return computeRoadRoute(qpx, qpz, navTarget.x, navTarget.z);
  }, [qpx, qpz, navTarget?.x, navTarget?.z]);

  const targetPt = navTarget ? clampToRadarEdge(navTarget.x, navTarget.z, px, pz, 5) : null;
  const worldOffsetX = RADAR_CENTER - px * RADAR_SCALE;
  const worldOffsetY = RADAR_CENTER - pz * RADAR_SCALE;

  const routeSvgPoints = navRoute
    ? navRoute.points.map((pt) => `${pt.x},${pt.z}`).join(' ')
    : '';

  const TurnIcon =
    navRoute?.nextTurn.kind === 'right'
      ? CornerUpRight
      : navRoute?.nextTurn.kind === 'left'
        ? CornerUpLeft
        : navRoute?.nextTurn.kind === 'uturn'
          ? Undo2
          : navRoute?.nextTurn.kind === 'arrive'
            ? Flag
            : ArrowUp;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* TOP PERIMETER: Clean Left Cluster (Radar + Status Chips + Compact Lines) & Minimal Right Cluster */}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-4 sm:pt-3 safe-top safe-left safe-right">
        {/* TOP-LEFT */}
        <div className="flex flex-col items-start gap-2 min-w-0 max-w-[calc(100vw-136px)] sm:max-w-sm">
          {/* Clickable Circular Mini-Map Radar */}
          <button
            type="button"
            onClick={onOpenMap}
            title="Şehir Haritasını Aç (M)"
            aria-label="Şehir Haritasını Aç"
            className="pointer-events-auto relative shrink-0 h-[96px] w-[96px] sm:h-[104px] sm:w-[104px] rounded-full border-2 border-white/60 bg-slate-950/90 shadow-xl transition-transform active:scale-95 hover:border-amber-300/80"
          >
            <span
              aria-hidden="true"
              className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-white/65 bg-slate-950 text-[9px] font-extrabold text-white shadow"
            >
              K
            </span>

            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`}
              className="rounded-full block"
            >
              <defs>
                <clipPath id="hudRadarClip">
                  <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} />
                </clipPath>
              </defs>

              <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} fill="#182334" />

              <g clipPath="url(#hudRadarClip)">
                <g transform={`translate(${worldOffsetX}, ${worldOffsetY}) scale(${RADAR_SCALE})`}>
                  <rect x={-260} y={148} width={520} height={140} fill="#0c4a6e" opacity="0.85" />

                  {MAP_ROADS.map((r, i) => (
                    <line
                      key={`rr_${i}`}
                      x1={r.x1}
                      y1={r.z1}
                      x2={r.x2}
                      y2={r.z2}
                      stroke={r.surface === 'dirt' ? '#92673a' : '#64748b'}
                      strokeWidth={r.width + 1}
                      strokeLinecap="round"
                    />
                  ))}

                  {MAP_BLOCKS.map((b, i) => (
                    <rect
                      key={`rb_${i}`}
                      x={b.x - b.w * 0.5}
                      y={b.z - b.d * 0.5}
                      width={b.w}
                      height={b.d}
                      rx={1.5}
                      fill={
                        b.kind === 'park'
                          ? '#14532d'
                          : b.kind === 'commercial'
                            ? '#363022'
                            : b.kind === 'lot'
                              ? '#1e3a5f'
                              : '#1e293b'
                      }
                      opacity={0.82}
                    />
                  ))}

                  {MAP_BUILDINGS.map((bld, i) => (
                    <rect
                      key={`bd_${i}`}
                      x={bld.x - bld.w * 0.5}
                      y={bld.z - bld.d * 0.5}
                      width={bld.w}
                      height={bld.d}
                      fill={bld.tone === 'house' ? '#475569' : '#334155'}
                    />
                  ))}

                  {routeSvgPoints && (
                    <>
                      <polyline
                        points={routeSvgPoints}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={8.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.88}
                      />
                      <polyline
                        points={routeSvgPoints}
                        fill="none"
                        stroke="#d946ef"
                        strokeWidth={5.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  )}
                </g>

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

                {RADAR_POIS.map((poi) => {
                  const pt = worldToRadar(poi.x, poi.z, px, pz);
                  if (pt.distPx > RADAR_RADIUS - 3) return null;
                  if (poi.isHouse) {
                    const owned = poi.houseId ? ownedHouseIds.includes(poi.houseId) : false;
                    return (
                      <circle
                        key={poi.id}
                        cx={pt.x}
                        cy={pt.y}
                        r={3.2}
                        fill={owned ? '#22c55e' : '#ef4444'}
                        stroke="#ffffff"
                        strokeWidth="0.8"
                      />
                    );
                  }
                  return (
                    <g key={poi.id} transform={`translate(${pt.x}, ${pt.y})`}>
                      <circle r={4} fill={poi.color} stroke="#090d16" strokeWidth="0.8" />
                      <text
                        y={1.6}
                        textAnchor="middle"
                        fontSize="4.6"
                        fontWeight="800"
                        fontFamily="sans-serif"
                        fill="#090d16"
                      >
                        {poi.label}
                      </text>
                    </g>
                  );
                })}

                {!hud.onBike && (
                  <g transform={`translate(${bikePt.x}, ${bikePt.y})`}>
                    <rect
                      x={-3.4}
                      y={-3.4}
                      width={6.8}
                      height={6.8}
                      rx={1.5}
                      fill="#38bdf8"
                      stroke="#ffffff"
                      strokeWidth="0.9"
                    />
                  </g>
                )}

                {targetPt && (
                  <g transform={`translate(${targetPt.x}, ${targetPt.y})`}>
                    <circle r={targetPt.clamped ? 4.8 : 5.6} fill="rgba(217,70,239,0.3)" stroke="#f0abfc" strokeWidth="1.4" />
                    <circle r={2.6} fill="#e879f9" />
                  </g>
                )}

                {hud.online?.radarDots &&
                  hud.online.radarDots.map((dot) => {
                    const pt = clampToRadarEdge(dot.x, dot.z, px, pz, 4);
                    return (
                      <g key={dot.id} transform={`translate(${pt.x}, ${pt.y})`}>
                        <circle
                          r={pt.clamped ? 2.6 : 3.2}
                          fill="#22d3ee"
                          stroke="#0f172a"
                          strokeWidth="0.9"
                        />
                      </g>
                    );
                  })}

                <g transform={`translate(${RADAR_CENTER}, ${RADAR_CENTER}) rotate(${rotDeg})`}>
                  <polygon points="0,6 -4.2,-4 0,-1.6 4.2,-4" fill="#ef4444" stroke="#ffffff" strokeWidth="1.1" />
                </g>
              </g>

              <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            </svg>
          </button>

          {/* Side-by-side rounded-square vertical-fill survival icon tiles under radar */}
          <div className="flex items-center gap-1.5 pl-0.5">
            <SurvivalBar pct={hud.energy} label="Enerji">
              <Heart className="h-4 w-4 fill-current" />
            </SurvivalBar>
            <SurvivalBar pct={hud.hunger} label="Yemek">
              <UtensilsCrossed className="h-4 w-4" strokeWidth={2.5} />
            </SurvivalBar>
            <SurvivalBar pct={hud.thirst} label="Su">
              <Droplets className="h-4 w-4 fill-current" />
            </SurvivalBar>
          </div>

          {/* Minimal Floating Outlined Objective / Tip Strips (No bulky card boxes) */}
          <div className="flex flex-col items-start gap-1.5 pl-0.5">
            {navTarget && navRoute && (
              <div className="pointer-events-auto flex items-center gap-2 max-w-full">
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-fuchsia-500 text-white shadow ring-1 ring-white/75">
                  <TurnIcon className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </span>
                <span className="truncate text-[11px] sm:text-xs font-extrabold text-white hud-outline-sm">
                  {navRoute.nextTurn.instruction} · {navTarget.label} ({navRoute.totalDistanceM} m)
                </span>
                {!navTarget.isMission && onClearWaypoint && (
                  <button
                    type="button"
                    aria-label="Hedefi Kaldır"
                    onClick={onClearWaypoint}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-950/75 text-white/90 hover:bg-slate-800"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {hud.activeMission && (
              <div className="pointer-events-auto flex items-center gap-2 max-w-full">
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow ring-1 ring-white/75">
                  <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </span>
                <span className="truncate text-[11px] sm:text-xs font-extrabold text-amber-300 hud-outline-sm">
                  {hud.activeMission.title}: {hud.activeMission.objectiveText}
                  {hud.activeMission.timeRemainingSec !== null && (
                    <span
                      className={`ml-1 font-mono-num ${
                        hud.activeMission.timeRemainingSec <= 15 ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      · {hud.activeMission.timeRemainingSec}s
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onCancelMission}
                  className="shrink-0 rounded-full bg-slate-950/70 border border-white/25 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-rose-600/80 hover:text-white"
                >
                  İptal
                </button>
              </div>
            )}

            {!hud.activeMission && hud.dynamicEvent && (
              <div className="pointer-events-auto flex items-center gap-2 max-w-full">
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow ring-1 ring-white/75">
                  <Flag className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                </span>
                <span className="truncate text-[11px] sm:text-xs font-extrabold text-amber-200 hud-outline-sm">
                  {hud.dynamicEvent.title} · +{hud.dynamicEvent.rewardMoney} ₺ ({hud.dynamicEvent.expiresInSec}s)
                </span>
                <button
                  type="button"
                  onClick={() => onAcceptDynamicEvent(hud.dynamicEvent!.missionId)}
                  className="shrink-0 rounded-full bg-amber-400 hover:bg-amber-300 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 shadow"
                >
                  Kabul Et
                </button>
              </div>
            )}

            {!hud.activeMission && !hud.dynamicEvent && !navTarget && hud.onBike && (
              <div className="flex items-center gap-2 max-w-[260px] sm:max-w-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow ring-1 ring-white/75">
                  <Zap className="h-3 w-3 fill-current" />
                </span>
                <span className="text-[11px] sm:text-xs font-extrabold leading-tight text-amber-300 hud-outline-sm">
                  Gaz ver, ara gaz patlat, tek teker kaldır: mahalle izler, para gelir
                </span>
              </div>
            )}
          </div>
        </div>

        {/* TOP-RIGHT: Minimal Outlined Time / Level / Vivid Green Money + Compact Menu & Online Buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-0.5 shrink-0 text-right">
          <div className="flex items-baseline gap-1.5 font-display text-sm sm:text-lg font-extrabold tracking-wide text-white leading-none hud-outline-sm">
            <span className="text-amber-300">Gün {hud.dayNumber}</span>
            <span className="text-[11px] sm:text-sm font-bold text-slate-100">{hud.dayPeriodLabel}</span>
            <span className="font-mono-num text-xs sm:text-base font-bold tracking-normal">{hud.timeLabel}</span>
          </div>
          <div className="font-display text-[11px] sm:text-sm font-bold tracking-wide text-slate-200 leading-none hud-outline-sm">
            Sv.{hud.level}
          </div>

          <div className="font-display text-[22px] sm:text-[30px] font-extrabold tracking-wide leading-none text-[#4ade80] hud-outline">
            ₺{hud.money.toLocaleString('tr-TR')}
          </div>

          {(founderMode || hud.wantedStars > 0) && (
            <div className="flex items-center gap-2 text-[11px] font-extrabold hud-outline-sm">
              {founderMode && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Crown className="h-3 w-3" />
                  KURUCU
                </span>
              )}
              {hud.wantedStars > 0 && (
                <span className="inline-flex items-center gap-0.5 text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {'★'.repeat(hud.wantedStars)}
                </span>
              )}
            </div>
          )}

          <div className="mt-1 flex items-center gap-1.5">
            {onOpenOnline && (
              <button
                type="button"
                onClick={onOpenOnline}
                aria-label="Online Mahalle"
                title="Online Mahalle"
                className={`relative flex h-9 sm:h-10 items-center justify-center gap-1 rounded-full border-2 px-2.5 text-[11px] sm:text-xs font-extrabold shadow-lg transition-all active:scale-95 cursor-pointer ${
                  hud.online?.status === 'connected'
                    ? 'border-cyan-300/90 bg-slate-950/80 text-cyan-200 hover:bg-slate-900'
                    : hud.online?.status === 'connecting' || hud.online?.status === 'reconnecting'
                      ? 'border-amber-300/85 bg-slate-950/80 text-amber-200 hover:bg-slate-900'
                      : 'border-white/75 bg-slate-950/68 text-white hover:bg-slate-900/80'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span className="font-mono-num">
                  {hud.online?.status === 'connected' ? hud.online.roomCount : 'ON'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenMenu('paused')}
              aria-label="Menü ve Duraklat"
              title="Menü / Duraklat"
              className="relative flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 border-white/85 bg-slate-950/68 text-white shadow-lg transition-all hover:bg-slate-900/80 active:scale-95 cursor-pointer"
            >
              <NotebookMenuIcon />
              {pendingUpdateVersion && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-0 h-2.5 w-2.5 rounded-full border border-slate-950 bg-amber-400"
                />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* TOAST NOTIFICATION */}
      {hud.notification && (
        <div className="pointer-events-none fixed top-20 sm:top-16 left-1/2 -translate-x-1/2 z-30 max-w-[88vw]">
          <div
            className={`rounded-full border px-4 py-1.5 text-xs sm:text-sm font-bold shadow-xl text-center ${
              hud.notification.tone === 'success'
                ? 'border-emerald-400/55 bg-slate-950/88 text-emerald-300'
                : hud.notification.tone === 'error'
                  ? 'border-rose-400/55 bg-slate-950/88 text-rose-300'
                  : hud.notification.tone === 'warn'
                    ? 'border-amber-400/55 bg-slate-950/88 text-amber-300'
                    : 'border-white/25 bg-slate-950/88 text-slate-100'
            }`}
          >
            {hud.notification.text}
          </div>
        </div>
      )}

      {/* PHOTO MODE OVERLAY */}
      {hud.photoMode && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
          <button
            type="button"
            onClick={onTogglePhotoMode}
            className="rounded-full border border-white/25 bg-slate-950/82 px-4 py-1.5 text-xs font-bold text-white shadow-xl hover:bg-slate-900"
          >
            Fotoğraf Modu · Çıkmak için P veya Dokun
          </button>
        </div>
      )}

      {/* LIVE BONUS BADGE (Near-miss, Wheelie, Stoppie, Air-Time, Speed Trap) */}
      {!hud.photoMode && hud.bonusBadge && (
        <div className="pointer-events-none fixed top-28 sm:top-24 left-1/2 -translate-x-1/2 z-30">
          <div className="flex items-center gap-2 rounded-full border border-amber-300/65 bg-slate-950/88 px-3.5 py-1 text-xs font-extrabold text-amber-200 shadow-xl">
            <span>{hud.bonusBadge.text}</span>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: Clean Speedometer (No Turn Signals) + Slim Fuel & Boost Bars */}
      <div className={`flex flex-col items-center gap-1 pb-2.5 sm:pb-3.5 safe-bottom ${hud.photoMode ? 'hidden' : ''}`}>
        {hud.onBike && (
          <div className="flex flex-col items-center gap-1">
            {(hud.inTaxi || hud.isBurnout || hud.isRevving || hud.isAeroTuck || hud.cruiseControl || hud.highBeamMode === 2 || hud.isTurbo || hud.isStoppie || hud.isAirborne || hud.wheelieAngleDeg > 8 || hud.isDrifting || hud.bikeHealth < 35) && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-extrabold hud-outline-sm">
                {hud.inTaxi && (
                  <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950">
                    TAKSİ
                  </span>
                )}
                {!hud.inTaxi && hud.isTurbo && (
                  <span className="rounded bg-fuchsia-500/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-white shadow">
                    TURBO
                  </span>
                )}
                {!hud.inTaxi && hud.isAeroTuck && (
                  <span className="rounded bg-cyan-400/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 shadow">
                    YATIŞ
                  </span>
                )}
                {!hud.inTaxi && hud.cruiseControl && (
                  <span className="rounded bg-emerald-400/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 shadow">
                    SABİT
                  </span>
                )}
                {!hud.inTaxi && hud.highBeamMode === 2 && (
                  <span className="rounded bg-sky-300/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 shadow">
                    UZUN
                  </span>
                )}
                {!hud.inTaxi && hud.isAirborne && (
                  <span className="rounded bg-indigo-500/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-white shadow">
                    HAVADA {(hud.airtimeSec ?? 0).toFixed(1)}s
                  </span>
                )}
                {!hud.inTaxi && hud.isStoppie && (
                  <span className="rounded bg-rose-500/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-white shadow">
                    STOPPIE
                  </span>
                )}
                {!hud.inTaxi && hud.isBurnout && (
                  <span className="rounded bg-orange-500/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-white shadow">
                    LASTİK YAKMA
                  </span>
                )}
                {!hud.inTaxi && !hud.isBurnout && hud.isRevving && (
                  <span className="rounded bg-amber-500/95 px-2 py-0.5 text-[10px] font-black tracking-wider text-slate-950 shadow">
                    {hud.rpmRatio > 0.93 ? 'KESİCİ' : 'ARA GAZ'}
                  </span>
                )}
                {!hud.inTaxi && !hud.isBurnout && !hud.isRevving && hud.wheelieAngleDeg > 8 && (
                  <span className="text-amber-300">Ön Kaldır {hud.wheelieAngleDeg}°</span>
                )}
                {!hud.inTaxi && !hud.isBurnout && hud.isDrifting && <span className="text-sky-300">Kaydırma</span>}
                {!hud.inTaxi && hud.bikeHealth < 35 && (
                  <span className="text-rose-400">Hasar %{hud.bikeHealth}</span>
                )}
              </div>
            )}

            <div className="flex items-baseline gap-1 hud-outline">
              <span className="font-mono-num text-[36px] sm:text-[44px] font-extrabold leading-none text-white">
                {hud.speedKmh}
              </span>
              <div className="flex flex-col leading-none">
                <span className="text-[10px] font-black text-amber-300">
                  {hud.isRevving || hud.gear === 0 ? 'N' : `V${hud.gear}`}
                </span>
                <span className="text-[10px] sm:text-[11px] font-extrabold text-white/95">km/sa</span>
              </div>
            </div>

            {(hud.isTurbo || (hud.boostPct ?? 100) < 99) && (
              <div
                aria-label="Turbo Gücü"
                className="h-1 w-28 sm:w-32 overflow-hidden rounded-full border border-fuchsia-300/60 bg-slate-950/65"
              >
                <div
                  className="h-full rounded-full bg-fuchsia-400 transition-all duration-75"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.boostPct ?? 100)))}%` }}
                />
              </div>
            )}

            {/* Live RPM / Kesici Rev Bar */}
            <div
              aria-label="Motor Devri"
              className="h-1.5 w-28 sm:w-32 overflow-hidden rounded-full border border-white/50 bg-slate-950/65 shadow"
            >
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  hud.rpmRatio > 0.9
                    ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.95)]'
                    : hud.rpmRatio > 0.72
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, Math.round(hud.rpmRatio * 100)))}%` }}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Fuel
                className={`h-3.5 w-3.5 drop-shadow-[0_1px_2px_rgba(2,6,23,0.95)] ${
                  hud.fuel < 20 ? 'text-rose-400' : 'text-white'
                }`}
              />
              <div className="h-2 w-24 sm:w-28 overflow-hidden rounded-full border border-white/75 bg-slate-950/60 shadow">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    hud.fuel < 20 ? 'bg-rose-400' : 'bg-white'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {!hud.onBike && (hud.comboCount ?? 0) > 0 && hud.comboLabel && (
          <div className="mb-2 flex items-center gap-2 rounded-full border-2 border-amber-300/90 bg-slate-950/82 px-4 py-1 shadow-xl">
            <span className="font-display text-xl font-black tracking-wide text-amber-300">
              {hud.comboLabel}
            </span>
            {(hud.comboCount ?? 0) > 1 && (
              <span className="rounded bg-rose-500 px-1.5 py-0.5 font-mono-num text-xs font-black text-white">
                {hud.comboCount}x
              </span>
            )}
          </div>
        )}

        {hud.interaction && !hud.isSitting && (
          <div className="hidden lg:[@media(hover:hover)_and_(pointer:fine)]:flex mb-2 items-center gap-2 rounded-xl border border-emerald-400/60 bg-slate-950/88 px-3.5 py-2 shadow-xl">
            <span className="rounded-md bg-emerald-500 px-2 py-0.5 font-mono-num text-xs font-black text-slate-950">
              E
            </span>
            <div className="leading-tight">
              <div className="text-xs font-extrabold text-white">{hud.interaction.actionLabel}</div>
              <div className="text-[10px] text-emerald-200/90">{hud.interaction.title}</div>
            </div>
          </div>
        )}

        <p className="hidden lg:[@media(hover:hover)_and_(pointer:fine)]:block text-[10px] font-medium text-white/75 hud-outline-sm">
          {hud.onBike
            ? 'WASD Sür · Q Ön Kaldır · X Yat · K Sabitle · Shift Turbo · G Ara Gaz · Boşluk Kaydır · L Far · P Foto · F Bin/İn · M Harita'
            : 'WASD Yürü · Shift Koş · Boşluk Zıpla · E Etkileşim · F Motora Bin · T Sigara · P Foto · M Harita · C Kamera'}
        </p>
      </div>

      {/* Sitting Rest Indicator (Sofa & Park Bench) */}
      {hud.isSitting && !hud.isSleeping && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 z-20">
          <div className="rounded-full border border-sky-400/50 bg-slate-950/88 px-4 py-1.5 text-xs font-semibold text-sky-200 shadow-lg">
            {hud.sittingTarget === 'bench' ? 'Bankta dinleniyorsun' : 'Koltukta dinleniyorsun'} · Enerji: %{hud.energy} · Kalkmak için hareket et veya E
          </div>
        </div>
      )}

      {/* Smooth Apartment Enter / Exit Fade Overlay */}
      {(hud.transitionFade ?? 0) > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-40 bg-slate-950"
          style={{ opacity: Math.min(1, hud.transitionFade ?? 0) }}
        />
      )}

      {/* Calm Full-Screen Sleep Transition Overlay */}
      {hud.isSleeping && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/97 transition-opacity duration-500">
          <Moon className="h-12 w-12 text-amber-300 animate-pulse" />
          <div className="mt-4 font-display text-3xl font-extrabold tracking-wide text-white">
            İyi Uykular...
          </div>
          <p className="mt-1.5 text-sm text-slate-300">
            Sabah oluyor, enerjin %100 yenileniyor.
          </p>
        </div>
      )}
    </div>
  );
};
