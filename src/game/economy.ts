/** Ekonomi kuralları: three/React bağımlılığı olmadan test edilebilir saf fonksiyonlar. */

export const ACTIVITY_COOLDOWN_SEC = { fish: 15, penalty: 20 } as const;
export const MAX_INCOME_CYCLES = 12;

export function pendingIncome(perCycle: number, lastCollectAt: number | undefined, now: number, cycleSec: number): number {
  const elapsedSec = Math.max(0, now - (lastCollectAt ?? now)) / 1000;
  return Math.floor(perCycle * Math.min(MAX_INCOME_CYCLES, elapsedSec / cycleSec));
}

export function cooldownLeftSec(lastAt: number | undefined, cooldownSec: number, now: number): number {
  return Math.max(0, Math.ceil(cooldownSec - (now - (lastAt ?? 0)) / 1000));
}

export function activityMultiplier(
  kind: 'fish' | 'penalty' | 'blackjack',
  money: number,
  careerMult: number,
  fishBonusPct: number
): number {
  // 21 ödemesi yatırılan bahsi de içerir; çarpan uygulanırsa beraberlik bile kâr ettirir.
  if (money <= 0 || kind === 'blackjack') return 1;
  return careerMult * (kind === 'fish' ? 1 + fishBonusPct / 100 : 1);
}
