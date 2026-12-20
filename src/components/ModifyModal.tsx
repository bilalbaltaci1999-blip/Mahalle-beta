import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gauge,
  Lightbulb,
  Palette,
  RotateCcw,
  RotateCw,
  Warehouse,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACCESSORY_OPTIONS,
  DEFAULT_BIKE_MODS,
  DEFAULT_PLATE_TEXT,
  EXHAUST_FLAME_COLORS,
  EXHAUST_OPTIONS,
  EXHAUST_SMOKE_COLORS,
  EXHAUST_SMOKE_STYLES,
  LIVERY_OPTIONS,
  MOTORCYCLES,
  NEON_COLORS,
  normalizePlateText,
  PAINT_PALETTE,
  PLATE_PRESETS,
  PLATE_PRICE,
  RIM_COLORS,
  SEAT_COLORS,
} from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import {
  BikeMods,
  DecalType,
  ExhaustSmokeStyle,
  GarageCameraPreset,
  GuardAccessoryType,
  HeadlightType,
  LiveryType,
  MirrorType,
  RimType,
  SaveData,
} from '../game/types';

type ModTab = 'paint' | 'performance' | 'exhaust' | 'chassis' | 'lights_plate';

interface ModifyModalProps {
  saveData: SaveData;
  onClose: () => void;
  onOpenGarage: () => void;
  onStartPreview: (bikeId: string, mods: BikeMods) => void;
  onUpdatePreview: (bikeId: string, mods: BikeMods) => void;
  onApplyModsPurchase: (bikeId: string, mods: BikeMods, totalCost: number) => boolean;
  onOrbitGarage: (dx: number, dy: number) => void;
  onZoomGarage: (delta: number) => void;
  onSetGaragePreset: (preset: GarageCameraPreset) => void;
  onToggleGarageAutoRotate: () => boolean;
  onSetGarageStageBounds: (bounds: GarageStageBounds) => void;
  onRevPreview?: (mods: BikeMods) => void;
}

const TAB_PRESET: Record<ModTab, GarageCameraPreset> = {
  paint: 'three_quarter',
  performance: 'three_quarter',
  exhaust: 'rear',
  chassis: 'side',
  lights_plate: 'rear',
};

