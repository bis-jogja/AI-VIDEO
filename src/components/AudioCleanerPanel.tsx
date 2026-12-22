import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Download,
  Loader2,
  Mic,
  Pause,
  Play,
  Sparkles,
  Square,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  analyzeAudioBuffer,
  AUDIO_PRESETS,
  AudioMetrics,
  createDemoNoisyBuffer,
  DenoiseSettings,
  encodeWavBlob,
  processAudioEnhancement,
} from '../lib/audioDenoiser';
import { LanguageCode } from '../types/studio';
import { getAudioEnhanceRecommendation } from '../lib/api';

interface AudioCleanerPanelProps {
  language: LanguageCode;
}

function drawWaveform(
  canvas: HTMLCanvasElement | null,
  buffer: AudioBuffer | null,
  color: string
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!buffer) {
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    return;
  }

  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / w));
  const mid = h / 2;

  ctx.fillStyle = color;
  for (let x = 0; x < w; x += 2) {
    let min = 1;
    let max = -1;
    const start = x * step;
    for (let j = 0; j < step; j++) {
      const val = data[start + j] || 0;
      if (val < min) min = val;
      if (val > max) max = val;
    }
    const barH = Math.max(2, (max - min) * mid * 0.92);
    ctx.fillRect(x, mid - barH / 2, 1.5, barH);
  }
}

