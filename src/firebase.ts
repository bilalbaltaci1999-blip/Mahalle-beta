import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { SupportReport } from './game/errorReporter';
import { generatePlayerId, normalizePlayerId } from './game/storage';

export const ADMIN_EMAIL = 'bilallalalala734@gmail.com';

export const ALLOWED_REPORT_CATEGORIES = [
  'Donma / Kasma',
  'Ses / Efekt',
  '3D / Görüntü',
  'Kayıt / Görev',
  'Kontroller',
  'Diğer',
] as const;

export type ReportStatus = 'open' | 'reviewing' | 'resolved';

export type PlayerAccountStatus = 'active' | 'warned' | 'banned';

export type PlayerGiftType =
  | 'money'
  | 'xp'
  | 'bike'
  | 'market_item'
  | 'bird_feed'
  | 'message';

export interface CloudPlayerProfile {
  playerId: string;
  ownerUid: string;
  playerName: string;
  level: number;
  money: number;
  bankBalance: number;
  activeBikeId: string;
  ownedBikeCount: number;
  status: PlayerAccountStatus;
  banReason: string;
  adminNote: string;
  lastSeenAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudPlayerGift {
  id: string;
  recipientPlayerId: string;
  recipientUid: string;
  senderEmail: string;
  giftType: PlayerGiftType;
  itemId: string;
  amount: number;
  title: string;
  message: string;
  claimed: boolean;
  claimedAtMs: number | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlayerSyncInput {
  playerName: string;
}

export interface ResolvedPlayerResult {
  playerId: string;
  profile: CloudPlayerProfile;
  restoredFromCloud: boolean;
}

export interface AdminSendGiftInput {
  recipientPlayerId: string;
  giftType: PlayerGiftType;
  itemId: string;
  amount: number;
  title: string;
  message: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export interface CloudSupportReportRecord {
  id: string;
  ticketId: string;
  ownerUid: string;
  ownerEmail: string;
  category: string;
  message: string;
  contact: string;
  appVersion: string;
  screen: string;
  graphicsQuality: string;
  deviceInfo: string;
  errorLogsSummary: string;
  logCount: number;
  status: ReportStatus;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GoogleAuthErrorDetails {
  code: string;
  message: string;
  canTryRedirect: boolean;
  silent?: boolean;
}

const app: FirebaseApp = initializeApp(firebaseConfig);

// Always bind explicitly to the provisioned database ID (never rely on default).
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);
try {
  auth.languageCode = 'tr';
} catch {
  // Ignore in restricted WebView environments
}

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

let connectionTested = false;
let persistencePromise: Promise<void> | null = null;
let signInInFlight = false;
let redirectChecked = false;

async function ensureAuthPersistence(): Promise<void> {
  if (!persistencePromise) {
    persistencePromise = (async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        try {
          await setPersistence(auth, browserSessionPersistence);
        } catch {
          try {
            await setPersistence(auth, inMemoryPersistence);
          } catch {
            // Keep default Firebase Auth persistence behavior
          }
        }
      }
    })();
  }
  await persistencePromise;
}

export function extractAuthErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code ?? 'unknown');
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : 'unknown';
}

