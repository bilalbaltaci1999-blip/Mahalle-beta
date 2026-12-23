import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Glasses,
  RotateCcw,
  Shield,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CLOTHING_CATALOG, DEFAULT_CLOTHING } from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import { ClothingConfig, SaveData } from '../game/types';
import { WorkshopSkylineBg, WorkshopTopBar } from './garageVisuals';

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

const STORE_TABS: Array<{ id: WardrobeTab; label: string }> = [
  { id: 'top', label: 'ÜST' },
  { id: 'pants', label: 'PANTOLON' },
  { id: 'shoes', label: 'AYAKKABI' },
  { id: 'gear', label: 'KASK & GÖZ' },
  { id: 'presets', label: 'KOMBİNLER' },
];

function normalizeDraft(raw: ClothingConfig): ClothingConfig {
  return {
    ...DEFAULT_CLOTHING,
    ...raw,
    innerShirtColor: raw.innerShirtColor ?? DEFAULT_CLOTHING.innerShirtColor ?? '#e2e8f0',
    pantsStyle: raw.pantsStyle ?? 'classic',
    shoeStyle: raw.shoeStyle ?? 'sneaker',
  };
}

/** Warm matte cream tile matching the Garaj & Modifiye workshop aesthetic */
const StoreCreamTile: React.FC<{
  selected: boolean;
  swatchHex?: string;
  title: string;
  desc?: string;
  statusText: string;
  owned?: boolean;
  onClick: () => void;
}> = ({ selected, swatchHex, title, desc, statusText, owned = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex flex-col items-center justify-center gap-1 rounded-[10px] px-2 py-2 text-center transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A] ${
      swatchHex ? 'min-h-[68px]' : 'min-h-[64px]'
    } ${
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
        {title}
      </span>
    )}

    {swatchHex && (
      <span className="w-full truncate text-[9.5px] font-extrabold text-[#362B1E] leading-none">
        {title}
      </span>
    )}

    {desc && !swatchHex && (
      <span className="line-clamp-1 text-[9.5px] font-semibold text-[#544632] leading-tight">
        {desc}
      </span>
    )}

    <span
      className={`font-display text-[11px] sm:text-xs font-extrabold uppercase leading-none tabular-nums ${
        selected
          ? 'text-[#15753C]'
          : owned
          ? 'text-[#1B6B3A]'
          : 'text-[#211910]'
      }`}
    >
      {statusText}
    </span>
  </button>
);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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

  const totalCost =
    (jacketOwned ? 0 : selectedJacket.price) +
    (pantsOwned ? 0 : selectedPants.price) +
    (shoeOwned ? 0 : selectedShoe.price) +
    (helmetOwned ? 0 : selectedHelmet.price);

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
    draft.jacketStyle === 'reis' ||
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
        text: 'Yeni görünüm kaydedildi ve karakterine uygulandı!',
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

  const renderSwatches = (
    title: string,
    items: Array<{ name: string; hex: string }>,
    activeHex: string,
    onSelect: (hex: string) => void
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
          {title}
        </span>
        <span className="text-[11px] font-bold text-[#F2C13A]">
          {items.find((i) => i.hex.toLowerCase() === activeHex.toLowerCase())?.name ?? 'Özel'}
        </span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {items.map((c) => {
          const active = activeHex.toLowerCase() === c.hex.toLowerCase();
          return (
            <StoreCreamTile
              key={c.hex}
              selected={active}
              swatchHex={c.hex}
              title={c.name}
              statusText={active ? 'SEÇİLİ' : 'SEÇ'}
              onClick={() => onSelect(c.hex)}
            />
          );
        })}
      </div>
    </div>
  );

  const previewHeading = useMemo(() => {
    switch (tab) {
      case 'top':
        return selectedJacket.name;
      case 'pants':
        return selectedPants.name;
      case 'shoes':
        return selectedShoe.name;
      case 'gear':
        return selectedHelmet.name;
      case 'presets':
        return 'Hazır Kombin';
    }
  }, [tab, selectedJacket, selectedPants, selectedShoe, selectedHelmet]);

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col pointer-events-none safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-label="Mağaza"
    >
      {/* Top Riveted Brick-Red Banner + Cream Back Arrow + Money Plaque */}
      <WorkshopTopBar title="MAĞAZA" money={saveData.money} onBack={onClose} />

      {/* Main 2-Column Layout matching Garaj & Modifiye */}
      <div className="flex min-h-0 flex-1 flex-col-reverse sm:flex-row landscape:flex-row">
        {/* LEFT COLUMN: Tabs + Cream Product/Swatch Grid */}
        <div className="pointer-events-auto relative flex min-h-0 flex-1 flex-col bg-[#0B1B26] p-2 sm:p-3 sm:pr-2">
          <WorkshopSkylineBg />

          <nav
            aria-label="Mağaza kategorileri"
            className="relative z-10 mb-2 grid shrink-0 grid-cols-5 gap-1.5"
          >
            {STORE_TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`flex min-h-[32px] sm:min-h-[36px] items-center justify-center rounded-full border px-1.5 font-display text-[10.5px] sm:text-[13px] font-extrabold uppercase tracking-wider transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A] ${
                    active
                      ? 'border-[#F7D76B] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] text-[#1A1306] shadow-[0_2px_0_#5E4108]'
                      : 'border-[#2D4252] bg-[#0F1F2B] text-[#E6E0D3] hover:border-[#4B667B] hover:bg-[#142938]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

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

            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y pr-0.5 space-y-3.5">
              {/* ÜST GİYİM */}
              {tab === 'top' && (
                <>
                  <div className="space-y-1.5">
                    <div className="px-0.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Üst Modeli
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {CLOTHING_CATALOG.jackets.map((item) => {
                        const owned = saveData.ownedClothingIds.includes(item.id);
                        const active = draft.jacketStyle === item.style;
                        return (
                          <StoreCreamTile
                            key={item.id}
                            selected={active}
                            owned={owned}
                            title={item.name}
                            desc={item.desc}
                            statusText={active ? 'SEÇİLİ' : owned ? 'DOLABINDA' : `${item.price} ₺`}
                            onClick={() => update({ jacketStyle: item.style })}
                          />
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
                </>
              )}

              {/* PANTOLON */}
              {tab === 'pants' && (
                <>
                  <div className="space-y-1.5">
                    <div className="px-0.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Pantolon Kesimi
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CLOTHING_CATALOG.pants.map((item) => {
                        const owned = saveData.ownedClothingIds.includes(item.id);
                        const active = (draft.pantsStyle ?? 'classic') === item.style;
                        return (
                          <StoreCreamTile
                            key={item.id}
                            selected={active}
                            owned={owned}
                            title={item.name}
                            desc={item.desc}
                            statusText={active ? 'SEÇİLİ' : owned ? 'DOLABINDA' : `${item.price} ₺`}
                            onClick={() => update({ pantsStyle: item.style })}
                          />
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
                </>
              )}

              {/* AYAKKABI */}
              {tab === 'shoes' && (
                <>
                  <div className="space-y-1.5">
                    <div className="px-0.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Ayakkabı Modeli
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CLOTHING_CATALOG.shoes.map((item) => {
                        const owned = saveData.ownedClothingIds.includes(item.id);
                        const active = (draft.shoeStyle ?? 'sneaker') === item.style;
                        return (
                          <StoreCreamTile
                            key={item.id}
                            selected={active}
                            owned={owned}
                            title={item.name}
                            desc={item.desc}
                            statusText={active ? 'SEÇİLİ' : owned ? 'DOLABINDA' : `${item.price} ₺`}
                            onClick={() => update({ shoeStyle: item.style })}
                          />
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
                </>
              )}

              {/* KASK & GÖZLÜK */}
              {tab === 'gear' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          helmetType: draft.helmetType === 'none' ? 'full' : 'none',
                        })
                      }
                      className={`flex items-center justify-between gap-2 rounded-[10px] border-[2px] px-3 py-2 text-left transition-colors ${
                        draft.helmetType !== 'none'
                          ? 'border-[#EAB83A] bg-[#182C3B] text-[#F3EEE3]'
                          : 'border-[#2D4252] bg-[#10202C] text-[#CBD7E0]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase">
                        <Shield className="h-4 w-4 text-[#F2C13A]" />
                        Kask: {draft.helmetType === 'none' ? 'KAPALI' : 'AÇIK'}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          draft.helmetType !== 'none'
                            ? 'bg-[#EAB83A] text-[#1A1306]'
                            : 'bg-[#223645] text-[#9EB2C0]'
                        }`}
                      >
                        {draft.helmetType !== 'none' ? 'TAKILI' : 'ÇIKAR'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => update({ sunglasses: !draft.sunglasses })}
                      className={`flex items-center justify-between gap-2 rounded-[10px] border-[2px] px-3 py-2 text-left transition-colors ${
                        draft.sunglasses
                          ? 'border-[#EAB83A] bg-[#182C3B] text-[#F3EEE3]'
                          : 'border-[#2D4252] bg-[#10202C] text-[#CBD7E0]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-display text-sm font-extrabold uppercase">
                        <Glasses className="h-4 w-4 text-[#F2C13A]" />
                        Güneş Gözlüğü
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          draft.sunglasses
                            ? 'bg-[#EAB83A] text-[#1A1306]'
                            : 'bg-[#223645] text-[#9EB2C0]'
                        }`}
                      >
                        {draft.sunglasses ? 'AÇIK' : 'KAPALI'}
                      </span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="px-0.5 font-display text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                      Kask Seçimi
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {CLOTHING_CATALOG.helmets.map((item) => {
                        const owned = saveData.ownedClothingIds.includes(item.id);
                        const active = draft.helmetType === item.type;
                        return (
                          <StoreCreamTile
                            key={item.id}
                            selected={active}
                            owned={owned}
                            title={item.name}
                            desc={item.desc}
                            statusText={active ? 'SEÇİLİ' : owned ? 'DOLABINDA' : `${item.price} ₺`}
                            onClick={() => update({ helmetType: item.type })}
                          />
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
                </>
              )}

              {/* HAZIR KOMBİNLER */}
              {tab === 'presets' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CLOTHING_CATALOG.outfitPresets.map((preset) => {
                    const j = CLOTHING_CATALOG.jackets.find((x) => x.style === preset.config.jacketStyle);
                    const p = CLOTHING_CATALOG.pants.find((x) => x.style === preset.config.pantsStyle);
                    const s = CLOTHING_CATALOG.shoes.find((x) => x.style === preset.config.shoeStyle);
                    const h = CLOTHING_CATALOG.helmets.find((x) => x.type === preset.config.helmetType);
                    const presetCost =
                      (j && !saveData.ownedClothingIds.includes(j.id) ? j.price : 0) +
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
                        className="flex items-center justify-between gap-3 rounded-[10px] border-[2px] border-[#A89677] bg-[#E5D7BE] px-3 py-2.5 text-left shadow-[0_2px_0_#75664E] hover:border-[#EAB83A] hover:bg-[#EDE0C9] transition-all active:scale-[0.98]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-display text-base font-extrabold uppercase text-[#1E160D]">
                              {preset.name}
                            </span>
                            <span className="flex shrink-0 items-center gap-0.5">
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-[#3B2E1E]/40"
                                style={{ backgroundColor: preset.config.jacketColor }}
                              />
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-[#3B2E1E]/40"
                                style={{ backgroundColor: preset.config.pantsColor }}
                              />
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-[#3B2E1E]/40"
                                style={{ backgroundColor: preset.config.shoeColor }}
                              />
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] font-semibold text-[#4D3E2B]">
                            {preset.desc}
                          </div>
                        </div>
                        <span className="shrink-0 font-display text-sm font-extrabold uppercase text-[#15753C] tabular-nums">
                          {presetCost === 0 ? 'HAZIR' : `${presetCost} ₺`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Transparent Live 3D Character Window + Solid Dark Summary & Action Button */}
        <div className="relative flex w-full sm:w-[258px] landscape:w-[258px] lg:w-[322px] xl:w-[350px] shrink-0 flex-col pointer-events-none">
          <div className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-3 bg-[#0B1B26] z-10" />
          <div className="hidden sm:block pointer-events-none absolute inset-x-0 top-0 h-3 bg-[#0B1B26] z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2 sm:h-3 bg-[#0B1B26] z-10" />

          <div className="flex min-h-0 flex-1 flex-col sm:pt-3 sm:pr-3 sm:pb-3">
            {/* LIVE 3D CHARACTER WINDOW (Transparent directly over Three.js canvas!) */}
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={releasePointer}
              onPointerCancel={releasePointer}
              onLostPointerCapture={() => {
                dragRef.current = null;
              }}
              className="pointer-events-auto relative h-[30dvh] sm:h-auto sm:flex-1 landscape:h-auto landscape:flex-1 min-h-[145px] touch-none select-none cursor-grab active:cursor-grabbing rounded-t-[14px] border-x border-t border-[#2C4252] bg-transparent shadow-[inset_0_0_26px_rgba(8,18,26,0.68)] overflow-hidden"
            >
              <div
                className="pointer-events-auto absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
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
                    className="rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold text-[#CBD7E0] hover:bg-[#1B3447] hover:text-white"
                  >
                    {a.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onSetFocus('full')}
                  className="rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold text-[#F2C13A] hover:bg-[#1B3447]"
                >
                  Tam
                </button>
              </div>

              <div
                className="pointer-events-auto absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Yakınlaştır"
                  onClick={() => onZoom(-0.32)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Uzaklaştır"
                  onClick={() => onZoom(0.32)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* BOTTOM SUMMARY & BUY/EQUIP PANEL */}
            <div className="pointer-events-auto shrink-0 sm:rounded-b-[14px] border-x border-b border-t border-[#2C4252] bg-[#0C1922] px-3 sm:px-3.5 py-2.5 sm:py-3 space-y-2">
              <div className="text-center">
                <h2 className="truncate font-display text-lg sm:text-xl font-extrabold tracking-wide text-[#F3EEE3] leading-tight">
                  {previewHeading}
                </h2>
                <p className="truncate text-[10.5px] font-semibold text-[#8CA2B2]">
                  {selectedJacket.name} · {selectedPants.name} · {selectedShoe.name}
                </p>
              </div>

              <div className="flex items-center justify-between border-y border-[#1E3342] py-1.5 text-[11px] font-bold">
                <span className="text-[#96ACB9]">Toplam Tutar</span>
                <span className="font-mono-num text-sm font-extrabold text-[#F2C13A] tabular-nums">
                  {totalCost === 0 ? 'Ücretsiz' : `${totalCost.toLocaleString('tr-TR')} ₺`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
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
                  disabled={!hasChanges || saveData.money < totalCost}
                  onClick={handleSave}
                  className={`flex flex-1 min-h-[40px] sm:min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border-[2px] px-3 font-display text-base sm:text-lg font-extrabold uppercase tracking-wider transition-transform active:translate-y-[1px] whitespace-nowrap ${
                    !hasChanges
                      ? 'border-[#384D5C] bg-[#16232D] text-[#E6E0D3] cursor-default'
                      : saveData.money >= totalCost
                      ? 'border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] text-[#1A1306] shadow-[0_2px_0_#473105] hover:bg-[linear-gradient(180deg,#F8C946_0%,#D49818_100%)]'
                      : 'border-[#4D302D] bg-[#211A1B] text-[#B8908C] cursor-not-allowed'
                  }`}
                >
                  {!hasChanges && <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-[#F3EEE3]" />}
                  <span>
                    {!hasChanges
                      ? 'KAYDEDİLDİ'
                      : saveData.money < totalCost
                      ? 'YETERSİZ BAKİYE'
                      : totalCost === 0
                      ? 'GİY & KAYDET'
                      : `SATIN AL · ${totalCost.toLocaleString('tr-TR')} ₺`}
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
