import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Gift,
  Home,
  LifeBuoy,
  LogIn,
  LogOut,
  MapPin,
  Bird,
  ArrowUpRight,
  RefreshCw,
  Shield,
  Wheat,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { isSupportAdmin, type CloudPlayerGift, type CloudPlayerProfile } from '../firebase';
import { APP_VERSION } from '../game/changelog';
import {
  BIRD_FEED_PACK_COUNT,
  BIRD_FEED_PACK_PRICE,
  CLOTHING_CATALOG,
  COOP_PRICE,
  DEFAULT_HOUSE_DECOR,
  HOUSES,
  HOUSE_WALL_TINTS,
  MARKET_ITEMS,
  MAX_BIRDS_PER_COOP,
  MISSIONS,
  MOTORCYCLES,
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

  const rawCost =
    (jacketOwned ? 0 : selectedJacket.price) + (helmetOwned ? 0 : selectedHelmet.price);
  const totalCost = rawCost;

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
            disabled={saveData.money < totalCost}
            onClick={() => {
              const unlockedIds: string[] = [];
              if (!jacketOwned) unlockedIds.push(selectedJacket.id);
              if (!helmetOwned) unlockedIds.push(selectedHelmet.id);
              const ok = onSaveClothing(draft, totalCost, unlockedIds);
              if (ok) {
                setMsg('Görünümün kaydedildi ve karakterine uygulandı!');
              } else {
                setMsg('Yetersiz bakiye!');
              }
            }}
            className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 px-5 py-2 text-xs font-bold text-white"
          >
            {totalCost === 0
              ? 'Kıyafeti Giy ve Kaydet'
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
          const levelLocked = saveData.level < house.requiredLevel;
          const decor = saveData.houseDecorById[house.id] ?? DEFAULT_HOUSE_DECOR;
          const coop = saveData.houseCoopById[house.id];
          const housePrice = house.price;
          const tintCost = 150;
          const lightsCost = 250;
          const standCost = 200;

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
                    {owned ? 'Tapusu Sende' : `${house.price.toLocaleString('tr-TR')} ₺`}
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
                      disabled={saveData.money < housePrice}
                      onClick={() => setConfirmId(house.id)}
                      className="min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-bold text-slate-950 whitespace-nowrap"
                    >
                      Evi Satın Al
                    </button>
                  )}
                </div>
              </div>

              {owned && (
                <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">
                      Dış Cephe ({tintCost} ₺):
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
  const feedPrice = BIRD_FEED_PACK_PRICE;
  const coopPrice = COOP_PRICE;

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
            disabled={saveData.money < feedPrice}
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
            +{BIRD_FEED_PACK_COUNT} Yem Al ({feedPrice} ₺)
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
                  disabled={saveData.money < coopPrice}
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
                  Kümes Kur ({coopPrice.toLocaleString('tr-TR')} ₺)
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
                    const price = bird.price;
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
                            {`${price.toLocaleString('tr-TR')} ₺`}
                          </span>
                          <button
                            type="button"
                            disabled={coopFull || saveData.money < price}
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

type SettingsTab = 'general' | 'ride' | 'audio' | 'account';

function formatGiftRewardLabel(gift: CloudPlayerGift): string {
  switch (gift.giftType) {
    case 'money':
      return `${gift.amount.toLocaleString('tr-TR')} ₺`;
    case 'xp':
      return `${gift.amount.toLocaleString('tr-TR')} XP`;
    case 'bird_feed':
      return `${gift.amount} Kuş Yemi`;
    case 'bike': {
      const bike = MOTORCYCLES.find((b) => b.id === gift.itemId);
      return bike ? bike.name : 'Motosiklet';
    }
    case 'market_item': {
      const item = MARKET_ITEMS.find((i) => i.id === gift.itemId);
      return `${gift.amount}x ${item ? item.name : 'Market Ürünü'}`;
    }
    case 'message':
    default:
      return 'Mesaj';
  }
}

export const SettingsModal: React.FC<{
  settings: GameSettings;
  pendingUpdateVersion?: string | null;
  playerId?: string;
  authUser?: User | null;
  playerProfile?: CloudPlayerProfile | null;
  unclaimedGifts?: CloudPlayerGift[];
  authBusy?: boolean;
  authError?: string | null;
  canTryRedirect?: boolean;
  claimingGiftId?: string | null;
  onSignInGoogle?: () => void;
  onSignInGoogleRedirect?: () => void;
  onSignOutGoogle?: () => void;
  onClaimGift?: (gift: CloudPlayerGift) => void;
  onClaimAllGifts?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenUpdateCenter?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
  onChange: (next: GameSettings) => void;
  onResetSave: () => void;
}> = ({
  settings,
  pendingUpdateVersion = null,
  playerId = '',
  authUser = null,
  playerProfile = null,
  unclaimedGifts = [],
  authBusy = false,
  authError = null,
  canTryRedirect = false,
  claimingGiftId = null,
  onSignInGoogle,
  onSignInGoogleRedirect,
  onSignOutGoogle,
  onClaimGift,
  onClaimAllGifts,
  onOpenAdminPanel,
  onOpenUpdateCenter,
  onOpenSupport,
  onClose,
  onChange,
  onResetSave,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyPlayerId = async () => {
    const idToCopy = playerProfile?.playerId ?? playerId;
    if (!idToCopy) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(idToCopy);
      } else {
        const el = document.createElement('textarea');
        el.value = idToCopy;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const displayPlayerId = playerProfile?.playerId ?? playerId;
  const isAdmin = isSupportAdmin(authUser);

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
        {/* Clean 4-tab Switcher */}
        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-white/10 bg-slate-900 p-1">
          {[
            { id: 'general' as const, label: 'Genel', badge: 0 },
            { id: 'ride' as const, label: 'Sürüş', badge: 0 },
            { id: 'audio' as const, label: 'Ses', badge: 0 },
            { id: 'account' as const, label: 'Hesap & ID', badge: unclaimedGifts.length },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] sm:text-xs font-bold transition-colors ${
                tab === item.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="truncate">{item.label}</span>
              {item.badge > 0 && (
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    tab === item.id
                      ? 'bg-slate-950 text-amber-300'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {item.badge}
                </span>
              )}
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
                { value: 'low', title: 'Akıcı' },
                { value: 'medium', title: 'Dengeli' },
                { value: 'high', title: 'Yüksek' },
                { value: 'ultra', title: 'Ultra' },
              ],
              (graphicsQuality) => onChange({ ...settings, graphicsQuality })
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {renderSegmented(
                'Gölge Kalitesi',
                settings.shadowQuality ?? 'normal',
                [
                  { value: 'off', title: 'Kapalı' },
                  { value: 'normal', title: 'Orta' },
                  { value: 'high', title: 'Keskin' },
                ],
                (shadowQuality) => onChange({ ...settings, shadowQuality })
              )}

              {renderSegmented(
                'Görüş Mesafesi',
                settings.viewDistance ?? 'normal',
                [
                  { value: 'near', title: 'Yakın' },
                  { value: 'normal', title: 'Orta' },
                  { value: 'far', title: 'Uzak' },
                ],
                (viewDistance) => onChange({ ...settings, viewDistance })
              )}

              {renderSegmented(
                'FPS Hedefi',
                settings.targetFps === 30 ? '30' : '60',
                [
                  { value: '30', title: '30 FPS' },
                  { value: '60', title: '60 FPS' },
                ],
                (val) => onChange({ ...settings, targetFps: val === '30' ? 30 : 60 })
              )}
            </div>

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

        {/* ACCOUNT & PLAYER ID TAB */}
        {tab === 'account' && (
          <div className="space-y-3.5">
            {/* Player ID card */}
            <div className="rounded-xl border border-amber-500/35 bg-slate-900/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  Oyuncu ID
                </span>
                <span className="text-[10px] font-semibold text-slate-400">
                  {authUser ? 'Buluta Bağlı' : 'Yerel Kayıt'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-num text-xl sm:text-2xl font-bold tracking-wider text-white">
                  {displayPlayerId || 'MKP------'}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPlayerId()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Bu ID ile yönetici sana hediye, para, motosiklet veya mesaj gönderebilir.
              </p>
            </div>

            {/* Active Warning Banner */}
            {playerProfile?.status === 'warned' && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/50 bg-amber-950/60 p-3.5 text-xs text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="space-y-0.5">
                  <div className="font-bold text-amber-300">Hesap Uyarısı</div>
                  <p>{playerProfile.banReason || 'Yönetici tarafından hesabına uyarı verildi.'}</p>
                </div>
              </div>
            )}

            {/* Google Account Sync Card */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Google Hesap Bağlantısı</div>
                  <div className="truncate text-[11px] text-slate-400">
                    {authUser
                      ? authUser.email || 'Doğrulanmış hesap'
                      : 'ID numaranı korumak ve hediye almak için Google hesabını bağla.'}
                  </div>
                </div>
                {authUser ? (
                  onSignOutGoogle && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onSignOutGoogle}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Çıkış Yap
                    </button>
                  )
                ) : (
                  onSignInGoogle && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onSignInGoogle}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {authBusy ? 'Bağlanıyor...' : 'Google ile Bağla'}
                    </button>
                  )
                )}
              </div>

              {!authUser && canTryRedirect && onSignInGoogleRedirect && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignInGoogleRedirect}
                  className="w-full min-h-[34px] rounded-lg border border-emerald-500/35 bg-emerald-950/50 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60"
                >
                  Yönlendirmeyle Giriş Yap
                </button>
              )}

              {authError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
                  {authError}
                </div>
              )}
            </div>

            {/* Incoming Gifts & Messages Inbox */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Gift className="h-4 w-4 text-amber-400" />
                  Gelen Hediyeler & Mesajlar
                  {unclaimedGifts.length > 0 && (
                    <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                      {unclaimedGifts.length}
                    </span>
                  )}
                </div>
                {unclaimedGifts.length > 1 && onClaimAllGifts && (
                  <button
                    type="button"
                    disabled={claimingGiftId !== null}
                    onClick={onClaimAllGifts}
                    className="min-h-[30px] rounded-lg bg-amber-500 px-2.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                  >
                    Tümünü Al
                  </button>
                )}
              </div>

              {!authUser ? (
                <p className="text-[11px] text-slate-400">
                  Gelen hediye ve mesajları görmek için Google hesabını bağla.
                </p>
              ) : unclaimedGifts.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Şu anda alınmayı bekleyen bir hediye veya mesaj yok.
                </p>
              ) : (
                <div className="space-y-2">
                  {unclaimedGifts.map((gift) => (
                    <div
                      key={gift.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-slate-950 p-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">{gift.title}</span>
                          <span className="rounded border border-amber-500/35 bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {formatGiftRewardLabel(gift)}
                          </span>
                        </div>
                        {gift.message && (
                          <p className="text-[11px] text-slate-300">{gift.message}</p>
                        )}
                      </div>
                      {onClaimGift && (
                        <button
                          type="button"
                          disabled={claimingGiftId !== null}
                          onClick={() => onClaimGift(gift)}
                          className="min-h-[34px] shrink-0 rounded-lg bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                        >
                          {claimingGiftId === gift.id ? 'Alınıyor...' : gift.giftType === 'message' ? 'Okudum' : 'Al'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admin Panel Shortcut (verified admin only) */}
            {isAdmin && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-amber-400/50 bg-amber-950/50 px-4 text-xs font-bold text-amber-200 hover:bg-amber-900/60"
              >
                <span className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-amber-400" />
                  Yönetici Paneli (Oyuncular & Hediye Gönder)
                </span>
                <ArrowUpRight className="h-4 w-4 text-amber-300" />
              </button>
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
};
