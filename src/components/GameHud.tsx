import React, { useMemo } from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Droplets,
  Feather,
  Flag,
  Fuel,
  Heart,
  MapPin,
  Moon,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Star,
  Undo2,
  UserRound,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { DISCOVERY_ZONES, HOUSES, KARA_CEMIL_PROFILE } from '../game/config';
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
  pendingUpdateVersion?: string | null;
  customWaypoint?: CityWaypoint | null;
  onClearWaypoint?: () => void;
  onOpenMap?: () => void;
  onOpenUpdateCenter?: () => void;
  onTogglePhotoMode?: () => void;
  onOpenMenu: (screen: GameScreen) => void;
  onCancelMission: () => void;
  onAcceptDynamicEvent: (missionId: string) => void;
  characterCardOpen?: boolean;
  onToggleCharacterCard?: () => void;
  onRespawn?: () => void;
  onWhistle?: () => void;
  onOpenPhone?: () => void;
  unreadMessages?: number;
  onCancelMotoTaxi?: () => void;
  incomingCall?: HudSnapshot['incomingCall'];
  onAnswerIncomingCall?: () => void;
  onDeclineIncomingCall?: () => void;
  onPayBail?: () => void;
  onCancelHeist?: () => void;
}

const RADAR_SIZE = 96;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 45;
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

const STATIC_RADAR_GEO = (
  <>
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
  </>
);

const SurvivalBar: React.FC<{
  pct: number;
  label: string;
  barColor: string;
  children: React.ReactNode;
}> = ({ pct, label, barColor, children }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const isLow = clamped <= 22;
  return (
    <div
      title={`${label}: %${clamped}`}
      aria-label={`${label} yüzde ${clamped}`}
      className={`relative flex h-6 flex-1 min-w-0 items-center justify-center overflow-hidden rounded-lg border bg-slate-950/82 shadow ${
        isLow ? 'border-rose-300 animate-pulse' : 'border-white/40'
      }`}
    >
      <div
        className={`absolute inset-x-0 bottom-0 transition-all duration-300 ${
          isLow ? 'bg-rose-500/90' : barColor
        }`}
        style={{ height: `${clamped}%` }}
      />
      <span className="relative z-10 flex items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(2,6,23,0.9)]">
        {children}
      </span>
    </div>
  );
};

const NotebookMenuIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-4.5 w-4.5 sm:h-5 sm:w-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="4" y1="6.5" x2="20" y2="6.5" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="17.5" x2="20" y2="17.5" />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  ownedHouseIds = [],
  pendingUpdateVersion = null,
  customWaypoint = null,
  onClearWaypoint,
  onOpenMap,
  onTogglePhotoMode,
  onOpenMenu,
  onCancelMission,
  onAcceptDynamicEvent,
  characterCardOpen = false,
  onToggleCharacterCard,
  onRespawn,
  onWhistle,
  onOpenPhone,
  unreadMessages = 0,
  onPayBail,
  onCancelHeist,
  onCancelMotoTaxi,
  incomingCall,
  onAnswerIncomingCall,
  onDeclineIncomingCall,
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
    : hud.courierState
      ? {
          x: hud.courierState.targetPos.x,
          z: hud.courierState.targetPos.z,
          label:
            hud.courierState.phase === 'pickup'
              ? hud.courierState.pickupLabel
              : hud.courierState.destLabel,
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
      {/* TOP PERIMETER: Organized Minimal Left Radar + Status & Right Info Bar */}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-4 sm:pt-3 safe-top safe-left safe-right">
        {/* TOP-LEFT */}
        <div className="flex flex-col items-start gap-1.5 min-w-0 max-w-[calc(100vw-160px)] sm:max-w-sm">
          {hud.showFpsCounter && typeof hud.fps === 'number' && (
            <div className="pointer-events-none rounded-lg border border-emerald-400/35 bg-slate-950/85 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 shadow">
              {hud.fps} FPS{hud.seasonLabel ? ` · ${hud.seasonLabel}` : ''}
            </div>
          )}
          <div className="flex flex-col items-center gap-1.5 w-[82px] sm:w-[94px]">
            {/* Circular Mini-Map Radar */}
            <button
              type="button"
              onClick={onOpenMap}
              title="Şehir Haritasını Aç (M)"
              aria-label="Şehir Haritasını Aç"
              className="pointer-events-auto relative shrink-0 h-[82px] w-[82px] sm:h-[94px] sm:w-[94px] rounded-full border-2 border-white/55 bg-slate-950/90 shadow-xl transition-transform active:scale-95 hover:border-amber-300/80 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-white/60 bg-slate-950 text-[8px] font-extrabold text-white shadow"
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
                    {STATIC_RADAR_GEO}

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
                        r={2}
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
                          r={3}
                          fill={owned ? '#22c55e' : '#ef4444'}
                          stroke="#ffffff"
                          strokeWidth="0.7"
                        />
                      );
                    }
                    return (
                      <g key={poi.id} transform={`translate(${pt.x}, ${pt.y})`}>
                        <circle r={3.8} fill={poi.color} stroke="#090d16" strokeWidth="0.7" />
                        <text
                          y={1.5}
                          textAnchor="middle"
                          fontSize="4.4"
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
                        x={-3.2}
                        y={-3.2}
                        width={6.4}
                        height={6.4}
                        rx={1.5}
                        fill="#38bdf8"
                        stroke="#ffffff"
                        strokeWidth="0.85"
                      />
                    </g>
                  )}

                  {targetPt && (
                    <g transform={`translate(${targetPt.x}, ${targetPt.y})`}>
                      <circle r={targetPt.clamped ? 4.4 : 5.2} fill="rgba(217,70,239,0.3)" stroke="#f0abfc" strokeWidth="1.3" />
                      <circle r={2.4} fill="#e879f9" />
                    </g>
                  )}

                  <g transform={`translate(${RADAR_CENTER}, ${RADAR_CENTER}) rotate(${rotDeg})`}>
                    <polygon points="0,5.5 -4,-3.8 0,-1.5 4,-3.8" fill="#ef4444" stroke="#ffffff" strokeWidth="1" />
                  </g>
                </g>

                <circle cx={RADAR_CENTER} cy={RADAR_CENTER} r={RADAR_RADIUS} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
              </svg>
            </button>

            {/* Exactly 3 Survival Bars positioned neatly UNDERNEATH the minimap: Can · Yemek · Su */}
            <div className="flex w-full items-center gap-1">
              <SurvivalBar pct={typeof hud.health === 'number' ? hud.health : 100} label="Can" barColor="bg-rose-500/85">
                <Heart className="h-3.5 w-3.5 fill-current text-rose-100" />
              </SurvivalBar>
              <SurvivalBar pct={hud.hunger} label="Yemek" barColor="bg-amber-500/85">
                <UtensilsCrossed className="h-3 w-3" strokeWidth={2.5} />
              </SurvivalBar>
              <SurvivalBar pct={hud.thirst} label="Su" barColor="bg-sky-500/85">
                <Droplets className="h-3.5 w-3.5 fill-current text-sky-100" />
              </SurvivalBar>
            </div>
          </div>

          {/* Clean Compact Objective / Route Strip */}
          {(navTarget && navRoute) || hud.activeMission || hud.dynamicEvent ? (
            <div className="flex flex-col items-start gap-1">
              {navTarget && navRoute && (
                <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/78 px-2 py-0.5 shadow">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-fuchsia-500 text-white">
                    <TurnIcon className="h-2.5 w-2.5" />
                  </span>
                  <span className="truncate text-[10px] sm:text-[11px] font-bold text-white">
                    {navRoute.nextTurn.instruction} · {navRoute.totalDistanceM}m
                  </span>
                  {!navTarget.isMission && onClearWaypoint && (
                    <button
                      type="button"
                      aria-label="Hedefi Kaldır"
                      onClick={onClearWaypoint}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              )}

              {hud.activeMission && (
                <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-400/35 bg-slate-950/82 px-2 py-0.5 shadow">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                    <MapPin className="h-2.5 w-2.5" />
                  </span>
                  <span className="truncate text-[10px] sm:text-[11px] font-bold text-amber-200">
                    {hud.activeMission.objectiveText}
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
                    className="shrink-0 rounded-full bg-white/10 hover:bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-slate-100 cursor-pointer"
                  >
                    İptal
                  </button>
                </div>
              )}

              {!hud.activeMission && hud.dynamicEvent && (
                <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-full border border-amber-400/40 bg-slate-950/82 px-2 py-0.5 shadow">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                    <Flag className="h-2.5 w-2.5" />
                  </span>
                  <span className="truncate text-[10px] sm:text-[11px] font-bold text-amber-200">
                    {hud.dynamicEvent.title} · +{hud.dynamicEvent.rewardMoney}₺
                  </span>
                  <button
                    type="button"
                    onClick={() => onAcceptDynamicEvent(hud.dynamicEvent!.missionId)}
                    className="shrink-0 rounded-full bg-amber-400 hover:bg-amber-300 px-2 py-0.5 text-[9px] font-extrabold text-slate-950 cursor-pointer"
                  >
                    Al
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {!hud.activeMission && hud.starterQuest && (
            <div className="pointer-events-none inline-flex max-w-full items-center gap-1.5 rounded-full border border-sky-400/40 bg-slate-950/82 px-2.5 py-0.5 shadow">
              <span className="font-mono-num text-[9.5px] font-extrabold text-sky-300">
                {hud.starterQuest.step}/{hud.starterQuest.total}
              </span>
              <span className="truncate text-[10px] sm:text-[11px] font-bold text-slate-100">
                {hud.starterQuest.label}
              </span>
              <span className="shrink-0 font-mono-num text-[9.5px] font-bold text-emerald-300">
                +{hud.starterQuest.rewardMoney}₺
              </span>
            </div>
          )}

          {hud.motoTaxi && (
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-xl border border-amber-400/50 bg-slate-950/90 px-2.5 py-1 shadow-lg">
              <span className="truncate text-[10px] sm:text-[11px] font-bold text-amber-200">
                Taksi ({hud.motoTaxi.phase === 'pickup' ? 'Alış' : 'Varış'}):{' '}
                {hud.motoTaxi.phase === 'pickup' ? hud.motoTaxi.pickupLabel : hud.motoTaxi.destLabel}{' '}
                · <span className="font-mono-num text-white">{hud.motoTaxi.distanceM} m</span> ·{' '}
                <span className="font-mono-num text-emerald-400">{hud.motoTaxi.fare} TL</span>
              </span>
              {onCancelMotoTaxi && (
                <button
                  type="button"
                  onClick={onCancelMotoTaxi}
                  className="shrink-0 rounded-lg bg-white/10 hover:bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-slate-100 cursor-pointer"
                >
                  İptal
                </button>
              )}
            </div>
          )}

          {hud.courierState && (
            <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border border-amber-400/60 bg-slate-950/92 px-2.5 py-1 shadow-lg">
              <span className="truncate text-[10px] sm:text-[11px] font-bold text-amber-200">
                Kurye ({hud.courierState.phase === 'pickup' ? 'Paket Al' : 'Teslim Et'}):{' '}
                {hud.courierState.phase === 'pickup'
                  ? hud.courierState.pickupLabel
                  : hud.courierState.destLabel}{' '}
                · <span className="font-mono-num text-white">{hud.courierState.distanceM} m</span> ·{' '}
                <span className="font-mono-num text-amber-300">{hud.courierState.timeRemainingSec}s</span> ·{' '}
                <span className="font-mono-num text-emerald-400">{hud.courierState.rewardMoney} ₺</span>
              </span>
            </div>
          )}

          {hud.heistState && (
            <div className="pointer-events-auto flex w-60 max-w-full flex-col gap-1 rounded-xl border border-rose-500/70 bg-slate-950/94 px-2.5 py-1.5 shadow-lg">
              <div className="flex items-center justify-between text-[10px] font-bold text-rose-200">
                <span className="truncate">{hud.heistState.title}</span>
                <span className="font-mono-num text-white">
                  {hud.heistState.phase === 'cracking'
                    ? `%${hud.heistState.progressPct}`
                    : `${hud.heistState.escapeDistM}/${hud.heistState.escapeRequiredM}m`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-[width] duration-100 ${
                    hud.heistState.phase === 'cracking' ? 'bg-amber-400' : 'bg-rose-500'
                  }`}
                  style={{
                    width: `${
                      hud.heistState.phase === 'cracking'
                        ? hud.heistState.progressPct
                        : Math.min(
                            100,
                            Math.round((hud.heistState.escapeDistM / Math.max(1, hud.heistState.escapeRequiredM)) * 100)
                          )
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {hud.gangState && (
            <div
              className="pointer-events-auto flex w-56 max-w-full flex-col gap-1 rounded-xl border bg-slate-950/92 px-2.5 py-1 shadow-lg"
              style={{ borderColor: hud.gangState.colorHex }}
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-100">
                <span className="truncate">{hud.gangState.name}</span>
                <span className="font-mono-num text-amber-300">
                  {hud.gangState.phase === 'raiding'
                    ? `Baskın %${hud.gangState.progressPct}`
                    : `+${hud.gangState.rewardMoney} ₺`}
                </span>
              </div>
              {hud.gangState.phase === 'raiding' && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-[width] duration-100"
                    style={{
                      width: `${hud.gangState.progressPct}%`,
                      backgroundColor: hud.gangState.colorHex,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {hud.inCar && hud.activeCarLabel && (
            <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-slate-950/90 px-2.5 py-1 text-[10px] font-bold text-sky-200 shadow-lg">
              <span>{hud.activeCarLabel}</span>
              <span className="text-slate-400">· E/F: İn</span>
            </div>
          )}

          {incomingCall && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-slate-950/95 px-3 py-1.5 shadow-xl">
              <div className="text-[11px] font-bold text-white">
                📞 {incomingCall.name} <span className="text-emerald-300">arıyor...</span>
              </div>
              {onAnswerIncomingCall && (
                <button
                  type="button"
                  onClick={onAnswerIncomingCall}
                  className="rounded-lg bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Aç
                </button>
              )}
              {onDeclineIncomingCall && (
                <button
                  type="button"
                  onClick={onDeclineIncomingCall}
                  className="rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-rose-500 cursor-pointer"
                >
                  Reddet
                </button>
              )}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Tidy Aligned Bar (Time/Level/Money + Compact Buttons) */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0 text-right">
          <div className="flex items-center gap-2 rounded-xl border border-white/16 bg-slate-950/76 px-2.5 py-1.5 shadow-lg">
            <div className="flex flex-col items-end leading-none">
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-200">
                <span className="text-amber-300">G{hud.dayNumber}</span>
                <span className="font-mono-num">{hud.timeLabel}</span>
                <span className="text-slate-400">·</span>
                <span>Sv.{hud.level}</span>
              </div>
              <div className="mt-0.5 font-display text-lg sm:text-[22px] font-extrabold tracking-wide leading-none text-[#4ade80]">
                ₺{hud.money.toLocaleString('tr-TR')}
              </div>
            </div>

            <div className="h-7 w-px bg-white/12" />

            <div className="flex items-center gap-1.5">
              {onOpenPhone && (
                <button
                  type="button"
                  onClick={onOpenPhone}
                  aria-label="Akıllı Telefonu Aç"
                  title="Telefon (N)"
                  className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-emerald-400/45 bg-slate-900/90 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 transition-all active:scale-95 cursor-pointer"
                >
                  <Smartphone className="h-4 w-4" />
                  {unreadMessages > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                      {unreadMessages}
                    </span>
                  )}
                </button>
              )}
              {onWhistle && (
                <button
                  type="button"
                  onClick={onWhistle}
                  aria-label="Güvercinlere Islık Çal"
                  title="Islık Çal (Y) — Güvercinleri uçur"
                  className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-sky-400/35 bg-slate-900/90 text-sky-300 hover:bg-sky-500/20 hover:text-sky-200 transition-all active:scale-95 cursor-pointer"
                >
                  <Feather className="h-4 w-4" />
                </button>
              )}
              {onToggleCharacterCard && (
                <button
                  type="button"
                  onClick={onToggleCharacterCard}
                  aria-label="Kara Cemil Karakter Bilgisi"
                  title="Kara Cemil Karakter Kartı (I)"
                  className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border transition-all active:scale-95 cursor-pointer ${
                    characterCardOpen
                      ? 'border-amber-300 bg-amber-500/85 text-slate-950'
                      : 'border-white/25 bg-slate-900/90 text-amber-200 hover:bg-slate-800'
                  }`}
                >
                  <UserRound className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenMenu('paused')}
                aria-label="Menü ve Duraklat"
                title="Menü / Duraklat"
                className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-white/25 bg-slate-900/90 text-white transition-all hover:bg-slate-800 active:scale-95 cursor-pointer"
              >
                <NotebookMenuIcon />
                {pendingUpdateVersion && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-slate-950 bg-amber-400"
                  />
                )}
              </button>
            </div>
          </div>

          {(hud.wantedStars > 0 || hud.zabitaAlert) && (
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold">
              {hud.wantedStars > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-400/45 bg-slate-950/82 px-2 py-0.5 text-rose-400">
                  <ShieldAlert className="h-3 w-3" />
                  {'★'.repeat(hud.wantedStars)}
                </span>
              )}
              {hud.zabitaAlert && (
                <div className="animate-pulse inline-flex items-center gap-1 rounded-full border border-rose-300/90 bg-rose-600/95 px-2.5 py-0.5 text-[10px] font-black tracking-wide text-white shadow-lg">
                  <ShieldAlert className="h-3 w-3 shrink-0 text-amber-200" />
                  <span>ZABITA!</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* TOAST NOTIFICATION */}
      {hud.notification && (
        <div className="pointer-events-none fixed top-16 sm:top-14 left-1/2 -translate-x-1/2 z-30 max-w-[82vw]">
          <div
            className={`rounded-full border px-3.5 py-1 text-[11px] sm:text-xs font-bold shadow-xl text-center transition-all duration-300 ${
              hud.notification.tone === 'success'
                ? 'border-emerald-300/80 bg-slate-950/92 text-emerald-200 ring-2 ring-emerald-400/35 scale-[1.03]'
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
            className="rounded-full border border-white/25 bg-slate-950/85 px-4 py-1.5 text-xs font-bold text-white shadow-xl hover:bg-slate-900 cursor-pointer"
          >
            Fotoğraf Modu · Çıkmak için P veya Dokun
          </button>
        </div>
      )}

      {/* LIVE BONUS BADGE */}
      {!hud.photoMode && hud.bonusBadge && (
        <div className="pointer-events-none fixed top-24 sm:top-22 left-1/2 -translate-x-1/2 z-30">
          <div className="flex items-center gap-1.5 rounded-full border border-amber-300/65 bg-slate-950/88 px-3 py-0.5 text-[11px] font-extrabold text-amber-200 shadow-xl">
            <span>{hud.bonusBadge.text}</span>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: Clean Compact Speedometer + Slim RPM/Fuel Bars */}
      <div className={`flex flex-col items-center gap-1 pb-2.5 sm:pb-3.5 safe-bottom ${hud.photoMode ? 'hidden' : ''}`}>
        {hud.onBike && (
          <div className="flex flex-col items-center gap-1">
            {(hud.inTaxi || hud.isBurnout || hud.isRevving || hud.isAeroTuck || hud.highBeamMode === 2 || hud.isStoppie || hud.isAirborne || hud.wheelieAngleDeg > 8 || hud.isDrifting || hud.bikeHealth < 35) && (
              <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold whitespace-nowrap">
                {hud.inTaxi && (
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-slate-950">TAKSİ</span>
                )}
                {!hud.inTaxi && hud.isAeroTuck && (
                  <span className="rounded bg-cyan-400 px-1.5 py-0.5 text-slate-950">YATIŞ</span>
                )}
                {!hud.inTaxi && hud.highBeamMode === 2 && (
                  <span className="rounded bg-sky-300 px-1.5 py-0.5 text-slate-950">UZUN</span>
                )}
                {!hud.inTaxi && hud.isAirborne && (
                  <span className="rounded bg-indigo-500 px-1.5 py-0.5 text-white">
                    {(hud.airtimeSec ?? 0).toFixed(1)}s
                  </span>
                )}
                {!hud.inTaxi && hud.isStoppie && (
                  <span className="rounded bg-rose-500 px-1.5 py-0.5 text-white">STOPPIE</span>
                )}
                {!hud.inTaxi && hud.isBurnout && (
                  <span className="rounded bg-orange-500 px-1.5 py-0.5 text-white">BURNOUT</span>
                )}
                {!hud.inTaxi && !hud.isBurnout && hud.isRevving && (
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-slate-950">
                    {hud.rpmRatio > 0.93 ? 'KESİCİ' : 'ARA GAZ'}
                  </span>
                )}
                {!hud.inTaxi && !hud.isBurnout && !hud.isRevving && hud.wheelieAngleDeg > 8 && (
                  <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-amber-300">
                    {hud.wheelieAngleDeg}°
                  </span>
                )}
                {!hud.inTaxi && !hud.isBurnout && hud.isDrifting && (
                  <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-sky-300">DRİFT</span>
                )}
                {!hud.inTaxi && hud.bikeHealth < 35 && (
                  <span className="rounded bg-rose-950/90 px-1.5 py-0.5 text-rose-300">
                    %{hud.bikeHealth}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-col items-center gap-0.5 rounded-2xl border border-white/14 bg-slate-950/58 px-3.5 py-1.5 shadow-lg">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono-num text-[30px] sm:text-[36px] font-extrabold leading-none text-white">
                  {hud.speedKmh}
                </span>
                <div className="flex flex-col leading-none">
                  <span className="text-[10px] font-black text-amber-300">
                    {hud.isRevving || hud.gear === 0 ? 'N' : `V${hud.gear}`}
                  </span>
                  <span className="text-[9px] font-bold text-slate-300">km/sa</span>
                </div>
              </div>

              <div
                aria-label="Motor Devri"
                className="h-1 w-24 sm:w-28 overflow-hidden rounded-full bg-slate-800/90"
              >
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    hud.rpmRatio > 0.9
                      ? 'bg-rose-500'
                      : hud.rpmRatio > 0.72
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, Math.round(hud.rpmRatio * 100)))}%` }}
                />
              </div>

              <div className="mt-0.5 flex items-center gap-1">
                <Fuel
                  className={`h-3 w-3 ${hud.fuel < 20 ? 'text-rose-400' : 'text-slate-200'}`}
                />
                <div className="h-1.5 w-20 sm:w-24 overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      hud.fuel < 20 ? 'bg-rose-400' : 'bg-white'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {!hud.onBike && (hud.comboCount ?? 0) > 0 && hud.comboLabel && (
          <div className="mb-2 flex items-center gap-2 rounded-full border-2 border-amber-300/90 bg-slate-950/82 px-3.5 py-1 shadow-xl">
            <span className="font-display text-lg font-black tracking-wide text-amber-300">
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
          <div className="hidden lg:[@media(hover:hover)_and_(pointer:fine)]:flex mb-1.5 items-center gap-2 rounded-xl border border-emerald-400/60 bg-slate-950/88 px-3 py-1.5 shadow-xl">
            <span className="rounded-md bg-emerald-500 px-2 py-0.5 font-mono-num text-xs font-black text-slate-950">
              E
            </span>
            <div className="leading-tight">
              <div className="text-xs font-extrabold text-white">{hud.interaction.actionLabel}</div>
              <div className="text-[10px] text-emerald-200/90">{hud.interaction.title}</div>
            </div>
          </div>
        )}

        <p className="hidden lg:[@media(hover:hover)_and_(pointer:fine)]:block text-[10px] font-medium text-white/70 hud-outline-sm">
          {hud.onBike
            ? 'WASD Sür · Q Ön Kaldır · X Yat · G Ara Gaz · Boşluk Kaydır · L Far · F Bin/İn · M Harita'
            : 'WASD Yürü · Shift Koş · Boşluk Zıpla · E Etkileşim · F Motora Bin · M Harita · C Kamera'}
        </p>
      </div>

      {/* Sitting Rest Indicator */}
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

      {/* Compact Kara Cemil Character Info Card */}
      {characterCardOpen && onToggleCharacterCard && !hud.photoMode && (
        <div className="pointer-events-auto fixed right-3 top-16 sm:right-4 sm:top-[68px] z-30 w-[264px] rounded-2xl border border-amber-300/35 bg-slate-950/92 p-3.5 text-slate-100 shadow-2xl safe-right">
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base font-extrabold tracking-wide text-amber-300 truncate">
                  {hud.characterName || KARA_CEMIL_PROFILE.nickname}
                </span>
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                  Sv.{hud.level}
                </span>
              </div>
              <p className="text-[10px] font-medium text-slate-400 truncate">
                {KARA_CEMIL_PROFILE.realName} · {KARA_CEMIL_PROFILE.age} · {KARA_CEMIL_PROFILE.role}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleCharacterCard}
              aria-label="Kapat"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-lg bg-slate-900/90 px-2 py-1.5">
              <div className="text-[9px] font-semibold text-slate-400">Para</div>
              <div className="font-mono-num font-extrabold text-emerald-400">
                ₺{hud.money.toLocaleString('tr-TR')}
              </div>
            </div>
            <div className="rounded-lg bg-slate-900/90 px-2 py-1.5">
              <div className="text-[9px] font-semibold text-slate-400">Mahalle İtibarı</div>
              <div className="flex items-center gap-1 font-mono-num font-extrabold text-amber-300">
                <Star className="h-3 w-3 fill-amber-300" />
                {hud.reputation ?? 25}
              </div>
            </div>
          </div>

          <div className="mt-2 space-y-1.5 text-[10px]">
            <div>
              <div className="flex justify-between text-slate-300">
                <span>Deneyim (XP)</span>
                <span className="font-mono-num font-bold text-sky-300">
                  {hud.xp} / {hud.nextLevelXp}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, Math.round((hud.xp / Math.max(1, hud.nextLevelXp)) * 100)))}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span>Sağlık</span>
                <span className="font-mono-num font-bold text-rose-300">%{Math.round(hud.health ?? 100)}</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-rose-400 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.health ?? 100)))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span>Yemek</span>
                <span className="font-mono-num font-bold text-amber-300">%{Math.round(hud.hunger)}</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.hunger)))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-300">
                <span>Su</span>
                <span className="font-mono-num font-bold text-sky-300">%{Math.round(hud.thirst)}</span>
              </div>
              <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.thirst)))}%` }}
                />
              </div>
            </div>
          </div>
        </div>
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

      {/* Active Empire Heist Progress Strip */}
      {hud.activeHeist && !hud.jail && (
        <div className="pointer-events-auto fixed top-16 left-1/2 z-30 w-[min(92vw,340px)] -translate-x-1/2 rounded-xl border border-rose-400/45 bg-slate-950/92 px-3 py-2 shadow-2xl">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-black text-rose-300 truncate">
              {hud.activeHeist.name} ({'★'.repeat(hud.activeHeist.heatStars)})
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono font-bold text-white">{hud.activeHeist.remainingSec}s</span>
              {onCancelHeist && (
                <button
                  type="button"
                  onClick={onCancelHeist}
                  className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  İptal
                </button>
              )}
            </div>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-200"
              style={{ width: `${hud.activeHeist.progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Jail / Nezarethane Overlay */}
      {hud.jail?.active && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/92 px-6 text-center backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/45 bg-slate-950 p-6 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/50 bg-amber-950/60 text-amber-400">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-wider text-amber-400">
              NEZARETHANE
            </h2>
            <p className="mt-2 text-sm text-slate-200">{hud.jail.reason}</p>
            <div className="mt-4 rounded-xl border border-white/10 bg-slate-900 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Kalan Süre</div>
              <div className="mt-0.5 font-mono text-3xl font-black text-white">
                {hud.jail.remainingSec} sn
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.jail.remainingSec / Math.max(1, hud.jail.totalSec)) * 100))}%`,
                  }}
                />
              </div>
            </div>
            {onPayBail && (
              <button
                type="button"
                onClick={onPayBail}
                disabled={hud.money < hud.jail.bailAmount}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                Kefalet Öde ({hud.jail.bailAmount.toLocaleString('tr-TR')} ₺)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Death & Respawn Overlay */}
      {hud.isDead && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/92 px-6 text-center">
          <div className="w-full max-w-sm rounded-2xl border border-rose-500/40 bg-slate-950 p-6 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/50 bg-rose-950/60 text-rose-400">
              <Heart className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-wider text-rose-400">
              ÖLDÜN
            </h2>
            <p className="mt-2 text-sm text-slate-200">
              {hud.deathCause || 'Mahallede zorlu bir an yaşadın ve bayıldın.'}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Hastanede iyileşip kaldığın yerden devam etmek için aşağıya dokun. (En fazla ₺150 tedavi ücreti)
            </p>
            <button
              type="button"
              onClick={onRespawn}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 hover:bg-rose-400 px-5 py-3 text-sm font-extrabold text-white shadow-lg transition-colors active:scale-95 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Yeniden Başla
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
