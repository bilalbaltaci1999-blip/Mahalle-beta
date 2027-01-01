import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  Bike,
  Bird,
  Building2,
  ClipboardList,
  Compass,
  Fish,
  Gift,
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
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  claimPlayerGiftInCloud,
  consumeGoogleRedirectResult,
  formatGoogleAuthError,
  isSupportAdmin,
  resolveOrCreatePlayerProfile,
  signInWithGoogleForSupport,
  signInWithGoogleRedirectForSupport,
  signOutSupportAuth,
  subscribeMyUnclaimedGifts,
  subscribeSupportAuth,
  syncPlayerProfileToCloud,
  type CloudPlayerGift,
  type CloudPlayerProfile,
} from './firebase';
import { ActivitiesModal } from './components/ActivitiesModal';
import { HeistOverlay } from './components/HeistOverlay';
import { ACTIVITY_COOLDOWN_SEC, activityMultiplier, cooldownLeftSec, pendingIncome } from './game/economy';
import { CityMapModal } from './components/CityMapModal';
import {
  BUSINESS_INCOME_CYCLE_SEC,
  BUSINESSES,
  CAREER_PATHS,
  DEFNE_PROFILE,
  DEFAULT_BIKE_MODS,
  GANG_HQ_UPGRADE_COSTS,
  GANG_MAX_MEMBERS,
  GANG_RECRUIT_COST,
  getActiveNeighborhoodEvent,
  JOB_GIGS,
  MARKET_ITEMS,
  TURF_DISTRICTS,
} from './game/config';
import { MahalleEmpireModal } from './components/MahalleEmpireModal';
import { DailyRewardsModal } from './components/DailyRewardsModal';
import { DefneDialogModal } from './components/DefneDialogModal';
import { ErrorAnalyzerModal } from './components/ErrorAnalyzerModal';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { MobileControls } from './components/MobileControls';
import { ModifyModal } from './components/ModifyModal';
import { MotoTaxiModal } from './components/MotoTaxiModal';
import { PhoneModal } from './components/PhoneModal';
import { PlayerAdminModal } from './components/PlayerAdminModal';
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
  BankTransaction,
  BikeMods,
  CareerPathId,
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
  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [canTryRedirect, setCanTryRedirect] = useState<boolean>(false);
  const [playerProfile, setPlayerProfile] = useState<CloudPlayerProfile | null>(null);
  const [unclaimedGifts, setUnclaimedGifts] = useState<CloudPlayerGift[]>([]);
  const [claimingGiftId, setClaimingGiftId] = useState<string | null>(null);
  const [giftToast, setGiftToast] = useState<string | null>(null);
  const lastSyncRef = useRef<{ sig: string; atMs: number }>({ sig: '', atMs: 0 });
  const prevGiftCountRef = useRef<number>(0);
  const [supportPrefill, setSupportPrefill] = useState<{ message: string; category: string }>({
    message: '',
    category: 'Donma / Kasma',
  });
  const [analyzerOpen, setAnalyzerOpen] = useState<boolean>(false);
  const [liveErrorCount, setLiveErrorCount] = useState<number>(() => getRecentErrors().length);
  const [characterCardOpen, setCharacterCardOpen] = useState<boolean>(false);
  const [phoneOpen, setPhoneOpen] = useState<boolean>(false);
  const [taxiOffer, setTaxiOffer] = useState<import('./game/types').MotoTaxiOffer | null>(null);
  const [defneOpen, setDefneOpen] = useState<boolean>(false);
  const [incomingCall, setIncomingCall] = useState<import('./game/types').HudSnapshot['incomingCall']>(null);
  const dailyAutoShownRef = useRef<boolean>(false);
  const {
    changelogOpen,
    pendingUpdate,
    autoUpdateBlocked,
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
  const isAccountBanned = playerProfile?.status === 'banned';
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

  // Subscribe to Google Auth & resolve persistent cloud Player ID + gift inbox
  useEffect(() => {
    void consumeGoogleRedirectResult().catch((err) => {
      const details = formatGoogleAuthError(err);
      if (!details.silent) {
        setAuthError(details.message);
        setCanTryRedirect(details.canTryRedirect);
      }
    });
    return subscribeSupportAuth((user) => {
      setAuthUser(user);
      if (!user) {
        setPlayerProfile(null);
        setUnclaimedGifts([]);
        setAdminPanelOpen(false);
        prevGiftCountRef.current = 0;
        lastSyncRef.current = { sig: '', atMs: 0 };
      }
    });
  }, []);

  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    let cancelled = false;

    const latest = saveDataRef.current;
    void resolveOrCreatePlayerProfile(latest.playerId, {
      playerName: latest.playerName,
    })
      .then((res) => {
        if (cancelled) return;
        setPlayerProfile(res.profile);
        setAuthError(null);
        if (saveDataRef.current.playerId !== res.playerId) {
          const updated = { ...saveDataRef.current, playerId: res.playerId };
          saveDataRef.current = updated;
          setSaveData(updated);
          writeSaveData(updated);
          engineRef.current?.setSaveData(updated);
        }
        const sig = res.profile.playerName;
        lastSyncRef.current = { sig, atMs: Date.now() };
      })
      .catch((err) => {
        console.warn('[PlayerID] Bulut senkronizasyonu başarısız:', err);
        if (!cancelled) {
          setAuthError('Oyuncu ID buluta kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.');
        }
      });

    const unsubGifts = subscribeMyUnclaimedGifts(authUser.uid, (gifts) => {
      if (cancelled) return;
      if (gifts.length > prevGiftCountRef.current && gifts.length > 0) {
        setGiftToast(`Yeni hediye/mesaj var (${gifts.length})! Ayarlar → Hesap & ID bölümünden alabilirsin.`);
      }
      prevGiftCountRef.current = gifts.length;
      setUnclaimedGifts(gifts);
    });

    return () => {
      cancelled = true;
      unsubGifts();
    };
  }, [authUser]);

  // Auto-hide gift toast after a few seconds
  useEffect(() => {
    if (!giftToast) return;
    const t = window.setTimeout(() => setGiftToast(null), 5500);
    return () => window.clearTimeout(t);
  }, [giftToast]);

  // Throttled cloud profile sync when key stats change (min 15s between writes)
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !playerProfile) return;
    const activeId = playerProfile.playerId;
    const sig = saveData.playerName;
    if (sig === lastSyncRef.current.sig) return;

    const elapsed = Date.now() - lastSyncRef.current.atMs;
    const delayMs = elapsed >= 15000 ? 1200 : 15000 - elapsed;

    const timer = window.setTimeout(() => {
      lastSyncRef.current = { sig, atMs: Date.now() };
      void syncPlayerProfileToCloud(activeId, {
        playerName: saveDataRef.current.playerName,
      }).catch((err) => {
        console.warn('[PlayerID] Profil güncelleme başarısız:', err);
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [authUser, playerProfile, saveData.playerName]);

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

  // Sync screen changes to GameEngine (safely pause gameplay during maintenance, update panel, or account ban)
  useEffect(() => {
    const pauseForOverlay =
      isMaintenanceActive ||
      isAccountBanned ||
      (changelogOpen && !showSplash && screen === 'playing');
    engineRef.current?.setScreen(pauseForOverlay ? 'paused' : screen);
  }, [screen, changelogOpen, showSplash, isMaintenanceActive, isAccountBanned]);

  // Freeze/unlock driving & walking inputs when Phone / Taxi / Defne modals are open
  useEffect(() => {
    engineRef.current?.setPhoneOpen(phoneOpen || Boolean(taxiOffer) || defneOpen);
  }, [phoneOpen, taxiOffer, defneOpen]);

  // Register live social callbacks (Moto-Taxi offers & completion, Defne talk, Phone toggle)
  useEffect(() => {
    if (!engineReady || !engineRef.current) return;
    engineRef.current.registerSocialCallbacks({
      onMotoTaxiOffer: (offer) => setTaxiOffer(offer),
      onDefneTalk: () => setDefneOpen(true),
      onPhoneToggle: () => setPhoneOpen((prev) => !prev),
      onMotoTaxiComplete: (fare, customerName, destLabel) => {
        commitSave((s) => {
          const phone = s.phone ?? {
            contacts: [],
            messages: [],
            gallery: [],
            bankTransactions: [],
            notifications: [],
            recentCalls: [],
          };
          const timeLabel = hud.timeLabel || '12:00';
          return {
            ...s,
            money: s.money + fare,
            motoTaxiCompleted: (s.motoTaxiCompleted ?? 0) + 1,
            phone: {
              ...phone,
              bankTransactions: [
                {
                  id: `taxi_${Date.now()}`,
                  kind: 'taxi' as const,
                  amount: fare,
                  note: `Motorlu Taksi: ${customerName} → ${destLabel}`,
                  timeLabel,
                  balanceAfter: s.bankBalance ?? 0,
                },
                ...phone.bankTransactions,
              ].slice(0, 40),
              notifications: [
                {
                  id: `notif_taxi_${Date.now()}`,
                  title: 'Yolculuk Tamamlandı!',
                  body: `Müşteri ${customerName} sana ${fare} TL ödedi.`,
                  kind: 'taxi' as const,
                  timeLabel,
                  read: false,
                },
                ...phone.notifications,
              ].slice(0, 30),
            },
          };
        });
      },
    });
  }, [engineReady, hud.timeLabel]);

  // Occasional proactive Defne message / incoming call once her phone number is unlocked
  useEffect(() => {
    if (screen !== 'playing' || !saveData.defne?.hasPhoneNumber) return;
    const timer = window.setInterval(() => {
      const def = saveData.defne;
      if (!def || !def.hasPhoneNumber || phoneOpen || defneOpen) return;
      const idx = def.proactiveMsgCount % DEFNE_PROFILE.proactiveMessages.length;
      const msgText = DEFNE_PROFILE.proactiveMessages[idx];
      if (def.score >= 45 && def.proactiveMsgCount % 2 === 1 && !incomingCall) {
        setIncomingCall({
          contactId: 'defne',
          name: DEFNE_PROFILE.name,
          number: DEFNE_PROFILE.number,
          reason: 'Defne seni arıyor',
          lines: [
            '“Alo Cemil! Seni bi duyayım dedim.”',
            `“${msgText}”`,
          ],
        });
      }
      commitSave((s) => {
        const cur = s.defne;
        const p = s.phone;
        if (!cur || !p) return s;
        return {
          ...s,
          defne: { ...cur, proactiveMsgCount: cur.proactiveMsgCount + 1 },
          phone: {
            ...p,
            messages: [
              ...p.messages,
              {
                id: `defne_pro_${Date.now()}`,
                contactId: 'defne',
                sender: 'them' as const,
                text: msgText,
                timeLabel: hud.timeLabel || '12:00',
                read: false,
                timestamp: Date.now(),
              },
            ].slice(-120),
            notifications: [
              {
                id: `notif_pro_${Date.now()}`,
                title: 'Defne',
                body: msgText,
                kind: 'message' as const,
                timeLabel: hud.timeLabel || '12:00',
                read: false,
              },
              ...p.notifications,
            ].slice(0, 30),
          },
        };
      });
      engineRef.current?.audio.playMessagePing();
    }, 95000);
    return () => window.clearInterval(timer);
  }, [screen, saveData.defne?.hasPhoneNumber, saveData.defne?.proactiveMsgCount, phoneOpen, defneOpen, incomingCall, hud.timeLabel]);

  // Start the original theme as soon as the app mounts and keep the SAME player alive
  // through the splash, title screen, all menus/modals, and gameplay. The player's
  // pointer/keyboard listeners retry immediately on the first browser-approved gesture.
  useEffect(() => {
    if (!introMusicRef.current) {
      introMusicRef.current = new IntroMusicPlayer();
    }
    introMusicRef.current.setVolume(
      saveData.settings.muted ? 0 : (saveData.settings.musicVolume ?? 0.55)
    );
    if (!isMaintenanceActive) {
      introMusicRef.current.start();
    } else {
      introMusicRef.current.stop();
    }
  }, [
    isMaintenanceActive,
    saveData.settings.muted,
    saveData.settings.musicVolume,
  ]);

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

  const applyGiftRewardLocally = (gift: CloudPlayerGift): string => {
    let summary = gift.title;
    commitSave((s) => {
      let next: SaveData = { ...s };
      if (gift.giftType === 'money') {
        const amt = Math.max(0, Math.round(gift.amount));
        next.money = Math.min(999999999, next.money + amt);
        summary = `+${amt.toLocaleString('tr-TR')} ₺`;
      } else if (gift.giftType === 'xp') {
        const amt = Math.max(0, Math.round(gift.amount));
        next = applyXpGain(next, amt).next;
        summary = `+${amt.toLocaleString('tr-TR')} XP`;
      } else if (gift.giftType === 'bird_feed') {
        const amt = Math.max(0, Math.round(gift.amount));
        next.birdFeedCount = (next.birdFeedCount ?? 0) + amt;
        summary = `+${amt} Kuş Yemi`;
      } else if (gift.giftType === 'bike') {
        const bike = MOTORCYCLES.find((b) => b.id === gift.itemId);
        if (bike) {
          if (!next.ownedBikeIds.includes(bike.id)) {
            next.ownedBikeIds = [...next.ownedBikeIds, bike.id];
            next.bikeModsById = {
              ...next.bikeModsById,
              [bike.id]: next.bikeModsById[bike.id] ?? DEFAULT_BIKE_MODS(bike.defaultColor),
            };
            next.bikeFuelById = { ...next.bikeFuelById, [bike.id]: 100 };
            next.bikeHealthById = { ...next.bikeHealthById, [bike.id]: 100 };
            summary = `${bike.name} garajına eklendi!`;
          } else {
            const bonus = Math.round(bike.price * 0.5);
            next.money = Math.min(999999999, next.money + bonus);
            summary = `${bike.name} zaten sende vardı (+${bonus.toLocaleString('tr-TR')} ₺)!`;
          }
        }
      } else if (gift.giftType === 'market_item') {
        const item = MARKET_ITEMS.find((i) => i.id === gift.itemId);
        const qty = Math.max(1, Math.round(gift.amount));
        if (item) {
          next.inventory = {
            ...next.inventory,
            [item.id]: (next.inventory[item.id] ?? 0) + qty,
          };
          summary = `+${qty}x ${item.name}`;
        }
      } else {
        summary = gift.title;
      }

      if (next.phone) {
        next.phone = {
          ...next.phone,
          notifications: [
            {
              id: `gift_${gift.id}`,
              title: gift.title,
              body: gift.message || summary,
              kind: gift.giftType === 'message' ? ('message' as const) : ('system' as const),
              timeLabel: hud.timeLabel || '12:00',
              read: false,
            },
            ...next.phone.notifications,
          ].slice(0, 30),
        };
      }
      return next;
    });
    return summary;
  };

  const handleSignInGoogleAccount = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setCanTryRedirect(false);
    try {
      await signInWithGoogleForSupport();
    } catch (err) {
      const details = formatGoogleAuthError(err);
      if (!details.silent) {
        setAuthError(details.message);
        setCanTryRedirect(details.canTryRedirect);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignInGoogleRedirectAccount = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogleRedirectForSupport();
    } catch (err) {
      const details = formatGoogleAuthError(err);
      setAuthError(details.message);
      setAuthBusy(false);
    }
  };

  const handleSignOutGoogleAccount = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutSupportAuth();
    } catch {
      setAuthError('Çıkış yapılırken bir sorun oluştu.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleClaimGift = async (gift: CloudPlayerGift) => {
    if (claimingGiftId) return;
    setClaimingGiftId(gift.id);
    try {
      // Mark claimed in Firestore FIRST to prevent double-claiming
      await claimPlayerGiftInCloud(gift.id);
      const summary = applyGiftRewardLocally(gift);
      setUnclaimedGifts((prev) => prev.filter((g) => g.id !== gift.id));
      engineRef.current?.audio.playUiClick();
      setGiftToast(`Alındı: ${summary}`);
    } catch {
      setGiftToast('Hediye alınamadı. İnternet bağlantını kontrol edip tekrar dene.');
    } finally {
      setClaimingGiftId(null);
    }
  };

  const handleClaimAllGifts = async () => {
    if (claimingGiftId || unclaimedGifts.length === 0) return;
    let claimedCount = 0;
    for (const gift of [...unclaimedGifts]) {
      setClaimingGiftId(gift.id);
      try {
        await claimPlayerGiftInCloud(gift.id);
        applyGiftRewardLocally(gift);
        setUnclaimedGifts((prev) => prev.filter((g) => g.id !== gift.id));
        claimedCount += 1;
      } catch {
        break;
      }
    }
    setClaimingGiftId(null);
    if (claimedCount > 0) {
      engineRef.current?.audio.playUiClick();
      setGiftToast(`${claimedCount} hediye/mesaj hesabına aktarıldı!`);
    } else {
      setGiftToast('Hediyeler alınamadı. Bağlantını kontrol et.');
    }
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

  const handleSelectBike = (bikeId: string) => {
    const latest = getLatestSave();
    if (!latest.ownedBikeIds.includes(bikeId)) return;
    commitSave((s) => ({ ...s, activeBikeId: bikeId }));
  };

  const handleBuyBike = (bikeId: string, price: number): boolean => {
    const latest = getLatestSave();
    const cost = price;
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
    const effectiveCost = cost;
    if (latest.money < effectiveCost) return false;
    engineRef.current?.audio.playCashRegister();
    commitSave((s) => {
      const baseNext = {
        ...s,
        money: s.money - effectiveCost,
        bikeModsById: { ...s.bikeModsById, [bikeId]: newMods },
      };
      const rewarded = s.starterQuestRewardedSteps ?? [];
      if ((s.starterQuestStep ?? 0) === 4 && !rewarded.includes(5)) {
        const xpRes = applyXpGain(
          {
            ...baseNext,
            money: baseNext.money + 500,
            starterQuestStep: 5,
            starterQuestRewardedSteps: [...rewarded, 5],
          },
          120
        );
        return xpRes.next;
      }
      return baseNext;
    });
    return true;
  };

  const handleSaveClothing = (
    cfg: ClothingConfig,
    cost: number,
    unlockedIds?: string[]
  ): boolean => {
    const latest = getLatestSave();
    const effectiveCost = cost;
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
    if (latest.level < house.requiredLevel) return false;
    const effectiveCost = price;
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
    const cost = 100;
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
    const effectiveCost = cost;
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
    const effectiveCost = price;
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
    const effectiveCost = price;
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
    const effectiveCost = price;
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
    const effectiveCost = price;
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
    const price = item.price;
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
    commitSave((s) => {
      const nextBank = Math.max(0, (s.bankBalance ?? 0) + amount);
      const p = s.phone;
      return {
        ...s,
        money: Math.max(0, s.money - amount),
        bankBalance: nextBank,
        npcQuestFlags: { ...(s.npcQuestFlags ?? {}), atm_deposited: true },
        phone: p
          ? {
              ...p,
              bankTransactions: [
                {
                  id: `dep_${Date.now()}`,
                  kind: 'deposit' as const,
                  amount,
                  note: 'Para Yatırma',
                  timeLabel: hud.timeLabel || '12:00',
                  balanceAfter: nextBank,
                },
                ...p.bankTransactions,
              ].slice(0, 40),
            }
          : p,
      };
    });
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
    commitSave((s) => {
      const nextBank = Math.max(0, (s.bankBalance ?? 0) - amount);
      const p = s.phone;
      return {
        ...s,
        money: Math.max(0, s.money + amount),
        bankBalance: nextBank,
        phone: p
          ? {
              ...p,
              bankTransactions: [
                {
                  id: `wdr_${Date.now()}`,
                  kind: 'withdraw' as const,
                  amount,
                  note: 'Para Çekme',
                  timeLabel: hud.timeLabel || '12:00',
                  balanceAfter: nextBank,
                },
                ...p.bankTransactions,
              ].slice(0, 40),
            }
          : p,
      };
    });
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
    const charge = owned ? 0 : cost;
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

  const pushBankTx = (s: SaveData, kind: BankTransaction['kind'], amount: number, note: string) => {
    if (!s.phone) return undefined;
    const tx: BankTransaction = {
      id: `${kind}_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      kind,
      amount,
      note,
      timeLabel: hud.timeLabel || '12:00',
      balanceAfter: s.bankBalance ?? 0,
    };
    return {
      ...s.phone,
      bankTransactions: [tx, ...(s.phone.bankTransactions ?? [])].slice(0, 40),
    };
  };

  const handleBuyBusiness = (businessId: string) => {
    const spec = BUSINESSES.find((b) => b.id === businessId);
    if (!spec) return;
    if (saveDataRef.current.level < spec.requiredLevel) {
      engineRef.current?.notify(`Bu işletme için Lv.${spec.requiredLevel} gerekiyor.`, 'warn');
      return;
    }
    if ((saveDataRef.current.ownedBusinessIds ?? []).includes(spec.id)) return;
    if (saveDataRef.current.money < spec.price) {
      engineRef.current?.notify('Yetersiz bakiye.', 'warn');
      return;
    }
    commitSave(settleEmpireIncome);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'business', -spec.price, `Satın alım: ${spec.name}`);
      return {
        ...s,
        money: s.money - spec.price,
        ownedBusinessIds: [...(s.ownedBusinessIds ?? []), spec.id],
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify(`${spec.name} satın alındı!`, 'success');
  };

  const pendingEmpireIncome = (sNow: SaveData, now: number): number => {
    const owned = sNow.ownedBusinessIds ?? [];
    const turf = sNow.turfControl ?? {};
    const bizBase = BUSINESSES.filter((b) => owned.includes(b.id)).reduce((sum, b) => sum + b.incomePerCycle, 0);
    const turfBase = TURF_DISTRICTS.filter((d) => turf[d.id]?.owner === 'player').reduce((sum, d) => sum + d.incomePerCycle, 0);
    const career = CAREER_PATHS.find((c) => c.id === (sNow.careerPath ?? 'resident')) ?? CAREER_PATHS[0];
    const evt = getActiveNeighborhoodEvent(hud.dayNumber, hud.weatherLabel);
    const gangBonus = sNow.gang ? 1 + (sNow.gang.hqLevel - 1) * 0.1 + sNow.gang.members * 0.015 : 1;
    const perCycle = Math.round((bizBase + turfBase) * career.businessIncomeMult * gangBonus * (1 + evt.businessBonusPct / 100));
    return pendingIncome(perCycle, sNow.businessLastCollectAt, now, BUSINESS_INCOME_CYCLE_SEC);
  };

  /** Geliri değiştiren her işlemden önce çağrılır: birikeni eski oranla öder, sayacı sıfırlar. */
  const settleEmpireIncome = (s: SaveData): SaveData => {
    const now = Date.now();
    const total = pendingEmpireIncome(s, now);
    const nextPhone = total > 0 ? pushBankTx(s, 'business', total, 'İşletme & Bölge Tahsilatı') : undefined;
    return {
      ...s,
      money: s.money + total,
      totalBusinessEarned: (s.totalBusinessEarned ?? 0) + total,
      businessLastCollectAt: now,
      ...(nextPhone ? { phone: nextPhone } : {}),
    };
  };

  const handleCollectEmpireIncome = () => {
    const total = pendingEmpireIncome(saveDataRef.current, Date.now());
    if (total <= 0) {
      engineRef.current?.notify('Henüz toplanacak birikmiş gelir yok.', 'info');
      return;
    }
    commitSave(settleEmpireIncome);
    engineRef.current?.audio.playBusinessCollect();
    engineRef.current?.notify(`Pasif gelir toplandı! +${total.toLocaleString('tr-TR')} ₺`, 'success');
  };

  const handleClaimTurf = (districtId: string) => {
    const spec = TURF_DISTRICTS.find((d) => d.id === districtId);
    if (!spec) return;
    if (saveDataRef.current.turfControl?.[districtId]?.owner === 'player') return;
    if (saveDataRef.current.money < spec.claimCost) {
      engineRef.current?.notify('Bölgeyi ele geçirmek için yetersiz bakiye.', 'warn');
      return;
    }
    commitSave(settleEmpireIncome);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'turf', -spec.claimCost, `Bölge: ${spec.name}`);
      const res = applyXpGain(
        {
          ...s,
          money: s.money - spec.claimCost,
          reputation: Math.min(1000, (s.reputation ?? 0) + spec.reputationGain),
          turfControl: {
            ...(s.turfControl ?? {}),
            [spec.id]: { owner: 'player', influence: 100, lastClaimedAt: Date.now() },
          },
          ...(nextPhone ? { phone: nextPhone } : {}),
        },
        spec.xpGain
      );
      return res.next;
    });
    engineRef.current?.audio.playTurfClaim();
    engineRef.current?.notify(`${spec.name} artık senin kontrolünde!`, 'success');
  };

  const handleStartHeist = (heistId: string) => {
    const ok = engineRef.current?.startHeist(heistId);
    if (ok) setScreen('playing');
  };

  const handleCreateGang = (name: string, color: string, motto: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      engineRef.current?.notify('Lütfen geçerli bir çete adı gir.', 'warn');
      return;
    }
    if (saveDataRef.current.money < 1500) {
      engineRef.current?.notify('Çete kurmak için 1.500 ₺ gerekli.', 'warn');
      return;
    }
    commitSave(settleEmpireIncome);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'gang', -1500, `Çete Kuruluş: ${trimmed}`);
      return {
        ...s,
        money: s.money - 1500,
        gang: {
          name: trimmed,
          color,
          motto: motto.trim() || 'Mahalle bizim.',
          members: 3,
          hqLevel: 1,
          foundedAt: Date.now(),
        },
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playTurfClaim();
    engineRef.current?.notify(`${trimmed} çetesi kuruldu!`, 'success');
  };

  const handleRecruitGangMember = () => {
    const gang = saveDataRef.current.gang;
    if (!gang || gang.members >= GANG_MAX_MEMBERS) return;
    if (saveDataRef.current.money < GANG_RECRUIT_COST) {
      engineRef.current?.notify('Yetersiz bakiye.', 'warn');
      return;
    }
    commitSave(settleEmpireIncome);
    commitSave((s) => {
      if (!s.gang) return s;
      const nextPhone = pushBankTx(s, 'gang', -GANG_RECRUIT_COST, 'Yeni Çete Üyesi');
      return {
        ...s,
        money: s.money - GANG_RECRUIT_COST,
        gang: { ...s.gang, members: s.gang.members + 1 },
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify('Yeni üye ekibe katıldı!', 'success');
  };

  const handleUpgradeGangHq = () => {
    const gang = saveDataRef.current.gang;
    if (!gang || gang.hqLevel >= 5) return;
    const cost = GANG_HQ_UPGRADE_COSTS[gang.hqLevel];
    if (saveDataRef.current.money < cost) {
      engineRef.current?.notify('Karargah geliştirme için yetersiz bakiye.', 'warn');
      return;
    }
    commitSave(settleEmpireIncome);
    commitSave((s) => {
      if (!s.gang) return s;
      const nextPhone = pushBankTx(s, 'gang', -cost, `Karargah Sv.${s.gang.hqLevel + 1}`);
      return {
        ...s,
        money: s.money - cost,
        gang: { ...s.gang, hqLevel: s.gang.hqLevel + 1 },
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playMissionSuccess();
    engineRef.current?.notify('Çete karargahı yükseltildi!', 'success');
  };

  const handleTakeLoan = (amount: number) => {
    if (saveDataRef.current.loan) {
      engineRef.current?.notify('Önce mevcut kredini kapatmalısın.', 'warn');
      return;
    }
    const totalDebt = Math.round(amount * 1.12);
    const installment = Math.ceil(totalDebt / 5);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'loan', amount, `Kredi Çekimi (${amount} ₺)`);
      return {
        ...s,
        money: s.money + amount,
        loan: {
          principal: amount,
          remaining: totalDebt,
          interestRatePct: 12,
          takenAtDay: hud.dayNumber,
          installmentAmount: installment,
        },
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify(`${amount.toLocaleString('tr-TR')} ₺ kredi hesabına geçti.`, 'success');
  };

  const handlePayLoan = (amount: number) => {
    const loan = saveDataRef.current.loan;
    if (!loan) return;
    const pay = Math.min(amount, loan.remaining);
    if (saveDataRef.current.money < pay) {
      engineRef.current?.notify('Ödeme için yetersiz bakiye.', 'warn');
      return;
    }
    commitSave((s) => {
      if (!s.loan) return s;
      const nextRem = Math.max(0, s.loan.remaining - pay);
      const nextPhone = pushBankTx(s, 'loan_pay', -pay, nextRem === 0 ? 'Kredi Kapatıldı' : 'Kredi Taksiti');
      return {
        ...s,
        money: s.money - pay,
        loan: nextRem === 0 ? null : { ...s.loan, remaining: nextRem },
        ...(nextPhone ? { phone: nextPhone } : {}),
      };
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify(`Kredi ödemesi yapıldı (-${pay.toLocaleString('tr-TR')} ₺).`, 'success');
  };

  const handleSelectCareer = (careerId: CareerPathId) => {
    commitSave((s) => ({ ...settleEmpireIncome(s), careerPath: careerId }));
    const spec = CAREER_PATHS.find((c) => c.id === careerId);
    engineRef.current?.notify(`Kariyer seçildi: ${spec?.name ?? careerId}`, 'info');
  };

  const handleCompleteJob = (jobId: string) => {
    const job = JOB_GIGS.find((j) => j.id === jobId);
    if (!job) return;
    const last = saveDataRef.current.jobCooldowns?.[job.id] ?? 0;
    if ((Date.now() - last) / 1000 < job.cooldownSec) return;
    if (hud.energy < job.energyCost) {
      engineRef.current?.notify('Bu iş için enerjin yetersiz.', 'warn');
      return;
    }
    const career = CAREER_PATHS.find((c) => c.id === (saveDataRef.current.careerPath ?? 'resident')) ?? CAREER_PATHS[0];
    const evt = getActiveNeighborhoodEvent(hud.dayNumber, hud.weatherLabel);
    const pay = Math.round(job.rewardMoney * career.jobRewardMult * (1 + evt.jobBonusPct / 100));
    engineRef.current?.spendEnergy(job.energyCost);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'job', pay, `İş: ${job.title}`);
      const res = applyXpGain(
        {
          ...s,
          money: s.money + pay,
          reputation: Math.min(1000, (s.reputation ?? 0) + job.reputationGain),
          totalJobsEarned: (s.totalJobsEarned ?? 0) + pay,
          jobCooldowns: { ...(s.jobCooldowns ?? {}), [job.id]: Date.now() },
          ...(nextPhone ? { phone: nextPhone } : {}),
        },
        job.rewardXp
      );
      return res.next;
    });
    engineRef.current?.audio.playCashRegister();
    engineRef.current?.notify(`${job.title} tamamlandı! +${pay} ₺ · +${job.rewardXp} XP`, 'success');
  };

  const handleStartActivity = (kind: 'fish' | 'penalty'): number => {
    const key = `activity_${kind}`;
    const now = Date.now();
    const left = cooldownLeftSec(getLatestSave().jobCooldowns?.[key], ACTIVITY_COOLDOWN_SEC[kind], now);
    if (left > 0) return left;
    commitSave((s) => ({ ...s, jobCooldowns: { ...(s.jobCooldowns ?? {}), [key]: now } }));
    return 0;
  };

  const handleActivityReward = (
    rawMoney: number,
    xp: number,
    label: string,
    kind: 'fish' | 'penalty' | 'blackjack'
  ) => {
    const career = CAREER_PATHS.find((c) => c.id === (saveDataRef.current.careerPath ?? 'resident')) ?? CAREER_PATHS[0];
    const evt = getActiveNeighborhoodEvent(hud.dayNumber, hud.weatherLabel);
    const mult = activityMultiplier(kind, rawMoney, career.activityRewardMult, evt.fishBonusPct);
    const finalMoney = Math.round(rawMoney * mult);
    commitSave((s) => {
      const nextPhone = pushBankTx(s, 'activity', finalMoney, label);
      const res = applyXpGain(
        {
          ...s,
          money: Math.max(0, s.money + finalMoney),
          fishCaughtCount: kind === 'fish' ? (s.fishCaughtCount ?? 0) + 1 : s.fishCaughtCount,
          activitiesWon: finalMoney > 0 ? (s.activitiesWon ?? 0) + 1 : s.activitiesWon,
          totalActivitiesEarned:
            finalMoney > 0 ? (s.totalActivitiesEarned ?? 0) + finalMoney : s.totalActivitiesEarned,
          ...(nextPhone ? { phone: nextPhone } : {}),
        },
        xp
      );
      return res.next;
    });
    if (finalMoney > 0) {
      engineRef.current?.audio.playCashRegister();
    }
  };

  const handleManualSave = () => {
    engineRef.current?.forceSave();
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
          onUserGesture={() => introMusicRef.current?.start()}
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
            ownedHouseIds={saveData.ownedHouseIds}
            customWaypoint={customWaypoint}
            pendingUpdateVersion={pendingUpdate?.version ?? null}
            onOpenUpdateCenter={openChangelog}
            onTogglePhotoMode={() => engineRef.current?.togglePhotoMode()}
            onOpenMenu={(next) => openModalFrom('playing', next)}
            onOpenMap={() => openModalFrom('playing', 'map')}
            onClearWaypoint={() => setCustomWaypoint(null)}
            onCancelMission={() => engineRef.current?.cancelMission()}
            onAcceptDynamicEvent={(missionId) => engineRef.current?.startMission(missionId)}
            characterCardOpen={characterCardOpen}
            onToggleCharacterCard={() => setCharacterCardOpen((prev) => !prev)}
            onRespawn={() => engineRef.current?.respawnPlayer()}
            onWhistle={() => engineRef.current?.triggerWhistle()}
            onOpenPhone={() => setPhoneOpen(true)}
            unreadMessages={
              (saveData.phone?.messages ?? []).filter((m) => m.sender === 'them' && !m.read).length
            }
            onCancelMotoTaxi={() => engineRef.current?.cancelMotoTaxi()}
            incomingCall={incomingCall}
            onAnswerIncomingCall={() => setPhoneOpen(true)}
            onDeclineIncomingCall={() => setIncomingCall(null)}
            onPayBail={() => engineRef.current?.payBail()}
            onCancelHeist={() => engineRef.current?.cancelHeist()}
          />
          {!hud.photoMode && (
            <MobileControls
              onBike={hud.onBike}
              nearBike={hud.nearBike}
              isSmoking={Boolean(hud.isSmoking)}
              isAeroTuck={Boolean(hud.isAeroTuck)}
              headlightOn={hud.headlightOn}
              cameraMode={hud.cameraMode}
              hasInteraction={Boolean(hud.interaction)}
              interactionLabel={hud.interaction?.actionLabel ?? 'Etkileşim'}
              steeringControlStyle={saveData.settings.steeringControlStyle}
              onTouchInput={(partial) => engineRef.current?.setTouchInput(partial)}
              onAction={(act) => engineRef.current?.triggerMobileAction(act)}
              onOpenPhone={() => setPhoneOpen(true)}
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
                <div className="grid grid-cols-2 gap-1.5">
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
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'empire')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-orange-400/35 bg-orange-950/45 px-2 font-semibold text-orange-200 text-[11px] hover:bg-orange-900/55"
                  >
                    <Building2 className="h-3.5 w-3.5 text-orange-300 shrink-0" />
                    <span className="truncate">Yönetim</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModalFrom('playing', 'activities')}
                    className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-950/45 px-2 font-semibold text-cyan-200 text-[11px] hover:bg-cyan-900/55"
                  >
                    <Fish className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                    <span className="truncate">Aktivite</span>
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
          money={saveData.money}
          pendingUpdateVersion={pendingUpdate?.version ?? null}
          playerId={saveData.playerId ?? ''}
          authUser={authUser}
          playerProfile={playerProfile}
          unclaimedGifts={unclaimedGifts}
          authBusy={authBusy}
          authError={authError}
          canTryRedirect={canTryRedirect}
          claimingGiftId={claimingGiftId}
          onSignInGoogle={() => void handleSignInGoogleAccount()}
          onSignInGoogleRedirect={() => void handleSignInGoogleRedirectAccount()}
          onSignOutGoogle={() => void handleSignOutGoogleAccount()}
          onClaimGift={(gift) => void handleClaimGift(gift)}
          onClaimAllGifts={() => void handleClaimAllGifts()}
          onOpenAdminPanel={() => setAdminPanelOpen(true)}
          onOpenUpdateCenter={openChangelog}
          onOpenSupport={() => setSupportOpen(true)}
          onReturnToMenu={() => setScreen('title')}
          onClose={() => setScreen(modalOrigin)}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
          onManualSave={handleManualSave}
        />
      )}

      {/* MAHALLE YÖNETİMİ (EMPIRE) MODAL */}
      {screen === 'empire' && (
        <MahalleEmpireModal
          save={saveData}
          currentEnergy={hud.energy}
          dayNumber={hud.dayNumber}
          weatherLabel={hud.weatherLabel}
          onClose={() => setScreen(modalOrigin)}
          onBuyBusiness={handleBuyBusiness}
          onCollectIncome={handleCollectEmpireIncome}
          onClaimTurf={handleClaimTurf}
          onStartHeist={handleStartHeist}
          onCreateGang={handleCreateGang}
          onRecruitGangMember={handleRecruitGangMember}
          onUpgradeGangHq={handleUpgradeGangHq}
          onTakeLoan={handleTakeLoan}
          onPayLoan={handlePayLoan}
          onSelectCareer={handleSelectCareer}
          onCompleteJob={handleCompleteJob}
          onSetWaypoint={(x, z, label) => {
            setCustomWaypoint({ id: `wp_${Date.now()}`, x, z, label, kind: 'poi' });
            engineRef.current?.setCustomWaypoint({ x, z, label });
            setScreen('playing');
          }}
          onManualSave={handleManualSave}
        />
      )}

      {/* MAHALLE AKTİVİTELERİ MODAL */}
      {screen === 'playing' && hud.heistStory && (
        <HeistOverlay
          heist={hud.heistStory}
          onPick={(ok) => engineRef.current?.resolveHeistPick(ok)}
          onCancelPick={() => engineRef.current?.cancelHeistPick()}
          onDialog={(accept) => engineRef.current?.advanceHeistDialog(accept)}
          onCloseDialog={() => engineRef.current?.closeHeistDialog()}
        />
      )}

      {screen === 'activities' && (
        <ActivitiesModal
          money={saveData.money}
          weatherLabel={hud.weatherLabel}
          onClose={() => setScreen(modalOrigin)}
          onReward={handleActivityReward}
          onStartActivity={handleStartActivity}
        />
      )}

      {adminPanelOpen && isSupportAdmin(authUser) && (
        <PlayerAdminModal authUser={authUser} onClose={() => setAdminPanelOpen(false)} />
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
          autoUpdateBlocked={autoUpdateBlocked}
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

      {screen === 'playing' && taxiOffer && (
        <MotoTaxiModal
          offer={taxiOffer}
          onAccept={(offer) => {
            engineRef.current?.acceptMotoTaxiOffer(offer);
            setTaxiOffer(null);
          }}
          onDecline={() => setTaxiOffer(null)}
        />
      )}

      {screen === 'playing' && defneOpen && saveData.defne && (
        <DefneDialogModal
          defne={saveData.defne}
          defneOnBike={Boolean(hud.defneOnBike)}
          onChoice={(choiceId, _reply, scoreGain, mood) => {
            commitSave((s) => {
              const cur = s.defne!;
              const nextScore = Math.min(100, cur.score + scoreGain);
              const nextStage =
                nextScore >= 85
                  ? 'sevgili'
                  : nextScore >= 68
                    ? 'bulusma'
                    : nextScore >= 52
                      ? 'ozel_sohbet'
                      : nextScore >= 34
                        ? 'yakinlasma'
                        : nextScore >= 16
                          ? 'arkadaslik'
                          : 'ilk_tanisma';
              return {
                ...s,
                defne: {
                  ...cur,
                  met: true,
                  score: nextScore,
                  stage: nextStage,
                  talkCount: cur.talkCount + 1,
                  lastChoiceId: choiceId,
                  lastInteractionDay: hud.dayNumber,
                  mood,
                },
              };
            });
          }}
          onAskNumber={() => {
            commitSave((s) => {
              const cur = s.defne!;
              if (cur.score < 22 || cur.hasPhoneNumber) return s;
              const p = s.phone!;
              const hasContact = p.contacts.some((c) => c.id === 'defne');
              const contacts = hasContact
                ? p.contacts
                : [
                    {
                      id: 'defne',
                      name: 'Defne',
                      role: 'Sahaf & Çiçekçi',
                      number: '0534 412 88 21',
                      avatarColor: '#059669',
                      isDefne: true,
                    },
                    ...p.contacts,
                  ];
              return {
                ...s,
                defne: { ...cur, hasPhoneNumber: true },
                phone: {
                  ...p,
                  contacts,
                  messages: [
                    ...p.messages,
                    {
                      id: `defne_num_${Date.now()}`,
                      contactId: 'defne',
                      sender: 'them' as const,
                      text: 'Selam Cemil, bu benim numaram. Müsait olduğunda yazabilirsin :)',
                      timeLabel: hud.timeLabel || '12:00',
                      read: false,
                      timestamp: Date.now(),
                    },
                  ],
                  notifications: [
                    {
                      id: `notif_defne_${Date.now()}`,
                      title: 'Yeni Kişi: Defne',
                      body: 'Defne telefon numarasını paylaştı! Rehber ve Mesajlar’dan ulaşabilirsin.',
                      kind: 'defne' as const,
                      timeLabel: hud.timeLabel || '12:00',
                      read: false,
                    },
                    ...p.notifications,
                  ],
                },
              };
            });
            engineRef.current?.audio.playUiClick();
          }}
          onInviteDate={(spotId) => {
            engineRef.current?.moveDefneToDateSpot(spotId);
            commitSave((s) => {
              const cur = s.defne!;
              const nextScore = Math.min(100, cur.score + 10);
              const nextStage =
                nextScore >= 85
                  ? 'sevgili'
                  : nextScore >= 68
                    ? 'bulusma'
                    : nextScore >= 52
                      ? 'ozel_sohbet'
                      : nextScore >= 34
                        ? 'yakinlasma'
                        : nextScore >= 16
                          ? 'arkadaslik'
                          : 'ilk_tanisma';
              return {
                ...s,
                defne: {
                  ...cur,
                  score: nextScore,
                  stage: nextStage,
                  datesCompleted: cur.datesCompleted + 1,
                  activeDateSpotId: spotId,
                  mood: 'romantik',
                },
              };
            });
            setDefneOpen(false);
          }}
          onToggleRide={() => {
            const mounted = engineRef.current?.toggleDefneBikeRide() ?? false;
            if (mounted) {
              commitSave((s) => {
                const cur = s.defne!;
                const nextScore = Math.min(100, cur.score + 6);
                return {
                  ...s,
                  defne: { ...cur, score: nextScore, ridesCompleted: cur.ridesCompleted + 1 },
                };
              });
            }
            setDefneOpen(false);
          }}
          onClose={() => setDefneOpen(false)}
        />
      )}

      {screen === 'playing' && phoneOpen && saveData.phone && saveData.defne && (
        <PhoneModal
          phone={saveData.phone}
          money={saveData.money}
          bankBalance={saveData.bankBalance ?? 0}
          timeLabel={hud.timeLabel}
          dayNumber={hud.dayNumber}
          defne={saveData.defne}
          hud={hud}
          incomingCall={incomingCall}
          onClose={() => setPhoneOpen(false)}
          onSendMessage={(contactId, text) => {
            const timeLabel = hud.timeLabel || '12:00';
            commitSave((s) => {
              const p = s.phone!;
              const newMsgs = [
                ...p.messages,
                {
                  id: `m_me_${Date.now()}`,
                  contactId,
                  sender: 'me' as const,
                  text,
                  timeLabel,
                  read: true,
                  timestamp: Date.now(),
                },
              ];
              let nextDefne = s.defne!;
              if (contactId === 'defne') {
                const lower = text.toLowerCase();
                const lastSpotLabel = nextDefne.activeDateSpotId
                  ? DEFNE_PROFILE.dateSpots.find((sp) => sp.id === nextDefne.activeDateSpotId)?.label
                  : null;
                let replyText =
                  nextDefne.stage === 'sevgili'
                    ? 'Senden mesaj gelince hemen yüzüm gülüyor Cemil. Birazdan buluşalım mı?'
                    : 'Mesajını aldım Cemil, çok teşekkür ederim. Müsait olunca görüşelim!';
                if (lower.includes('sahil') || lower.includes('motor')) {
                  replyText =
                    nextDefne.ridesCompleted > 0
                      ? 'Geçen motor gezimiz çok güzeldi! Yine sahile inelim, ben hazırım.'
                      : 'Motorla sahile inme fikri harika! Hazırlanınca haber ver.';
                } else if (lower.includes('kitap') || lower.includes('çiçek')) {
                  replyText = 'Bugün yeni papatyalar ve klasik romanlar geldi, uğrarsan sana da ayırdım.';
                } else if (lower.includes('buluş') || lower.includes('kahve') || lower.includes('çay')) {
                  replyText = lastSpotLabel
                    ? `${lastSpotLabel} geçen sefer harikaydı, istersen yine orada oturalım!`
                    : 'Park yakınındaki çay bahçesi sakin oluyor, orada buluşabiliriz.';
                } else if (lower.includes('nasıl') || lower.includes('düşün')) {
                  replyText = 'Ben iyiyim, senin yazman daha da iyi etti. Sen nasılsın?';
                }
                const nextScore = Math.min(100, nextDefne.score + 4);
                const nextStage =
                  nextScore >= 85
                    ? 'sevgili'
                    : nextScore >= 68
                      ? 'bulusma'
                      : nextScore >= 52
                        ? 'ozel_sohbet'
                        : nextScore >= 34
                          ? 'yakinlasma'
                          : nextScore >= 16
                            ? 'arkadaslik'
                            : 'ilk_tanisma';
                nextDefne = { ...nextDefne, score: nextScore, stage: nextStage, mood: 'mutlu' };
                newMsgs.push({
                  id: `m_defne_${Date.now() + 1}`,
                  contactId: 'defne',
                  sender: 'them' as const,
                  text: replyText,
                  timeLabel,
                  read: true,
                  timestamp: Date.now() + 200,
                });
              } else if (contactId === 'sofor_ahmet') {
                newMsgs.push({
                  id: `m_ahmet_${Date.now() + 1}`,
                  contactId,
                  sender: 'them' as const,
                  text: 'Eyvallah Cemil, taksi durağında bekliyorum. Motorlu taksi için uğraman yeterli!',
                  timeLabel,
                  read: true,
                  timestamp: Date.now() + 200,
                });
              }
              return {
                ...s,
                defne: nextDefne,
                phone: { ...p, messages: newMsgs.slice(-120) },
              };
            });
          }}
          onMarkThreadRead={(contactId) => {
            commitSave((s) => ({
              ...s,
              phone: {
                ...s.phone!,
                messages: s.phone!.messages.map((m) =>
                  m.contactId === contactId ? { ...m, read: true } : m
                ),
              },
            }));
          }}
          onMarkAllNotifsRead={() => {
            commitSave((s) => ({
              ...s,
              phone: {
                ...s.phone!,
                notifications: s.phone!.notifications.map((n) => ({ ...n, read: true })),
              },
            }));
          }}
          onBankDeposit={(amt) => void handleAtmDeposit(amt)}
          onBankWithdraw={(amt) => void handleAtmWithdraw(amt)}
          onCapturePhoto={() => {
            const dataUrl = engineRef.current?.capturePhonePhoto();
            if (!dataUrl) return;
            commitSave((s) => ({
              ...s,
              phone: {
                ...s.phone!,
                gallery: [
                  {
                    id: `ph_${Date.now()}`,
                    dataUrl,
                    caption: hud.onBike ? 'Motor Sürüşü' : 'Mahalle Hatırası',
                    timeLabel: hud.timeLabel || '12:00',
                    createdAt: Date.now(),
                  },
                  ...s.phone!.gallery,
                ].slice(0, 12),
              },
            }));
            engineRef.current?.audio.playUiClick();
          }}
          onDeletePhoto={(photoId) => {
            commitSave((s) => ({
              ...s,
              phone: {
                ...s.phone!,
                gallery: s.phone!.gallery.filter((g) => g.id !== photoId),
              },
            }));
          }}
          onSetWaypoint={(x, z, label) => {
            setCustomWaypoint({ id: `wp_${Date.now()}`, x, z, label, kind: 'custom' });
            engineRef.current?.setCustomWaypoint({ x, z, label });
            setPhoneOpen(false);
          }}
          onRecordCall={(contactId, name, direction, durationSec) => {
            commitSave((s) => ({
              ...s,
              phone: {
                ...s.phone!,
                recentCalls: [
                  {
                    id: `call_${Date.now()}`,
                    contactId,
                    name,
                    direction,
                    durationSec,
                    timeLabel: hud.timeLabel || '12:00',
                  },
                  ...s.phone!.recentCalls,
                ].slice(0, 20),
              },
            }));
          }}
          onClearIncomingCall={() => setIncomingCall(null)}
          onOpenEmpire={() => {
            setPhoneOpen(false);
            openModalFrom('playing', 'empire');
          }}
          onOpenActivities={() => {
            setPhoneOpen(false);
            openModalFrom('playing', 'activities');
          }}
        />
      )}

      {/* Live gift notification toast */}
      {giftToast && !isAccountBanned && (
        <div className="fixed top-4 left-1/2 z-40 -translate-x-1/2 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-slate-950 px-4 py-2.5 text-xs font-bold text-amber-200 shadow-2xl">
          <Gift className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{giftToast}</span>
          <button
            type="button"
            onClick={() => setGiftToast(null)}
            className="ml-1 text-[10px] font-semibold text-slate-400 hover:text-white"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Full-screen account suspension overlay */}
      {isAccountBanned && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-rose-500/50 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-950/70 text-rose-400">
              <Ban className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-white">Hesap Askıya Alındı</h2>
              <p className="font-mono-num text-xs font-bold text-amber-300">
                {playerProfile?.playerId ?? saveData.playerId}
              </p>
            </div>
            <p className="rounded-xl border border-rose-500/30 bg-slate-950 px-4 py-3 text-xs text-rose-100">
              {playerProfile?.banReason || 'Hesabın yönetici tarafından geçici olarak askıya alındı.'}
            </p>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleSignOutGoogleAccount()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              Çıkış Yap
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
