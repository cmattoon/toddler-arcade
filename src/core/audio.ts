/**
 * Warm, parent-friendly procedural sound synthesis using the Web Audio API.
 * Zero external audio assets needed; works offline on Raspberry Pi.
 *
 * Note on Chromium / Raspberry Pi:
 * Launch Chromium with `--autoplay-policy=no-user-gesture-required` so audio
 * starts immediately on USB arcade joystick/button input without needing a mouse click.
 */
export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Continuous loop nodes (cleaned up automatically on stopAllLoops / game exit)
  private hornNodes: { stop: () => void } | null = null;
  private sprayNodes: {
    stop: () => void;
    setMode: (mode: 'wash' | 'soap' | 'rinse' | 'dry') => void;
  } | null = null;

  constructor() {
    const unlock = () => {
      this.ensureContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Will unlock on next user gesture if autoplay policy blocks it
      });
    }
    return this.ctx;
  }

  public get isUnlocked(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish noise so water, steam, and chugs sound warm instead of harsh
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  public stopAllLoops(): void {
    this.stopTrainHorn();
    this.stopWashStream();
  }

  /** Soft wooden marimba-like menu cursor move */
  public playMenuMove(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Cheerful two-note chime when selecting a game */
  public playMenuSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  /** Soft descending two-note chime when returning to main menu */
  public playMenuBack(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [587.33, 392.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  /** Train engine ignition rumble + puff */
  public playEngineStart(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.55);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);

    this.playTrainChug(0.7);
  }

  /** Gentle engine shutoff sigh */
  public playEngineStop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /** Rhythmic steam chug puff synced to wheel rotation */
  public playTrainChug(intensity = 0.5, accent = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const offset = Math.random() * 1.2;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accent ? 360 : 280, now);
    filter.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    const peak = Math.min(0.32, 0.12 + intensity * 0.18) * (accent ? 1.2 : 0.9);
    const dur = 0.11;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, offset, dur + 0.02);
  }

  /** Classic warm 3-note steam whistle / train horn while Yellow button is held */
  public startTrainHorn(): void {
    if (this.hornNodes) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.24, now + 0.05);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);

    // Warm train whistle triad (F4, A4, C5 with slight detune)
    const freqs = [349.23, 440.0, 523.25];
    const oscs = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.97, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.07);
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.4 : 0.35;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      return osc;
    });

    filter.connect(master);
    master.connect(this.masterGain);

    this.hornNodes = {
      stop: () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(0.001, master.gain.value), t);
        master.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
        oscs.forEach((o) => {
          try {
            o.stop(t + 0.16);
          } catch {
            // ignore
          }
        });
      },
    };
  }

  public stopTrainHorn(): void {
    if (this.hornNodes) {
      this.hornNodes.stop();
      this.hornNodes = null;
    }
  }

  /** Air-brake hiss when Red brake button is pressed */
  public playBrakeHiss(speedRatio: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);

    const gain = ctx.createGain();
    const vol = 0.08 + Math.min(1, speedRatio) * 0.16;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.5, 0.24);
  }

  /** Playful musical pop when cycling train color */
  public playColorCycle(colorIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const scale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 880.0];
    const base = scale[colorIndex % scale.length];
    const now = ctx.currentTime;

    [base, base * 1.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  /** Cute two-beep car horn ("beep-beep!") */
  public playCarHorn(pitchFactor = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [0, 0.14].forEach((delay) => {
      const t = now + delay;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(420 * pitchFactor, t);
      osc2.frequency.setValueAtTime(530 * pitchFactor, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + 0.11);
      osc2.stop(t + 0.11);
    });
  }

  /**
   * 4 distinct, harmonious car horns for Cars & Horns (all rooted in C major so mashing sounds great!):
   * - 0 (Racer): Zippy sporty dual-tone "Beep-Beep!"
   * - 1 (Buggy): Playful vintage bulb klaxon "Awoo-ga!"
   * - 2 (Truck): Warm deep big-rig brass air horn "HOOONK-honk!"
   * - 3 (Van):   Cheerful 4-note musical chime horn "Doo-Dee-Doo-Da!"
   */
  public playUniqueCarHorn(carIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const slot = ((carIndex % 4) + 4) % 4;

    if (slot === 0) {
      // 0: Sporty Italian dual-tone "Meep-Meep!" (C5 + E5)
      [0, 0.125].forEach((delay) => {
        const t = now + delay;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(523.25, t); // C5
        osc2.frequency.setValueAtTime(659.25, t); // E5

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1750, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);
        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + 0.105);
        osc2.stop(t + 0.105);
      });
    } else if (slot === 1) {
      // 1: Vintage bouncy bulb klaxon "A-WOO-ga!"
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';

      // "A-" -> "-WOO-" -> "-ga!"
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(440.0, now + 0.075);
      osc.frequency.setValueAtTime(370.0, now + 0.095);
      osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.21);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.37);

      sub.frequency.setValueAtTime(164.81, now);
      sub.frequency.exponentialRampToValueAtTime(261.63, now + 0.21);
      sub.frequency.exponentialRampToValueAtTime(164.81, now + 0.37);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now);
      filter.Q.setValueAtTime(2.0, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.025);
      gain.gain.setValueAtTime(0.12, now + 0.085);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.39);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.41);
      sub.stop(now + 0.41);
    } else if (slot === 2) {
      // 2: Warm deep big-rig brass air horn ("HOOONK-honk!") in low C major (C3 + G3 + E4)
      const blasts: Array<{ delay: number; dur: number; peak: number }> = [
        { delay: 0, dur: 0.24, peak: 0.22 },
        { delay: 0.27, dur: 0.16, peak: 0.19 },
      ];
      blasts.forEach(({ delay, dur, peak }) => {
        const t = now + delay;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(980, t);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.022);
        gain.gain.setValueAtTime(peak * 0.85, t + dur * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        filter.connect(gain);
        gain.connect(this.masterGain!);

        [130.81, 196.0, 329.63].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const oscGain = ctx.createGain();
          osc.type = idx === 2 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(freq * 0.985, t);
          osc.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
          oscGain.gain.value = idx === 0 ? 0.5 : 0.35;
          osc.connect(oscGain);
          oscGain.connect(filter);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        });
      });
    } else {
      // 3: Cheerful musical camper/ice-cream van chime horn ("Doo-Dee-Doo-Da!")
      const melody = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      melody.forEach((freq, idx) => {
        const t = now + idx * 0.068;
        const main = ctx.createOscillator();
        const bell = ctx.createOscillator();
        const gain = ctx.createGain();

        main.type = 'triangle';
        bell.type = 'sine';
        main.frequency.setValueAtTime(freq, t);
        bell.frequency.setValueAtTime(freq * 2, t);

        const dur = idx === melody.length - 1 ? 0.24 : 0.14;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        const bellGain = ctx.createGain();
        bellGain.gain.value = 0.28;

        main.connect(gain);
        bell.connect(bellGain);
        bellGain.connect(gain);
        gain.connect(this.masterGain!);

        main.start(t);
        bell.start(t);
        main.stop(t + dur + 0.02);
        bell.stop(t + dur + 0.02);
      });
    }
  }

  /** Bubbly pop sound during soap scrubbing */
  public playBubblePop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startFreq = 450 + Math.random() * 450;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.9, now + 0.065);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Continuous water spray / foam / rinse / air blower sound while washing */
  public startWashStream(mode: 'wash' | 'soap' | 'rinse' | 'dry'): void {
    if (this.sprayNodes) {
      this.sprayNodes.setMode(mode);
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);

    // Optional soft hum for the dryer blower
    const blowerOsc = ctx.createOscillator();
    const blowerGain = ctx.createGain();
    blowerOsc.type = 'sine';
    blowerOsc.frequency.setValueAtTime(210, now);
    blowerGain.gain.setValueAtTime(0, now);

    const applyMode = (m: 'wash' | 'soap' | 'rinse' | 'dry') => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (m === 'wash') {
        filter.frequency.setTargetAtTime(1100, t, 0.05);
        filter.Q.setTargetAtTime(0.9, t, 0.05);
        gain.gain.setTargetAtTime(0.22, t, 0.04);
        blowerGain.gain.setTargetAtTime(0, t, 0.04);
      } else if (m === 'soap') {
        filter.frequency.setTargetAtTime(620, t, 0.05);
        filter.Q.setTargetAtTime(1.5, t, 0.05);
        gain.gain.setTargetAtTime(0.16, t, 0.04);
        blowerGain.gain.setTargetAtTime(0, t, 0.04);
      } else if (m === 'rinse') {
        filter.frequency.setTargetAtTime(1450, t, 0.05);
        filter.Q.setTargetAtTime(0.7, t, 0.05);
        gain.gain.setTargetAtTime(0.24, t, 0.04);
        blowerGain.gain.setTargetAtTime(0, t, 0.04);
      } else {
        filter.frequency.setTargetAtTime(420, t, 0.05);
        filter.Q.setTargetAtTime(1.2, t, 0.05);
        gain.gain.setTargetAtTime(0.18, t, 0.04);
        blowerGain.gain.setTargetAtTime(0.09, t, 0.05);
      }
    };

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    blowerOsc.connect(blowerGain);
    blowerGain.connect(this.masterGain);

    src.start(now);
    blowerOsc.start(now);
    applyMode(mode);

    this.sprayNodes = {
      setMode: applyMode,
      stop: () => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        gain.gain.setTargetAtTime(0.0005, t, 0.04);
        blowerGain.gain.setTargetAtTime(0.0005, t, 0.04);
        try {
          src.stop(t + 0.14);
          blowerOsc.stop(t + 0.14);
        } catch {
          // ignore
        }
      },
    };
  }

  public stopWashStream(): void {
    if (this.sprayNodes) {
      this.sprayNodes.stop();
      this.sprayNodes = null;
    }
  }

  /** Ding when a wash stage finishes, or big sparkle arpeggio when car is 100% clean! */
  public playStageComplete(finalCelebration = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = finalCelebration
      ? [523.25, 659.25, 783.99, 1046.5]
      : [587.33, 880.0];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (finalCelebration ? 0.36 : 0.22));
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /** Friendly gentle double-boop when pressing Next Car while steps are still needed */
  public playStepsNeededAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [330.0, 261.63].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /** Brass station bell ("ding-ding!") + cheerful celebration arpeggio on station stop */
  public playStationCelebration(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Two bright brass station bell rings
    [0, 0.22].forEach((delay) => {
      const t = now + delay;
      [1174.66, 2349.32].forEach((freq, overtone) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(overtone === 0 ? 0.24 : 0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    });

    // Cheerful ascending celebration chime
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + 0.36 + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Cute soft pop when a passenger gets on or off the train */
  public playPassengerPop(boarding: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startF = boarding ? 420 : 620;
    const endF = boarding ? 680 : 390;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.085);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** Mechanical railroad switch lever clack-chunk + directional confirmation chime */
  public playTrackSwitch(branch: 'left' | 'straight' | 'right'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Heavy steel lever clack
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, now);
      filter.Q.setValueAtTime(2.6, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now, 0.2, 0.09);
    }

    // 2. Distinct musical confirmation tone (Port = warm C5, Straight = E5, Starboard = bright G5)
    const targetFreq = branch === 'left' ? 440.0 : branch === 'straight' ? 554.37 : 659.25;
    [targetFreq * 0.75, targetFreq].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Warm marimba / celesta / bell bloom note for Music & Bubble Garden */
  public playMusicalBloom(freq: number, variant: 'warm' | 'bright' | 'bass' = 'warm'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const mainOsc = ctx.createOscillator();
    const overtoneOsc = ctx.createOscillator();
    const mainGain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    mainOsc.type = variant === 'bass' ? 'triangle' : 'sine';
    overtoneOsc.type = 'triangle';

    mainOsc.frequency.setValueAtTime(freq, now);
    overtoneOsc.frequency.setValueAtTime(freq * (variant === 'bright' ? 2 : 3), now);

    const dur = variant === 'bass' ? 0.55 : 0.48;
    mainGain.gain.setValueAtTime(0.001, now);
    mainGain.gain.linearRampToValueAtTime(0.28, now + 0.014);
    mainGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    overtoneGain.gain.setValueAtTime(0.001, now);
    overtoneGain.gain.linearRampToValueAtTime(variant === 'bright' ? 0.12 : 0.06, now + 0.01);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.55);

    mainOsc.connect(mainGain);
    overtoneOsc.connect(overtoneGain);
    mainGain.connect(this.masterGain);
    overtoneGain.connect(this.masterGain);

    mainOsc.start(now);
    overtoneOsc.start(now);
    mainOsc.stop(now + dur + 0.03);
    overtoneOsc.stop(now + dur + 0.03);
  }

  /** Gentle pentatonic sparkle chime for the 6 White Shape Buttons (X1..X6) */
  public playShapeSparkle(shapeIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const base = pentatonic[((shapeIndex % 6) + 6) % 6];
    const now = ctx.currentTime;

    [base, base * 1.5].forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.2 : 0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Friendly door knock/open + synthesized animal voice for Peekaboo Doors */
  public playAnimalDoorGreeting(
    animal: 'puppy' | 'frog' | 'duck' | 'kitty',
    alreadyOpen = false
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    let vStart = now;
    if (!alreadyOpen) {
      // Soft wooden door latch pop before the animal greets
      const latchOsc = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latchOsc.type = 'triangle';
      latchOsc.frequency.setValueAtTime(190, now);
      latchOsc.frequency.exponentialRampToValueAtTime(340, now + 0.07);
      latchGain.gain.setValueAtTime(0.18, now);
      latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      latchOsc.connect(latchGain);
      latchGain.connect(this.masterGain);
      latchOsc.start(now);
      latchOsc.stop(now + 0.09);
      vStart = now + 0.09;
    }

    if (animal === 'puppy') {
      // Cheerful two-syllable "woof-woof!"
      [0, 0.16].forEach((d, idx) => {
        const t = vStart + d;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const pitch = idx === 0 ? 250 : 290;
        osc.frequency.setValueAtTime(pitch * 0.85, t);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, t + 0.045);
        osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.12);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(680, t);
        filter.Q.setValueAtTime(1.8, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.25, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    } else if (animal === 'frog') {
      // Musical bouncy "rib-bit!"
      [0, 0.13].forEach((d, idx) => {
        const t = vStart + d;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 185 : 240, t);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 310 : 470, t + 0.09);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.24, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    } else if (animal === 'duck') {
      // Friendly nasal "quack-quack!"
      [0, 0.15].forEach((d) => {
        const t = vStart + d;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(370, t);
        osc.frequency.exponentialRampToValueAtTime(300, t + 0.1);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150, t);
        filter.Q.setValueAtTime(3.2, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.26, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    } else {
      // Sweet rising-and-falling "me-ow~"
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, vStart);
      osc.frequency.exponentialRampToValueAtTime(760, vStart + 0.11);
      osc.frequency.exponentialRampToValueAtTime(480, vStart + 0.32);
      g.gain.setValueAtTime(0.001, vStart);
      g.gain.linearRampToValueAtTime(0.22, vStart + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, vStart + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(vStart);
      osc.stop(vStart + 0.36);
    }
  }

  /** Soft wooden knock when opening an empty peekaboo door (non-punitive!) */
  public playGentleWoodKnock(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [0, 0.09].forEach((d, idx) => {
      const t = now + d;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 240 : 210, t);
      osc.frequency.exponentialRampToValueAtTime(115, t + 0.055);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.075);
    });
  }

  /** Satisfying wooden toy block clack (rising slightly with stack height, or sliding off on '-') */
  public playWoodBlockClack(stackIndex: number, removing = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, stackIndex))];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    if (removing) {
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.11);
    } else {
      osc.frequency.setValueAtTime(freq * 0.78, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.04);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Soft wooden latch click when a momentary peekaboo door swings shut */
  public playDoorClose(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.065);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /**
   * Playful car launch rev + musical major-chord horn for Stunt Ramp Garage.
   * colorIndex 0..3 tunes the horn to C5 / E5 / G5 / C6 so rapid button mashing always sounds harmonious!
   */
  public playCarLaunch(
    colorIndex: number,
    vehicleStyle: 'dump' | 'buggy' | 'racer' | 'tractor' | 'rescue' | 'icecream' = 'racer'
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Warm filtered toy-engine rev ("vroooom!")
    const revOsc = ctx.createOscillator();
    const revFilter = ctx.createBiquadFilter();
    const revGain = ctx.createGain();
    revOsc.type = 'sawtooth';
    const baseRev = vehicleStyle === 'tractor' || vehicleStyle === 'dump' ? 68 : 95;
    revOsc.frequency.setValueAtTime(baseRev, now);
    revOsc.frequency.exponentialRampToValueAtTime(baseRev * 2.15, now + 0.19);
    revFilter.type = 'lowpass';
    revFilter.frequency.setValueAtTime(420, now);
    revFilter.frequency.linearRampToValueAtTime(780, now + 0.18);
    revGain.gain.setValueAtTime(0.001, now);
    revGain.gain.linearRampToValueAtTime(0.16, now + 0.025);
    revGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    revOsc.connect(revFilter);
    revFilter.connect(revGain);
    revGain.connect(this.masterGain);
    revOsc.start(now);
    revOsc.stop(now + 0.26);

    // 2. Harmonious C-major horn / siren / jingle accent per vehicle style
    const chord = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const hornFreq = chord[((colorIndex % 4) + 4) % 4];

    if (vehicleStyle === 'rescue') {
      // Friendly two-note "wee-oo!"
      [hornFreq, hornFreq * 0.75].forEach((f, idx) => {
        const t = now + 0.03 + idx * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.2, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    } else if (vehicleStyle === 'icecream') {
      // Sweet 3-note music-box jingle
      [hornFreq, hornFreq * 1.25, hornFreq * 1.5].forEach((f, idx) => {
        const t = now + 0.02 + idx * 0.065;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    } else {
      // Classic cheerful double "beep-beep!" (or deep brass toot for dump/tractor)
      const mult = vehicleStyle === 'dump' || vehicleStyle === 'tractor' ? 0.5 : 1.0;
      const offsets = vehicleStyle === 'buggy' ? [0.02, 0.1] : [0.03];
      offsets.forEach((d) => {
        const t = now + d;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hornFreq * mult, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.21, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.13);
      });
    }
  }

  /** Crisp bubbly pop + sparkle chime when a flying car pops a sky balloon */
  public playBalloonPop(pitchIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const base = pentatonic[((pitchIndex % 6) + 6) % 6];

    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(base * 0.7, now);
    popOsc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.055);
    popGain.gain.setValueAtTime(0.24, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    popOsc.connect(popGain);
    popGain.connect(this.masterGain);
    popOsc.start(now);
    popOsc.stop(now + 0.08);
  }

  /** Soft rubbery spring boing when a stunt car lands and bounces on its tires */
  public playTireBounce(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.13);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Whisper-soft wooden spinner tick as the center shape rotates */
  public playSpinnerTick(speedRatio = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, speedRatio));
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 320 + clamped * 260;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + 0.032);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055 + clamped * 0.045, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /** Bright, cheerful two-note gold coin pickup chime ("b-ding!") for Cab Conductor */
  public playCoinCollect(streak = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const pitchBoost = 1 + Math.min(4, streak) * 0.035;
    const notes: Array<{ freq: number; delay: number; dur: number; gain: number }> = [
      { freq: 987.77 * pitchBoost, delay: 0, dur: 0.09, gain: 0.2 }, // B5
      { freq: 1318.51 * pitchBoost, delay: 0.065, dur: 0.28, gain: 0.24 }, // E6
    ];

    for (const n of notes) {
      const t = now + n.delay;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();

      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);
      overtone.frequency.setValueAtTime(n.freq * 2, t);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(n.gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.dur);

      og.gain.value = 0.22;

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.masterGain);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + n.dur + 0.02);
      overtone.stop(t + n.dur + 0.02);
    }
  }

  /**
   * Warm brass locomotive bell "DING!" + crisp steam-ring puff for Choo-Choo Train's Green button.
   */
  public playTrainBellChug(ringIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    // Alternate subtly between two classic brass-bell partials (G5 / A5) so rapid mashing sings!
    const baseFreq = ringIndex % 2 === 0 ? 783.99 : 880.0;

    // 1. Warm brass bell strike (fundamental + metallic bell partial)
    const partials = [
      { ratio: 1.0, gain: 0.2, dur: 0.42 },
      { ratio: 2.0, gain: 0.09, dur: 0.28 },
      { ratio: 2.74, gain: 0.055, dur: 0.19 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.gain, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.02);
    }

    // 2. Punchy steam-ring "CHUG!" puff underneath
    this.playTrainChug(0.95, true);
  }

  /**
   * Zippy "VROOOM!" engine rev + cheerful horn pip when a matched car zooms into its garage!
   */
  public playGarageZoomIn(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // 1. Rising sporty engine rev
    const rev = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    rev.type = 'sawtooth';
    rev.frequency.setValueAtTime(115, now);
    rev.frequency.exponentialRampToValueAtTime(340, now + 0.34);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.34);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    rev.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    rev.start(now);
    rev.stop(now + 0.4);

    // 2. Quick happy double-pip ("Beep-beep!")
    [523.25, 659.25].forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const pip = ctx.createOscillator();
      const pg = ctx.createGain();
      pip.type = 'triangle';
      pip.frequency.setValueAtTime(freq, t);
      pg.gain.setValueAtTime(0.001, t);
      pg.gain.linearRampToValueAtTime(0.2, t + 0.01);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      pip.connect(pg);
      pg.connect(this.masterGain!);
      pip.start(t);
      pip.stop(t + 0.09);
    });
  }

  /**
   * Playful cartoon brass trombone "Womp, womp, womp, woooooomp..." when a car drives off the cliff!
   */
  public playWompWomp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // Classic 4-note descending chromatic trombone ("Womp - womp - womp - woooooomp")
    const notes = [
      { startFreq: 196.0, endFreq: 191.0, delay: 0.0, dur: 0.24, gain: 0.24 }, // G3
      { startFreq: 185.0, endFreq: 180.0, delay: 0.27, dur: 0.24, gain: 0.24 }, // F#3
      { startFreq: 174.61, endFreq: 169.5, delay: 0.54, dur: 0.24, gain: 0.24 }, // F3
      { startFreq: 164.81, endFreq: 138.59, delay: 0.82, dur: 0.72, gain: 0.28 }, // E3 drooping to C#3!
    ];

    for (const n of notes) {
      const t = now + n.delay;
      const brass = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const wah = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const sg = ctx.createGain();

      brass.type = 'sawtooth';
      sub.type = 'triangle';

      brass.frequency.setValueAtTime(n.startFreq, t);
      brass.frequency.linearRampToValueAtTime(n.endFreq, t + n.dur);

      sub.frequency.setValueAtTime(n.startFreq * 0.5, t);
      sub.frequency.linearRampToValueAtTime(n.endFreq * 0.5, t + n.dur);

      // Muted-trombone "waaah" formant sweep
      wah.type = 'lowpass';
      wah.Q.value = 3.2;
      wah.frequency.setValueAtTime(340, t);
      wah.frequency.exponentialRampToValueAtTime(1150, t + Math.min(0.09, n.dur * 0.35));
      wah.frequency.exponentialRampToValueAtTime(300, t + n.dur);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(n.gain, t + 0.025);
      g.gain.setValueAtTime(n.gain * 0.88, t + n.dur * 0.65);
      g.gain.exponentialRampToValueAtTime(0.001, t + n.dur);

      sg.gain.value = 0.35;

      brass.connect(wah);
      sub.connect(sg);
      sg.connect(wah);
      wah.connect(g);
      g.connect(this.masterGain);

      brass.start(t);
      sub.start(t);
      brass.stop(t + n.dur + 0.03);
      sub.stop(t + n.dur + 0.03);
    }
  }

  /**
   * Four distinct, gentle laser voices for Laser Pilot.
   * 0 red = warm descending blip, 1 green = rising zip,
   * 2 blue = soft two-note bubble, 3 yellow = bright sparkle.
   */
  public playColorLaser(colorIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const idx = ((colorIndex % 4) + 4) % 4;

    const tone = (type: OscillatorType, startFreq: number, endFreq: number, dur: number, peak: number, delay = 0) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    };

    if (idx === 0) {
      tone('triangle', 280, 150, 0.16, 0.2);
    } else if (idx === 1) {
      tone('sine', 620, 1180, 0.12, 0.16);
    } else if (idx === 2) {
      tone('sine', 392, 330, 0.14, 0.14);
      tone('triangle', 523, 440, 0.16, 0.1, 0.06);
    } else {
      tone('sine', 988, 1480, 0.09, 0.14);
      tone('triangle', 1318, 1760, 0.11, 0.08, 0.04);
    }
  }

  /** Soft puff plus a color-pitched chime when a laser pops a space rock. */
  public playRockPop(colorIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const pitches = [392, 523.25, 659.25, 783.99];
    const pitch = pitches[((colorIndex % 4) + 4) % 4];

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(780, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.08);
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.11);
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /** Short throttle blip for Sky Pilot. Faster rises; slower falls. */
  public playPlaneThrottle(faster: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(faster ? 220 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(faster ? 440 : 180, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Soft bump when the airplane meets the ground and the flight starts over. */
  public playPlaneBump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}