function computeModCost(saved: BikeMods, draft: BikeMods): { total: number; items: Array<{ label: string; cost: number }> } {
  const items: Array<{ label: string; cost: number }> = [];
  if (draft.paintColor !== saved.paintColor) {
    const cost = PAINT_PALETTE.find((p) => p.hex === draft.paintColor)?.price ?? 250;
    items.push({ label: 'Gövde Boyası', cost });
  }
  if (draft.seatColor !== saved.seatColor) {
    const cost = SEAT_COLORS.find((s) => s.hex === draft.seatColor)?.price ?? 180;
    items.push({ label: 'Sele Kaplama', cost });
  }
  if (draft.decalType !== saved.decalType && draft.decalType !== 'none') {
    items.push({ label: 'Kaplama Deseni', cost: draft.decalType === 'racing' ? 350 : 450 });
  }
  if (draft.mirrorType !== saved.mirrorType && draft.mirrorType !== 'round') {
    items.push({ label: 'Ayna Seti', cost: draft.mirrorType === 'sport' ? 220 : 120 });
  }
  if (draft.headlightType !== saved.headlightType && draft.headlightType === 'xenon') {
    items.push({ label: 'Xenon LED Far', cost: 420 });
  }
  if (draft.rimType !== saved.rimType && draft.rimType !== 'classic') {
    items.push({ label: 'Jant Modeli', cost: draft.rimType === 'sport' ? 550 : 750 });
  }
  if (draft.rimColor !== saved.rimColor) {
    const cost = RIM_COLORS.find((r) => r.hex === draft.rimColor)?.price ?? 250;
    items.push({ label: 'Jant Rengi', cost });
  }
  if (draft.exhaustType !== saved.exhaustType && draft.exhaustType !== 'stock') {
    const cost = EXHAUST_OPTIONS.find((e) => e.value === draft.exhaustType)?.price ?? 500;
    items.push({ label: 'Egzoz Sistemi', cost });
  }
  if (draft.engineLevel > saved.engineLevel) {
    let cost = 0;
    for (let l = saved.engineLevel + 1; l <= draft.engineLevel; l++) cost += l * 600;
    items.push({ label: `Motor Sv.${draft.engineLevel}`, cost });
  }
  if (draft.brakeLevel > saved.brakeLevel) {
    let cost = 0;
    for (let l = saved.brakeLevel + 1; l <= draft.brakeLevel; l++) cost += l * 400;
    items.push({ label: `Fren Sv.${draft.brakeLevel}`, cost });
  }
  if (draft.suspensionLevel > saved.suspensionLevel) {
    let cost = 0;
    for (let l = saved.suspensionLevel + 1; l <= draft.suspensionLevel; l++) cost += l * 420;
    items.push({ label: `Süspansiyon Sv.${draft.suspensionLevel}`, cost });
  }
  if (draft.tireLevel > saved.tireLevel) {
    let cost = 0;
    for (let l = saved.tireLevel + 1; l <= draft.tireLevel; l++) cost += l * 450;
    items.push({ label: `Lastik Sv.${draft.tireLevel}`, cost });
  }
  if ((draft.turboLevel ?? 0) > (saved.turboLevel ?? 0)) {
    let cost = 0;
    for (let l = (saved.turboLevel ?? 0) + 1; l <= (draft.turboLevel ?? 0); l++) cost += l * 950;
    items.push({ label: `Turbo Sv.${draft.turboLevel}`, cost });
  }
  if ((draft.specialModLevel ?? 0) > (saved.specialModLevel ?? 0)) {
    let cost = 0;
    for (let l = (saved.specialModLevel ?? 0) + 1; l <= (draft.specialModLevel ?? 0); l++) cost += l * 700;
    items.push({ label: `Özel Parça Sv.${draft.specialModLevel}`, cost });
  }
  if ((draft.exhaustSmokeColor ?? '#d1d5db') !== (saved.exhaustSmokeColor ?? '#d1d5db')) {
    const sc = EXHAUST_SMOKE_COLORS.find((c) => c.hex === draft.exhaustSmokeColor)?.price ?? 220;
    if (sc > 0) items.push({ label: 'Egzoz Duman Rengi', cost: sc });
  }
  if ((draft.exhaustSmokeStyle ?? 'normal') !== (saved.exhaustSmokeStyle ?? 'normal')) {
    const st = EXHAUST_SMOKE_STYLES.find((s) => s.value === draft.exhaustSmokeStyle)?.price ?? 280;
    if (st > 0) items.push({ label: 'Duman Stili', cost: st });
  }
  if ((draft.exhaustFlameColor ?? '#fb923c') !== (saved.exhaustFlameColor ?? '#fb923c')) {
    const fc = EXHAUST_FLAME_COLORS.find((c) => c.hex === draft.exhaustFlameColor)?.price ?? 320;
    if (fc > 0) items.push({ label: 'Alev Rengi', cost: fc });
  }
  if ((draft.liveryType ?? 'factory') !== (saved.liveryType ?? 'factory') && draft.liveryType !== 'factory') {
    const cost = LIVERY_OPTIONS.find((l) => l.value === draft.liveryType)?.price ?? 480;
    items.push({ label: 'Özel Kaplama', cost });
  }
  if ((draft.guardAccessory ?? 'none') !== (saved.guardAccessory ?? 'none') && draft.guardAccessory !== 'none') {
    const cost = ACCESSORY_OPTIONS.find((a) => a.value === draft.guardAccessory)?.price ?? 450;
    items.push({ label: 'Koruma Aksesuarı', cost });
  }
  const neonChanged =
    (draft.underglowEnabled ?? false) !== (saved.underglowEnabled ?? false) ||
    (draft.neonColor ?? 'none') !== (saved.neonColor ?? 'none');
  if (neonChanged && draft.underglowEnabled && draft.neonColor && draft.neonColor !== 'none') {
    items.push({ label: 'Alt Neon Işık', cost: 450 });
  }
  const savedPlate = normalizePlateText(saved.plateText);
  const draftPlate = normalizePlateText(draft.plateText);
  if (draftPlate !== savedPlate) {
    items.push({ label: 'Özel TR Plaka', cost: PLATE_PRICE });
  }

  return {
    total: items.reduce((sum, item) => sum + item.cost, 0),
    items,
  };
}

