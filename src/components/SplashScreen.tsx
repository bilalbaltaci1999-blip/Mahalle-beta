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
      onClick={triggerExit}
      className={`splash-screen fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#07090D] px-4 select-none cursor-pointer transition-opacity duration-500 ease-out ${exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      <h1 className="font-display font-black uppercase whitespace-nowrap text-center text-[clamp(1.45rem,7.2vw,4.5rem)] leading-none tracking-[0.055em] text-[#F7F3E8]">
        Mahalle Simulator
      </h1>
    </div>
  );
};
