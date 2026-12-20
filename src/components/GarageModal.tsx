import React, { useEffect, useRef, useState } from 'react';
import { X, Check, Wrench, Bike, RotateCw, ZoomIn, ZoomOut, Crown } from 'lucide-react';
import {
  DEFAULT_BIKE_MODS,
  EXHAUST_OPTIONS,
  MOTORCYCLES,
  normalizePlateText,
  PAINT_PALETTE,
  PLATE_PRESETS,
  PLATE_PRICE,
  RIM_COLORS,
  SEAT_COLORS,
} from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import { BikeMods, GarageCameraPreset, SaveData } from '../game/types';

interface GarageModalProps {
  saveData: SaveData;
  initialTab?: 'bikes' | 'mod';
  onClose: () => void;
  onStartPreview: (bikeId: string, mods: BikeMods) => void;
  onUpdatePreview: (bikeId: string, mods: BikeMods) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string, price: number) => boolean;
  onApplyModsPurchase: (bikeId: string, newMods: BikeMods, cost: number) => boolean;
  onOrbitGarage: (dx: number, dy: number) => void;
  onZoomGarage: (delta: number) => void;
  onSetGaragePreset: (preset: GarageCameraPreset) => void;
  onToggleGarageAutoRotate: () => boolean;
  onSetGarageStageBounds?: (bounds: GarageStageBounds) => void;
  onToggleFounderMode?: () => void;
  onUnlockAllFounderBikes?: () => void;
}

