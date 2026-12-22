import { SoundtrackPreset } from '../types/studio';

/**
 * Procedural Web Audio synthesizer generating 100% original, royalty-free
 * background audio tracks directly in the browser so exports are always
 * safe for YouTube Content ID and monetization.
 */
export class RoyaltyFreeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private loopTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private currentStep = 0;

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.22;
      this.masterGain.connect(this.ctx.destination);
      this.mediaDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.mediaDest);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getStreamTrack(): MediaStreamTrack | null {
    if (!this.mediaDest) return null;
    return this.mediaDest.stream.getAudioTracks()[0] || null;
  }

  start(preset: SoundtrackPreset, volume = 0.22) {
    this.stop();
    if (preset === 'none') return;

    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(Math.max(0.01, Math.min(0.6, volume)), ctx.currentTime, 0.08);
    this.currentStep = 0;

    const scheduleStep = () => {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;

      if (preset === 'ambient-pad') {
        const chords = [
          [220, 261.63, 329.63],
          [174.61, 220, 261.63],
          [196, 246.94, 293.66],
          [164.81, 196, 246.94],
        ];
        const chord = chords[this.currentStep % chords.length];
        chord.forEach((freq) => this.playTone(freq, 'sine', now, 2.8, 0.14, 0.45));
      } else if (preset === 'lofi-calm') {
        const notes = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 392];
        const bass = [130.81, 130.81, 146.83, 110];
        this.playTone(notes[this.currentStep % notes.length], 'triangle', now, 0.48, 0.2, 0.02);
        if (this.currentStep % 2 === 0) {
          this.playTone(bass[(this.currentStep / 2) % bass.length], 'sine', now, 0.9, 0.24, 0.03);
        }
      } else if (preset === 'upbeat-synth') {
        const riff = [293.66, 369.99, 440, 587.33, 440, 369.99, 329.63, 440];
        this.playTone(riff[this.currentStep % riff.length], 'sawtooth', now, 0.24, 0.08, 0.015, 1100);
        if (this.currentStep % 2 === 0) {
          this.playKick(now);
        }
      } else if (preset === 'cinematic-drone') {
        const roots = [110, 98, 87.31, 98];
        const f = roots[this.currentStep % roots.length];
        this.playTone(f, 'sawtooth', now, 3.0, 0.12, 0.6, 320);
        this.playTone(f * 1.5, 'sine', now, 3.0, 0.16, 0.8);
      }

      this.currentStep += 1;
    };

    const intervalMs =
      preset === 'ambient-pad' ? 2400 : preset === 'cinematic-drone' ? 2600 : preset === 'upbeat-synth' ? 260 : 520;
    scheduleStep();
    this.loopTimer = window.setInterval(scheduleStep, intervalMs);
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    attack: number,
    cutoffHz?: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (cutoffHz) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
    this.activeNodes.push(osc);
    osc.onended = () => {
      this.activeNodes = this.activeNodes.filter((n) => n !== osc);
    };
  }

  private playKick(startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);
    gain.gain.setValueAtTime(0.35, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.2);
  }

  setVolume(volume: number) {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(
      Math.max(0.01, Math.min(0.6, volume)),
      this.ctx.currentTime,
      0.12
    );
  }

  stop() {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.activeNodes.forEach((node) => {
      try {
        (node as OscillatorNode).stop();
      } catch {
        // already stopped
      }
    });
    this.activeNodes = [];
  }
}

export const sharedAudioEngine = new RoyaltyFreeAudioEngine();

/**
 * Schedules a procedural royalty-free background track directly onto a given
 * AudioContext and destination node (used during export so voice-over WAVs and
 * background music are mixed into one synchronized MediaStream audio track).
 */
export function scheduleSoundtrackOnContext(
  ctx: AudioContext,
  destination: AudioNode,
  preset: SoundtrackPreset,
  totalDurationSec: number,
  baseVolume = 0.2
): GainNode | null {
  if (preset === 'none' || totalDurationSec <= 0) return null;

  const masterGain = ctx.createGain();
  masterGain.gain.value = Math.max(0.01, Math.min(0.6, baseVolume));
  masterGain.connect(destination);

  const playTone = (
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    peakGain: number,
    attack: number,
    cutoffHz?: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (cutoffHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  };

  const playKick = (startTime: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);
    gain.gain.setValueAtTime(0.35, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.2);
  };

  const intervalSec =
    preset === 'ambient-pad'
      ? 2.4
      : preset === 'cinematic-drone'
        ? 2.6
        : preset === 'upbeat-synth'
          ? 0.26
          : 0.52;

  const startBase = ctx.currentTime + 0.04;
  let step = 0;
  for (let offset = 0; offset < totalDurationSec; offset += intervalSec) {
    const now = startBase + offset;
    if (preset === 'ambient-pad') {
      const chords = [
        [220, 261.63, 329.63],
        [174.61, 220, 261.63],
        [196, 246.94, 293.66],
        [164.81, 196, 246.94],
      ];
      chords[step % chords.length].forEach((freq) =>
        playTone(freq, 'sine', now, 2.8, 0.14, 0.45)
      );
    } else if (preset === 'lofi-calm') {
      const notes = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 392];
      const bass = [130.81, 130.81, 146.83, 110];
      playTone(notes[step % notes.length], 'triangle', now, 0.48, 0.2, 0.02);
      if (step % 2 === 0) {
        playTone(bass[(step / 2) % bass.length], 'sine', now, 0.9, 0.24, 0.03);
      }
    } else if (preset === 'upbeat-synth') {
      const riff = [293.66, 369.99, 440, 587.33, 440, 369.99, 329.63, 440];
      playTone(riff[step % riff.length], 'sawtooth', now, 0.24, 0.08, 0.015, 1100);
      if (step % 2 === 0) playKick(now);
    } else if (preset === 'cinematic-drone') {
      const roots = [110, 98, 87.31, 98];
      const f = roots[step % roots.length];
      playTone(f, 'sawtooth', now, 3.0, 0.12, 0.6, 320);
      playTone(f * 1.5, 'sine', now, 3.0, 0.16, 0.8);
    }
    step += 1;
  }

  return masterGain;
}

