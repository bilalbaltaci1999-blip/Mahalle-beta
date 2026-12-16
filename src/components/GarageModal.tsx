import React, { useEffect, useState } from 'react';
import { X, Check, Wrench, Bike } from 'lucide-react';
import {
  DEFAULT_BIKE_MODS,
  MOTORCYCLES,
  PAINT_PALETTE,
  RIM_COLORS,
} from '../game/config';
import { BikeMods, SaveData } from '../game/types';

interface GarageModalProps {
  saveData: SaveData;
  initialTab?: 'bikes' | 'mod';
  onClose: () => void;
  onStartPreview: (bikeId: string, mods: BikeMods) => void;
  onUpdatePreview: (bikeId: string, mods: BikeMods) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string, price: number) => boolean;
  onApplyModsPurchase: (bikeId: string, newMods: BikeMods, cost: number) => boolean;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  initialTab = 'bikes',
  onClose,
  onStartPreview,
  onUpdatePreview,
  onSelectBike,
  onBuyBike,
  onApplyModsPurchase,
}) => {
  const [tab, setTab] = useState<'bikes' | 'mod'>(initialTab);
  const [selectedBikeId, setSelectedBikeId] = useState(saveData.activeBikeId);
  const [confirmBikeId, setConfirmBikeId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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

  const updateDraft = (patch: Partial<BikeMods>) => {
    const next = { ...draftMods, ...patch };
    setDraftMods(next);
    onUpdatePreview(selectedBikeId, next);
  };

  // Compute exact delta cost between savedMods and draftMods
  const computeModCost = (): number => {
    let cost = 0;
    if (draftMods.paintColor !== savedMods.paintColor) {
      cost += PAINT_PALETTE.find((p) => p.hex === draftMods.paintColor)?.price ?? 250;
    }
    if (draftMods.rimColor !== savedMods.rimColor) {
      cost += RIM_COLORS.find((r) => r.hex === draftMods.rimColor)?.price ?? 200;
    }
    if (draftMods.rimType !== savedMods.rimType) cost += 350;
    if (draftMods.seatColor !== savedMods.seatColor) cost += 220;
    if (draftMods.exhaustType !== savedMods.exhaustType) {
      cost += draftMods.exhaustType === 'titanium' ? 750 : draftMods.exhaustType === 'dual' ? 500 : 0;
    }
    if (draftMods.mirrorType !== savedMods.mirrorType) cost += 180;
    if (draftMods.headlightType !== savedMods.headlightType) {
      cost += draftMods.headlightType === 'xenon' ? 400 : 0;
    }
    if (draftMods.decalType !== savedMods.decalType) {
      cost += draftMods.decalType === 'none' ? 0 : 280;
    }
    const perfDiff =
      Math.max(0, draftMods.engineLevel - savedMods.engineLevel) * 650 +
      Math.max(0, draftMods.brakeLevel - savedMods.brakeLevel) * 420 +
      Math.max(0, draftMods.suspensionLevel - savedMods.suspensionLevel) * 450 +
      Math.max(0, draftMods.tireLevel - savedMods.tireLevel) * 380;
    cost += perfDiff;
    return cost;
  };

  const modCost = computeModCost();
  const isOwned = saveData.ownedBikeIds.includes(selectedBikeId);
  const selectedSpec = MOTORCYCLES.find((b) => b.id === selectedBikeId) ?? MOTORCYCLES[0];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Header Strip (leaves center 3D motorcycle clear!) */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 rounded-2xl border border-white/12 bg-slate-950/92 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white whitespace-nowrap">
            USTA GARAJ & BAYİ
          </h2>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
          <span className="font-mono-num text-sm font-bold text-emerald-400 whitespace-nowrap">
            {saveData.money.toLocaleString('tr-TR')} ₺
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-xl bg-slate-900 p-1 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('bikes')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="pointer-events-auto self-center rounded-xl border border-amber-400/40 bg-slate-950/95 px-4 py-2 text-xs font-medium text-amber-300">
          {statusMsg}
        </div>
      )}

      {/* Bottom Dock Panel (unobstructed 3D center showcase above!) */}
      <div className="pointer-events-auto w-full max-w-4xl self-center rounded-2xl border border-white/12 bg-slate-950/92 p-4 max-h-[46vh] overflow-y-auto">
        {tab === 'bikes' ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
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
                    className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-amber-400 bg-slate-900'
                        : 'border-white/10 bg-slate-900/50 hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-white truncate">{bike.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">{bike.subtitle}</div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs font-mono-num">
                      <span className="text-slate-300">{bike.maxSpeedKmh} km/s</span>
                      {active ? (
                        <span className="font-semibold text-emerald-400">Aktif</span>
                      ) : owned ? (
                        <span className="text-sky-400">Garajda</span>
                      ) : (
                        <span className="font-semibold text-amber-400">
                          {bike.price.toLocaleString('tr-TR')} ₺
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Bike Spec + Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 font-mono-num">
                <span>Hız: <strong className="text-white">{selectedSpec.maxSpeedKmh} km/s</strong></span>
                <span>İvme: <strong className="text-white">{selectedSpec.acceleration}</strong></span>
                <span>Fren: <strong className="text-white">{selectedSpec.braking}</strong></span>
                <span>Ağırlık: <strong className="text-white">{selectedSpec.weight} kg</strong></span>
              </div>

              <div className="flex items-center gap-2">
                {isOwned ? (
                  saveData.activeBikeId === selectedBikeId ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 px-3 py-2">
                      <Check className="h-4 w-4" /> Seçili Motosiklet
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectBike(selectedBikeId);
                        setStatusMsg(`${selectedSpec.name} aktif edildi.`);
                      }}
                      className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
                    >
                      Bu Motoru Kullan
                    </button>
                  )
                ) : confirmBikeId === selectedBikeId ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ok = onBuyBike(selectedBikeId, selectedSpec.price);
                        if (ok) {
                          setConfirmBikeId(null);
                          setStatusMsg(`${selectedSpec.name} satın alındı ve garajına eklendi!`);
                        } else {
                          setStatusMsg('Yetersiz bakiye! Görev yaparak para kazanabilirsin.');
                        }
                      }}
                      className="min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
                    >
                      Onayla ({selectedSpec.price.toLocaleString('tr-TR')} ₺)
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBikeId(null)}
                      className="min-h-[40px] rounded-xl border border-white/15 px-3 py-2 text-xs text-slate-300"
                    >
                      Vazgeç
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={saveData.money < selectedSpec.price}
                    onClick={() => setConfirmBikeId(selectedBikeId)}
                    className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap ${
                      saveData.money >= selectedSpec.price
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Satın Al · {selectedSpec.price.toLocaleString('tr-TR')} ₺
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* MODİFİYE TAB */
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Visual Customizations */}
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-300 mb-1.5">Gövde Boyası</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PAINT_PALETTE.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        onClick={() => updateDraft({ paintColor: p.hex })}
                        title={`${p.name} (${p.price} ₺)`}
                        className={`h-8 w-8 rounded-lg border-2 transition-transform ${
                          draftMods.paintColor === p.hex ? 'border-white scale-110' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1">Egzoz</div>
                    <select
                      value={draftMods.exhaustType}
                      onChange={(e) =>
                        updateDraft({ exhaustType: e.target.value as BikeMods['exhaustType'] })
                      }
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="stock">Standart (0 ₺)</option>
                      <option value="dual">Çift Çıkış (500 ₺)</option>
                      <option value="titanium">Titanyum Spor (750 ₺)</option>
                    </select>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1">Jant Rengi</div>
                    <select
                      value={draftMods.rimColor}
                      onChange={(e) => updateDraft({ rimColor: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs text-white"
                    >
                      {RIM_COLORS.map((rc) => (
                        <option key={rc.hex} value={rc.hex}>
                          {rc.name} ({rc.price} ₺)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1">Far Tipi</div>
                    <select
                      value={draftMods.headlightType}
                      onChange={(e) =>
                        updateDraft({ headlightType: e.target.value as BikeMods['headlightType'] })
                      }
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="halogen">Sarı Halojen (0 ₺)</option>
                      <option value="xenon">Beyaz LED Xenon (400 ₺)</option>
                    </select>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-1">Çıkartma & Ayna</div>
                    <div className="flex gap-1.5">
                      <select
                        value={draftMods.decalType}
                        onChange={(e) =>
                          updateDraft({ decalType: e.target.value as BikeMods['decalType'] })
                        }
                        className="w-1/2 rounded-lg border border-white/15 bg-slate-900 px-2 py-2 text-xs text-white"
                      >
                        <option value="none">Sade</option>
                        <option value="racing">Şerit</option>
                        <option value="flame">Alev</option>
                      </select>
                      <select
                        value={draftMods.mirrorType}
                        onChange={(e) =>
                          updateDraft({ mirrorType: e.target.value as BikeMods['mirrorType'] })
                        }
                        className="w-1/2 rounded-lg border border-white/15 bg-slate-900 px-2 py-2 text-xs text-white"
                      >
                        <option value="round">Klasik</option>
                        <option value="sport">Spor</option>
                        <option value="none">Aynasız</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Performance Upgrades */}
              <div className="space-y-2.5">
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
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-900/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium text-white">{upg.label}</span>
                        <span className="ml-2 font-mono-num text-slate-400">Sv.{val}/3</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={val <= currentSaved}
                          onClick={() => updateDraft({ [upg.key]: Math.max(currentSaved, val - 1) })}
                          className="h-7 w-7 rounded bg-slate-800 text-slate-200 disabled:opacity-35"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          disabled={val >= 3}
                          onClick={() => updateDraft({ [upg.key]: Math.min(3, val + 1) })}
                          className="h-7 px-2.5 rounded bg-amber-500/20 text-amber-300 font-semibold disabled:opacity-35"
                        >
                          + ({upg.unitPrice}₺)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => {
                  setDraftMods(savedMods);
                  onUpdatePreview(selectedBikeId, savedMods);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Değişiklikleri Sıfırla
              </button>

              <button
                type="button"
                disabled={modCost === 0 || saveData.money < modCost}
                onClick={() => {
                  const ok = onApplyModsPurchase(selectedBikeId, draftMods, modCost);
                  if (ok) {
                    setStatusMsg(`Modifiye uygulandı! (-${modCost.toLocaleString('tr-TR')} ₺)`);
                  } else {
                    setStatusMsg('Yetersiz bakiye!');
                  }
                }}
                className={`min-h-[42px] rounded-xl px-5 py-2 text-xs font-bold whitespace-nowrap ${
                  modCost > 0 && saveData.money >= modCost
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {modCost === 0
                  ? 'Önizlemek için parça seç'
                  : `Satın Al ve Uygula (${modCost.toLocaleString('tr-TR')} ₺)`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