export const AudioCleanerPanel: React.FC<AudioCleanerPanelProps> = ({ language }) => {
  const [sourceName, setSourceName] = useState('');
  const [rawBuffer, setRawBuffer] = useState<AudioBuffer | null>(null);
  const [cleanBuffer, setCleanBuffer] = useState<AudioBuffer | null>(null);
  const [rawMetrics, setRawMetrics] = useState<AudioMetrics | null>(null);
  const [cleanMetrics, setCleanMetrics] = useState<AudioMetrics | null>(null);
  const [settings, setSettings] = useState<DenoiseSettings>(AUDIO_PRESETS[0].settings);
  const [processing, setProcessing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [playingMode, setPlayingMode] = useState<'none' | 'raw' | 'clean'>('none');
  const [aiAdvice, setAiAdvice] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  const rawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cleanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    drawWaveform(rawCanvasRef.current, rawBuffer, '#94a3b8');
  }, [rawBuffer]);

  useEffect(() => {
    drawWaveform(cleanCanvasRef.current, cleanBuffer, '#6366f1');
  }, [cleanBuffer]);

  useEffect(() => {
    return () => {
      stopPlayback();
      mediaRecorderRef.current?.stop();
    };
  }, []);

  const ensureCtx = () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const stopPlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
      } catch {
        // already stopped
      }
      sourceNodeRef.current = null;
    }
    setPlayingMode('none');
  };

  const runProcessing = async (input: AudioBuffer, nextSettings: DenoiseSettings) => {
    setProcessing(true);
    setError('');
    try {
      const cleaned = await processAudioEnhancement(input, nextSettings);
      setCleanBuffer(cleaned);
      setCleanMetrics(analyzeAudioBuffer(cleaned));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses audio.');
    } finally {
      setProcessing(false);
    }
  };

  const loadDecodedBuffer = async (buffer: AudioBuffer, label: string) => {
    stopPlayback();
    setSourceName(label);
    setRawBuffer(buffer);
    setRawMetrics(analyzeAudioBuffer(buffer));
    setAiAdvice('');
    await runProcessing(buffer, settings);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const arrayBuf = await file.arrayBuffer();
      const ctx = ensureCtx();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      await loadDecodedBuffer(decoded, file.name);
    } catch {
      setError('File audio tidak dapat dibaca. Gunakan format WAV, MP3, M4A, OGG, atau WebM.');
    }
  };

  const handleLoadDemo = async () => {
    setError('');
    const demo = createDemoNoisyBuffer();
    await loadDecodedBuffer(demo, 'Contoh Vokal + Desis AC (5d)');
  };

  const handleToggleRecord = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recordChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const arr = await blob.arrayBuffer();
        const ctx = ensureCtx();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        await loadDecodedBuffer(decoded, 'Rekaman Mikrofon');
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError('Izin mikrofon tidak tersedia. Pastikan browser mengizinkan akses mikrofon.');
    }
  };

  const handlePlay = (mode: 'raw' | 'clean') => {
    const target = mode === 'raw' ? rawBuffer : cleanBuffer;
    if (!target) return;
    if (playingMode === mode) {
      stopPlayback();
      return;
    }
    stopPlayback();
    const ctx = ensureCtx();
    const src = ctx.createBufferSource();
    src.buffer = target;
    src.connect(ctx.destination);
    src.onended = () => setPlayingMode('none');
    src.start(0);
    sourceNodeRef.current = src;
    setPlayingMode(mode);
  };

  const handleAskAi = async () => {
    if (!rawMetrics || !rawBuffer) return;
    setAiLoading(true);
    setError('');
    try {
      const res = await getAudioEnhanceRecommendation({
        sourceName: sourceName || 'Rekaman Vokal',
        durationSec: rawMetrics.durationSec,
        peakDb: rawMetrics.peakDb,
        rmsDb: rawMetrics.rmsDb,
        noiseFloorDb: rawMetrics.noiseFloorDb,
        snrDb: rawMetrics.snrDb,
        language,
      });
      const tuned: DenoiseSettings = {
        noiseReduction: Math.max(10, Math.min(95, res.noiseReduction)),
        vocalClarity: Math.max(10, Math.min(95, res.vocalClarity)),
        rumbleCutHz: Math.max(50, Math.min(160, res.rumbleCutHz)),
        compression: Math.max(10, Math.min(95, res.compression)),
        normalize: true,
      };
      setSettings(tuned);
      setAiAdvice(res.summary);
      await runProcessing(rawBuffer, tuned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal meminta rekomendasi AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadWav = () => {
    if (!cleanBuffer) return;
    const blob = encodeWavBlob(cleanBuffer);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (sourceName || 'audio-bersih').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
    link.download = `celeng-konten-${safeName}-clean.wav`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const snrGain =
    rawMetrics && cleanMetrics ? Number((cleanMetrics.snrDb - rawMetrics.snrDb).toFixed(1)) : 0;

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left Controls */}
      <div className="lg:col-span-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <AudioLines className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Pembersih Bising &amp; Penguat Vokal
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Memproses audio langsung di browser Anda secara privat—menghilangkan desis AC, dengung latar, dan membuat suara vokal jernih setara studio.
          </p>
        </div>

        {/* Input Sources */}
        <div className="grid grid-cols-3 gap-2">
          <label className="cursor-pointer py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex flex-col items-center justify-center gap-1 text-center">
            <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Unggah File</span>
            <input type="file" accept="audio/*,video/*" onChange={handleFileUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => void handleToggleRecord()}
            className={`py-2.5 px-2 rounded-xl border text-xs font-medium inline-flex flex-col items-center justify-center gap-1 ${
              recording
                ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            <span>{recording ? 'Stop Rekam' : 'Rekam Mic'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLoadDemo()}
            className="py-2.5 px-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex flex-col items-center justify-center gap-1"
          >
            <Wand2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Coba Demo</span>
          </button>
        </div>

        {/* Presets */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Preset Cepat
          </span>
          <div className="grid grid-cols-2 gap-2">
            {AUDIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSettings(preset.settings);
                  if (rawBuffer) void runProcessing(rawBuffer, preset.settings);
                }}
                className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {preset.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* DSP Controls */}
        <div className="space-y-3 pt-1">
          {[
            {
              label: 'Reduksi Bising',
              value: settings.noiseReduction,
              unit: '%',
              min: 0,
              max: 95,
              onChange: (v: number) => setSettings((s) => ({ ...s, noiseReduction: v })),
            },
            {
              label: 'Kejernihan Vokal',
              value: settings.vocalClarity,
              unit: '%',
              min: 0,
              max: 100,
              onChange: (v: number) => setSettings((s) => ({ ...s, vocalClarity: v })),
            },
            {
              label: 'Potong Dengung Rendah',
              value: settings.rumbleCutHz,
              unit: ' Hz',
              min: 40,
              max: 160,
              onChange: (v: number) => setSettings((s) => ({ ...s, rumbleCutHz: v })),
            },
            {
              label: 'Kompresi Broadcast',
              value: settings.compression,
              unit: '%',
              min: 0,
              max: 100,
              onChange: (v: number) => setSettings((s) => ({ ...s, compression: v })),
            },
          ].map((ctrl) => (
            <div key={ctrl.label} className="space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{ctrl.label}</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {ctrl.value}
                  {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                value={ctrl.value}
                onChange={(e) => ctrl.onChange(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            disabled={!rawBuffer || processing}
            onClick={() => rawBuffer && void runProcessing(rawBuffer, settings)}
            className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Terapkan Ulang
          </button>
          <button
            type="button"
            disabled={!rawMetrics || aiLoading}
            onClick={() => void handleAskAi()}
            className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Optimasi Otomatis AI
          </button>
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>

      {/* Right Before/After Comparison Studio */}
      <div className="lg:col-span-7 space-y-5">
        {!rawBuffer ? (
          <div className="border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 rounded-2xl p-12 text-center space-y-3">
            <AudioLines className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Mulai bersihkan suara rekaman Anda
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Unggah file audio/video, rekam langsung dari mikrofon, atau tekan tombol Coba Demo untuk mendengar perbandingan Sebelum dan Sesudah.
            </p>
            <button
              type="button"
              onClick={() => void handleLoadDemo()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Muat Contoh Vokal Bising
            </button>
          </div>
        ) : (
          <>
            {/* Metrics Strip */}
            <div className="grid grid-cols-3 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl divide-x divide-slate-200 dark:divide-slate-800">
              <div className="p-4 space-y-0.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Lantai Bising</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {cleanMetrics?.noiseFloorDb ?? rawMetrics?.noiseFloorDb} dB
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Awal: {rawMetrics?.noiseFloorDb} dB
                </p>
              </div>
              <div className="p-4 space-y-0.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Kejernihan SNR</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {snrGain >= 0 ? `+${snrGain}` : snrGain} dB
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Akhir: {cleanMetrics?.snrDb} dB
                </p>
              </div>
              <div className="p-4 space-y-0.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Durasi · Puncak</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {rawMetrics?.durationSec}d
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Peak: {cleanMetrics?.peakDb} dBFS
                </p>
              </div>
            </div>

            {/* Dual Waveforms */}
            <div className="border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Sebelum (Audio Asli · {sourceName})
                  </span>
                  <button
                    type="button"
                    onClick={() => handlePlay('raw')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                  >
                    {playingMode === 'raw' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {playingMode === 'raw' ? 'Jeda' : 'Dengar Asli'}
                  </button>
                </div>
                <canvas
                  ref={rawCanvasRef}
                  width={680}
                  height={84}
                  className="w-full h-20 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    Sesudah (Noise Reduction + Vocal Enhancer)
                  </span>
                  <button
                    type="button"
                    onClick={() => handlePlay('clean')}
                    disabled={!cleanBuffer}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {playingMode === 'clean' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {playingMode === 'clean' ? 'Jeda' : 'Dengar Hasil'}
                  </button>
                </div>
                <canvas
                  ref={cleanCanvasRef}
                  width={680}
                  height={84}
                  className="w-full h-20 rounded-xl bg-slate-50 dark:bg-slate-950 border border-indigo-200/70 dark:border-indigo-900/60"
                />
              </div>

              {aiAdvice && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-900/60 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">Rekomendasi AI: </span>
                  {aiAdvice}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Format WAV 16-bit PCM tanpa kompresi ulang, aman hak cipta &amp; siap masuk editor.
                </span>
                <button
                  type="button"
                  onClick={handleDownloadWav}
                  disabled={!cleanBuffer}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Unduh Audio Bersih (.WAV)
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
