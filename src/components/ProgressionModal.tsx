import React, { useState } from 'react';
import {
  X,
  Check,
  Gift,
  Trophy,
  Compass,
  Sparkles,
  User,
  BookOpen,
  Lock,
  WifiOff,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  DAILY_LOGIN_REWARDS,
  DAILY_TASKS,
  DISCOVERY_ZONES,
  GARAGE_THEMES,
  MISSIONS,
  STORY_CHAPTERS,
  xpForNextLevel,
} from '../game/config';
import { useEffect } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  formatGoogleAuthError,
  signInWithGoogleForSupport,
  signOutSupportAuth,
  subscribeSupportAuth,
} from '../firebase';
import { getTodayKey, getYesterdayKey } from '../game/storage';
import { OfflineMonetizationAdapter, OfflineMultiplayerStub } from '../game/storeAdapter';
import { GarageTheme, SaveData } from '../game/types';

interface ProgressionModalProps {
  saveData: SaveData;
  initialTab?: TabKey;
  onClose: () => void;
  onClaimDailyReward: () => void;
  onClaimDailyTask: (taskId: string) => void;
  onClaimWeeklyGoal: () => void;
  onUpdatePlayerName: (name: string) => void;
  onSelectOrBuyGarageTheme: (themeId: GarageTheme, price: number) => boolean;
}

type TabKey = 'daily' | 'story' | 'profile' | 'themes';

