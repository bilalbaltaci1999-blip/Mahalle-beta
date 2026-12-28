import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  ready?: boolean;
  onUserGesture?: () => void;
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  ready = true,
  onUserGesture,
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<number>(0);

  const triggerExit = useCallback(() => {
    onUserGesture?.();
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = 0;
      onComplete();
    }, 450);
  }, [onComplete, onUserGesture]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    // Hard safety fallback so the opening screen never stalls
    const fallbackTimer = window.setTimeout(triggerExit, 5200);
    return () => {
      window.clearTimeout(fallbackTimer);
    };
  }, [triggerExit]);

  useEffect(() => {
    if (!ready) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 1000 : 2200;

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
      aria-label="Mahalle Simulator Açılış Ekranı"
      onClick={triggerExit}
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#06080f] px-6 select-none cursor-pointer transition-opacity duration-500 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(245,158,11,0.12),transparent_62%)]"
      />
      <h1 className="splash-title relative text-center font-display text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-[0.06em] leading-none">
        <span className="bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
          Mahalle{' '}
        </span>
        <span className="bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
          Simulator
        </span>
      </h1>
    </div>
  );
};
