import { BikeSoundProfile, ExhaustType, GameSettings, MotorcycleClass } from './types';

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
  private oscWhine: OscillatorNode | null = null;
  private harmGainNode: GainNode | null = null;
  private subGainNode: GainNode | null = null;
  private whineGainNode: GainNode | null = null;
  private lfoPulse: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;
  private pulseGain: GainNode | null = null;
  private driveShaper: WaveShaperNode | null = null;
  private exhaustBodyFilter: BiquadFilterNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private currentArchetype = '';
  private engineActive = false;

  private noiseBuffer: AudioBuffer | null = null;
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
  private stepAlt = 0;
  private lastBackfireTime = 0;
  private lastGearShiftTime = 0;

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

        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-24, this.ctx.currentTime);
        compressor.knee.setValueAtTime(28, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(5, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.008, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.22, this.ctx.currentTime);

        this.sfxGain.connect(this.masterGain);
        this.engineGain.connect(this.masterGain);
        this.masterGain.connect(compressor);
        compressor.connect(this.ctx.destination);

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
    this.pulseGain.gain.value = 0.52;

    this.driveShaper = this.ctx.createWaveShaper();
    this.driveShaper.curve = makeSaturationCurve(3.2);
    this.driveShaper.oversample = '2x';

    // Warm subtle exhaust canister body resonance (never harsh or loud)
    this.exhaustBodyFilter = this.ctx.createBiquadFilter();
    this.exhaustBodyFilter.type = 'peaking';
    this.exhaustBodyFilter.frequency.value = 140;
    this.exhaustBodyFilter.Q.value = 1.0;
    this.exhaustBodyFilter.gain.value = 1.0;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 210;
    this.engineFilter.Q.value = 0.85;

    this.pulseGain.connect(this.driveShaper);
    this.driveShaper.connect(this.exhaustBodyFilter);
    this.exhaustBodyFilter.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    // Smooth primary 4-stroke combustion sawtooth (low-pass filtered for realism)
    this.oscFundamental = this.ctx.createOscillator();
    this.oscFundamental.type = 'triangle';
    this.oscFundamental.frequency.value = 46;

    // Soft triangle mechanical/intake harmonic (replaces harsh square buzz)
    this.oscHarmonic = this.ctx.createOscillator();
    this.oscHarmonic.type = 'triangle';
    this.oscHarmonic.frequency.value = 92;
    this.harmGainNode = this.ctx.createGain();
    this.harmGainNode.gain.value = 0.16;

    // Deep muted exhaust sub-thump
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 23;
    this.subGainNode = this.ctx.createGain();
    this.subGainNode.gain.value = 0.65;

    // Distinct intake hum / CVT belt / inline-4 gear whine voice (subtle)
    this.oscWhine = this.ctx.createOscillator();
    this.oscWhine.type = 'sine';
    this.oscWhine.frequency.value = 880;
    this.whineGainNode = this.ctx.createGain();
    this.whineGainNode.gain.value = 0;

    // Subtle cylinder stroke amplitude flutter ("pat-pat-pat" at idle)
    this.lfoPulse = this.ctx.createOscillator();
    this.lfoPulse.type = 'sine';
    this.lfoPulse.frequency.value = 10.5;
    this.lfoDepth = this.ctx.createGain();
    this.lfoDepth.gain.value = 0.11;
    this.lfoPulse.connect(this.lfoDepth);
    this.lfoDepth.connect(this.pulseGain.gain);

    this.oscFundamental.connect(this.pulseGain);
    this.oscHarmonic.connect(this.harmGainNode);
    this.harmGainNode.connect(this.pulseGain);
    this.oscSub.connect(this.subGainNode);
    this.subGainNode.connect(this.pulseGain);
    this.oscWhine.connect(this.whineGainNode);
    this.whineGainNode.connect(this.engineFilter);

    this.oscFundamental.start();
    this.oscHarmonic.start();
    this.oscSub.start();
    this.oscWhine.start();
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
    const amb = Math.max(0, Math.min(1, this.settings.ambientVolume ?? 0.75));
    const clampedSpeed = Math.max(0, Math.min(1, speedRatio));
    // Soft city air base + gentle rising wind rush
    const windLevel = (0.008 + clampedSpeed * clampedSpeed * 0.042) * amb;
    this.windFilter.frequency.setTargetAtTime(200 + clampedSpeed * 480, now, 0.08);
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
    this.rainGain.gain.setTargetAtTime(isRaining ? 0.032 * amb : 0, now, 0.18);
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
    bikeClass: MotorcycleClass = 'city',
    soundProfile?: BikeSoundProfile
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
      if (this.whineGainNode) {
        this.whineGainNode.gain.setTargetAtTime(0, now, 0.08);
      }
    } else {
      this.engineActive = true;

      // Switch oscillator waveforms & timbre whenever the active bike model changes
      const archKey = soundProfile?.archetype ?? bikeClass;
      if (archKey !== this.currentArchetype) {
        this.currentArchetype = archKey;
        try {
          this.oscFundamental.type = soundProfile?.fundamentalWave === 'sawtooth' ? 'triangle' : (soundProfile?.fundamentalWave ?? 'triangle');
          this.oscHarmonic.type = soundProfile?.harmonicWave ?? 'triangle';
        } catch {
          // Ignore unsupported oscillator type
        }
      }

      const exhaustPitchMult =
        exhaust === 'sc_shorty'
          ? 1.2
          : exhaust === 'carbon_gp'
          ? 1.15
          : exhaust === 'titanium'
          ? 1.11
          : exhaust === 'pro_race'
          ? 1.07
          : exhaust === 'dual'
          ? 0.91
          : 1.0;

      const clampedRpm = Number.isFinite(rpmRatio) ? Math.max(0, Math.min(1.05, rpmRatio)) : 0;
      const safeBasePitch = Number.isFinite(basePitch) && basePitch > 10 ? basePitch : 60;

      let f0: number;
      let harmRatio: number;
      let harmLevel: number;
      let subLevel: number;
      let pulseRate: number;
      let pulseDepth: number;
      let bodyFreqBase: number;
      let limiterRate: number;
      let whineFreqBase: number;
      let whineLevelBase: number;

      if (soundProfile) {
        const rpmCurve = Math.pow(clampedRpm, soundProfile.cylinders === 4 ? 1.08 : 0.92);
        f0 = Math.max(
          18,
          (soundProfile.idleRpmHz + (soundProfile.peakRpmHz - soundProfile.idleRpmHz) * rpmCurve) *
            exhaustPitchMult
        );
        harmRatio = soundProfile.harmRatio;
        harmLevel = soundProfile.harmLevel;
        subLevel = soundProfile.subLevel;
        pulseRate = soundProfile.pulseRate + clampedRpm * (18 + soundProfile.cylinders * 8);
        pulseDepth = soundProfile.pulseDepth * (1.06 - clampedRpm * 0.56);
        bodyFreqBase = soundProfile.bodyFreq;
        limiterRate = soundProfile.limiterRate;
        whineFreqBase = soundProfile.whineFreq;
        whineLevelBase = soundProfile.whineLevel;
      } else {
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
        f0 = Math.max(18, safeBasePitch * 0.62 * classMult * exhaustPitchMult * (0.68 + clampedRpm * 2.45));
        harmRatio = bikeClass === 'muscle' || bikeClass === 'starter' ? 1.5 : bikeClass === 'naked' ? 1.65 : 2.0;
        harmLevel = 0.18;
        subLevel = 0.62;
        pulseRate = 10.5 + clampedRpm * 26;
        pulseDepth = 0.18 * (1.05 - clampedRpm * 0.55);
        bodyFreqBase = 195;
        limiterRate = 68;
        whineFreqBase = 900;
        whineLevelBase = 0.04;
      }

      this.oscFundamental.frequency.setTargetAtTime(f0, now, 0.03);
      this.oscHarmonic.frequency.setTargetAtTime(f0 * harmRatio, now, 0.03);
      this.oscSub.frequency.setTargetAtTime(Math.max(12, f0 * 0.5), now, 0.03);
      if (this.harmGainNode) this.harmGainNode.gain.setTargetAtTime(harmLevel, now, 0.05);
      if (this.subGainNode) this.subGainNode.gain.setTargetAtTime(subLevel, now, 0.05);

      if (this.oscWhine && this.whineGainNode) {
        const wFreq = whineFreqBase * (0.45 + clampedRpm * 0.92);
        const wLevel = whineLevelBase * (throttle ? 1.0 : 0.45) * (0.15 + clampedRpm * 0.85);
        this.oscWhine.frequency.setTargetAtTime(wFreq, now, 0.04);
        this.whineGainNode.gain.setTargetAtTime(Math.min(0.028, wLevel * 0.42), now, 0.05);
      }

      this.lfoPulse.frequency.setTargetAtTime(pulseRate, now, 0.045);
      this.lfoDepth.gain.setTargetAtTime(pulseDepth, now, 0.045);

      // Muffler resonance EQ uniquely blends bike body tone with chosen exhaust pipe
      const exhaustBodyShift =
        exhaust === 'pro_race'
          ? 1.12
          : exhaust === 'sc_shorty'
          ? 1.24
          : exhaust === 'carbon_gp'
          ? 1.32
          : exhaust === 'titanium'
          ? 1.38
          : exhaust === 'dual'
          ? 0.84
          : 1.0;
      const bodyBoost =
        exhaust === 'pro_race'
          ? 1.5
          : exhaust === 'sc_shorty'
          ? 1.35
          : exhaust === 'carbon_gp'
          ? 1.2
          : exhaust === 'titanium'
          ? 1.0
          : exhaust === 'dual'
          ? 0.85
          : 0.5;
      this.exhaustBodyFilter.frequency.setTargetAtTime(Math.max(85, Math.min(540, bodyFreqBase * exhaustBodyShift)), now, 0.05);
      this.exhaustBodyFilter.gain.setTargetAtTime(bodyBoost, now, 0.05);

      const baseCutoff =
        exhaust === 'pro_race'
          ? 240
          : exhaust === 'sc_shorty'
          ? 225
          : exhaust === 'carbon_gp'
          ? 210
          : exhaust === 'titanium'
          ? 195
          : exhaust === 'dual'
          ? 170
          : 160;
      const rpmCutoffSpan =
        (soundProfile?.cylinders === 4 ? 620 : soundProfile?.archetype.startsWith('mx_') ? 520 : 420) *
        (exhaust === 'stock' ? 0.78 : exhaust === 'dual' ? 0.88 : 1.02);
      const cutoff = baseCutoff + clampedRpm * rpmCutoffSpan + (throttle ? 95 : 0);
      this.engineFilter.frequency.setTargetAtTime(Math.min(980, cutoff), now, 0.05);

      const exhaustVolBoost =
        exhaust === 'pro_race'
          ? 1.12
          : exhaust === 'sc_shorty'
          ? 1.1
          : exhaust === 'carbon_gp'
          ? 1.08
          : exhaust === 'titanium'
          ? 1.06
          : exhaust === 'dual'
          ? 1.04
          : 1.0;
      const isLimiter = throttle && clampedRpm > 0.94;
      const limiterGate = isLimiter ? (Math.sin(now * limiterRate) > 0.2 ? 0.88 : 1.02) : 1.0;
      const targetVol =
        this.settings.engineVolume *
        exhaustVolBoost *
        limiterGate *
        (0.015 + clampedRpm * 0.024 + (throttle ? 0.011 : 0));
      this.engineGain.gain.setTargetAtTime(Math.min(0.064, targetVol), now, isLimiter ? 0.03 : 0.06);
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

  public playGarageRev(
    basePitch: number,
    exhaust: ExhaustType,
    bikeClass: MotorcycleClass,
    soundProfile?: BikeSoundProfile
  ): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const idle = soundProfile?.idleRpmHz ?? basePitch * 0.65;
      const peak = soundProfile?.peakRpmHz ?? basePitch * 2.2;
      const osc = this.ctx.createOscillator();
      osc.type = soundProfile?.fundamentalWave ?? 'sawtooth';
      osc.frequency.setValueAtTime(idle * 1.1, now);
      osc.frequency.exponentialRampToValueAtTime(peak * 0.92, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(idle * 1.25, now + 0.78);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(240, now);
      lp.frequency.exponentialRampToValueAtTime(820, now + 0.34);
      lp.frequency.exponentialRampToValueAtTime(260, now + 0.78);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.055 * Math.max(0.35, this.settings.engineVolume), now + 0.05);
      g.gain.setValueAtTime(0.048 * Math.max(0.35, this.settings.engineVolume), now + 0.38);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.82);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.86);

      if (bikeClass === 'sport' || bikeClass === 'naked' || bikeClass === 'motocross' || exhaust !== 'stock') {
        window.setTimeout(() => this.playBackfire(exhaust, soundProfile?.crackFreq), 420);
      }
    } catch {
      // Ignore transient WebAudio error
    }
  }

  public playBackfire(exhaust: ExhaustType, customCrackFreq?: number): void {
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
          Math.min(460, customCrackFreq ??
          (exhaust === 'sc_shorty'
            ? 460
            : exhaust === 'carbon_gp'
            ? 420
            : exhaust === 'pro_race'
            ? 390
            : exhaust === 'titanium'
            ? 350
            : 260));
        bp.frequency.setValueAtTime(crackFreq, t);
        bp.frequency.exponentialRampToValueAtTime(92, t + 0.12);
        bp.Q.value = 1.1;

        const ng = this.ctx.createGain();
        const level =
          exhaust === 'pro_race'
            ? 0.048
            : exhaust === 'sc_shorty'
            ? 0.044
            : exhaust === 'carbon_gp'
            ? 0.04
            : exhaust === 'titanium'
            ? 0.036
            : exhaust === 'dual'
            ? 0.03
            : 0.022;
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(level, t + 0.009);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(t);
        src.stop(t + 0.14);

        const thump = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(exhaust === 'pro_race' ? 128 : 108, t);
        thump.frequency.exponentialRampToValueAtTime(34, t + 0.1);
        tg.gain.setValueAtTime(level * 0.65, t);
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

  public stopEngineImmediately(): void {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineActive = false;
    this.engineGain.gain.cancelScheduledValues(now);
    this.engineGain.gain.setTargetAtTime(0, now, 0.025);
    if (this.whineGainNode) {
      this.whineGainNode.gain.cancelScheduledValues(now);
      this.whineGainNode.gain.setTargetAtTime(0, now, 0.025);
    }
    this.currentArchetype = '';
  }

  public playStarter(bikeClass: MotorcycleClass = 'city', soundProfile?: BikeSoundProfile): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const isSmall = bikeClass === 'starter' || bikeClass === 'scooter';
      const isSport = bikeClass === 'sport' || bikeClass === 'naked';
      const isMx = bikeClass === 'motocross';
      const crankStart = soundProfile ? Math.max(95, soundProfile.idleRpmHz * 3.1) : isSmall ? 190 : isSport ? 165 : 145;
      const revStart = soundProfile ? soundProfile.idleRpmHz * 1.15 : isSmall ? 78 : isSport ? 88 : 62;
      const revPeak = soundProfile ? Math.min(280, soundProfile.peakRpmHz * 0.52) : isSmall ? 132 : isSport ? 195 : 124;

      const cranks = isMx ? [0, 0.12] : isSport ? [0, 0.09] : [0, 0.14];
      cranks.forEach((offset) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = isMx ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(crankStart, now + offset);
        osc.frequency.exponentialRampToValueAtTime(crankStart * 1.38, now + offset + 0.075);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(isSmall ? 0.032 : 0.044, now + offset + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });

      const rev = this.ctx.createOscillator();
      const rf = this.ctx.createBiquadFilter();
      const rg = this.ctx.createGain();
      rev.type = soundProfile?.fundamentalWave ?? 'sawtooth';
      rev.frequency.setValueAtTime(revStart, now + 0.25);
      rev.frequency.exponentialRampToValueAtTime(revPeak, now + (isSport ? 0.36 : 0.39));
      rev.frequency.exponentialRampToValueAtTime(revStart * 1.05, now + 0.62);
      rf.type = 'lowpass';
      rf.frequency.value = isSport ? 680 : isMx ? 540 : 400;
      rg.gain.setValueAtTime(0.001, now + 0.25);
      rg.gain.linearRampToValueAtTime(isSmall ? 0.052 : 0.074, now + 0.31);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
      rev.connect(rf);
      rf.connect(rg);
      rg.connect(this.sfxGain);
      rev.start(now + 0.25);
      rev.stop(now + 0.66);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playCustomerChime(kind: 'pickup' | 'dropoff' = 'pickup'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const notes = kind === 'dropoff' ? [523.25, 659.25, 783.99] : [440, 587.33];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.075);
        g.gain.setValueAtTime(0.001, now + i * 0.075);
        g.gain.linearRampToValueAtTime(0.055, now + i * 0.075 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.24);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.25);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playMessagePing(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.09);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.042, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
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

  public playFootstep(
    sprinting: boolean,
    surface: 'asphalt' | 'dirt' | 'offroad' | 'tile' | 'wood' = 'asphalt'
  ): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const interval = sprinting ? 0.245 : 0.39;
      if (now - this.lastStepTime < interval) return;
      this.lastStepTime = now;
      this.stepAlt = 1 - this.stepAlt;
      const altBias = this.stepAlt === 0 ? 1.0 : 0.91;
      const rnd = 0.94 + Math.random() * 0.12;
      const runGain = sprinting ? 1.38 : 1.0;

      // 1) Heel-strike low impact body (distinct resonant pitch per surface)
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = surface === 'wood' ? 'triangle' : 'sine';
      const baseHz =
        surface === 'wood'
          ? 168
          : surface === 'tile'
          ? 142
          : surface === 'dirt'
          ? 92
          : surface === 'offroad'
          ? 78
          : 112;
      const endHz =
        surface === 'wood'
          ? 64
          : surface === 'tile'
          ? 58
          : surface === 'offroad'
          ? 36
          : 44;
      osc.frequency.setValueAtTime(baseHz * altBias * rnd, now);
      osc.frequency.exponentialRampToValueAtTime(endHz * rnd, now + (surface === 'wood' ? 0.085 : 0.06));
      const bodyVol =
        (surface === 'tile' ? 0.065 : surface === 'wood' ? 0.095 : surface === 'offroad' ? 0.06 : 0.082) *
        runGain *
        altBias;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(bodyVol, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'wood' ? 0.1 : 0.072));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.11);

      // 2) Surface texture grit / toe-scuff layer (bandpass filtered noise)
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        const gritFreq =
          surface === 'tile'
            ? 2450
            : surface === 'wood'
            ? 740
            : surface === 'dirt'
            ? 1420
            : surface === 'offroad'
            ? 980
            : 1680;
        bp.frequency.setValueAtTime(gritFreq * rnd, now);
        bp.frequency.exponentialRampToValueAtTime(gritFreq * 0.52, now + 0.065);
        bp.Q.value = surface === 'tile' ? 3.2 : surface === 'dirt' ? 1.05 : surface === 'offroad' ? 0.85 : 1.5;

        const ng = this.ctx.createGain();
        const gritVol =
          (surface === 'tile' ? 0.058 : surface === 'dirt' ? 0.072 : surface === 'offroad' ? 0.06 : 0.048) *
          runGain *
          altBias;
        ng.gain.setValueAtTime(0.001, now + 0.004);
        ng.gain.linearRampToValueAtTime(gritVol, now + 0.014);
        ng.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'dirt' || surface === 'offroad' ? 0.095 : 0.058));

        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now + Math.random() * 0.01);
        src.stop(now + 0.11);

        // 3) Subtle crisp tile click or asphalt sole tap delayed slightly (heel-to-toe roll)
        if (surface === 'tile' || surface === 'asphalt' || sprinting) {
          const toeT = now + (sprinting ? 0.032 : 0.052);
          const toeSrc = this.ctx.createBufferSource();
          toeSrc.buffer = this.noiseBuffer;
          const toeBp = this.ctx.createBiquadFilter();
          toeBp.type = 'bandpass';
          toeBp.frequency.value = (surface === 'tile' ? 3100 : 1950) * rnd;
          toeBp.Q.value = surface === 'tile' ? 4.0 : 2.1;
          const toeG = this.ctx.createGain();
          toeG.gain.setValueAtTime(0.001, toeT);
          toeG.gain.linearRampToValueAtTime((surface === 'tile' ? 0.034 : 0.022) * runGain, toeT + 0.006);
          toeG.gain.exponentialRampToValueAtTime(0.001, toeT + 0.034);
          toeSrc.connect(toeBp);
          toeBp.connect(toeG);
          toeG.connect(this.sfxGain);
          toeSrc.start(toeT);
          toeSrc.stop(toeT + 0.04);
        }
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playLandingStep(surface: 'asphalt' | 'dirt' | 'offroad' | 'tile' | 'wood' = 'asphalt'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = surface === 'wood' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(surface === 'wood' ? 132 : 108, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.17);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = surface === 'tile' ? 2100 : surface === 'dirt' ? 1150 : 1400;
        bp.Q.value = 1.2;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.095, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.12);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playMountFoley(kind: 'mount_step' | 'mount_seat' | 'dismount_kick' | 'dismount_land'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      if (kind === 'mount_step' && this.noiseBuffer) {
        // Leather jacket & pants fabric shift as leg lifts over tail
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(720, now);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.16);
        bp.Q.value = 1.0;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.06, now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.2);
      } else if (kind === 'mount_seat') {
        // Soft saddle foam compression thud + suspension creak
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(98, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.14);

        const click = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(1480, now + 0.06);
        click.frequency.exponentialRampToValueAtTime(620, now + 0.095);
        cg.gain.setValueAtTime(0.045, now + 0.06);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        click.connect(cg);
        cg.connect(this.sfxGain);
        click.start(now + 0.06);
        click.stop(now + 0.11);
      } else if (kind === 'dismount_kick') {
        // Classic metallic side-stand flick clink
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1750, now);
        osc.frequency.exponentialRampToValueAtTime(840, now + 0.055);
        g.gain.setValueAtTime(0.075, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.07);

        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(520, now + 0.05);
        osc2.frequency.exponentialRampToValueAtTime(240, now + 0.11);
        g2.gain.setValueAtTime(0.06, now + 0.05);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc2.connect(g2);
        g2.connect(this.sfxGain);
        osc2.start(now + 0.05);
        osc2.stop(now + 0.13);
      } else if (kind === 'dismount_land') {
        this.playFootstep(false, 'asphalt');
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playShopBell(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      // Realistic Turkish corner-shop brass entry bell ("ding-ting")
      const chimes = [
        { freq: 1568, t: 0, dur: 0.55, vol: 0.075 },
        { freq: 3136, t: 0, dur: 0.28, vol: 0.025 },
        { freq: 2093, t: 0.11, dur: 0.62, vol: 0.068 },
        { freq: 4186, t: 0.11, dur: 0.3, vol: 0.02 },
      ];
      for (const c of chimes) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(c.freq, now + c.t);
        g.gain.setValueAtTime(0.001, now + c.t);
        g.gain.linearRampToValueAtTime(c.vol, now + c.t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0008, now + c.t + c.dur);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + c.t);
        osc.stop(now + c.t + c.dur + 0.03);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playGearShift(upshift: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastGearShiftTime < 0.22) return;
    this.lastGearShiftTime = now;
    try {
      // Subtle crisp sequential dog-box shifter "clack"
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(upshift ? 420 : 320, now);
      osc.frequency.exponentialRampToValueAtTime(upshift ? 185 : 140, now + 0.045);
      g.gain.setValueAtTime(0.048, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = upshift ? 1650 : 1220;
        bp.Q.value = 2.6;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.026, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.042);
      }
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

  public playZabitaAlert(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const freqs = [660, 880, 660, 880];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        const t = now + idx * 0.16;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.linearRampToValueAtTime(idx % 2 === 0 ? 740 : 960, t + 0.14);
        lp.type = 'lowpass';
        lp.frequency.value = 1600;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.07, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.155);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.165);
      });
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

  public playLighterFlick(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      if (this.noiseBuffer) {
        // Metallic flint strike burst
        const flint = this.ctx.createBufferSource();
        flint.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3400, now);
        const fg = this.ctx.createGain();
        fg.gain.setValueAtTime(0.001, now);
        fg.gain.linearRampToValueAtTime(0.11, now + 0.006);
        fg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        flint.connect(hp);
        hp.connect(fg);
        fg.connect(this.sfxGain);
        flint.start(now);
        flint.stop(now + 0.06);

        // Soft butane flame ignition whoosh
        const flame = this.ctx.createBufferSource();
        flame.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(920, now + 0.035);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.2);
        bp.Q.value = 1.2;
        const lg = this.ctx.createGain();
        lg.gain.setValueAtTime(0.001, now + 0.035);
        lg.gain.linearRampToValueAtTime(0.055, now + 0.065);
        lg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        flame.connect(bp);
        bp.connect(lg);
        lg.connect(this.sfxGain);
        flame.start(now + 0.035);
        flame.stop(now + 0.24);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playSmokeInhale(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed' || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.frequency.exponentialRampToValueAtTime(1750, now + 0.52);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.018, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.75);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playSmokeExhale(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed' || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(680, now);
      bp.frequency.exponentialRampToValueAtTime(310, now + 0.65);
      bp.Q.value = 0.85;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.025, now + 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.78);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playAshTap(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.024, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playSmokeRingPuff(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state === 'closed' || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now);
      bp.frequency.exponentialRampToValueAtTime(240, now + 0.16);
      bp.Q.value = 1.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.038, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.2);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playBonusChime(pitch = 1.0): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25 * pitch, 659.25 * pitch, 783.99 * pitch];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        g.gain.setValueAtTime(0.001, now + idx * 0.055);
        g.gain.linearRampToValueAtTime(0.065, now + idx * 0.055 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.24);
      });
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playWhistle(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(2480, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(2120, now + 0.28);
      osc.frequency.exponentialRampToValueAtTime(2720, now + 0.44);
      osc.frequency.exponentialRampToValueAtTime(1920, now + 0.62);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(16, now);
      lfoGain.gain.setValueAtTime(55, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.04);
      g.gain.setValueAtTime(0.095, now + 0.22);
      g.gain.linearRampToValueAtTime(0.12, now + 0.34);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.66);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.68);
      lfo.stop(now + 0.68);

      if (this.noiseBuffer) {
        const air = this.ctx.createBufferSource();
        air.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2350, now);
        bp.Q.value = 3.2;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.025, now + 0.05);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        air.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        air.start(now);
        air.stop(now + 0.6);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playWingFlapBurst(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const t = now + i * 0.068 + Math.random() * 0.02;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420 + Math.random() * 280, t);
        bp.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.075 - i * 0.008, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(t);
        src.stop(t + 0.11);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public playDeathThud(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.9);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  public dispose(): void {
    try {
      this.oscFundamental?.stop();
      this.oscHarmonic?.stop();
      this.oscSub?.stop();
      this.oscWhine?.stop();
      this.lfoPulse?.stop();
      this.skidNoiseNode?.stop();
      this.windNoiseNode?.stop();
      this.rainNoiseNode?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore audio cleanup errors
    }
    this.noiseBuffer = null;
    this.ctx = null;
  }

  public playAlarmSiren(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.linearRampToValueAtTime(980, now + 0.25);
    osc.frequency.linearRampToValueAtTime(620, now + 0.5);
    osc.frequency.linearRampToValueAtTime(960, now + 0.75);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.86);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.88);
  }

  public playHeistSuccess(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playTurfClaim(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [196, 293.66, 392].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playJailDoor(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playBusinessCollect(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}

/**
 * Crash-safe procedural Turkish urban ambient/lo-fi music for Intro (Splash) & Title menu.
 * Plays automatically with zero external audio files and zero toggle buttons.
 */
export class IntroMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private comp: DynamicsCompressorNode | null = null;
  private stepTimer = 0;
  private nextNoteTime = 0;
  private stepIdx = 0;
  private playing = false;
  private volume = 0.55;
  private unlockBound: (() => void) | null = null;
  private visibilityBound: (() => void) | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly stepDurationSec = 0.268; // Original ~112 BPM cinematic street groove

  // Original "Gece Mahallesi" theme: a darker Turkish street motif with a brighter hook.
  // Generated in Web Audio so the game needs no external copyrighted music file.
  private readonly melodyNotes = [
    146.83, 0, 174.61, 196.0, 0, 220.0, 196.0, 174.61,
    164.81, 0, 146.83, 0, 196.0, 220.0, 293.66, 261.63,
    220.0, 0, 196.0, 174.61, 146.83, 0, 130.81, 146.83,
    196.0, 0, 220.0, 261.63, 293.66, 261.63, 220.0, 0,
  ];
  private readonly bassNotes = [
    73.42, 73.42, 73.42, 73.42, 82.41, 82.41, 82.41, 82.41,
    65.41, 65.41, 65.41, 65.41, 73.42, 73.42, 73.42, 73.42,
  ];

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.55));
    if (this.ctx && this.masterGain && this.playing) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.18 * this.volume, now, 0.08);
    }
  }

  public start(): void {
    if (this.playing) return;
    this.playing = true;
    this.tryInitAndPlay();
    if (!this.unlockBound) {
      this.unlockBound = () => {
        if (!this.playing) return;
        this.tryInitAndPlay();
      };
      window.addEventListener('pointerdown', this.unlockBound, { passive: true });
      window.addEventListener('keydown', this.unlockBound, { passive: true });
      window.addEventListener('touchstart', this.unlockBound, { passive: true });
    }
    if (!this.visibilityBound) {
      this.visibilityBound = () => {
        if (!this.ctx || !this.playing) return;
        if (document.hidden) {
          this.masterGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
        } else {
          this.nextNoteTime = this.ctx.currentTime + 0.06;
          this.masterGain?.gain.setTargetAtTime(0.18 * this.volume, this.ctx.currentTime, 0.12);
        }
      };
      document.addEventListener('visibilitychange', this.visibilityBound);
    }
  }

  private tryInitAndPlay(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        this.comp = this.ctx.createDynamicsCompressor();
        this.comp.threshold.setValueAtTime(-20, this.ctx.currentTime);
        this.comp.knee.setValueAtTime(24, this.ctx.currentTime);
        this.comp.ratio.setValueAtTime(3.5, this.ctx.currentTime);
        this.masterGain.connect(this.comp);
        this.comp.connect(this.ctx.destination);

        const len = Math.floor((this.ctx.sampleRate || 44100) * 0.12);
        this.noiseBuf = this.ctx.createBuffer(1, Math.max(1, len), this.ctx.sampleRate || 44100);
        const ch = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.masterGain && this.playing) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.18 * this.volume, now, 0.2);
      }
      if (!this.stepTimer) {
        this.stepIdx = 0;
        // Queue the first note almost immediately after the browser unlocks audio.
        this.nextNoteTime = this.ctx.currentTime + 0.008;
        this.runScheduler();
      }
    } catch {
      // Never crash the app if audio is unavailable
    }
  }

  private runScheduler(): void {
    if (!this.playing) return;
    if (this.ctx && this.ctx.state === 'running' && !document.hidden) {
      const lookahead = 0.16;
      if (this.nextNoteTime < this.ctx.currentTime - 0.1) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
      }
      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this.scheduleBeat(this.nextNoteTime);
        this.nextNoteTime += this.stepDurationSec;
      }
    }
    this.stepTimer = window.setTimeout(() => this.runScheduler(), 55);
  }

  private scheduleBeat(when: number): void {
    if (!this.playing || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    try {
      const step = this.stepIdx % this.melodyNotes.length;
      const note = this.melodyNotes[step];

      // 1) Warm, bright saz-like pluck with a filtered upper harmonic
      if (note > 0) {
        const osc = this.ctx.createOscillator();
        const over = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        over.type = 'sine';
        osc.frequency.setValueAtTime(note * 1.012, when);
        osc.frequency.exponentialRampToValueAtTime(note, when + 0.045);
        over.frequency.setValueAtTime(note * 2.002, when);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1420, when);
        lp.frequency.exponentialRampToValueAtTime(360, when + 0.38);

        g.gain.setValueAtTime(0.001, when);
        g.gain.linearRampToValueAtTime(0.078, when + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.46);

        const og = this.ctx.createGain();
        og.gain.value = 0.16;
        osc.connect(lp);
        over.connect(og);
        og.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);
        osc.start(when);
        over.start(when);
        osc.stop(when + 0.58);
        over.stop(when + 0.58);
      }

      // 2) Deeper, softer bass pulse to give the new theme more cinematic weight
      if (step % 2 === 0) {
        const bFreq = this.bassNotes[Math.floor(step / 2) % this.bassNotes.length];
        const bass = this.ctx.createOscillator();
        const blp = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(bFreq, when);
        blp.type = 'lowpass';
        blp.frequency.value = 200;
        bg.gain.setValueAtTime(0.001, when);
        bg.gain.linearRampToValueAtTime(0.115, when + 0.03);
        bg.gain.exponentialRampToValueAtTime(0.001, when + 0.5);
        bass.connect(blp);
        blp.connect(bg);
        bg.connect(this.masterGain);
        bass.start(when);
        bass.stop(when + 0.54);
      }

      // 3) Wide, slow night-time harmony
      if (step % 8 === 0) {
        const root = step % 16 === 0 ? 146.83 : step % 32 === 8 ? 164.81 : 130.81;
        [root, root * 1.2, root * 1.498, root * 2].forEach((cf) => {
          if (!this.ctx || !this.masterGain) return;
          const p = this.ctx.createOscillator();
          const plp = this.ctx.createBiquadFilter();
          const pg = this.ctx.createGain();
          p.type = 'sine';
          p.frequency.setValueAtTime(cf, when);
          plp.type = 'lowpass';
          plp.frequency.value = 480;
          pg.gain.setValueAtTime(0.001, when);
          pg.gain.linearRampToValueAtTime(0.028, when + 0.42);
          pg.gain.linearRampToValueAtTime(0.001, when + 2.15);
          p.connect(plp);
          plp.connect(pg);
          pg.connect(this.masterGain);
          p.start(when);
          p.stop(when + 2.2);
        });
      }

      // 4) Gentle percussion shaker / kick
      if (this.noiseBuf && (step % 4 === 0 || step % 4 === 2)) {
        const ns = this.ctx.createBufferSource();
        ns.buffer = this.noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = step % 4 === 0 ? 3200 : 4800;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, when);
        ng.gain.linearRampToValueAtTime(step % 4 === 2 ? 0.014 : 0.009, when + 0.005);
        ng.gain.exponentialRampToValueAtTime(0.001, when + 0.072);
        ns.connect(hp);
        hp.connect(ng);
        ng.connect(this.masterGain);
        ns.start(when);
        ns.stop(when + 0.08);
      }

      if (step % 8 === 0 || step % 8 === 5) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(104, when);
        kick.frequency.exponentialRampToValueAtTime(42, when + 0.14);
        kg.gain.setValueAtTime(0.001, when);
        kg.gain.linearRampToValueAtTime(0.105, when + 0.008);
        kg.gain.exponentialRampToValueAtTime(0.001, when + 0.21);
        kick.connect(kg);
        kg.connect(this.masterGain);
        kick.start(when);
        kick.stop(when + 0.23);
      }

      this.stepIdx += 1;
    } catch {
      // Never break app on scheduling error
    }
  }

  public stop(): void {
    this.playing = false;
    if (this.stepTimer) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = 0;
    }
    if (this.unlockBound) {
      window.removeEventListener('pointerdown', this.unlockBound);
      window.removeEventListener('keydown', this.unlockBound);
      window.removeEventListener('touchstart', this.unlockBound);
      this.unlockBound = null;
    }
    if (this.visibilityBound) {
      document.removeEventListener('visibilitychange', this.visibilityBound);
      this.visibilityBound = null;
    }
    try {
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  public dispose(): void {
    this.stop();
    try {
      void this.ctx?.close();
    } catch {
      // Ignore close errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.comp = null;
    this.noiseBuf = null;
  }
}