export const ProgressionModal: React.FC<ProgressionModalProps> = ({
  saveData,
  initialTab = 'daily',
  onClose,
  onClaimDailyReward,
  onClaimDailyTask,
  onClaimWeeklyGoal,
  onUpdatePlayerName,
  onSelectOrBuyGarageTheme,
}) => {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [nameDraft, setNameDraft] = useState(saveData.playerName);
  const [msg, setMsg] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeSupportAuth((u) => setGoogleUser(u));
    return unsub;
  }, []);

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setMsg(null);
    try {
      await signInWithGoogleForSupport();
      setMsg('Google hesabın bağlandı.');
    } catch (err) {
      const info = formatGoogleAuthError(err);
      setMsg(info.message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    setAuthBusy(true);
    try {
      await signOutSupportAuth();
      setMsg('Google hesabından çıkış yapıldı.');
    } finally {
      setAuthBusy(false);
    }
  };

  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const canClaimDaily = saveData.dailyReward.lastClaimDate !== today;
  const activeStreak =
    saveData.dailyReward.lastClaimDate === today || saveData.dailyReward.lastClaimDate === yesterday
      ? saveData.dailyReward.streak
      : 0;
  const nextDayIndex =
    saveData.dailyReward.lastClaimDate === yesterday
      ? (Math.max(0, saveData.dailyReward.streak) % 7) + 1
      : 1;
  const nextDailyReward = DAILY_LOGIN_REWARDS[nextDayIndex - 1] ?? DAILY_LOGIN_REWARDS[0];
  const dailyBonusMoney = nextDailyReward.money;
  const nextXp = xpForNextLevel(saveData.level);
  const xpPct = Math.min(100, Math.round((saveData.xp / Math.max(1, nextXp)) * 100));

  const catalog = OfflineMonetizationAdapter.getCatalog();
  const multiStub = OfflineMultiplayerStub.getStatusText();
  const raceEntries = Object.entries(saveData.bestRaceTimesSec);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-white/12 bg-slate-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-2xl font-bold tracking-wide text-white truncate">
              PROFİL · ÖDÜLLER · KEŞİF
            </h2>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono-num text-sm font-bold text-amber-400 shrink-0">
              Sv.{saveData.level}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-white/10 px-5 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`rounded-xl px-3.5 py-2 font-semibold whitespace-nowrap ${
              tab === 'daily'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Günlük & Haftalık
          </button>
          <button
            type="button"
            onClick={() => setTab('story')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold whitespace-nowrap ${
              tab === 'story'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Hikâye
          </button>
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`rounded-xl px-3.5 py-2 font-semibold whitespace-nowrap ${
              tab === 'profile'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Profil & Başarımlar
          </button>
          <button
            type="button"
            onClick={() => setTab('themes')}
            className={`rounded-xl px-3.5 py-2 font-semibold whitespace-nowrap ${
              tab === 'themes'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Garaj Temaları & Altyapı
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-xs">
          {msg && (
            <div className="rounded-xl border border-amber-400/40 bg-slate-900 px-3.5 py-2 text-amber-300">
              {msg}
            </div>
          )}

          {tab === 'story' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-500/30 bg-slate-900/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-white">Kara Cemil — Mahalle Hikâyesi</div>
                  <span className="font-mono-num text-[11px] font-bold text-amber-300">
                    {STORY_CHAPTERS.filter((c) => saveData.completedChainMissionIds.includes(c.missionId)).length}/{STORY_CHAPTERS.length} Bölüm
                  </span>
                </div>
                <p className="mt-1 text-slate-400">
                  Mahalle görev zincirini (01–16) tamamladıkça yeni bölümler ve hikâye replikleri açılır.
                </p>
              </div>
              {STORY_CHAPTERS.map((ch) => {
                const done = saveData.completedChainMissionIds.includes(ch.missionId);
                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      done
                        ? 'border-emerald-500/40 bg-emerald-950/20'
                        : 'border-white/10 bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-300">
                          Bölüm {ch.chapterNum}
                        </span>
                        <span className="text-sm font-bold text-white">{ch.title}</span>
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          done ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {done ? 'Tamamlandı' : ch.rewardBadge}
                      </span>
                    </div>
                    <p className="mt-2 text-slate-300 leading-relaxed">{ch.summary}</p>
                    <div className="mt-2.5 border-l-2 border-amber-400/70 pl-3 italic text-amber-200/90">
                      {ch.quote}
                      <span className="ml-2 not-italic font-semibold text-slate-400">— {ch.speaker}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'daily' && (
            <>
              {/* Daily Login Reward */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-slate-900/70 p-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Gift className="h-4 w-4 text-amber-400" />
                    <span>Günlük Giriş Ödülü</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono-num text-xs text-amber-300">
                      Seri: {activeStreak}/7 gün
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    7 gün boyunca aralıksız gir, artan ödülleri kap. Bir gün ara verirsen seri 1. günden baştan başlar.
                  </p>
                </div>

                {canClaimDaily ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClaimDailyReward();
                      setMsg(
                        `${nextDayIndex}. gün ödülü alındı (+${dailyBonusMoney.toLocaleString('tr-TR')} ₺, +${nextDailyReward.xp} XP)!`
                      );
                    }}
                    className="min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 font-bold text-slate-950 whitespace-nowrap"
                  >
                    Ödülü Al (+{dailyBonusMoney.toLocaleString('tr-TR')} ₺)
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 whitespace-nowrap">
                    <Check className="h-4 w-4" /> Bugün Alındı
                  </span>
                )}
              </div>

              {/* Daily Tasks */}
              <div className="space-y-2.5">
                <h3 className="font-semibold text-slate-200">Günlük Görevler</h3>
                {DAILY_TASKS.map((task) => {
                  const raw = saveData.dailyTasks.progress[task.id] ?? 0;
                  const val = Math.min(task.target, Math.floor(raw));
                  const claimed = saveData.dailyTasks.claimedIds.includes(task.id);
                  const ready = val >= task.target && !claimed;
                  const pct = Math.min(100, Math.round((val / task.target) * 100));

                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-white/10 bg-slate-900/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{task.title}</span>
                        <span className="font-mono-num text-emerald-400 shrink-0">
                          +{task.rewardMoney} ₺ · +{task.rewardXp} XP
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-slate-300 shrink-0">
                          {val} / {task.target} {task.unit}
                        </span>
                        {claimed ? (
                          <span className="text-emerald-400 font-semibold shrink-0">Alındı</span>
                        ) : ready ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClaimDailyTask(task.id);
                              setMsg(`${task.title} ödülü alındı!`);
                            }}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 font-bold text-white shrink-0"
                          >
                            Ödülü Al
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Weekly Goal */}
              <div className="rounded-xl border border-teal-500/25 bg-slate-900/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white text-sm">Haftalık Mahalle Hedefi</div>
                    <p className="text-slate-400 mt-0.5">
                      Hafta boyunca toplam {saveData.weeklyGoal.targetCount} görev tamamla.
                    </p>
                  </div>
                  <span className="font-mono-num font-bold text-emerald-400">
                    +1.500 ₺ · +250 XP
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-teal-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (saveData.weeklyGoal.completedCount /
                              Math.max(1, saveData.weeklyGoal.targetCount)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-slate-200">
                    {saveData.weeklyGoal.completedCount} / {saveData.weeklyGoal.targetCount}
                  </span>
                  {saveData.weeklyGoal.claimed ? (
                    <span className="font-semibold text-emerald-400">Alındı</span>
                  ) : saveData.weeklyGoal.completedCount >= saveData.weeklyGoal.targetCount ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClaimWeeklyGoal();
                        setMsg('Haftalık büyük ödül alındı (+1.500 ₺, +250 XP)!');
                      }}
                      className="rounded-lg bg-teal-600 hover:bg-teal-500 px-3 py-1.5 font-bold text-white"
                    >
                      Ödülü Al
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          )}

          {tab === 'profile' && (
            <>
              {/* Player Identity & XP */}
              <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-sky-400" />
                    <input
                      type="text"
                      maxLength={20}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white"
                      aria-label="Oyuncu Adı"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = nameDraft.trim() || 'Mahalle Sürücüsü';
                        onUpdatePlayerName(clean);
                        setMsg('Oyuncu adı güncellendi.');
                      }}
                      className="rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 font-semibold text-slate-200"
                    >
                      Kaydet
                    </button>
                  </div>
                  <div className="font-mono-num text-slate-300">
                    Seviye {saveData.level} · {saveData.xp} / {nextXp} XP
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-amber-500" style={{ width: `${xpPct}%` }} />
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">Toplam Mesafe</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {saveData.totalDistanceKm.toFixed(2)} km
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">Tamamlanan Görev</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {saveData.totalMissionsCompleted}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">En Yüksek Hız</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-amber-400">
                    {saveData.stats.maxSpeedReachedKmh} km/s
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">Kurye Teslimatı</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {saveData.stats.totalDeliveries}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">Yarış & Tamir</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {saveData.stats.totalRacesWon} / {saveData.stats.totalRepairsDone}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="text-slate-400">Tek Teker Süresi</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {Math.round(saveData.stats.totalWheelieSeconds)} sn
                  </div>
                </div>
              </div>

              {/* Personal Records */}
              <div className="rounded-xl border border-amber-500/25 bg-slate-900/60 p-3.5 space-y-2">
                <h3 className="font-semibold text-amber-300">Rekorlarım &amp; Akrobasi</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">En İyi Tek Teker</div>
                    <div className="font-mono-num font-bold text-white">
                      {(saveData.stats.bestWheelieSec ?? 0).toFixed(1)} sn
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">En İyi Stoppie</div>
                    <div className="font-mono-num font-bold text-white">
                      {(saveData.stats.bestStoppieSec ?? 0).toFixed(1)} sn
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">En Uzun Uçuş</div>
                    <div className="font-mono-num font-bold text-white">
                      {(saveData.stats.bestJumpSec ?? 0).toFixed(2)} sn
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">Yakın Geçiş</div>
                    <div className="font-mono-num font-bold text-sky-300">
                      {saveData.stats.nearMissCount ?? 0} kez
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">Kazanılan Bonus</div>
                    <div className="font-mono-num font-bold text-emerald-300">
                      {(saveData.stats.totalBonusMoneyEarned ?? 0).toLocaleString('tr-TR')} ₺
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="text-slate-400">Radar Kaydı</div>
                    <div className="font-mono-num font-bold text-amber-300">
                      {Object.keys(saveData.stats.speedTrapRecords ?? {}).length} nokta
                    </div>
                  </div>
                </div>
              </div>

              {/* Real Google Account (with honest note about native Play Games) */}
              <div className="rounded-xl border border-sky-500/25 bg-slate-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-white">
                    {googleUser ? `Google Bağlı: ${googleUser.displayName || googleUser.email}` : 'Google Hesabı ile Giriş'}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {googleUser
                      ? `${googleUser.email ?? 'Doğrulanmış hesap'} · İlerlemen bu cihazda otomatik saklanır.`
                      : 'Web sürümünde gerçek Google girişi aktiftir. Yerel Google Play Games Services ise yalnızca Android APK ve Play Console kurulumunda çalışır.'}
                  </p>
                </div>
                {googleUser ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleLogout()}
                    className="rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 shrink-0"
                  >
                    Çıkış Yap
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleLogin()}
                    className="rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-bold text-slate-950 shrink-0"
                  >
                    {authBusy ? 'Bağlanıyor...' : 'Google ile Bağlan'}
                  </button>
                )}
              </div>

              {/* Discovery Zones */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Compass className="h-4 w-4 text-teal-400" />
                  Keşfedilen Bölgeler ({saveData.discoveredZoneIds.length}/{DISCOVERY_ZONES.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DISCOVERY_ZONES.map((z) => {
                    const found = saveData.discoveredZoneIds.includes(z.id);
                    return (
                      <div
                        key={z.id}
                        className={`rounded-xl border p-3 ${
                          found
                            ? 'border-teal-500/35 bg-slate-900/70'
                            : 'border-white/10 bg-slate-900/30 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{z.name}</span>
                          <span className="font-mono-num text-[11px] text-teal-400">
                            {found ? 'Keşfedildi' : `+${z.rewardMoney} ₺`}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{z.description}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Race Best Times */}
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-200">Yarış & Süre Rekorları</h3>
                {raceEntries.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-slate-900/40 p-3 text-slate-400">
                    Henüz yarış veya zamana karşı rekoru kaydedilmedi.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {raceEntries.map(([missionId, sec]) => {
                      const mTitle =
                        MISSIONS.find((m) => m.id === missionId)?.title ?? missionId;
                      return (
                        <div
                          key={missionId}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2.5"
                        >
                          <span className="text-slate-200 truncate">{mTitle}</span>
                          <span className="font-mono-num font-bold text-amber-400 shrink-0">
                            {sec.toFixed(1)} sn
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Achievements */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  Başarımlar ({saveData.unlockedAchievementIds.length}/{ACHIEVEMENTS.length})
                </h3>
                <div className="space-y-2">
                  {ACHIEVEMENTS.map((a) => {
                    const unlocked = saveData.unlockedAchievementIds.includes(a.id);
                    return (
                      <div
                        key={a.id}
                        className={`flex items-center justify-between rounded-xl border p-3 ${
                          unlocked
                            ? 'border-amber-500/35 bg-slate-900/75'
                            : 'border-white/10 bg-slate-900/40 opacity-75'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-white">{a.title}</div>
                          <div className="text-[11px] text-slate-400">{a.description}</div>
                        </div>
                        <span className="font-mono-num font-semibold text-emerald-400 shrink-0">
                          {unlocked ? 'Açıldı' : `+${a.rewardMoney} ₺`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'themes' && (
            <>
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  Garaj Önizleme Aydınlatma Temaları
                </h3>
                {GARAGE_THEMES.map((theme) => {
                  const owned = saveData.ownedGarageThemes.includes(theme.id);
                  const active = saveData.garageTheme === theme.id;
                  const effectivePrice = saveData.founderMode ? 0 : theme.price;
                  return (
                    <div
                      key={theme.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        active
                          ? 'border-amber-400 bg-slate-900'
                          : 'border-white/10 bg-slate-900/50'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-white">{theme.name}</div>
                        <div className="text-[11px] text-slate-400">{theme.desc}</div>
                      </div>
                      {active ? (
                        <span className="font-semibold text-amber-400 shrink-0">Aktif Tema</span>
                      ) : owned ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectOrBuyGarageTheme(theme.id, 0);
                            setMsg(`${theme.name} aktif edildi.`);
                          }}
                          className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 font-bold text-white shrink-0"
                        >
                          Seç
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!saveData.founderMode && saveData.money < effectivePrice}
                          onClick={() => {
                            const ok = onSelectOrBuyGarageTheme(theme.id, effectivePrice);
                            setMsg(ok ? `${theme.name} satın alındı!` : 'Yetersiz bakiye!');
                          }}
                          className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-3.5 py-2 font-bold text-slate-950 shrink-0"
                        >
                          {effectivePrice === 0 ? 'Ücretsiz Al (Kurucu)' : `Satın Al (${effectivePrice} ₺)`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Honest Offline Store / Multiplayer Stub */}
              <div className="rounded-xl border border-white/10 bg-slate-900/40 p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-semibold text-slate-200">
                  <WifiOff className="h-4 w-4 text-slate-400" />
                  <span>Gelecek Mağaza & Çok Oyunculu Altyapısı (Çevrimdışı)</span>
                </div>
                <p className="text-[11px] text-slate-400">{multiStub}</p>
                <div className="space-y-1.5">
                  {catalog.map((item) => (
                    <div
                      key={item.sku}
                      className="flex items-center justify-between rounded-lg border border-white/8 bg-slate-950/70 px-3 py-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-slate-200">{item.title}</span>
                        <span className="ml-2 text-slate-500">· {item.description}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                        <Lock className="h-3 w-3" /> {item.priceDisplay}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
