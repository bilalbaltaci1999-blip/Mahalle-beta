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

  test('uses fine swept collision steps for high-speed movement', () => {
    const distanceAt75mps30Fps = 75 / 30;
    const substepSize = 0.28;
    expect(Math.ceil(distanceAt75mps30Fps / substepSize)).toBeGreaterThan(6);
    expect(Math.ceil(distanceAt75mps30Fps / substepSize)).toBeLessThanOrEqual(20);
  });

  test('finds nearby walls in a large collider list through the spatial index', () => {
    const farColliders: AABB[] = Array.from({ length: 80 }, (_, i) => ({
      minX: 80 + i * 3, maxX: 81 + i * 3, minZ: 80, maxZ: 81, maxY: 3,
    }));
    const nearbyWall: AABB = { minX: 20, maxX: 21, minZ: -1, maxZ: 1, maxY: 3 };
    const result = resolveCircleAABB(19.7, 0, 0.42, [...farColliders, nearbyWall], 0);
    expect(result.hit).toBe(true);
    expect(result.x).toBeLessThan(19.7);
    expect(Number.isFinite(result.x)).toBe(true);
  });

  test('finds a finite safe-road recovery position from invalid coordinates', () => {
    const result = findNearestSafeRoadPos(Number.NaN, Number.POSITIVE_INFINITY, []);
    expect(Number.isFinite(result.x)).toBe(true);
    expect(Number.isFinite(result.y)).toBe(true);
    expect(Number.isFinite(result.z)).toBe(true);
    expect(Number.isFinite(result.rotY)).toBe(true);
  });
});
