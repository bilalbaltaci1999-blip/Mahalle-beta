import { APP_VERSION } from './changelog';
import {
  getDeviceSummary,
  getRecentErrors,
  getSubmittedReports,
  LiveErrorEntry,
  SupportReport,
} from './errorReporter';
import { SAVE_STORAGE_KEY } from './config';

export type DiagnosticSeverity = 'ok' | 'info' | 'warn' | 'critical';

export type DiagnosticFixAction =
  | 'low_graphics'
  | 'clear_cache'
  | 'validate_save'
  | 'open_support';

export interface DiagnosticFinding {
  id: string;
  category: string;
  title: string;
  detail: string;
  recommendation: string;
  severity: DiagnosticSeverity;
  count: number;
  fixAction?: DiagnosticFixAction;
  fixLabel?: string;
}

export interface SystemHealthProbe {
  appVersion: string;
  online: boolean;
  webgl2: boolean;
  softwareGl: boolean;
  gpuRenderer: string;
  viewport: string;
  dpr: number;
  memoryMb: number | null;
  saveBytes: number;
  saveValid: boolean;
  serviceWorkerActive: boolean;
  graphicsQuality: string;
  deviceSummary: string;
  checkedAt: number;
}

export interface AutoAnalysisReport {
  overall: DiagnosticSeverity;
  healthScore: number; // 0..100
  summary: string;
  findings: DiagnosticFinding[];
  probe: SystemHealthProbe;
  errorCount: number;
  reportCount: number;
  analyzedLogs: LiveErrorEntry[];
  analyzedReports: SupportReport[];
}

interface PatternRule {
  id: string;
  category: string;
  title: string;
  match: RegExp;
  severity: DiagnosticSeverity;
  recommendation: string;
  fixAction?: DiagnosticFixAction;
  fixLabel?: string;
}

const ERROR_PATTERN_RULES: PatternRule[] = [
  {
    id: 'webgl_context',
    category: 'Grafik / WebGL',
    title: 'WebGL Grafik Bağlamı Kesintisi veya Gölgelendirici Hatası',
    match: /webgl|context lost|shader|glsl|three|gpu|framebuffer|out of memory/i,
    severity: 'critical',
    recommendation:
      'Cihazın grafik belleği dolmuş olabilir. Düşük grafik moduna geçip gereksiz sekmeleri kapatarak yeniden başlatın.',
    fixAction: 'low_graphics',
    fixLabel: 'Düşük Grafik Moduna Al',
  },
  {
    id: 'freeze_fps',
    category: 'Donma / Kasma',
    title: 'Kısa Süreli Donma veya Düşük Kare Hızı',
    match: /freeze|watchdog|takıldı|stutter|timeout|slow frame|kasma|donma/i,
    severity: 'warn',
    recommendation:
      'Gölgeler, yüksek piksel oranı veya yoğun trafik kare düşüşüne yol açıyor olabilir. Düşük grafik modu ve daha az trafik akıcılığı belirgin artırır.',
    fixAction: 'low_graphics',
    fixLabel: 'Düşük Grafik Moduna Al',
  },
  {
    id: 'storage_save',
    category: 'Kayıt / Depolama',
    title: 'Yerel Kayıt veya Depolama Alanı Sorunu',
    match: /localstorage|quota|storage|json\.parse|save|kayıt|indexeddb/i,
    severity: 'warn',
    recommendation:
      'Kayıt verisi bozulmuş veya tarayıcı depolama alanı dolmuş olabilir. Kayıt dosyasını ilerlemenizi koruyarak doğrulayın.',
    fixAction: 'validate_save',
    fixLabel: 'Kayıt Dosyasını Doğrula',
  },
  {
    id: 'network_sw',
    category: 'Ağ / Güncelleme',
    title: 'Önbellek, Service Worker veya Bağlantı Hatası',
    match: /fetch|network|serviceworker|workbox|failed to load|chunk|module|sw\.js|offline|404/i,
    severity: 'warn',
    recommendation:
      'Eski sürüm önbellekte kalmış veya dosya indirilememiş olabilir. Önbelleği temizleyip sayfayı yenileyin.',
    fixAction: 'clear_cache',
    fixLabel: 'Önbelleği Temizle & Yenile',
  },
  {
    id: 'audio_ctx',
    category: 'Ses Sistemi',
    title: 'Tarayıcı Ses Motoru Kısıtlaması',
    match: /audiocontext|audio|sound|ses|decodeaudio/i,
    severity: 'info',
    recommendation:
      'Bazı tarayıcılar ilk dokunuştan önce sesi kısıtlar. Ekrana dokunduktan sonra ses otomatik açılır; sürüyorsa Ayarlar > Ses bölümünü kontrol edin.',
  },
  {
    id: 'runtime_js',
    category: 'Çalışma Zamanı',
    title: 'Beklenmeyen Oyun İçi Kod Hatası',
    match: /typeerror|referenceerror|rangeerror|syntaxerror|undefined|cannot read|is not a function/i,
    severity: 'critical',
    recommendation:
      'Eski bir güncelleme parçası veya beklenmeyen durum çakışması oluşmuş olabilir. Önce önbelleği temizleyin; sürerse raporu destek ekibine gönderin.',
    fixAction: 'clear_cache',
    fixLabel: 'Önbelleği Temizle & Yenile',
  },
];

