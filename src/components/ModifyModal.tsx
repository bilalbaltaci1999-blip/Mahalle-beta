import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  RotateCcw,
  RotateCw,
  Shield,
  Warehouse,
  Zap,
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
import { WorkshopSkylineBg, WorkshopTopBar } from './garageVisuals';

type ModTab =
  | 'paint'
  | 'seat'
  | 'wrap'
  | 'rim'
  | 'engine'
  | 'exhaust'
  | 'smoke'
  | 'flame'
  | 'lights'
  | 'plate';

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
  seat: 'side',
  wrap: 'three_quarter',
  rim: 'side',
  engine: 'three_quarter',
  exhaust: 'rear',
  smoke: 'rear',
  flame: 'rear',
  lights: 'front',
  plate: 'rear',
};

const MOD_TABS: Array<{ id: ModTab; label: string }> = [
  { id: 'paint', label: 'BOYA' },
  { id: 'seat', label: 'SELE' },
  { id: 'wrap', label: 'KAPLAMA' },
  { id: 'rim', label: 'JANT' },
  { id: 'engine', label: 'MOTOR' },
  { id: 'exhaust', label: 'EGZOZ' },
  { id: 'smoke', label: 'DUMAN' },
  { id: 'flame', label: 'ALEV' },
  { id: 'lights', label: 'FAR' },
  { id: 'plate', label: 'PLAKA' },
];

