import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  ShoppingBag,
  Droplets,
  Cookie,
  Coffee,
  Sandwich,
  Zap,
  HeartPulse,
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  Scissors,
  Check,
  MessageCircle,
  Trash2,
  AlertTriangle,
  RotateCw,
  Award,
} from 'lucide-react';
import {
  BARBER_HAIR_COLORS,
  BARBER_HAIRSTYLES,
  INTERACTIVE_NPCS,
  MARKET_ITEMS,
} from '../game/config';
import { HairStyleId, MarketItemSpec, SaveData } from '../game/types';

const ItemVisual: React.FC<{ icon: MarketItemSpec['icon']; className?: string }> = ({
  icon,
  className = 'h-6 w-6',
}) => {
  switch (icon) {
    case 'water':
      return <Droplets className={`${className} text-sky-400`} />;
    case 'simit':
      return <Cookie className={`${className} text-amber-400`} />;
    case 'ayran':
      return <Coffee className={`${className} text-slate-100`} />;
    case 'toast':
      return <Sandwich className={`${className} text-orange-400`} />;
    case 'chocolate':
      return <Cookie className={`${className} text-amber-600`} />;
    case 'energy':
      return <Zap className={`${className} text-yellow-400`} />;
    case 'medkit':
      return <HeartPulse className={`${className} text-rose-400`} />;
  }
};

const CompactModalFrame: React.FC<{
  title: string;
  subtitle?: string;
  rightBadge?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, rightBadge, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-3">
    <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-950 shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white truncate">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rightBadge}
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="overflow-y-auto p-4 sm:p-5">{children}</div>
    </div>
  </div>
);

// ============================================================================
// 1. MARKET MODAL
// ============================================================================

