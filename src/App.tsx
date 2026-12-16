import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Wrench,
  Briefcase,
  Shirt,
  Home,
  Settings,
  Volume2,
  VolumeX,
  Award,
} from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { MobileControls } from './components/MobileControls';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { ProgressionModal } from './components/ProgressionModal';
import { ClothesModal, HousesModal, MissionsModal, SettingsModal } from './components/ShopModals';
import { DAILY_TASKS, HOUSES, MOTORCYCLES, xpForNextLevel } from './game/config';
import { GameEngine } from './game/GameEngine';
import {
  applyXpGain,
  getTodayKey,
  getYesterdayKey,
  loadSaveData,
  resetSaveData,
  writeSaveData,
} from './game/storage';
import {
  BikeMods,
  ClothingConfig,
  GameScreen,
  GameSettings,
  GarageTheme,
  HouseDecor,
  HudSnapshot,
  SaveData,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0,
  gear: 1,
  onBike: true,
  nearBike: false,
  fuel: 100,
  bikeHealth: 100,
  headlightOn: true,
  wheelieAngleDeg: 0,
  isDrifting: false,
  wantedStars: 0,
  wantedCooldownPct: 0,
  money: 1500,
  level: 1,
  xp: 0,
  nextLevelXp: 180,
  cameraMode: 'third',
  timeLabel: '09:00',
  weatherLabel: 'Açık',
  interaction: null,
  activeMission: null,
  dynamicEvent: null,
  notification: null,
  playerPos: { x: 0, z: 0, rotY: 0 },
  bikePos: { x: -2.6, z: -14 },
  discoveredZoneIds: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [initialLoad] = useState(() => loadSaveData());
  const [saveData, setSaveData] = useState<SaveData>(initialLoad.data);
  const saveDataRef = useRef<SaveData>(initialLoad.data);
  const [screen, setScreen] = useState<GameScreen>('title');
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    money: initialLoad.data.money,
    level: initialLoad.data.level,
    xp: initialLoad.data.xp,
    nextLevelXp: xpForNextLevel(initialLoad.data.level),
    discoveredZoneIds: initialLoad.data.discoveredZoneIds,
  }));
  const [recoveryNotice] = useState<boolean>(initialLoad.recoveredFromCorrupt);
  const [engineError, setEngineError] = useState<string | null>(null);

  const applySaveFromEngine = (nextSave: SaveData) => {
    saveDataRef.current = nextSave;
    setSaveData(nextSave);
  };

  // Mount Three.js GameEngine once in isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(container, initialLoad.data, {
        onHudUpdate: (snap) => setHud(snap),
        onScreenRequest: (nextScreen) => setScreen(nextScreen),
        onSaveChange: applySaveFromEngine,
      });
      engineRef.current = engine;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '3D grafik motoru başlatılamadı.';
      setEngineError(msg);
      console.error('[MAHALLE KRALİ] Grafik motoru başlatma hatası:', err);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, [initialLoad.data]);

  // Sync screen changes to GameEngine
  useEffect(() => {
    engineRef.current?.setScreen(screen);
  }, [screen]);

  // Enter / Space starts game from Title Screen
  useEffect(() => {
    if (screen !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.audio.unlock();
        engineRef.current?.audio.playStarter();
        setScreen('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const getLatestSave = (): SaveData => engineRef.current?.getSaveData() ?? saveDataRef.current;

  const commitSave = (updater: (latest: SaveData) => SaveData) => {
    const latest = getLatestSave();
    const next = updater(latest);
    saveDataRef.current = next;
    setSaveData(next);
    writeSaveData(next);
    engineRef.current?.setSaveData(next);
  };

  const handleStartGame = () => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playStarter();
    setScreen('playing');
  };

  const handleSelectBike = (bikeId: string) => {
    const latest = getLatestSave();
    if (!latest.ownedBikeIds.includes(bikeId)) return;
    commitSave((s) => ({ ...s, activeBikeId: bikeId }));
  };

  const handleBuyBike = (bikeId: string, price: number): boolean => {
    const latest = getLatestSave();
    if (latest.money < price || latest.ownedBikeIds.includes(bikeId)) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - price,
      ownedBikeIds: [...s.ownedBikeIds, bikeId],
      activeBikeId: bikeId,
    }));
    return true;
  };

  const handleApplyMods = (bikeId: string, newMods: BikeMods, cost: number): boolean => {
    const latest = getLatestSave();
    if (latest.money < cost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - cost,
      bikeModsById: { ...s.bikeModsById, [bikeId]: newMods },
    }));
    return true;
  };

  const handleSaveClothing = (
    cfg: ClothingConfig,
    cost: number,
    unlockedIds?: string[]
  ): boolean => {
    const latest = getLatestSave();
    if (latest.money < cost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const mergedOwned = [...s.ownedClothingIds];
      if (Array.isArray(unlockedIds)) {
        for (const id of unlockedIds) {
          if (id && !mergedOwned.includes(id)) mergedOwned.push(id);
        }
      }
      return {
        ...s,
        money: s.money - cost,
        clothing: cfg,
        ownedClothingIds: mergedOwned,
      };
    });
    return true;
  };

  const handleBuyHouse = (houseId: string, price: number): boolean => {
    const latest = getLatestSave();
    const house = HOUSES.find((h) => h.id === houseId);
    if (!house || latest.level < house.requiredLevel) return false;
    if (latest.money < price || latest.ownedHouseIds.includes(houseId)) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - price,
      ownedHouseIds: [...s.ownedHouseIds, houseId],
      activeHouseId: houseId,
    }));
    return true;
  };

  const handleGoToHouse = (houseId: string) => {
    const house = HOUSES.find((h) => h.id === houseId);
    if (!house) return;
    commitSave((s) => ({ ...s, activeHouseId: houseId }));
    engineRef.current?.teleportToHouse(house.spawnPos);
    setScreen('playing');
  };

  const handleUpdateHouseDecor = (
    houseId: string,
    decor: HouseDecor,
    cost: number
  ): boolean => {
    const latest = getLatestSave();
    if (latest.money < cost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - cost,
      houseDecorById: {
        ...s.houseDecorById,
        [houseId]: decor,
      },
    }));
    return true;
  };

  const handleClaimDailyReward = () => {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const latest = getLatestSave();
    if (latest.dailyReward.lastClaimDate === today) return;
    const nextStreak = latest.dailyReward.lastClaimDate === yesterday ? latest.dailyReward.streak + 1 : 1;
    const bonusMoney = 350 + (nextStreak - 1) * 100;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const { next } = applyXpGain(
        {
          ...s,
          money: s.money + bonusMoney,
          dailyReward: {
            lastClaimDate: today,
            streak: nextStreak,
          },
        },
        60
      );
      return next;
    });
  };

  const handleClaimDailyTask = (taskId: string) => {
    const task = DAILY_TASKS.find((t) => t.id === taskId);
    if (!task) return;
    const latest = getLatestSave();
    if (latest.dailyTasks.claimedIds.includes(taskId)) return;
    const progress = latest.dailyTasks.progress[taskId] ?? 0;
    if (progress < task.target) return;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const { next } = applyXpGain(
        {
          ...s,
          money: s.money + task.rewardMoney,
          dailyTasks: {
            ...s.dailyTasks,
            claimedIds: [...s.dailyTasks.claimedIds, taskId],
          },
        },
        task.rewardXp
      );
      return next;
    });
  };

  const handleClaimWeeklyGoal = () => {
    const latest = getLatestSave();
    if (
      latest.weeklyGoal.claimed ||
      latest.weeklyGoal.completedCount < latest.weeklyGoal.targetCount
    ) {
      return;
    }
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const { next } = applyXpGain(
        {
          ...s,
          money: s.money + 1500,
          weeklyGoal: {
            ...s.weeklyGoal,
            claimed: true,
          },
        },
        250
      );
      return next;
    });
  };

  const handleUpdatePlayerName = (playerName: string) => {
    commitSave((s) => ({ ...s, playerName }));
  };

  const handleSelectOrBuyGarageTheme = (themeId: GarageTheme, price: number): boolean => {
    const latest = getLatestSave();
    const owned = latest.ownedGarageThemes.includes(themeId);
    if (owned) {
      commitSave((s) => ({ ...s, garageTheme: themeId }));
      return true;
    }
    if (latest.money < price) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - price,
      ownedGarageThemes: [...s.ownedGarageThemes, themeId],
      garageTheme: themeId,
    }));
    return true;
  };

  const handleSettingsChange = (nextSettings: GameSettings) => {
    commitSave((s) => ({ ...s, settings: nextSettings }));
  };

  const handleResetSave = () => {
    const fresh = resetSaveData();
    saveDataRef.current = fresh;
    setSaveData(fresh);
    engineRef.current?.setSaveData(fresh);
    engineRef.current?.cancelMission();
    engineRef.current?.notify('Kayıt sıfırlandı.', 'info');
  };

  const toggleMute = () => {
    engineRef.current?.audio.unlock();
    commitSave((s) => ({ ...s, settings: { ...s.settings, muted: !s.settings.muted } }));
  };

  const activeBikeSpec =
    MOTORCYCLES.find((b) => b.id === saveData.activeBikeId) ?? MOTORCYCLES[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="touch-none-zone absolute inset-0 h-full w-full" />

      {engineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">3D Görüntü Başlatılamadı</h2>
            <p className="text-sm text-slate-300">
              Cihazınızın grafik belleği şu an yoğun olabilir veya WebGL geçici olarak durdurulmuş olabilir.
            </p>
            <p className="rounded-lg bg-slate-950 p-2.5 font-mono text-xs text-rose-300 break-words">
              {engineError}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 font-bold text-slate-950 text-sm hover:bg-amber-400"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      )}

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/60 p-5 sm:p-8 safe-top safe-bottom">
          {/* Top Minimal Strip */}
          <div className="flex items-center justify-between">
            <div className="text-xs sm:text-sm font-medium text-slate-200">
              <span>{saveData.playerName}</span>
              <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
              <span className="font-mono-num text-amber-400">Sv.{saveData.level}</span>
              <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
              <span>{activeBikeSpec.name}</span>
              <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
              <span className="font-mono-num font-bold text-emerald-400">
                {saveData.money.toLocaleString('tr-TR')} ₺
              </span>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={saveData.settings.muted ? 'Sesi Aç' : 'Sesi Kapat'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-slate-200 hover:bg-slate-900"
            >
              {saveData.settings.muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Center-Left Hero Lockup with clean negative space */}
          <div className="my-auto max-w-xl">
            <svg
              viewBox="0 0 460 110"
              className="w-full max-w-[400px] drop-shadow-lg"
              aria-label="MAHALLE KRALİ"
            >
              <text
                x="0"
                y="54"
                fill="#f8fafc"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="800"
                fontSize="58"
                letterSpacing="2"
              >
                MAHALLE
              </text>
              <text
                x="0"
                y="102"
                fill="#f59e0b"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="800"
                fontSize="58"
                letterSpacing="3"
              >
                KRALİ
              </text>
            </svg>
            <p className="mt-2 max-w-md text-sm text-slate-200/90 leading-relaxed">
              3D Türk mahallesi sokaklarında motosikletini sür, modifiye et, esnaf görevlerini tamamla ve mahallenin zirvesine çık.
            </p>

            {recoveryNotice && (
              <p className="mt-2 text-xs text-amber-300">
                Önceki bozuk kayıt dosyası güvenli varsayılanlarla yenilendi.
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStartGame}
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3 text-base font-bold text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95 transition-transform whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-current" /> Oyuna Başla
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.audio.unlock();
                  setScreen('garage');
                }}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/15 bg-slate-950/85 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-900 whitespace-nowrap"
              >
                <Wrench className="h-4 w-4 text-amber-400" /> Garaj & Modifiye
              </button>

              <PWAInstallButton />
            </div>
          </div>

          {/* Bottom Secondary Menu Row + Control Hint */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScreen('progression')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 whitespace-nowrap"
              >
                <Award className="h-3.5 w-3.5 text-amber-400" /> Ödüller & Profil
              </button>
              <button
                type="button"
                onClick={() => setScreen('missions')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 whitespace-nowrap"
              >
                <Briefcase className="h-3.5 w-3.5 text-emerald-400" /> Görevler
              </button>
              <button
                type="button"
                onClick={() => setScreen('clothes')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 whitespace-nowrap"
              >
                <Shirt className="h-3.5 w-3.5 text-sky-400" /> Kıyafet
              </button>
              <button
                type="button"
                onClick={() => setScreen('houses')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 whitespace-nowrap"
              >
                <Home className="h-3.5 w-3.5 text-teal-400" /> Evler
              </button>
              <button
                type="button"
                onClick={() => setScreen('settings')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-900 whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5 text-slate-400" /> Ayarlar
              </button>
            </div>

            <div className="text-xs text-slate-400">
              Dokunmatik Joystick + Pedallar veya WASD · Space Drift · Shift Tek Teker
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD & MOBILE CONTROLS */}
      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            onOpenMenu={(next) => setScreen(next)}
            onCancelMission={() => engineRef.current?.cancelMission()}
            onAcceptDynamicEvent={(missionId) => engineRef.current?.startMission(missionId)}
          />
          <MobileControls
            onBike={hud.onBike}
            nearBike={hud.nearBike}
            headlightOn={hud.headlightOn}
            hasInteraction={Boolean(hud.interaction)}
            interactionLabel={hud.interaction?.actionLabel ?? 'Etkileşim'}
            onTouchInput={(partial) => engineRef.current?.setTouchInput(partial)}
            onAction={(act) => engineRef.current?.triggerMobileAction(act)}
          />
        </>
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-slate-950 p-6 space-y-4">
            <h2 className="font-display text-3xl font-bold text-white text-center">DURAKLATILDI</h2>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setScreen('playing')}
                className="w-full min-h-[44px] rounded-xl bg-amber-500 font-bold text-slate-950 text-sm hover:bg-amber-400"
              >
                Oyuna Devam Et
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.rescuePlayer();
                  setScreen('playing');
                }}
                className="w-full min-h-[42px] rounded-xl border border-sky-400/35 bg-sky-950/60 font-semibold text-sky-200 text-sm hover:bg-sky-900/70"
              >
                Yola Çıkar / Kurtar (R)
              </button>
              <button
                type="button"
                onClick={() => setScreen('progression')}
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-slate-900 font-semibold text-slate-100 text-sm hover:bg-slate-800"
              >
                Ödüller, Görevler & Profil
              </button>
              <button
                type="button"
                onClick={() => setScreen('garage')}
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-slate-900 font-semibold text-slate-100 text-sm hover:bg-slate-800"
              >
                Garaj & Modifiye
              </button>
              <button
                type="button"
                onClick={() => setScreen('missions')}
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-slate-900 font-semibold text-slate-100 text-sm hover:bg-slate-800"
              >
                Görevler
              </button>
              <button
                type="button"
                onClick={() => setScreen('settings')}
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-slate-900 font-semibold text-slate-100 text-sm hover:bg-slate-800"
              >
                Ayarlar
              </button>
              <button
                type="button"
                onClick={() => setScreen('title')}
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-transparent font-semibold text-slate-400 text-sm hover:text-white"
              >
                Ana Menüye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROGRESSION & PROFILE MODAL */}
      {screen === 'progression' && (
        <ProgressionModal
          saveData={saveData}
          onClose={() => setScreen('playing')}
          onClaimDailyReward={handleClaimDailyReward}
          onClaimDailyTask={handleClaimDailyTask}
          onClaimWeeklyGoal={handleClaimWeeklyGoal}
          onUpdatePlayerName={handleUpdatePlayerName}
          onSelectOrBuyGarageTheme={handleSelectOrBuyGarageTheme}
        />
      )}

      {/* GARAGE & MODİFİYE MODAL */}
      {screen === 'garage' && (
        <GarageModal
          saveData={saveData}
          onClose={() => {
            engineRef.current?.endBikePreview();
            setScreen('playing');
          }}
          onStartPreview={(bikeId, mods) => engineRef.current?.startBikePreview(bikeId, mods)}
          onUpdatePreview={(bikeId, mods) => engineRef.current?.updateBikePreviewMods(bikeId, mods)}
          onSelectBike={handleSelectBike}
          onBuyBike={handleBuyBike}
          onApplyModsPurchase={handleApplyMods}
        />
      )}

      {/* CLOTHES MODAL */}
      {screen === 'clothes' && (
        <ClothesModal
          saveData={saveData}
          onClose={() => {
            engineRef.current?.updateClothingPreview(saveData.clothing);
            setScreen('playing');
          }}
          onPreview={(cfg) => engineRef.current?.updateClothingPreview(cfg)}
          onSaveClothing={handleSaveClothing}
        />
      )}

      {/* HOUSES MODAL */}
      {screen === 'houses' && (
        <HousesModal
          saveData={saveData}
          onClose={() => setScreen('playing')}
          onBuyHouse={handleBuyHouse}
          onGoToHouse={handleGoToHouse}
          onUpdateHouseDecor={handleUpdateHouseDecor}
        />
      )}

      {/* MISSIONS MODAL */}
      {screen === 'missions' && (
        <MissionsModal
          saveData={saveData}
          activeMissionTitle={hud.activeMission?.title ?? null}
          onClose={() => setScreen('playing')}
          onStartMission={(id) => {
            engineRef.current?.startMission(id);
            setScreen('playing');
          }}
        />
      )}

      {/* SETTINGS MODAL */}
      {screen === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          onClose={() => setScreen('playing')}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
