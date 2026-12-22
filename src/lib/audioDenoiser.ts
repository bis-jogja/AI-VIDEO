export interface DenoiseSettings {
  noiseReduction: number; // 0..100
  vocalClarity: number; // 0..100
  rumbleCutHz: number; // 40..160
  compression: number; // 0..100
  normalize: boolean;
}

export interface AudioMetrics {
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  rmsDb: number;
  noiseFloorDb: number;
  snrDb: number;
}

export const AUDIO_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  settings: DenoiseSettings;
}> = [
  {
    id: 'podcast',
    label: 'Podcast Jernih',
    description: 'Vokal hangat, minim desis AC, dan volume seimbang.',
    settings: { noiseReduction: 68, vocalClarity: 62, rumbleCutHz: 90, compression: 55, normalize: true },
  },
  {
    id: 'youtube',
    label: 'Voiceover YouTube',
    description: 'Kehadiran suara menonjol agar mudah terdengar di ponsel.',
    settings: { noiseReduction: 58, vocalClarity: 78, rumbleCutHz: 100, compression: 68, normalize: true },
  },
  {
    id: 'crowd',
    label: 'Ruang Ramai',
    description: 'Reduksi latar lebih kuat untuk rekaman luar ruangan.',
    settings: { noiseReduction: 86, vocalClarity: 70, rumbleCutHz: 125, compression: 72, normalize: true },
  },
  {
    id: 'gentle',
    label: 'Alami Ringan',
    description: 'Menjaga dinamika asli dengan pembersihan halus.',
    settings: { noiseReduction: 35, vocalClarity: 35, rumbleCutHz: 70, compression: 30, normalize: true },
  },
];

function ampToDb(amp: number): number {
  if (amp <= 0.00001) return -100;
  return 20 * Math.log10(amp);
}

export function analyzeAudioBuffer(buffer: AudioBuffer): AudioMetrics {
  const sampleRate = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const frameSize = Math.max(256, Math.floor(sampleRate * 0.02));
  const frameRms: number[] = [];
  let peak = 0;
  let totalSq = 0;

  for (let i = 0; i < ch0.length; i++) {
    const abs = Math.abs(ch0[i]);
    if (abs > peak) peak = abs;
    totalSq += ch0[i] * ch0[i];
  }

  for (let offset = 0; offset + frameSize <= ch0.length; offset += frameSize) {
    let sumSq = 0;
    for (let j = 0; j < frameSize; j++) {
      const v = ch0[offset + j];
      sumSq += v * v;
    }
    frameRms.push(Math.sqrt(sumSq / frameSize));
  }

  const sorted = [...frameRms].sort((a, b) => a - b);
  const noiseIdx = Math.floor(sorted.length * 0.15);
  const signalIdx = Math.floor(sorted.length * 0.85);
  const noiseFloor = sorted[noiseIdx] || 0.0001;
  const signalLevel = sorted[signalIdx] || noiseFloor;
  const rms = Math.sqrt(totalSq / Math.max(1, ch0.length));

  const noiseFloorDb = Number(ampToDb(noiseFloor).toFixed(1));
  const peakDb = Number(ampToDb(peak).toFixed(1));
  const rmsDb = Number(ampToDb(rms).toFixed(1));
  const snrDb = Number(Math.max(0, ampToDb(signalLevel) - ampToDb(noiseFloor)).toFixed(1));

  return {
    durationSec: Number(buffer.duration.toFixed(2)),
    sampleRate,
    channels: buffer.numberOfChannels,
    peakDb,
    rmsDb,
    noiseFloorDb,
    snrDb,
  };
}

/**
 * Generates a realistic 5-second noisy voice-like sample mathematically so users
 * can audition Before vs After noise reduction immediately without uploading a file.
 */
export function createDemoNoisyBuffer(): AudioBuffer {
  const ctx = new OfflineAudioContext(1, 44100 * 5, 44100);
  const sr = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, sr * 5, sr);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i++) {
    const t = i / sr;
    // Steady room hiss + low AC hum (60Hz + 120Hz)
    const hiss = (Math.random() * 2 - 1) * 0.055;
    const hum = Math.sin(2 * Math.PI * 60 * t) * 0.04 + Math.sin(2 * Math.PI * 120 * t) * 0.018;

    // Speech-like syllable envelope bursts
    const phraseA = t > 0.6 && t < 2.2 ? Math.pow(Math.max(0, Math.sin(2 * Math.PI * 2.8 * t)), 0.7) : 0;
    const phraseB = t > 2.8 && t < 4.4 ? Math.pow(Math.max(0, Math.sin(2 * Math.PI * 3.1 * t)), 0.7) : 0;
    const env = Math.max(phraseA, phraseB);

    const fundamental = 148 + Math.sin(2 * Math.PI * 2.2 * t) * 24;
    const voice =
      env *
      (Math.sin(2 * Math.PI * fundamental * t) * 0.24 +
        Math.sin(2 * Math.PI * fundamental * 2.0 * t) * 0.14 +
        Math.sin(2 * Math.PI * fundamental * 4.2 * t) * 0.08 +
        Math.sin(2 * Math.PI * 1250 * t) * 0.045);

    data[i] = Math.max(-0.98, Math.min(0.98, voice + hiss + hum));
  }

  return buffer;
}

