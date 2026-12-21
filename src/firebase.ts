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
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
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
