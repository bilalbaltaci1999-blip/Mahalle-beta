import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Bike,
  Camera,
  Volume2,
  Zap,
} from 'lucide-react';
import { InputState, SteeringControlStyle, TurnSignalState } from '../game/types';

interface MobileControlsProps {
  onBike: boolean;
  nearBike: boolean;
  headlightOn: boolean;
  turnSignal: TurnSignalState;
  hasInteraction: boolean;
  interactionLabel: string;
  steeringControlStyle?: SteeringControlStyle;
  onTouchInput: (partial: Partial<InputState>) => void;
  onAction: (
    action: 'horn' | 'interact' | 'mount' | 'headlight' | 'camera' | 'signal_left' | 'signal_right'
  ) => void;
}

/* Custom crisp icons matching classic mobile motorcycle control layout */
const GasPedalIcon: React.FC = () => (
  <svg viewBox="0 0 24 32" className="h-7 w-5 fill-current" aria-hidden="true">
    <rect x="4" y="2" width="16" height="28" rx="4" />
    <rect x="7" y="7" width="10" height="2.2" rx="1" fill="#064e3b" />
    <rect x="7" y="12" width="10" height="2.2" rx="1" fill="#064e3b" />
    <rect x="7" y="17" width="10" height="2.2" rx="1" fill="#064e3b" />
    <rect x="7" y="22" width="10" height="2.2" rx="1" fill="#064e3b" />
  </svg>
);

const BrakePedalIcon: React.FC = () => (
  <svg viewBox="0 0 30 22" className="h-4.5 w-6 fill-current" aria-hidden="true">
    <rect x="2" y="3" width="26" height="16" rx="4" />
    <rect x="6" y="7" width="18" height="2.2" rx="1" fill="#4c0519" />
    <rect x="6" y="12.5" width="18" height="2.2" rx="1" fill="#4c0519" />
  </svg>
);

const WheelieIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="4" y1="23" x2="24" y2="23" />
    <circle cx="9" cy="19.5" r="3" />
    <circle cx="21.5" cy="10.5" r="2.8" />
    <path d="M9 19.5L13 13l5-1 3.5-1.5" />
    <path d="M12.5 13.5l2.5-4.5 3.5 1.5" />
    <circle cx="15" cy="6.5" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

const HandbrakeIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="14" cy="14" r="7" />
    <path d="M5 8.5a11 11 0 0 0 0 11" />
    <path d="M23 8.5a11 11 0 0 1 0 11" />
    <text x="14" y="17.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="10" fontWeight="800" fontFamily="sans-serif">
      P
    </text>
  </svg>
);

const HeadlightIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 8c4.5 0 7.5 2.5 7.5 6s-3 6-7.5 6V8z" fill="currentColor" fillOpacity="0.85" />
    <line x1="20.5" y1="9.5" x2="24.5" y2="8.5" />
    <line x1="21" y1="14" x2="25" y2="14" />
    <line x1="20.5" y1="18.5" x2="24.5" y2="19.5" />
  </svg>
);

const DismountIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 6h8a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18 22h-8" />
    <line x1="5" y1="14" x2="15" y2="14" />
    <polyline points="11.5 10.5 15 14 11.5 17.5" />
  </svg>
);

