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
  return (
    <ModalFrame title="GÖREVLER & MAHALLE İŞLERİ" money={saveData.money} onClose={onClose}>
      <div className="space-y-3">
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
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/60 p-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{m.giver}</span>
                  <span aria-hidden="true">·</span>
                  <span>{m.isChain ? 'Hikaye Görevi' : 'İşletme İşi'}</span>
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

type SettingsTab = 'audio' | 'ride' | 'world';

export const SettingsModal: React.FC<{
  settings: GameSettings;
  founderMode: boolean;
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
  pendingUpdateVersion = null,
  onOpenUpdateCenter,
  onOpenSupport,
  onToggleFounderMode,
  onClose,
  onChange,
  onResetSave,
}) => {
  const [tab, setTab] = useState<SettingsTab>('ride');
  const [confirmReset, setConfirmReset] = useState(false);

  const renderSegmented = <T extends string>(
    label: string,
    value: T,
    options: Array<{ value: T; title: string; hint?: string }>,
    onSelect: (v: T) => void
  ) => (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold text-slate-200">{label}</div>
      <div
        className={`grid gap-2 ${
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
              className={`min-h-[42px] rounded-xl border px-3 py-2 text-left transition-colors ${
                active
                  ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <div className="text-xs font-bold leading-tight">{opt.title}</div>
              {opt.hint && (
                <div className="mt-0.5 text-[10px] text-slate-400 leading-tight">{opt.hint}</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderToggle = (label: string, sublabel: string, checked: boolean, onToggle: () => void) => (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full min-h-[48px] items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/60 px-3.5 py-2.5 text-left hover:bg-slate-800/70"
    >
      <div>
        <div className="text-xs font-semibold text-white">{label}</div>
        <div className="text-[11px] text-slate-400">{sublabel}</div>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-amber-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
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
    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3.5 space-y-2">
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
        {/* Founder Mode Special Card (StorexDev) */}
        <button
          type="button"
          onClick={onToggleFounderMode}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
            founderMode
              ? 'border-amber-400 bg-amber-500/15'
              : 'border-white/12 bg-slate-900/80 hover:bg-slate-800/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                founderMode ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-amber-300'
              }`}
            >
              <Crown className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white">
                Kurucu Modu (StorexDev Özel)
              </div>
              <div className="text-[11px] text-slate-300">
                Aktifken tüm motosikletler, modifiye parçaları, evler ve kuşçu ürünleri 0 ₺ olur.
              </div>
            </div>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              founderMode ? 'bg-amber-400' : 'bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                founderMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />
            <div className="text-xs text-slate-300">
              Sürüm:{' '}
              <span className="font-mono-num font-bold text-emerald-300">v{APP_VERSION}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenSupport && (
              <button
                type="button"
                onClick={onOpenSupport}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-950/60 px-3.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 transition-colors whitespace-nowrap"
              >
                <LifeBuoy className="h-3.5 w-3.5" />
                Hata Bildir &amp; Destek
              </button>
            )}
            {onOpenUpdateCenter && (
              <button
                type="button"
                onClick={onOpenUpdateCenter}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  pendingUpdateVersion
                    ? 'border-amber-400/60 bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'border-white/15 bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {pendingUpdateVersion
                  ? `Güncelle (v${pendingUpdateVersion})`
                  : 'Güncelleme Merkezi'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-1">
          {[
            { id: 'ride' as const, label: 'Sürüş & Süspansiyon' },
            { id: 'audio' as const, label: 'Ses' },
            { id: 'world' as const, label: 'Grafik & Dünya' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                tab === item.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'ride' && (
          <div className="space-y-3.5">
            {renderSegmented(
              'Süspansiyon & Amortisör Sertliği',
              settings.suspensionMode,
              [
                { value: 'soft', title: 'Konfor', hint: 'Yumuşak yaylanma' },
                { value: 'balanced', title: 'Dengeli', hint: 'Şehir içi ideal' },
                { value: 'sport', title: 'Spor', hint: 'Sert tepki' },
              ],
              (suspensionMode) => onChange({ ...settings, suspensionMode })
            )}

            {renderSegmented(
              'Sol Yön Kontrolü (Motosiklette)',
              settings.steeringControlStyle,
              [
                { value: 'buttons', title: 'Yön Tuşları', hint: 'Sol / Sağ dokunma' },
                { value: 'joystick', title: 'Joystick', hint: 'Hassas analog kol' },
              ],
              (steeringControlStyle) => onChange({ ...settings, steeringControlStyle })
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
              'Çarpışma ve sert inişlerde dinamik kamera tepkisi',
              settings.cameraShake,
              () => onChange({ ...settings, cameraShake: !settings.cameraShake })
            )}
          </div>
        )}

        {tab === 'audio' && (
          <div className="space-y-3">
            {renderToggle(
              'Tüm Sesleri Kapat',
              'Motor, korna ve sokak seslerini sessize alır',
              settings.muted,
              () => onChange({ ...settings, muted: !settings.muted })
            )}

            {renderSlider(
              'Ana Ses Düzeyi',
              `${Math.round(settings.masterVolume * 100)}%`,
              settings.masterVolume,
              0,
              1,
              0.05,
              (masterVolume) => onChange({ ...settings, masterVolume })
            )}

            {renderSlider(
              'Motor & Egzoz Sesi',
              `${Math.round(settings.engineVolume * 100)}%`,
              settings.engineVolume,
              0,
              1,
              0.05,
              (engineVolume) => onChange({ ...settings, engineVolume })
            )}

            {renderSlider(
              'Efekt & Rüzgar Sesi',
              `${Math.round(settings.sfxVolume * 100)}%`,
              settings.sfxVolume,
              0,
              1,
              0.05,
              (sfxVolume) => onChange({ ...settings, sfxVolume })
            )}
          </div>
        )}

        {tab === 'world' && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-200">Hızlı Cihaz Profili</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'perf',
                      title: 'Pil & Akıcı',
                      hint: 'Eski telefonlar / yüksek FPS',
                      patch: { graphicsQuality: 'low' as const, trafficDensity: 'low' as const, cameraShake: false },
                    },
                    {
                      id: 'balanced',
                      title: 'Dengeli',
                      hint: 'Çoğu cihaz için önerilen',
                      patch: { graphicsQuality: 'medium' as const, trafficDensity: 'medium' as const, cameraShake: true },
                    },
                    {
                      id: 'ultra',
                      title: 'Ultra Görsel',
                      hint: 'Güçlü telefon & bilgisayar',
                      patch: { graphicsQuality: 'high' as const, trafficDensity: 'high' as const, cameraShake: true },
                    },
                  ] as const
                ).map((preset) => {
                  const active =
                    settings.graphicsQuality === preset.patch.graphicsQuality &&
                    settings.trafficDensity === preset.patch.trafficDensity;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChange({ ...settings, ...preset.patch })}
                      className={`min-h-[48px] rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/10 bg-slate-900/75 text-slate-200 hover:border-white/25 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{preset.title}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400 leading-tight">{preset.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {renderSegmented(
              'Grafik Kalitesi',
              settings.graphicsQuality,
              [
                { value: 'low', title: 'Düşük', hint: 'Pil & yüksek FPS' },
                { value: 'medium', title: 'Orta', hint: 'Dengeli gölgeler' },
                { value: 'high', title: 'Yüksek', hint: 'Detay & parlama' },
              ],
              (graphicsQuality) => onChange({ ...settings, graphicsQuality })
            )}

            {renderSegmented(
              'Gün / Gece Zamanı',
              settings.timeMode,
              [
                { value: 'auto', title: 'Otomatik' },
                { value: 'day', title: 'Gündüz' },
                { value: 'evening', title: 'Günbatımı' },
                { value: 'night', title: 'Gece' },
              ],
              (timeMode) => onChange({ ...settings, timeMode })
            )}

            {renderSegmented(
              'Hava Durumu',
              settings.weatherMode,
              [
                { value: 'auto', title: 'Otomatik' },
                { value: 'clear', title: 'Güneşli' },
                { value: 'cloudy', title: 'Bulutlu' },
                { value: 'rain', title: 'Yağmurlu' },
              ],
              (weatherMode) => onChange({ ...settings, weatherMode })
            )}

            {renderSegmented(
              'Yaya Yoğunluğu',
              settings.trafficDensity,
              [
                { value: 'low', title: 'Az', hint: 'Sakin sokaklar' },
                { value: 'medium', title: 'Orta', hint: 'Normal mahalle' },
                { value: 'high', title: 'Kalabalık', hint: 'Canlı kaldırım' },
              ],
              (trafficDensity) => onChange({ ...settings, trafficDensity })
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-950/20 px-4 py-3 text-xs">
              <div>
                <div className="font-semibold text-rose-300">Kayıtlı İlerlemeyi Sıfırla</div>
                <div className="text-[11px] text-slate-400">
                  Para, motosikletler, evler ve görevler başlangıca döner.
                </div>
              </div>
              {confirmReset ? (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="min-h-[38px] rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white"
                  >
                    Evet, Sıfırla
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[38px] rounded-lg border border-white/15 px-3 py-1.5 text-slate-300"
                  >
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[38px] shrink-0 rounded-lg border border-rose-400/40 px-3.5 py-1.5 font-semibold text-rose-300 hover:bg-rose-950/60"
                >
                  Sıfırla
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalFrame>
  );
};