/**
 * Multi-stage offline DSP pipeline:
 * 1) High-pass rumble filter
 * 2) De-mud low-mid cut (300Hz)
 * 3) Vocal presence boost (3.2kHz) + de-esser (6.8kHz) + subtle air shelf (10kHz)
 * 4) Adaptive RMS noise floor suppression with smooth attack/release
 * 5) Broadcast dynamics compression + optional peak normalization
 */
export async function processAudioEnhancement(
  input: AudioBuffer,
  settings: DenoiseSettings
): Promise<AudioBuffer> {
  const sr = input.sampleRate;
  const offline = new OfflineAudioContext(input.numberOfChannels, input.length, sr);
  const src = offline.createBufferSource();
  src.buffer = input;

  // Stage 1: High-pass rumble cut (removes AC hum/wind/mic bump)
  const hp = offline.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = Math.max(40, Math.min(180, settings.rumbleCutHz));
  hp.Q.value = 0.707;

  // Stage 2: Gentle de-mud cut
  const deMud = offline.createBiquadFilter();
  deMud.type = 'peaking';
  deMud.frequency.value = 300;
  deMud.Q.value = 1.2;
  deMud.gain.value = -1.2 - (settings.vocalClarity / 100) * 2.8;

  // Stage 3: Vocal presence & clarity boost
  const presence = offline.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3200;
  presence.Q.value = 1.1;
  presence.gain.value = (settings.vocalClarity / 100) * 5.2;

  // Stage 4: Gentle sibilance tamer (de-esser)
  const deEss = offline.createBiquadFilter();
  deEss.type = 'peaking';
  deEss.frequency.value = 6800;
  deEss.Q.value = 2.4;
  deEss.gain.value = -1.0 - (settings.vocalClarity / 100) * 2.0;

  // Stage 5: Air shelf
  const air = offline.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 10000;
  air.gain.value = (settings.vocalClarity / 100) * 2.2;

  // Stage 6: Dynamics compressor for broadcast consistency
  const comp = offline.createDynamicsCompressor();
  const compAmt = settings.compression / 100;
  comp.threshold.value = -10 - compAmt * 18;
  comp.knee.value = 18;
  comp.ratio.value = 1.5 + compAmt * 4.5;
  comp.attack.value = 0.008;
  comp.release.value = 0.16;

  src.connect(hp);
  hp.connect(deMud);
  deMud.connect(presence);
  presence.connect(deEss);
  deEss.connect(air);
  air.connect(comp);
  comp.connect(offline.destination);

  src.start(0);
  const filtered = await offline.startRendering();

  // Stage 7: Adaptive envelope noise suppressor across channels
  const nrAmt = Math.max(0, Math.min(1, settings.noiseReduction / 100));
  if (nrAmt > 0.01) {
    const ch0 = filtered.getChannelData(0);
    const frameSize = Math.max(256, Math.floor(sr * 0.02));
    const frameRms: number[] = [];

    for (let offset = 0; offset + frameSize <= ch0.length; offset += frameSize) {
      let sumSq = 0;
      for (let j = 0; j < frameSize; j++) {
        const v = ch0[offset + j];
        sumSq += v * v;
      }
      frameRms.push(Math.sqrt(sumSq / frameSize));
    }

    const sorted = [...frameRms].sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.2)] || 0.002;
    const threshold = floor * (1.6 + nrAmt * 1.4);
    const minGain = Math.max(0.03, 1 - nrAmt * 0.94);

    // Smooth gain envelope per sample
    const attackCoeff = Math.exp(-1 / (sr * 0.006));
    const releaseCoeff = Math.exp(-1 / (sr * 0.085));
    let smoothGain = 1;

    for (let ch = 0; ch < filtered.numberOfChannels; ch++) {
      const data = filtered.getChannelData(ch);
      smoothGain = 1;
      for (let i = 0; i < data.length; i++) {
        const frameIdx = Math.min(frameRms.length - 1, Math.floor(i / frameSize));
        const rms = frameRms[frameIdx] || 0;
        let targetGain = 1;
        if (rms < threshold) {
          const ratio = Math.max(0, rms / Math.max(0.0001, threshold));
          targetGain = minGain + (1 - minGain) * Math.pow(ratio, 2.2);
        }
        const coeff = targetGain > smoothGain ? attackCoeff : releaseCoeff;
        smoothGain = coeff * smoothGain + (1 - coeff) * targetGain;
        data[i] *= smoothGain;
      }
    }
  }

  // Stage 8: Safe Peak Normalization (-1 dBFS)
  if (settings.normalize) {
    let maxPeak = 0;
    for (let ch = 0; ch < filtered.numberOfChannels; ch++) {
      const data = filtered.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const abs = Math.abs(data[i]);
        if (abs > maxPeak) maxPeak = abs;
      }
    }
    if (maxPeak > 0.001) {
      const targetPeak = 0.891; // ~ -1 dBFS
      const gain = Math.min(6, targetPeak / maxPeak);
      for (let ch = 0; ch < filtered.numberOfChannels; ch++) {
        const data = filtered.getChannelData(ch);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.max(-0.99, Math.min(0.99, data[i] * gain));
        }
      }
    }
  }

  return filtered;
}

export function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}
