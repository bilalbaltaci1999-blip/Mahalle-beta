import React from 'react';
import { ArrowLeft, Banknote } from 'lucide-react';
import type { MotorcycleClass } from '../game/types';

export const BannerRivets: React.FC = () => (
  <>
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-[5px] left-[6px] h-[5px] w-[5px] rounded-full border border-[#42120C] bg-[#D8D0C2]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-[5px] right-[6px] h-[5px] w-[5px] rounded-full border border-[#42120C] bg-[#D8D0C2]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-[5px] left-[6px] h-[5px] w-[5px] rounded-full border border-[#42120C] bg-[#D8D0C2]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-[5px] right-[6px] h-[5px] w-[5px] rounded-full border border-[#42120C] bg-[#D8D0C2]"
    />
  </>
);

/** Matte dark skyline backdrop matching the Garage & Modifiye workshop boards */
export const WorkshopSkylineBg: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0A1923]"
  >
    <div
      className="absolute inset-0 opacity-45"
      style={{
        backgroundImage:
          'linear-gradient(180deg, rgba(16,38,53,0.45) 0%, rgba(9,22,31,0.92) 100%)',
      }}
    />
    {/* Subtle vertical architectural skyline blocks */}
    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-2 opacity-35">
      {[42, 68, 52, 86, 60, 48, 74, 58, 92, 64, 50, 78, 56, 70, 44, 82].map((h, i) => (
        <div
          key={i}
          className="flex-1 rounded-t-[2px] bg-[#132937]"
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  </div>
);

interface WorkshopTopBarProps {
  title: string;
  money: number;
  onBack: () => void;
  secondaryAction?: {
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  };
}

export const WorkshopTopBar: React.FC<WorkshopTopBarProps> = ({
  title,
  money,
  onBack,
  secondaryAction,
}) => (
  <header className="pointer-events-auto relative z-20 flex shrink-0 items-center justify-between gap-2 bg-[#0B1B26] px-2.5 sm:px-4 py-2 sm:py-2.5 border-b border-[#1D3240]">
    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Geri dön"
        className="flex h-[38px] w-[44px] sm:h-[42px] sm:w-[48px] shrink-0 items-center justify-center rounded-[10px] border-[2px] border-[#3F311E] bg-[#E5D7BE] text-[#1E160D] shadow-[0_3px_0_#241B10] transition-transform active:translate-y-[1px] hover:bg-[#EDE0C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A]"
      >
        <ArrowLeft className="h-5 w-5 stroke-[2.8]" />
      </button>

      <div className="relative flex h-[38px] sm:h-[42px] min-w-[116px] sm:min-w-[180px] items-center justify-center rounded-[10px] border-[2.5px] border-[#4A130D] bg-[linear-gradient(180deg,#BD3828_0%,#95251A_100%)] px-6 sm:px-9 shadow-[0_3px_0_#310C08]">
        <BannerRivets />
        <h1 className="whitespace-nowrap font-display text-lg sm:text-[24px] font-extrabold uppercase leading-none tracking-[0.08em] text-[#F4EFE4] drop-shadow-[0_1px_0_rgba(0,0,0,0.4)]">
          {title}
        </h1>
      </div>

      {secondaryAction && (
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className="hidden min-[540px]:inline-flex h-[36px] sm:h-[38px] shrink-0 items-center gap-1.5 rounded-[9px] border border-[#2F495A] bg-[#122634] px-3 text-[11px] sm:text-xs font-extrabold uppercase tracking-wide text-[#DCE5EC] hover:bg-[#193446] hover:text-white whitespace-nowrap"
        >
          {secondaryAction.icon}
          <span>{secondaryAction.label}</span>
        </button>
      )}
    </div>

    <div className="flex h-[38px] sm:h-[42px] shrink-0 items-center gap-1.5 sm:gap-2 rounded-[10px] border-[2px] border-[#3F311E] bg-[#E5D7BE] px-2.5 sm:px-4 shadow-[0_3px_0_#241B10]">
      <Banknote className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#236B37] stroke-[2.5]" />
      <span className="whitespace-nowrap font-display text-base sm:text-xl font-extrabold leading-none tracking-wide text-[#19130C] tabular-nums">
        {money.toLocaleString('tr-TR')} ₺
      </span>
    </div>
  </header>
);

interface BikeSilhouetteProps {
  bikeClass: MotorcycleClass;
  paintColor: string;
  rimColor?: string;
  seatColor?: string;
}

/** High-contrast stylized motorcycle silhouette dynamically tinted with actual bike paint & rims */
export const BikeSilhouetteSvg: React.FC<BikeSilhouetteProps> = ({
  bikeClass,
  paintColor,
  rimColor = '#cbd5e1',
  seatColor = '#1f2937',
}) => {
  const safePaint = paintColor || '#dc2626';
  const safeRim = rimColor || '#cbd5e1';
  const safeSeat = seatColor || '#1f2937';

  // Subtle class-specific silhouette geometry
  const isScooter = bikeClass === 'scooter' || bikeClass === 'starter';
  const isSport = bikeClass === 'sport';
  const isMotocross = bikeClass === 'motocross';
  const isNaked = bikeClass === 'naked';

  return (
    <svg
      viewBox="0 0 120 72"
      className="h-full w-full max-w-[116px] select-none"
      aria-hidden="true"
    >
      {/* Ground contact shadow */}
      <ellipse cx="60" cy="63" rx="44" ry="4.5" fill="rgba(0,0,0,0.52)" />

      {/* Rear wheel */}
      <circle cx="29" cy="48" r={isMotocross ? 14 : isScooter ? 11.5 : 13} fill="#0F141A" stroke="#2D3748" strokeWidth="2" />
      <circle cx="29" cy="48" r={isMotocross ? 8.5 : isScooter ? 6.5 : 8} fill="none" stroke={safeRim} strokeWidth="2.4" />
      <circle cx="29" cy="48" r="2.2" fill={safeRim} />

      {/* Front wheel */}
      <circle cx="91" cy="48" r={isMotocross ? 14.5 : isScooter ? 11.5 : 13} fill="#0F141A" stroke="#2D3748" strokeWidth="2" />
      <circle cx="91" cy="48" r={isMotocross ? 9 : isScooter ? 6.5 : 8} fill="none" stroke={safeRim} strokeWidth="2.4" />
      <circle cx="91" cy="48" r="2.2" fill={safeRim} />

      {/* Swingarm & Engine Core */}
      <path d="M29 48 L56 44 L64 51 L48 51 Z" fill="#3B4754" />
      <rect x="44" y="37" width="22" height="14" rx="3" fill="#27313C" stroke="#4A5568" strokeWidth="1.2" />

      {/* Exhaust pipe */}
      <path
        d={isMotocross ? 'M47 40 L24 31 L16 32' : 'M52 49 L34 49 L19 42'}
        fill="none"
        stroke="#94A3B8"
        strokeWidth={isScooter ? '3.5' : '4'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Front forks */}
      <path
        d={isMotocross ? 'M91 48 L77 16' : 'M91 48 L79 20'}
        fill="none"
        stroke="#CBD5E1"
        strokeWidth={isMotocross ? '3.5' : '3'}
        strokeLinecap="round"
      />

      {/* Bodywork by class */}
      {isScooter ? (
        <>
          {/* Step-through scooter fairing & floorboard */}
          <path
            d="M20 34 L50 32 L58 46 L74 44 L80 23 L70 21 L65 36 L52 38 L28 29 Z"
            fill={safePaint}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M23 30 L50 29 L52 33 L24 34 Z" fill={safeSeat} />
          {/* Front apron fender */}
          <path d="M79 34 Q91 31 102 39 L94 40 Q88 35 81 39 Z" fill={safePaint} />
          {/* Handlebar */}
          <path d="M73 19 L82 18" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="83" cy="25" r="3.4" fill="#FEF3C7" />
        </>
      ) : isSport ? (
        <>
          {/* Aggressive full-fairing sportbike */}
          <path
            d="M17 24 L42 29 L54 22 L73 20 L92 31 L84 44 L55 46 L48 34 L25 31 Z"
            fill={safePaint}
            stroke="rgba(255,255,255,0.24)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Windscreen */}
          <path d="M73 20 Q82 12 88 21 L80 24 Z" fill="#94A3B8" opacity="0.7" />
          {/* Seat */}
          <path d="M29 27 L48 29 L51 32 L30 30 Z" fill={safeSeat} />
          {/* Front fender */}
          <path d="M81 35 Q92 32 102 40 L95 40 Q89 35 83 38 Z" fill={safePaint} />
          {/* Headlight glow */}
          <path d="M87 29 L95 31 L91 34 Z" fill="#E0F2FE" />
        </>
      ) : isMotocross ? (
        <>
          {/* High mudguard enduro/motocross */}
          <path
            d="M16 25 L45 27 L63 18 L77 20 L66 33 L46 34 L22 30 Z"
            fill={safePaint}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Long dirt seat */}
          <path d="M30 25 L60 22 L59 26 L31 28 Z" fill={safeSeat} />
          {/* High beak fender */}
          <path d="M77 24 Q92 22 106 29 L96 30 Q87 27 79 29 Z" fill={safePaint} />
          {/* Tall handlebar */}
          <path d="M70 13 L81 12" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          {/* Naked / City commuter frame & tank */}
          <path
            d="M21 28 L49 30 L56 21 L72 22 L76 31 L58 34 L49 35 L25 32 Z"
            fill={safePaint}
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Exposed tubular trellis frame for naked */}
          {isNaked && (
            <path d="M51 33 L64 41 L71 29" fill="none" stroke={safePaint} strokeWidth="2.4" opacity="0.9" />
          )}
          {/* Seat */}
          <path d="M27 28 L51 28 L51 32 L27 32 Z" fill={safeSeat} />
          {/* Front fender */}
          <path d="M80 35 Q92 32 102 40 L95 40 Q89 35 83 38 Z" fill={safePaint} />
          {/* Handlebar & headlamp */}
          <path d="M71 18 L81 17" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="83" cy="24" r="3.6" fill="#FEF3C7" />
        </>
      )}
    </svg>
  );
};
