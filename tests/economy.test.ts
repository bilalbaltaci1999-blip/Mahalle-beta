// @ts-expect-error Bun provides this test-only module at runtime; it is not part of the browser app.
import { describe, expect, test } from 'bun:test';
import { activityMultiplier, cooldownLeftSec, pendingIncome } from '../src/game/economy';

describe('economy rules', () => {
  test('income is capped and never negative', () => {
    expect(pendingIncome(100, 0, 240_000, 120)).toBe(200);
    expect(pendingIncome(100, 0, 99_000_000, 120)).toBe(1200);
    expect(pendingIncome(100, 500_000, 0, 120)).toBe(0);
    expect(pendingIncome(100, undefined, 240_000, 120)).toBe(0);
  });

  test('activity cooldown counts down', () => {
    expect(cooldownLeftSec(undefined, 20, 1_000_000)).toBe(0);
    expect(cooldownLeftSec(1_000_000, 20, 1_005_000)).toBe(15);
    expect(cooldownLeftSec(1_000_000, 20, 1_020_000)).toBe(0);
  });

  test('blackjack stake refund is not multiplied', () => {
    expect(activityMultiplier('blackjack', 300, 1.5, 0)).toBe(1);
    expect(activityMultiplier('penalty', 140, 1.5, 0)).toBe(1.5);
    expect(activityMultiplier('fish', -10, 1.5, 20)).toBe(1);
  });
});