export const MarketModal: React.FC<{
  saveData: SaveData;
  energy: number;
  hunger?: number;
  thirst?: number;
  onBuy: (item: MarketItemSpec) => { ok: boolean; msg: string };
  onUseItem: (item: MarketItemSpec) => { ok: boolean; msg: string };
  onClose: () => void;
}> = ({ saveData, energy, hunger = 100, thirst = 100, onBuy, onUseItem, onClose }) => {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [tab, setTab] = useState<'shop' | 'bag'>('shop');

  const isFounder = Boolean(saveData.founderMode);
  const ownedItems = useMemo(
    () =>
      MARKET_ITEMS.map((item) => ({ item, qty: saveData.inventory?.[item.id] ?? 0 })).filter(
        (entry) => entry.qty > 0
      ),
    [saveData.inventory]
  );

  return (
    <CompactModalFrame
      title="MAHALLE MARKET"
      subtitle={`Enerji %${Math.round(energy)} · Yemek %${Math.round(hunger)} · Su %${Math.round(thirst)}`}
      rightBadge={
        <span className="font-mono-num rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-sm font-bold text-emerald-300">
          {saveData.money.toLocaleString('tr-TR')} ₺
        </span>
      }
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('shop')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              tab === 'shop'
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Raflar ({MARKET_ITEMS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bag')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              tab === 'bag'
                ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Envanterim ({ownedItems.reduce((s, e) => s + e.qty, 0)})
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
              feedback.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {tab === 'shop' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {MARKET_ITEMS.map((item) => {
              const qty = saveData.inventory?.[item.id] ?? 0;
              const price = isFounder ? 0 : item.price;
              const canAfford = saveData.money >= price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/90 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950">
                      <ItemVisual icon={item.icon} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{item.name}</span>
                        {qty > 0 && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                            x{qty}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-400">{item.subtitle}</p>
                      <p className="font-mono-num text-xs font-bold text-emerald-400">
                        {price === 0 ? 'Ücretsiz' : `${price} ₺`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = onBuy(item);
                      setFeedback({ text: res.msg, tone: res.ok ? 'ok' : 'err' });
                    }}
                    className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      canAfford
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {canAfford ? 'Satın Al' : 'Yetersiz'}
                  </button>
                </div>
              );
            })}
          </div>
        ) : ownedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-900/60 py-8 text-center">
            <ShoppingBag className="h-8 w-8 text-slate-600" />
            <p className="mt-2 text-sm font-semibold text-slate-300">Çantan şu an boş.</p>
            <p className="text-xs text-slate-500">Raflar sekmesinden su veya yiyecek alabilirsin.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ownedItems.map(({ item, qty }) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/90 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950">
                    <ItemVisual icon={item.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{item.name}</div>
                    <p className="text-[11px] text-slate-400">
                      Adet: {qty} · {item.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = onUseItem(item);
                    setFeedback({ text: res.msg, tone: res.ok ? 'ok' : 'err' });
                  }}
                  className="shrink-0 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  Kullan
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            Marketten Çık
          </button>
        </div>
      </div>
    </CompactModalFrame>
  );
};

// ============================================================================
// 2. ATM MODAL
// ============================================================================

export const AtmModal: React.FC<{
  saveData: SaveData;
  onDeposit: (amount: number) => { ok: boolean; msg: string };
  onWithdraw: (amount: number) => { ok: boolean; msg: string };
  onClose: () => void;
}> = ({ saveData, onDeposit, onWithdraw, onClose }) => {
  const [rawAmount, setRawAmount] = useState('100');
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const parseAmount = (): number | null => {
    const cleaned = rawAmount.replace(/[^\d-]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null;
    return n;
  };

  const handleAction = (mode: 'deposit' | 'withdraw') => {
    const amount = parseAmount();
    if (amount === null) {
      setFeedback({ text: 'Lütfen sıfırdan büyük geçerli bir tam tutar gir.', tone: 'err' });
      return;
    }
    const res = mode === 'deposit' ? onDeposit(amount) : onWithdraw(amount);
    setFeedback({ text: res.msg, tone: res.ok ? 'ok' : 'err' });
  };

  return (
    <CompactModalFrame
      title="MAHALLE BANK ATM"
      subtitle="Nakit ve banka hesabını ayrı yönet"
      rightBadge={<Landmark className="h-5 w-5 text-sky-400" />}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <div className="text-[11px] font-semibold text-emerald-300/90">Üstündeki Nakit</div>
            <div className="mt-1 font-mono-num text-xl sm:text-2xl font-extrabold text-emerald-300">
              {saveData.money.toLocaleString('tr-TR')} ₺
            </div>
          </div>
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
            <div className="text-[11px] font-semibold text-sky-300/90">Banka Bakiyesi</div>
            <div className="mt-1 font-mono-num text-xl sm:text-2xl font-extrabold text-sky-300">
              {(saveData.bankBalance ?? 0).toLocaleString('tr-TR')} ₺
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-300" htmlFor="atm-amount-input">
            İşlem Tutarı (₺)
          </label>
          <input
            id="atm-amount-input"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={rawAmount}
            onChange={(e) => setRawAmount(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2.5 font-mono-num text-base font-bold text-white outline-none focus:border-sky-400"
            placeholder="Örn: 250"
          />
          <div className="flex flex-wrap gap-1.5">
            {[100, 250, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setRawAmount(String(v))}
                className="rounded-lg border border-white/12 bg-slate-900 px-2.5 py-1.5 font-mono-num text-xs font-bold text-slate-200 hover:bg-slate-800"
              >
                {v} ₺
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRawAmount(String(Math.max(1, saveData.money)))}
              className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              Tüm Nakit
            </button>
            <button
              type="button"
              onClick={() => setRawAmount(String(Math.max(1, saveData.bankBalance ?? 0)))}
              className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
            >
              Tüm Banka
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
              feedback.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleAction('deposit')}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <ArrowDownLeft className="h-4 w-4" />
            Para Yatır
          </button>
          <button
            type="button"
            onClick={() => handleAction('withdraw')}
            className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-extrabold text-slate-950 hover:bg-sky-400"
          >
            <ArrowUpRight className="h-4 w-4" />
            Para Çek
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Not: Oyun tek oyunculu yerel kayıt (`localStorage`) kullandığından işlemler cihazında doğrulanıp saklanır.
        </p>
      </div>
    </CompactModalFrame>
  );
};

// ============================================================================
// 3. BARBER MODAL (Transparent center viewport for LIVE 3D Character Preview!)
// ============================================================================

export const BarberModal: React.FC<{
  saveData: SaveData;
  onPreviewHair: (style: HairStyleId, color: string) => void;
  onOrbit: (deltaX: number) => void;
  onApplyHair: (style: HairStyleId, color: string, cost: number) => { ok: boolean; msg: string };
  onClose: () => void;
}> = ({ saveData, onPreviewHair, onOrbit, onApplyHair, onClose }) => {
  const initialStyle = (saveData.clothing.hairStyle ?? 'fade') as HairStyleId;
  const initialColor = saveData.clothing.hairColor ?? '#181412';
  const [selectedStyle, setSelectedStyle] = useState<HairStyleId>(initialStyle);
  const [selectedColor, setSelectedColor] = useState<string>(initialColor);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const dragRef = useRef<number | null>(null);

  const spec =
    BARBER_HAIRSTYLES.find((h) => h.id === selectedStyle) ?? BARBER_HAIRSTYLES[0];
  const owned = (saveData.ownedHairStyles ?? ['fade']).includes(selectedStyle);
  const isFounder = Boolean(saveData.founderMode);
  const cost = isFounder || owned ? 0 : spec.price;

  const chooseStyle = (style: HairStyleId) => {
    setSelectedStyle(style);
    setFeedback(null);
    onPreviewHair(style, selectedColor);
  };

  const chooseColor = (hex: string) => {
    setSelectedColor(hex);
    setFeedback(null);
    onPreviewHair(selectedStyle, hex);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-3 sm:flex-row sm:items-center sm:justify-end sm:p-5">
      {/* Live 3D Orbit Drag Surface leaving the character fully visible */}
      <div
        className="pointer-events-auto flex-1 cursor-grab active:cursor-grabbing flex items-start justify-center sm:items-end sm:justify-center sm:pb-6 touch-none"
        onPointerDown={(e) => {
          dragRef.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragRef.current === null) return;
          const dx = e.clientX - dragRef.current;
          dragRef.current = e.clientX;
          onOrbit(dx);
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onLostPointerCapture={() => {
          dragRef.current = null;
        }}
      >
        <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/75 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg">
          <RotateCw className="h-3.5 w-3.5 text-sky-400" />
          Sürükleyerek karakteri çevir
        </div>
      </div>

      {/* Compact Side / Bottom Control Drawer */}
      <div className="pointer-events-auto w-full max-w-sm max-h-[54vh] sm:max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-950/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                MAKAS BERBER
              </h2>
              <span className="font-mono-num text-[11px] font-bold text-emerald-400">
                {saveData.money.toLocaleString('tr-TR')} ₺
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-3.5 space-y-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Saç Modelleri
            </div>
            {BARBER_HAIRSTYLES.map((h) => {
              const isOwned = (saveData.ownedHairStyles ?? ['fade']).includes(h.id);
              const active = selectedStyle === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => chooseStyle(h.id)}
                  className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-sky-400/70 bg-sky-500/20 text-white'
                      : 'border-white/10 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold truncate">{h.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{h.subtitle}</div>
                  </div>
                  <span className="shrink-0 font-mono-num text-[11px] font-bold text-emerald-300">
                    {isOwned || isFounder || h.price === 0 ? 'Sahip' : `${h.price} ₺`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Saç Rengi
            </div>
            <div className="flex flex-wrap gap-2">
              {BARBER_HAIR_COLORS.map((c) => {
                const active = selectedColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => chooseColor(c.hex)}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition ${
                      active ? 'border-sky-400 scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                feedback.tone === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-white/15 bg-slate-900 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={() => {
                const res = onApplyHair(selectedStyle, selectedColor, cost);
                setFeedback({ text: res.msg, tone: res.ok ? 'ok' : 'err' });
              }}
              className="flex-[1.5] rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
            >
              {cost > 0 ? `Uygula (${cost} ₺)` : 'Kaydet ve Uygula'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 4. NPC DIALOG & QUEST MODAL
// ============================================================================

export const NpcDialogModal: React.FC<{
  npcId: string;
  saveData: SaveData;
  onAcceptQuest: (questId: string) => void;
  onCompleteQuest: (questId: string, rewardMoney: number, rewardXp: number) => void;
  onOpenShopAction?: (screen: 'market' | 'barber' | 'petshop' | 'garage' | 'modify' | 'clothes') => void;
  onClose: () => void;
}> = ({ npcId, saveData, onAcceptQuest, onCompleteQuest, onOpenShopAction, onClose }) => {
  const npc = INTERACTIVE_NPCS.find((n) => n.id === npcId) ?? INTERACTIVE_NPCS[0];
  const [lineIndex, setLineIndex] = useState(0);

  const q = npc.quest;
  const accepted = q ? (saveData.acceptedNpcQuestIds ?? []).includes(q.id) : false;
  const completed = q ? (saveData.completedNpcQuestIds ?? []).includes(q.id) : false;
  const conditionMet = q ? Boolean(saveData.npcQuestFlags?.[q.flagKey]) : false;

  return (
    <CompactModalFrame
      title={npc.name}
      subtitle={npc.role}
      rightBadge={<MessageCircle className="h-5 w-5 text-purple-400" />}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-purple-400/25 bg-slate-900/90 p-4">
          <p className="text-sm font-semibold text-white">“{npc.greeting}”</p>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            {npc.dialogLines[lineIndex % npc.dialogLines.length]}
          </p>
          {npc.dialogLines.length > 1 && (
            <button
              type="button"
              onClick={() => setLineIndex((i) => (i + 1) % npc.dialogLines.length)}
              className="mt-3 text-xs font-bold text-purple-300 hover:text-purple-200"
            >
              Sohbete devam et →
            </button>
          )}
        </div>

        {npc.shopAction && onOpenShopAction && (
          <button
            type="button"
            onClick={() => onOpenShopAction(npc.shopAction!.screen)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-[0.98] transition"
          >
            <Check className="h-4 w-4" />
            {npc.shopAction.label}
          </button>
        )}

        {q && (
          <div className="rounded-xl border border-white/12 bg-slate-900/75 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="text-sm font-bold text-amber-200">{q.title}</span>
              </div>
              <span className="font-mono-num text-xs font-bold text-emerald-400">
                +{q.rewardMoney} ₺ · +{q.rewardXp} XP
              </span>
            </div>
            <p className="text-xs text-slate-300">{q.description}</p>
            {completed ? (
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <Check className="h-4 w-4" />
                Bu görev tamamlandı!
              </div>
            ) : !accepted ? (
              <button
                type="button"
                onClick={() => onAcceptQuest(q.id)}
                className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Görevi Kabul Et
              </button>
            ) : conditionMet ? (
              <button
                type="button"
                onClick={() => onCompleteQuest(q.id, q.rewardMoney, q.rewardXp)}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Görevi Tamamla ve Ödülü Al (+{q.rewardMoney} ₺)
              </button>
            ) : (
              <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                İpucu: {q.hint}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            Hoşça Kal
          </button>
        </div>
      </div>
    </CompactModalFrame>
  );
};

// ============================================================================
// 5. TRASH BIN MODAL (With safe confirmation to prevent accidental loss!)
// ============================================================================

export const TrashModal: React.FC<{
  saveData: SaveData;
  onDiscardItem: (item: MarketItemSpec) => void;
  onTossStreetLitter: () => void;
  onClose: () => void;
}> = ({ saveData, onDiscardItem, onTossStreetLitter, onClose }) => {
  const [confirmItem, setConfirmItem] = useState<MarketItemSpec | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const ownedItems = useMemo(
    () =>
      MARKET_ITEMS.map((item) => ({ item, qty: saveData.inventory?.[item.id] ?? 0 })).filter(
        (entry) => entry.qty > 0
      ),
    [saveData.inventory]
  );

  return (
    <CompactModalFrame
      title="ÇÖP KUTUSU"
      subtitle="Eşya atarken yanlışlıkla kaybı önlemek için onay istenir"
      rightBadge={<Trash2 className="h-5 w-5 text-emerald-400" />}
      onClose={onClose}
    >
      <div className="space-y-3">
        {feedback && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200">
            {feedback}
          </div>
        )}

        {confirmItem ? (
          <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              “{confirmItem.name}” (1 adet) çöpe atılsın mı?
            </div>
            <p className="text-xs text-slate-300">Bu işlem geri alınamaz.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmItem(null)}
                className="flex-1 rounded-xl border border-white/15 bg-slate-900 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  onDiscardItem(confirmItem);
                  setFeedback(`1 adet ${confirmItem.name} çöpe atıldı. Teşekkürler!`);
                  setConfirmItem(null);
                }}
                className="flex-1 rounded-xl bg-rose-500 py-2 text-xs font-extrabold text-white hover:bg-rose-400"
              >
                Evet, Çöpe At
              </button>
            </div>
          </div>
        ) : null}

        {ownedItems.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5 text-center space-y-3">
            <p className="text-xs text-slate-300">Envanterinde atılacak eşya yok.</p>
            <button
              type="button"
              onClick={() => {
                onTossStreetLitter();
                setFeedback('Yerdeki boş ambalajı çöpe attın. Mahalle tertemiz!');
              }}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Boş Ambalaj At
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {ownedItems.map(({ item, qty }) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/90 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-slate-950">
                    <ItemVisual icon={item.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-400">Çantada: {qty} adet</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmItem(item)}
                  className="shrink-0 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  Çöpe At
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </CompactModalFrame>
  );
};