export function formatGoogleAuthError(error: unknown): GoogleAuthErrorDetails {
  const code = extractAuthErrorCode(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'Giriş penceresi kapatıldı. Hazır olduğunda tekrar deneyebilirsin.',
        canTryRedirect: true,
        silent: true,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Önceki giriş penceresi iptal edildi. Lütfen tek kez dokun.',
        canTryRedirect: false,
        silent: true,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Tarayıcı açılır pencereyi engelledi. Açılır pencerelere izin ver veya "Yönlendirmeyle Giriş Yap" düğmesini kullan.',
        canTryRedirect: true,
      };
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return {
        code,
        message: 'Bu görünümde açılır pencere/çerez desteği kısıtlı. Çerezleri aç veya yönlendirmeyle giriş dene.',
        canTryRedirect: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Bu alan adı (${host || 'mevcut site'}) Firebase yetkili alan adlarında kayıtlı değil. Firebase Console → Authentication → Settings → Authorized domains bölümüne eklenmeli.`,
        canTryRedirect: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: 'Google giriş sağlayıcısı Firebase Console üzerinde henüz etkinleştirilmemiş.',
        canTryRedirect: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Ağ bağlantısı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.',
        canTryRedirect: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: 'Google giriş servisi geçici bir hata verdi. Birkaç saniye sonra tekrar dene veya yönlendirmeyle giriş yap.',
        canTryRedirect: true,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message: 'Bu e-posta başka bir giriş yöntemiyle kayıtlı.',
        canTryRedirect: false,
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'Bu Google hesabı devre dışı bırakılmış.',
        canTryRedirect: false,
      };
    case 'auth/invalid-api-key':
      return {
        code,
        message: 'Firebase yapılandırma anahtarı geçersiz görünüyor.',
        canTryRedirect: false,
      };
    default: {
      const suffix = code && code !== 'unknown' ? ` (${code})` : '';
      return {
        code,
        message: `Google girişi tamamlanamadı${suffix}. Tekrar deneyebilir veya yönlendirmeyle giriş yapabilirsin.`,
        canTryRedirect: true,
      };
    }
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Startup connectivity check against the provisioned Firestore database.
 * Permission denial is expected (default-deny rules) and confirms the backend is reachable.
 */
export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      // Live Firestore responded and enforced security rules.
      return true;
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('offline') || code === 'unavailable') {
      console.warn('[Firebase] Çevrimdışı mod veya veritabanına ulaşılamadı.');
      return false;
    }
    return false;
  }
}

export function isSupportAdmin(user: User | null): boolean {
  if (!user) return false;
  return user.emailVerified === true && user.email === ADMIN_EMAIL;
}

export function subscribeSupportAuth(callback: (user: User | null) => void): () => void {
  try {
    void ensureAuthPersistence();
    return onAuthStateChanged(auth, callback, () => {
      callback(null);
    });
  } catch {
    callback(null);
    return () => {};
  }
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  if (redirectChecked) return null;
  redirectChecked = true;
  await ensureAuthPersistence();
  const res = await getRedirectResult(auth);
  return res?.user ?? null;
}

export async function signInWithGoogleForSupport(): Promise<User> {
  if (signInInFlight) {
    throw Object.assign(new Error('Giriş işlemi zaten sürüyor.'), {
      code: 'auth/cancelled-popup-request',
    });
  }
  signInInFlight = true;
  try {
    await ensureAuthPersistence();
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } finally {
    signInInFlight = false;
  }
}

export async function signInWithGoogleRedirectForSupport(): Promise<void> {
  await ensureAuthPersistence();
  await signInWithRedirect(auth, googleProvider);
}

export async function signOutSupportAuth(): Promise<void> {
  await signOut(auth);
}

function sanitizeCategory(raw: string): (typeof ALLOWED_REPORT_CATEGORIES)[number] {
  const trimmed = raw.trim();
  for (const cat of ALLOWED_REPORT_CATEGORIES) {
    if (cat === trimmed) return cat;
  }
  return 'Diğer';
}

function sanitizeTicketId(raw: string): string {
  if (/^MK-[0-9]{6}$/.test(raw)) return raw;
  return `MK-${Math.floor(100000 + Math.random() * 900000)}`;
}

function buildErrorLogsSummary(report: SupportReport): string {
  if (!report.logs || report.logs.length === 0) return '';
  const lines = report.logs.slice(0, 12).map((log) => {
    const t = new Date(log.at).toLocaleTimeString('tr-TR');
    return `[${t}] [${log.severity.toUpperCase()}] (${log.source}): ${log.message}`;
  });
  return lines.join('\n').slice(0, 2400);
}

function parseTimestampMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function mapCloudDoc(id: string, data: Record<string, unknown>): CloudSupportReportRecord {
  return {
    id,
    ticketId: String(data.ticketId ?? 'MK-000000'),
    ownerUid: String(data.ownerUid ?? ''),
    ownerEmail: String(data.ownerEmail ?? ''),
    category: String(data.category ?? 'Diğer'),
    message: String(data.message ?? ''),
    contact: String(data.contact ?? ''),
    appVersion: String(data.appVersion ?? ''),
    screen: String(data.screen ?? ''),
    graphicsQuality: String(data.graphicsQuality ?? ''),
    deviceInfo: String(data.deviceInfo ?? ''),
    errorLogsSummary: String(data.errorLogsSummary ?? ''),
    logCount: typeof data.logCount === 'number' ? data.logCount : 0,
    status:
      data.status === 'reviewing' || data.status === 'resolved'
        ? data.status
        : 'open',
    adminNote: String(data.adminNote ?? ''),
    createdAtMs: parseTimestampMs(data.createdAt),
    updatedAtMs: parseTimestampMs(data.updatedAt),
  };
}

export async function uploadSupportReportToCloud(report: SupportReport): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Buluta göndermek için önce Google ile giriş yap.');
  }
  if (!user.emailVerified) {
    throw new Error('Bulut raporları için doğrulanmış bir Google hesabı gerekli.');
  }

  const ref = doc(collection(db, 'supportReports'));
  const path = `supportReports/${ref.id}`;

  const payload = {
    ticketId: sanitizeTicketId(report.ticketId),
    ownerUid: user.uid,
    ownerEmail: user.email.slice(0, 160),
    category: sanitizeCategory(report.category),
    message: (report.message.trim() || '(Açıklama girilmedi)').slice(0, 1200),
    contact: report.contact.trim().slice(0, 100),
    appVersion: (report.appVersion.trim() || '1.0.0').slice(0, 24),
    screen: (report.screen.trim() || 'unknown').slice(0, 40),
    graphicsQuality: (report.graphicsQuality.trim() || 'auto').slice(0, 24),
    deviceInfo: report.deviceInfo.trim().slice(0, 320),
    errorLogsSummary: buildErrorLogsSummary(report),
    logCount: Math.max(0, Math.min(30, Math.floor(report.logs.length))),
    status: 'open' as const,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMySupportReports(uid: string): Promise<CloudSupportReportRecord[]> {
  const path = 'supportReports';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCloudDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    // Fallback if composite index is still building: filter without orderBy and sort client-side.
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('index')) {
      try {
        const qSimple = query(collection(db, path), where('ownerUid', '==', uid), limit(25));
        const snap = await getDocs(qSimple);
        return snap.docs
          .map((d) => mapCloudDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (retryErr) {
        handleFirestoreError(retryErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSupportReportsForAdmin(): Promise<CloudSupportReportRecord[]> {
  const path = 'supportReports';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCloudDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSupportReportStatus(
  reportId: string,
  nextStatus: ReportStatus,
  adminNote: string
): Promise<void> {
  const path = `supportReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'supportReports', reportId), {
      status: nextStatus,
      adminNote: adminNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupportReportAsAdmin(reportId: string): Promise<void> {
  const path = `supportReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'supportReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizePlayerName(input: PlayerSyncInput): string {
  return (input.playerName || 'Kara Cemil').trim().slice(0, 32) || 'Kara Cemil';
}

function parseOptionalTimestampMs(val: unknown): number | null {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return null;
}

function parsePlayerStatus(val: unknown): PlayerAccountStatus {
  if (val === 'warned' || val === 'banned') return val;
  return 'active';
}

function parseGiftType(val: unknown): PlayerGiftType {
  if (
    val === 'money' ||
    val === 'xp' ||
    val === 'bike' ||
    val === 'market_item' ||
    val === 'bird_feed' ||
    val === 'message'
  ) {
    return val;
  }
  return 'message';
}

function mapPlayerProfileDoc(id: string, data: Record<string, unknown>): CloudPlayerProfile {
  return {
    playerId: normalizePlayerId(String(data.playerId ?? id)) ?? id,
    ownerUid: String(data.ownerUid ?? ''),
    playerName: String(data.playerName ?? 'Oyuncu'),
    level: typeof data.level === 'number' ? data.level : 1,
    money: typeof data.money === 'number' ? data.money : 0,
    bankBalance: typeof data.bankBalance === 'number' ? data.bankBalance : 0,
    activeBikeId: String(data.activeBikeId ?? ''),
    ownedBikeCount: typeof data.ownedBikeCount === 'number' ? data.ownedBikeCount : 0,
    status: parsePlayerStatus(data.status),
    banReason: String(data.banReason ?? ''),
    adminNote: String(data.adminNote ?? ''),
    lastSeenAtMs: parseTimestampMs(data.lastSeenAt),
    createdAtMs: parseTimestampMs(data.createdAt),
    updatedAtMs: parseTimestampMs(data.updatedAt),
  };
}

function mapPlayerGiftDoc(id: string, data: Record<string, unknown>): CloudPlayerGift {
  return {
    id,
    recipientPlayerId: String(data.recipientPlayerId ?? ''),
    recipientUid: String(data.recipientUid ?? ''),
    senderEmail: String(data.senderEmail ?? ''),
    giftType: parseGiftType(data.giftType),
    itemId: String(data.itemId ?? ''),
    amount: typeof data.amount === 'number' ? data.amount : 0,
    title: String(data.title ?? 'Hediye'),
    message: String(data.message ?? ''),
    claimed: data.claimed === true,
    claimedAtMs: parseOptionalTimestampMs(data.claimedAt),
    createdAtMs: parseTimestampMs(data.createdAt),
    updatedAtMs: parseTimestampMs(data.updatedAt),
  };
}

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code) === 'permission-denied';
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

export async function resolveOrCreatePlayerProfile(
  localPlayerId: string | undefined,
  input: PlayerSyncInput
): Promise<ResolvedPlayerResult> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Bulut oyuncu ID bağlantısı için doğrulanmış bir Google hesabı gerekli.');
  }

  const cleanName = sanitizePlayerName(input);
  const linkRef = doc(db, 'playerUidLinks', user.uid);
  const linkPath = `playerUidLinks/${user.uid}`;

  let existingPlayerId: string | null = null;
  try {
    const linkSnap = await getDoc(linkRef);
    if (linkSnap.exists()) {
      const linkData = linkSnap.data() as Record<string, unknown>;
      existingPlayerId = normalizePlayerId(String(linkData.playerId ?? ''));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, linkPath);
  }

  if (existingPlayerId) {
    const playerRef = doc(db, 'players', existingPlayerId);
    const playerPath = `players/${existingPlayerId}`;
    try {
      const playerSnap = await getDoc(playerRef);
      if (playerSnap.exists()) {
        await updateDoc(playerRef, {
          playerName: cleanName,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const refreshed = mapPlayerProfileDoc(
          existingPlayerId,
          playerSnap.data() as Record<string, unknown>
        );
        return {
          playerId: existingPlayerId,
          profile: { ...refreshed, playerName: cleanName, lastSeenAtMs: Date.now(), updatedAtMs: Date.now() },
          restoredFromCloud: existingPlayerId !== normalizePlayerId(localPlayerId),
        };
      }
      // Link exists but player document was removed; recreate under the same immutable ID.
      await setDoc(playerRef, {
        playerId: existingPlayerId,
        ownerUid: user.uid,
        playerName: cleanName,
        level: 1,
        money: 0,
        bankBalance: 0,
        activeBikeId: 'default',
        ownedBikeCount: 1,
        status: 'active',
        banReason: '',
        adminNote: '',
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const now = Date.now();
      return {
        playerId: existingPlayerId,
        profile: {
          playerId: existingPlayerId,
          ownerUid: user.uid,
          playerName: cleanName,
          level: 1,
          money: 0,
          bankBalance: 0,
          activeBikeId: 'default',
          ownedBikeCount: 1,
          status: 'active',
          banReason: '',
          adminNote: '',
          lastSeenAtMs: now,
          createdAtMs: now,
          updatedAtMs: now,
        },
        restoredFromCloud: existingPlayerId !== normalizePlayerId(localPlayerId),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, playerPath);
    }
  }

  let candidate = normalizePlayerId(localPlayerId) ?? generatePlayerId();
  let createdPlayerId: string | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const playerRef = doc(db, 'players', candidate);
    try {
      await setDoc(playerRef, {
        playerId: candidate,
        ownerUid: user.uid,
        playerName: cleanName,
        level: 1,
        money: 0,
        bankBalance: 0,
        activeBikeId: 'default',
        ownedBikeCount: 1,
        status: 'active',
        banReason: '',
        adminNote: '',
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdPlayerId = candidate;
      break;
    } catch (error) {
      lastError = error;
      if (isPermissionDeniedError(error)) {
        candidate = generatePlayerId();
        continue;
      }
      handleFirestoreError(error, OperationType.CREATE, `players/${candidate}`);
    }
  }

  if (!createdPlayerId) {
    handleFirestoreError(lastError ?? new Error('Oyuncu ID oluşturulamadı'), OperationType.CREATE, 'players');
  }

  try {
    await setDoc(linkRef, {
      uid: user.uid,
      playerId: createdPlayerId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, linkPath);
  }

  const now = Date.now();
  return {
    playerId: createdPlayerId,
    profile: {
      playerId: createdPlayerId,
      ownerUid: user.uid,
      playerName: cleanName,
      level: 1,
      money: 0,
      bankBalance: 0,
      activeBikeId: 'default',
      ownedBikeCount: 1,
      status: 'active',
      banReason: '',
      adminNote: '',
      lastSeenAtMs: now,
      createdAtMs: now,
      updatedAtMs: now,
    },
    restoredFromCloud: createdPlayerId !== normalizePlayerId(localPlayerId),
  };
}

export async function syncPlayerProfileToCloud(
  playerId: string,
  input: PlayerSyncInput
): Promise<void> {
  const user = auth.currentUser;
  const normalized = normalizePlayerId(playerId);
  if (!user || !user.emailVerified || !normalized) return;

  const cleanName = sanitizePlayerName(input);
  const path = `players/${normalized}`;
  try {
    await updateDoc(doc(db, 'players', normalized), {
      playerName: cleanName,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchMyPlayerProfile(playerId: string): Promise<CloudPlayerProfile | null> {
  const normalized = normalizePlayerId(playerId);
  if (!normalized || !auth.currentUser) return null;
  const path = `players/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'players', normalized));
    if (!snap.exists()) return null;
    return mapPlayerProfileDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMyUnclaimedGifts(
  uid: string,
  onGifts: (gifts: CloudPlayerGift[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'playerGifts';
  const q = query(collection(db, path), where('recipientUid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const unclaimed = snap.docs
        .map((d) => mapPlayerGiftDoc(d.id, d.data() as Record<string, unknown>))
        .filter((g) => !g.claimed)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onGifts(unclaimed);
    },
    (error) => {
      console.error('Gift listener error:', error);
      onError?.(error);
    }
  );
}

export async function claimPlayerGiftInCloud(giftId: string): Promise<void> {
  const path = `playerGifts/${giftId}`;
  try {
    await updateDoc(doc(db, 'playerGifts', giftId), {
      claimed: true,
      claimedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupPlayerByIdForAdmin(rawPlayerId: string): Promise<CloudPlayerProfile | null> {
  const normalized = normalizePlayerId(rawPlayerId);
  if (!normalized) return null;
  const path = `players/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'players', normalized));
    if (!snap.exists()) return null;
    return mapPlayerProfileDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllPlayersForAdmin(): Promise<CloudPlayerProfile[]> {
  const path = 'players';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPlayerProfileDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updatePlayerAdminState(
  playerId: string,
  updates: {
    status: PlayerAccountStatus;
    banReason: string;
    adminNote: string;
  }
): Promise<void> {
  const normalized = normalizePlayerId(playerId);
  if (!normalized) throw new Error('Geçersiz oyuncu ID formatı.');
  const path = `players/${normalized}`;
  try {
    await updateDoc(doc(db, 'players', normalized), {
      status: updates.status,
      banReason: updates.banReason.trim().slice(0, 240),
      adminNote: updates.adminNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendGiftToPlayerAsAdmin(input: AdminSendGiftInput): Promise<string> {
  const user = auth.currentUser;
  if (!user || !isSupportAdmin(user) || !user.email) {
    throw new Error('Bu işlem için doğrulanmış yönetici hesabı gerekli.');
  }
  const normalized = normalizePlayerId(input.recipientPlayerId);
  if (!normalized) {
    throw new Error('Oyuncu ID formatı MKP-XXXXXX şeklinde olmalıdır.');
  }
  const player = await lookupPlayerByIdForAdmin(normalized);
  if (!player) {
    throw new Error(`${normalized} ID'li kayıtlı oyuncu bulunamadı.`);
  }

  const ref = doc(collection(db, 'playerGifts'));
  const path = `playerGifts/${ref.id}`;
  const cleanTitle = input.title.trim().slice(0, 80) || 'Yönetici Hediyesi';
  const cleanMessage = input.message.trim().slice(0, 400);
  const cleanItemId = input.itemId.trim().slice(0, 48);
  const cleanAmount = clampInt(input.amount, 0, 10000000, 0);

  try {
    await setDoc(ref, {
      recipientPlayerId: player.playerId,
      recipientUid: player.ownerUid,
      senderEmail: user.email.slice(0, 160),
      giftType: input.giftType,
      itemId: cleanItemId,
      amount: cleanAmount,
      title: cleanTitle,
      message: cleanMessage,
      claimed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSentGiftsForAdmin(): Promise<CloudPlayerGift[]> {
  const path = 'playerGifts';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPlayerGiftDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteGiftAsAdmin(giftId: string): Promise<void> {
  const path = `playerGifts/${giftId}`;
  try {
    await deleteDoc(doc(db, 'playerGifts', giftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
