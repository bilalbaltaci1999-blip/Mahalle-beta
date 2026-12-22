import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Bike,
  Camera,
  Cigarette,
  CircleDot,
  Hand,
  Package,
  Smartphone,
  Sparkles,
  Volume2,
  Wind,
  Zap,
} from 'lucide-react';
import { CameraMode, InputState, SteeringControlStyle } from '../game/types';

interface MobileControlsProps {
  onBike: boolean;
  nearBike: boolean;
  isSmoking?: boolean;
  isAeroTuck?: boolean;
  activeGesture?: string | null;
  headlightOn: boolean;
  cameraMode?: CameraMode;
  hasInteraction: boolean;
  interactionLabel: string;
  steeringControlStyle?: SteeringControlStyle;
  onTouchInput: (partial: Partial<InputState>) => void;
  onAction: (
    action: 'horn' | 'interact' | 'mount' | 'headlight' | 'camera' | 'punch' | 'kick' | 'smoke' | 'puff' | 'smoke_ring' | 'ash_flick' | 'aero_tuck' | 'wave' | 'phone' | 'carry'
  ) => void;
}

/* Crisp custom icon-only SVGs for bike controls */
const GasPedalIcon: React.FC = () => (
  <svg viewBox="0 0 36 36" className="h-8 w-8 sm:h-9 sm:w-9" fill="none" aria-hidden="true">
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
  <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" fill="none" aria-hidden="true">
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
  <svg viewBox="0 0 32 32" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="15" cy="14" r="6.5" />
    <circle cx="15" cy="14" r="2.2" fill="currentColor" stroke="none" />
    <path d="M9.5 22c-1.8 1.4-2.5 2.8-1 4.2M20.5 22c1.8 1.4 2.5 2.8 1 4.2M15 22.8v3.6" strokeWidth="2" />
  </svg>
);

const WheelieBikeIcon: React.FC = () => (
  <svg viewBox="0 0 34 34" className="h-6 w-6 sm:h-7 sm:w-7" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.5" cy="23.5" r="3.9" />
    <circle cx="24.2" cy="12" r="3.2" />
    <path d="M9.5 23.5l5.4-7.4 5.6-2.4 3.7-1.7" />
    <path d="M14.8 15.8l2.8-5.6 3.5 1.8" />
    <circle cx="17.8" cy="7.2" r="1.7" fill="currentColor" stroke="none" />
    <path d="M26 23a10 10 0 0 0 2.2-6.5" strokeWidth="1.9" />
    <polyline points="25.5 18.6 28.2 16 30.2 18.9" strokeWidth="1.9" />
  </svg>
);

const AeroTuckIcon: React.FC = () => (
  <svg viewBox="0 0 36 32" className="h-5 w-6 sm:h-6 sm:w-7" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9.5" cy="22.5" r="3.4" />
    <circle cx="26.5" cy="22.5" r="3.4" />
    <path d="M9.5 22.5h17" />
    <path d="M11.5 18.5l6.5-2.6h6.5l2 6.6" />
    <path d="M13 14.2c3.5-2.2 7.8-2.4 11.2-.2" strokeWidth="2.4" />
    <circle cx="25.6" cy="13.2" r="2.1" fill="currentColor" stroke="none" />
    <path d="M3 10.5h7M2 15h6M4 19.2h4" strokeWidth="1.8" />
  </svg>
);

const RevExhaustIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 18h10l4-4h2v8h-2l-4-4H4" fill="currentColor" fillOpacity="0.22" />
    <path d="M22.5 16c1.5-2 3.5-2.4 5.5-.8-1 1.6-.6 2.8.8 3.6-2 1-4.3.7-6.3-1.2" fill="currentColor" stroke="none" />
    <path d="M21 12.2l2.5-2.4M21 21.8l2.5 2.4" strokeWidth="1.8" />
  </svg>
);

const HeadlightBeamIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
    <path d="M17 9c-4.4 0-8 3.1-8 7s3.6 7 8 7V9z" fill="currentColor" />
    <line x1="20.5" y1="11" x2="25.5" y2="9.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <line x1="21" y1="16" x2="26.5" y2="16" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    <line x1="20.5" y1="21" x2="25.5" y2="22.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

const DismountRiderIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="10" cy="22" r="3.1" />
    <circle cx="23" cy="22" r="3.1" />
    <path d="M10 22l4.5-6h6l2.5 6" />
    <path d="M16.5 16l2.5-6.5" />
    <circle cx="16.5" cy="7.5" r="1.9" fill="currentColor" stroke="none" />
    <polyline points="8.5 13 12 13 12 9.5" />
  </svg>
);

const PunchFistIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 17v-4a2 2 0 0 1 4 0v2m0-4a2 2 0 0 1 4 0v4m0-3a2 2 0 0 1 4 0v3m0-1.5a1.8 1.8 0 0 1 3.6 0V19a6 6 0 0 1-6 6H14a5.5 5.5 0 0 1-5-3.3L7.2 18a1.9 1.9 0 0 1 3.3-1.8" fill="currentColor" fillOpacity="0.18" />
    <line x1="12" y1="20" x2="20" y2="20" />
  </svg>
);

const KickBootIcon: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 8l3 9-4 5 11.5 2a2.5 2.5 0 0 0 2.7-1.6l.5-1.5a2 2 0 0 0-1.5-2.5L17 16.5 15 8z" fill="currentColor" fillOpacity="0.22" />
    <path d="M25 11l3-1M26 15l3 1" strokeWidth="1.9" />
  </svg>
);

