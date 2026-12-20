import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  ready?: boolean;
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready = true, onComplete }) => {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number>(0);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = 0;
      onComplete();
    }, 380);
  }, [onComplete]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (!ready) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 1100 : 1850;

    let timer = 0;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(triggerExit, holdMs);
    });

    return () => {
      window.cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [ready, triggerExit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [triggerExit]);

  return (
    <div
      role="dialog"
      aria-label="StorexDev Açılış Ekranı"
      onClick={triggerExit}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 px-6 select-none cursor-pointer transition-[opacity,transform] duration-350 ease-out ${
        exiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle warm radial spotlight behind emblem */}
      <div
        aria-hidden="true"
        className="splash-glow pointer-events-none absolute h-72 w-72 rounded-full bg-amber-500/15 blur-3xl"
      />

      <div className="relative flex flex-col items-center text-center">
        {/* Precision SVG Geometric Studio Crest */}
        <div className="splash-mark mb-3.5">
          <svg
            viewBox="0 0 64 64"
            className="h-14 w-14 sm:h-16 sm:w-16"
            fill="none"
            aria-hidden="true"
          >
            <polygon
              points="32,4 58,19 58,45 32,60 6,45 6,19"
              stroke="rgba(245, 158, 11, 0.45)"
              strokeWidth="2"
              className="splash-hex"
            />
            <path
              d="M41 21H26.5C23.4 21 21 23.2 21 26c0 2.9 2.3 4.8 5.8 5.4l9.6 1.5c3.7.6 6.1 2.6 6.1 5.8 0 3.4-2.8 5.8-6.8 5.8H22"
              stroke="#fbbf24"
              strokeWidth="3.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="splash-stroke"
            />
          </svg>
        </div>

        {/* "Developed By" Subtitle */}
        <span className="splash-sub block text-xs sm:text-sm font-semibold tracking-[0.26em] text-slate-200">
          Developed By
        </span>

        {/* "StorexDev" Wordmark with subtle metallic sweep */}
        <h1 className="splash-title relative mt-1.5 overflow-hidden px-2 font-display text-5xl sm:text-6xl font-extrabold tracking-wide leading-none drop-shadow-[0_2px_12px_rgba(245,158,11,0.18)]">
          <span className="text-white">Storex</span>
          <span className="text-amber-400">Dev</span>
          <span
            aria-hidden="true"
            className="splash-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent skew-x-[-22deg]"
          />
        </h1>

        {/* Expanding precision hairline rule */}
        <div
          aria-hidden="true"
          className="splash-line mt-4 h-px w-36 sm:w-44 bg-gradient-to-r from-transparent via-amber-400/80 to-transparent origin-center"
        />
      </div>
    </div>
  );
};