function probeSystemHealth(graphicsQuality: string): SystemHealthProbe {
  let webgl2 = false;
  let softwareGl = false;
  let gpuRenderer = 'Bilinmiyor';

  if (typeof document !== 'undefined') {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (gl) {
        webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        gpuRenderer = String(gl.getParameter(param) || 'Standart GPU').slice(0, 72);
        softwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      gpuRenderer = 'Kontrol edilemedi';
    }
  }

  let memoryMb: number | null = null;
  if (typeof performance !== 'undefined') {
    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize?: number };
    };
    if (perfWithMem.memory?.usedJSHeapSize) {
      memoryMb = Math.round(perfWithMem.memory.usedJSHeapSize / (1024 * 1024));
    }
  }

  let saveBytes = 0;
  let saveValid = true;
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        saveBytes = raw.length;
        const parsed = JSON.parse(raw);
        saveValid = Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
      }
    } catch {
      saveValid = false;
    }
  }

  const serviceWorkerActive =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
  const dpr =
    typeof window !== 'undefined' ? Math.round((window.devicePixelRatio || 1) * 100) / 100 : 1;

  return {
    appVersion: APP_VERSION,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    webgl2,
    softwareGl,
    gpuRenderer,
    viewport: `${vw}×${vh}`,
    dpr,
    memoryMb,
    saveBytes,
    saveValid,
    serviceWorkerActive,
    graphicsQuality,
    deviceSummary: getDeviceSummary(),
    checkedAt: Date.now(),
  };
}