export const MobileControls: React.FC<MobileControlsProps> = ({
  onBike,
  nearBike,
  isSmoking = false,
  isAeroTuck = false,
  activeGesture = null,
  headlightOn,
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

  const utilBtnClass =
    'flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/28 bg-slate-950/65 text-white/95 shadow-md active:scale-95 transition-transform cursor-pointer';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3.5 pb-3 sm:px-5 sm:pb-4 safe-bottom safe-left safe-right">
      {/* BOTTOM-LEFT: Clean Translucent Steering Pill / Stick */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        {onBike && steeringControlStyle === 'buttons' ? (
          <div
            ref={steerBarRef}
            aria-label="Motosiklet Yönlendirme"
            className="touch-none-zone relative flex h-[56px] w-[136px] sm:h-[66px] sm:w-[168px] items-center justify-between rounded-full border border-white/25 bg-slate-950/60 px-1.5 sm:px-2 shadow-lg"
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
              className={`pointer-events-none flex h-11 w-15 sm:h-13 sm:w-18 items-center justify-center rounded-full transition-colors ${
                steerSide === -1 ? 'bg-white/25 text-white' : 'text-white/90'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current drop-shadow-[0_1px_3px_rgba(2,6,23,0.85)]" aria-hidden="true">
                <path d="M16 5L5 12l11 7-2.6-7L16 5z" />
              </svg>
            </div>
            <div className="pointer-events-none h-7 w-px bg-white/35" />
            <div
              className={`pointer-events-none flex h-11 w-15 sm:h-13 sm:w-18 items-center justify-center rounded-full transition-colors ${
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
            className={`touch-none-zone relative h-26 w-26 sm:h-30 sm:w-30 rounded-full border bg-slate-950/60 flex items-center justify-center ${
              knob.active ? 'border-amber-300/75' : 'border-white/28'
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
              className={`pointer-events-none h-11 w-11 rounded-full border-2 border-white/80 bg-slate-900/75 shadow-lg ${
                knob.active ? '' : 'transition-transform duration-150'
              }`}
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px) scale(${knob.active ? 1.06 : 1})`,
              }}
            />
          </div>
        )}
      </div>

      {/* BOTTOM-RIGHT: Symmetrically Organized Control Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {hasInteraction && (
          <button
            type="button"
            onClick={() => onAction('interact')}
            className="min-h-[36px] rounded-full border border-emerald-300/80 bg-emerald-600/92 px-4 py-1 text-xs font-extrabold text-white shadow-lg active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
          >
            {interactionLabel}
          </button>
        )}

        {onBike ? (
          <div className="flex flex-col items-end gap-2">
            {/* Row 1: Tidy Utility Strip (Camera · Horn · Headlight · Dismount) */}
            <div className="flex items-center gap-1.5 rounded-full border border-white/14 bg-slate-950/48 px-1.5 py-1 shadow-lg">
              <button
                type="button"
                onClick={() => onAction('camera')}
                aria-label="Kamera Değiştir"
                title={cameraMode === 'first' ? 'Üçüncü Şahıs' : 'Birinci Şahıs'}
                className={`${utilBtnClass} ${
                  cameraMode === 'first'
                    ? '!border-amber-300/90 !bg-amber-500/85 !text-slate-950'
                    : ''
                }`}
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('horn')}
                aria-label="Korna"
                title="Korna"
                className={utilBtnClass}
              >
                <Volume2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('headlight')}
                aria-label="Far"
                title="Far"
                className={`${utilBtnClass} ${
                  headlightOn
                    ? '!border-sky-300/90 !bg-sky-600/65 !text-sky-50'
                    : ''
                }`}
              >
                <HeadlightBeamIcon />
              </button>
              <button
                type="button"
                onClick={() => onAction('mount')}
                aria-label="Motordan İn"
                title="Motordan İn"
                className={utilBtnClass}
              >
                <DismountRiderIcon />
              </button>
            </div>

            {/* Row 2: Stunt & Riding Modes (Rev · Drift · Aero-Tuck · Wheelie) — zero text */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                {...holdButton('rev')}
                aria-label="Ara Gaz"
                title="Ara Gaz (Basılı Tut)"
                className="touch-none-zone flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 border-orange-400/85 bg-orange-950/68 text-orange-200 shadow-lg active:bg-orange-500/60 active:scale-95 transition-transform cursor-pointer"
              >
                <RevExhaustIcon />
              </button>
              <button
                type="button"
                {...holdButton('drift')}
                aria-label="Kaydırma / El Freni"
                title="Kaydırma"
                className="touch-none-zone flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 border-amber-300/85 bg-slate-950/68 text-amber-200 shadow-lg active:bg-amber-400/35 active:scale-95 transition-transform cursor-pointer"
              >
                <HandbrakeLeverIcon />
              </button>
              <button
                type="button"
                onClick={() => onAction('aero_tuck')}
                aria-label="Yatış Modu"
                title="Yatış Modu (X)"
                className={`flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border-2 shadow-lg active:scale-95 transition-all cursor-pointer ${
                  isAeroTuck
                    ? 'border-cyan-200 bg-cyan-500/95 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.72)]'
                    : 'border-cyan-300/80 bg-slate-950/68 text-cyan-200'
                }`}
              >
                <AeroTuckIcon />
              </button>
              <button
                type="button"
                {...holdButton('wheelie')}
                aria-label="Ön Kaldır"
                title="Ön Kaldır (Q · Basılı Tut)"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-emerald-300/90 bg-emerald-600/58 text-emerald-100 shadow-lg active:bg-emerald-400/65 active:scale-95 transition-transform cursor-pointer"
              >
                <WheelieBikeIcon />
              </button>
            </div>

            {/* Row 3: Primary Pedals (Brake · Gas) — clean big thumb targets */}
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                {...holdButton('brake')}
                aria-label="Fren"
                title="Fren"
                className="touch-none-zone flex h-[50px] w-[50px] sm:h-[58px] sm:w-[58px] items-center justify-center rounded-full border-2 border-rose-400/95 bg-rose-950/62 text-white shadow-lg active:bg-rose-500/55 active:scale-95 transition-transform cursor-pointer"
              >
                <BrakePedalIcon />
              </button>
              <button
                type="button"
                {...holdButton('throttle')}
                aria-label="Gaz"
                title="Gaz"
                className="touch-none-zone flex h-[58px] w-[58px] sm:h-[68px] sm:w-[68px] items-center justify-center rounded-full border-2 border-emerald-400/95 bg-emerald-950/65 text-white shadow-xl active:bg-emerald-500/55 active:scale-95 transition-transform cursor-pointer"
              >
                <GasPedalIcon />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2">
            {/* Row 1: Utility Strip (Mount if near · Camera · Smoke) */}
            <div className="flex items-center gap-1.5 rounded-full border border-white/14 bg-slate-950/48 px-1.5 py-1 shadow-lg">
              {nearBike && (
                <button
                  type="button"
                  onClick={() => onAction('mount')}
                  aria-label="Motora Bin"
                  title="Bin"
                  className={`${utilBtnClass} !border-emerald-300/90 !bg-emerald-600/75 !text-white`}
                >
                  <Bike className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onAction('camera')}
                aria-label="Kamera Değiştir"
                title={cameraMode === 'first' ? 'Üçüncü Şahıs' : 'Birinci Şahıs'}
                className={`${utilBtnClass} ${
                  cameraMode === 'first'
                    ? '!border-amber-300/90 !bg-amber-500/85 !text-slate-950'
                    : ''
                }`}
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('smoke')}
                aria-label={isSmoking ? 'Sigarayı Söndür' : 'Sigara Yak'}
                title={isSmoking ? 'Sigarayı Söndür (T)' : 'Sigara Yak (T)'}
                className={`${utilBtnClass} ${
                  isSmoking ? '!border-orange-300 !bg-orange-600/85 !text-white' : ''
                }`}
              >
                <Cigarette className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('wave')}
                aria-label="El Salla"
                title="El Salla (H)"
                className={`${utilBtnClass} ${
                  activeGesture === 'wave' ? '!border-amber-300 !bg-amber-500/85 !text-slate-950' : ''
                }`}
              >
                <Hand className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('phone')}
                aria-label="Telefon"
                title="Telefon (N)"
                className={`${utilBtnClass} ${
                  activeGesture === 'phone' ? '!border-sky-300 !bg-sky-500/85 !text-slate-950' : ''
                }`}
              >
                <Smartphone className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onAction('carry')}
                aria-label="Koli Taşı"
                title="Koli Taşı (G)"
                className={`${utilBtnClass} ${
                  activeGesture === 'carry' ? '!border-amber-300 !bg-amber-600/85 !text-white' : ''
                }`}
              >
                <Package className="h-4 w-4" />
              </button>
            </div>

            {/* Row 2: Action & Movement Cluster (Kick · Punch · Sprint · Jump) */}
            <div className="grid grid-cols-2 items-end gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onAction('kick');
                }}
                aria-label="Tekme At"
                title="Tekme (K)"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-rose-400/95 bg-rose-950/66 text-rose-100 shadow-lg active:bg-rose-500/55 active:scale-95 transition-transform cursor-pointer"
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
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-amber-300/95 bg-amber-950/66 text-amber-100 shadow-lg active:bg-amber-500/55 active:scale-95 transition-transform cursor-pointer"
              >
                <PunchFistIcon />
              </button>
              <button
                type="button"
                {...holdButton('sprint')}
                aria-label="Koş"
                title="Koş"
                className="touch-none-zone flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 border-white/75 bg-slate-950/65 text-white shadow-lg active:bg-white/25 active:scale-95 transition-transform cursor-pointer"
              >
                <Zap className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </button>
              <button
                type="button"
                {...holdButton('jump')}
                aria-label="Zıpla"
                title="Zıpla"
                className="touch-none-zone flex h-[54px] w-[54px] sm:h-[60px] sm:w-[60px] items-center justify-center rounded-full border-2 border-emerald-400/95 bg-emerald-950/65 text-white shadow-xl active:bg-emerald-500/50 active:scale-95 transition-transform cursor-pointer"
              >
                <ArrowUp className="h-6 w-6 sm:h-7 sm:w-7" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM-CENTER SMOKING MICRO-DOCK */}
      {!onBike && isSmoking && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center pb-2.5 sm:pb-3.5 safe-bottom">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/18 bg-slate-950/65 px-2.5 py-1.5 shadow-xl">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onAction('ash_flick');
              }}
              aria-label="Kül Çırp"
              title="Kül Çırp (B)"
              className="touch-none-zone flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/70 bg-slate-900/80 text-slate-100 active:scale-95 transition-transform cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              {...holdButton('inhale')}
              aria-label="Nefes Çek (Basılı Tut)"
              title="Nefes Çek (Y Basılı Tut)"
              className="touch-none-zone flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-600/85 text-white shadow-lg active:bg-amber-500 active:scale-95 transition-transform cursor-pointer"
            >
              <Wind className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onAction('smoke_ring');
              }}
              aria-label="Duman Çemberi"
              title="Duman Çemberi (U)"
              className="touch-none-zone flex h-9 w-9 items-center justify-center rounded-full border-2 border-sky-300/90 bg-sky-700/70 text-white active:bg-sky-500 active:scale-95 transition-transform cursor-pointer"
            >
              <CircleDot className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
