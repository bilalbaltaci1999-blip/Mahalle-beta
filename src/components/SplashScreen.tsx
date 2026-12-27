import React, { useCallback, useEffect, useRef, useState } from 'react';
import GAME_LOGO_URL from '../assets/images/mahalle_simulator_logo_1797845283136.jpg';
import MENU_BG_URL from '../assets/images/mahalle_gece_menu_1797707108339.jpg';

const LOADING_STEPS = ['Sokaklar döşeniyor…', 'Kepenkler açılıyor…', 'Fırından simit çıkıyor…', 'Motorun ısınıyor…'];

const TIPS = [
  'Dükkan vitrinlerine yaklaş, raflarda ne var bak.',
  'Kasap, manav, fırın: mahallenin her sokağında esnaf var.',
  'Kasma olursa Ayarlar’dan grafik kalitesini düşür.',
];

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
  const [step, setStep] = useState(0);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);

  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)), 650);
    return () => window.clearInterval(id);
  }, []);

  const triggerExit = useCallback(() => {
    onUserGesture?.();
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = 0;
      onComplete();
    }, 420);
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
    // Hard safety fallback so the splash screen never traps users if WebGL init stalls
    const fallbackTimer = window.setTimeout(triggerExit, 6000);
    return () => {
      window.clearTimeout(fallbackTimer);
    };
  }, [triggerExit]);

  useEffect(() => {
    if (!ready) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 1200 : 2500;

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
      aria-label="Mahalle Simülatör Açılış Ekranı"
      onClick={triggerExit}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#060914] px-4 py-5 select-none cursor-pointer transition-[opacity,transform] duration-400 ease-out ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Mahalle gecesi: yavaşça yaklaşan arka plan */}
      <img
        src={MENU_BG_URL}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="intro-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(245,158,11,0.16),rgba(139,92,246,0.08)_42%,rgba(6,9,20,0.98)_76%)]"
      />
      <div
        aria-hidden="true"
        className="splash-glow pointer-events-none absolute h-80 w-80 sm:h-[420px] sm:w-[420px] rounded-full bg-amber-500/18 blur-3xl"
      />

      <div className="relative flex w-full max-w-[600px] flex-col items-center text-center">
        {/* Framed Mahalle Simülatör Game Logo */}
        <div className="splash-mark relative w-[min(86vw,520px)] max-h-[54dvh] aspect-[16/9] overflow-hidden rounded-2xl border border-amber-300/45 bg-slate-950 shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_24px_60px_rgba(0,0,0,0.82),0_0_42px_rgba(245,158,11,0.22)]">
          <img
            src={GAME_LOGO_URL}
            alt="Mahalle Simülatör"
            draggable={false}
            className="h-full w-full object-cover object-center scale-[1.01] select-none"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-amber-200/30"
          />
          <span
            aria-hidden="true"
            className="splash-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-22deg]"
          />
        </div>

        {/* Game Title */}
        <h1 className="splash-title mt-4 font-display text-3xl sm:text-5xl font-extrabold tracking-[0.06em] leading-none drop-shadow-[0_3px_14px_rgba(245,158,11,0.25)]">
          <span className="bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
            Mahalle{' '}
          </span>
          <span className="bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
            Simülatör
          </span>
        </h1>

        {/* Hairline Divider + "Developed by StorexDev" */}
        <div className="splash-sub mt-2.5 flex items-center justify-center gap-3">
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-14 bg-gradient-to-r from-transparent to-amber-400/70"
          />
          <p className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-slate-200/95 uppercase">
            <span>Developed by </span>
            <span className="font-extrabold text-white tracking-[0.14em]">Storex</span>
            <span className="font-extrabold text-amber-400 tracking-[0.14em]">Dev</span>
          </p>
          <span
            aria-hidden="true"
            className="h-px w-8 sm:w-14 bg-gradient-to-l from-transparent to-amber-400/70"
          />
        </div>

        {/* Yükleme çubuğu: motor hazır olunca dolar */}
        <div className="splash-line mt-4 h-1.5 w-56 sm:w-72 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-500 via-yellow-300 to-orange-500 transition-transform duration-700 ease-out"
            style={{ transform: `scaleX(${ready ? 1 : 0.15 + step * 0.22})` }}
          />
        </div>
        <p role="status" className="mt-2 text-xs font-semibold text-amber-200">
          {ready ? 'Hazır! Dokun ve gir' : LOADING_STEPS[step]}
        </p>
        <p className="mt-3 max-w-sm text-[11px] text-slate-300/90">{tip}</p>
      </div>
    </div>
  );
};