export const ModifyModal: React.FC<ModifyModalProps> = ({
  saveData,
  onClose,
  onOpenGarage,
  onStartPreview,
  onUpdatePreview,
  onApplyModsPurchase,
  onOrbitGarage,
  onZoomGarage,
  onSetGaragePreset,
  onToggleGarageAutoRotate,
  onSetGarageStageBounds,
  onRevPreview,
}) => {
  const activeSpec =
    MOTORCYCLES.find((b) => b.id === saveData.activeBikeId) ?? MOTORCYCLES[0];
  const savedMods = useMemo(
    () => saveData.bikeModsById[activeSpec.id] ?? DEFAULT_BIKE_MODS(activeSpec.defaultColor),
    [saveData.bikeModsById, activeSpec.id, activeSpec.defaultColor]
  );

  const [tab, setTab] = useState<ModTab>('paint');
  const [draft, setDraft] = useState<BikeMods>(() => ({ ...savedMods }));
  const [autoRotate, setAutoRotate] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [plateInput, setPlateInput] = useState<string>(savedMods.plateText ?? DEFAULT_PLATE_TEXT);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const isFounder = Boolean(saveData.founderMode);

  useEffect(() => {
    setDraft({ ...savedMods });
    setPlateInput(savedMods.plateText ?? DEFAULT_PLATE_TEXT);
    onStartPreview(activeSpec.id, savedMods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpec.id]);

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

  const updateDraft = (patch: Partial<BikeMods>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      onUpdatePreview(activeSpec.id, next);
      return next;
    });
    setMsg(null);
  };

  const handleTabChange = (nextTab: ModTab) => {
    setTab(nextTab);
    onSetGaragePreset(TAB_PRESET[nextTab]);
  };

  const breakdown = useMemo(() => computeModCost(savedMods, draft), [savedMods, draft]);
  const effectiveCost = isFounder ? 0 : breakdown.total;
  const hasChanges = breakdown.items.length > 0 || JSON.stringify(draft) !== JSON.stringify(savedMods);

  // Live stat delta preview
  const exhaustBonus = (t: BikeMods['exhaustType']) =>
    EXHAUST_OPTIONS.find((e) => e.value === t)?.powerBonusPct ?? 0;

  const statCompare = useMemo(() => {
    const sp = activeSpec.specialMod;
    const calc = (m: BikeMods) => {
      const exBoost = exhaustBonus(m.exhaustType);
      const turboLv = m.turboLevel ?? 0;
      const specLv = m.specialModLevel ?? 0;
      const spSpeed = sp?.speedBonusKmh ? specLv * sp.speedBonusKmh : 0;
      const spAccel = sp?.accelBonus ? specLv * sp.accelBonus : 0;
      const spBrake = sp?.brakeBonus ? specLv * sp.brakeBonus : 0;
      const spGrip = sp?.gripBonus ? specLv * sp.gripBonus : 0;
      return {
        speed: Math.round(activeSpec.maxSpeedKmh * (1 + m.engineLevel * 0.055 + turboLv * 0.04 + exBoost * 0.004) + spSpeed),
        accel: Math.min(100, Math.round(activeSpec.acceleration * 100 + m.engineLevel * 8 + turboLv * 7 + exBoost * 0.7 + spAccel * 100)),
        brake: Math.min(100, Math.round(activeSpec.braking * 100 + m.brakeLevel * 9 + spBrake * 100)),
        grip: Math.min(100, Math.round(activeSpec.grip * 100 + m.tireLevel * 8 + m.suspensionLevel * 5 + spGrip * 100)),
      };
    };
    return { before: calc(savedMods), after: calc(draft) };
  }, [activeSpec, savedMods, draft]);

  const handleApply = () => {
    const normalized: BikeMods = {
      ...draft,
      plateText: normalizePlateText(draft.plateText),
    };
    const ok = onApplyModsPurchase(activeSpec.id, normalized, effectiveCost);
    if (ok) {
      setMsg({
        text:
          isFounder && breakdown.total > 0
            ? 'Modifiye Kurucu Modu ile ücretsiz uygulandı!'
            : 'Parçalar takıldı ve motosikletine kaydedildi!',
        tone: 'ok',
      });
    } else {
      setMsg({ text: 'Yetersiz bakiye! Biraz daha görev tamamla.', tone: 'err' });
    }
  };

  const handleReset = () => {
    setDraft({ ...savedMods });
    setPlateInput(savedMods.plateText ?? DEFAULT_PLATE_TEXT);
    onUpdatePreview(activeSpec.id, savedMods);
    setMsg(null);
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

  const tabs: Array<{ id: ModTab; label: string; icon: React.ReactNode }> = [
    { id: 'paint', label: 'Boya', icon: <Palette className="h-3.5 w-3.5" /> },
    { id: 'performance', label: 'Motor', icon: <Gauge className="h-3.5 w-3.5" /> },
    { id: 'exhaust', label: 'Egzoz', icon: <Flame className="h-3.5 w-3.5" /> },
    { id: 'chassis', label: 'Jant', icon: <Wrench className="h-3.5 w-3.5" /> },
    { id: 'lights_plate', label: 'Far/Plaka', icon: <Lightbulb className="h-3.5 w-3.5" /> },
  ];

  const renderLevelCard = (
    title: string,
    hint: string,
    savedLv: number,
    draftLv: number,
    unitPrice: number,
    onChange: (lv: number) => void
  ) => (
    <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-white">{title}</div>
          <div className="text-[10px] text-slate-400">{hint}</div>
        </div>
        <span className="font-mono-num text-[11px] font-bold text-amber-300">
          Sv.{draftLv}/3
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((lv) => {
          const lockedLower = lv < savedLv;
          const active = draftLv === lv;
          const cost = lv > savedLv ? ((lv * (lv + 1)) / 2 - (savedLv * (savedLv + 1)) / 2) * unitPrice : 0;
          return (
            <button
              key={lv}
              type="button"
              disabled={lockedLower}
              onClick={() => onChange(lv)}
              className={`min-h-[42px] flex flex-col items-center justify-center rounded-lg border text-[11px] font-bold transition-colors ${
                active
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : lockedLower
                  ? 'border-emerald-500/30 bg-emerald-950/35 text-emerald-300/70 cursor-not-allowed'
                  : 'border-white/10 bg-slate-800/80 text-slate-200 hover:border-white/30'
              }`}
            >
              <span>{lv === 0 ? 'Std' : `Sv.${lv}`}</span>
              {lv > savedLv && (
                <span className={`font-mono-num text-[9px] ${active ? 'text-slate-900' : 'text-amber-300'}`}>
                  {isFounder ? '0 ₺' : `${cost}₺`}
                </span>
              )}
              {lv <= savedLv && lv > 0 && (
                <span className="text-[9px] text-emerald-400">Takılı</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderStatBar = (label: string, before: number, after: number, max: number, unit = '') => {
    const pctBefore = Math.min(100, (before / max) * 100);
    const pctAfter = Math.min(100, (after / max) * 100);
    const diff = after - before;
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] font-semibold">
          <span className="text-slate-300">{label}</span>
          <span className="font-mono-num text-white">
            {after}
            {unit}
            {diff > 0 && <span className="ml-1 text-emerald-400">(+{diff}{unit})</span>}
          </span>
        </div>
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-emerald-400"
            style={{ width: `${Math.max(pctBefore, pctAfter)}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-amber-400"
            style={{ width: `${pctBefore}%` }}
          />
        </div>
      </div>
    );
  };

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
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/70 to-transparent" />

        {/* Top Bar */}
        <div className="pointer-events-auto absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-slate-950/90 px-3 py-2 shadow-xl">
            <Wrench className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-lg font-extrabold tracking-wide text-white leading-none">
                MODİFİYE ATÖLYESİ
              </div>
              <div className="truncate text-[10px] font-semibold text-amber-300">
                {activeSpec.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenGarage}
              className="hidden sm:inline-flex min-h-[36px] lg:min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/90 px-2.5 text-[11px] lg:text-xs font-bold text-slate-200 hover:bg-slate-800 hover:text-white shadow-xl"
            >
              <Warehouse className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden md:inline">Garaj</span>
            </button>
            <div className="rounded-xl border border-emerald-400/35 bg-slate-950/90 px-2.5 py-1.5 lg:px-3 lg:py-2 font-mono-num text-xs font-bold text-emerald-300 shadow-xl">
              {saveData.money.toLocaleString('tr-TR')} ₺
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-slate-200 hover:bg-slate-800 hover:text-white shadow-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Camera Controls */}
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
                { id: 'cockpit', label: 'Kokpit' },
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

      {/* DEDICATED MODIFICATION PANEL — Side-by-side on mobile landscape */}
      <div className="pointer-events-auto flex max-h-[56dvh] md:max-h-full landscape:max-h-full md:h-full landscape:h-full w-full md:w-[320px] landscape:w-[320px] lg:w-[412px] xl:w-[448px] shrink-0 flex-col border-t md:border-t-0 landscape:border-t-0 md:border-l landscape:border-l border-white/15 bg-slate-950 shadow-2xl">
        {/* Category Tabs */}
        <div className="shrink-0 border-b border-white/10 p-2 lg:p-3">
          <div className="grid grid-cols-5 gap-1 rounded-xl border border-white/10 bg-slate-900 p-1">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`flex min-h-[36px] lg:min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[9px] lg:text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 lg:px-4 lg:py-3.5 space-y-3 lg:space-y-4">
          {isFounder && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/55 px-3 py-2 text-[11px] font-semibold text-amber-200">
              <Crown className="h-4 w-4 text-amber-300 shrink-0" />
              <span>Kurucu Modu aktif — tüm modifiye parçaları 0 ₺.</span>
            </div>
          )}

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

          {/* Compact Live Stat Preview */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-white/10 bg-slate-900/65 p-3">
            {renderStatBar('Son Hız', statCompare.before.speed, statCompare.after.speed, 320, ' km/s')}
            {renderStatBar('İvme', statCompare.before.accel, statCompare.after.accel, 100)}
            {renderStatBar('Frenleme', statCompare.before.brake, statCompare.after.brake, 100)}
            {renderStatBar('Yol Tutuşu', statCompare.before.grip, statCompare.after.grip, 100)}
          </div>

          {/* TAB: BOYA & GÖRÜNÜM */}
          {tab === 'paint' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Gövde Boyası
                  </span>
                  <span className="text-[11px] font-semibold text-amber-300">
                    {PAINT_PALETTE.find((p) => p.hex === draft.paintColor)?.name ?? 'Özel'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PAINT_PALETTE.map((c) => {
                    const active = draft.paintColor === c.hex;
                    const isSaved = savedMods.paintColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => updateDraft({ paintColor: c.hex })}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-colors ${
                          active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-slate-900/75 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="flex h-7 w-full items-center justify-center rounded-lg border border-white/20"
                          style={{ backgroundColor: c.hex }}
                        >
                          {active && (
                            <Check className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]" />
                          )}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-200 truncate max-w-full">
                          {c.name}
                        </span>
                        <span className="font-mono-num text-[9px] text-emerald-400">
                          {isSaved ? 'Mevcut' : isFounder ? '0 ₺' : `${c.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Sele Kaplaması
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {SEAT_COLORS.map((s) => {
                    const active = draft.seatColor === s.hex;
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => updateDraft({ seatColor: s.hex })}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] ${
                          active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-slate-900/75'
                        }`}
                      >
                        <span
                          className="h-5 w-full rounded-md border border-white/20"
                          style={{ backgroundColor: s.hex }}
                        />
                        <span className="truncate max-w-full font-semibold text-slate-200">
                          {s.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Kaplama Deseni
                  </div>
                  <div className="space-y-1.5">
                    {(
                      [
                        { value: 'none', label: 'Sade', price: 0 },
                        { value: 'racing', label: 'Yarış Şeritleri', price: 350 },
                        { value: 'flame', label: 'Alev Deseni', price: 450 },
                      ] as Array<{ value: DecalType; label: string; price: number }>
                    ).map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => updateDraft({ decalType: d.value })}
                        className={`flex w-full min-h-[38px] items-center justify-between rounded-lg border px-2.5 text-[11px] font-semibold ${
                          draft.decalType === d.value
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-white/10 bg-slate-900/75 text-slate-300'
                        }`}
                      >
                        <span>{d.label}</span>
                        <span className="font-mono-num text-[10px] text-amber-300">
                          {d.price === 0 || isFounder ? '0 ₺' : `${d.price}₺`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Ayna Seti
                  </div>
                  <div className="space-y-1.5">
                    {(
                      [
                        { value: 'round', label: 'Klasik Yuvarlak', price: 0 },
                        { value: 'sport', label: 'Spor Köşeli', price: 220 },
                        { value: 'none', label: 'Aynasız', price: 120 },
                      ] as Array<{ value: MirrorType; label: string; price: number }>
                    ).map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => updateDraft({ mirrorType: m.value })}
                        className={`flex w-full min-h-[38px] items-center justify-between rounded-lg border px-2.5 text-[11px] font-semibold ${
                          draft.mirrorType === m.value
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-white/10 bg-slate-900/75 text-slate-300'
                        }`}
                      >
                        <span>{m.label}</span>
                        <span className="font-mono-num text-[10px] text-amber-300">
                          {m.price === 0 || isFounder ? '0 ₺' : `${m.price}₺`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Özel Livery / Kaplama Serisi
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {LIVERY_OPTIONS.map((lv) => {
                    const active = (draft.liveryType ?? 'factory') === lv.value;
                    return (
                      <button
                        key={lv.value}
                        type="button"
                        onClick={() => updateDraft({ liveryType: lv.value as LiveryType })}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                          active ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/10 bg-slate-900/75 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="font-bold">{lv.label}</div>
                          <div className="text-[10px] text-slate-400">{lv.desc}</div>
                        </div>
                        <span className="font-mono-num text-[10px] font-bold text-amber-300">
                          {(savedMods.liveryType ?? 'factory') === lv.value
                            ? 'Mevcut'
                            : lv.price === 0 || isFounder
                            ? '0 ₺'
                            : `${lv.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Koruma Aksesuarı
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACCESSORY_OPTIONS.map((acc) => {
                    const active = (draft.guardAccessory ?? 'none') === acc.value;
                    return (
                      <button
                        key={acc.value}
                        type="button"
                        onClick={() => updateDraft({ guardAccessory: acc.value as GuardAccessoryType })}
                        className={`flex flex-col items-start rounded-xl border p-2.5 text-left text-xs ${
                          active ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/10 bg-slate-900/75 text-slate-300'
                        }`}
                      >
                        <span className="font-bold">{acc.label}</span>
                        <span className="text-[10px] text-slate-400 leading-tight">{acc.desc}</span>
                        <span className="mt-1 font-mono-num text-[10px] font-bold text-amber-300">
                          {(savedMods.guardAccessory ?? 'none') === acc.value
                            ? 'Takılı'
                            : acc.price === 0 || isFounder
                            ? '0 ₺'
                            : `${acc.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB: MOTOR & PERFORMANS */}
          {tab === 'performance' && (
            <div className="space-y-3">
              {renderLevelCard(
                'Motor Yükseltmesi',
                'Son hızı ve gaz tepkisini artırır',
                savedMods.engineLevel,
                draft.engineLevel,
                600,
                (engineLevel) => updateDraft({ engineLevel })
              )}
              {renderLevelCard(
                'Fren Sistemi',
                'Daha kısa duruş mesafesi ve güvenli viraj',
                savedMods.brakeLevel,
                draft.brakeLevel,
                400,
                (brakeLevel) => updateDraft({ brakeLevel })
              )}
              {renderLevelCard(
                'Lastik Hamuru',
                'Asfaltta daha yüksek yol tutuşu ve denge',
                savedMods.tireLevel,
                draft.tireLevel,
                450,
                (tireLevel) => updateDraft({ tireLevel })
              )}
              {renderLevelCard(
                'Turbo / Besleme Kiti',
                'Shift tuşuyla ekstra ivme ve üst hız artışı',
                savedMods.turboLevel ?? 0,
                draft.turboLevel ?? 0,
                950,
                (turboLevel) => updateDraft({ turboLevel })
              )}
              {activeSpec.specialMod && (
                <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/25 p-1">
                  {renderLevelCard(
                    `★ ${activeSpec.specialMod.name}`,
                    activeSpec.specialMod.desc,
                    savedMods.specialModLevel ?? 0,
                    draft.specialModLevel ?? 0,
                    activeSpec.specialMod.basePrice || 700,
                    (specialModLevel) => updateDraft({ specialModLevel })
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB: EGZOZ, SES & DUMAN */}
          {tab === 'exhaust' && (
            <div className="space-y-4">
              {onRevPreview && (
                <button
                  type="button"
                  onClick={() => onRevPreview(draft)}
                  className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 text-xs font-extrabold text-amber-200 hover:bg-amber-500/30 active:scale-[0.99] transition-all"
                >
                  <Flame className="h-4 w-4 text-amber-400" />
                  Gaz Ver · Ses &amp; Duman Testi
                </button>
              )}

              <div className="grid grid-cols-1 gap-2">
                {EXHAUST_OPTIONS.map((ex) => {
                  const active = draft.exhaustType === ex.value;
                  const isSaved = savedMods.exhaustType === ex.value;
                  return (
                    <button
                      key={ex.value}
                      type="button"
                      onClick={() => {
                        const next = { ...draft, exhaustType: ex.value };
                        updateDraft({ exhaustType: ex.value });
                        onRevPreview?.(next);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-slate-900/75 hover:border-white/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{ex.label}</span>
                          {ex.badge && (
                            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              {ex.badge}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {ex.value === 'stock'
                            ? 'Fabrika çıkışı özgün ton'
                            : 'Bu modele özel tok devir ve patlama sesi'}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono-num text-xs font-bold text-amber-300">
                        {isSaved ? 'Takılı' : ex.price === 0 || isFounder ? '0 ₺' : `${ex.price} ₺`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Exhaust Smoke Color */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Egzoz Dumanı Rengi
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {EXHAUST_SMOKE_COLORS.map((sc) => {
                    const active = (draft.exhaustSmokeColor ?? '#d1d5db') === sc.hex;
                    const isSaved = (savedMods.exhaustSmokeColor ?? '#d1d5db') === sc.hex;
                    return (
                      <button
                        key={sc.hex}
                        type="button"
                        onClick={() => {
                          const next = { ...draft, exhaustSmokeColor: sc.hex };
                          updateDraft({ exhaustSmokeColor: sc.hex });
                          onRevPreview?.(next);
                        }}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${
                          active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-slate-900/75'
                        }`}
                      >
                        <span
                          className="h-5 w-full rounded-md border border-white/25"
                          style={{ backgroundColor: sc.hex }}
                        />
                        <span className="text-[9px] font-bold text-slate-200 truncate max-w-full">{sc.name}</span>
                        <span className="font-mono-num text-[9px] text-amber-300">
                          {isSaved ? 'Seçili' : sc.price === 0 || isFounder ? '0 ₺' : `${sc.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exhaust Smoke Style */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Egzoz Dumanı Stili
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {EXHAUST_SMOKE_STYLES.map((st) => {
                    const active = (draft.exhaustSmokeStyle ?? 'normal') === st.value;
                    const isSaved = (savedMods.exhaustSmokeStyle ?? 'normal') === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => {
                          const next = { ...draft, exhaustSmokeStyle: st.value as ExhaustSmokeStyle };
                          updateDraft({ exhaustSmokeStyle: st.value as ExhaustSmokeStyle });
                          onRevPreview?.(next);
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs ${
                          active ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/10 bg-slate-900/75 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="font-bold">{st.label}</div>
                          <div className="text-[10px] text-slate-400">{st.desc}</div>
                        </div>
                        <span className="font-mono-num text-[10px] font-bold text-amber-300 shrink-0">
                          {isSaved ? 'Seçili' : st.price === 0 || isFounder ? '0 ₺' : `${st.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exhaust Flame Color */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Egzoz Alevi Rengi
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {EXHAUST_FLAME_COLORS.map((fc) => {
                    const active = (draft.exhaustFlameColor ?? '#fb923c') === fc.hex;
                    const isSaved = (savedMods.exhaustFlameColor ?? '#fb923c') === fc.hex;
                    return (
                      <button
                        key={fc.hex}
                        type="button"
                        onClick={() => {
                          const next = { ...draft, exhaustFlameColor: fc.hex };
                          updateDraft({ exhaustFlameColor: fc.hex });
                          onRevPreview?.(next);
                        }}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 ${
                          active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-slate-900/75'
                        }`}
                      >
                        <span
                          className="h-4 w-full rounded border border-white/25"
                          style={{ backgroundColor: fc.hex }}
                        />
                        <span className="text-[9px] font-bold text-slate-200 truncate max-w-full">{fc.name}</span>
                        <span className="font-mono-num text-[8px] text-amber-300">
                          {isSaved ? '✓' : fc.price === 0 || isFounder ? '0₺' : `${fc.price}₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB: SÜSPANSİYON & JANT */}
          {tab === 'chassis' && (
            <div className="space-y-4">
              {renderLevelCard(
                'Süspansiyon Kiti',
                'Tümsek ve sert inişlerde daha iyi sönümleme',
                savedMods.suspensionLevel,
                draft.suspensionLevel,
                420,
                (suspensionLevel) => updateDraft({ suspensionLevel })
              )}

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Jant Modeli
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'classic', label: 'Klasik', price: 0 },
                      { value: 'sport', label: 'Spor 5 Kol', price: 550 },
                      { value: 'gold', label: 'Yarış Serisi', price: 750 },
                    ] as Array<{ value: RimType; label: string; price: number }>
                  ).map((rim) => (
                    <button
                      key={rim.value}
                      type="button"
                      onClick={() => updateDraft({ rimType: rim.value })}
                      className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl border p-2 text-xs ${
                        draft.rimType === rim.value
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-slate-900/75 text-slate-300'
                      }`}
                    >
                      <span className="font-bold">{rim.label}</span>
                      <span className="font-mono-num text-[10px] text-amber-300">
                        {savedMods.rimType === rim.value
                          ? 'Takılı'
                          : rim.price === 0 || isFounder
                          ? '0 ₺'
                          : `${rim.price} ₺`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Jant Rengi
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {RIM_COLORS.map((rc) => {
                    const active = draft.rimColor === rc.hex;
                    return (
                      <button
                        key={rc.hex}
                        type="button"
                        onClick={() => updateDraft({ rimColor: rc.hex })}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2 ${
                          active ? 'border-amber-400 bg-amber-500/15' : 'border-white/10 bg-slate-900/75'
                        }`}
                      >
                        <span
                          className="h-6 w-full rounded-md border border-white/25"
                          style={{ backgroundColor: rc.hex }}
                        />
                        <span className="text-[10px] font-bold text-slate-200">{rc.name}</span>
                        <span className="font-mono-num text-[9px] text-amber-300">
                          {savedMods.rimColor === rc.hex ? 'Mevcut' : isFounder ? '0 ₺' : `${rc.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB: AYDINLATMA & PLAKA */}
          {tab === 'lights_plate' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Far Tipi
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'halogen', label: 'Standart Halojen', desc: 'Sıcak sarı far ışığı', price: 0 },
                      { value: 'xenon', label: 'Xenon LED Beyaz', desc: 'Gece yüksek görüş gücü', price: 420 },
                    ] as Array<{ value: HeadlightType; label: string; desc: string; price: number }>
                  ).map((hl) => (
                    <button
                      key={hl.value}
                      type="button"
                      onClick={() => {
                        updateDraft({ headlightType: hl.value });
                        onSetGaragePreset('front');
                      }}
                      className={`flex flex-col rounded-xl border p-3 text-left ${
                        draft.headlightType === hl.value
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-white/10 bg-slate-900/75'
                      }`}
                    >
                      <span className="text-xs font-bold text-white">{hl.label}</span>
                      <span className="mt-0.5 text-[10px] text-slate-400">{hl.desc}</span>
                      <span className="mt-1.5 font-mono-num text-[11px] font-bold text-amber-300">
                        {savedMods.headlightType === hl.value
                          ? 'Takılı'
                          : hl.price === 0 || isFounder
                          ? '0 ₺'
                          : `${hl.price} ₺`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Alt Neon Aydınlatma
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextEnabled = !(draft.underglowEnabled ?? false);
                      updateDraft({
                        underglowEnabled: nextEnabled,
                        neonColor:
                          nextEnabled && (!draft.neonColor || draft.neonColor === 'none')
                            ? '#38bdf8'
                            : draft.neonColor,
                      });
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                      draft.underglowEnabled
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {draft.underglowEnabled ? 'Açık' : 'Kapalı'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {NEON_COLORS.map((nc) => {
                    const active =
                      nc.hex === 'none'
                        ? !draft.underglowEnabled || draft.neonColor === 'none'
                        : Boolean(draft.underglowEnabled && draft.neonColor === nc.hex);
                    return (
                      <button
                        key={nc.hex}
                        type="button"
                        onClick={() =>
                          updateDraft({
                            underglowEnabled: nc.hex !== 'none',
                            neonColor: nc.hex,
                          })
                        }
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                          active ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-white/10 bg-slate-950 text-slate-300'
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                          style={{ backgroundColor: nc.hex === 'none' ? '#334155' : nc.hex }}
                        />
                        <span className="truncate">{nc.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Özel TR Plaka
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-amber-300">
                    {normalizePlateText(draft.plateText) === normalizePlateText(savedMods.plateText)
                      ? 'Mevcut'
                      : isFounder
                      ? '0 ₺'
                      : `${PLATE_PRICE} ₺`}
                  </span>
                </div>

                {/* Live Turkish License Plate Preview */}
                <div className="mx-auto flex h-12 max-w-[230px] overflow-hidden rounded-lg border-2 border-slate-900 bg-white shadow-lg">
                  <div className="flex w-8 shrink-0 flex-col items-center justify-end bg-blue-700 pb-1 text-[10px] font-black text-white">
                    TR
                  </div>
                  <div className="flex flex-1 items-center justify-center font-mono-num text-lg font-black tracking-widest text-slate-950">
                    {normalizePlateText(draft.plateText)}
                  </div>
                </div>

                <input
                  type="text"
                  maxLength={10}
                  value={plateInput}
                  onFocus={() => onSetGaragePreset('rear')}
                  onChange={(e) => {
                    setPlateInput(e.target.value);
                    updateDraft({ plateText: normalizePlateText(e.target.value) });
                  }}
                  placeholder="34 MK 01"
                  className="w-full min-h-[40px] rounded-lg border border-white/15 bg-slate-950 px-3 text-center font-mono-num text-sm font-bold uppercase tracking-widest text-white focus:border-amber-400 focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {PLATE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setPlateInput(preset);
                        updateDraft({ plateText: preset });
                        onSetGaragePreset('rear');
                      }}
                      className="rounded-lg border border-white/12 bg-slate-800 px-2 py-1 font-mono-num text-[10px] font-bold text-slate-200 hover:border-amber-400 hover:text-white"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer: Cost Breakdown & Apply */}
        <div className="shrink-0 border-t border-white/10 bg-slate-950 p-2 lg:p-3.5 space-y-1.5 lg:space-y-2.5">
          {breakdown.items.length > 0 && (
            <div className="flex items-center justify-between text-[10px] lg:text-[11px] text-slate-300">
              <span className="truncate pr-2">
                {breakdown.items.length} parça: {breakdown.items.map((i) => i.label).join(', ')}
              </span>
              <span className="shrink-0 font-mono-num font-bold text-amber-300">
                {effectiveCost === 0 ? '0 ₺' : `${effectiveCost.toLocaleString('tr-TR')} ₺`}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 lg:gap-2">
            <button
              type="button"
              disabled={!hasChanges}
              onClick={handleReset}
              className="flex min-h-[38px] lg:min-h-[44px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-slate-900 px-3 text-[11px] lg:text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Geri Al
            </button>
            <button
              type="button"
              disabled={!hasChanges || (!isFounder && saveData.money < effectiveCost)}
              onClick={handleApply}
              className="flex-1 min-h-[38px] lg:min-h-[44px] rounded-xl bg-amber-500 px-3 text-[11px] lg:text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 truncate"
            >
              {!hasChanges
                ? 'Değişiklik Yok'
                : effectiveCost === 0
                ? isFounder && breakdown.total > 0
                  ? 'Ücretsiz Uygula'
                  : 'Uygula'
                : `Uygula (${effectiveCost.toLocaleString('tr-TR')} ₺)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
