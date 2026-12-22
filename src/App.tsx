import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bike,
  Bird,
  ClipboardList,
  Compass,
  Home,
  LifeBuoy,
  LogOut,
  Map,
  Play,
  RefreshCw,
  Settings,
  Shirt,
  ShoppingBag,
  Trophy,
  Users,
  Wrench,
} from 'lucide-react';
import { CityMapModal } from './components/CityMapModal';
import { DailyRewardsModal } from './components/DailyRewardsModal';
import { ErrorAnalyzerModal } from './components/ErrorAnalyzerModal';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { MobileControls } from './components/MobileControls';
import { ModifyModal } from './components/ModifyModal';
import { OnlinePanel } from './components/OnlinePanel';
import {
  AtmModal,
  BarberModal,
  MarketModal,
  NpcDialogModal,
  TrashModal,
} from './components/NeighborhoodModals';
import {
  ChangelogModal,
  OfflineIndicator,
  useChangelogModal,
} from './components/PWAInstallBanner';
import { ProgressionModal } from './components/ProgressionModal';
import {
  HousesModal,
  MissionsModal,
  PetShopModal,
  SettingsModal,
} from './components/ShopModals';
import { SplashScreen } from './components/SplashScreen';
import { SupportModal } from './components/SupportModal';
import { TitleMenu } from './components/TitleMenu';
import { WardrobeModal } from './components/WardrobeModal';
import {
  BIRD_FEED_PACK_COUNT,
  DAILY_LOGIN_REWARDS,
  DAILY_TASKS,
  HOUSES,
  MAX_BIRDS_PER_COOP,
  MOTORCYCLES,
  xpForNextLevel,
} from './game/config';
import { GameEngine } from './game/GameEngine';
import { IntroMusicPlayer } from './game/audio';
import { OnlineUiSnapshot } from './game/multiplayerClient';
import { MAX_PLAYERS_PER_ROOM } from './game/netProtocol';
import { CityWaypoint } from './game/navigation';
import { APP_VERSION } from './game/changelog';
import { getRecentErrors, subscribeErrors } from './game/errorReporter';
import {
  applyXpGain,
  getTodayKey,
  getYesterdayKey,
  loadResumeSnapshot,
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
  HairStyleId,
  HouseDecor,
  HudSnapshot,
  MarketItemSpec,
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
  turnSignal: 'off',
  wheelieAngleDeg: 0,
  isDrifting: false,
  isBurnout: false,
  isRevving: false,
  wantedStars: 0,
  wantedCooldownPct: 0,
  zabitaAlert: false,
  zabitaCount: 0,
  money: 1500,
  level: 1,
  xp: 0,
  nextLevelXp: 180,
  cameraMode: 'third',
  timeLabel: '09:00',
  dayNumber: 1,
  dayPeriodLabel: 'Sabah',
  weatherLabel: 'Açık',
  interaction: null,
  activeMission: null,
  dynamicEvent: null,
  notification: null,
  playerPos: { x: 0, z: 0, rotY: 0 },
  bikePos: { x: -2.6, z: -14 },
  discoveredZoneIds: [],
  energy: 100,
  hunger: 100,
  thirst: 100,
  health: 100,
  reputation: 25,
  characterName: 'Kara Cemil',
  activeGesture: null,
  isSitting: false,
  isSleeping: false,
  isSmoking: false,
  inTaxi: false,
  isAeroTuck: false,
  isAirborne: false,
  airtimeSec: 0,
  isStoppie: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const introMusicRef = useRef<IntroMusicPlayer | null>(null);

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
    health: initialLoad.data.health ?? 100,
    reputation: initialLoad.data.reputation ?? 25,
    characterName: initialLoad.data.playerName || 'Kara Cemil',
  }));
  const [recoveryNotice] = useState<boolean>(initialLoad.recoveredFromCorrupt);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState<boolean>(false);
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [modalOrigin, setModalOrigin] = useState<'title' | 'playing'>('playing');
  const [progressionInitialTab, setProgressionInitialTab] = useState<'daily' | 'profile' | 'themes'>('daily');
  const [customWaypoint, setCustomWaypoint] = useState<CityWaypoint | null>(null);
  const [dailyRewardsOpen, setDailyRewardsOpen] = useState<boolean>(false);
  const [supportOpen, setSupportOpen] = useState<boolean>(false);
  const [supportPrefill, setSupportPrefill] = useState<{ message: string; category: string }>({
    message: '',
    category: 'Donma / Kasma',
  });
  const [analyzerOpen, setAnalyzerOpen] = useState<boolean>(false);
  const [liveErrorCount, setLiveErrorCount] = useState<number>(() => getRecentErrors().length);
  const [onlineOpen, setOnlineOpen] = useState<boolean>(false);
  const [characterCardOpen, setCharacterCardOpen] = useState<boolean>(false);
  const [onlineUi, setOnlineUi] = useState<OnlineUiSnapshot>({
    status: 'offline',
    roomId: null,
    playerId: null,
    playerName: initialLoad.data.playerName || 'Kara Cemil',
    isVerified: false,
    roomCount: 0,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
    pingMs: null,
    errorText: null,
    players: [],
    radarDots: [],
    rooms: [],
    messages: [],
    blockedIds: [],
  });
  const dailyAutoShownRef = useRef<boolean>(false);
  const {
    changelogOpen,
    pendingUpdate,
    previousVersion,
    justUpdated,
    maintenance,
    maintenanceStatusText,
    isCheckingUpdate,
    lastCheckResult,
    lastCheckedAt,
    openChangelog,
    dismissChangelog,
    applyPendingUpdate,
    checkForUpdatesNow,
  } = useChangelogModal({
    onBeforeAutoRouteUpdate: () => {
      if (engineRef.current) {
        engineRef.current.saveSessionNow(false);
      } else {
        writeSaveData(saveDataRef.current);
      }
    },
  });
  const isMaintenanceActive = Boolean(maintenance?.enabled);
  const autoResumePendingRef = useRef<boolean>(false);

  // If the app reloaded right after an automatic update while player was in active play,
  // resume straight back into 'playing' at their exact position once the compact update summary closes.
  useEffect(() => {
    return subscribeErrors(() => {
      setLiveErrorCount(getRecentErrors().length);
    });
  }, []);

  useEffect(() => {
    if (justUpdated) {
      const snap = loadResumeSnapshot();
      if (snap?.wasPlaying) {
        autoResumePendingRef.current = true;
      }
    }
  }, [justUpdated]);

  const handleCloseChangelog = () => {
    dismissChangelog();
    if (autoResumePendingRef.current) {
      autoResumePendingRef.current = false;
      dailyAutoShownRef.current = true;
      setShowSplash(false);
      setScreen('playing');
    }
  };

  const applySaveFromEngine = (nextSave: SaveData) => {
    saveDataRef.current = nextSave;
    setSaveData(nextSave);
  };

  // Mount Three.js GameEngine after initial splash paint so splash text is visible immediately
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let engine: GameEngine | null = null;

    const raf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        engine = new GameEngine(container, initialLoad.data, {
          onHudUpdate: (snap) => setHud(snap),
          onScreenRequest: (nextScreen) => setScreen(nextScreen),
          onSaveChange: applySaveFromEngine,
        });
        engine.setOnlineUiCallback(setOnlineUi);
        engineRef.current = engine;
        setEngineReady(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '3D grafik motoru başlatılamadı.';
        setEngineError(msg);
        setEngineReady(true);
        console.error('[MAHALLE KRALI] Grafik motoru başlatma hatası:', err);
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [initialLoad.data]);

  // Sync screen changes to GameEngine (safely pause gameplay during maintenance or update panel)
  useEffect(() => {
    const pauseForOverlay =
      isMaintenanceActive || (changelogOpen && !showSplash && screen === 'playing');
    engineRef.current?.setScreen(pauseForOverlay ? 'paused' : screen);
  }, [screen, changelogOpen, showSplash, isMaintenanceActive]);

  // Auto-playing intro/title music (crash-safe procedural Turkish ambient loop, no mute toggle)
  useEffect(() => {
    if (!introMusicRef.current) {
      introMusicRef.current = new IntroMusicPlayer();
    }
    introMusicRef.current.setVolume(
      saveData.settings.muted ? 0 : (saveData.settings.musicVolume ?? 0.55)
    );
    const shouldPlay = !isMaintenanceActive && (showSplash || screen === 'title');
    if (shouldPlay) {
      introMusicRef.current.start();
    } else {
      introMusicRef.current.stop();
    }
  }, [showSplash, screen, isMaintenanceActive, saveData.settings.muted, saveData.settings.musicVolume]);

  useEffect(() => {
    return () => {
      introMusicRef.current?.stop();
      introMusicRef.current = null;
    };
  }, []);

  // Auto-open 7-Day Daily Rewards popup on entry after splash & changelog when unclaimed today
  useEffect(() => {
    if (dailyAutoShownRef.current) return;
    if (showSplash || changelogOpen || isMaintenanceActive) return;
    const today = getTodayKey();
    if (saveDataRef.current.dailyReward.lastClaimDate !== today) {
      dailyAutoShownRef.current = true;
      setDailyRewardsOpen(true);
    } else {
      dailyAutoShownRef.current = true;
    }
  }, [showSplash, changelogOpen, isMaintenanceActive]);

  // Enter / Space starts game from Title Screen (after opening splash, update panel, and daily rewards)
  useEffect(() => {
    if (screen !== 'title' || showSplash || changelogOpen || isMaintenanceActive || dailyRewardsOpen) return;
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
  }, [screen, showSplash, changelogOpen, isMaintenanceActive, dailyRewardsOpen]);

  // Toggle City Map with M key during gameplay (and Escape to close modals)
  useEffect(() => {
    if (showSplash || changelogOpen || isMaintenanceActive) return;
    const playClosable: GameScreen[] = ['map', 'market', 'atm', 'barber', 'npc_dialog', 'trash'];
    const originClosable: GameScreen[] = [
      'garage',
      'modify',
      'clothes',
      'houses',
      'petshop',
      'missions',
      'settings',
      'progression',
    ];
    if (screen !== 'playing' && !playClosable.includes(screen) && !originClosable.includes(screen)) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.code === 'KeyM' && (screen === 'playing' || screen === 'map')) {
        e.preventDefault();
        engineRef.current?.audio.playUiClick();
        setScreen((prev) => (prev === 'map' ? 'playing' : 'map'));
      } else if (e.code === 'KeyI' && screen === 'playing') {
        e.preventDefault();
        engineRef.current?.audio.playUiClick();
        setCharacterCardOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        if (characterCardOpen && screen === 'playing') {
          e.preventDefault();
          setCharacterCardOpen(false);
          return;
        }
        if (analyzerOpen) {
          e.preventDefault();
          setAnalyzerOpen(false);
          return;
        }
        if (supportOpen) {
          e.preventDefault();
          setSupportOpen(false);
          return;
        }
        if (playClosable.includes(screen)) {
          e.preventDefault();
          engineRef.current?.audio.playUiClick();
          if (screen === 'barber') {
            engineRef.current?.endBarberPreview();
          }
          setScreen('playing');
        } else if (originClosable.includes(screen)) {
          e.preventDefault();
          engineRef.current?.audio.playUiClick();
          if (screen === 'garage' || screen === 'modify') {
            engineRef.current?.endBikePreview();
          } else if (screen === 'clothes') {
            engineRef.current?.endClothingPreview();
          }
          setScreen(modalOrigin);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, modalOrigin, showSplash, changelogOpen, isMaintenanceActive, supportOpen, analyzerOpen, characterCardOpen]);

  // Auto-clear custom map waypoint upon arrival
  useEffect(() => {
    if (!customWaypoint || hud.activeMission) return;
    const dist = Math.hypot(hud.playerPos.x - customWaypoint.x, hud.playerPos.z - customWaypoint.z);
    if (dist < 14) {
      const label = customWaypoint.label;
      setCustomWaypoint(null);
      engineRef.current?.audio.playUiClick();
      engineRef.current?.notify(`${label} hedefine ulaştın!`, 'success');
    }
  }, [hud.playerPos.x, hud.playerPos.z, hud.activeMission, customWaypoint]);

  const getLatestSave = (): SaveData => engineRef.current?.getSaveData() ?? saveDataRef.current;

  const commitSave = (updater: (latest: SaveData) => SaveData) => {
    const latest = getLatestSave();
    const next = updater(latest);
    saveDataRef.current = next;
    setSaveData(next);
    writeSaveData(next);
    engineRef.current?.setSaveData(next);
  };

  const tryEnterAndroidFullscreen = () => {
    try {
      if (!/android/i.test(navigator.userAgent)) return;
      const root = document.documentElement;
      if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
        void root
          .requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
          .then(() => {
            const orientation = window.screen.orientation as ScreenOrientation & {
              lock?: (mode: string) => Promise<void>;
            };
            if (orientation && typeof orientation.lock === 'function') {
              void orientation.lock('landscape').catch(() => {});
            }
          })
          .catch(() => {});
      }
    } catch {
      // Gracefully ignore in embedded frames or restricted browsers
    }
  };

  const handleStartGame = () => {
    tryEnterAndroidFullscreen();
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playStarter();
    setScreen('playing');
  };

  const openModalFrom = (
    origin: 'title' | 'playing',
    next: GameScreen,
    options?: { progressionTab?: 'daily' | 'profile' | 'themes' }
  ) => {
    engineRef.current?.audio.unlock();
    setModalOrigin(origin);
    if (options?.progressionTab) setProgressionInitialTab(options.progressionTab);
    setScreen(next);
  };

  const handleToggleFounderMode = () => {
    const latest = getLatestSave();
    const nextVal = !latest.founderMode;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({ ...s, founderMode: nextVal }));
    engineRef.current?.notify(
      nextVal
        ? 'Kurucu Modu açıldı! Tüm motosikletler, modifiye, evler ve kuşlar 0 ₺.'
        : 'Kurucu Modu kapatıldı.',
      nextVal ? 'success' : 'info'
    );
  };

  const handleUnlockAllFounderBikes = () => {
    const latest = getLatestSave();
    if (!latest.founderMode) return;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      ownedBikeIds: MOTORCYCLES.map((b) => b.id),
    }));
  };

  const handleSelectBike = (bikeId: string) => {
    const latest = getLatestSave();
    if (!latest.ownedBikeIds.includes(bikeId)) return;
    commitSave((s) => ({ ...s, activeBikeId: bikeId }));
  };

  const handleBuyBike = (bikeId: string, price: number): boolean => {
    const latest = getLatestSave();
    const cost = latest.founderMode ? 0 : price;
    if (latest.money < cost || latest.ownedBikeIds.includes(bikeId)) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - cost,
      ownedBikeIds: [...s.ownedBikeIds, bikeId],
      activeBikeId: bikeId,
    }));
    return true;
  };

  const handleApplyMods = (bikeId: string, newMods: BikeMods, cost: number): boolean => {
    const latest = getLatestSave();
    const effectiveCost = latest.founderMode ? 0 : cost;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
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
    const effectiveCost = latest.founderMode ? 0 : cost;
    if (latest.money < effectiveCost) return false;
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
        money: s.money - effectiveCost,
        clothing: cfg,
        ownedClothingIds: mergedOwned,
      };
    });
    return true;
  };

  const handleBuyHouse = (houseId: string, price: number): boolean => {
    const latest = getLatestSave();
    const house = HOUSES.find((h) => h.id === houseId);
    if (!house) return false;
    if (!latest.founderMode && latest.level < house.requiredLevel) return false;
    const effectiveCost = latest.founderMode ? 0 : price;
    if (latest.money < effectiveCost || latest.ownedHouseIds.includes(houseId)) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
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

  const handleGoToHouseRoof = (houseId: string) => {
    const house = HOUSES.find((h) => h.id === houseId);
    if (!house) return;
    commitSave((s) => ({ ...s, activeHouseId: houseId }));
    engineRef.current?.goToHouseRoof(houseId);
    setScreen('playing');
  };

  const handleSummonBike = () => {
    if (hud.onBike) return;
    const latest = getLatestSave();
    const cost = latest.founderMode ? 0 : 100;
    if (latest.money < cost) {
      engineRef.current?.notify('Motor getirmek için 100 ₺ gerekiyor.', 'error');
      return;
    }
    const ok = engineRef.current?.summonBikeToPlayer();
    if (!ok) return;
    if (cost > 0) {
      commitSave((s) => ({ ...s, money: Math.max(0, s.money - cost) }));
    }
    setScreen('playing');
  };

  const handleUpdateHouseDecor = (
    houseId: string,
    decor: HouseDecor,
    cost: number
  ): boolean => {
    const latest = getLatestSave();
    const effectiveCost = latest.founderMode ? 0 : cost;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
      houseDecorById: {
        ...s.houseDecorById,
        [houseId]: decor,
      },
    }));
    return true;
  };

  const handleBuyBirdFeed = (price: number): boolean => {
    const latest = getLatestSave();
    const effectiveCost = latest.founderMode ? 0 : price;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
      birdFeedCount: s.birdFeedCount + BIRD_FEED_PACK_COUNT,
    }));
    return true;
  };

  const handleBuildCoop = (houseId: string, price: number): boolean => {
    const latest = getLatestSave();
    if (!latest.ownedHouseIds.includes(houseId)) return false;
    const existing = latest.houseCoopById[houseId];
    if (existing?.built) return false;
    const effectiveCost = latest.founderMode ? 0 : price;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
      houseCoopById: {
        ...s.houseCoopById,
        [houseId]: {
          built: true,
          birds: existing?.birds ?? ['taklaci_mavi'],
          lastFedAt: existing?.lastFedAt ?? 0,
          totalFedCount: existing?.totalFedCount ?? 0,
        },
      },
    }));
    return true;
  };

  const handleBuyBird = (houseId: string, birdId: string, price: number): boolean => {
    const latest = getLatestSave();
    const coop = latest.houseCoopById[houseId];
    if (!coop?.built || coop.birds.length >= MAX_BIRDS_PER_COOP) return false;
    const effectiveCost = latest.founderMode ? 0 : price;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playBirdChirp();
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const current = s.houseCoopById[houseId] ?? {
        built: true,
        birds: [],
        lastFedAt: 0,
        totalFedCount: 0,
      };
      return {
        ...s,
        money: s.money - effectiveCost,
        houseCoopById: {
          ...s.houseCoopById,
          [houseId]: {
            ...current,
            birds: [...current.birds, birdId],
          },
        },
      };
    });
    return true;
  };

  const handleClaimDailyReward = () => {
    const today = getTodayKey();
    const yesterday = getYesterdayKey();
    const latest = getLatestSave();
    if (latest.dailyReward.lastClaimDate === today) return;
    const nextStreak =
      latest.dailyReward.lastClaimDate === yesterday
        ? (Math.max(0, latest.dailyReward.streak) % 7) + 1
        : 1;
    const reward = DAILY_LOGIN_REWARDS[nextStreak - 1] ?? DAILY_LOGIN_REWARDS[0];
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const { next } = applyXpGain(
        {
          ...s,
          money: s.money + reward.money,
          dailyReward: {
            lastClaimDate: today,
            streak: nextStreak,
          },
        },
        reward.xp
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
    const effectiveCost = latest.founderMode ? 0 : price;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => ({
      ...s,
      money: s.money - effectiveCost,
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

  // --- NEIGHBORHOOD INTERACTION HANDLERS ---
  const handleMarketBuy = (item: MarketItemSpec): { ok: boolean; msg: string } => {
    const latest = getLatestSave();
    const price = latest.founderMode ? 0 : item.price;
    if (latest.money < price) {
      engineRef.current?.audio.playAtmBeep(false);
      return {
        ok: false,
        msg: `Yetersiz nakit! ${item.name} için ${price} ₺ gerekli (Üstünde: ${latest.money} ₺).`,
      };
    }
    const prevQty = latest.inventory?.[item.id] ?? 0;
    if (prevQty >= 99) {
      return { ok: false, msg: `${item.name} için çanta kapasitesi doldu (maks. 99).` };
    }
    commitSave((s) => ({
      ...s,
      money: s.money - price,
      inventory: {
        ...(s.inventory ?? {}),
        [item.id]: Math.min(99, (s.inventory?.[item.id] ?? 0) + 1),
      },
      npcQuestFlags:
        item.id === 'water'
          ? { ...(s.npcQuestFlags ?? {}), bought_water: true }
          : s.npcQuestFlags,
    }));
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.triggerCarryPulse(8);
    return {
      ok: true,
      msg: `${item.name} satın alındı! Çantanda şimdi ${prevQty + 1} adet var.`,
    };
  };

  const handleUseInventoryItem = (item: MarketItemSpec): { ok: boolean; msg: string } => {
    const latest = getLatestSave();
    const qty = latest.inventory?.[item.id] ?? 0;
    if (qty <= 0) {
      return { ok: false, msg: `Çantanda ${item.name} kalmadı.` };
    }
    commitSave((s) => {
      const nextInv = { ...(s.inventory ?? {}) };
      const cur = nextInv[item.id] ?? 0;
      if (cur <= 1) delete nextInv[item.id];
      else nextInv[item.id] = cur - 1;
      return { ...s, inventory: nextInv };
    });
    engineRef.current?.consumeNeedItems(
      item.energyRestore,
      item.hungerRestore ?? 0,
      item.thirstRestore ?? 0
    );
    engineRef.current?.audio.playUiClick();
    return { ok: true, msg: `${item.name} tüketildi (${item.subtitle}).` };
  };

  const handleAtmDeposit = (amount: number): { ok: boolean; msg: string } => {
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
      engineRef.current?.audio.playAtmBeep(false);
      return { ok: false, msg: 'Geçersiz tutar. Sıfırdan büyük tam sayı gir.' };
    }
    const latest = getLatestSave();
    if (amount > latest.money) {
      engineRef.current?.audio.playAtmBeep(false);
      return {
        ok: false,
        msg: `Yetersiz nakit! Üstünde en fazla ${latest.money.toLocaleString('tr-TR')} ₺ var.`,
      };
    }
    commitSave((s) => ({
      ...s,
      money: Math.max(0, s.money - amount),
      bankBalance: Math.max(0, (s.bankBalance ?? 0) + amount),
      npcQuestFlags: { ...(s.npcQuestFlags ?? {}), atm_deposited: true },
    }));
    engineRef.current?.audio.playAtmBeep(true);
    return { ok: true, msg: `${amount.toLocaleString('tr-TR')} ₺ banka hesabına yatırıldı.` };
  };

  const handleAtmWithdraw = (amount: number): { ok: boolean; msg: string } => {
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
      engineRef.current?.audio.playAtmBeep(false);
      return { ok: false, msg: 'Geçersiz tutar. Sıfırdan büyük tam sayı gir.' };
    }
    const latest = getLatestSave();
    const bank = latest.bankBalance ?? 0;
    if (amount > bank) {
      engineRef.current?.audio.playAtmBeep(false);
      return {
        ok: false,
        msg: `Yetersiz banka bakiyesi! Hesabında ${bank.toLocaleString('tr-TR')} ₺ var.`,
      };
    }
    commitSave((s) => ({
      ...s,
      money: Math.max(0, s.money + amount),
      bankBalance: Math.max(0, (s.bankBalance ?? 0) - amount),
    }));
    engineRef.current?.audio.playAtmBeep(true);
    return { ok: true, msg: `${amount.toLocaleString('tr-TR')} ₺ nakit olarak çekildi.` };
  };

  const handleApplyBarberHair = (
    style: HairStyleId,
    color: string,
    cost: number
  ): { ok: boolean; msg: string } => {
    const latest = getLatestSave();
    const owned = (latest.ownedHairStyles ?? ['fade']).includes(style);
    const charge = latest.founderMode || owned ? 0 : cost;
    if (latest.money < charge) {
      engineRef.current?.audio.playAtmBeep(false);
      return { ok: false, msg: `Yetersiz nakit! Bu saç modeli için ${charge} ₺ gerekli.` };
    }
    commitSave((s) => {
      const ownedList = Array.from(new Set([...(s.ownedHairStyles ?? ['fade']), style]));
      return {
        ...s,
        money: s.money - charge,
        ownedHairStyles: ownedList,
        clothing: {
          ...s.clothing,
          hairStyle: style,
          hairColor: color,
        },
        npcQuestFlags: { ...(s.npcQuestFlags ?? {}), visited_barber: true },
      };
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify('Yeni saç tarzın uygulandı ve kaydedildi!', 'success');
    return {
      ok: true,
      msg: charge > 0 ? `Uygulandı (-${charge} ₺) ve kaydedildi.` : 'Uygulandı ve kaydedildi.',
    };
  };

  const handleAcceptNpcQuest = (questId: string) => {
    commitSave((s) => ({
      ...s,
      acceptedNpcQuestIds: Array.from(new Set([...(s.acceptedNpcQuestIds ?? []), questId])),
    }));
    engineRef.current?.audio.playUiClick();
    engineRef.current?.notify('Görev kabul edildi! Görev açıklamasını takip et.', 'info');
  };

  const handleCompleteNpcQuest = (questId: string, rewardMoney: number, rewardXp: number) => {
    const latest = getLatestSave();
    if ((latest.completedNpcQuestIds ?? []).includes(questId)) return;
    commitSave((s) => {
      const xpRes = applyXpGain(
        {
          ...s,
          money: s.money + rewardMoney,
          completedNpcQuestIds: Array.from(new Set([...(s.completedNpcQuestIds ?? []), questId])),
        },
        rewardXp
      );
      return xpRes.next;
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify(`Görev tamamlandı! +${rewardMoney} ₺ · +${rewardXp} XP`, 'success');
  };

  const handleDiscardInventoryItem = (item: MarketItemSpec) => {
    commitSave((s) => {
      const nextInv = { ...(s.inventory ?? {}) };
      const cur = nextInv[item.id] ?? 0;
      if (cur <= 1) delete nextInv[item.id];
      else nextInv[item.id] = cur - 1;
      return { ...s, inventory: nextInv };
    });
    engineRef.current?.triggerTrashToss();
  };

  const handleTossStreetLitter = () => {
    engineRef.current?.triggerTrashToss();
  };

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

      {/* FULL-SCREEN MAINTENANCE MODE (locks everyone entering or playing) */}
      {isMaintenanceActive && maintenance && (
        <MaintenanceScreen
          maintenance={maintenance}
          isChecking={isCheckingUpdate}
          lastCheckedAt={lastCheckedAt}
          lastStatusText={maintenanceStatusText}
          onRetry={() => void checkForUpdatesNow()}
        />
      )}

      {/* OPENING STUDIO SPLASH */}
      {showSplash && !isMaintenanceActive && (
        <SplashScreen
          ready={engineReady}
          onComplete={() => {
            setShowSplash(false);
          }}
        />
      )}

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <TitleMenu
          saveData={saveData}
          recoveryNotice={recoveryNotice}
          errorCount={liveErrorCount}
          onStartOrContinue={handleStartGame}
          onOpenGarage={() => openModalFrom('title', 'garage')}
          onOpenModify={() => openModalFrom('title', 'modify')}
          onOpenClothes={() => openModalFrom('title', 'clothes')}
          onOpenMissions={() => openModalFrom('title', 'missions')}
          onOpenProgression={(tab = 'daily') =>
            openModalFrom('title', 'progression', { progressionTab: tab })
          }
          onOpenSettings={() => openModalFrom('title', 'settings')}
          onOpenErrorAnalyzer={() => setAnalyzerOpen(true)}
        />
      )}

      {/* ACTIVE PLAYING HUD & MOBILE CONTROLS */}
      {screen === 'playing' && (
        <>
          <GameHud
            hud={hud}
            founderMode={saveData.founderMode}
            ownedHouseIds={saveData.ownedHouseIds}
            customWaypoint={customWaypoint}
            pendingUpdateVersion={pendingUpdate?.version ?? null}
            onOpenUpdateCenter={openChangelog}
            onTogglePhotoMode={() => engineRef.current?.togglePhotoMode()}
            onOpenMenu={(next) => openModalFrom('playing', next)}
            onOpenMap={() => openModalFrom('playing', 'map')}
            onOpenOnline={() => setOnlineOpen(true)}
            onClearWaypoint={() => setCustomWaypoint(null)}
            onCancelMission={() => engineRef.current?.cancelMission()}
            onAcceptDynamicEvent={(missionId) => engineRef.current?.startMission(missionId)}
            characterCardOpen={characterCardOpen}
            onToggleCharacterCard={() => setCharacterCardOpen((prev) => !prev)}
            onTriggerGesture={(gesture) => engineRef.current?.triggerMobileAction(gesture)}
          />
          {!hud.photoMode && (
            <MobileControls
              onBike={hud.onBike}
              nearBike={hud.nearBike}
              isSmoking={Boolean(hud.isSmoking)}
              isAeroTuck={Boolean(hud.isAeroTuck)}
              activeGesture={hud.activeGesture}
              headlightOn={hud.headlightOn}
              cameraMode={hud.cameraMode}
              hasInteraction={Boolean(hud.interaction)}
              interactionLabel={hud.interaction?.actionLabel ?? 'Etkileşim'}
              steeringControlStyle={saveData.settings.steeringControlStyle}
              onTouchInput={(partial) => engineRef.current?.setTouchInput(partial)}
              onAction={(act) => engineRef.current?.triggerMobileAction(act)}
            />
          )}
        </>
      )}

      {/* PAUSE MODAL — Cleanly Organized 3-Group Layout for Desktop & Mobile Landscape */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/88 p-2.5 sm:p-4 safe-top safe-bottom safe-left safe-right">
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/12 bg-slate-950 shadow-2xl">
            {/* Compact Header with Player Stats & Short Version Badge */}
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/90 px-4 py-2.5 sm:px-5 sm:py-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white leading-none">
                  DURAKLATILDI
                </h2>
                <p className="mt-0.5 text-[11px] font-medium text-slate-400 truncate">
                  Sv.{saveData.level} · ₺{saveData.money.toLocaleString('tr-TR')}
                </p>
              </div>
              <span className="shrink-0 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                v{APP_VERSION}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-3.5 py-3 sm:px-5 sm:py-3.5 space-y-3">
              {/* Primary Action */}
              <button
                type="button"
                onClick={() => setScreen('playing')}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 font-extrabold text-slate-950 text-sm transition-colors active:scale-[0.99]"
              >
                <Play className="h-4 w-4 fill-current" />
                Oyuna Devam Et
              </button>

              {/* Group 1: Quick Access */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
                  Hızlı Erişim
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'map')}
                    className="flex min-h-[42px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/50 px-2 py-1.5 font-semibold text-fuchsia-200 text-[11px] hover:bg-fuchsia-900/60"
                  >
                    <Map className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Harita</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('playing');
                      setOnlineOpen(true);
                    }}
                    className="flex min-h-[42px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-950/55 px-2 py-1.5 font-semibold text-cyan-200 text-[11px] hover:bg-cyan-900/65"
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      Online{onlineUi.status === 'connected' ? ` (${onlineUi.roomCount})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engineRef.current?.rescuePlayer();
                      setScreen('playing');
                    }}
                    className="flex min-h-[42px] flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 rounded-xl border border-sky-400/35 bg-sky-950/55 px-2 py-1.5 font-semibold text-sky-200 text-[11px] hover:bg-sky-900/65"
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Kurtar</span>
                  </button>
                </div>
              </div>

              {/* Group 2: Garage & Neighborhood */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
                  Garaj &amp; Mahalle
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'garage')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <Bike className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Garaj</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'modify')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-950/40 px-2 font-semibold text-amber-200 text-[11px] hover:bg-amber-900/50"
                  >
                    <Wrench className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Modifiye</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'clothes')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <Shirt className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                    <span className="truncate">Kıyafet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'houses')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <Home className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Evler</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'petshop')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <Bird className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                    <span className="truncate">Kuşçu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'missions')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <ClipboardList className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Görevler</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'market')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-2 font-semibold text-emerald-200 text-[11px] hover:bg-emerald-500/20"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Market</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'progression', { progressionTab: 'daily' })}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                  >
                    <Trophy className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Profil</span>
                  </button>
                </div>
              </div>

              {/* Group 3: System & Support */}
              <div className="border-t border-white/10 pt-2.5 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => openModalFrom('playing', 'settings')}
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-slate-900 px-2 font-semibold text-slate-100 text-[11px] hover:bg-slate-800"
                >
                  <Settings className="h-3.5 w-3.5 shrink-0" />
                  <span>Ayarlar</span>
                </button>
                <button
                  type="button"
                  onClick={openChangelog}
                  className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2 font-semibold text-[11px] ${
                    pendingUpdate
                      ? 'border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : 'border-white/12 bg-slate-900 text-slate-100 hover:bg-slate-800'
                  }`}
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {pendingUpdate ? `v${pendingUpdate.version}` : 'Sürüm'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyzerOpen(true)}
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-950/45 px-2 font-semibold text-cyan-200 text-[11px] hover:bg-cyan-900/55"
                >
                  <Activity className="h-3.5 w-3.5 shrink-0" />
                  <span>Analiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSupportPrefill({ message: '', category: 'Donma / Kasma' });
                    setSupportOpen(true);
                  }}
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-950/45 px-2 font-semibold text-emerald-200 text-[11px] hover:bg-emerald-900/55"
                >
                  <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
                  <span>Destek</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('title')}
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-transparent px-2 font-semibold text-slate-400 text-[11px] hover:bg-white/5 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Ana Menü</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROGRESSION & PROFILE MODAL */}
      {screen === 'progression' && (
        <ProgressionModal
          saveData={saveData}
          initialTab={progressionInitialTab}
          onClose={() => setScreen(modalOrigin)}
          onClaimDailyReward={handleClaimDailyReward}
          onClaimDailyTask={handleClaimDailyTask}
          onClaimWeeklyGoal={handleClaimWeeklyGoal}
          onUpdatePlayerName={handleUpdatePlayerName}
          onSelectOrBuyGarageTheme={handleSelectOrBuyGarageTheme}
        />
      )}

      {/* GARAGE & GALLERY MODAL */}
      {screen === 'garage' && (
        <GarageModal
          saveData={saveData}
          onClose={() => {
            engineRef.current?.endBikePreview();
            setScreen(modalOrigin);
          }}
          onOpenModify={() => setScreen('modify')}
          onStartPreview={(bikeId, mods) => engineRef.current?.startBikePreview(bikeId, mods)}
          onUpdatePreview={(bikeId, mods) => engineRef.current?.updateBikePreviewMods(bikeId, mods)}
          onSelectBike={handleSelectBike}
          onBuyBike={handleBuyBike}
          onOrbitGarage={(dx, dy) => engineRef.current?.dragGarageCamera(dx, dy)}
          onZoomGarage={(delta) => engineRef.current?.zoomGarage(delta)}
          onSetGaragePreset={(preset) => engineRef.current?.setGaragePreset(preset)}
          onToggleGarageAutoRotate={() => engineRef.current?.toggleGarageAutoRotate() ?? false}
          onSetGarageStageBounds={(bounds) => engineRef.current?.setGarageStageBounds(bounds)}
          onToggleFounderMode={handleToggleFounderMode}
          onUnlockAllFounderBikes={handleUnlockAllFounderBikes}
        />
      )}

      {/* DEDICATED MODIFICATION WORKSHOP MODAL */}
      {screen === 'modify' && (
        <ModifyModal
          saveData={saveData}
          onClose={() => {
            engineRef.current?.endBikePreview();
            setScreen(modalOrigin);
          }}
          onOpenGarage={() => setScreen('garage')}
          onStartPreview={(bikeId, mods) => engineRef.current?.startBikePreview(bikeId, mods)}
          onUpdatePreview={(bikeId, mods) => engineRef.current?.updateBikePreviewMods(bikeId, mods)}
          onApplyModsPurchase={handleApplyMods}
          onOrbitGarage={(dx, dy) => engineRef.current?.dragGarageCamera(dx, dy)}
          onZoomGarage={(delta) => engineRef.current?.zoomGarage(delta)}
          onSetGaragePreset={(preset) => engineRef.current?.setGaragePreset(preset)}
          onToggleGarageAutoRotate={() => engineRef.current?.toggleGarageAutoRotate() ?? false}
          onSetGarageStageBounds={(bounds) => engineRef.current?.setGarageStageBounds(bounds)}
          onRevPreview={(mods) => engineRef.current?.previewGarageRev(mods)}
        />
      )}

      {/* LIVE 3D WARDROBE STUDIO MODAL */}
      {screen === 'clothes' && (
        <WardrobeModal
          saveData={saveData}
          onClose={() => {
            engineRef.current?.endClothingPreview();
            setScreen(modalOrigin);
          }}
          onPreview={(cfg) => engineRef.current?.updateClothingPreview(cfg)}
          onOrbit={(dx) => engineRef.current?.orbitClothingCamera(dx)}
          onZoom={(delta) => engineRef.current?.zoomClothingCamera(delta)}
          onSetAngle={(angle) => engineRef.current?.setClothingAngle(angle)}
          onSetFocus={(focus) => engineRef.current?.setClothingFocus(focus)}
          onSetStageBounds={(bounds) => engineRef.current?.setClothingStageBounds(bounds)}
          onSaveClothing={handleSaveClothing}
        />
      )}

      {/* HOUSES MODAL */}
      {screen === 'houses' && (
        <HousesModal
          saveData={saveData}
          onClose={() => setScreen(modalOrigin)}
          onBuyHouse={handleBuyHouse}
          onGoToHouse={handleGoToHouse}
          onGoToRoof={handleGoToHouseRoof}
          onUpdateHouseDecor={handleUpdateHouseDecor}
        />
      )}

      {/* PET SHOP MODAL */}
      {screen === 'petshop' && (
        <PetShopModal
          saveData={saveData}
          onClose={() => setScreen(modalOrigin)}
          onBuyFeedPack={handleBuyBirdFeed}
          onBuildCoop={handleBuildCoop}
          onBuyBird={handleBuyBird}
          onGoToRoof={handleGoToHouseRoof}
        />
      )}

      {/* MARKET & INVENTORY MODAL */}
      {screen === 'market' && (
        <MarketModal
          saveData={saveData}
          energy={hud.energy}
          hunger={hud.hunger}
          thirst={hud.thirst}
          onBuy={handleMarketBuy}
          onUseItem={handleUseInventoryItem}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* ATM BANKING MODAL */}
      {screen === 'atm' && (
        <AtmModal
          saveData={saveData}
          onDeposit={handleAtmDeposit}
          onWithdraw={handleAtmWithdraw}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* BARBER LIVE 3D PREVIEW MODAL */}
      {screen === 'barber' && (
        <BarberModal
          saveData={saveData}
          onPreviewHair={(style, color) => engineRef.current?.previewBarberHair(style, color)}
          onOrbit={(dx) => engineRef.current?.orbitBarberCamera(dx)}
          onApplyHair={handleApplyBarberHair}
          onClose={() => {
            engineRef.current?.endBarberPreview();
            setScreen('playing');
          }}
        />
      )}

      {/* NPC DIALOGUE & QUEST MODAL */}
      {screen === 'npc_dialog' && (
        <NpcDialogModal
          npcId={engineRef.current?.getActiveNpcId() ?? 'npc_halil'}
          saveData={saveData}
          onAcceptQuest={handleAcceptNpcQuest}
          onCompleteQuest={handleCompleteNpcQuest}
          onOpenShopAction={(targetScreen) => openModalFrom('playing', targetScreen)}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* TRASH BIN MODAL (WITH CONFIRMATION) */}
      {screen === 'trash' && (
        <TrashModal
          saveData={saveData}
          onDiscardItem={handleDiscardInventoryItem}
          onTossStreetLitter={handleTossStreetLitter}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* MISSIONS MODAL */}
      {screen === 'missions' && (
        <MissionsModal
          saveData={saveData}
          activeMissionTitle={hud.activeMission?.title ?? null}
          onClose={() => setScreen(modalOrigin)}
          onStartMission={(id) => {
            engineRef.current?.startMission(id);
            setScreen('playing');
          }}
        />
      )}

      {/* CITY MAP MODAL */}
      {screen === 'map' && (
        <CityMapModal
          hud={hud}
          ownedHouseIds={saveData.ownedHouseIds}
          founderMode={saveData.founderMode}
          customWaypoint={customWaypoint}
          onSetWaypoint={(wp) => setCustomWaypoint(wp)}
          onSummonBike={handleSummonBike}
          onFastTravel={(x, z, label) => {
            engineRef.current?.fastTravelTo(x, z, label);
            setScreen('playing');
          }}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* SETTINGS MODAL */}
      {screen === 'settings' && (
        <SettingsModal
          settings={saveData.settings}
          founderMode={saveData.founderMode}
          playerName={saveData.playerName}
          money={saveData.money}
          bankBalance={saveData.bankBalance ?? 0}
          onVaultUpdate={(nextMoney, nextBank) =>
            commitSave((s) => ({
              ...s,
              money: Math.max(0, Math.min(999_999_999, Math.round(nextMoney))),
              bankBalance: Math.max(0, Math.min(999_999_999, Math.round(nextBank))),
            }))
          }
          pendingUpdateVersion={pendingUpdate?.version ?? null}
          onOpenUpdateCenter={openChangelog}
          onOpenSupport={() => setSupportOpen(true)}
          onToggleFounderMode={handleToggleFounderMode}
          onClose={() => setScreen(modalOrigin)}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
        />
      )}

      {analyzerOpen && (
        <ErrorAnalyzerModal
          open={analyzerOpen}
          graphicsQuality={saveData.settings.graphicsQuality}
          onClose={() => setAnalyzerOpen(false)}
          onApplyLowGraphics={() =>
            handleSettingsChange({ ...saveDataRef.current.settings, graphicsQuality: 'low' })
          }
          onValidateSave={() => {
            const loaded = loadSaveData();
            saveDataRef.current = loaded.data;
            setSaveData(loaded.data);
            writeSaveData(loaded.data);
            engineRef.current?.setSaveData(loaded.data);
          }}
          onOpenSupportWithAnalysis={(summary, category) => {
            setAnalyzerOpen(false);
            setSupportPrefill({ message: summary, category });
            setSupportOpen(true);
          }}
        />
      )}

      {supportOpen && (
        <SupportModal
          currentScreen={screen}
          graphicsQuality={saveData.settings.graphicsQuality}
          initialMessage={supportPrefill.message}
          initialCategory={supportPrefill.category}
          onClose={() => setSupportOpen(false)}
        />
      )}

      <OnlinePanel
        open={onlineOpen}
        snapshot={onlineUi}
        onClose={() => setOnlineOpen(false)}
        onConnect={(roomId) => engineRef.current?.connectOnline(roomId)}
        onDisconnect={() => engineRef.current?.disconnectOnline()}
        onJoinRoom={(roomId) => engineRef.current?.joinOnlineRoom(roomId)}
        onSendChat={(text) => engineRef.current?.sendOnlineChat(text)}
        onBlockPlayer={(id, blocked) => engineRef.current?.blockOnlinePlayer(id, blocked)}
        onReportPlayer={(id, reason) => engineRef.current?.reportOnlinePlayer(id, reason)}
      />

      {!showSplash && !isMaintenanceActive && dailyRewardsOpen && !changelogOpen && (
        <DailyRewardsModal
          saveData={saveData}
          onClaim={handleClaimDailyReward}
          onClose={() => setDailyRewardsOpen(false)}
        />
      )}

      {!showSplash && !isMaintenanceActive && (
        <ChangelogModal
          open={changelogOpen}
          pendingUpdate={pendingUpdate}
          previousVersion={previousVersion}
          justUpdated={justUpdated}
          inActiveRun={screen === 'playing'}
          isCheckingUpdate={isCheckingUpdate}
          lastCheckResult={lastCheckResult}
          lastCheckedAt={lastCheckedAt}
          onCheckUpdates={() => void checkForUpdatesNow()}
          onApplyUpdate={applyPendingUpdate}
          onClose={handleCloseChangelog}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
