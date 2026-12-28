import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Coins,
  Flag,
  Landmark,
  MapPin,
  Save,
  Shield,
  Siren,
  TrendingUp,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  BUSINESS_INCOME_CYCLE_SEC,
  BUSINESSES,
  CAREER_PATHS,
  GANG_COLORS,
  GANG_HQ_UPGRADE_COSTS,
  GANG_MAX_MEMBERS,
  GANG_RECRUIT_COST,
  getActiveNeighborhoodEvent,
  HEIST_TARGETS,
  JOB_GIGS,
  TURF_DISTRICTS,
} from '../game/config';
import { CareerPathId, SaveData } from '../game/types';

type EmpireTab = 'business' | 'gang' | 'jobs' | 'heist' | 'economy';

interface MahalleEmpireModalProps {
  save: SaveData;
  currentEnergy: number;
  dayNumber: number;
  weatherLabel: string;
  onClose: () => void;
  onBuyBusiness: (businessId: string) => void;
  onCollectIncome: () => void;
  onClaimTurf: (districtId: string) => void;
  onStartHeist: (heistId: string) => void;
  onCreateGang: (name: string, color: string, motto: string) => void;
  onRecruitGangMember: () => void;
  onUpgradeGangHq: () => void;
  onTakeLoan: (amount: number) => void;
  onPayLoan: (amount: number) => void;
  onSelectCareer: (careerId: CareerPathId) => void;
  onCompleteJob: (jobId: string) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onManualSave: () => void;
}

