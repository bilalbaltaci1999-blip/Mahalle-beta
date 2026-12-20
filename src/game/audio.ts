import { ExhaustType, GameSettings, MotorcycleClass } from './types';

function makeSaturationCurve(amount = 14): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(n) as Float32Array<ArrayBuffer>;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Gentle warm valve-like saturation without harsh digital buzzing
    curve[i] = Math.tanh((x + 0.04 * x * x) * (1 + amount * 0.03));
  }
  return curve;
}

export class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private engineGain: GainNode | null = null;

  private oscFundamental: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private lfoPulse: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;
  private pulseGain: GainNode | null = null;
  private driveShaper: WaveShaperNode | null = null;
  private exhaustBodyFilter: BiquadFilterNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineActive = false;

  private noiseBuffer: AudioBuffer | null = null;
  private reverbImpulseBuffer: AudioBuffer | null = null;
  private skidNoiseNode: AudioBufferSourceNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private skidGain: GainNode | null = null;

  private windNoiseNode: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainNoiseNode: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private settings: GameSettings;
  private lastStepTime = 0;
  private lastBackfireTime = 0;
  private menuMusicPlaying = false;
  private menuMusicAllowed = false;
  private menuMusicGain: GainNode | null = null;
  private menuMusicReverbSend: GainNode | null = null;
  private menuMusicDelaySend: GainNode | null = null;
  private menuMusicDelayFeedback: GainNode | null = null;
  private menuMusicNodes: AudioNode[] = [];
  private menuMusicSources = new Set<AudioScheduledSourceNode>();
  private menuMusicLoopTimer: number | null = null;
  private menuMusicDisconnectTimer: number | null = null;
  private menuMusicListeners = new Set<(playing: boolean) => void>();

  public subscribeMenuMusic(cb: (playing: boolean) => void): () => void {
    this.menuMusicListeners.add(cb);
    cb(this.menuMusicPlaying);
    return () => {
      this.menuMusicListeners.delete(cb);
    };
  }

  private emitMenuMusicState(playing: boolean): void {
    this.menuMusicPlaying = playing;
    this.menuMusicListeners.forEach((cb) => {
      try {
        cb(playing);
      } catch {
        // Ignore subscriber error
      }
    });
  }

  public isMenuMusicPlaying(): boolean {
    return this.menuMusicPlaying;
  }

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.engineGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.engineGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(2);
        this.setupEngineOscillators();
        this.setupSkidNoise();
        this.setupAmbientNoise();
        const masterVal = this.settings.muted ? 0 : Math.max(0, this.settings.masterVolume);
        this.masterGain.gain.setValueAtTime(masterVal, this.ctx.currentTime);
        this.sfxGain.gain.setValueAtTime(this.settings.sfxVolume, this.ctx.currentTime);
        this.applySettings(this.settings);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay restriction errors until next user gesture
        });
      }
    } catch {
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.engineGain = null;
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const bufferSize = Math.max(1, Math.floor(sampleRate * seconds));
    const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupEngineOscillators(): void {
    if (!this.ctx || !this.engineGain) return;

    this.pulseGain = this.ctx.createGain();
    this.pulseGain.gain.value = 0.72;

    this.driveShaper = this.ctx.createWaveShaper();
    this.driveShaper.curve = makeSaturationCurve(12);
    this.driveShaper.oversample = '2x';

    // Warm exhaust canister body resonance (subtle, never shrill or booming)
    this.exhaustBodyFilter = this.ctx.createBiquadFilter();
    this.exhaustBodyFilter.type = 'peaking';
    this.exhaustBodyFilter.frequency.value = 145;
    this.exhaustBodyFilter.Q.value = 1.2;
    this.exhaustBodyFilter.gain.value = 2.6;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 1.15;

    this.pulseGain.connect(this.driveShaper);
    this.driveShaper.connect(this.exhaustBodyFilter);
    this.exhaustBodyFilter.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    // Smooth primary 4-stroke combustion sawtooth (low-pass filtered for realism)
    this.oscFundamental = this.ctx.createOscillator();
    this.oscFundamental.type = 'sawtooth';
    this.oscFundamental.frequency.value = 46;

    // Soft triangle mechanical/intake harmonic (replaces harsh square buzz)
    this.oscHarmonic = this.ctx.createOscillator();
    this.oscHarmonic.type = 'triangle';
    this.oscHarmonic.frequency.value = 92;
    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.16;

    // Deep muted exhaust sub-thump
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 23;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.65;

    // Subtle cylinder stroke amplitude flutter ("pat-pat-pat" at idle)
    this.lfoPulse = this.ctx.createOscillator();
    this.lfoPulse.type = 'sine';
    this.lfoPulse.frequency.value = 10.5;
    this.lfoDepth = this.ctx.createGain();
    this.lfoDepth.gain.value = 0.11;
    this.lfoPulse.connect(this.lfoDepth);
    this.lfoDepth.connect(this.pulseGain.gain);

    this.oscFundamental.connect(this.pulseGain);
    this.oscHarmonic.connect(harmGain);
    harmGain.connect(this.pulseGain);
    this.oscSub.connect(subGain);
    subGain.connect(this.pulseGain);

    this.oscFundamental.start();
    this.oscHarmonic.start();
    this.oscSub.start();
    this.lfoPulse.start();
    this.engineGain.gain.value = 0;
  }

  private setupSkidNoise(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    this.skidNoiseNode = this.ctx.createBufferSource();
    this.skidNoiseNode.buffer = this.noiseBuffer;
    this.skidNoiseNode.loop = true;

    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1350;
    this.skidFilter.Q.value = 3.2;

    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;

    this.skidNoiseNode.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.sfxGain);
    this.skidNoiseNode.start();
  }

  private setupAmbientNoise(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // Subtle urban air / riding wind rush
    this.windNoiseNode = this.ctx.createBufferSource();
    this.windNoiseNode.buffer = this.noiseBuffer;
    this.windNoiseNode.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 280;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windNoiseNode.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    this.windNoiseNode.start();

    // Rain street patter hiss
    this.rainNoiseNode = this.ctx.createBufferSource();
    this.rainNoiseNode.buffer = this.noiseBuffer;
    this.rainNoiseNode.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1850;
    this.rainFilter.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainNoiseNode.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxGain);
    this.rainNoiseNode.start();
  }

  public updateAmbient(active: boolean, isRaining: boolean, speedRatio: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.rainGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.windGain.gain.setTargetAtTime(0, now, 0.12);
      this.rainGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const clampedSpeed = Math.max(0, Math.min(1, speedRatio));
    // Soft city air base + gentle rising wind rush
    const windLevel = 0.008 + clampedSpeed * clampedSpeed * 0.042;
    this.windFilter.frequency.setTargetAtTime(200 + clampedSpeed * 480, now, 0.08);
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
    this.rainGain.gain.setTargetAtTime(isRaining ? 0.032 : 0, now, 0.18);
  }

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
  }

  public updateEngine(
    running: boolean,
    rpmRatio: number,
    throttle: boolean,
    basePitch: number,
    exhaust: ExhaustType,
    skidIntensity: number,
    bikeClass: MotorcycleClass = 'city'
  ): void {
    if (
      !this.ctx ||
      !this.engineGain ||
      !this.oscFundamental ||
      !this.oscHarmonic ||
      !this.oscSub ||
      !this.lfoPulse ||
      !this.lfoDepth ||
      !this.engineFilter ||
      !this.exhaustBodyFilter
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    if (!running) {
      if (this.engineActive) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.engineActive = false;
      }
    } else {
      this.engineActive = true;

      const classMult =
        bikeClass === 'muscle'
          ? 0.72
          : bikeClass === 'starter'
          ? 0.88
          : bikeClass === 'scooter'
          ? 1.18
          : bikeClass === 'naked'
          ? 0.94
          : bikeClass === 'sport'
          ? 1.24
          : 1.0;

      const exhaustPitchMult =
        exhaust === 'sc_shorty'
          ? 1.22
          : exhaust === 'carbon_gp'
          ? 1.17
          : exhaust === 'titanium'
          ? 1.13
          : exhaust === 'pro_race'
          ? 1.06
          : exhaust === 'dual'
          ? 0.89
          : 1.0;
      const clampedRpm = Number.isFinite(rpmRatio) ? Math.max(0, Math.min(1.05, rpmRatio)) : 0;
      const safeBasePitch = Number.isFinite(basePitch) && basePitch > 10 ? basePitch : 60;
      const f0 = Math.max(18, safeBasePitch * 0.62 * classMult * exhaustPitchMult * (0.68 + clampedRpm * 2.45));

      this.oscFundamental.frequency.setTargetAtTime(f0, now, 0.035);
      // Sport inline-4 gets brighter 2x harmonic, naked gets punchy 1.65x, muscle gets growling 1.5x fifth
      const harmRatio =
        bikeClass === 'muscle' || bikeClass === 'starter'
          ? 1.5
          : bikeClass === 'naked'
          ? 1.65
          : 2.0;
      this.oscHarmonic.frequency.setTargetAtTime(f0 * harmRatio, now, 0.035);
      this.oscSub.frequency.setTargetAtTime(Math.max(12, f0 * 0.5), now, 0.035);

      // Firing stroke cadence slows down into unmistakable thump at idle
      const pulseRate =
        (bikeClass === 'starter'
          ? 9.5
          : bikeClass === 'muscle'
          ? 10.5
          : bikeClass === 'naked'
          ? 11.2
          : 13.5) +
        clampedRpm * 26;
      const pulseDepth =
        (bikeClass === 'starter' || bikeClass === 'muscle'
          ? 0.24
          : bikeClass === 'naked'
          ? 0.19
          : 0.14) *
        (1.05 - clampedRpm * 0.55);
      this.lfoPulse.frequency.setTargetAtTime(pulseRate, now, 0.05);
      this.lfoDepth.gain.setTargetAtTime(pulseDepth, now, 0.05);

      // Muffler resonance EQ
      const bodyFreq =
        exhaust === 'pro_race'
          ? 162
          : exhaust === 'dual'
          ? 135
          : exhaust === 'sc_shorty'
          ? 248
          : exhaust === 'carbon_gp'
          ? 295
          : exhaust === 'titanium'
          ? 320
          : 195;
      const bodyBoost =
        exhaust === 'pro_race'
          ? 4.2
          : exhaust === 'sc_shorty'
          ? 3.8
          : exhaust === 'carbon_gp'
          ? 3.4
          : exhaust === 'titanium'
          ? 3.0
          : exhaust === 'dual'
          ? 2.6
          : 1.8;
      this.exhaustBodyFilter.frequency.setTargetAtTime(bodyFreq, now, 0.06);
      this.exhaustBodyFilter.gain.setTargetAtTime(bodyBoost, now, 0.06);

      // Warm realistic intake/exhaust lowpass opening (never shrill/harsh)
      const baseCutoff =
        exhaust === 'pro_race'
          ? 420
          : exhaust === 'sc_shorty'
          ? 395
          : exhaust === 'carbon_gp'
          ? 365
          : exhaust === 'titanium'
          ? 330
          : exhaust === 'dual'
          ? 230
          : 260;
      const rpmCutoffSpan =
        exhaust === 'pro_race'
          ? 1120
          : exhaust === 'sc_shorty'
          ? 1060
          : exhaust === 'carbon_gp'
          ? 980
          : exhaust === 'titanium'
          ? 880
          : 640;
      const cutoff = baseCutoff + clampedRpm * rpmCutoffSpan + (throttle ? 180 : 0);
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.055);

      const exhaustVolBoost =
        exhaust === 'pro_race'
          ? 1.18
          : exhaust === 'sc_shorty'
          ? 1.16
          : exhaust === 'carbon_gp'
          ? 1.12
          : exhaust === 'titanium'
          ? 1.1
          : exhaust === 'dual'
          ? 1.06
          : 1.0;
      // Subtle rev-limiter fuel-cut stutter at redline (authentic ara gaz / kesici feel)
      const isLimiter = throttle && clampedRpm > 0.91;
      const limiterGate = isLimiter ? (Math.sin(now * 68) > 0.2 ? 0.55 : 1.12) : 1.0;
      const targetVol =
        this.settings.engineVolume *
        exhaustVolBoost *
        limiterGate *
        (0.042 + clampedRpm * 0.068 + (throttle ? 0.032 : 0));
      this.engineGain.gain.setTargetAtTime(Math.min(0.2, targetVol), now, isLimiter ? 0.015 : 0.055);
    }

    if (this.skidGain) {
      const clampedSkid = Math.max(0, Math.min(1, skidIntensity));
      const skidVol = running ? Math.min(0.16, clampedSkid * (clampedSkid > 0.85 ? 0.16 : 0.12)) : 0;
      this.skidGain.gain.setTargetAtTime(skidVol, now, 0.035);
      if (this.skidFilter && running && clampedSkid > 0.05) {
        const freq = 1180 + clampedSkid * 480 + Math.sin(now * 26) * (clampedSkid > 0.85 ? 110 : 35);
        this.skidFilter.frequency.setTargetAtTime(freq, now, 0.04);
      }
    }
  }

  public playBackfire(exhaust: ExhaustType): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastBackfireTime < 0.14) return;
    this.lastBackfireTime = now;

    try {
      const pops =
        exhaust === 'pro_race' || exhaust === 'sc_shorty'
          ? 3
          : exhaust === 'carbon_gp' || exhaust === 'titanium'
          ? 2
          : 1;
      for (let i = 0; i < pops; i++) {
        const t = now + i * (0.058 + Math.random() * 0.036);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        const crackFreq =
          exhaust === 'sc_shorty'
            ? 840
            : exhaust === 'carbon_gp'
            ? 740
            : exhaust === 'pro_race'
            ? 680
            : exhaust === 'titanium'
            ? 620
            : 380;
        bp.frequency.setValueAtTime(crackFreq, t);
        bp.frequency.exponentialRampToValueAtTime(98, t + 0.12);
        bp.Q.value = 1.4;

        const ng = this.ctx.createGain();
        const level =
          exhaust === 'pro_race'
            ? 0.14
            : exhaust === 'sc_shorty'
            ? 0.13
            : exhaust === 'carbon_gp'
            ? 0.12
            : exhaust === 'titanium'
            ? 0.11
            : exhaust === 'dual'
            ? 0.09
            : 0.06;
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(level, t + 0.007);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(t);
        src.stop(t + 0.14);

        const thump = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(exhaust === 'pro_race' ? 148 : 122, t);
        thump.frequency.exponentialRampToValueAtTime(34, t + 0.1);
        tg.gain.setValueAtTime(level * 0.9, t);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        thump.connect(tg);
        tg.connect(this.sfxGain);
        thump.start(t);
        thump.stop(t + 0.12);
      }
    } catch {
      // Ignore transient WebAudio scheduling errors
    }
  }

  public playStarter(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;

      [0, 0.14].forEach((offset) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(155, now + offset);
        osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.08);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(0.11, now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });

      const rev = this.ctx.createOscillator();
      const rf = this.ctx.createBiquadFilter();
      const rg = this.ctx.createGain();
      rev.type = 'sawtooth';
      rev.frequency.setValueAtTime(62, now + 0.27);
      rev.frequency.exponentialRampToValueAtTime(125, now + 0.38);
      rev.frequency.exponentialRampToValueAtTime(58, now + 0.62);
      rf.type = 'lowpass';
      rf.frequency.value = 650;
      rg.gain.setValueAtTime(0.001, now + 0.27);
      rg.gain.linearRampToValueAtTime(0.2, now + 0.33);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
      rev.connect(rf);
      rf.connect(rg);
      rg.connect(this.sfxGain);
      rev.start(now + 0.27);
      rev.stop(now + 0.65);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playHorn(bikeClass: MotorcycleClass = 'city'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const dur = 0.185;

      // Single 12V electromagnetic steel-diaphragm motorcycle disc horn (no car-like dual-tone chords)
      const f0 =
        bikeClass === 'starter' || bikeClass === 'scooter'
          ? 525
          : bikeClass === 'city'
          ? 485
          : 455;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 310;
      hp.Q.value = 0.8;

      const discFormant = this.ctx.createBiquadFilter();
      discFormant.type = 'peaking';
      discFormant.frequency.value = f0 * 3.35;
      discFormant.Q.value = 3.1;
      discFormant.gain.value = 3.5;

      const hornShaper = this.ctx.createWaveShaper();
      hornShaper.curve = makeSaturationCurve(14);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2150;
      lp.Q.value = 1.1;

      hp.connect(hornShaper);
      hornShaper.connect(discFormant);
      discFormant.connect(lp);
      lp.connect(this.sfxGain);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.14, now + 0.009);
      env.gain.setValueAtTime(0.12, now + dur - 0.024);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);
      env.connect(hp);

      // Solenoid coil diaphragm pull-in fundamental + strictly octave-aligned breaker buzz
      const oMain = this.ctx.createOscillator();
      oMain.type = 'sawtooth';
      oMain.frequency.setValueAtTime(f0 * 0.91, now);
      oMain.frequency.exponentialRampToValueAtTime(f0, now + 0.014);
      oMain.frequency.setValueAtTime(f0, now + dur - 0.022);
      oMain.frequency.exponentialRampToValueAtTime(f0 * 0.94, now + dur);

      const oBuzz = this.ctx.createOscillator();
      oBuzz.type = 'square';
      oBuzz.frequency.setValueAtTime(f0 * 2.0, now);
      const buzzGain = this.ctx.createGain();
      buzzGain.gain.value = 0.28;

      // Subtle stamped steel disc ring resonance (non-harmonic metallic sheen)
      const oSteel = this.ctx.createOscillator();
      oSteel.type = 'sine';
      oSteel.frequency.setValueAtTime(f0 * 2.74, now);
      const steelGain = this.ctx.createGain();
      steelGain.gain.value = 0.16;

      // Micro breaker-contact buzz AM flutter (~46 Hz)
      const am = this.ctx.createOscillator();
      am.type = 'sine';
      am.frequency.value = 46;
      const amDepth = this.ctx.createGain();
      amDepth.gain.value = 0.028;
      am.connect(amDepth);
      amDepth.connect(env.gain);

      oMain.connect(env);
      oBuzz.connect(buzzGain);
      buzzGain.connect(env);
      oSteel.connect(steelGain);
      steelGain.connect(env);

      oMain.start(now);
      oBuzz.start(now);
      oSteel.start(now);
      am.start(now);

      oMain.stop(now + dur + 0.012);
      oBuzz.stop(now + dur + 0.012);
      oSteel.stop(now + dur + 0.012);
      am.stop(now + dur + 0.012);

      // Solenoid striker initial mechanical "clack"
      if (this.noiseBuffer) {
        const clickSrc = this.ctx.createBufferSource();
        clickSrc.buffer = this.noiseBuffer;
        const clickBp = this.ctx.createBiquadFilter();
        clickBp.type = 'bandpass';
        clickBp.frequency.value = 2150;
        clickBp.Q.value = 2.4;
        const clickGain = this.ctx.createGain();
        clickGain.gain.setValueAtTime(0.18, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        clickSrc.connect(clickBp);
        clickBp.connect(clickGain);
        clickGain.connect(this.sfxGain);
        clickSrc.start(now);
        clickSrc.stop(now + 0.02);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playCrash(intensity = 0.7): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
      const peak = Math.max(0.01, Math.min(0.4, 0.16 + (Number.isFinite(intensity) ? intensity : 0.5) * 0.24));
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const interval = sprinting ? 0.26 : 0.4;
      if (now - this.lastStepTime < interval) return;
      this.lastStepTime = now;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.06);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.075);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playWhoosh(isKick: boolean, comboStep = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const pitchShift = 1 + (comboStep % 3) * 0.1;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isKick ? 410 : 700) * pitchShift, now);
      bp.frequency.exponentialRampToValueAtTime((isKick ? 165 : 290) * pitchShift, now + (isKick ? 0.19 : 0.13));
      bp.Q.value = 1.65;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isKick ? 0.18 : 0.135, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isKick ? 0.2 : 0.14));

      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.22);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playHitImpact(isKick: boolean, isHeavy = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const heavyBoost = isHeavy ? 1.24 : 1.0;

      // Deep sub-bass punch / body thump
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime((isKick ? 138 : 178) * (isHeavy ? 0.9 : 1), now);
      osc.frequency.exponentialRampToValueAtTime(isKick ? 30 : 42, now + (isKick || isHeavy ? 0.2 : 0.12));
      og.gain.setValueAtTime(Math.min(0.45, (isKick ? 0.36 : 0.26) * heavyBoost), now);
      og.gain.exponentialRampToValueAtTime(0.001, now + (isKick || isHeavy ? 0.22 : 0.13));
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);

      // Mid-range punch crunch / meaty body snap
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(isKick ? 520 : isHeavy ? 640 : 920, now);
        bp.frequency.exponentialRampToValueAtTime(140, now + (isHeavy ? 0.11 : 0.08));
        bp.Q.value = 1.15;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(Math.min(0.4, (isKick ? 0.3 : 0.24) * heavyBoost), now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.115 : 0.085));
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.13);
      }

      // Crisp slap transient for uppercut/hook/kick finishers
      if (isKick || isHeavy) {
        const snap = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        snap.type = 'triangle';
        snap.frequency.setValueAtTime(340, now);
        snap.frequency.exponentialRampToValueAtTime(75, now + 0.055);
        sg.gain.setValueAtTime(0.18, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        snap.connect(sg);
        sg.connect(this.sfxGain);
        snap.start(now);
        snap.stop(now + 0.065);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playNpcHurt(isFemale: boolean, isHeavy: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime + 0.025;
      const baseF = isFemale ? 270 + Math.random() * 45 : 118 + Math.random() * 24;
      const dur = isHeavy ? 0.22 : 0.13;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseF * (isHeavy ? 1.18 : 1.05), now);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.68, now + dur);

      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(isFemale ? 980 : 520, now);
      formant.frequency.exponentialRampToValueAtTime(isFemale ? 640 : 340, now + dur);
      formant.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.14 : 0.095, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(formant);
      formant.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playKnockdownThud(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.19);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 280;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.14, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        src.connect(lp);
        lp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.16);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playSignalTick(lit: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(lit ? 1180 : 860, now);
      osc.frequency.exponentialRampToValueAtTime(lit ? 740 : 520, now + 0.024);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playMissionSuccess(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.09;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playCashRegister(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      [880, 1318.5].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.07;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playBirdChirp(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const notes = [1480, 1860, 1620, 2120];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.085;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.045);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.08);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playSleepChime(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      [392.0, 493.88, 587.33].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.14;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playDoorbell(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      // Classic Turkish apartment ding-dong chime (E5 -> C5)
      const notes = [
        { freq: 659.25, t: 0, dur: 0.65, vol: 0.16 },
        { freq: 1318.5, t: 0, dur: 0.35, vol: 0.045 },
        { freq: 523.25, t: 0.32, dur: 0.85, vol: 0.15 },
        { freq: 1046.5, t: 0.32, dur: 0.45, vol: 0.04 },
      ];
      for (const n of notes) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.t);
        g.gain.setValueAtTime(0.001, now + n.t);
        g.gain.linearRampToValueAtTime(n.vol, now + n.t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.dur);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.dur + 0.04);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playDoorSwing(opening: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(opening ? 190 : 145, now);
      osc.frequency.exponentialRampToValueAtTime(opening ? 95 : 72, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playTrashToss(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1100, now);
        bp.frequency.exponentialRampToValueAtTime(380, now + 0.18);
        bp.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.12, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.22);
      }
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(160, now + 0.08);
      thud.frequency.exponentialRampToValueAtTime(62, now + 0.2);
      tg.gain.setValueAtTime(0.001, now + 0.08);
      tg.gain.linearRampToValueAtTime(0.13, now + 0.095);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(now + 0.08);
      thud.stop(now + 0.24);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playAtmBeep(ok = true): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(ok ? 1046.5 : 320, now);
      if (ok) osc.frequency.setValueAtTime(1318.5, now + 0.06);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + (ok ? 0.16 : 0.22));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  private createReverbImpulse(seconds = 2.4, decay = 2.6): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (this.reverbImpulseBuffer) return this.reverbImpulseBuffer;
    const rate = Math.max(8000, ctx.sampleRate || 44100);
    const len = Math.max(1, Math.floor(rate * seconds));
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    this.reverbImpulseBuffer = impulse;
    return impulse;
  }

  public playMenuIntro(forceRestart = false): boolean {
    if (this.settings.muted) return false;
    this.menuMusicAllowed = true;
    if (this.menuMusicPlaying && !forceRestart) return true;

    this.unlock();
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) {
      return false;
    }

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (
            this.menuMusicAllowed &&
            !this.settings.muted &&
            ctx.state === 'running' &&
            (!this.menuMusicPlaying || forceRestart)
          ) {
            this.playMenuIntro(forceRestart);
          }
        })
        .catch(() => {
          // Wait for next user interaction
        });
      return false;
    }

    if (ctx.state !== 'running') {
      return false;
    }

    try {
      this.stopMenuIntro(true);
      this.menuMusicAllowed = true;

      if (!this.settings.muted) {
        const targetMaster = Math.max(0.01, Math.min(1, this.settings.masterVolume));
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(targetMaster, ctx.currentTime);
      }

      // Clean warm master bus with plenty of headroom (zero pumping or clipping)
      const musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      musicGain.gain.linearRampToValueAtTime(0.58, ctx.currentTime + 0.55);

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 180;
      warmth.gain.value = 1.6;

      const airCut = ctx.createBiquadFilter();
      airCut.type = 'lowpass';
      airCut.frequency.value = 4200;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 24;
      compressor.ratio.value = 2.0;
      compressor.attack.value = 0.025;
      compressor.release.value = 0.25;

      musicGain.connect(warmth);
      warmth.connect(airCut);
      airCut.connect(compressor);
      compressor.connect(master);

      this.menuMusicGain = musicGain;
      this.menuMusicNodes = [musicGain, warmth, airCut, compressor];

      // Tight warm hall reverb (no muddy multi-second bleed across chords)
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.22;
      this.menuMusicReverbSend = reverbSend;
      this.menuMusicNodes.push(reverbSend);
      try {
        const reverb = ctx.createConvolver();
        const impulse = this.createReverbImpulse(1.65, 3.2);
        if (impulse) {
          reverb.buffer = impulse;
          const reverbTone = ctx.createBiquadFilter();
          reverbTone.type = 'lowpass';
          reverbTone.frequency.value = 1900;
          reverbSend.connect(reverb);
          reverb.connect(reverbTone);
          reverbTone.connect(musicGain);
          this.menuMusicNodes.push(reverb, reverbTone);
        }
      } catch {
        // Fallback to dry only
      }

      const beat = 60 / 88; // 88 BPM calm Anatolian night groove (~0.682s/beat)
      const bar = beat * 4; // ~2.727s/bar
      const loopBars = 8; // 8 bars (~21.82s) seamless loop
      const loopSec = bar * loopBars;

      // Subtle dotted-eighth delay (strictly dry-out to musicGain — never fed into reverb)
      const delaySend = ctx.createGain();
      delaySend.gain.value = 0.14;
      this.menuMusicDelaySend = delaySend;
      this.menuMusicNodes.push(delaySend);
      try {
        const delay = ctx.createDelay(1.0);
        delay.delayTime.value = beat * 0.75;
        const delayFeedback = ctx.createGain();
        delayFeedback.gain.value = 0.18;
        const delayFilter = ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 1500;
        delaySend.connect(delay);
        delay.connect(delayFilter);
        delayFilter.connect(delayFeedback);
        delayFeedback.connect(delay);
        delayFilter.connect(musicGain);
        this.menuMusicDelayFeedback = delayFeedback;
        this.menuMusicNodes.push(delay, delayFeedback, delayFilter);
      } catch {
        // Fallback to dry only
      }

      const registerSource = (src: AudioScheduledSourceNode) => {
        this.menuMusicSources.add(src);
        src.onended = () => {
          this.menuMusicSources.delete(src);
        };
      };

      const scheduleLoopCycle = (cycleStart: number) => {
        if (!this.menuMusicAllowed || !this.menuMusicGain || !this.ctx || this.ctx.state !== 'running') {
          return;
        }
        const mGain = this.menuMusicGain;
        const rSend = this.menuMusicReverbSend;
        const dSend = this.menuMusicDelaySend;

        const scheduleRhodesChord = (
          freqs: number[],
          startBeat: number,
          lenBeats: number,
          vol: number
        ) => {
          const t = cycleStart + startBeat * beat;
          const dur = lenBeats * beat;

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1100, t);
          filter.frequency.exponentialRampToValueAtTime(520, t + dur);
          filter.Q.value = 0.6;

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(vol, t + 0.12);
          env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          filter.connect(env);
          env.connect(mGain);
          if (rSend) env.connect(rSend);

          const perVoice = 1 / Math.max(1, freqs.length);
          freqs.forEach((f, idx) => {
            const oscA = ctx.createOscillator();
            const oscB = ctx.createOscillator();
            const gA = ctx.createGain();
            const gB = ctx.createGain();
            oscA.type = 'sine';
            oscB.type = 'triangle';
            // Subtle ±1.2 cent analog warmth (no seasick beating)
            oscA.frequency.setValueAtTime(f, t);
            oscB.frequency.setValueAtTime(f * (idx % 2 === 0 ? 1.0007 : 0.9993), t);
            gA.gain.value = perVoice * 0.84;
            gB.gain.value = perVoice * 0.16;
            oscA.connect(gA);
            oscB.connect(gB);
            gA.connect(filter);
            gB.connect(filter);
            registerSource(oscA);
            registerSource(oscB);
            oscA.start(t);
            oscB.start(t);
            oscA.stop(t + dur + 0.05);
            oscB.stop(t + dur + 0.05);
          });
        };

        // Clean warm bass strictly in audible speaker range (87–147 Hz, zero sub-50Hz rumble)
        const scheduleBass = (freq: number, startBeat: number, lenBeats: number, vol = 0.22) => {
          const t = cycleStart + startBeat * beat;
          const dur = lenBeats * beat;
          const osc = ctx.createOscillator();
          const harm = ctx.createOscillator();
          const harmG = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'sine';
          harm.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          harm.frequency.setValueAtTime(freq, t);
          harmG.gain.value = 0.34;
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(340, t);
          filter.frequency.exponentialRampToValueAtTime(190, t + dur);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.032);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(filter);
          harm.connect(harmG);
          harmG.connect(filter);
          filter.connect(g);
          g.connect(mGain);
          registerSource(osc);
          registerSource(harm);
          osc.start(t);
          harm.start(t);
          osc.stop(t + dur + 0.04);
          harm.stop(t + dur + 0.04);
        };

        // Silky nylon-guitar / acoustic pluck (triangle + gentle sine overtone, no sawtooth buzz)
        const scheduleLead = (
          freq: number,
          startBeat: number,
          lenBeats: number,
          vol: number,
          slideFrom?: number,
          addVibrato = false
        ) => {
          const t = cycleStart + startBeat * beat;
          const dur = lenBeats * beat;
          const osc = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const osc2Gain = ctx.createGain();
          const lpf = ctx.createBiquadFilter();
          const g = ctx.createGain();

          osc.type = 'triangle';
          osc2.type = 'sine';
          osc2Gain.gain.value = 0.22;

          if (slideFrom && slideFrom > 0) {
            osc.frequency.setValueAtTime(slideFrom, t);
            osc.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
            osc2.frequency.setValueAtTime(slideFrom * 2, t);
            osc2.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.055);
          } else {
            osc.frequency.setValueAtTime(freq, t);
            osc2.frequency.setValueAtTime(freq * 2, t);
          }

          if (addVibrato && dur > 0.65) {
            const vib = ctx.createOscillator();
            const vibG = ctx.createGain();
            vib.type = 'sine';
            vib.frequency.value = 4.8;
            vibG.gain.setValueAtTime(0, t);
            vibG.gain.linearRampToValueAtTime(freq * 0.0045, t + Math.min(0.26, dur * 0.38));
            vib.connect(vibG);
            vibG.connect(osc.frequency);
            registerSource(vib);
            vib.start(t);
            vib.stop(t + dur + 0.04);
          }

          lpf.type = 'lowpass';
          lpf.frequency.setValueAtTime(Math.min(2400, freq * 4.2), t);
          lpf.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.6), t + dur);
          lpf.Q.value = 0.9;

          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          osc.connect(lpf);
          osc2.connect(osc2Gain);
          osc2Gain.connect(lpf);
          lpf.connect(g);
          g.connect(mGain);
          if (dSend) g.connect(dSend);
          if (rSend) g.connect(rSend);

          registerSource(osc);
          registerSource(osc2);
          osc.start(t);
          osc2.start(t);
          osc.stop(t + dur + 0.05);
          osc2.stop(t + dur + 0.05);
        };

        const scheduleKick = (startBeat: number, vol = 0.24) => {
          const t = cycleStart + startBeat * beat;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(105, t);
          osc.frequency.exponentialRampToValueAtTime(48, t + 0.11);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          osc.connect(g);
          g.connect(mGain);
          registerSource(osc);
          osc.start(t);
          osc.stop(t + 0.2);
        };

        const scheduleRim = (startBeat: number, vol = 0.085, pitch = 1200) => {
          if (!this.noiseBuffer) return;
          const t = cycleStart + startBeat * beat;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = pitch;
          bp.Q.value = 2.4;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
          src.connect(bp);
          bp.connect(g);
          g.connect(mGain);
          if (rSend) g.connect(rSend);
          registerSource(src);
          src.start(t);
          src.stop(t + 0.07);
        };

        const scheduleShaker = (startBeat: number, vol = 0.024) => {
          if (!this.noiseBuffer) return;
          const t = cycleStart + startBeat * beat;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6200;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol, t + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
          src.connect(hp);
          hp.connect(g);
          g.connect(mGain);
          registerSource(src);
          src.start(t);
          src.stop(t + 0.06);
        };

        // Pure D natural minor 8-bar progression — ZERO semitone clusters, ZERO augmented/tritone clashes
        // Dm9 -> Cadd9 -> Bbmaj7 -> Am7 -> Gm7 -> Fmaj7 -> Gm7 -> Am7
        const prog: Array<{ chord: number[]; bass: number }> = [
          { chord: [174.61, 220.0, 261.63, 329.63], bass: 146.83 }, // Bar 0: Dm9 (F3-A3-C4-E4 / D3)
          { chord: [164.81, 196.0, 261.63, 293.66], bass: 130.81 }, // Bar 1: Cadd9 (E3-G3-C4-D4 / C3)
          { chord: [146.83, 174.61, 220.0, 293.66], bass: 116.54 }, // Bar 2: Bbmaj7 (D3-F3-A3-D4 / Bb2)
          { chord: [164.81, 196.0, 261.63, 329.63], bass: 110.0 }, // Bar 3: Am7 (E3-G3-C4-E4 / A2)
          { chord: [174.61, 233.08, 293.66, 392.0], bass: 98.0 }, // Bar 4: Gm7 (F3-Bb3-D4-G4 / G2)
          { chord: [174.61, 220.0, 261.63, 329.63], bass: 87.31 }, // Bar 5: Fmaj7 (F3-A3-C4-E4 / F2)
          { chord: [174.61, 233.08, 293.66, 392.0], bass: 98.0 }, // Bar 6: Gm7 (F3-Bb3-D4-G4 / G2)
          { chord: [164.81, 196.0, 261.63, 329.63], bass: 110.0 }, // Bar 7: Am7 (E3-G3-C4-E4 / A2)
        ];

        prog.forEach((p, barIdx) => {
          const b = barIdx * 4;
          scheduleRhodesChord(p.chord, b, 3.85, 0.34);

          // Relaxed, warm pocket bass
          scheduleBass(p.bass, b, 1.55, 0.23);
          scheduleBass(p.bass, b + 2.0, 1.15, 0.16);
          if (barIdx % 2 === 1) {
            scheduleBass(p.bass * 1.12246, b + 3.25, 0.65, 0.12); // soft whole-step walk
          }

          // Subtle urban night groove
          scheduleKick(b, 0.24);
          scheduleKick(b + 2.5, 0.19);
          scheduleRim(b + 1.0, 0.085, 1260);
          scheduleRim(b + 3.0, 0.095, 1140);
          for (let s = 0; s < 8; s++) {
            scheduleShaker(b + s * 0.5 + (s % 2 === 1 ? 0.025 : 0), s % 2 === 0 ? 0.018 : 0.026);
          }
        });

        // Clean, lyrical D natural minor melody — every note sits cleanly inside its bar's harmony
        // [freq, startBeat, lengthBeats, volume, slideFrom?, vibrato?]
        const melody: Array<[number, number, number, number, number?, boolean?]> = [
          // Bar 0 (Dm9: D F A C E)
          [440.0, 0.0, 1.35, 0.21, 392.0, true], // A4
          [523.25, 1.5, 0.9, 0.19], // C5
          [587.33, 2.5, 1.3, 0.22, 523.25, true], // D5
          // Bar 1 (Cadd9: C E G D)
          [523.25, 4.0, 1.4, 0.2], // C5
          [440.0, 5.5, 0.85, 0.17], // A4
          [392.0, 6.5, 1.3, 0.19], // G4
          // Bar 2 (Bbmaj7: Bb D F A)
          [349.23, 8.0, 1.35, 0.19], // F4
          [392.0, 9.5, 0.9, 0.18], // G4
          [440.0, 10.5, 1.3, 0.21, 392.0, true], // A4
          // Bar 3 (Am7: A C E G)
          [392.0, 12.0, 1.15, 0.18], // G4
          [329.63, 13.25, 1.45, 0.19, 349.23, true], // E4
          // Bar 4 (Gm7: G Bb D F)
          [466.16, 16.0, 1.35, 0.2, 440.0, true], // Bb4
          [523.25, 17.5, 0.9, 0.19], // C5
          [587.33, 18.5, 1.35, 0.22, 523.25, true], // D5
          // Bar 5 (Fmaj7: F A C E)
          [659.25, 20.0, 1.25, 0.2, 587.33, true], // E5
          [523.25, 21.5, 0.9, 0.19], // C5
          [440.0, 22.5, 1.3, 0.18], // A4
          // Bar 6 (Gm7: G Bb D F)
          [466.16, 24.0, 1.3, 0.19], // Bb4
          [440.0, 25.5, 0.9, 0.18], // A4
          [392.0, 26.5, 1.3, 0.18], // G4
          // Bar 7 (Am7: A C E G -> gentle cadence back to A4/Dm9)
          [329.63, 28.0, 1.35, 0.18], // E4
          [392.0, 29.5, 0.9, 0.17], // G4
          [440.0, 30.5, 1.3, 0.19], // A4
        ];

        melody.forEach(([f, st, len, vol, slide, vib]) => {
          scheduleLead(f, st, len, vol, slide, vib);
        });

        // Schedule next seamless loop right on the bar boundary (clamped if tab was throttled)
        const nextCycleStart = cycleStart + loopSec;
        const delayMs = Math.max(250, Math.round((nextCycleStart - ctx.currentTime - 0.18) * 1000));
        this.menuMusicLoopTimer = window.setTimeout(() => {
          if (!this.menuMusicAllowed || !this.ctx || this.ctx.state !== 'running') return;
          scheduleLoopCycle(Math.max(nextCycleStart, this.ctx.currentTime + 0.05));
        }, delayMs);
      };

      const startTime = ctx.currentTime + 0.05;
      this.emitMenuMusicState(true);
      scheduleLoopCycle(startTime);

      return true;
    } catch (err) {
      console.warn('[Audio] Menü müziği başlatılamadı:', err);
      this.emitMenuMusicState(false);
      return false;
    }
  }

  public stopMenuIntro(immediate = false, fadeSec = 1.2): void {
    this.menuMusicAllowed = false;
    if (this.menuMusicLoopTimer !== null) {
      window.clearTimeout(this.menuMusicLoopTimer);
      this.menuMusicLoopTimer = null;
    }
    if (this.menuMusicDisconnectTimer !== null) {
      window.clearTimeout(this.menuMusicDisconnectTimer);
      this.menuMusicDisconnectTimer = null;
    }
    const g = this.menuMusicGain;
    const nodes = this.menuMusicNodes;
    const sources = Array.from(this.menuMusicSources);
    const delayFb = this.menuMusicDelayFeedback;
    const ctx = this.ctx;

    this.menuMusicGain = null;
    this.menuMusicReverbSend = null;
    this.menuMusicDelaySend = null;
    this.menuMusicDelayFeedback = null;
    this.menuMusicNodes = [];
    this.emitMenuMusicState(false);

    const cleanupGraph = () => {
      for (const src of sources) {
        try {
          src.onended = null;
          src.stop();
        } catch {
          // Already stopped
        }
        try {
          src.disconnect();
        } catch {
          // Already disconnected
        }
      }
      this.menuMusicSources.clear();
      if (delayFb) {
        try {
          delayFb.gain.setValueAtTime(0, ctx?.currentTime ?? 0);
        } catch {
          // Ignore
        }
      }
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Ignore
        }
      }
    };

    if (!g || !ctx || ctx.state === 'closed') {
      cleanupGraph();
      return;
    }
    try {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      if (immediate) {
        g.gain.setValueAtTime(0, now);
        cleanupGraph();
      } else {
        const clampedFade = Math.max(0.25, fadeSec);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + clampedFade);
        this.menuMusicDisconnectTimer = window.setTimeout(() => {
          this.menuMusicDisconnectTimer = null;
          cleanupGraph();
        }, Math.round(clampedFade * 1000) + 120);
      }
    } catch {
      cleanupGraph();
    }
  }

  public dispose(): void {
    this.stopMenuIntro(true);
    try {
      this.oscFundamental?.stop();
      this.oscHarmonic?.stop();
      this.oscSub?.stop();
      this.lfoPulse?.stop();
      this.skidNoiseNode?.stop();
      this.windNoiseNode?.stop();
      this.rainNoiseNode?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore audio cleanup errors
    }
    this.reverbImpulseBuffer = null;
    this.noiseBuffer = null;
    this.ctx = null;
  }
}
