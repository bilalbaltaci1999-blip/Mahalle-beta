// @ts-expect-error Bun provides this test-only module at runtime; it is not part of the browser app.
import { describe, expect, test } from 'bun:test';
import { findNearestSafeRoadPos, resolveCircleAABB } from '../src/game/physics';
import type { AABB } from '../src/game/types';

const wall: AABB = {
  minX: 1,
  maxX: 2,
  minZ: -1,
  maxZ: 1,
  minY: 0,
  maxY: 3,
};

describe('world collision safety', () => {
  test('pushes a character away from a wall without non-finite coordinates', () => {
    const result = resolveCircleAABB(0.8, 0, 0.42, [wall], 0);
    expect(result.hit).toBe(true);
    expect(result.x).toBeLessThan(0.8);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
  });

  test('ignores disabled colliders', () => {
    const result = resolveCircleAABB(1.5, 0, 0.42, [{ ...wall, disabled: true }], 0);
    expect(result.hit).toBe(false);
    expect(result.x).toBe(1.5);
    expect(result.z).toBe(0);
  });

  test('respects vertical clearance for elevated colliders', () => {
    const result = resolveCircleAABB(1.5, 0, 0.42, [wall], 3.2);
    expect(result.hit).toBe(false);
  });

  test('keeps player coordinates inside playable world bounds', () => {
    const result = resolveCircleAABB(10000, 10000, 0.42, []);
    expect(result.hit).toBe(true);
    expect(result.x).toBeLessThan(10000);
    expect(result.z).toBeLessThanOrEqual(186);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
  });

  test('finds a finite safe-road recovery position from invalid coordinates', () => {
    const result = findNearestSafeRoadPos(Number.NaN, Number.POSITIVE_INFINITY, []);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.y)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(Number.isFinite(result.rotY)).toBe(true);
  });
});