export function runAutomaticErrorAnalysis(options: {
  graphicsQuality: string;
  extraLogs?: Array<{ source: string; message: string; severity?: string }>;
}): AutoAnalysisReport {
  const logs = getRecentErrors();
  const reports = getSubmittedReports();
  const probe = probeSystemHealth(options.graphicsQuality);

  const findingsMap = new Map<string, DiagnosticFinding>();
  const addFinding = (f: DiagnosticFinding) => {
    const existing = findingsMap.get(f.id);
    if (existing) {
      existing.count += f.count;
      return;
    }
    findingsMap.set(f.id, { ...f });
  };

  // Combine live error entries + user-submitted report messages/logs + optional cloud report entries
  const corpus: Array<{ text: string; severity?: string }> = [];
  for (const log of logs) {
    corpus.push({
      text: `${log.source} ${log.message} ${log.stack ?? ''}`,
      severity: log.severity,
    });
  }
  for (const rep of reports) {
    corpus.push({ text: `${rep.category} ${rep.message}` });
    for (const repLog of rep.logs ?? []) {
      corpus.push({
        text: `${repLog.source} ${repLog.message}`,
        severity: repLog.severity,
      });
    }
  }
  for (const extra of options.extraLogs ?? []) {
    corpus.push({
      text: `${extra.source} ${extra.message}`,
      severity: extra.severity,
    });
  }

  let unmatchedErrors = 0;
  for (const item of corpus) {
    let matchedAny = false;
    for (const rule of ERROR_PATTERN_RULES) {
      if (rule.match.test(item.text)) {
        matchedAny = true;
        addFinding({
          id: rule.id,
          category: rule.category,
          title: rule.title,
          detail: item.text.trim().slice(0, 140),
          recommendation: rule.recommendation,
          severity: rule.severity,
          count: 1,
          fixAction: rule.fixAction,
          fixLabel: rule.fixLabel,
        });
      }
    }
    if (!matchedAny && (item.severity === 'error' || item.severity === 'crash')) {
      unmatchedErrors += 1;
    }
  }

  if (unmatchedErrors > 0) {
    addFinding({
      id: 'other_runtime',
      category: 'Genel Hata',
      title: 'Diğer Yakalanan Hata Kayıtları',
      detail: `${unmatchedErrors} farklı hata kaydı bulundu.`,
      recommendation:
        'Ayrıntıları Günlükler sekmesinden inceleyin ve devam ederse raporu destek ekibine gönderin.',
      severity: 'warn',
      count: unmatchedErrors,
      fixAction: 'open_support',
      fixLabel: 'Destek Ekibine Gönder',
    });
  }

  // Proactive system health diagnostics
  if (!probe.webgl2 || probe.softwareGl) {
    addFinding({
      id: 'probe_gpu',
      category: 'Grafik / WebGL',
      title: probe.softwareGl
        ? 'Yazılım Tabanlı Grafik (Düşük FPS Riski)'
        : 'WebGL2 Desteği Bulunamadı',
      detail: `Algılanan grafik birimi: ${probe.gpuRenderer}`,
      recommendation:
        'Akıcı oyun deneyimi için Düşük grafik modunu etkinleştirin ve tarayıcınızda donanım hızlandırmanın açık olduğundan emin olun.',
      severity: 'warn',
      count: 1,
      fixAction: 'low_graphics',
      fixLabel: 'Düşük Grafik Moduna Al',
    });
  }

  if (!probe.saveValid) {
    addFinding({
      id: 'probe_save',
      category: 'Kayıt / Depolama',
      title: 'Kayıt Verisi Doğrulanamadı',
      detail: 'Yerel kayıt JSON yapısı okunurken sorun algılandı.',
      recommendation:
        'İlerlemenizi kurtarmak için Kayıt Dosyasını Doğrula işlemini çalıştırın.',
      severity: 'critical',
      count: 1,
      fixAction: 'validate_save',
      fixLabel: 'Kayıt Dosyasını Doğrula',
    });
  }

  if (probe.memoryMb !== null && probe.memoryMb > 360) {
    addFinding({
      id: 'probe_memory',
      category: 'Bellek / Kasma',
      title: 'Yüksek Bellek Kullanımı',
      detail: `Kullanılan tarayıcı belleği yaklaşık ${probe.memoryMb} MB.`,
      recommendation:
        'Uzun oyun oturumlarında bellek birikebilir; Düşük grafik modu veya sayfayı yenilemek akıcılığı geri getirir.',
      severity: probe.memoryMb > 550 ? 'warn' : 'info',
      count: 1,
      fixAction: 'low_graphics',
      fixLabel: 'Düşük Grafik Moduna Al',
    });
  }

  if (!probe.online) {
    addFinding({
      id: 'probe_offline',
      category: 'Ağ / Güncelleme',
      title: 'Cihaz Çevrimdışı Görünüyor',
      detail: 'İnternet bağlantısı olmadığında güncellemeler ve bulut raporları gönderilemez.',
      recommendation: 'Oyun yerel olarak çalışmaya devam eder; bağlantı geldiğinde tekrar kontrol edin.',
      severity: 'info',
      count: 1,
    });
  }

  if (probe.dpr >= 2.5 && (probe.graphicsQuality === 'high' || probe.graphicsQuality === 'ultra')) {
    addFinding({
      id: 'probe_dpr',
      category: 'Donma / Kasma',
      title: 'Yüksek Ekran Çözünürlüğü + Yüksek Grafik',
      detail: `Cihaz ${probe.dpr}x piksel yoğunluğunda ve Grafik: Yüksek ayarında.`,
      recommendation:
        'Telefonlarda ısınma ve anlık takılmayı önlemek için Orta veya Düşük grafik modu önerilir.',
      severity: 'info',
      count: 1,
      fixAction: 'low_graphics',
      fixLabel: 'Düşük Grafik Moduna Al',
    });
  }

  const order: Record<DiagnosticSeverity, number> = {
    critical: 0,
    warn: 1,
    info: 2,
    ok: 3,
  };
  const findings = Array.from(findingsMap.values()).sort(
    (a, b) => order[a.severity] - order[b.severity] || b.count - a.count
  );

  let penalty = 0;
  for (const f of findings) {
    if (f.severity === 'critical') penalty += 32;
    else if (f.severity === 'warn') penalty += 16;
    else if (f.severity === 'info') penalty += 4;
  }
  const healthScore = Math.max(10, Math.min(100, 100 - penalty));

  const overall: DiagnosticSeverity = findings.some((f) => f.severity === 'critical')
    ? 'critical'
    : findings.some((f) => f.severity === 'warn')
      ? 'warn'
      : findings.some((f) => f.severity === 'info')
        ? 'info'
        : 'ok';

  const summary =
    overall === 'ok'
      ? 'Hiçbir kritik sorun veya donma kaydı bulunmadı. Oyun ve cihaz sağlığı temiz görünüyor.'
      : overall === 'info'
        ? `${findings.length} hafif öneri bulundu. Kritik hata yok.`
        : overall === 'warn'
          ? `${findings.length} bulgu tespit edildi. Önerilen tek tıkla düzeltmeleri uygulayarak akıcılığı artırabilirsiniz.`
          : `${findings.length} bulgu (kritik hata dahil) tespit edildi. Hızlı düzeltmeleri çalıştırın veya raporu destek ekibine gönderin.`;

  return {
    overall,
    healthScore,
    summary,
    findings,
    probe,
    errorCount: logs.length,
    reportCount: reports.length,
    analyzedLogs: logs,
    analyzedReports: reports,
  };
}

