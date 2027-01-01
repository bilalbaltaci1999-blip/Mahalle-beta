import React, { useEffect, useRef, useState } from 'react';
import type { HeistHud } from '../game/heistScene';
import { isPickHit, needlePos } from '../game/heistStory';

export const HeistOverlay: React.FC<{
  heist: HeistHud;
  onPick: (success: boolean) => void;
  onCancelPick: () => void;
  onDialog: (accept: boolean) => void;
  onCloseDialog: () => void;
}> = ({ heist, onPick, onCancelPick, onDialog, onCloseDialog }) => {
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);

  useEffect(() => {
    if (!heist.picking) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      posRef.current = needlePos((now - start) / 1000, heist.pin);
      setPos(posRef.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [heist.picking, heist.pin]);

  return (
    <>
      <div className="pointer-events-none fixed left-1/2 top-28 z-30 w-[min(92vw,360px)] -translate-x-1/2 rounded-xl border border-amber-400/30 bg-slate-950/80 px-3 py-2 text-center">
        <div className="text-[11px] font-black text-amber-300">{heist.title}</div>
        <div className="text-xs text-white">{heist.objective}</div>
        {heist.loaded > 0 && (
          <div className="text-[11px] text-emerald-300">Bagaj: {heist.loaded} eşya · {heist.lootValue} ₺</div>
        )}
        {heist.carrying && <div className="text-[11px] text-sky-300">Elinde: {heist.carrying}</div>}
        {heist.suspicion > 0.02 && (
          <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-red-500" style={{ width: `${heist.suspicion * 100}%` }} />
          </div>
        )}
      </div>
      {heist.dialog && (
        <div className="fixed bottom-24 left-1/2 z-50 w-[min(94vw,480px)] -translate-x-1/2 rounded-2xl border border-amber-400/30 bg-slate-950/95 p-3">
          <div className="text-xs font-black text-amber-300">{heist.dialog.speaker}</div>
          <p className="mt-1 text-sm text-white">{heist.dialog.text}</p>
          <div className="mt-2 flex justify-end gap-2">
            <button onClick={onCloseDialog} className="rounded-lg px-3 py-2 text-xs text-slate-400">
              Kapat
            </button>
            <button onClick={() => onDialog(true)} className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-slate-950">
              {!heist.dialog.last ? 'Devam' : heist.dialog.offer ? 'İşi Kabul Et' : 'Tamam'}
            </button>
          </div>
        </div>
      )}
      {heist.picking && (
        <div className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,320px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-slate-900 p-4 text-center">
          <div className="text-sm font-black text-white">
            Pim {heist.pin + 1} / {heist.pins}
          </div>
          <div className="relative my-3 h-6 overflow-hidden rounded-lg bg-slate-800">
            <div className="absolute inset-y-0 left-[38%] w-[24%] bg-emerald-500/50" />
            <div className="absolute inset-y-0 w-1 bg-amber-300" style={{ left: `${pos * 99}%` }} />
          </div>
          <button
            onPointerDown={() => onPick(isPickHit(posRef.current))}
            className="w-full rounded-xl bg-amber-500 py-3 text-sm font-black text-slate-950"
          >
            Pimi Kaldır
          </button>
          <button onClick={onCancelPick} className="mt-2 text-xs text-slate-400">
            Vazgeç
          </button>
        </div>
      )}
    </>
  );
};