function computeModCost(
  saved: BikeMods,
  draft: BikeMods
): { total: number; items: Array<{ label: string; cost: number }> } {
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
  if ((draft.specialModLevel ?? 0) > (saved.specialModLevel ?? 0)) {
    let cost = 0;
    for (let l = (saved.specialModLevel ?? 0) + 1; l <= (draft.specialModLevel ?? 0); l++) {
      cost += l * 700;
    }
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

/** Warm matte cream tile matching the Modifiye screenshot swatch grid */
const CreamSwatchTile: React.FC<{
  selected: boolean;
  swatchHex?: string;
  label: string;
  statusText: string;
  isSaved?: boolean;
  onClick: () => void;
  disabled?: boolean;
}> = ({ selected, swatchHex, label, statusText, isSaved = false, onClick, disabled = false }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`relative flex min-h-[68px] sm:min-h-[76px] flex-col items-center justify-center gap-1 rounded-[10px] px-1.5 py-2 text-center transition-all active:scale-[0.97] disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A] ${
      selected
        ? 'border-[2.5px] border-[#EAB83A] bg-[#F1E6D2] shadow-[0_0_0_2px_rgba(234,184,58,0.45),0_2px_0_#9E7413]'
        : 'border-[2px] border-[#A89677] bg-[#E5D7BE] shadow-[0_2px_0_#75664E] hover:bg-[#EDE0C9]'
    }`}
  >
    {swatchHex ? (
      <span
        className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border-[2px] border-[#3B2E1E]/35 shadow-inner"
        style={{ backgroundColor: swatchHex }}
      >
        {selected && (
          <Check className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] stroke-[3]" />
        )}
      </span>
    ) : (
      <span className="font-display text-sm sm:text-[15px] font-extrabold leading-tight text-[#1E160D]">
        {label}
      </span>
    )}

    {swatchHex && (
      <span className="w-full truncate text-[9.5px] font-extrabold text-[#362B1E] leading-none">
        {label}
      </span>
    )}

    <span
      className={`font-display text-[11px] sm:text-xs font-extrabold uppercase leading-none tabular-nums ${
        selected
          ? 'text-[#15753C]'
          : isSaved
          ? 'text-[#1B6B3A]'
          : 'text-[#211910]'
      }`}
    >
      {statusText}
    </span>
  </button>
);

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
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [plateInput, setPlateInput] = useState<string>(savedMods.plateText ?? DEFAULT_PLATE_TEXT);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
    setCompareOriginal(false);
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
  const effectiveCost = breakdown.total;
  const hasChanges = breakdown.items.length > 0 || JSON.stringify(draft) !== JSON.stringify(savedMods);

  const exhaustBonus = (t: BikeMods['exhaustType']) =>
    EXHAUST_OPTIONS.find((e) => e.value === t)?.powerBonusPct ?? 0;

  const statCompare = useMemo(() => {
    const sp = activeSpec.specialMod;
    const calc = (m: BikeMods) => {
      const exBoost = exhaustBonus(m.exhaustType);
      const specLv = m.specialModLevel ?? 0;
      const effMult = (1 + m.engineLevel * 0.08) * (1 + Math.min(0.12, exBoost / 160));
      const spSpeed = sp?.speedBonusKmh ? specLv * sp.speedBonusKmh : 0;
      const spAccel = sp?.accelBonus ? specLv * sp.accelBonus : 0;
      const spBrake = sp?.brakeBonus ? specLv * sp.brakeBonus : 0;
      const spGrip = sp?.gripBonus ? specLv * sp.gripBonus : 0;
      return {
        speed: Math.round(activeSpec.maxSpeedKmh * effMult + spSpeed),
        accel: Math.round((activeSpec.acceleration * effMult + spAccel) * 10) / 10,
        brake: Math.round((activeSpec.braking + spBrake) * (1 + m.brakeLevel * 0.14)),
        grip: Math.round(
          (activeSpec.grip + spGrip) * (1 + m.tireLevel * 0.1 + m.suspensionLevel * 0.03) * 100
        ),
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
      setCompareOriginal(false);
      const finishedStarter =
        (saveData.starterQuestStep ?? 0) === 4 &&
        !(saveData.starterQuestRewardedSteps ?? []).includes(5);
      setMsg({
        text: finishedStarter
          ? 'Modifiyeler kaydedildi! Görev 5/5 tamamlandı (+500 ₺ · +120 XP)'
          : 'Modifiyeler uygulandı ve motosikletine kaydedildi!',
        tone: 'ok',
      });
    } else {
      setMsg({ text: 'Yetersiz bakiye! Biraz daha görev tamamla.', tone: 'err' });
    }
  };

  const handleReset = () => {
    setCompareOriginal(false);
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

  const renderStatRow = (
    icon: React.ReactNode,
    label: string,
    before: number,
    after: number,
    max: number,
    unit = ''
  ) => {
    const pctBefore = Math.min(100, (before / max) * 100);
    const pctAfter = Math.min(100, (after / max) * 100);
    const diff = after - before;
    return (
      <div className="grid grid-cols-[14px_56px_minmax(0,1fr)_auto] items-center gap-1.5">
        <span className="flex items-center justify-center text-[#C8D6E0]">{icon}</span>
        <span className="truncate text-[10.5px] font-extrabold text-[#DCE5EC]">{label}</span>
        <div className="relative h-[8px] overflow-hidden rounded-full border border-[#344959] bg-[#13222E]">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[#34D399]"
            style={{ width: `${Math.max(pctBefore, pctAfter)}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#DFAB1E_0%,#F6D04A_100%)]"
            style={{ width: `${pctBefore}%` }}
          />
        </div>
        <span className="min-w-[44px] text-right font-mono-num text-[10px] font-bold text-[#DCE5EC] tabular-nums">
          {after}
          {unit}
          {diff > 0 ? <span className="ml-0.5 text-[#34D399]">+{diff}</span> : null}
        </span>
      </div>
    );
  };

  const renderUpgradeRow = (
    title: string,
    hint: string,
    savedLv: number,
    draftLv: number,
    unitPrice: number,
    onChange: (lv: number) => void
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
          {title}
        </span>
        <span className="text-[10.5px] font-semibold text-[#8CA2B2]">{hint}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((lv) => {
          const lockedLower = lv < savedLv;
          const active = draftLv === lv;
          const cost =
            lv > savedLv
              ? ((lv * (lv + 1)) / 2 - (savedLv * (savedLv + 1)) / 2) * unitPrice
              : 0;
          return (
            <CreamSwatchTile
              key={lv}
              selected={active}
              disabled={lockedLower}
              isSaved={lv > 0 && lv <= savedLv}
              label={lv === 0 ? 'Standart' : `Seviye ${lv}`}
              statusText={
                active
                  ? 'SEÇİLİ'
                  : lv <= savedLv && lv > 0
                  ? 'TAKILI'
                  : cost === 0
                  ? '0 ₺'
                  : `${cost.toLocaleString('tr-TR')} ₺`
              }
              onClick={() => onChange(lv)}
            />
          );
        })}
      </div>
    </div>
  );

  const rightPreviewLabel = useMemo(() => {
    switch (tab) {
      case 'paint':
        return PAINT_PALETTE.find((p) => p.hex === draft.paintColor)?.name ?? 'Özel Boya';
      case 'seat':
        return SEAT_COLORS.find((s) => s.hex === draft.seatColor)?.name ?? 'Özel Sele';
      case 'wrap':
        return LIVERY_OPTIONS.find((l) => l.value === (draft.liveryType ?? 'factory'))?.label ?? 'Kaplama';
      case 'rim':
        return RIM_COLORS.find((r) => r.hex === draft.rimColor)?.name ?? 'Jant';
      case 'engine':
        return `Motor Sv.${draft.engineLevel} · Fren Sv.${draft.brakeLevel}`;
      case 'exhaust':
        return EXHAUST_OPTIONS.find((e) => e.value === draft.exhaustType)?.label ?? 'Egzoz';
      case 'smoke':
        return EXHAUST_SMOKE_COLORS.find((c) => c.hex === (draft.exhaustSmokeColor ?? '#e2e8f0'))?.name ?? 'Duman';
      case 'flame':
        return EXHAUST_FLAME_COLORS.find((c) => c.hex === (draft.exhaustFlameColor ?? '#f97316'))?.name ?? 'Alev';
      case 'lights':
        return draft.headlightType === 'xenon' ? 'Xenon LED Far' : 'Standart Halojen';
      case 'plate':
        return normalizePlateText(draft.plateText);
    }
  }, [tab, draft]);

  return (
    <div
      className="fixed inset-0 z-30 flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden pointer-events-none safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-label="Modifiye"
    >
      {/* Top Riveted Banner + Back Arrow + Money Plaque */}
      <WorkshopTopBar
        title="MODİFİYE"
        money={saveData.money}
        onBack={onClose}
        secondaryAction={{
          label: 'Garaj',
          icon: <Warehouse className="h-3.5 w-3.5 text-[#F2BE36]" />,
          onClick: onOpenGarage,
        }}
      />

      {/* Main 2-Column Layout — Matches Screenshot 2 exactly */}
      <div className="flex min-h-0 flex-1 overflow-hidden flex-col min-[820px]:flex-row">
        {/* LEFT COLUMN: 2-row Tab Strip + Rounded Dark Box with Cream Option Tiles */}
        <div className="order-2 pointer-events-auto relative flex min-h-0 flex-1 flex-col bg-[#0B1B26] p-2 sm:p-3 sm:pr-2 min-[820px]:order-1">
          <WorkshopSkylineBg />

          {/* 2-Row Horizontal Pill Tabs (Matches Screenshot 2 exact golden active tab) */}
          <nav
            aria-label="Modifiye kategorileri"
            className="relative z-10 mb-2 grid shrink-0 grid-cols-5 gap-1.5"
          >
            {MOD_TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`min-w-0 flex min-h-[30px] sm:min-h-[34px] items-center justify-center rounded-full border px-0.5 sm:px-1.5 font-display text-[9px] min-[380px]:text-[10px] sm:text-[13px] font-extrabold uppercase tracking-wider transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A] ${
                    active
                      ? 'border-[#F7D76B] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] text-[#1A1306] shadow-[0_2px_0_#5E4108]'
                      : 'border-[#2D4252] bg-[#0F1F2B] text-[#E6E0D3] hover:border-[#4B667B] hover:bg-[#142938]'
                  }`}
                >
                  <span className="block min-w-0 truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Rounded Dark Content Container with Cream Tiles */}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col rounded-[14px] border border-[#2C4252] bg-[#0D1A24]/95 p-2.5 sm:p-3">
            {msg && (
              <div
                className={`mb-2 shrink-0 rounded-[9px] border px-3 py-1.5 text-xs font-bold ${
                  msg.tone === 'ok'
                    ? 'border-[#2B6E4A] bg-[#133223] text-[#8CE3B4]'
                    : 'border-[#7D2B24] bg-[#361513] text-[#F5A8A1]'
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y pr-0.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-3">
              {/* BOYA */}
              {tab === 'paint' && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-2.5">
                  {PAINT_PALETTE.map((c) => {
                    const active = draft.paintColor === c.hex;
                    const isSaved = savedMods.paintColor === c.hex;
                    return (
                      <CreamSwatchTile
                        key={c.hex}
                        selected={active}
                        isSaved={isSaved}
                        swatchHex={c.hex}
                        label={c.name}
                        statusText={active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : `${c.price} ₺`}
                        onClick={() => updateDraft({ paintColor: c.hex })}
                      />
                    );
                  })}
                </div>
              )}

              {/* SELE */}
              {tab === 'seat' && (
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
                  {SEAT_COLORS.map((s) => {
                    const active = draft.seatColor === s.hex;
                    const isSaved = savedMods.seatColor === s.hex;
                    return (
                      <CreamSwatchTile
                        key={s.hex}
                        selected={active}
                        isSaved={isSaved}
                        swatchHex={s.hex}
                        label={s.name}
                        statusText={
                          active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : s.price === 0 ? '0 ₺' : `${s.price} ₺`
                        }
                        onClick={() => updateDraft({ seatColor: s.hex })}
                      />
                    );
                  })}
                </div>
              )}

              {/* KAPLAMA, DESEN, AYNA, KORUMA */}
              {tab === 'wrap' && (
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Özel Livery Serisi
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LIVERY_OPTIONS.map((lv) => {
                        const active = (draft.liveryType ?? 'factory') === lv.value;
                        const isSaved = (savedMods.liveryType ?? 'factory') === lv.value;
                        return (
                          <CreamSwatchTile
                            key={lv.value}
                            selected={active}
                            isSaved={isSaved}
                            label={lv.label}
                            statusText={
                              active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : lv.price === 0 ? '0 ₺' : `${lv.price} ₺`
                            }
                            onClick={() => updateDraft({ liveryType: lv.value as LiveryType })}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Kaplama Deseni
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { value: 'none', label: 'Sade', price: 0 },
                          { value: 'racing', label: 'Yarış Şeritleri', price: 350 },
                          { value: 'flame', label: 'Alev Deseni', price: 450 },
                        ] as Array<{ value: DecalType; label: string; price: number }>
                      ).map((d) => {
                        const active = draft.decalType === d.value;
                        const isSaved = savedMods.decalType === d.value;
                        return (
                          <CreamSwatchTile
                            key={d.value}
                            selected={active}
                            isSaved={isSaved}
                            label={d.label}
                            statusText={active ? 'SEÇİLİ' : d.price === 0 ? '0 ₺' : `${d.price} ₺`}
                            onClick={() => updateDraft({ decalType: d.value })}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                        Koruma Aksesuarı
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {ACCESSORY_OPTIONS.map((acc) => {
                          const active = (draft.guardAccessory ?? 'none') === acc.value;
                          const isSaved = (savedMods.guardAccessory ?? 'none') === acc.value;
                          return (
                            <CreamSwatchTile
                              key={acc.value}
                              selected={active}
                              isSaved={isSaved}
                              label={acc.label}
                              statusText={
                                active ? 'SEÇİLİ' : isSaved ? 'TAKILI' : acc.price === 0 ? '0 ₺' : `${acc.price} ₺`
                              }
                              onClick={() =>
                                updateDraft({ guardAccessory: acc.value as GuardAccessoryType })
                              }
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                        Ayna Seti
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { value: 'round', label: 'Yuvarlak', price: 0 },
                            { value: 'sport', label: 'Spor', price: 220 },
                            { value: 'none', label: 'Aynasız', price: 120 },
                          ] as Array<{ value: MirrorType; label: string; price: number }>
                        ).map((m) => {
                          const active = draft.mirrorType === m.value;
                          const isSaved = savedMods.mirrorType === m.value;
                          return (
                            <CreamSwatchTile
                              key={m.value}
                              selected={active}
                              isSaved={isSaved}
                              label={m.label}
                              statusText={active ? 'SEÇİLİ' : m.price === 0 ? '0 ₺' : `${m.price} ₺`}
                              onClick={() => updateDraft({ mirrorType: m.value })}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* JANT & SÜSPANSİYON */}
              {tab === 'rim' && (
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Jant Modeli
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { value: 'classic', label: 'Klasik', price: 0 },
                          { value: 'sport', label: 'Spor 5 Kol', price: 550 },
                          { value: 'gold', label: 'Yarış Serisi', price: 750 },
                        ] as Array<{ value: RimType; label: string; price: number }>
                      ).map((rim) => {
                        const active = draft.rimType === rim.value;
                        const isSaved = savedMods.rimType === rim.value;
                        return (
                          <CreamSwatchTile
                            key={rim.value}
                            selected={active}
                            isSaved={isSaved}
                            label={rim.label}
                            statusText={
                              active ? 'SEÇİLİ' : isSaved ? 'TAKILI' : rim.price === 0 ? '0 ₺' : `${rim.price} ₺`
                            }
                            onClick={() => updateDraft({ rimType: rim.value })}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Jant Rengi
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {RIM_COLORS.map((rc) => {
                        const active = draft.rimColor === rc.hex;
                        const isSaved = savedMods.rimColor === rc.hex;
                        return (
                          <CreamSwatchTile
                            key={rc.hex}
                            selected={active}
                            isSaved={isSaved}
                            swatchHex={rc.hex}
                            label={rc.name}
                            statusText={active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : `${rc.price} ₺`}
                            onClick={() => updateDraft({ rimColor: rc.hex })}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {renderUpgradeRow(
                    'Süspansiyon Kiti',
                    'Yol dengesi & esneme',
                    savedMods.suspensionLevel,
                    draft.suspensionLevel,
                    420,
                    (suspensionLevel) => updateDraft({ suspensionLevel })
                  )}
                </div>
              )}

              {/* MOTOR & PERFORMANS */}
              {tab === 'engine' && (
                <div className="space-y-3">
                  {renderUpgradeRow(
                    'Motor Yükseltmesi',
                    'Son hız & gaz tepkisi',
                    savedMods.engineLevel,
                    draft.engineLevel,
                    600,
                    (engineLevel) => updateDraft({ engineLevel })
                  )}
                  {renderUpgradeRow(
                    'Fren Sistemi',
                    'Kısa duruş mesafesi',
                    savedMods.brakeLevel,
                    draft.brakeLevel,
                    400,
                    (brakeLevel) => updateDraft({ brakeLevel })
                  )}
                  {renderUpgradeRow(
                    'Lastik Hamuru',
                    'Yüksek yol tutuşu',
                    savedMods.tireLevel,
                    draft.tireLevel,
                    450,
                    (tireLevel) => updateDraft({ tireLevel })
                  )}
                  {activeSpec.specialMod &&
                    renderUpgradeRow(
                      `★ ${activeSpec.specialMod.name}`,
                      activeSpec.specialMod.desc,
                      savedMods.specialModLevel ?? 0,
                      draft.specialModLevel ?? 0,
                      activeSpec.specialMod.basePrice || 700,
                      (specialModLevel) => updateDraft({ specialModLevel })
                    )}
                </div>
              )}

              {/* EGZOZ */}
              {tab === 'exhaust' && (
                <div className="space-y-2.5">
                  {onRevPreview && (
                    <button
                      type="button"
                      onClick={() => onRevPreview(draft)}
                      className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-[10px] border-[2px] border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] font-display text-sm font-extrabold uppercase tracking-wider text-[#1A1306] shadow-[0_2px_0_#473105] active:translate-y-[1px]"
                    >
                      <Flame className="h-4 w-4" />
                      Gaz Ver · Egzoz Ses Testi
                    </button>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {EXHAUST_OPTIONS.map((ex) => {
                      const active = draft.exhaustType === ex.value;
                      const isSaved = savedMods.exhaustType === ex.value;
                      return (
                        <CreamSwatchTile
                          key={ex.value}
                          selected={active}
                          isSaved={isSaved}
                          label={ex.badge ? `${ex.label} (${ex.badge})` : ex.label}
                          statusText={
                            active ? 'SEÇİLİ' : isSaved ? 'TAKILI' : ex.price === 0 ? '0 ₺' : `${ex.price} ₺`
                          }
                          onClick={() => {
                            const next = { ...draft, exhaustType: ex.value };
                            updateDraft({ exhaustType: ex.value });
                            onRevPreview?.(next);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DUMAN */}
              {tab === 'smoke' && (
                <div className="space-y-3">
                  {onRevPreview && (
                    <button
                      type="button"
                      onClick={() => onRevPreview(draft)}
                      className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-[10px] border-[2px] border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] font-display text-sm font-extrabold uppercase tracking-wider text-[#1A1306] shadow-[0_2px_0_#473105] active:translate-y-[1px]"
                    >
                      <Flame className="h-4 w-4" />
                      Dumanı Canlı Test Et
                    </button>
                  )}

                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Duman Rengi
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {EXHAUST_SMOKE_COLORS.map((sc) => {
                        const active = (draft.exhaustSmokeColor ?? '#d1d5db') === sc.hex;
                        const isSaved = (savedMods.exhaustSmokeColor ?? '#d1d5db') === sc.hex;
                        return (
                          <CreamSwatchTile
                            key={sc.hex}
                            selected={active}
                            isSaved={isSaved}
                            swatchHex={sc.hex}
                            label={sc.name}
                            statusText={
                              active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : sc.price === 0 ? '0 ₺' : `${sc.price} ₺`
                            }
                            onClick={() => {
                              const next = { ...draft, exhaustSmokeColor: sc.hex };
                              updateDraft({ exhaustSmokeColor: sc.hex });
                              onRevPreview?.(next);
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Duman Stili
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {EXHAUST_SMOKE_STYLES.map((st) => {
                        const active = (draft.exhaustSmokeStyle ?? 'normal') === st.value;
                        const isSaved = (savedMods.exhaustSmokeStyle ?? 'normal') === st.value;
                        return (
                          <CreamSwatchTile
                            key={st.value}
                            selected={active}
                            isSaved={isSaved}
                            label={st.label}
                            statusText={
                              active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : st.price === 0 ? '0 ₺' : `${st.price} ₺`
                            }
                            onClick={() => {
                              const next = { ...draft, exhaustSmokeStyle: st.value as ExhaustSmokeStyle };
                              updateDraft({ exhaustSmokeStyle: st.value as ExhaustSmokeStyle });
                              onRevPreview?.(next);
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ALEV */}
              {tab === 'flame' && (
                <div className="space-y-3">
                  {onRevPreview && (
                    <button
                      type="button"
                      onClick={() => onRevPreview(draft)}
                      className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-[10px] border-[2px] border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] font-display text-sm font-extrabold uppercase tracking-wider text-[#1A1306] shadow-[0_2px_0_#473105] active:translate-y-[1px]"
                    >
                      <Flame className="h-4 w-4" />
                      Patlama &amp; Alev Testi
                    </button>
                  )}

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {EXHAUST_FLAME_COLORS.map((fc) => {
                      const active = (draft.exhaustFlameColor ?? '#fb923c') === fc.hex;
                      const isSaved = (savedMods.exhaustFlameColor ?? '#fb923c') === fc.hex;
                      return (
                        <CreamSwatchTile
                          key={fc.hex}
                          selected={active}
                          isSaved={isSaved}
                          swatchHex={fc.hex}
                          label={fc.name}
                          statusText={
                            active ? 'SEÇİLİ' : isSaved ? 'MEVCUT' : fc.price === 0 ? '0 ₺' : `${fc.price} ₺`
                          }
                          onClick={() => {
                            const next = { ...draft, exhaustFlameColor: fc.hex };
                            updateDraft({ exhaustFlameColor: fc.hex });
                            onRevPreview?.(next);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* FAR & NEON */}
              {tab === 'lights' && (
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Ön Far Tipi
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { value: 'halogen', label: 'Standart Halojen', price: 0 },
                          { value: 'xenon', label: 'Xenon LED Beyaz', price: 420 },
                        ] as Array<{ value: HeadlightType; label: string; price: number }>
                      ).map((hl) => {
                        const active = draft.headlightType === hl.value;
                        const isSaved = savedMods.headlightType === hl.value;
                        return (
                          <CreamSwatchTile
                            key={hl.value}
                            selected={active}
                            isSaved={isSaved}
                            label={hl.label}
                            statusText={
                              active ? 'SEÇİLİ' : isSaved ? 'TAKILI' : hl.price === 0 ? '0 ₺' : `${hl.price} ₺`
                            }
                            onClick={() => {
                              updateDraft({ headlightType: hl.value });
                              onSetGaragePreset('front');
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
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
                        className={`rounded-full border px-3 py-0.5 text-[10.5px] font-extrabold uppercase ${
                          draft.underglowEnabled
                            ? 'border-[#F7D76B] bg-[#EAB83A] text-[#1A1306]'
                            : 'border-[#3B5263] bg-[#162733] text-[#C8D6E0]'
                        }`}
                      >
                        {draft.underglowEnabled ? 'AÇIK' : 'KAPALI'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {NEON_COLORS.map((nc) => {
                        const active =
                          nc.hex === 'none'
                            ? !draft.underglowEnabled || draft.neonColor === 'none'
                            : Boolean(draft.underglowEnabled && draft.neonColor === nc.hex);
                        return (
                          <CreamSwatchTile
                            key={nc.hex}
                            selected={active}
                            swatchHex={nc.hex === 'none' ? '#334155' : nc.hex}
                            label={nc.name}
                            statusText={active ? 'SEÇİLİ' : nc.price === 0 ? '0 ₺' : `${nc.price} ₺`}
                            onClick={() =>
                              updateDraft({
                                underglowEnabled: nc.hex !== 'none',
                                neonColor: nc.hex,
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* PLAKA */}
              {tab === 'plate' && (
                <div className="space-y-3 rounded-[10px] border border-[#2C4252] bg-[#10202C] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Özel TR Plaka
                    </span>
                    <span className="font-mono-num text-xs font-extrabold text-[#F2C13A]">
                      {normalizePlateText(draft.plateText) === normalizePlateText(savedMods.plateText)
                        ? 'MEVCUT'
                        : `${PLATE_PRICE} ₺`}
                    </span>
                  </div>

                  {/* Matte Brushed TR License Plate Preview */}
                  <div className="mx-auto flex h-12 max-w-[240px] overflow-hidden rounded-[8px] border-[2.5px] border-[#1A202C] bg-[#D6DCE2] shadow-lg">
                    <div className="flex w-9 shrink-0 flex-col items-center justify-end bg-[#18438A] pb-1 text-[10px] font-black text-[#E8EEF5]">
                      TR
                    </div>
                    <div className="flex flex-1 items-center justify-center font-mono-num text-xl font-black tracking-widest text-[#12161C]">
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
                    className="w-full min-h-[42px] rounded-[9px] border-[2px] border-[#354E61] bg-[#0B161F] px-3 text-center font-mono-num text-base font-extrabold uppercase tracking-widest text-[#F3EEE3] focus:border-[#EAB83A] focus:outline-none"
                  />

                  <div className="flex flex-wrap justify-center gap-1.5">
                    {PLATE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setPlateInput(preset);
                          updateDraft({ plateText: preset });
                          onSetGaragePreset('rear');
                        }}
                        className="rounded-[8px] border-[1.5px] border-[#A89677] bg-[#E5D7BE] px-2.5 py-1 font-mono-num text-[11px] font-extrabold text-[#1E160D] hover:bg-[#EDE0C9]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Transparent Live 3D Stage + Solid Dark Summary & Primary Action Button */}
        <div className="order-1 relative flex h-[40dvh] min-h-[235px] max-h-[330px] w-full shrink-0 flex-col pointer-events-none min-[820px]:order-2 min-[820px]:h-auto min-[820px]:max-h-none min-[820px]:min-h-0 min-[820px]:w-[264px] min-[1024px]:w-[328px] min-[1280px]:w-[356px] min-[820px]:shrink-0">
          <div className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-3 bg-[#0B1B26] z-10" />
          <div className="hidden sm:block pointer-events-none absolute inset-x-0 top-0 h-3 bg-[#0B1B26] z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2 sm:h-3 bg-[#0B1B26] z-10" />

          <div className="flex min-h-0 flex-1 flex-col sm:pt-3 sm:pr-3 sm:pb-3">
            {/* LIVE 3D SHOWROOM WINDOW (Transparent directly over Three.js canvas!) */}
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={releasePointer}
              onPointerCancel={releasePointer}
              onLostPointerCapture={() => {
                dragRef.current = null;
              }}
              className="pointer-events-auto relative h-[22dvh] min-h-[120px] max-h-[190px] shrink-0 min-[820px]:h-auto min-[820px]:max-h-none min-[820px]:flex-1 min-[820px]:min-h-[135px] touch-none select-none cursor-grab active:cursor-grabbing rounded-t-[14px] border-x border-t border-[#2C4252] bg-transparent shadow-[inset_0_0_26px_rgba(8,18,26,0.68)] overflow-hidden"
            >
              <div
                className="pointer-events-auto absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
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
                    className="rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold text-[#CBD7E0] hover:bg-[#1B3447] hover:text-white"
                  >
                    {p.label}
                  </button>
                ))}
                {hasChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextOrig = !compareOriginal;
                      setCompareOriginal(nextOrig);
                      onUpdatePreview(activeSpec.id, nextOrig ? savedMods : draft);
                    }}
                    className={`ml-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-extrabold transition ${
                      compareOriginal
                        ? 'border-amber-300 bg-amber-400 text-slate-950'
                        : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35'
                    }`}
                  >
                    {compareOriginal ? 'Önce' : 'Sonra'}
                  </button>
                )}
              </div>

              <div
                className="pointer-events-auto absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Oto döndür"
                  onClick={() => setAutoRotate(onToggleGarageAutoRotate())}
                  className={`flex h-6 w-6 items-center justify-center rounded-[5px] ${
                    autoRotate ? 'bg-[#EAB83A] text-[#141008]' : 'text-[#CBD7E0] hover:bg-[#1B3447]'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Yakınlaştır"
                  onClick={() => onZoomGarage(-0.35)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Uzaklaştır"
                  onClick={() => onZoomGarage(0.35)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* BOTTOM SOLID SUMMARY & APPLY BUTTON (Matches Screenshot 2 right panel) */}
            <div className="pointer-events-auto min-h-0 flex-1 overflow-y-auto overscroll-contain shrink-0 sm:rounded-b-[14px] border-x border-b border-t border-[#2C4252] bg-[#0C1922] px-3 sm:px-3.5 py-1.5 sm:py-3 space-y-1.5 min-[820px]:flex-none min-[820px]:overflow-visible">
              <div className="text-center">
                <h2 className="truncate font-display text-lg sm:text-xl font-extrabold tracking-wide text-[#F3EEE3] leading-tight">
                  {rightPreviewLabel}
                </h2>
                <p className="truncate text-[10.5px] font-semibold text-[#8CA2B2]">
                  {activeSpec.name}
                  {breakdown.items.length > 0 && ` · ${breakdown.items.length} değişiklik`}
                </p>
              </div>

              <div className="hidden min-[820px]:block space-y-1">
                {renderStatRow(
                  <Gauge className="h-3 w-3" />,
                  'Hız',
                  statCompare.before.speed,
                  statCompare.after.speed,
                  195
                )}
                {renderStatRow(
                  <Zap className="h-3 w-3" />,
                  'İvme',
                  statCompare.before.accel,
                  statCompare.after.accel,
                  32
                )}
                {renderStatRow(
                  <Shield className="h-3 w-3" />,
                  'Fren',
                  statCompare.before.brake,
                  statCompare.after.brake,
                  62
                )}
                {renderStatRow(
                  <Droplets className="h-3 w-3" />,
                  'Tutuş',
                  statCompare.before.grip,
                  statCompare.after.grip,
                  185
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                {hasChanges && (
                  <button
                    type="button"
                    onClick={handleReset}
                    aria-label="Değişiklikleri geri al"
                    className="flex min-h-[40px] sm:min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border-[2px] border-[#334B5D] bg-[#142634] px-2.5 text-[#DCE5EC] hover:bg-[#1B3345]"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={!hasChanges || saveData.money < effectiveCost}
                  onClick={handleApply}
                  className={`flex flex-1 min-h-[40px] sm:min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border-[2px] px-3 font-display text-base sm:text-lg font-extrabold uppercase tracking-wider transition-transform active:translate-y-[1px] whitespace-nowrap ${
                    !hasChanges
                      ? 'border-[#384D5C] bg-[#16232D] text-[#E6E0D3] cursor-default'
                      : saveData.money >= effectiveCost
                      ? 'border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] text-[#1A1306] shadow-[0_2px_0_#473105] hover:bg-[linear-gradient(180deg,#F8C946_0%,#D49818_100%)]'
                      : 'border-[#4D302D] bg-[#211A1B] text-[#B8908C] cursor-not-allowed'
                  }`}
                >
                  {!hasChanges && <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-[#F3EEE3]" />}
                  <span>
                    {!hasChanges
                      ? 'SEÇİLİ'
                      : saveData.money < effectiveCost
                      ? 'YETERSİZ BAKİYE'
                      : effectiveCost === 0
                      ? 'UYGULA'
                      : `UYGULA · ${effectiveCost.toLocaleString('tr-TR')} ₺`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
