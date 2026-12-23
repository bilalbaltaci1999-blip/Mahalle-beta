import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Footprints,
  Glasses,
  RotateCcw,
  Shield,
  Shirt,
  Sparkles,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CLOTHING_CATALOG, DEFAULT_CLOTHING } from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import { ClothingConfig, SaveData } from '../game/types';

type WardrobeTab = 'top' | 'pants' | 'shoes' | 'gear' | 'presets';
type CameraFocus = 'full' | 'upper' | 'lower' | 'shoes' | 'head';

interface WardrobeModalProps {
  saveData: SaveData;
  onClose: () => void;
  onPreview: (cfg: ClothingConfig) => void;
  onOrbit: (deltaX: number) => void;
  onZoom: (delta: number) => void;
  onSetAngle: (angle: 'front' | 'side' | 'back') => void;
  onSetFocus: (focus: CameraFocus) => void;
  onSetStageBounds: (bounds: GarageStageBounds) => void;
  onSaveClothing: (cfg: ClothingConfig, cost: number, unlockedIds: string[]) => boolean;
}

const TAB_FOCUS: Record<WardrobeTab, CameraFocus> = {
  top: 'upper',
  pants: 'lower',
  shoes: 'shoes',
  gear: 'head',
  presets: 'full',
};

function normalizeDraft(raw: ClothingConfig): ClothingConfig {
  return {
    ...DEFAULT_CLOTHING,
    ...raw,
    innerShirtColor: raw.innerShirtColor ?? DEFAULT_CLOTHING.innerShirtColor ?? '#e2e8f0',
    pantsStyle: raw.pantsStyle ?? 'classic',
    shoeStyle: raw.shoeStyle ?? 'sneaker',
  };
}

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  saveData,
  onClose,
  onPreview,
  onOrbit,
  onZoom,
  onSetAngle,
  onSetFocus,
  onSetStageBounds,
  onSaveClothing,
}) => {
  const [tab, setTab] = useState<WardrobeTab>('top');
  const [draft, setDraft] = useState<ClothingConfig>(() => normalizeDraft(saveData.clothing));
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; lastX: number } | null>(null);

  const isFounder = Boolean(saveData.founderMode);

  // Sync stage bounds so the 3D character stays centered in the unobstructed viewport
  useEffect(() => {
    const syncBounds = () => {
      const el = stageRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = Math.max(1, window.visualViewport?.width || window.innerWidth);
      const vh = Math.max(1, window.visualViewport?.height || window.innerHeight);
      if (r.width < 20 || r.height < 20) return;
      onSetStageBounds({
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
  }, [onSetStageBounds]);

  // Push initial draft to live 3D character once on mount
  useEffect(() => {
    onPreview(draft);
    onSetFocus('upper');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTabChange = (nextTab: WardrobeTab) => {
    setTab(nextTab);
    onSetFocus(TAB_FOCUS[nextTab]);
  };

  const update = (patch: Partial<ClothingConfig>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      onPreview(next);
      return next;
    });
    setMsg(null);
  };

  const selectedJacket =
    CLOTHING_CATALOG.jackets.find((j) => j.style === draft.jacketStyle) ?? CLOTHING_CATALOG.jackets[0];
  const selectedPants =
    CLOTHING_CATALOG.pants.find((p) => p.style === (draft.pantsStyle ?? 'classic')) ?? CLOTHING_CATALOG.pants[0];
  const selectedShoe =
    CLOTHING_CATALOG.shoes.find((s) => s.style === (draft.shoeStyle ?? 'sneaker')) ?? CLOTHING_CATALOG.shoes[0];
  const selectedHelmet =
    CLOTHING_CATALOG.helmets.find((h) => h.type === draft.helmetType) ?? CLOTHING_CATALOG.helmets[0];

  const jacketOwned = saveData.ownedClothingIds.includes(selectedJacket.id);
  const pantsOwned = saveData.ownedClothingIds.includes(selectedPants.id);
  const shoeOwned = saveData.ownedClothingIds.includes(selectedShoe.id);
  const helmetOwned = saveData.ownedClothingIds.includes(selectedHelmet.id);

  const rawCost =
    (jacketOwned ? 0 : selectedJacket.price) +
    (pantsOwned ? 0 : selectedPants.price) +
    (shoeOwned ? 0 : selectedShoe.price) +
    (helmetOwned ? 0 : selectedHelmet.price);
  const totalCost = isFounder ? 0 : rawCost;

  const hasChanges = useMemo(() => {
    const saved = normalizeDraft(saveData.clothing);
    return (
      saved.jacketStyle !== draft.jacketStyle ||
      saved.jacketColor !== draft.jacketColor ||
      saved.innerShirtColor !== draft.innerShirtColor ||
      saved.pantsStyle !== draft.pantsStyle ||
      saved.pantsColor !== draft.pantsColor ||
      saved.shoeStyle !== draft.shoeStyle ||
      saved.shoeColor !== draft.shoeColor ||
      saved.helmetType !== draft.helmetType ||
      saved.helmetColor !== draft.helmetColor ||
      saved.sunglasses !== draft.sunglasses
    );
  }, [saveData.clothing, draft]);

  const showInnerColor =
    draft.jacketStyle === 'kara_cemil' ||
    draft.jacketStyle === 'vest' ||
    draft.jacketStyle === 'bomber' ||
    draft.jacketStyle === 'track' ||
    draft.jacketStyle === 'leather' ||
    draft.jacketStyle === 'denim' ||
    draft.jacketStyle === 'trench' ||
    draft.jacketStyle === 'suit';

  const handleReset = () => {
    const base = normalizeDraft(saveData.clothing);
    setDraft(base);
    onPreview(base);
    setMsg(null);
  };

  const handleSave = () => {
    const unlockedIds: string[] = [];
    if (!jacketOwned) unlockedIds.push(selectedJacket.id);
    if (!pantsOwned) unlockedIds.push(selectedPants.id);
    if (!shoeOwned) unlockedIds.push(selectedShoe.id);
    if (!helmetOwned) unlockedIds.push(selectedHelmet.id);
    const ok = onSaveClothing(draft, totalCost, unlockedIds);
    if (ok) {
      setMsg({
        text:
          isFounder && rawCost > 0
            ? 'Kombin Kurucu Modu ile ücretsiz uygulandı!'
            : 'Yeni görünüm kaydedildi ve karakterine uygulandı!',
        tone: 'ok',
      });
    } else {
      setMsg({ text: 'Yetersiz bakiye! Daha uygun bir kombin dene.', tone: 'err' });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { id: e.pointerId, lastX: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastX = e.clientX;
    onOrbit(dx);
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

  const tabs: Array<{ id: WardrobeTab; label: string; icon: React.ReactNode }> = [
    { id: 'top', label: 'Üst', icon: <Shirt className="h-3.5 w-3.5" /> },
    { id: 'pants', label: 'Pantolon', icon: <User className="h-3.5 w-3.5" /> },
    { id: 'shoes', label: 'Ayakkabı', icon: <Footprints className="h-3.5 w-3.5" /> },
    { id: 'gear', label: 'Kask & Göz', icon: <Glasses className="h-3.5 w-3.5" /> },
    { id: 'presets', label: 'Kombinler', icon: <Sparkles className="h-3.5 w-3.5" /> },
  ];

  const renderSwatches = (
    title: string,
    items: Array<{ name: string; hex: string }>,
    activeHex: string,
    onSelect: (hex: string) => void
  ) => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">{title}</span>
        <span className="text-[11px] font-medium text-amber-300">
          {items.find((i) => i.hex.toLowerCase() === activeHex.toLowerCase())?.name ?? 'Özel'}
        </span>
      </div>
      <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
        {items.map((c) => {
          const active = activeHex.toLowerCase() === c.hex.toLowerCase();
          return (
            <button
              key={c.hex}
              type="button"
              title={c.name}
              onClick={() => onSelect(c.hex)}
              className={`group relative flex h-10 items-center justify-center rounded-xl border-2 transition-transform active:scale-95 ${
                active ? 'border-amber-400 scale-[1.03] shadow-lg' : 'border-white/15 hover:border-white/45'
              }`}
              style={{ backgroundColor: c.hex }}
            >
              {active && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-950/75 text-amber-300">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex flex-col lg:flex-row pointer-events-none safe-top safe-bottom safe-left safe-right">
      {/* UNOBSTRUCTED 3D CHARACTER STAGE */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onLostPointerCapture={() => {
          dragRef.current = null;
        }}
        className="relative flex-1 min-h-[38dvh] lg:min-h-0 touch-none select-none cursor-grab active:cursor-grabbing pointer-events-auto"
      >
        {/* Soft vignette top/bottom for crisp controls without obscuring character */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/75 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/65 to-transparent" />

        {/* Stage Top Header */}
        <div className="pointer-events-auto absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 px-3 py-2 shadow-xl">
            <Shirt className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-lg font-extrabold tracking-wide text-white leading-none">
                GARDIROP & MODA
              </div>
              <div className="hidden sm:block text-[10px] text-slate-300">
                Döndürmek için sürükle · Canlı 3D önizleme
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-emerald-400/35 bg-slate-950/90 px-3 py-2 font-mono-num text-xs sm:text-sm font-bold text-emerald-300 shadow-xl">
              {saveData.money.toLocaleString('tr-TR')} ₺
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-slate-200 hover:bg-slate-800 hover:text-white shadow-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Stage Bottom Quick Angle & Zoom Controls */}
        <div
          className="pointer-events-auto absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/88 p-1 shadow-xl">
            {(
              [
                { id: 'front', label: 'Ön' },
                { id: 'side', label: 'Yan' },
                { id: 'back', label: 'Arka' },
              ] as const
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onSetAngle(a.id)}
                className="min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800 hover:text-white"
              >
                {a.label}
              </button>
            ))}
            <span className="mx-0.5 h-5 w-px bg-white/15" />
            <button
              type="button"
              onClick={() => onSetFocus('full')}
              className="min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold text-amber-300 hover:bg-slate-800"
            >
              Tam Boy
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/88 p-1 shadow-xl">
            <button
              type="button"
              aria-label="Yakınlaştır"
              onClick={() => onZoom(-0.32)}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Uzaklaştır"
              onClick={() => onZoom(0.32)}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* DETAILED WARDROBE STUDIO DRAWER */}
      <div className="pointer-events-auto flex max-h-[58dvh] lg:max-h-full lg:h-full w-full lg:w-[440px] xl:w-[468px] flex-col border-t lg:border-t-0 lg:border-l border-white/15 bg-slate-950 shadow-2xl">
        {/* Category Tabs */}
        <div className="shrink-0 border-b border-white/10 p-2.5 sm:p-3">
          <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-white/10 bg-slate-900 p-1">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] sm:text-[11px] font-bold transition-colors ${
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
        <div className="flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-4 space-y-4">
          {isFounder && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/55 px-3 py-2 text-[11px] font-semibold text-amber-200">
              <Crown className="h-4 w-4 text-amber-300 shrink-0" />
              <span>Kurucu Modu aktif — tüm kıyafet ve kombinler 0 ₺.</span>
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

          {/* TAB: ÜST GİYİM */}
          {tab === 'top' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Üst Modeli
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CLOTHING_CATALOG.jackets.map((item) => {
                    const owned = saveData.ownedClothingIds.includes(item.id);
                    const active = draft.jacketStyle === item.style;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => update({ jacketStyle: item.style })}
                        className={`flex flex-col rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-xs font-bold text-white leading-tight">{item.name}</span>
                          {active && <Check className="h-3.5 w-3.5 text-amber-300 shrink-0" />}
                        </div>
                        <span className="mt-0.5 text-[10px] text-slate-400 leading-snug">{item.desc}</span>
                        <span
                          className={`mt-1.5 font-mono-num text-[11px] font-bold ${
                            owned ? 'text-emerald-400' : isFounder ? 'text-amber-300' : 'text-amber-400'
                          }`}
                        >
                          {owned ? 'Dolabında' : isFounder ? '0 ₺ · Kurucu' : `${item.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderSwatches(
                'Üst Rengi',
                CLOTHING_CATALOG.jacketColors,
                draft.jacketColor,
                (jacketColor) => update({ jacketColor })
              )}

              {showInnerColor &&
                renderSwatches(
                  draft.jacketStyle === 'track' ? 'Şerit & Yaka Vurgusu' : 'İç Tişört Rengi',
                  CLOTHING_CATALOG.innerShirtColors,
                  draft.innerShirtColor ?? '#e2e8f0',
                  (innerShirtColor) => update({ innerShirtColor })
                )}
            </div>
          )}

          {/* TAB: PANTOLON */}
          {tab === 'pants' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Pantolon Kesimi
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CLOTHING_CATALOG.pants.map((item) => {
                    const owned = saveData.ownedClothingIds.includes(item.id);
                    const active = (draft.pantsStyle ?? 'classic') === item.style;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => update({ pantsStyle: item.style })}
                        className={`flex flex-col rounded-xl border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-xs font-bold text-white leading-tight">{item.name}</span>
                          {active && <Check className="h-3.5 w-3.5 text-amber-300 shrink-0" />}
                        </div>
                        <span className="mt-0.5 text-[10px] text-slate-400 leading-snug">{item.desc}</span>
                        <span
                          className={`mt-1.5 font-mono-num text-[11px] font-bold ${
                            owned ? 'text-emerald-400' : isFounder ? 'text-amber-300' : 'text-amber-400'
                          }`}
                        >
                          {owned ? 'Dolabında' : isFounder ? '0 ₺ · Kurucu' : `${item.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderSwatches(
                'Pantolon Rengi',
                CLOTHING_CATALOG.pantsColors,
                draft.pantsColor,
                (pantsColor) => update({ pantsColor })
              )}
            </div>
          )}

          {/* TAB: AYAKKABI */}
          {tab === 'shoes' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Ayakkabı Modeli
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {CLOTHING_CATALOG.shoes.map((item) => {
                    const owned = saveData.ownedClothingIds.includes(item.id);
                    const active = (draft.shoeStyle ?? 'sneaker') === item.style;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => update({ shoeStyle: item.style })}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">{item.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num text-xs font-bold ${
                            owned ? 'text-emerald-400' : isFounder ? 'text-amber-300' : 'text-amber-400'
                          }`}
                        >
                          {owned ? 'Dolabında' : isFounder ? '0 ₺' : `${item.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {renderSwatches(
                'Ayakkabı Rengi',
                CLOTHING_CATALOG.shoeColors,
                draft.shoeColor,
                (shoeColor) => update({ shoeColor })
              )}
            </div>
          )}

          {/* TAB: KASK & AKSESUAR */}
          {tab === 'gear' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() =>
                  update({
                    helmetType: draft.helmetType === 'none' ? 'full' : 'none',
                  })
                }
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  draft.helmetType !== 'none'
                    ? 'border-emerald-400/60 bg-emerald-500/15'
                    : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Shield
                    className={`h-4 w-4 ${
                      draft.helmetType !== 'none' ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Kask: {draft.helmetType === 'none' ? 'Kapalı' : 'Açık'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {draft.helmetType === 'none'
                        ? 'Tek dokunuşla kapalı kaskı tak'
                        : 'Tek dokunuşla kaskı çıkar'}
                    </div>
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    draft.helmetType !== 'none' ? 'bg-emerald-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      draft.helmetType !== 'none' ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Kask Seçimi
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {CLOTHING_CATALOG.helmets.map((item) => {
                    const owned = saveData.ownedClothingIds.includes(item.id);
                    const active = draft.helmetType === item.type;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => update({ helmetType: item.type })}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">{item.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
                        </div>
                        <span
                          className={`shrink-0 font-mono-num text-xs font-bold ${
                            owned ? 'text-emerald-400' : isFounder ? 'text-amber-300' : 'text-amber-400'
                          }`}
                        >
                          {owned ? 'Dolabında' : isFounder ? '0 ₺' : `${item.price} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {draft.helmetType !== 'none' &&
                renderSwatches(
                  'Kask Rengi',
                  CLOTHING_CATALOG.helmetColors,
                  draft.helmetColor,
                  (helmetColor) => update({ helmetColor })
                )}

              <button
                type="button"
                onClick={() => update({ sunglasses: !draft.sunglasses })}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  draft.sunglasses
                    ? 'border-amber-400/60 bg-amber-500/15'
                    : 'border-white/10 bg-slate-900/75 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Glasses className={`h-4 w-4 ${draft.sunglasses ? 'text-amber-300' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-white">Güneş Gözlüğü</div>
                    <div className="text-[10px] text-slate-400">
                      Kasksız veya açık kaskla takılır
                    </div>
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    draft.sunglasses ? 'bg-amber-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      draft.sunglasses ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>
          )}

          {/* TAB: HAZIR KOMBİNLER */}
          {tab === 'presets' && (
            <div className="grid grid-cols-1 gap-2">
              {CLOTHING_CATALOG.outfitPresets.map((preset) => {
                const j = CLOTHING_CATALOG.jackets.find((x) => x.style === preset.config.jacketStyle);
                const p = CLOTHING_CATALOG.pants.find((x) => x.style === preset.config.pantsStyle);
                const s = CLOTHING_CATALOG.shoes.find((x) => x.style === preset.config.shoeStyle);
                const h = CLOTHING_CATALOG.helmets.find((x) => x.type === preset.config.helmetType);
                const presetCost = isFounder
                  ? 0
                  : (j && !saveData.ownedClothingIds.includes(j.id) ? j.price : 0) +
                    (p && !saveData.ownedClothingIds.includes(p.id) ? p.price : 0) +
                    (s && !saveData.ownedClothingIds.includes(s.id) ? s.price : 0) +
                    (h && !saveData.ownedClothingIds.includes(h.id) ? h.price : 0);

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      update(preset.config);
                      onSetFocus('full');
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/75 p-3 text-left hover:border-amber-400/60 hover:bg-slate-900 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{preset.name}</span>
                        <span className="flex items-center gap-0.5">
                          <span
                            className="h-3 w-3 rounded-full border border-white/25"
                            style={{ backgroundColor: preset.config.jacketColor }}
                          />
                          <span
                            className="h-3 w-3 rounded-full border border-white/25"
                            style={{ backgroundColor: preset.config.pantsColor }}
                          />
                          <span
                            className="h-3 w-3 rounded-full border border-white/25"
                            style={{ backgroundColor: preset.config.shoeColor }}
                          />
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{preset.desc}</div>
                    </div>
                    <span className="shrink-0 font-mono-num text-xs font-bold text-emerald-400">
                      {presetCost === 0 ? 'Hazır' : `${presetCost} ₺`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Footer: Itemized Total & Primary CTA */}
        <div className="shrink-0 border-t border-white/10 bg-slate-950 p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span className="truncate pr-2">
              {selectedJacket.name} · {selectedPants.name} · {selectedShoe.name}
            </span>
            <span className="shrink-0 font-mono-num font-bold text-amber-300">
              {totalCost === 0 ? (isFounder && rawCost > 0 ? '0 ₺ (Kurucu)' : 'Ücretsiz') : `${totalCost} ₺`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasChanges}
              onClick={handleReset}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-3.5 text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sıfırla
            </button>
            <button
              type="button"
              disabled={!isFounder && saveData.money < totalCost}
              onClick={handleSave}
              className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 px-4 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {totalCost === 0
                ? isFounder && rawCost > 0
                  ? 'Ücretsiz Al ve Giy'
                  : hasChanges
                  ? 'Kıyafeti Giy ve Kaydet'
                  : 'Kaydedildi'
                : `Satın Al ve Giy (${totalCost} ₺)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
