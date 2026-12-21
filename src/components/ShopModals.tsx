import React, { useState } from 'react';
import { X, Check, Home, MapPin, Bird, Crown, ArrowUpRight, Wheat, RefreshCw, LifeBuoy } from 'lucide-react';
import { APP_VERSION } from '../game/changelog';
import {
  BIRD_FEED_PACK_COUNT,
  BIRD_FEED_PACK_PRICE,
  CLOTHING_CATALOG,
  COOP_PRICE,
  DEFAULT_HOUSE_DECOR,
  HOUSES,
  HOUSE_WALL_TINTS,
  MAX_BIRDS_PER_COOP,
  MISSIONS,
  PET_BIRDS,
} from '../game/config';
import { ClothingConfig, GameSettings, HouseDecor, SaveData } from '../game/types';
import { PWAInstallButton } from './PWAInstallBanner';

interface BaseModalProps {
  title: string;
  money?: number;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalFrame: React.FC<BaseModalProps> = ({ title, money, onClose, children }) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
    <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border border-white/12 bg-slate-950 shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">{title}</h2>
          {typeof money === 'number' && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono-num text-sm font-bold text-emerald-400">
                {money.toLocaleString('tr-TR')} ₺
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="overflow-y-auto p-5">{children}</div>
    </div>
  </div>
);

export const ClothesModal: React.FC<{
  saveData: SaveData;
  onClose: () => void;
  onPreview: (cfg: ClothingConfig) => void;
  onSaveClothing: (cfg: ClothingConfig, cost: number, unlockedIds?: string[]) => boolean;
}> = ({ saveData, onClose, onPreview, onSaveClothing }) => {
  const [draft, setDraft] = useState<ClothingConfig>(saveData.clothing);
  const [msg, setMsg] = useState<string | null>(null);

  const update = (patch: Partial<ClothingConfig>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onPreview(next);
  };

  const selectedJacket =
    CLOTHING_CATALOG.jackets.find((j) => j.style === draft.jacketStyle) ?? CLOTHING_CATALOG.jackets[0];
  const selectedHelmet =
    CLOTHING_CATALOG.helmets.find((h) => h.type === draft.helmetType) ?? CLOTHING_CATALOG.helmets[0];
  const jacketOwned = saveData.ownedClothingIds.includes(selectedJacket.id);
  const helmetOwned = saveData.ownedClothingIds.includes(selectedHelmet.id);

  const isFounder = Boolean(saveData.founderMode);
  const rawCost =
    (jacketOwned ? 0 : selectedJacket.price) + (helmetOwned ? 0 : selectedHelmet.price);
  const totalCost = isFounder ? 0 : rawCost;

  return (
    <ModalFrame title="MODA TEKSTİL · KIYAFET & KASK" money={saveData.money} onClose={onClose}>
      <div className="space-y-4">
        {msg && (
          <div className="rounded-xl border border-amber-400/40 bg-slate-900 px-3.5 py-2 text-xs text-amber-300">
            {msg}
          </div>
        )}

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">Üst Kıyafet Modeli</div>
          <div className="grid grid-cols-2 gap-2">
            {CLOTHING_CATALOG.jackets.map((j) => {
              const owned = saveData.ownedClothingIds.includes(j.id);
              const active = draft.jacketStyle === j.style;
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => update({ jacketStyle: j.style })}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs ${
                    active ? 'border-amber-400 bg-slate-900' : 'border-white/10 bg-slate-900/50'
                  }`}
                >
                  <span className="font-semibold text-white">{j.name}</span>
                  <span className="font-mono-num text-emerald-400">
                    {owned ? 'Sahip' : `${j.price} ₺`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-1.5">Üst Rengi</div>
            <div className="flex flex-wrap gap-1.5">
              {CLOTHING_CATALOG.jacketColors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => update({ jacketColor: c.hex })}
                  className={`h-7 w-7 rounded-lg border-2 ${
                    draft.jacketColor === c.hex ? 'border-white' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-300 mb-1.5">Pantolon</div>
            <div className="flex flex-wrap gap-1.5">
              {CLOTHING_CATALOG.pantsColors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => update({ pantsColor: c.hex })}
                  className={`h-7 w-7 rounded-lg border-2 ${
                    draft.pantsColor === c.hex ? 'border-white' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-300 mb-1.5">Ayakkabı</div>
            <div className="flex flex-wrap gap-1.5">
              {CLOTHING_CATALOG.shoeColors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => update({ shoeColor: c.hex })}
                  className={`h-7 w-7 rounded-lg border-2 ${
                    draft.shoeColor === c.hex ? 'border-white' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">Kask & Gözlük</div>
          <div className="grid grid-cols-3 gap-2 mb-2.5">
            {CLOTHING_CATALOG.helmets.map((h) => {
              const owned = saveData.ownedClothingIds.includes(h.id);
              const active = draft.helmetType === h.type;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => update({ helmetType: h.type })}
                  className={`flex flex-col rounded-xl border p-2.5 text-left text-xs ${
                    active ? 'border-amber-400 bg-slate-900' : 'border-white/10 bg-slate-900/50'
                  }`}
                >
                  <span className="font-semibold text-white">{h.name}</span>
                  <span className="font-mono-num text-[11px] text-emerald-400 mt-1">
                    {owned ? 'Sahip' : `${h.price} ₺`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex gap-1.5">
              {CLOTHING_CATALOG.helmetColors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => update({ helmetColor: c.hex })}
                  className={`h-7 w-7 rounded-lg border-2 ${
                    draft.helmetColor === c.hex ? 'border-white' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.sunglasses}
                onChange={(e) => update({ sunglasses: e.target.checked })}
                className="accent-amber-500"
              />
              Güneş Gözlüğü
            </label>
          </div>
        </div>

        <div className="flex justify-end border-t border-white/10 pt-3">
          <button
            type="button"
            disabled={!isFounder && saveData.money < totalCost}
            onClick={() => {
              const unlockedIds: string[] = [];
              if (!jacketOwned) unlockedIds.push(selectedJacket.id);
              if (!helmetOwned) unlockedIds.push(selectedHelmet.id);
              const ok = onSaveClothing(draft, totalCost, unlockedIds);
              if (ok) {
                setMsg(
                  isFounder && rawCost > 0
                    ? 'Görünümün Kurucu Modu ile ücretsiz kaydedildi!'
                    : 'Görünümün kaydedildi ve karakterine uygulandı!'
                );
              } else {
                setMsg('Yetersiz bakiye!');
              }
            }}
            className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-5 py-2 text-xs font-bold text-white"
          >
            {totalCost === 0
              ? isFounder && rawCost > 0
                ? 'Ücretsiz Al ve Giy (Kurucu)'
                : 'Kıyafeti Giy ve Kaydet'
              : `Satın Al ve Giy (${totalCost} ₺)`}
          </button>
        </div>
      </div>
    </ModalFrame>
  );
};

export const HousesModal: React.FC<{
  saveData: SaveData;
  onClose: () => void;
  onBuyHouse: (houseId: string, price: number) => boolean;
  onGoToHouse: (houseId: string) => void;
  onGoToRoof: (houseId: string) => void;
  onUpdateHouseDecor: (houseId: string, decor: HouseDecor, cost: number) => boolean;
}> = ({ saveData, onClose, onBuyHouse, onGoToHouse, onGoToRoof, onUpdateHouseDecor }) => {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const isFounder = Boolean(saveData.founderMode);

  return (
    <ModalFrame title="MAHALLE EMLAK · EVLER & ÇATILAR" money={saveData.money} onClose={onClose}>
      <div className="space-y-3">
        {msg && (
          <div className="rounded-xl border border-amber-400/40 bg-slate-900 px-3.5 py-2 text-xs text-amber-300">
            {msg}
          </div>
        )}
        {HOUSES.map((house) => {
          const owned = saveData.ownedHouseIds.includes(house.id);
          const levelLocked = !isFounder && saveData.level < house.requiredLevel;
          const decor = saveData.houseDecorById[house.id] ?? DEFAULT_HOUSE_DECOR;
          const coop = saveData.houseCoopById[house.id];
          const housePrice = isFounder ? 0 : house.price;
          const tintCost = isFounder ? 0 : 150;
          const lightsCost = isFounder ? 0 : 250;
          const standCost = isFounder ? 0 : 200;

          return (
            <div
              key={house.id}
              className="rounded-xl border border-white/10 bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Home className="h-4 w-4 text-teal-400" />
                    <h3 className="text-sm font-bold text-white">{house.name}</h3>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="font-mono-num text-[11px] text-slate-300">
                      Sv.{house.requiredLevel}+
                    </span>
                    {coop?.built && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-pink-500/15 border border-pink-400/30 px-2 py-0.5 text-[10px] font-semibold text-pink-300">
                        <Bird className="h-3 w-3" /> Kümes ({coop.birds.length}/{MAX_BIRDS_PER_COOP})
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{house.description}</p>
                  <div className="mt-1.5 font-mono-num text-xs font-semibold text-amber-400">
                    {owned
                      ? 'Tapusu Sende'
                      : isFounder
                      ? '0 ₺ · Kurucu Modu'
                      : `${house.price.toLocaleString('tr-TR')} ₺`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {owned ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onGoToHouse(house.id);
                          onClose();
                        }}
                        className="min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
                      >
                        Eve Git
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onGoToRoof(house.id);
                          onClose();
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-2 text-xs font-bold text-amber-300 whitespace-nowrap"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" /> Çatıya Çık
                      </button>
                    </>
                  ) : levelLocked ? (
                    <span className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-400 whitespace-nowrap">
                      Seviye {house.requiredLevel} Gerekli
                    </span>
                  ) : confirmId === house.id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const ok = onBuyHouse(house.id, housePrice);
                          if (ok) {
                            setConfirmId(null);
                            setMsg(`${house.name} artık senin!`);
                          } else {
                            setMsg('Yetersiz bakiye!');
                          }
                        }}
                        className="min-h-[40px] rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                      >
                        Onayla
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="min-h-[40px] rounded-xl border border-white/15 px-3 py-2 text-xs text-slate-300"
                      >
                        İptal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!isFounder && saveData.money < housePrice}
                      onClick={() => {
                        if (isFounder) {
                          const ok = onBuyHouse(house.id, 0);
                          if (ok) setMsg(`${house.name} Kurucu Modu ile tapuna geçti!`);
                          return;
                        }
                        setConfirmId(house.id);
                      }}
                      className="min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-bold text-slate-950 whitespace-nowrap"
                    >
                      {isFounder ? 'Ücretsiz Al (Kurucu)' : 'Evi Satın Al'}
                    </button>
                  )}
                </div>
              </div>

              {owned && (
                <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">
                      Dış Cephe ({tintCost === 0 ? '0 ₺' : '150 ₺'}):
                    </span>
                    {HOUSE_WALL_TINTS.map((tint) => (
                      <button
                        key={tint.hex}
                        type="button"
                        title={tint.name}
                        onClick={() => {
                          if (decor.wallTint === tint.hex) return;
                          const ok = onUpdateHouseDecor(
                            house.id,
                            { ...decor, wallTint: tint.hex },
                            tintCost
                          );
                          setMsg(ok ? `${house.name} cephesi boyandı.` : 'Yetersiz bakiye!');
                        }}
                        className={`h-6 w-6 rounded-lg border-2 ${
                          decor.wallTint === tint.hex ? 'border-white' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: tint.hex }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const cost = decor.gardenLights ? 0 : lightsCost;
                        const ok = onUpdateHouseDecor(
                          house.id,
                          { ...decor, gardenLights: !decor.gardenLights },
                          cost
                        );
                        setMsg(ok ? 'Bahçe ışıkları güncellendi.' : 'Yetersiz bakiye!');
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-semibold ${
                        decor.gardenLights
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      Bahçe Işıkları: {decor.gardenLights ? 'Açık' : `Aç (${lightsCost} ₺)`}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const cost = decor.bikeStand ? 0 : standCost;
                        const ok = onUpdateHouseDecor(
                          house.id,
                          { ...decor, bikeStand: !decor.bikeStand },
                          cost
                        );
                        setMsg(ok ? 'Motor park alanı güncellendi.' : 'Yetersiz bakiye!');
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-semibold ${
                        decor.bikeStand
                          ? 'border-teal-400/50 bg-teal-500/15 text-teal-300'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      Park Alanı: {decor.bikeStand ? 'Var' : `Ekle (${standCost} ₺)`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
};

export const PetShopModal: React.FC<{
  saveData: SaveData;
  onClose: () => void;
  onBuyFeedPack: (price: number) => boolean;
  onBuildCoop: (houseId: string, price: number) => boolean;
  onBuyBird: (houseId: string, birdId: string, price: number) => boolean;
  onGoToRoof: (houseId: string) => void;
}> = ({ saveData, onClose, onBuyFeedPack, onBuildCoop, onBuyBird, onGoToRoof }) => {
  const ownedHouses = HOUSES.filter((h) => saveData.ownedHouseIds.includes(h.id));
  const [selectedHouseId, setSelectedHouseId] = useState<string>(
    ownedHouses.find((h) => h.id === saveData.activeHouseId)?.id ?? ownedHouses[0]?.id ?? ''
  );
  const [msg, setMsg] = useState<string | null>(null);
  const isFounder = Boolean(saveData.founderMode);
  const feedPrice = isFounder ? 0 : BIRD_FEED_PACK_PRICE;
  const coopPrice = isFounder ? 0 : COOP_PRICE;

  const activeHouse = ownedHouses.find((h) => h.id === selectedHouseId) ?? ownedHouses[0] ?? null;
  const activeCoop = activeHouse ? saveData.houseCoopById[activeHouse.id] : undefined;
  const birds = activeCoop?.birds ?? [];

  return (
    <ModalFrame title="MAHALLE KUŞÇUSU · KÜMES & KUŞLAR" money={saveData.money} onClose={onClose}>
      <div className="space-y-4">
        {msg && (
          <div className="rounded-xl border border-amber-400/40 bg-slate-900 px-3.5 py-2 text-xs text-amber-300">
            {msg}
          </div>
        )}

        {/* Bird Feed Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Wheat className="h-5 w-5" />
            </span>
            <div>
              <div className="text-xs font-bold text-white">
                Güvercin Yemi Stoğu:{' '}
                <span className="font-mono-num text-amber-300">{saveData.birdFeedCount} Porsiyon</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Evlerin çatısındaki kümeslerde kuşlarını besleyip para ve XP kazanabilirsin.
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!isFounder && saveData.money < feedPrice}
            onClick={() => {
              const ok = onBuyFeedPack(feedPrice);
              setMsg(
                ok
                  ? `+${BIRD_FEED_PACK_COUNT} porsiyon güvercin yemi eklendi!`
                  : 'Yem almak için yeterli bakiyen yok!'
              );
            }}
            className="min-h-[40px] shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
          >
            +{BIRD_FEED_PACK_COUNT} Yem Al ({feedPrice === 0 ? '0 ₺' : `${feedPrice} ₺`})
          </button>
        </div>

        {/* House Selector & Coop Setup */}
        {ownedHouses.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-5 text-center space-y-2">
            <Bird className="mx-auto h-7 w-7 text-pink-400" />
            <div className="text-sm font-bold text-white">Henüz Bir Evin Yok</div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Çatı kümesi kurup güvercin beslemek için önce <strong>Mahalle Emlak (Evler)</strong> menüsünden
              kendine ait bir ev satın almalısın.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">Kümes Kurulacak Evin</div>
              <div className="flex flex-wrap gap-2">
                {ownedHouses.map((h) => {
                  const hc = saveData.houseCoopById[h.id];
                  const selected = activeHouse?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedHouseId(h.id)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-slate-900/60 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold">{h.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {hc?.built
                          ? `Kümes Hazır · ${hc.birds.length}/${MAX_BIRDS_PER_COOP} Kuş`
                          : 'Henüz Kümes Yok'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeHouse && !activeCoop?.built && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-slate-900/80 p-4">
                <div>
                  <div className="text-sm font-bold text-white">
                    {activeHouse.name} · Çatı Kuş Kümesi Kur
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Çatı terasına ahşap güvercinlik, suluk ve yemlik kurulur. En fazla {MAX_BIRDS_PER_COOP} kuş barındırır.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!isFounder && saveData.money < coopPrice}
                  onClick={() => {
                    const ok = onBuildCoop(activeHouse.id, coopPrice);
                    setMsg(
                      ok
                        ? `${activeHouse.name} çatısına ahşap kümes kuruldu!`
                        : 'Kümes kurmak için yeterli bakiyen yok!'
                    );
                  }}
                  className="min-h-[42px] shrink-0 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-bold text-slate-950 whitespace-nowrap"
                >
                  Kümes Kur ({coopPrice === 0 ? '0 ₺' : `${coopPrice.toLocaleString('tr-TR')} ₺`})
                </button>
              </div>
            )}

            {activeHouse && activeCoop?.built && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2.5">
                  <div className="text-xs">
                    <span className="font-bold text-white">{activeHouse.name} Kümesi</span>
                    <span className="ml-2 font-mono-num text-pink-300">
                      {birds.length} / {MAX_BIRDS_PER_COOP} Güvercin
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onGoToRoof(activeHouse.id);
                      onClose();
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" /> Çatıya Çık & Yem Ver
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PET_BIRDS.map((bird) => {
                    const countInCoop = birds.filter((b) => b === bird.id).length;
                    const price = isFounder ? 0 : bird.price;
                    const coopFull = birds.length >= MAX_BIRDS_PER_COOP;
                    return (
                      <div
                        key={bird.id}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-900/60 p-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-950">
                            <span
                              className="h-5 w-5 rounded-full border border-white/40"
                              style={{
                                background: `linear-gradient(135deg, ${bird.bodyColor} 50%, ${bird.wingColor} 50%)`,
                              }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-bold text-white truncate">{bird.name}</h4>
                              {countInCoop > 0 && (
                                <span className="font-mono-num text-[10px] font-bold text-emerald-400">
                                  x{countInCoop}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                              {bird.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-white/10">
                          <span className="font-mono-num text-xs font-bold text-amber-400">
                            {price === 0 ? '0 ₺ · Kurucu' : `${price.toLocaleString('tr-TR')} ₺`}
                          </span>
                          <button
                            type="button"
                            disabled={coopFull || (!isFounder && saveData.money < price)}
                            onClick={() => {
                              const ok = onBuyBird(activeHouse.id, bird.id, price);
                              setMsg(
                                ok
                                  ? `${bird.name} çatı kümesine eklendi!`
                                  : coopFull
                                  ? 'Kümes kapasitesi dolu!'
                                  : 'Yetersiz bakiye!'
                              );
                            }}
                            className="min-h-[34px] rounded-lg bg-pink-600 hover:bg-pink-500 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1 text-[11px] font-bold text-white whitespace-nowrap"
                          >
                            {coopFull ? 'Kümes Dolu' : 'Kümese Ekle'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
};

export const MissionsModal: React.FC<{
  saveData: SaveData;
  activeMissionTitle: string | null;
  onClose: () => void;
  onStartMission: (id: string) => void;
}> = ({ saveData, activeMissionTitle, onClose, onStartMission }) => {
  const storyMissions = MISSIONS.filter((m) => m.isChain);
  const completedStoryCount = storyMissions.filter((m) =>
    saveData.completedChainMissionIds.includes(m.id)
  ).length;
  const storyPct = Math.round((completedStoryCount / Math.max(1, storyMissions.length)) * 100);

  return (
    <ModalFrame title="GÖREVLER & MAHALLE HİKAYESİ" money={saveData.money} onClose={onClose}>
      <div className="space-y-3">
        <div className="rounded-xl border border-amber-400/30 bg-amber-950/25 px-4 py-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-200">Hikaye İlerlemesi</span>
            <span className="font-mono-num font-bold text-amber-300">
              {completedStoryCount} / {storyMissions.length} Bölüm
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900/90">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-300"
              style={{ width: `${storyPct}%` }}
            />
          </div>
        </div>

        {activeMissionTitle && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-300">
            Şu an aktif görev: <strong>{activeMissionTitle}</strong>
          </div>
        )}

        {MISSIONS.map((m) => {
          const completedChain =
            m.isChain && saveData.completedChainMissionIds.includes(m.id);
          const rewardDisplay = completedChain
            ? Math.round(m.rewardMoney * 0.4)
            : m.rewardMoney;
          const bestTime = saveData.bestRaceTimesSec[m.id];

          return (
            <div
              key={m.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
                m.isChain
                  ? 'border-amber-400/20 bg-slate-900/72'
                  : 'border-white/10 bg-slate-900/60'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{m.giver}</span>
                  <span aria-hidden="true">·</span>
                  <span className={m.isChain ? 'font-semibold text-amber-300' : ''}>
                    {m.isChain
                      ? `Hikaye Bölüm ${m.chainOrder ?? '?'}/${storyMissions.length}`
                      : 'İşletme İşi'}
                  </span>
                  {bestTime !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-amber-300">
                        En İyi: {bestTime.toFixed(1)} sn
                      </span>
                    </>
                  )}
                  {completedChain && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <Check className="h-3 w-3" /> Tamamlandı
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-1 text-sm font-bold text-white">{m.title}</h3>
                <p className="mt-1 text-xs text-slate-300">{m.description}</p>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                <div className="text-right">
                  <div className="font-mono-num text-sm font-bold text-emerald-400">
                    +{rewardDisplay.toLocaleString('tr-TR')} ₺
                  </div>
                  <div className="font-mono-num text-[11px] text-amber-300">
                    +{m.rewardXp} XP
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartMission(m.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
                >
                  <MapPin className="h-3.5 w-3.5" /> Görevi Başlat
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
};

type SettingsTab = 'general' | 'ride' | 'audio';

export const SettingsModal: React.FC<{
  settings: GameSettings;
  founderMode: boolean;
  playerName?: string;
  money?: number;
  bankBalance?: number;
  onVaultUpdate?: (nextMoney: number, nextBank: number) => void;
  pendingUpdateVersion?: string | null;
  onOpenUpdateCenter?: () => void;
  onOpenSupport?: () => void;
  onToggleFounderMode: () => void;
  onClose: () => void;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
}> = ({
  settings,
  founderMode,
  playerName = '',
  money = 0,
  bankBalance = 0,
  onVaultUpdate,
  pendingUpdateVersion = null,
  onOpenUpdateCenter,
  onOpenSupport,
  onToggleFounderMode,
  onClose,
  onChange,
  onResetSave,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [confirmReset, setConfirmReset] = useState(false);
  const [vaultAmount, setVaultAmount] = useState('500000');
  const isStorexFounder = founderMode || playerName.toLowerCase().includes('storex');
  const parsedVaultAmount = Math.max(0, Math.min(999_999_999, Math.round(Number(vaultAmount) || 0)));

  const renderSegmented = <T extends string>(
    label: string,
    value: T,
    options: Array<{ value: T; title: string }>,
    onSelect: (v: T) => void
  ) => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div
        className={`grid gap-1.5 ${
          options.length === 2
            ? 'grid-cols-2'
            : options.length === 3
            ? 'grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelect(opt.value)}
              className={`min-h-[38px] rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/10 bg-slate-900/75 text-slate-200 hover:border-white/25 hover:bg-slate-800'
              }`}
            >
              {opt.title}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderToggle = (
    label: string,
    checked: boolean,
    onToggle: () => void,
    accentClass = 'bg-amber-500'
  ) => (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full min-h-[44px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2 text-left hover:bg-slate-800/75 transition-colors"
    >
      <span className="text-xs font-semibold text-slate-100">{label}</span>
      <span
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors ${
          checked ? accentClass : 'bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );

  const renderSlider = (
    label: string,
    displayValue: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onSlide: (v: number) => void
  ) => (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 px-3.5 py-2.5 space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">{label}</span>
        <span className="font-mono-num font-bold text-amber-300">{displayValue}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onSlide(Number(e.target.value))}
        className="w-full h-2 cursor-pointer accent-amber-500"
      />
    </div>
  );

  return (
    <ModalFrame title="AYARLAR" onClose={onClose}>
      <div className="space-y-4">
        {/* Clean 3-tab Switcher */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-slate-900 p-1">
          {[
            { id: 'general' as const, label: 'Genel' },
            { id: 'ride' as const, label: 'Sürüş' },
            { id: 'audio' as const, label: 'Ses' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] rounded-lg px-2 text-xs font-bold transition-colors ${
                tab === item.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* GENERAL TAB — Calm, Organized, Zero Clutter */}
        {tab === 'general' && (
          <div className="space-y-3.5">
            {renderSegmented(
              'Kamera Modu',
              settings.cameraMode,
              [
                { value: 'third', title: 'Üçüncü Şahıs' },
                { value: 'first', title: 'Birinci Şahıs' },
              ],
              (cameraMode) => onChange({ ...settings, cameraMode })
            )}

            {renderSegmented(
              'Grafik & Performans',
              settings.graphicsQuality,
              [
                { value: 'low', title: 'Akıcı (Pil)' },
                { value: 'medium', title: 'Dengeli' },
                { value: 'high', title: 'Yüksek' },
              ],
              (graphicsQuality) => onChange({ ...settings, graphicsQuality })
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {renderSegmented(
                'Gün / Gece',
                settings.timeMode,
                [
                  { value: 'auto', title: 'Oto' },
                  { value: 'day', title: 'Gündüz' },
                  { value: 'evening', title: 'Akşam' },
                  { value: 'night', title: 'Gece' },
                ],
                (timeMode) => onChange({ ...settings, timeMode })
              )}

              {renderSegmented(
                'Hava Durumu',
                settings.weatherMode,
                [
                  { value: 'auto', title: 'Oto' },
                  { value: 'clear', title: 'Açık' },
                  { value: 'cloudy', title: 'Bulutlu' },
                  { value: 'rain', title: 'Yağmur' },
                ],
                (weatherMode) => onChange({ ...settings, weatherMode })
              )}
            </div>

            {renderSegmented(
              'Mahalle Yoğunluğu',
              settings.trafficDensity,
              [
                { value: 'low', title: 'Sakin' },
                { value: 'medium', title: 'Normal' },
                { value: 'high', title: 'Kalabalık' },
              ],
              (trafficDensity) => onChange({ ...settings, trafficDensity })
            )}

            {renderToggle(
              'Kurucu Modu (StorexDev · 0 ₺)',
              founderMode,
              onToggleFounderMode,
              'bg-amber-400'
            )}

            {isStorexFounder && onVaultUpdate && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-amber-300 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                      Storex Kurucu / Dev Kasa Paneli
                    </span>
                  </div>
                  <span className="font-mono-num text-[10px] font-bold text-amber-300">
                    Maks 999.999.999 ₺
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Nakit</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400">
                      {money.toLocaleString('tr-TR')} ₺
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-slate-950/80 px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">Banka</div>
                    <div className="font-mono-num text-sm font-bold text-sky-300">
                      {bankBalance.toLocaleString('tr-TR')} ₺
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onVaultUpdate(Math.min(999_999_999, money + 10_000_000), bankBalance)
                    }
                    className="min-h-[36px] rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                  >
                    +10M Nakit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onVaultUpdate(money, Math.min(999_999_999, bankBalance + 100_000_000))
                    }
                    className="min-h-[36px] rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/30 transition-colors"
                  >
                    +100M Banka
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="number"
                    min={0}
                    max={999999999}
                    step={10000}
                    value={vaultAmount}
                    onChange={(e) => setVaultAmount(e.target.value)}
                    placeholder="Özel tutar"
                    className="min-h-[36px] flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 font-mono-num text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={parsedVaultAmount <= 0}
                      onClick={() =>
                        onVaultUpdate(
                          Math.min(999_999_999, money + parsedVaultAmount),
                          bankBalance
                        )
                      }
                      className="min-h-[36px] rounded-lg border border-white/15 bg-slate-900 px-3 text-xs font-bold text-emerald-300 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Nakit Ekle
                    </button>
                    <button
                      type="button"
                      disabled={parsedVaultAmount <= 0}
                      onClick={() =>
                        onVaultUpdate(
                          money,
                          Math.min(999_999_999, bankBalance + parsedVaultAmount)
                        )
                      }
                      className="min-h-[36px] rounded-lg border border-white/15 bg-slate-900 px-3 text-xs font-bold text-sky-300 hover:bg-slate-800 disabled:opacity-40"
                    >
                      Bankaya Ekle
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onVaultUpdate(999_999_999, 999_999_999)}
                  className="w-full min-h-[38px] rounded-lg bg-amber-400 px-3 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition-colors"
                >
                  Sınırsız Bakiye Doldur (999.999.999 ₺)
                </button>
              </div>
            )}

            {/* Subtle Utility Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <PWAInstallButton />
                {onOpenSupport && (
                  <button
                    type="button"
                    onClick={onOpenSupport}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/50 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60"
                  >
                    <LifeBuoy className="h-3.5 w-3.5" />
                    Destek
                  </button>
                )}
                {onOpenUpdateCenter && (
                  <button
                    type="button"
                    onClick={onOpenUpdateCenter}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold ${
                      pendingUpdateVersion
                        ? 'border-amber-400/60 bg-amber-500 text-slate-950'
                        : 'border-white/12 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {pendingUpdateVersion ? `v${pendingUpdateVersion}` : `v${APP_VERSION}`}
                  </button>
                )}
              </div>

              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
                  >
                    Onayla
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[34px] rounded-lg border border-white/15 px-2.5 text-[11px] text-slate-300"
                  >
                    İptal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[34px] rounded-lg border border-rose-500/30 px-3 text-[11px] font-semibold text-rose-300 hover:bg-rose-950/50"
                >
                  Kaydı Sıfırla
                </button>
              )}
            </div>
          </div>
        )}

        {/* RIDE TAB */}
        {tab === 'ride' && (
          <div className="space-y-3.5">
            {renderSegmented(
              'Yön Kontrolü',
              settings.steeringControlStyle,
              [
                { value: 'buttons', title: 'Yön Tuşları' },
                { value: 'joystick', title: 'Joystick' },
              ],
              (steeringControlStyle) => onChange({ ...settings, steeringControlStyle })
            )}

            {renderSegmented(
              'Süspansiyon Sertliği',
              settings.suspensionMode,
              [
                { value: 'soft', title: 'Konfor' },
                { value: 'balanced', title: 'Dengeli' },
                { value: 'sport', title: 'Spor' },
              ],
              (suspensionMode) => onChange({ ...settings, suspensionMode })
            )}

            {renderSlider(
              'Direksiyon Hassasiyeti',
              `${settings.steeringSensitivity.toFixed(1)}x`,
              settings.steeringSensitivity,
              0.6,
              1.6,
              0.1,
              (steeringSensitivity) => onChange({ ...settings, steeringSensitivity })
            )}

            {renderToggle(
              'Kamera Sarsıntısı',
              settings.cameraShake,
              () => onChange({ ...settings, cameraShake: !settings.cameraShake })
            )}
          </div>
        )}

        {/* AUDIO TAB */}
        {tab === 'audio' && (
          <div className="space-y-3">
            {renderToggle(
              'Tüm Sesleri Kapat',
              settings.muted,
              () => onChange({ ...settings, muted: !settings.muted })
            )}

            {renderSlider(
              'Ana Ses',
              `${Math.round(settings.masterVolume * 100)}%`,
              settings.masterVolume,
              0,
              1,
              0.05,
              (masterVolume) => onChange({ ...settings, masterVolume })
            )}

            {renderSlider(
              'Motor & Egzoz',
              `${Math.round(settings.engineVolume * 100)}%`,
              settings.engineVolume,
              0,
              1,
              0.05,
              (engineVolume) => onChange({ ...settings, engineVolume })
            )}

            {renderSlider(
              'Efekt & Rüzgar',
              `${Math.round(settings.sfxVolume * 100)}%`,
              settings.sfxVolume,
              0,
              1,
              0.05,
              (sfxVolume) => onChange({ ...settings, sfxVolume })
            )}

            {renderSlider(
              'Arka Plan Müziği',
              `${Math.round((settings.musicVolume ?? 0.55) * 100)}%`,
              settings.musicVolume ?? 0.55,
              0,
              1,
              0.05,
              (musicVolume) => onChange({ ...settings, musicVolume })
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
};
