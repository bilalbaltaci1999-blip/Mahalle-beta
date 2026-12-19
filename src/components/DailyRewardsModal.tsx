import React from 'react';
import { CalendarDays, Check, Crown, Gift, Sparkles, X } from 'lucide-react';
import { DAILY_LOGIN_REWARDS } from '../game/config';
import { getTodayKey, getYesterdayKey } from '../game/storage';
import { SaveData } from '../game/types';

interface DailyRewardsModalProps {
  saveData: SaveData;
  onClaim: () => void;
  onClose: () => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  saveData,
  onClaim,
  onClose,
}) => {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const { lastClaimDate, streak } = saveData.dailyReward;

  const claimedToday = lastClaimDate === today;
  const continuedFromYesterday = lastClaimDate === yesterday;
  const streakReset = lastClaimDate !== null && !claimedToday && !continuedFromYesterday;

  // Cycle cleanly across Days 1..7
  const activeDay = claimedToday
    ? ((Math.max(1, streak) - 1) % 7) + 1
    : continuedFromYesterday
      ? (Math.max(0, streak) % 7) + 1
      : 1;

  const completedCount = claimedToday
    ? activeDay
    : continuedFromYesterday
      ? Math.max(0, streak) % 7
      : 0;

  const todayReward = DAILY_LOGIN_REWARDS[activeDay - 1] ?? DAILY_LOGIN_REWARDS[0];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 sm:p-5 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-slate-950 to-slate-950 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Gift className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                  GÜNLÜK GİRİŞ ÖDÜLLERİ
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  <CalendarDays className="h-3 w-3" />
                  7 Günlük Seri
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Her gün mahalleye giriş yap, artan ödülleri topla. Bir gün ara verirsen seri 1. günden baştan başlar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {streakReset && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-200">
              Dün giriş yapmadığın için serin sıfırlandı ve 1. günden yeniden başladı.
            </div>
          )}

          {/* 7-Day Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {DAILY_LOGIN_REWARDS.map((item) => {
              const isGrand = item.day === 7;
              const isClaimed = item.day <= completedCount;
              const isCurrent = !claimedToday && item.day === activeDay;
              const isTodayDone = claimedToday && item.day === activeDay;

              return (
                <div
                  key={item.day}
                  className={`relative flex flex-col justify-between rounded-xl border p-3 transition-all ${
                    isGrand ? 'col-span-2 sm:col-span-2' : ''
                  } ${
                    isCurrent
                      ? 'border-amber-400 bg-gradient-to-b from-amber-500/20 to-slate-900 ring-2 ring-amber-400/40 shadow-lg shadow-amber-500/10'
                      : isClaimed || isTodayDone
                        ? 'border-emerald-500/40 bg-emerald-950/25'
                        : isGrand
                          ? 'border-amber-400/35 bg-gradient-to-r from-slate-900 to-amber-950/30'
                          : 'border-white/10 bg-slate-900/65 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-extrabold tracking-wide ${
                        isCurrent
                          ? 'text-amber-300'
                          : isClaimed
                            ? 'text-emerald-300'
                            : isGrand
                              ? 'text-amber-200'
                              : 'text-slate-400'
                      }`}
                    >
                      {item.day}. GÜN
                    </span>
                    {isClaimed ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : isGrand ? (
                      <Crown className="h-4 w-4 text-amber-300" />
                    ) : isCurrent ? (
                      <Sparkles className="h-4 w-4 text-amber-300 animate-pulse" />
                    ) : null}
                  </div>

                  <div className="mt-2">
                    <div
                      className={`font-mono-num font-extrabold leading-tight ${
                        isGrand ? 'text-xl text-amber-300' : 'text-base text-white'
                      }`}
                    >
                      +{item.money.toLocaleString('tr-TR')} ₺
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px]">
                      <span className="text-sky-300 font-semibold">+{item.xp} XP</span>
                      <span className="text-slate-400 truncate">{item.label}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/10 pt-3.5">
            <div className="text-xs text-slate-400">
              {claimedToday ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <Check className="h-4 w-4" />
                  Bugünün ödülü ({activeDay}. gün) alındı. Yarın devam et!
                </span>
              ) : (
                <span>
                  Bugünkü ödülün:{' '}
                  <strong className="text-amber-300">
                    {todayReward.day}. Gün · +{todayReward.money.toLocaleString('tr-TR')} ₺ · +{todayReward.xp} XP
                  </strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!claimedToday ? (
                <button
                  type="button"
                  onClick={onClaim}
                  className="flex-1 sm:flex-initial min-h-[44px] rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 py-2 font-display text-lg font-extrabold tracking-wide text-slate-950 shadow-lg hover:brightness-105 active:scale-[0.98]"
                >
                  ÖDÜLÜ AL
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-initial min-h-[42px] rounded-xl border border-white/15 bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Devam Et
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
