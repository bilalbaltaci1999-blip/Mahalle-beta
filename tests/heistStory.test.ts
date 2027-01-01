// @ts-expect-error Bun provides this test-only module at runtime; it is not part of the browser app.
import { describe, expect, test } from 'bun:test';
import { carrySpeed, findFreeSpot, HEIST_JOBS, isJobHour, isPickHit, LOOT_PER_RUN, needlePos, nextJob, rollLoot, suspicionStep } from '../src/game/heistStory';

describe('heist story rules', () => {
  test('jobs are only given late at night', () => {
    expect(isJobHour(23.5 / 24)).toBe(true);
    expect(isJobHour(2 / 24)).toBe(true);
    expect(isJobHour(21 / 24)).toBe(false);
  });
  test('chapters rotate', () => {
    expect(nextJob(0).id).toBe(HEIST_JOBS[0].id);
    expect(nextJob(4).id).toBe(HEIST_JOBS[1].id);
  });
  test('lockpick needle stays in range and can be hit', () => {
    for (let t = 0; t < 5; t += 0.07) expect(needlePos(t, 3) >= 0 && needlePos(t, 3) <= 1).toBe(true);
    expect(isPickHit(0.5)).toBe(true);
    expect(isPickHit(0.9)).toBe(false);
  });
  test('loot is a varied set of distinct items within price range', () => {
    let seed = 0.13;
    const items = rollLoot(() => (seed = (seed * 9.7) % 1));
    expect(items.length).toBe(LOOT_PER_RUN);
    expect(new Set(items.map((i) => i.id)).size).toBe(LOOT_PER_RUN);
    for (const i of items) expect(i.value >= i.min && i.value <= i.max).toBe(true);
  });
  test('weight slows and running wakes the owner', () => {
    expect(carrySpeed(16) < carrySpeed(1)).toBe(true);
    expect(carrySpeed(100)).toBe(0.45);
    expect(suspicionStep(0, 6, true, 2)).toBe(1);
    expect(suspicionStep(0.5, 6, false, 1) < 0.5).toBe(true);
  });
  test('free lot search avoids buildings and roads', () => {
    const wall = { minX: -5, maxX: 5, minZ: -5, maxZ: 5, maxY: 3 };
    const spot = findFreeSpot([wall], { x: 0, z: 0 }, 4, 4, (x) => x > 0)!;
    expect(spot.x + 4 <= 0).toBe(true);
    expect(spot.x + 4 <= -5 || spot.x - 4 >= 5 || spot.z + 4 <= -5 || spot.z - 4 >= 5).toBe(true);
  });
});