export const MahalleEmpireModal: React.FC<MahalleEmpireModalProps> = ({
  save,
  currentEnergy,
  dayNumber,
  weatherLabel,
  onClose,
  onBuyBusiness,
  onCollectIncome,
  onClaimTurf,
  onStartHeist,
  onCreateGang,
  onRecruitGangMember,
  onUpgradeGangHq,
  onTakeLoan,
  onPayLoan,
  onSelectCareer,
  onCompleteJob,
  onSetWaypoint,
  onManualSave,
}) => {
  const [tab, setTab] = useState<EmpireTab>('business');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [gangName, setGangName] = useState('Sokak Aslanları');
  const [gangMotto, setGangMotto] = useState('Mahalle bizim, söz bizim.');
  const [gangColor, setGangColor] = useState(GANG_COLORS[0].hex);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ownedBizIds = save.ownedBusinessIds ?? [];
  const turfMap = save.turfControl ?? {};
  const heistCdMap = save.heistCooldowns ?? {};
  const jobCdMap = save.jobCooldowns ?? {};
  const activeEvent = useMemo(
    () => getActiveNeighborhoodEvent(dayNumber, weatherLabel),
    [dayNumber, weatherLabel]
  );
  const careerSpec = useMemo(
    () => CAREER_PATHS.find((c) => c.id === (save.careerPath ?? 'resident')) ?? CAREER_PATHS[0],
    [save.careerPath]
  );

  const incomeStats = useMemo(() => {
    const bizBase = BUSINESSES.filter((b) => ownedBizIds.includes(b.id)).reduce(
      (sum, b) => sum + b.incomePerCycle,
      0
    );
    const turfBase = TURF_DISTRICTS.filter((d) => turfMap[d.id]?.owner === 'player').reduce(
      (sum, d) => sum + d.incomePerCycle,
      0
    );
    const gangBonus = save.gang ? 1 + (save.gang.hqLevel - 1) * 0.1 + save.gang.members * 0.015 : 1;
    const eventBonus = 1 + activeEvent.businessBonusPct / 100;
    const perCycle = Math.round((bizBase + turfBase) * careerSpec.businessIncomeMult * gangBonus * eventBonus);
    const lastCollect = save.businessLastCollectAt ?? nowMs;
    const elapsedSec = Math.max(0, (nowMs - lastCollect) / 1000);
    const cycles = Math.min(12, elapsedSec / BUSINESS_INCOME_CYCLE_SEC);
    const readyAmount = Math.floor(perCycle * cycles);
    const nextInSec = Math.max(0, Math.ceil(BUSINESS_INCOME_CYCLE_SEC - (elapsedSec % BUSINESS_INCOME_CYCLE_SEC)));
    return { perCycle, readyAmount, nextInSec };
  }, [ownedBizIds, turfMap, save.gang, save.businessLastCollectAt, nowMs, careerSpec, activeEvent]);

  const maxCreditLimit = Math.max(1500, Math.round(1500 + save.level * 650 + ownedBizIds.length * 1200));
  const loan = save.loan ?? null;
  const hqLevel = save.gang?.hqLevel ?? 1;
  const nextHqCost = hqLevel < 5 ? GANG_HQ_UPGRADE_COSTS[hqLevel] : 0;

  const tabs: Array<{ id: EmpireTab; label: string; icon: React.ReactNode }> = [
    { id: 'business', label: 'İşletme', icon: <Building2 className="h-4 w-4" /> },
    { id: 'gang', label: 'Çete', icon: <Flag className="h-4 w-4" /> },
    { id: 'jobs', label: 'İşler', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'heist', label: 'Soygun', icon: <Siren className="h-4 w-4" /> },
    { id: 'economy', label: 'Ekonomi', icon: <Landmark className="h-4 w-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-slate-900 to-emerald-500/10 px-4 py-3">
          <div>
            <h2 className="text-base font-black tracking-tight text-white">Mahalle Yönetimi</h2>
            <p className="text-[11px] text-slate-300">
              {activeEvent.title} · {activeEvent.bonusLabel}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-right">
              <div className="text-[10px] font-semibold uppercase text-emerald-300/80">Nakit</div>
              <div className="text-sm font-black tabular-nums text-emerald-300">
                {save.money.toLocaleString('tr-TR')} ₺
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-800 text-slate-200 hover:bg-slate-700"
              aria-label="Kapat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-5 border-b border-white/10 bg-slate-950/50 p-1.5 gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition sm:flex-row sm:text-xs ${
                tab === t.id
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'business' && (
            <>
              <div className="flex flex-col gap-3 rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs font-bold text-emerald-300">Pasif Gelir Kasası</div>
                  <div className="text-sm text-white">
                    Döngü başına <span className="font-black">{incomeStats.perCycle.toLocaleString('tr-TR')} ₺</span>
                    <span className="ml-2 text-xs text-slate-300">
                      ({incomeStats.nextInSec} sn sonra yeni tahsilat)
                    </span>
                  </div>
                </div>
                <button
                  onClick={onCollectIncome}
                  disabled={incomeStats.readyAmount <= 0}
                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                    incomeStats.readyAmount > 0
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                >
                  <Coins className="h-4 w-4" />
                  <span>
                    {incomeStats.readyAmount > 0
                      ? `Topla (+${incomeStats.readyAmount.toLocaleString('tr-TR')} ₺)`
                      : 'Birikiyor...'}
                  </span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {BUSINESSES.map((b) => {
                  const owned = ownedBizIds.includes(b.id);
                  const locked = save.level < b.requiredLevel;
                  const canAfford = save.money >= b.price;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-3 ${
                        owned
                          ? 'border-emerald-400/35 bg-emerald-950/25'
                          : 'border-white/10 bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-white">{b.name}</div>
                          <div className="text-[11px] text-amber-300">{b.category}</div>
                        </div>
                        <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          +{b.incomePerCycle} ₺
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-300">{b.description}</p>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => onSetWaypoint(b.x, b.z, b.name)}
                          className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>Konum</span>
                        </button>
                        {owned ? (
                          <span className="ml-auto text-xs font-bold text-emerald-400">Sahibisin</span>
                        ) : (
                          <button
                            onClick={() => onBuyBusiness(b.id)}
                            disabled={locked || !canAfford}
                            className={`ml-auto rounded-lg px-3 py-1.5 text-xs font-black transition ${
                              !locked && canAfford
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'cursor-not-allowed bg-slate-700 text-slate-400'
                            }`}
                          >
                            {locked ? `Lv.${b.requiredLevel} Gerekli` : `${b.price.toLocaleString('tr-TR')} ₺`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'gang' && (
            <>
              {!save.gang ? (
                <div className="rounded-xl border border-amber-400/25 bg-slate-800/70 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-black text-white">
                    <Shield className="h-4 w-4 text-amber-400" />
                    <span>Kendi Mahalle Çeteni Kur (1.500 ₺)</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-slate-300">
                      Çete Adı
                      <input
                        value={gangName}
                        onChange={(e) => setGangName(e.target.value)}
                        maxLength={24}
                        className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </label>
                    <label className="text-xs text-slate-300">
                      Slogan
                      <input
                        value={gangMotto}
                        onChange={(e) => setGangMotto(e.target.value)}
                        maxLength={48}
                        className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {GANG_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        onClick={() => setGangColor(c.hex)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          gangColor === c.hex
                            ? 'border-white bg-slate-700 text-white'
                            : 'border-white/10 bg-slate-900 text-slate-300'
                        }`}
                      >
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.hex }} />
                        {c.name}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => onCreateGang(gangName, gangColor, gangMotto)}
                    disabled={save.money < 1500}
                    className={`w-full rounded-xl py-2.5 text-xs font-black ${
                      save.money >= 1500
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'cursor-not-allowed bg-slate-700 text-slate-400'
                    }`}
                  >
                    Çeteyi Kur (1.500 ₺)
                  </button>
                </div>
              ) : (
                <div
                  className="rounded-xl border bg-slate-800/80 p-4 space-y-3"
                  style={{ borderColor: `${save.gang.color}66` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: save.gang.color }} />
                        <span className="text-base font-black text-white">{save.gang.name}</span>
                      </div>
                      <p className="text-xs italic text-slate-300">“{save.gang.motto}”</p>
                    </div>
                    <div className="flex gap-3 text-right">
                      <div>
                        <div className="text-[10px] text-slate-400">Üye</div>
                        <div className="text-sm font-black text-white">
                          {save.gang.members}/{GANG_MAX_MEMBERS}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Karargah</div>
                        <div className="text-sm font-black text-amber-300">Sv.{save.gang.hqLevel}/5</div>
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      onClick={onRecruitGangMember}
                      disabled={save.gang.members >= GANG_MAX_MEMBERS || save.money < GANG_RECRUIT_COST}
                      className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold ${
                        save.gang.members < GANG_MAX_MEMBERS && save.money >= GANG_RECRUIT_COST
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'cursor-not-allowed bg-slate-700 text-slate-400'
                      }`}
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>
                        {save.gang.members >= GANG_MAX_MEMBERS
                          ? 'Kadro Dolu'
                          : `Üye Al (${GANG_RECRUIT_COST} ₺)`}
                      </span>
                    </button>
                    <button
                      onClick={onUpgradeGangHq}
                      disabled={hqLevel >= 5 || save.money < nextHqCost}
                      className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold ${
                        hqLevel < 5 && save.money >= nextHqCost
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'cursor-not-allowed bg-slate-700 text-slate-400'
                      }`}
                    >
                      <TrendingUp className="h-4 w-4" />
                      <span>
                        {hqLevel >= 5
                          ? 'Maks. Karargah'
                          : `Karargah Geliştir (${nextHqCost.toLocaleString('tr-TR')} ₺)`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {TURF_DISTRICTS.map((d) => {
                  const st = turfMap[d.id];
                  const owned = st?.owner === 'player';
                  return (
                    <div
                      key={d.id}
                      className={`rounded-xl border p-3 ${
                        owned ? 'border-emerald-400/35 bg-emerald-950/25' : 'border-white/10 bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-sm font-bold text-white">{d.name}</div>
                          <div className="text-[11px] text-slate-400">Rakip: {d.rivalGang}</div>
                        </div>
                        <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          +{d.incomePerCycle} ₺
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => onSetWaypoint(d.x, d.z, d.name)}
                          className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>Konum</span>
                        </button>
                        {owned ? (
                          <span className="ml-auto flex items-center gap-1 text-xs font-bold text-emerald-400">
                            <Users className="h-3.5 w-3.5" /> Kontrolünde
                          </span>
                        ) : (
                          <button
                            onClick={() => onClaimTurf(d.id)}
                            disabled={save.money < d.claimCost}
                            className={`ml-auto rounded-lg px-3 py-1.5 text-xs font-black ${
                              save.money >= d.claimCost
                                ? 'bg-rose-500 text-white hover:bg-rose-400'
                                : 'cursor-not-allowed bg-slate-700 text-slate-400'
                            }`}
                          >
                            Ele Geçir ({d.claimCost.toLocaleString('tr-TR')} ₺)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'jobs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <span className="flex items-center gap-1.5 font-bold">
                  <Zap className="h-4 w-4 text-amber-400" /> Mevcut Enerji: {Math.round(currentEnergy)}%
                </span>
                <span>Kariyer Çarpanı: x{careerSpec.jobRewardMult.toFixed(2)}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {JOB_GIGS.map((job) => {
                  const last = jobCdMap[job.id] ?? 0;
                  const cd = Math.max(0, Math.ceil(job.cooldownSec - (nowMs - last) / 1000));
                  const lowEnergy = currentEnergy < job.energyCost;
                  const pay = Math.round(
                    job.rewardMoney * careerSpec.jobRewardMult * (1 + activeEvent.jobBonusPct / 100)
                  );
                  return (
                    <div key={job.id} className="rounded-xl border border-white/10 bg-slate-800/60 p-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-sm font-bold text-white">{job.title}</div>
                          <div className="text-[11px] text-sky-300">{job.category}</div>
                        </div>
                        <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          +{pay} ₺
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{job.description}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Enerji: -{job.energyCost}%</span>
                        <span>+{job.rewardXp} XP</span>
                      </div>
                      <button
                        onClick={() => onCompleteJob(job.id)}
                        disabled={cd > 0 || lowEnergy}
                        className={`mt-3 w-full rounded-lg py-2 text-xs font-black ${
                          cd === 0 && !lowEnergy
                            ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            : 'cursor-not-allowed bg-slate-700 text-slate-400'
                        }`}
                      >
                        {cd > 0 ? `${cd} sn bekle` : lowEnergy ? 'Enerji Yetersiz' : 'İşi Tamamla'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'heist' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {HEIST_TARGETS.map((h) => {
                const last = heistCdMap[h.id] ?? 0;
                const cd = Math.max(0, Math.ceil(h.cooldownSec - (nowMs - last) / 1000));
                return (
                  <div key={h.id} className="rounded-xl border border-rose-500/25 bg-slate-800/70 p-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-sm font-bold text-white">{h.name}</div>
                        <div className="text-[11px] text-rose-300">
                          {h.difficulty} · {'★'.repeat(h.heatStars)} · {h.durationSec} sn
                        </div>
                      </div>
                      <span className="rounded-lg bg-slate-950/70 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                        {h.minLoot}–{h.maxLoot} ₺
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">{h.description}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        onClick={() => onSetWaypoint(h.x, h.z, h.name)}
                        className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>Konum</span>
                      </button>
                      <button
                        onClick={() => onStartHeist(h.id)}
                        disabled={cd > 0}
                        className={`ml-auto rounded-lg px-3 py-1.5 text-xs font-black ${
                          cd === 0
                            ? 'bg-rose-500 text-white hover:bg-rose-400'
                            : 'cursor-not-allowed bg-slate-700 text-slate-400'
                        }`}
                      >
                        {cd > 0 ? `${cd} sn` : 'Başlat'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'economy' && (
            <div className="space-y-4">
              {/* Career */}
              <div>
                <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-400">
                  Kariyer Yolu
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CAREER_PATHS.map((c) => {
                    const active = (save.careerPath ?? 'resident') === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => onSelectCareer(c.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-white/10 bg-slate-800/60 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-white">{c.name}</span>
                          <span className="text-[10px] font-bold text-amber-300">{c.badge}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">{c.perkLabel}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bank Loan */}
              <div className="rounded-xl border border-sky-400/20 bg-slate-800/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-sky-300">
                    Mahalle Bankası Kredisi (%12 Faiz)
                  </span>
                  <span className="text-[11px] text-slate-300">
                    Limit: {maxCreditLimit.toLocaleString('tr-TR')} ₺
                  </span>
                </div>
                {loan ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-white">
                      <span>Kalan Borç: {loan.remaining.toLocaleString('tr-TR')} ₺</span>
                      <span>Taksit: {loan.installmentAmount.toLocaleString('tr-TR')} ₺</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => onPayLoan(loan.installmentAmount)}
                        disabled={save.money < loan.installmentAmount}
                        className="rounded-lg bg-sky-500 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
                      >
                        Taksit Öde
                      </button>
                      <button
                        onClick={() => onPayLoan(loan.remaining)}
                        disabled={save.money < loan.remaining}
                        className="rounded-lg bg-emerald-500 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
                      >
                        Tamamını Kapat
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {[1000, 2500, 5000].map((amt) => (
                      <button
                        key={amt}
                        onClick={() => onTakeLoan(amt)}
                        disabled={amt > maxCreditLimit}
                        className="rounded-lg border border-sky-400/30 bg-sky-500/15 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                      >
                        {amt.toLocaleString('tr-TR')} ₺ Çek
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Stats & Save */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-slate-800/60 p-2.5">
                  <div className="text-[10px] text-slate-400">İşletme Kazancı</div>
                  <div className="text-sm font-black text-emerald-300">
                    {(save.totalBusinessEarned ?? 0).toLocaleString('tr-TR')} ₺
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-800/60 p-2.5">
                  <div className="text-[10px] text-slate-400">Soygun Ganimeti</div>
                  <div className="text-sm font-black text-rose-300">
                    {(save.totalHeistLoot ?? 0).toLocaleString('tr-TR')} ₺
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-800/60 p-2.5">
                  <div className="text-[10px] text-slate-400">İş & Aktivite</div>
                  <div className="text-sm font-black text-sky-300">
                    {((save.totalJobsEarned ?? 0) + (save.totalActivitiesEarned ?? 0)).toLocaleString('tr-TR')} ₺
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-800/60 p-2.5">
                  <div className="text-[10px] text-slate-400">Yakalanma</div>
                  <div className="text-sm font-black text-amber-300">{save.arrestCount ?? 0}</div>
                </div>
              </div>

              <button
                onClick={onManualSave}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 py-2.5 text-xs font-black text-emerald-300 hover:bg-emerald-500/25"
              >
                <Save className="h-4 w-4" />
                <span>İlerlemeyi Şimdi Kaydet</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
