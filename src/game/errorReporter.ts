import { APP_VERSION } from './changelog';

export type ErrorSeverity = 'error' | 'warn' | 'webgl' | 'freeze' | 'crash';

export interface LiveErrorEntry {
  id: string;
  at: number;
  severity: ErrorSeverity;
  source: string;
  message: string;
  stack?: string;
  screen?: string;
}

export interface SupportReport {
  ticketId: string;
  createdAt: number;
  category: string;
  message: string;
  contact: string;
  appVersion: string;
  screen: string;
  graphicsQuality: string;
  deviceInfo: string;
  logs: LiveErrorEntry[];
  cloudId?: string;
  cloudSynced?: boolean;
}

const LOG_LIMIT = 30;
const REPORTS_KEY = 'mahalle_krali_support_reports_v1';
const SUPPORT_EMAIL = 'destek@mahallekrali.app';

let installed = false;
let currentScreenRef = 'title';
const recentErrors: LiveErrorEntry[] = [];
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export function setErrorContextScreen(screen: string): void {
  currentScreenRef = screen;
}

export function getDeviceSummary(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unknown';
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const online = navigator.onLine ? 'Online' : 'Offline';
  const ua = navigator.userAgent.slice(0, 120);
  return `${vw}x${vh} @${dpr}x | CPU:${cores ?? '?'} RAM:${mem ?? '?'}GB | ${online} | ${ua}`;
}

export function recordLiveError(
  severity: ErrorSeverity,
  source: string,
  errOrMessage: unknown,
  extraStack?: string
): LiveErrorEntry {
  const message =
    errOrMessage instanceof Error
      ? errOrMessage.message || errOrMessage.name
      : String(errOrMessage ?? 'Bilinmeyen hata').slice(0, 320);

  // Deduplicate identical consecutive messages within 4 seconds to avoid spam
  const last = recentErrors[0];
  if (last && last.message === message && last.source === source && Date.now() - last.at < 4000) {
    return last;
  }

  const stack =
    extraStack ??
    (errOrMessage instanceof Error && typeof errOrMessage.stack === 'string'
      ? errOrMessage.stack.split('\n').slice(0, 4).join(' | ').slice(0, 360)
      : undefined);

  const entry: LiveErrorEntry = {
    id: makeId('ERR'),
    at: Date.now(),
    severity,
    source,
    message: message.slice(0, 320),
    stack,
    screen: currentScreenRef,
  };

  recentErrors.unshift(entry);
  if (recentErrors.length > LOG_LIMIT) {
    recentErrors.length = LOG_LIMIT;
  }
  notifyListeners();
  return entry;
}

export function recordFreezeEvent(durationMs: number, screen: string): void {
  if (!Number.isFinite(durationMs) || durationMs < 1200) return;
  recordLiveError(
    'freeze',
    'watchdog',
    `Ekran kısa süreli takıldı (${(durationMs / 1000).toFixed(1)} sn, ekran: ${screen})`
  );
}

export function getRecentErrors(): LiveErrorEntry[] {
  return [...recentErrors];
}

export function clearRecentErrors(): void {
  recentErrors.length = 0;
  notifyListeners();
}

export function subscribeErrors(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function installGlobalErrorShield(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    // Ignore benign cross-origin script noise
    if (!event.message && !event.error) return;
    const msg = event.message || (event.error instanceof Error ? event.error.message : 'Çalışma hatası');
    if (msg.includes('ResizeObserver loop')) return;
    recordLiveError('error', event.filename ? event.filename.split('/').pop() || 'window' : 'window', event.error || msg);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason ?? '');
    if (msg.includes('AbortError') || msg.includes('NotAllowedError')) return;
    recordLiveError('warn', 'promise', reason || 'Yakalanmayan işlem hatası');
  });
}

export function getSubmittedReports(): SupportReport[] {
  try {
    const raw = localStorage.getItem(REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function submitSupportReport(params: {
  category: string;
  message: string;
  contact: string;
  includeLogs: boolean;
  screen: string;
  graphicsQuality: string;
}): SupportReport {
  const report: SupportReport = {
    ticketId: `MK-${Math.floor(100000 + Math.random() * 900000)}`,
    createdAt: Date.now(),
    category: params.category,
    message: params.message.trim().slice(0, 1200) || '(Açıklama girilmedi)',
    contact: params.contact.trim().slice(0, 100),
    appVersion: APP_VERSION,
    screen: params.screen,
    graphicsQuality: params.graphicsQuality,
    deviceInfo: getDeviceSummary(),
    logs: params.includeLogs ? recentErrors.slice(0, 12) : [],
  };

  try {
    const existing = getSubmittedReports();
    localStorage.setItem(REPORTS_KEY, JSON.stringify([report, ...existing].slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }

  return report;
}

export function markReportCloudSynced(ticketId: string, cloudId: string): void {
  try {
    const existing = getSubmittedReports();
    const updated = existing.map((item) =>
      item.ticketId === ticketId ? { ...item, cloudId, cloudSynced: true } : item
    );
    localStorage.setItem(REPORTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatSupportReportText(report: SupportReport): string {
  const lines = [
    `MAHALLE SİMÜLATÖR - DESTEK RAPORU`,
    `Talep No: ${report.ticketId}`,
    `Tarih: ${new Date(report.createdAt).toLocaleString('tr-TR')}`,
    `Sürüm: v${report.appVersion}`,
    `Kategori: ${report.category}`,
    `Ekran: ${report.screen} | Grafik: ${report.graphicsQuality}`,
    report.contact ? `İletişim: ${report.contact}` : null,
    `Cihaz: ${report.deviceInfo}`,
    ``,
    `Açıklama:`,
    report.message,
  ].filter((x): x is string => x !== null);

  if (report.logs.length > 0) {
    lines.push('', `Canlı Hata Günlüğü (${report.logs.length} kayıt):`);
    for (const log of report.logs) {
      const t = new Date(log.at).toLocaleTimeString('tr-TR');
      lines.push(`[${t}] [${log.severity.toUpperCase()}] (${log.source}): ${log.message}`);
    }
  }

  return lines.join('\n');
}

export function buildSupportMailtoUrl(report: SupportReport): string {
  const subject = `[MAHALLE SİMÜLATÖR ${report.ticketId}] ${report.category}`;
  const body = formatSupportReportText(report);
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export { SUPPORT_EMAIL };
