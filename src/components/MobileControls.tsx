import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Bike,
  Camera,
  Cigarette,
  CircleDot,
  Flame,
  Sparkles,
  Volume2,
  Wind,
  Zap,
} from 'lucide-react';
import { CameraMode, InputState, SteeringControlStyle, TurnSignalState } from '../game/types';

interface MobileControlsProps {
  onBike: boolean;
  nearBike: boolean;
  isSmoking?: boolean;
  isAeroTuck?: boolean;
  headlightOn: boolean;
  turnSignal: TurnSignalState;
  cameraMode?: CameraMode;
  hasInteraction: boolean;
  interactionLabel: string;
  steeringControlStyle?: SteeringControlStyle;
  onTouchInput: (partial: Partial<InputState>) => void;
  onAction: (
    action: 'horn' | 'interact' | 'mount' | 'headlight' | 'camera' | 'signal_left' | 'signal_right' | 'punch' | 'kick' | 'smoke' | 'puff' | 'smoke_ring' | 'ash_flick' | 'aero_tuck'
  ) => void;
}

/* Crisp custom icons matching the clean radial translucent control style */
const GasPedalIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="h-9 w-9 sm:h-10 sm:w-10" fill="none" aria-hidden="true">
    <path
      d="M21 6h5v10l-3 3"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M11 20.5L23.5 16a2 2 0 0 1 2.6 1.4l2 8.2a2 2 0 0 1-1.9 2.4H12.5a2 2 0 0 1-2-1.8l-.5-3.6a2.1 2.1 0 0 1 1-2.1Z"
      fill="currentColor"
    />
    <line x1="14.5" y1="22.5" x2="22.5" y2="20" stroke="#052e16" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="15" y1="25.5" x2="23.5" y2="23.2" stroke="#052e16" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const BrakePedalIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="h-8 w-8 sm:h-9 sm:w-9" fill="none" aria-hidden="true">
    <rect x="16" y="6" width="4" height="11" rx="2" fill="currentColor" />
    <rect x="9" y="16" width="18" height="13" rx="3.2" fill="currentColor" />
    <circle cx="13.5" cy="20.5" r="1.4" fill="#450a0a" />
    <circle cx="18" cy="20.5" r="1.4" fill="#450a0a" />
    <circle cx="22.5" cy="20.5" r="1.4" fill="#450a0a" />
    <circle cx="15.8" cy="24.5" r="1.4" fill="#450a0a" />
    <circle cx="20.3" cy="24.5" r="1.4" fill="#450a0a" />
  </svg>
);

const HandbrakeLeverIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" aria-hidden="true">
    <rect x="6" y="12" width="14" height="4.5" rx="2" fill="currentColor" />
    <path d="M18 14.2h6.5a2 2 0 0 1 0 4H18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M14 16.5l7.5 3.5a1.8 1.8 0 0 1-1.3 3.3l-8.2-3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="10" cy="14.2" r="1.3" fill="#422006" />
    <circle cx="17" cy="14.2" r="1.3" fill="#422006" />
  </svg>
);

const WheelieBikeIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-7 sm:w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.5" cy="22.5" r="3.6" />
    <circle cx="23.5" cy="12" r="3.1" />
    <path d="M9.5 22.5l5-7.5 5.5-2 3.5-1" />
    <path d="M14.5 15l2.5-5.5 3.5 1.5" />
    <circle cx="17.2" cy="7.2" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

const HeadlightBeamIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" aria-hidden="true">
    <path d="M17 9c-4.4 0-8 3.1-8 7s3.6 7 8 7V9z" fill="currentColor" />
    <line x1="20.5" y1="11" x2="25.5" y2="9.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <line x1="21" y1="16" x2="26.5" y2="16" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <line x1="20.5" y1="21" x2="25.5" y2="22.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

const DismountRiderIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="10" cy="22" r="3.1" />
    <circle cx="23" cy="22" r="3.1" />
    <path d="M10 22l4.5-6h6l2.5 6" />
    <path d="M16.5 16l2.5-6.5" />
    <circle cx="16.5" cy="7.5" r="1.9" fill="currentColor" stroke="none" />
    <polyline points="8.5 13 12 13 12 9.5" />
  </svg>
);

const PunchFistIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 17v-4a2 2 0 0 1 4 0v2m0-4a2 2 0 0 1 4 0v4m0-3a2 2 0 0 1 4 0v3m0-1.5a1.8 1.8 0 0 1 3.6 0V19a6 6 0 0 1-6 6H14a5.5 5.5 0 0 1-5-3.3L7.2 18a1.9 1.9 0 0 1 3.3-1.8" fill="currentColor" fillOpacity="0.18" />
    <line x1="12" y1="20" x2="20" y2="20" />
  </svg>
);

const KickBootIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 8l3 9-4 5 11.5 2a2.5 2.5 0 0 0 2.7-1.6l.5-1.5a2 2 0 0 0-1.5-2.5L17 16.5 15 8z" fill="currentColor" fillOpacity="0.22" />
    <path d="M25 11l3-1M26 15l3 1" strokeWidth="1.9" />
  </svg>
);

export const MobileControls: React.FC<MobileControlsProps> = ({
  onBike,
  nearBike,
  isSmoking = false,
  isAeroTuck = false,
  headlightOn,
  turnSignal,
  cameraMode = 'third',
  hasInteraction,
  interactionLabel,
  steeringControlStyle = 'buttons',
  onTouchInput,
  onAction,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const steerBarRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const [steerSide, setSteerSide] = useState<-1 | 0 | 1>(0);
  const activePointerId = useRef<number | null>(null);
  const steerPointerId = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    const clampedDist = Math.min(dist, maxR);
    const norm = Math.max(0, clampedDist / maxR - 0.06) / 0.94;
    const dirX = dist > 0.001 ? dx / clampedDist : 0;
    const dirY = dist > 0.001 ? dy / clampedDist : 0;

    setKnob({ x: dx, y: dy, active: true });
    onTouchInput({
      moveX: dirX * norm,
      moveY: -dirY * norm,
    });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onTouchInput({ moveX: 0, moveY: 0 });
  };

  const updateSteerBar = (clientX: number) => {
    const el = steerBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    if (Math.abs(rel) < 0.08) {
      setSteerSide(0);
      onTouchInput({ moveX: 0 });
      return;
    }
    const dir = rel < 0 ? -1 : 1;
    setSteerSide(dir);
    onTouchInput({ moveX: dir });
  };

  const resetSteerBar = () => {
    steerPointerId.current = null;
    setSteerSide(0);
    onTouchInput({ moveX: 0 });
  };

  const holdButton = (field: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      onTouchInput({ [field]: true });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchInput({ [field]: false });
    },
    onPointerCancel: () => {
      onTouchInput({ [field]: false });
    },
    onLostPointerCapture: () => {
      onTouchInput({ [field]: false });
    },
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3.5 pb-3.5 sm:px-5 sm:pb-4 safe-bottom safe-left safe-right">
      {/* BOTTOM-LEFT: Clean Translucent Steering Pill + Subtle Signal Buttons */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        {onBike && (
          <div className="flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={() => onAction('signal_left')}
              aria-label="Sol Sinyal"
              title="Sol Sinyal"
              className={`flex h-7 w-9 items-center justify-center rounded-full border active:scale-95 transition-transform ${
                turnSignal === 'left'
                  ? 'border-emerald-300 bg-emerald-600/70 text-white'
                  : 'border-white/30 bg-slate-950/58 text-white/80'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M15 5l-7 7 7 7V5z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => onAction('signal_right')}
              aria-label="Sağ Sinyal"
              title="Sağ Sinyal"
              className={`flex h-7 w-9 items-center justify-center rounded-full border active:scale-95 transition-transform ${
                turnSignal === 'right'
                  ? 'border-emerald-300 bg-emerald-600/70 text-white'
                  : 'border-white/30 bg-slate-950/58 text-white/80'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M9 5l7 7-7 7V5z" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => onAction('aero_tuck')}
              aria-label="Yatış Modu"
              title="Yatış Modu (X · +%12 Hız)"
              className={`flex h-7 items-center justify-center rounded-full border px-2.5 text-[10px] font-black tracking-wide active:scale-95 transition-transform ${
                isAeroTuck
                  ? 'border-cyan-300 bg-cyan-500/85 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.6)]'
                  : 'border-white/30 bg-slate-950/58 text-white/85'
              }`}
            >
              YAT
            </button>
            <button
              type="button"
              {...holdButton('turbo')}
              aria-label="Turbo"
              title="Turbo (Shift Basılı Tut)"
              className="touch-none-zone flex h-7 items-center justify-center rounded-full border border-fuchsia-300/80 bg-fuchsia-700/60 px-2.5 text-[10px] font-black tracking-wide text-white active:bg-fuchsia-500 active:scale-95 transition-transform"
            >
              TURBO
            </button>
          </div>
        )}

        {onBike && steeringControlStyle === 'buttons' ? (
          <div
            ref={steerBarRef}
            aria-label="Motosiklet Yönlendirme"
            className="touch-none-zone relative flex h-[56px] w-[132px] sm:h-[70px] sm:w-[172px] items-center justify-between rounded-full border border-white/25 bg-slate-950/58 px-1.5 sm:px-2 shadow-lg"
            onPointerDown={(e) => {
              e.preventDefault();
              steerPointerId.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
              updateSteerBar(e.clientX);
            }}
            onPointerMove={(e) => {
              if (steerPointerId.current === e.pointerId) {
                updateSteerBar(e.clientX);
              }
            }}
            onPointerUp={(e) => {
              if (steerPointerId.current === e.pointerId) {
                resetSteerBar();
              }
            }}
            onPointerCancel={resetSteerBar}
            onLostPointerCapture={resetSteerBar}
          >
            <div
              className={`pointer-events-none flex h-12 w-16 sm:h-14 sm:w-18 items-center justify-center rounded-full transition-colors ${
                steerSide === -1 ? 'bg-white/25 text-white' : 'text-white/90'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current drop-shadow-[0_1px_3px_rgba(2,6,23,0.85)]" aria-hidden="true">
                <path d="M16 5L5 12l11 7-2.6-7L16 5z" />
              </svg>
            </div>
            <div className="pointer-events-none h-8 w-px bg-white/45" />
            <div
              className={`pointer-events-none flex h-12 w-16 sm:h-14 sm:w-18 items-center justify-center rounded-full transition-colors ${
                steerSide === 1 ? 'bg-white/25 text-white' : 'text-white/90'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current drop-shadow-[0_1px_3px_rgba(2,6,23,0.85)]" aria-hidden="true">
                <path d="M8 5l11 7-11 7 2.6-7L8 5z" />
              </svg>
            </div>
          </div>
        ) : (
          <div
            ref={stickRef}
            className={`touch-none-zone relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border bg-slate-950/60 flex items-center justify-center ${
              knob.active ? 'border-amber-300/75' : 'border-white/30'
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              activePointerId.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (activePointerId.current === e.pointerId) {
                updateStick(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (activePointerId.current === e.pointerId) {
                resetStick();
              }
            }}
            onPointerCancel={resetStick}
            onLostPointerCapture={resetStick}
          >
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/15" />
            <div
              className={`pointer-events-none h-12 w-12 rounded-full border-2 border-white/80 bg-slate-900/75 shadow-lg ${
                knob.active ? '' : 'transition-transform duration-150'
              }`}
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px) scale(${knob.active ? 1.06 : 1})`,
              }}
            />
          </div>
        )}
      </div>

      {/* BOTTOM-RIGHT: Clean Radial Translucent Action Arc */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {hasInteraction && (
          <button
            type="button"
            onClick={() => onAction('interact')}
            className="min-h-[38px] rounded-full border border-emerald-300/80 bg-emerald-600/90 px-4 py-1 text-xs font-extrabold text-white shadow-lg active:scale-95 transition-transform whitespace-nowrap"
          >
            {interactionLabel}
          </button>
        )}

        {onBike ? (
          <div className="relative h-[152px] w-[172px] sm:h-[192px] sm:w-[224px]">
            {/* Upper-Left Utility: Camera */}
            <button
              type="button"
              onClick={() => onAction('camera')}
              aria-label="Kamera Değiştir"
              title={cameraMode === 'first' ? 'Üçüncü Şahıs' : 'Birinci Şahıs'}
              className={`absolute top-[12px] left-0 flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full border shadow-md active:scale-95 transition-transform ${
                cameraMode === 'first'
                  ? 'border-amber-300/90 bg-amber-500/80 text-slate-950'
                  : 'border-white/40 bg-slate-950/60 text-white/90'
              }`}
            >
              <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>

            {/* Upper-Center: Dismount */}
            <button
              type="button"
              onClick={() => onAction('mount')}
              aria-label="Motordan İn"
              title="Motordan İn"
              className="absolute top-0 left-[42px] sm:left-[60px] flex h-9 w-9 sm:h-[50px] sm:w-[50px] items-center justify-center rounded-full border-2 border-white/85 bg-slate-950/60 text-white shadow-lg active:scale-95 transition-transform"
            >
              <DismountRiderIcon />
            </button>

            {/* Upper-Right: Headlight */}
            <button
              type="button"
              onClick={() => onAction('headlight')}
              aria-label="Far"
              title="Far"
              className={`absolute top-0 right-[18px] sm:right-[28px] flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 shadow-lg active:scale-95 transition-transform ${
                headlightOn
                  ? 'border-sky-300/95 bg-sky-600/50 text-sky-100'
                  : 'border-white/55 bg-slate-950/60 text-white/80'
              }`}
            >
              <HeadlightBeamIcon />
            </button>

            {/* Mid-Left Utility: Horn */}
            <button
              type="button"
              onClick={() => onAction('horn')}
              aria-label="Korna"
              title="Korna"
              className="absolute top-[56px] sm:top-[76px] left-[2px] sm:left-[6px] flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/45 bg-slate-950/60 text-white/90 shadow-md active:scale-95 transition-transform"
            >
              <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>

            {/* Mid-Center: Handbrake / Drift */}
            <button
              type="button"
              {...holdButton('drift')}
              aria-label="Kaydırma / El Freni"
              title="Kaydırma"
              className="touch-none-zone absolute top-[48px] sm:top-[68px] left-[44px] sm:left-[66px] flex h-10 w-10 sm:h-[50px] sm:w-[50px] items-center justify-center rounded-full border-2 border-amber-300/90 bg-slate-950/62 text-amber-200 shadow-lg active:bg-amber-400/35 active:scale-95 transition-transform"
            >
              <HandbrakeLeverIcon />
            </button>

            {/* Mid-Right: Wheelie (ÖN KALDIR) */}
            <button
              type="button"
              {...holdButton('wheelie')}
              aria-label="Ön Kaldır"
              title="Ön Kaldır (Q · Basılı Tut)"
              className="touch-none-zone absolute top-[38px] sm:top-[50px] right-0 flex h-[44px] w-[44px] sm:h-[56px] sm:w-[56px] flex-col items-center justify-center rounded-full border-2 border-emerald-300/90 bg-emerald-600/48 text-emerald-100 shadow-lg active:bg-emerald-400/55 active:scale-95 transition-transform"
            >
              <WheelieBikeIcon />
              <span className="text-[7px] font-black leading-none tracking-tight -mt-0.5">KALDIR</span>
            </button>

            {/* Bottom-Left Utility: Ara Gaz / Kesici */}
            <button
              type="button"
              {...holdButton('rev')}
              aria-label="Ara Gaz"
              title="Ara Gaz (Basılı Tut)"
              className="touch-none-zone absolute bottom-[4px] left-0 flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full border-2 border-orange-400/90 bg-orange-950/62 text-orange-200 shadow-lg active:bg-orange-500/55 active:scale-95 transition-transform"
            >
              <Flame className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" />
            </button>

            {/* Bottom-Left Primary: Brake Pedal */}
            <button
              type="button"
              {...holdButton('brake')}
              aria-label="Fren"
              title="Fren"
              className="touch-none-zone absolute bottom-0 left-[40px] sm:left-[58px] flex h-[50px] w-[50px] sm:h-[64px] sm:w-[64px] items-center justify-center rounded-full border-2 border-rose-400/95 bg-rose-950/58 text-white shadow-lg active:bg-rose-500/50 active:scale-95 transition-transform"
            >
              <BrakePedalIcon />
            </button>

            {/* Bottom-Right Primary: Gas Pedal */}
            <button
              type="button"
              {...holdButton('throttle')}
              aria-label="Gaz"
              title="Gaz"
              className="touch-none-zone absolute bottom-0 right-0 flex h-[60px] w-[60px] sm:h-[76px] sm:w-[76px] items-center justify-center rounded-full border-2 border-emerald-400/95 bg-emerald-950/60 text-white shadow-xl active:bg-emerald-500/50 active:scale-95 transition-transform"
            >
              <GasPedalIcon />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2">
            {/* Upper Row: Camera, Mount (when near bike), Kick, Punch */}
            <div className="flex items-center gap-2">
              {nearBike && (
                <button
                  type="button"
                  onClick={() => onAction('mount')}
                  aria-label="Motora Bin"
                  title="Bin"
                  className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 border-emerald-300/95 bg-emerald-600/60 text-white shadow-lg active:scale-95 transition-transform"
                >
                  <Bike className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onAction('camera')}
                aria-label="Kamera Değiştir"
                title={cameraMode === 'first' ? 'Üçüncü Şahıs' : 'Birinci Şahıs'}
                className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border shadow-md active:scale-95 transition-transform ${
                  cameraMode === 'first'
                    ? 'border-amber-300/90 bg-amber-500/80 text-slate-950'
                    : 'border-white/55 bg-slate-950/62 text-white'
                }`}
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onAction('kick');
                }}
                aria-label="Tekme At"
                title="Tekme (K)"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-rose-400/95 bg-rose-950/64 text-rose-100 shadow-lg active:bg-rose-500/55 active:scale-95 transition-transform"
              >
                <KickBootIcon />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onAction('punch');
                }}
                aria-label="Yumruk At"
                title="Yumruk (J)"
                className="touch-none-zone flex h-12 w-12 sm:h-13 sm:w-13 items-center justify-center rounded-full border-2 border-amber-300/95 bg-amber-950/64 text-amber-100 shadow-lg active:bg-amber-500/55 active:scale-95 transition-transform"
              >
                <PunchFistIcon />
              </button>
            </div>

            {/* Bottom Row: Smoke toggle, Sprint, Jump */}
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => onAction('smoke')}
                aria-label={isSmoking ? 'Sigarayı Söndür' : 'Sigara Yak'}
                title={isSmoking ? 'Sigarayı Söndür (T)' : 'Sigara Yak (T)'}
                className={`flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 shadow-lg active:scale-95 transition-transform ${
                  isSmoking
                    ? 'border-orange-300 bg-orange-600/80 text-white'
                    : 'border-white/55 bg-slate-950/62 text-white'
                }`}
              >
                <Cigarette className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
              </button>
              <button
                type="button"
                {...holdButton('sprint')}
                aria-label="Koş"
                title="Koş"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-white/75 bg-slate-950/62 text-white shadow-lg active:bg-white/25 active:scale-95 transition-transform"
              >
                <Zap className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </button>
              <button
                type="button"
                {...holdButton('jump')}
                aria-label="Zıpla"
                title="Zıpla"
                className="touch-none-zone flex h-[56px] w-[56px] sm:h-[62px] sm:w-[62px] items-center justify-center rounded-full border-2 border-emerald-400/95 bg-emerald-950/62 text-white shadow-xl active:bg-emerald-500/50 active:scale-95 transition-transform"
              >
                <ArrowUp className="h-6 w-6 sm:h-7 sm:w-7" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM-CENTER SMOKING MICRO-DOCK: Equal circular glass buttons, zero center-screen clutter */}
      {!onBike && isSmoking && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center pb-2.5 sm:pb-3.5 safe-bottom">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/18 bg-slate-950/60 px-2.5 py-1.5 shadow-xl">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onAction('ash_flick');
              }}
              aria-label="Kül Çırp"
              title="Kül Çırp (B)"
              className="touch-none-zone flex h-10 w-10 items-center justify-center rounded-full border border-slate-300/70 bg-slate-900/80 text-slate-100 active:scale-95 transition-transform"
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              {...holdButton('inhale')}
              aria-label="Nefes Çek (Basılı Tut)"
              title="Nefes Çek (Y Basılı Tut)"
              className="touch-none-zone flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-300 bg-amber-600/80 text-white shadow-lg active:bg-amber-500 active:scale-95 transition-transform"
            >
              <Wind className="h-4 w-4" />
              <span className="text-[9px] font-extrabold leading-none mt-0.5">Çek</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onAction('smoke_ring');
              }}
              aria-label="Duman Çemberi"
              title="Duman Çemberi (U)"
              className="touch-none-zone flex h-10 w-10 items-center justify-center rounded-full border-2 border-sky-300/90 bg-sky-700/70 text-white active:bg-sky-500 active:scale-95 transition-transform"
            >
              <CircleDot className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
