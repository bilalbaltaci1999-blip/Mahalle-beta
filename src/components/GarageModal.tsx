import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  RotateCw,
  Sparkles,
  Warehouse,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DEFAULT_BIKE_MODS, MOTORCYCLES } from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import { BikeMods, GarageCameraPreset, SaveData } from '../game/types';

interface GarageModalProps {
  saveData: SaveData;
  onClose: () => void;
  onOpenModify: () => void;
  onStartPreview: (bikeId: string, mods: BikeMods) => void;
  onUpdatePreview: (bikeId: string, mods: BikeMods) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string, price: number) => boolean;
  onOrbitGarage: (dx: number, dy: number) => void;
  onZoomGarage: (delta: number) => void;
  onSetGaragePreset: (preset: GarageCameraPreset) => void;
  onToggleGarageAutoRotate: () => boolean;
  onSetGarageStageBounds: (bounds: GarageStageBounds) => void;
  onToggleFounderMode: () => void;
  onUnlockAllFounderBikes: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  onClose,
  onOpenModify,
  onStartPreview,
  onUpdatePreview,
  onSelectBike,
  onBuyBike,
  onOrbitGarage,
  onZoomGarage,
  onSetGaragePreset,
  onToggleGarageAutoRotate,
  onSetGarageStageBounds,
  onToggleFounderMode,
  onUnlockAllFounderBikes,
}) => {
  const [selectedBikeId, setSelectedBikeId] = useState<string>(saveData.activeBikeId);
  const [autoRotate, setAutoRotate] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const isFounder = Boolean(saveData.founderMode);
  const selectedSpec =
    MOTORCYCLES.find((b) => b.id === selectedBikeId) ?? MOTORCYCLES[0];
  const selectedOwned = saveData.ownedBikeIds.includes(selectedSpec.id);
  const isActive = saveData.activeBikeId === selectedSpec.id;
  const effectivePrice = isFounder ? 0 : selectedSpec.price;

  const selectedMods = useMemo(
    () => saveData.bikeModsById[selectedSpec.id] ?? DEFAULT_BIKE_MODS(selectedSpec.defaultColor),
    [saveData.bikeModsById, selectedSpec.id, selectedSpec.defaultColor]
  );

  // Start showroom once on mount
  useEffect(() => {
    onStartPreview(selectedSpec.id, selectedMods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update preview when browsing another bike
  useEffect(() => {
    onUpdatePreview(selectedSpec.id, selectedMods);
  }, [selectedSpec.id, selectedMods, onUpdatePreview]);

  // Keep hero bike framed inside the unobstructed 3D viewport
  useEffect(() => {
    const syncBounds = () => {
      const el = stageRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = Math.max(1, window.visualViewport?.width || window.innerWidth);
      const vh = Math.max(1, window.visualViewport?.height || window.innerHeight);
      if (r.width < 20 || r.height < 20) return;
      onSetGarageStageBounds({
        centerXRatio: (r.left + r.width * 0.5) / vw,
        centerYRatio: (r.top + r.height * 0.5) / vh,
        widthRatio: r.width / vw,
        heightRatio: r.height / vh,
      });
    };
    syncBounds();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncBounds) : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', syncBounds);
    window.addEventListener('orientationchange', syncBounds);
    window.visualViewport?.addEventListener('resize', syncBounds);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBounds);
      window.removeEventListener('orientationchange', syncBounds);
      window.visualViewport?.removeEventListener('resize', syncBounds);
    };
  }, [onSetGarageStageBounds]);

  const handlePrimaryAction = () => {
    if (selectedOwned) {
      onSelectBike(selectedSpec.id);
      setMsg({ text: `${selectedSpec.name} aktif motosikletin seçildi!`, tone: 'ok' });
      return;
    }
    const ok = onBuyBike(selectedSpec.id, effectivePrice);
    if (ok) {
      setMsg({
        text: isFounder
          ? `${selectedSpec.name} Kurucu Modu ile garajına eklendi!`
          : `${selectedSpec.name} satın alındı ve garajına eklendi!`,
        tone: 'ok',
      });
    } else {
      setMsg({ text: 'Yetersiz bakiye! Görevlerden para kazanabilirsin.', tone: 'err' });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    onOrbitGarage(dx, dy);
  };
  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    }
  };

  const renderSpecBar = (label: string, value: number, max: number, text: string) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-num text-white">{text}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-200"
          style={{ width: `${Math.min(100, Math.round((value / max) * 100))}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex flex-col md:flex-row landscape:flex-row pointer-events-none safe-top safe-bottom safe-left safe-right">
      {/* 3D SHOWROOM STAGE */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onLostPointerCapture={() => {
          dragRef.current = null;
        }}
        className="relative flex-1 min-h-[36dvh] md:min-h-0 landscape:min-h-0 touch-none select-none cursor-grab active:cursor-grabbing pointer-events-auto"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-950/78 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/75 to-transparent" />

        {/* Stage Top Header */}
        <div className="pointer-events-auto absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 px-2.5 py-1.5 sm:px-3 sm:py-2 shadow-xl">
            <Warehouse className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-extrabold tracking-wide text-white leading-none">
                GARAJ & GALERİ
              </div>
              <div className="hidden lg:block text-[10px] text-slate-300">
                {saveData.ownedBikeIds.length}/{MOTORCYCLES.length} motosiklet garajında
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="rounded-xl border border-emerald-400/35 bg-slate-950/90 px-2.5 py-1.5 sm:px-3 sm:py-2 font-mono-num text-xs font-bold text-emerald-300 shadow-xl">
              {saveData.money.toLocaleString('tr-TR')} ₺
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-slate-200 hover:bg-slate-800 hover:text-white shadow-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Camera & Selected Bike Quick Badge */}
        <div
          className="pointer-events-auto absolute bottom-2 left-2 right-2 sm:bottom-3 sm:left-3 sm:right-3 flex flex-wrap items-center justify-between gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 p-1 shadow-xl">
            {(
              [
                { id: 'three_quarter', label: '3/4' },
                { id: 'front', label: 'Ön' },
                { id: 'side', label: 'Yan' },
                { id: 'rear', label: 'Arka' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSetGaragePreset(p.id)}
                className="min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800 hover:text-white"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 p-1 shadow-xl">
            <button
              type="button"
              aria-label="Oto döndür"
              onClick={() => setAutoRotate(onToggleGarageAutoRotate())}
              className={`flex h-[34px] w-[34px] items-center justify-center rounded-lg ${
                autoRotate ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Yakınlaştır"
              onClick={() => onZoomGarage(-0.35)}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Uzaklaştır"
              onClick={() => onZoomGarage(0.35)}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* CLEAN GARAGE BROWSER DRAWER — Side-by-side on mobile landscape */}
      <div className="pointer-events-auto flex max-h-[54dvh] md:max-h-full landscape:max-h-full md:h-full landscape:h-full w-full md:w-[310px] landscape:w-[310px] lg:w-[398px] xl:w-[432px] shrink-0 flex-col border-t md:border-t-0 landscape:border-t-0 md:border-l landscape:border-l border-white/15 bg-slate-950 shadow-2xl">
        {/* Selected Bike Hero Summary */}
        <div className="shrink-0 border-b border-white/10 p-2.5 lg:p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                  {selectedSpec.classLabel}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-slate-400">
                  {selectedSpec.displacementLabel}
                </span>
              </div>
              <h2 className="mt-0.5 font-display text-lg lg:text-2xl font-extrabold tracking-wide text-white leading-tight truncate">
                {selectedSpec.name}
              </h2>
              <p className="hidden lg:block text-[11px] text-slate-400 leading-snug">{selectedSpec.subtitle}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-mono-num text-xs lg:text-sm font-extrabold text-amber-300">
                {selectedOwned
                  ? isActive
                    ? 'Aktif'
                    : 'Garajda'
                  : isFounder
                  ? '0 ₺'
                  : `${selectedSpec.price.toLocaleString('tr-TR')} ₺`}
              </div>
              {isFounder && !selectedOwned && (
                <div className="text-[9px] text-amber-400/80">Kurucu</div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {(() => {
              const mods = selectedOwned ? saveData.bikeModsById[selectedSpec.id] : undefined;
              const engLv = mods?.engineLevel ?? 0;
              const brkLv = mods?.brakeLevel ?? 0;
              const tireLv = mods?.tireLevel ?? 0;
              const suspLv = mods?.suspensionLevel ?? 0;
              const spLv = mods?.specialModLevel ?? 0;
              const sp = selectedSpec.specialMod;
              const exPct =
                mods?.exhaustType === 'pro_race'
                  ? 12
                  : mods?.exhaustType === 'sc_shorty'
                  ? 9
                  : mods?.exhaustType === 'carbon_gp'
                  ? 8
                  : mods?.exhaustType === 'titanium'
                  ? 6
                  : mods?.exhaustType === 'dual'
                  ? 4
                  : 0;
              const effMult = (1 + engLv * 0.08) * (1 + Math.min(0.12, exPct / 160));
              const effSpeed = Math.round(selectedSpec.maxSpeedKmh * effMult + (sp?.speedBonusKmh ?? 0) * spLv);
              const effAccel = Number((selectedSpec.acceleration * effMult + (sp?.accelBonus ?? 0) * spLv).toFixed(1));
              const effBrake = Math.round((selectedSpec.braking + (sp?.brakeBonus ?? 0) * spLv) * (1 + brkLv * 0.14));
              const effGrip = Number(((selectedSpec.grip + (sp?.gripBonus ?? 0) * spLv) * (1 + tireLv * 0.1 + suspLv * 0.03)).toFixed(2));
              return (
                <>
                  {renderSpecBar('Son Hız', effSpeed, 195, `${effSpeed} km/s`)}
                  {renderSpecBar('İvme', effAccel, 32, `${effAccel}`)}
                  {renderSpecBar('Frenleme', effBrake, 62, `${effBrake}`)}
                  {renderSpecBar('Yol Tutuşu', effGrip * 100, 185, `${Math.round(effGrip * 100)}`)}
                </>
              );
            })()}
          </div>
        </div>

        {/* Scrollable Motorcycle Roster */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 lg:px-4 lg:py-3 space-y-1.5 lg:space-y-2">
          {msg && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                msg.tone === 'ok'
                  ? 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200'
                  : 'border-rose-400/40 bg-rose-950/70 text-rose-200'
              }`}
            >
              {msg.text}
            </div>
          )}

          {/* Founder Mode Quick Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-slate-900/75 px-3 py-2">
            <button
              type="button"
              onClick={onToggleFounderMode}
              className="flex items-center gap-2 text-[11px] font-bold text-amber-300 hover:text-amber-200"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{isFounder ? 'Kurucu Modu: Açık (0 ₺)' : 'Kurucu Modu: Kapalı'}</span>
            </button>
            {isFounder && saveData.ownedBikeIds.length < MOTORCYCLES.length && (
              <button
                type="button"
                onClick={onUnlockAllFounderBikes}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <Sparkles className="h-3 w-3" />
                Tümünü Aç
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2">
            {MOTORCYCLES.map((bike) => {
              const owned = saveData.ownedBikeIds.includes(bike.id);
              const active = saveData.activeBikeId === bike.id;
              const selected = bike.id === selectedSpec.id;
              return (
                <button
                  key={bike.id}
                  type="button"
                  onClick={() => {
                    setSelectedBikeId(bike.id);
                    setMsg(null);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-slate-900/70 hover:border-white/25 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-9 w-9 shrink-0 rounded-xl border border-white/20 shadow-inner"
                      style={{ backgroundColor: (saveData.bikeModsById[bike.id]?.paintColor ?? bike.defaultColor) }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs sm:text-sm font-bold text-white">
                          {bike.name}
                        </span>
                        {active && (
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {bike.classLabel} · {bike.maxSpeedKmh} km/s
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono-num text-xs font-bold">
                    {active ? (
                      <span className="text-emerald-400">Seçili</span>
                    ) : owned ? (
                      <span className="text-sky-300">Garajda</span>
                    ) : isFounder ? (
                      <span className="text-amber-300">0 ₺</span>
                    ) : (
                      <span className="text-amber-400">{bike.price.toLocaleString('tr-TR')} ₺</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer: Select/Buy + Jump Directly to Modify Workshop */}
        <div className="shrink-0 border-t border-white/10 bg-slate-950 p-2 lg:p-3 flex items-center gap-1.5 lg:gap-2">
          <button
            type="button"
            disabled={isActive || (!selectedOwned && !isFounder && saveData.money < effectivePrice)}
            onClick={handlePrimaryAction}
            className="flex-1 min-h-[38px] lg:min-h-[44px] rounded-xl bg-amber-500 px-3 text-[11px] lg:text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-400 truncate"
          >
            {isActive
              ? 'Aktif Motor'
              : selectedOwned
              ? 'Bu Motoru Seç'
              : isFounder
              ? 'Ücretsiz Al'
              : `Al (${effectivePrice.toLocaleString('tr-TR')} ₺)`}
          </button>

          <button
            type="button"
            onClick={() => {
              if (selectedOwned && !isActive) {
                onSelectBike(selectedSpec.id);
              }
              onOpenModify();
            }}
            className="flex min-h-[38px] lg:min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-slate-900 px-3 text-[11px] lg:text-xs font-bold text-amber-300 hover:bg-slate-800 hover:text-amber-200 whitespace-nowrap"
          >
            <Wrench className="h-3.5 w-3.5" />
            Modifiye
          </button>
        </div>
      </div>
    </div>
  );
};
