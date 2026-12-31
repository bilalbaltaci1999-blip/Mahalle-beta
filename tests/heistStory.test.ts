// @ts-expect-error Bun provides this test-only module at runtime; it is not part of the browser app.
import { describe, expect, test } from 'bun:test';
import { findFreeSpot, HEIST_JOBS, isJobHour, isPickHit, needlePos, nextJob } from '../src/game/heistStory';

describe('heist story rules', () => {
  test('jobs are only given at night', () => {
    expect(isJobHour(21 / 24)).toBe(true);
    expect(isJobHour(2 / 24)).toBe(true);
    expect(isJobHour(12 / 24)).toBe(false);
  });
  test('chapters rotate', () => {
    expect(nextJob(0).id).toBe(HEIST_JOBS[0].id);
    expect(nextJob(4).id).toBe(HEIST_JOBS[1].id);
  });
  test('lockpick needle stays in range and can be hit', () => {
    for (let t = 0; t < 5; t += 0.07) {
      expect(needlePos(t, 3) >= 0 && needlePos(t, 3) <= 1).toBe(true);
    }
    expect(isPickHit(0.5)).toBe(true);
    expect(isPickHit(0.9)).toBe(false);
  });
  test('free lot search avoids buildings and roads', () => {
    const wall = { minX: -5, maxX: 5, minZ: -5, maxZ: 5, maxY: 3 };
    const spot = findFreeSpot([wall], { x: 0, z: 0 }, 4, 4, (x) => x > 0)!;
    expect(spot.x + 4 <= 0).toBe(true);
    expect(spot.x + 4 <= -5 || spot.x - 4 >= 5 || spot.z + 4 <= -5 || spot.z - 4 >= 5).toBe(true);
  });
});
