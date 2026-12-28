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
    }, 560);
  }, [onComplete, onUserGesture]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    // Safety fallback: the splash must never block the game indefinitely.
    const fallbackTimer = window.setTimeout(triggerExit, 6800);
    return () => window.clearTimeout(fallbackTimer);
  }, [triggerExit]);

  useEffect(() => {
    if (!ready) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 900 : 3600;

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
    return () => window.removeEventListener('keydown', onKey);
  }, [triggerExit]);

  return (
    <div
      role="dialog"
      aria-label="Mahalle Simülatör açılış ekranı"
      aria-describedby="splash-tagline"
      onClick={triggerExit}
      className={`splash-screen fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#05070d] px-5 select-none cursor-pointer transition-[opacity,transform] duration-500 ease-out ${exiting ? 'opacity-0 scale-[1.025] pointer-events-none' : 'opacity-100 scale-100'}`}
    >
      <div aria-hidden="true" className="splash-sky absolute inset-0" />
      <div aria-hidden="true" className="splash-horizon absolute inset-x-0 bottom-0 h-[48%]" />
      <div aria-hidden="true" className="splash-road absolute inset-x-0 bottom-0 h-[42%]" />
      <div aria-hidden="true" className="splash-light-trail splash-light-trail-one absolute" />
      <div aria-hidden="true" className="splash-light-trail splash-light-trail-two absolute" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(2,6,15,0.18)_0%,rgba(2,6,15,0.05)_42%,rgba(2,6,15,0.9)_100%)]" />
      <div aria-hidden="true" className="splash-grain pointer-events-none absolute inset-0" />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center text-center">
        <div className="splash-emblem relative mb-6 flex h-24 w-24 items-center justify-center sm:mb-7 sm:h-28 sm:w-28">
          <div aria-hidden="true" className="splash-emblem-ring absolute inset-0 rounded-[2rem] border border-amber-300/60" />
          <div aria-hidden="true" className="splash-emblem-ring-inner absolute inset-2 rounded-[1.55rem] border border-white/15" />
          <svg viewBox="0 0 100 100" className="splash-mark relative h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]" fill="none" aria-hidden="true">
            <path d="M14 66 L27 49 L42 49 L51 38 L70 38 L83 55 L88 66" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M25 49 L33 66 L68 66 L77 49 M42 49 L50 66 M52 39 L61 28 L72 28" stroke="#F8FAFC" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="29" cy="69" r="8" stroke="#F8FAFC" strokeWidth="3.5" />
            <circle cx="72" cy="69" r="8" stroke="#F8FAFC" strokeWidth="3.5" />
            <path d="M12 81 H88" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" opacity=".75" />
          </svg>
          <span aria-hidden="true" className="splash-emblem-glint absolute -right-1 -top-1 h-3 w-3 rounded-full bg-amber-300 shadow-[0_0_22px_rgba(251,191,36,.9)]" />
        </div>

        <p className="splash-eyebrow mb-3 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.42em] text-amber-200/90 sm:text-xs">
          <span className="h-px w-8 bg-amber-300/70 sm:w-12" />
          ŞEHRİN SENİN
          <span className="h-px w-8 bg-amber-300/70 sm:w-12" />
        </p>

        <h1 className="splash-title flex flex-col items-center font-display font-black uppercase leading-[0.83] tracking-[-0.025em]">
          <span className="text-5xl text-white drop-shadow-[0_5px_24px_rgba(0,0,0,.6)] sm:text-7xl md:text-8xl">MAHALLE</span>
          <span className="mt-3 bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-4xl text-transparent drop-shadow-[0_4px_26px_rgba(245,158,11,.18)] sm:mt-4 sm:text-6xl md:text-7xl">SİMÜLATÖR</span>
        </h1>

        <p id="splash-tagline" className="splash-sub mt-5 max-w-md text-xs font-medium leading-relaxed tracking-[0.12em] text-slate-200/80 sm:mt-6 sm:text-sm">
          Sokaklara çık. Motorunu hazırla. Kendi hikâyeni yaz.
        </p>

        <div className="splash-stats mt-8 flex items-center gap-4 rounded-full border border-white/10 bg-slate-950/40 px-4 py-2.5 backdrop-blur-sm sm:mt-9 sm:gap-6 sm:px-6">
          <span className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-200/80 sm:text-[10px]"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_9px_rgba(52,211,153,.8)]" />AÇIK DÜNYA</span>
          <span aria-hidden="true" className="h-4 w-px bg-white/15" />
          <span className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-200/80 sm:text-[10px]"><span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_9px_rgba(251,191,36,.8)]" />MOTORUNU SÜR</span>
        </div>

        <div className="splash-start mt-9 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.28em] text-white/70 sm:mt-10 sm:text-xs">
          <span aria-hidden="true" className="splash-start-line h-px w-8 bg-gradient-to-r from-transparent to-amber-300/80 sm:w-12" />
          <span>Dokun veya bir tuşa bas</span>
          <span aria-hidden="true" className="splash-start-line h-px w-8 bg-gradient-to-l from-transparent to-amber-300/80 sm:w-12" />
        </div>
        <div aria-hidden="true" className="splash-loading mt-4 h-[2px] w-36 overflow-hidden rounded-full bg-white/10 sm:w-44">
          <div className="splash-loading-bar h-full rounded-full bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500" />
        </div>
      </div>

      <div className="absolute bottom-5 left-0 right-0 z-10 flex justify-center px-4 text-[9px] font-semibold uppercase tracking-[0.34em] text-white/35 sm:bottom-7">
        MAHALLE SİMÜLATÖR <span className="mx-2 text-amber-300/60">•</span> KENDİ MAHALLENİ KUR
      </div>
    </div>
  );
};