export function formatAnalysisText(report: AutoAnalysisReport): string {
  const lines = [
    `MAHALLE SİMÜLATÖR — OTOMATİK HATA ANALİZİ`,
    `Sürüm: v${report.probe.appVersion}`,
    `Sağlık Puanı: ${report.healthScore}/100`,
    `Tarih: ${new Date(report.probe.checkedAt).toLocaleString('tr-TR')}`,
    `GPU: ${report.probe.gpuRenderer} (WebGL2: ${report.probe.webgl2 ? 'Var' : 'Yok'})`,
    `Ekran: ${report.probe.viewport} @${report.probe.dpr}x | Grafik: ${report.probe.graphicsQuality}`,
    report.probe.memoryMb !== null ? `Bellek: ~${report.probe.memoryMb} MB` : null,
    `Canlı Hata: ${report.errorCount} | Kayıtlı Rapor: ${report.reportCount}`,
    ``,
    `Özet: ${report.summary}`,
  ].filter((x): x is string => x !== null);

  if (report.findings.length > 0) {
    lines.push('', 'Bulgular:');
    for (const f of report.findings) {
      lines.push(`- [${f.severity.toUpperCase()}] ${f.category}: ${f.title} (${f.count}x)`);
      lines.push(`  Öneri: ${f.recommendation}`);
    }
  }
  return lines.join('\n');
}