export const MobileControls: React.FC<MobileControlsProps> = ({
  onBike,
  nearBike,
  headlightOn,
  turnSignal,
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
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1 left .. +1 right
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
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-3.5 sm:pb-4 safe-bottom safe-left safe-right">
      {/* Bottom-Left: Clean Steer Capsule/Joystick + Compact Signals */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        {onBike && (
          <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/40 p-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => onAction('signal_left')}
              aria-label="Sol Sinyal"
              title="Sol Sinyal"
              className={`flex h-8 w-10 items-center justify-center rounded-full border text-xs font-bold active:scale-95 transition-transform ${
                turnSignal === 'left'
                  ? 'border-emerald-400 bg-emerald-500/35 text-emerald-200 animate-pulse'
                  : 'border-white/20 bg-slate-950/55 text-white/85'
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
              className={`flex h-8 w-10 items-center justify-center rounded-full border text-xs font-bold active:scale-95 transition-transform ${
                turnSignal === 'right'
                  ? 'border-emerald-400 bg-emerald-500/35 text-emerald-200 animate-pulse'
                  : 'border-white/20 bg-slate-950/55 text-white/85'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M9 5l7 7-7 7V5z" />
              </svg>
            </button>
          </div>
        )}

        {onBike && steeringControlStyle === 'buttons' ? (
          <div
            ref={steerBarRef}
            aria-label="Motosiklet Yönlendirme"
            className="touch-none-zone relative flex h-15 w-38 sm:h-16 sm:w-44 items-center justify-between rounded-full border border-white/25 bg-slate-950/50 backdrop-blur-sm px-2 shadow-lg"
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
          >
            <div
              className={`pointer-events-none flex h-11 w-15 sm:w-16 items-center justify-center rounded-full transition-colors ${
                steerSide === -1 ? 'bg-white/25 text-white' : 'text-slate-200/90'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
                <path d="M16 5L6 12l10 7V5z" />
              </svg>
            </div>
            <div className="pointer-events-none h-7 w-px bg-white/25" />
            <div
              className={`pointer-events-none flex h-11 w-15 sm:w-16 items-center justify-center rounded-full transition-colors ${
                steerSide === 1 ? 'bg-white/25 text-white' : 'text-slate-200/90'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
                <path d="M8 5l10 7-10 7V5z" />
              </svg>
            </div>
          </div>
        ) : (
          <div
            ref={stickRef}
            className={`touch-none-zone relative h-28 w-28 sm:h-32 sm:w-32 rounded-full border bg-slate-950/50 backdrop-blur-sm flex items-center justify-center ${
              knob.active ? 'border-amber-400/60' : 'border-white/20'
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
          >
            <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
            <div
              className={`pointer-events-none h-12 w-12 rounded-full border border-amber-400/80 bg-slate-800/95 shadow-lg ${
                knob.active ? '' : 'transition-transform duration-150'
              }`}
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px) scale(${knob.active ? 1.06 : 1})`,
              }}
            />
          </div>
        )}
      </div>

      {/* Bottom-Right: Simplified, Spacious Motorcycle Controls */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {hasInteraction && (
          <button
            type="button"
            onClick={() => onAction('interact')}
            className="min-h-[40px] rounded-full border border-emerald-400/70 bg-emerald-600/92 px-4 py-1.5 text-xs font-bold text-white shadow-lg active:scale-95 transition-transform whitespace-nowrap"
          >
            {interactionLabel}
          </button>
        )}

        {onBike ? (
          <div className="flex flex-col items-end gap-2">
            {/* Slim single-row utility bar: Dismount, Headlight, Horn, Camera */}
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/40 p-1 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => onAction('mount')}
                aria-label="Motordan İn"
                title="İn"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/45 bg-slate-950/55 text-white active:scale-95 transition-transform"
              >
                <DismountIcon />
              </button>
              <button
                type="button"
                onClick={() => onAction('headlight')}
                aria-label="Far"
                title="Far"
                className={`flex h-9 w-9 items-center justify-center rounded-full border active:scale-95 transition-transform ${
                  headlightOn
                    ? 'border-sky-300 bg-sky-500/30 text-sky-200'
                    : 'border-white/30 bg-slate-950/55 text-white/80'
                }`}
              >
                <HeadlightIcon />
              </button>
              <button
                type="button"
                onClick={() => onAction('horn')}
                aria-label="Korna"
                title="Korna"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-slate-950/55 text-white/90 active:scale-95 transition-transform"
              >
                <Volume2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('camera')}
                aria-label="Kamera Değiştir"
                title="Kamera"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-slate-950/55 text-white/90 active:scale-95 transition-transform"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            {/* Clean Stunt Row */}
            <div className="flex items-center gap-3 pr-1">
              <button
                type="button"
                {...holdButton('drift')}
                aria-label="Kaydırma / El Freni"
                title="Kaydırma"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-amber-400/85 bg-slate-950/50 text-amber-300 active:bg-amber-400/25 active:scale-95 transition-transform"
              >
                <HandbrakeIcon />
              </button>
              <button
                type="button"
                {...holdButton('wheelie')}
                aria-label="Tek Teker"
                title="Tek Teker (Basılı Tut)"
                className="touch-none-zone flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/80 bg-slate-950/50 text-white active:bg-emerald-500/30 active:border-emerald-300 active:scale-95 transition-transform"
              >
                <WheelieIcon />
              </button>
            </div>

            {/* Primary Comfortable Pedals: Brake & Gas */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                {...holdButton('brake')}
                aria-label="Fren"
                title="Fren"
                className="touch-none-zone flex h-14 w-14 sm:h-15 sm:w-15 items-center justify-center rounded-full border-2 border-rose-400/85 bg-slate-950/50 text-rose-200 active:bg-rose-500/35 active:scale-95 transition-transform"
              >
                <BrakePedalIcon />
              </button>
              <button
                type="button"
                {...holdButton('throttle')}
                aria-label="Gaz"
                title="Gaz"
                className="touch-none-zone flex h-16 w-16 sm:h-[68px] sm:w-[68px] items-center justify-center rounded-full border-2 border-emerald-400/90 bg-slate-950/50 text-emerald-100 shadow-lg active:bg-emerald-500/35 active:scale-95 transition-transform"
              >
                <GasPedalIcon />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAction('camera')}
                aria-label="Kamera Sıfırla"
                title="Kamera"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-slate-950/45 text-white active:scale-95 transition-transform"
              >
                <Camera className="h-4 w-4" />
              </button>
              {nearBike && (
                <button
                  type="button"
                  onClick={() => onAction('mount')}
                  aria-label="Motora Bin"
                  title="Bin"
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-400/80 bg-slate-950/50 text-amber-300 active:scale-95 transition-transform"
                >
                  <Bike className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="flex items-end gap-2.5">
              <button
                type="button"
                {...holdButton('sprint')}
                aria-label="Koş"
                title="Koş"
                className="touch-none-zone flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/55 bg-slate-950/45 text-white active:bg-white/20 active:scale-95 transition-transform"
              >
                <Zap className="h-5 w-5" />
              </button>
              <button
                type="button"
                {...holdButton('jump')}
                aria-label="Zıpla"
                title="Zıpla"
                className="touch-none-zone flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-400/85 bg-slate-950/45 text-amber-200 shadow-lg active:bg-amber-500/30 active:scale-95 transition-transform"
              >
                <ArrowUp className="h-6 w-6" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
