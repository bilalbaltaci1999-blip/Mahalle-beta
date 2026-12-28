// @ts-expect-error Bun provides this test-only module at runtime; it is not part of the browser app.
import { afterEach, describe, expect, test } from 'bun:test';
import { SAVE_STORAGE_KEY } from '../src/game/config';
import { createInitialSaveData, loadSaveData, validateSaveData, writeSaveData } from '../src/game/storage';

class MemoryStorage {
  private values = new Map<string, string>();
  failWrites = false;
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('Storage quota exceeded');
    this.values.set(key, String(value));
  }
  removeItem(key: string): void { this.values.delete(key); }
  clear(): void { this.values.clear(); }
}

const storage = new MemoryStorage();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function installStorage() {
  storage.clear();
  storage.failWrites = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
}

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('local save safety', () => {
  test('round-trips player progress and important assets', () => {
    installStorage();
    const save = createInitialSaveData();
    save.money = 8450;
    save.bankBalance = 12500;
    save.ownedHouseIds = ['house_modern_01'];
    save.totalMissionsCompleted = 7;

    expect(writeSaveData(save)).toBe(true);
    const loaded = loadSaveData();
    expect(loaded.recoveredFromCorrupt).toBe(false);
    expect(loaded.data.money).toBe(8450);
    expect(loaded.data.bankBalance).toBe(12500);
    expect(loaded.data.totalMissionsCompleted).toBe(7);
  });

  test('recovers the last good backup when the primary save is malformed', () => {
    installStorage();
    const save = createInitialSaveData();
    save.money = 4321;
    expect(writeSaveData(save)).toBe(true);
    storage.setItem(SAVE_STORAGE_KEY, '{broken-json');

    const loaded = loadSaveData();
    expect(loaded.recoveredFromCorrupt).toBe(true);
    expect(loaded.data.money).toBe(4321);
  });

  test('sanitizes invalid input without throwing', () => {
    const clean = validateSaveData(null);
    expect(clean.money).toBeGreaterThanOrEqual(0);
    expect(clean.level).toBeGreaterThanOrEqual(1);
    expect(clean.ownedBikeIds.length).toBeGreaterThan(0);
    expect(validateSaveData([]).ownedBikeIds.length).toBeGreaterThan(0);
  });

  test('reports failure when the primary storage write fails', () => {
    installStorage();
    storage.failWrites = true;
    expect(writeSaveData(createInitialSaveData())).toBe(false);
  });
});