const CAMERA_PRESETS: Array<{ id: GarageCameraPreset; label: string }> = [
  { id: 'three_quarter', label: '3/4' },
  { id: 'front', label: 'Ön' },
  { id: 'side', label: 'Yan' },
  { id: 'rear', label: 'Arka' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  initialTab = 'bikes',
  onClose,
  onStartPreview,
  onUpdatePreview,
  onSelectBike,
  onBuyBike,
  onApplyModsPurchase,
  onOrbitGarage,
  onZoomGarage,
  onSetGaragePreset,
  onToggleGarageAutoRotate,
  onSetGarageStageBounds,
  onToggleFounderMode,
  onUnlockAllFounderBikes,
}) => {
  const [tab, setTab] = useState<'bikes' | 'mod'>(initialTab);
  const [selectedBikeId, setSelectedBikeId] = useState(saveData.activeBikeId);
  const [confirmBikeId, setConfirmBikeId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<GarageCameraPreset>('three_quarter');
  const [autoRotate, setAutoRotate] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);

  // Orbit & pinch gesture state for unobstructed 3D showroom viewport
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const prevPinchDist = useRef<number | null>(null);

  const savedMods =
    saveData.bikeModsById[selectedBikeId] ??
    DEFAULT_BIKE_MODS(
      MOTORCYCLES.find((b) => b.id === selectedBikeId)?.defaultColor ?? '#dc2626'
    );
  const [draftMods, setDraftMods] = useState<BikeMods>(savedMods);

  useEffect(() => {
    const base =
      saveData.bikeModsById[selectedBikeId] ??
      DEFAULT_BIKE_MODS(
        MOTORCYCLES.find((b) => b.id === selectedBikeId)?.defaultColor ?? '#dc2626'
      );
    setDraftMods(base);
    onStartPreview(selectedBikeId, base);
  }, [selectedBikeId]);

  // Measure open 3D stage area so Three.js centers and auto-fits the whole motorcycle inside it
  useEffect(() => {
    if (!onSetGarageStageBounds) return;

    const updateBounds = () => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      if (rect.width <= 0 || rect.height <= 0) return;

      onSetGarageStageBounds({
        centerXRatio: (rect.left + rect.width * 0.5) / vw,
        centerYRatio: (rect.top + rect.height * 0.5) / vh,
        widthRatio: rect.width / vw,
        heightRatio: rect.height / vh,
      });
    };

    updateBounds();
    const rafId = requestAnimationFrame(updateBounds);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(() => updateBounds());
      ro.observe(stageRef.current);
    }
    window.addEventListener('resize', updateBounds);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [onSetGarageStageBounds, tab]);

  const updateDraft = (patch: Partial<BikeMods>) => {
    const next = { ...draftMods, ...patch };
    setDraftMods(next);
    onUpdatePreview(selectedBikeId, next);
  };

  const isFounder = Boolean(saveData.founderMode);

  const computeModCost = (): number => {
    if (isFounder) return 0;
    let cost = 0;
    if (draftMods.paintColor !== savedMods.paintColor) {
      cost += PAINT_PALETTE.find((p) => p.hex === draftMods.paintColor)?.price ?? 250;
    }
    if (draftMods.rimColor !== savedMods.rimColor) {
      cost += RIM_COLORS.find((r) => r.hex === draftMods.rimColor)?.price ?? 200;
    }
    if (draftMods.rimType !== savedMods.rimType) cost += 350;
    if (draftMods.seatColor !== savedMods.seatColor) {
      cost += SEAT_COLORS.find((s) => s.hex === draftMods.seatColor)?.price ?? 220;
    }
    if (draftMods.exhaustType !== savedMods.exhaustType) {
      cost += EXHAUST_OPTIONS.find((e) => e.value === draftMods.exhaustType)?.price ?? 0;
    }
    if (draftMods.mirrorType !== savedMods.mirrorType) cost += 180;
    if (draftMods.headlightType !== savedMods.headlightType) {
      cost += draftMods.headlightType === 'xenon' ? 400 : 0;
    }
    if (draftMods.decalType !== savedMods.decalType) {
      cost += draftMods.decalType === 'none' ? 0 : 280;
    }
    if (normalizePlateText(draftMods.plateText) !== normalizePlateText(savedMods.plateText)) {
      cost += PLATE_PRICE;
    }
    const perfDiff =
      Math.max(0, draftMods.engineLevel - savedMods.engineLevel) * 650 +
      Math.max(0, draftMods.brakeLevel - savedMods.brakeLevel) * 420 +
      Math.max(0, draftMods.suspensionLevel - savedMods.suspensionLevel) * 450 +
      Math.max(0, draftMods.tireLevel - savedMods.tireLevel) * 380;
    cost += perfDiff;
    return cost;
  };

  const hasModChanges =
    draftMods.paintColor !== savedMods.paintColor ||
    draftMods.seatColor !== savedMods.seatColor ||
    draftMods.rimType !== savedMods.rimType ||
    draftMods.rimColor !== savedMods.rimColor ||
    draftMods.exhaustType !== savedMods.exhaustType ||
    draftMods.mirrorType !== savedMods.mirrorType ||
    draftMods.headlightType !== savedMods.headlightType ||
    draftMods.decalType !== savedMods.decalType ||
    normalizePlateText(draftMods.plateText) !== normalizePlateText(savedMods.plateText) ||
    draftMods.engineLevel !== savedMods.engineLevel ||
    draftMods.brakeLevel !== savedMods.brakeLevel ||
    draftMods.suspensionLevel !== savedMods.suspensionLevel ||
    draftMods.tireLevel !== savedMods.tireLevel;

  const modCost = computeModCost();
  const isOwned = saveData.ownedBikeIds.includes(selectedBikeId);
  const selectedSpec = MOTORCYCLES.find((b) => b.id === selectedBikeId) ?? MOTORCYCLES[0];
  const effectiveBikePrice = isFounder ? 0 : selectedSpec.price;
  const allBikesOwned = saveData.ownedBikeIds.length >= MOTORCYCLES.length;

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      prevPinchDist.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = activePointers.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prevPinchDist.current !== null) {
        const delta = prevPinchDist.current - dist;
        onZoomGarage(delta * 0.008);
      }
      prevPinchDist.current = dist;
    } else if (activePointers.current.size === 1) {
      onOrbitGarage(dx, dy);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      prevPinchDist.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const previewExhaustBonus =
    EXHAUST_OPTIONS.find((e) => e.value === draftMods.exhaustType)?.powerBonusPct ?? 0;
  const previewPowerMult = (1 + draftMods.engineLevel * 0.12) * (1 + previewExhaustBonus / 100);
  const previewMaxKmh = Math.round(selectedSpec.maxSpeedKmh * previewPowerMult);
  const previewAccel = selectedSpec.acceleration * previewPowerMult;
  const previewBraking = Math.round(selectedSpec.braking * (1 + draftMods.brakeLevel * 0.15));
  const previewGrip = selectedSpec.grip * (1 + draftMods.tireLevel * 0.1);

  const statBars = [
    { label: 'Azami Hız', value: `${previewMaxKmh} km/s`, pct: Math.min(100, Math.round((previewMaxKmh / 290) * 100)), color: 'bg-amber-400' },
    { label: 'İvme', value: previewAccel.toFixed(1), pct: Math.min(100, Math.round((previewAccel / 42) * 100)), color: 'bg-emerald-400' },
    { label: 'Fren', value: String(previewBraking), pct: Math.min(100, Math.round((previewBraking / 55) * 100)), color: 'bg-rose-400' },
    { label: 'Yol Tutuş', value: previewGrip.toFixed(2), pct: Math.min(100, Math.round((previewGrip / 1.45) * 100)), color: 'bg-sky-400' },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col gap-2 p-2 sm:p-3 safe-top safe-bottom">
      {/* Compact Single-Row Top Header */}
      <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-white/12 bg-slate-950/95 px-3 py-1.5 sm:px-4 sm:py-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-display text-sm sm:text-xl font-bold tracking-wide text-white whitespace-nowrap truncate">
            USTA GARAJ & GALERİ
          </h2>
          <span className="font-mono-num text-xs sm:text-sm font-bold text-emerald-400 whitespace-nowrap shrink-0 rounded-lg border border-emerald-500/25 bg-emerald-950/50 px-2 py-0.5">
            {saveData.money.toLocaleString('tr-TR')} ₺
          </span>
          {onToggleFounderMode && (
            <button
              type="button"
              onClick={onToggleFounderMode}
              className={`hidden md:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                isFounder
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                  : 'border-white/12 bg-slate-900 text-slate-400 hover:text-amber-300'
              }`}
            >
              <Crown className="h-3 w-3" />
              {isFounder ? 'Kurucu Modu: Açık (0 ₺)' : 'Kurucu Modu'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded-xl bg-slate-900 p-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('bikes')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'bikes' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bike className="h-3.5 w-3.5" /> Motosikletler
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isOwned) {
                  setStatusMsg('Modifiye için önce sahip olduğun bir motosikleti seç.');
                  return;
                }
                setTab('mod');
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'mod' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" /> Modifiye
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Garajı Kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split Showroom Area: Unobstructed 3D Stage (left/top) + Organized Garage Panel (right/bottom) */}
      <div className="flex-1 flex flex-col sm:flex-row gap-2 sm:gap-3 min-h-0">
        {/* Unobstructed 3D Showroom Orbit Stage */}
        <div
          ref={stageRef}
          className="pointer-events-auto touch-none-zone relative flex-1 min-h-[195px] sm:min-h-0 flex flex-col justify-between p-1 select-none cursor-grab active:cursor-grabbing"
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onLostPointerCapture={handleViewportPointerUp}
          onWheel={(e) => {
            onZoomGarage(e.deltaY * 0.0022);
          }}
        >
          {/* Top-of-Stage Compact Bike Label & Camera Controls */}
          <div
            className="flex flex-wrap items-start justify-between gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="rounded-xl border border-white/10 bg-slate-950/78 px-2.5 py-1.5">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold text-white whitespace-nowrap">
                  {selectedSpec.name}
                </span>
                <span className="text-[11px] font-semibold text-amber-400 whitespace-nowrap">
                  {selectedSpec.displacementLabel} · {selectedSpec.classLabel}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 hidden sm:block">
                Döndürmek için sürükle · Yakınlaştırmak için kaydır
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-slate-950/82 p-1">
              {CAMERA_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePreset(p.id);
                    onSetGaragePreset(p.id);
                  }}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    activePreset === p.id
                      ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <span className="mx-0.5 h-4 w-px bg-white/15" aria-hidden="true" />
              <button
                type="button"
                aria-label="Yakınlaştır"
                onClick={() => onZoomGarage(-0.35)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Uzaklaştır"
                onClick={() => onZoomGarage(0.35)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Otomatik Döndür"
                onClick={() => {
                  const next = onToggleGarageAutoRotate();
                  setAutoRotate(next);
                }}
                className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  autoRotate ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <RotateCw className="h-3 w-3" />
                <span className="hidden lg:inline">Döndür</span>
              </button>
            </div>
          </div>

          {statusMsg && (
            <div className="self-center rounded-xl border border-amber-400/40 bg-slate-950/95 px-3.5 py-1.5 text-xs font-medium text-amber-300">
              {statusMsg}
            </div>
          )}
        </div>

        {/* Right Side Panel (landscape/desktop) / Compact Bottom Sheet (portrait mobile) */}
        <div className="pointer-events-auto w-full sm:w-[325px] md:w-[360px] lg:w-[420px] shrink-0 max-h-[43vh] sm:max-h-full flex flex-col rounded-2xl border border-white/12 bg-slate-950/94 overflow-hidden">
          {tab === 'bikes' ? (
            <>
              {/* Scrollable 8-Motorcycle Catalog */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
                <div className="flex sm:grid sm:grid-cols-1 lg:grid-cols-2 gap-1.5 overflow-x-auto sm:overflow-x-visible pb-1 sm:pb-0">
                  {MOTORCYCLES.map((bike) => {
                    const owned = saveData.ownedBikeIds.includes(bike.id);
                    const active = saveData.activeBikeId === bike.id;
                    const selected = selectedBikeId === bike.id;
                    return (
                      <button
                        key={bike.id}
                        type="button"
                        onClick={() => {
                          setSelectedBikeId(bike.id);
                          setConfirmBikeId(null);
                          setStatusMsg(null);
                        }}
                        className={`min-w-[184px] sm:min-w-0 shrink-0 flex flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'border-amber-400 bg-slate-900'
                            : 'border-white/10 bg-slate-900/55 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                            {bike.name}
                          </span>
                          <span className="text-[10px] font-mono-num text-slate-400 shrink-0 whitespace-nowrap">
                            {bike.displacementLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-400 truncate">
                            {bike.classLabel} · {bike.maxSpeedKmh} km/s
                          </span>
                          {active ? (
                            <span className="font-semibold text-emerald-400 shrink-0 whitespace-nowrap">
                              Aktif
                            </span>
                          ) : owned ? (
                            <span className="font-medium text-sky-400 shrink-0 whitespace-nowrap">
                              Garajda
                            </span>
                          ) : isFounder ? (
                            <span className="font-mono-num font-semibold text-amber-300 shrink-0 whitespace-nowrap">
                              0 ₺
                            </span>
                          ) : (
                            <span className="font-mono-num font-semibold text-amber-400 shrink-0 whitespace-nowrap">
                              {bike.price.toLocaleString('tr-TR')} ₺
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pinned Specs + Primary Action Bar */}
              <div className="shrink-0 border-t border-white/10 bg-slate-950/95 p-2.5 sm:p-3 space-y-2">
                <div className="grid grid-cols-4 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                  {statBars.map((st) => (
                    <div key={st.label} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
                        <span className="text-slate-400 truncate">{st.label}</span>
                        <span className="font-mono-num font-semibold text-white shrink-0">
                          {st.value}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${st.color}`}
                          style={{ width: `${st.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  {onToggleFounderMode && (
                    <button
                      type="button"
                      onClick={onToggleFounderMode}
                      className={`md:hidden inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        isFounder
                          ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                          : 'border-white/12 bg-slate-900 text-slate-400'
                      }`}
                    >
                      <Crown className="h-3 w-3" />
                      {isFounder ? 'Kurucu Açık' : 'Kurucu'}
                    </button>
                  )}

                  <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
                    {isFounder && !allBikesOwned && onUnlockAllFounderBikes && (
                      <button
                        type="button"
                        onClick={() => {
                          onUnlockAllFounderBikes();
                          setStatusMsg('Kurucu Modu: 8 motosikletin tamamı garajına eklendi!');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-300 whitespace-nowrap"
                      >
                        <Crown className="h-3.5 w-3.5" /> Tümünü Aç
                      </button>
                    )}

                    {isOwned ? (
                      saveData.activeBikeId === selectedBikeId ? (
                        <span className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-semibold text-emerald-400 px-3.5 py-1.5 whitespace-nowrap">
                          <Check className="h-4 w-4" /> Seçili Motosiklet
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectBike(selectedBikeId);
                            setStatusMsg(`${selectedSpec.name} aktif edildi.`);
                          }}
                          className="min-h-[38px] flex-1 sm:flex-none rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                        >
                          Bu Motoru Kullan
                        </button>
                      )
                    ) : confirmBikeId === selectedBikeId ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onBuyBike(selectedBikeId, effectiveBikePrice);
                            if (ok) {
                              setConfirmBikeId(null);
                              setStatusMsg(
                                isFounder
                                  ? `${selectedSpec.name} Kurucu Modu ile ücretsiz alındı!`
                                  : `${selectedSpec.name} satın alındı ve garajına eklendi!`
                              );
                            } else {
                              setStatusMsg('Yetersiz bakiye! Görev yaparak para kazanabilirsin.');
                            }
                          }}
                          className="min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                        >
                          Onayla ({effectiveBikePrice === 0 ? '0 ₺' : `${effectiveBikePrice.toLocaleString('tr-TR')} ₺`})
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBikeId(null)}
                          className="min-h-[38px] rounded-xl border border-white/15 px-3 py-1.5 text-xs text-slate-300"
                        >
                          Vazgeç
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!isFounder && saveData.money < effectiveBikePrice}
                        onClick={() => {
                          if (isFounder) {
                            const ok = onBuyBike(selectedBikeId, 0);
                            if (ok) {
                              setStatusMsg(`${selectedSpec.name} Kurucu Modu ile ücretsiz açıldı!`);
                            }
                            return;
                          }
                          setConfirmBikeId(selectedBikeId);
                        }}
                        className={`min-h-[38px] flex-1 sm:flex-none rounded-xl px-4 py-1.5 text-xs font-bold whitespace-nowrap ${
                          isFounder
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : saveData.money >= effectiveBikePrice
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isFounder
                          ? 'Ücretsiz Al (Kurucu)'
                          : `Satın Al · ${effectiveBikePrice.toLocaleString('tr-TR')} ₺`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* MODİFİYE TAB */
            <>
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3 space-y-3">
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1.5">Gövde Boyası</div>
                    <div className="flex flex-wrap gap-1.5">
                      {PAINT_PALETTE.map((p) => (
                        <button
                          key={p.hex}
                          type="button"
                          onClick={() => updateDraft({ paintColor: p.hex })}
                          title={`${p.name} (${isFounder ? 0 : p.price} ₺)`}
                          className={`h-7 w-7 rounded-lg border-2 transition-transform ${
                            draftMods.paintColor === p.hex ? 'border-white scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: p.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1.5">Sele Döşeme Rengi</div>
                    <div className="flex flex-wrap gap-1.5">
                      {SEAT_COLORS.map((s) => (
                        <button
                          key={s.hex}
                          type="button"
                          onClick={() => updateDraft({ seatColor: s.hex })}
                          title={`${s.name} (${isFounder ? 0 : s.price} ₺)`}
                          className={`h-7 w-7 rounded-lg border-2 transition-transform ${
                            draftMods.seatColor === s.hex ? 'border-white scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: s.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1">Egzoz Sistemi</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {EXHAUST_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateDraft({ exhaustType: opt.value })}
                          className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-semibold transition-colors ${
                            draftMods.exhaustType === opt.value
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <div className="truncate">{opt.label}</div>
                          <div className="flex items-center justify-between gap-1 font-mono-num text-[10px]">
                            <span className="text-slate-400">
                              {isFounder ? '0 ₺' : `${opt.price.toLocaleString('tr-TR')} ₺`}
                            </span>
                            {opt.badge && (
                              <span className="text-emerald-400">{opt.badge}</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1">Jant Tipi</div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { value: 'classic' as const, label: 'Klasik' },
                          { value: 'sport' as const, label: 'Spor' },
                          { value: 'gold' as const, label: 'Altın' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateDraft({ rimType: opt.value })}
                            className={`rounded-lg border px-1.5 py-1.5 text-center text-[11px] font-semibold ${
                              draftMods.rimType === opt.value
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1">Jant Rengi</div>
                      <div className="flex flex-wrap gap-1">
                        {RIM_COLORS.map((rc) => (
                          <button
                            key={rc.hex}
                            type="button"
                            title={`${rc.name} (${isFounder ? 0 : rc.price} ₺)`}
                            onClick={() => updateDraft({ rimColor: rc.hex })}
                            className={`h-7 flex-1 min-w-[26px] rounded-lg border-2 text-[10px] font-bold ${
                              draftMods.rimColor === rc.hex ? 'border-white' : 'border-white/15'
                            }`}
                            style={{ backgroundColor: rc.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Custom Turkish License Plate Editor */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/65 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-200">
                        Özel Türk Plakası
                      </div>
                      <span className="font-mono-num text-[10px] font-bold text-emerald-400">
                        {isFounder ? '0 ₺' : `${PLATE_PRICE} ₺`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Live miniature TR plate preview */}
                      <div className="flex h-9 shrink-0 overflow-hidden rounded-md border-2 border-slate-950 bg-white shadow-inner">
                        <div className="flex w-5 flex-col items-center justify-end bg-[#1d4ed8] pb-0.5 text-[9px] font-extrabold text-white">
                          TR
                        </div>
                        <div className="flex items-center px-2 font-display text-base font-extrabold tracking-wider text-slate-950 whitespace-nowrap">
                          {normalizePlateText(draftMods.plateText)}
                        </div>
                      </div>

                      <input
                        type="text"
                        maxLength={10}
                        value={draftMods.plateText ?? ''}
                        placeholder="34 MK 01"
                        onFocus={() => onSetGaragePreset('rear')}
                        onChange={(e) => {
                          const raw = e.target.value
                            .toLocaleUpperCase('tr-TR')
                            .replace(/[^A-Z0-9İĞÜŞÖÇ ]/g, '')
                            .slice(0, 10);
                          updateDraft({ plateText: raw });
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono-num text-xs font-bold uppercase tracking-wider text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {PLATE_PRESETS.map((preset) => {
                        const active = normalizePlateText(draftMods.plateText) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              onSetGaragePreset('rear');
                              updateDraft({ plateText: preset });
                            }}
                            className={`rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-bold transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-slate-950/70 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1">Far</div>
                      <div className="grid grid-cols-2 gap-1">
                        {[
                          { value: 'halogen' as const, label: 'Sarı' },
                          { value: 'xenon' as const, label: 'Xenon' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateDraft({ headlightType: opt.value })}
                            className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold ${
                              draftMods.headlightType === opt.value
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1">Çıkartma</div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { value: 'none' as const, label: 'Sade' },
                          { value: 'racing' as const, label: 'Şerit' },
                          { value: 'flame' as const, label: 'Alev' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateDraft({ decalType: opt.value })}
                            className={`rounded-lg border px-1 py-1.5 text-[10px] font-semibold ${
                              draftMods.decalType === opt.value
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1">Ayna</div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { value: 'round' as const, label: 'Klasik' },
                          { value: 'sport' as const, label: 'Spor' },
                          { value: 'none' as const, label: 'Yok' },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => updateDraft({ mirrorType: opt.value })}
                            className={`rounded-lg border px-1 py-1.5 text-[10px] font-semibold ${
                              draftMods.mirrorType === opt.value
                                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                                : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Performance Upgrades */}
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-slate-300">Performans Yükseltmeleri</div>
                    {[
                      { key: 'engineLevel' as const, label: 'Motor Gücü', unitPrice: 650 },
                      { key: 'brakeLevel' as const, label: 'Fren Sistemi', unitPrice: 420 },
                      { key: 'suspensionLevel' as const, label: 'Süspansiyon', unitPrice: 450 },
                      { key: 'tireLevel' as const, label: 'Yol Tutuş Lastiği', unitPrice: 380 },
                    ].map((upg) => {
                      const currentSaved = savedMods[upg.key];
                      const val = draftMods[upg.key];
                      return (
                        <div
                          key={upg.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-medium text-white">{upg.label}</span>
                            <span className="ml-1.5 font-mono-num text-amber-300">Sv.{val}/3</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!isFounder && val <= currentSaved}
                              onClick={() =>
                                updateDraft({
                                  [upg.key]: Math.max(isFounder ? 0 : currentSaved, val - 1),
                                })
                              }
                              className="h-7 w-7 rounded bg-slate-800 text-slate-200 disabled:opacity-35"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              disabled={val >= 3}
                              onClick={() => updateDraft({ [upg.key]: Math.min(3, val + 1) })}
                              className="h-7 px-2 rounded bg-amber-500/20 text-amber-300 font-semibold disabled:opacity-35 whitespace-nowrap"
                            >
                              + ({isFounder ? '0₺' : `${upg.unitPrice}₺`})
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="shrink-0 flex items-center justify-between gap-2 border-t border-white/10 bg-slate-950/95 p-2.5 sm:p-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraftMods(savedMods);
                    onUpdatePreview(selectedBikeId, savedMods);
                  }}
                  className="text-xs text-slate-400 hover:text-white whitespace-nowrap"
                >
                  Sıfırla
                </button>

                <button
                  type="button"
                  disabled={!hasModChanges || (!isFounder && saveData.money < modCost)}
                  onClick={() => {
                    const ok = onApplyModsPurchase(selectedBikeId, draftMods, modCost);
                    if (ok) {
                      setStatusMsg(
                        modCost === 0
                          ? 'Modifiye uygulandı! (Ücretsiz)'
                          : `Modifiye uygulandı! (-${modCost.toLocaleString('tr-TR')} ₺)`
                      );
                    } else {
                      setStatusMsg('Yetersiz bakiye!');
                    }
                  }}
                  className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold whitespace-nowrap ${
                    hasModChanges && (isFounder || saveData.money >= modCost)
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {!hasModChanges
                    ? 'Parça seç'
                    : isFounder
                    ? 'Ücretsiz Uygula (Kurucu)'
                    : `Uygula (${modCost.toLocaleString('tr-TR')} ₺)`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
