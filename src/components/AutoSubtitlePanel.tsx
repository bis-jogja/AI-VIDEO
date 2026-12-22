import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  LanguageCode,
  STUDIO_MEDIA,
  StudioProject,
  TextAnimation,
} from '../types/studio';
import {
  generateSubtitlesAi,
  SubtitleCueItem,
  transcribeAudioFile,
} from '../lib/api';
import { makeSafeId } from '../lib/firebase';

interface AutoSubtitlePanelProps {
  language: LanguageCode;
  activeProject: StudioProject;
  onApplyToProject: (project: StudioProject) => void;
}

type DynamicSubtitleStyleId =
  | 'hormozi'
  | 'karaoke'
  | 'cinema'
  | 'neon'
  | 'boxed'
  | 'minimal';

interface SubtitleStylePreset {
  id: DynamicSubtitleStyleId;
  name: string;
  desc: string;
  textAnimation: TextAnimation;
  uppercase: boolean;
  fontClass: string;
  baseColor: string;
  highlightColor: string;
  containerClass: string;
}

const SUBTITLE_STYLES: SubtitleStylePreset[] = [
  {
    id: 'hormozi',
    name: 'Hormozi Pop',
    desc: 'Huruf tebal kapital dengan sorotan kuning tajam untuk retensi tinggi.',
    textAnimation: 'zoom-pop',
    uppercase: true,
    fontClass: 'font-extrabold tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)]',
    baseColor: 'text-white',
    highlightColor: 'text-yellow-300 scale-110 inline-block mx-1 transition-transform duration-150',
    containerClass: 'px-3 py-1',
  },
  {
    id: 'karaoke',
    name: 'Karaoke Emas',
    desc: 'Sapuan sorotan kata aktif keemasan yang mengalir mengikuti narasi.',
    textAnimation: 'fade',
    uppercase: false,
    fontClass: 'font-bold tracking-normal drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]',
    baseColor: 'text-white/80',
    highlightColor: 'text-amber-300 drop-shadow-[0_0_16px_rgba(251,191,36,0.75)] transition-all duration-150',
    containerClass: 'px-4 py-1.5',
  },
  {
    id: 'cinema',
    name: 'Sinema Bersih',
    desc: 'Tipografi film dokumenter yang rapi dengan kontras gradasi lembut.',
    textAnimation: 'fade',
    uppercase: false,
    fontClass: 'font-medium tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]',
    baseColor: 'text-slate-100',
    highlightColor: 'text-white underline decoration-amber-400 decoration-2 underline-offset-4',
    containerClass: 'px-4 py-1.5',
  },
  {
    id: 'neon',
    name: 'Neon Siber',
    desc: 'Aksen cyan elektrik dan indigo untuk konten teknologi serta gaming.',
    textAnimation: 'slide-up',
    uppercase: true,
    fontClass: 'font-bold tracking-wider drop-shadow-[0_0_14px_rgba(6,182,212,0.7)]',
    baseColor: 'text-white',
    highlightColor: 'text-cyan-300 drop-shadow-[0_0_18px_rgba(34,211,238,0.9)]',
    containerClass: 'px-4 py-1.5',
  },
  {
    id: 'boxed',
    name: 'Blok Kontras',
    desc: 'Latar gelap solid di balik teks agar jelas di semua warna video.',
    textAnimation: 'bounce',
    uppercase: false,
    fontClass: 'font-bold tracking-normal',
    baseColor: 'text-white',
    highlightColor: 'bg-indigo-600 text-white px-1.5 py-0.5 rounded mx-0.5',
    containerClass: 'bg-slate-950/90 border border-white/15 rounded-lg px-4 py-2',
  },
  {
    id: 'minimal',
    name: 'Minimalis Modern',
    desc: 'Gaya editorial bersih dengan warna krem hangat dan animasi halus.',
    textAnimation: 'typewriter',
    uppercase: false,
    fontClass: 'font-semibold tracking-normal drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]',
    baseColor: 'text-stone-100',
    highlightColor: 'text-emerald-300',
    containerClass: 'px-4 py-1',
  },
];

function formatSrtTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

function buildSrtContent(cues: SubtitleCueItem[]): string {
  return cues
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.endSec)}\n${c.text.trim()}`
    )
    .join('\n\n');
}

function buildVttContent(cues: SubtitleCueItem[]): string {
  const body = cues
    .map(
      (c) => `${formatVttTime(c.startSec)} --> ${formatVttTime(c.endSec)}\n${c.text.trim()}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AutoSubtitlePanel: React.FC<AutoSubtitlePanelProps> = ({
  language,
  activeProject,
  onApplyToProject,
}) => {
  const [script, setScript] = useState(
    'Tiga detik pertama menentukan apakah penonton bertahan atau langsung lewat. Gunakan visual kontras, audio vokal yang jernih, dan subtitle dinamis yang mudah dibaca di layar ponsel.'
  );
  const [styleId, setStyleId] = useState<DynamicSubtitleStyleId>('hormozi');
  const [pacing, setPacing] = useState<'fast' | 'normal' | 'cinema'>('fast');
  const [totalDuration, setTotalDuration] = useState<number>(
    Math.max(8, Math.min(180, activeProject.durationSec || 12))
  );
  const [previewRatio, setPreviewRatio] = useState<'16:9' | '9:16'>('16:9');
  const [cues, setCues] = useState<SubtitleCueItem[]>([
    {
      id: 'sub-init-1',
      startSec: 0,
      endSec: 3.2,
      text: 'Tiga detik pertama sangat menentukan',
      highlightWord: 'menentukan',
    },
    {
      id: 'sub-init-2',
      startSec: 3.2,
      endSec: 6.4,
      text: 'apakah penonton bertahan atau lewat.',
      highlightWord: 'bertahan',
    },
    {
      id: 'sub-init-3',
      startSec: 6.4,
      endSec: 9.8,
      text: 'Tambahkan subtitle dinamis yang jernih',
      highlightWord: 'dinamis',
    },
    {
      id: 'sub-init-4',
      startSec: 9.8,
      endSec: 12.5,
      text: 'agar retensi video makin maksimal.',
      highlightWord: 'maksimal.',
    },
  ]);
  const [styleTip, setStyleTip] = useState(
    'Atur kecepatan potongan Cepat untuk Shorts/TikTok atau Sinema untuk video panjang YouTube.'
  );
  const [generating, setGenerating] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState('');
  const [audioFileName, setAudioFileName] = useState('');

  // Live preview playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(1.2);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedStyle = useMemo(
    () => SUBTITLE_STYLES.find((s) => s.id === styleId) || SUBTITLE_STYLES[0],
    [styleId]
  );

  const maxEndSec = useMemo(
    () => Math.max(4, cues.reduce((max, c) => Math.max(max, c.endSec), 0)),
    [cues]
  );

  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayheadSec((prev) => {
        const next = prev + dt;
        return next >= maxEndSec ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, maxEndSec]);

  const activeCue = useMemo(
    () => cues.find((c) => playheadSec >= c.startSec && playheadSec <= c.endSec) || cues[0] || null,
    [cues, playheadSec]
  );

  const handleLoadFromProject = () => {
    const combined = activeProject.scenes
      .map((s) => `${s.headline}. ${s.subtitle}`.trim())
      .filter(Boolean)
      .join(' ');
    if (combined) {
      setScript(combined);
      setTotalDuration(Math.max(6, Math.min(300, activeProject.durationSec || 12)));
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setError('Ukuran file audio maksimal 7 MB untuk transkripsi AI.');
      return;
    }
    setError('');
    setAudioFileName(file.name);
    setTranscribing(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file audio.'));
        reader.readAsDataURL(file);
      });
      const res = await transcribeAudioFile({
        audioBase64: base64,
        mimeType: file.type || 'audio/mp3',
        language,
      });
      if (res.transcript) {
        setScript(res.transcript);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mentranskripsi audio.');
    } finally {
      setTranscribing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!script.trim()) return;
    setGenerating(true);
    setError('');
    try {
      const res = await generateSubtitlesAi({
        script: script.trim(),
        language,
        totalDurationSec: totalDuration,
        pacing,
        styleName: selectedStyle.name,
      });
      const mapped: SubtitleCueItem[] = (res.cues || []).map((c) => ({
        id: makeSafeId('sub'),
        startSec: Number(Number(c.startSec || 0).toFixed(2)),
        endSec: Math.max(Number(c.startSec || 0) + 0.5, Number(Number(c.endSec || 2).toFixed(2))),
        text: String(c.text || '').trim(),
        highlightWord: String(c.highlightWord || '').trim(),
      }));
      if (mapped.length === 0) {
        setError('Subtitle tidak berhasil disusun. Coba perpanjang atau perjelas naskah.');
        return;
      }
      setCues(mapped);
      setStyleTip(res.styleTip || '');
      setPlayheadSec(mapped[0].startSec);
      setIsPlaying(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghasilkan subtitle otomatis.');
    } finally {
      setGenerating(false);
    }
  };

  const updateCue = (id: string, patch: Partial<SubtitleCueItem>) => {
    setCues((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addCue = () => {
    const start = Number(maxEndSec.toFixed(1));
    const end = Number((start + 2.5).toFixed(1));
    setCues((prev) => [
      ...prev,
      {
        id: makeSafeId('sub'),
        startSec: start,
        endSec: end,
        text: 'Tambahkan teks subtitle baru',
        highlightWord: 'baru',
      },
    ]);
  };

  const removeCue = (id: string) => {
    setCues((prev) => prev.filter((c) => c.id !== id));
  };

  const handleApplyToEditor = () => {
    if (cues.length === 0) return;
    const updatedScenes = activeProject.scenes.map((scene, idx) => {
      const cue = cues[idx % cues.length];
      return {
        ...scene,
        subtitle: cue ? cue.text : scene.subtitle,
        textAnimation: selectedStyle.textAnimation,
      };
    });
    onApplyToProject({
      ...activeProject,
      scenes: updatedScenes,
    });
  };

  const renderStyledCueText = (cue: SubtitleCueItem) => {
    const words = cue.text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    const cueDur = Math.max(0.4, cue.endSec - cue.startSec);
    const localProgress = Math.max(0, Math.min(0.999, (playheadSec - cue.startSec) / cueDur));
    const timedWordIdx = Math.floor(localProgress * words.length);
    const normalizedTarget = cue.highlightWord.toLowerCase().replace(/[^a-z0-9]/gi, '');

    return (
      <span className={`${selectedStyle.fontClass} ${selectedStyle.uppercase ? 'uppercase' : ''}`}>
        {words.map((word, idx) => {
          const clean = word.toLowerCase().replace(/[^a-z0-9]/gi, '');
          const isKeyword = Boolean(normalizedTarget) && clean === normalizedTarget;
          const isActiveTimed =
            (styleId === 'karaoke' || styleId === 'hormozi' || styleId === 'neon') &&
            isPlaying &&
            idx === timedWordIdx;
          const emphasize = isActiveTimed || (!isPlaying && isKeyword) || (isKeyword && styleId !== 'karaoke');

          return (
            <span
              key={`${cue.id}-${idx}`}
              className={
                emphasize ? selectedStyle.highlightColor : selectedStyle.baseColor
              }
            >
              {word}{' '}
            </span>
          );
        })}
      </span>
    );
  };

  const bgPreviewUrl = activeProject.thumbnailImage || STUDIO_MEDIA[0].url;

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input & Controls */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Captions className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Penghasil Subtitle Otomatis AI
              </h2>
            </div>
            <button
              type="button"
              onClick={handleLoadFromProject}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              Muat dari Proyek
            </button>
          </div>

          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleAudioUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={transcribing}
              className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center justify-center gap-2 transition-colors"
            >
              {transcribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              ) : (
                <FileAudio className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              )}
              {transcribing
                ? 'Mentranskripsi Audio...'
                : audioFileName
                  ? `Audio: ${audioFileName} (ganti)`
                  : 'Unggah Audio untuk Transkripsi Otomatis (MP3/WAV/M4A)'}
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Naskah / Transkrip Ucapan
            </label>
            <textarea
              rows={4}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Tempel naskah video atau unggah audio di atas..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ritme Subtitle
              </label>
              <select
                value={pacing}
                onChange={(e) => setPacing(e.target.value as 'fast' | 'normal' | 'cinema')}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="fast">Cepat (Shorts / TikTok)</option>
                <option value="normal">Normal (Seimbang)</option>
                <option value="cinema">Sinema (YouTube)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Durasi Video (detik)
              </label>
              <input
                type="number"
                min={4}
                max={600}
                value={totalDuration}
                onChange={(e) => setTotalDuration(Math.max(4, Number(e.target.value) || 12))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={generating || !script.trim()}
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {generating ? 'Menyusun Subtitle Berwaktu...' : 'Buat Subtitle Otomatis (AI)'}
          </button>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        </form>

        {/* Right: Dynamic Style Live Preview */}
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pratinjau Gaya Teks Dinamis
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{styleTip}</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
              {(['16:9', '9:16'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPreviewRatio(r)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                    previewRatio === r
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center bg-slate-950 rounded-xl p-4 overflow-hidden">
            <div
              className={`relative rounded-lg overflow-hidden bg-slate-900 flex items-end justify-center ${
                previewRatio === '16:9' ? 'w-full aspect-video' : 'w-60 aspect-[9/16]'
              }`}
            >
              <img
                src={bgPreviewUrl}
                alt="Pratinjau Subtitle"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
              <div className="relative z-10 w-full text-center px-5 pb-7">
                {activeCue && (
                  <div
                    className={`inline-block max-w-[92%] leading-snug ${selectedStyle.containerClass} ${
                      previewRatio === '16:9' ? 'text-xl sm:text-2xl' : 'text-lg'
                    }`}
                  >
                    {renderStyledCueText(activeCue)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Playback Scrubber */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="p-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white shrink-0"
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={maxEndSec}
              step={0.05}
              value={playheadSec}
              onChange={(e) => {
                setIsPlaying(false);
                setPlayheadSec(Number(e.target.value));
              }}
              className="flex-1 accent-indigo-600"
            />
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 w-20 text-right shrink-0">
              {playheadSec.toFixed(1)}s / {maxEndSec.toFixed(1)}s
            </span>
          </div>

          {/* Dynamic Style Selector Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {SUBTITLE_STYLES.map((preset) => {
              const active = preset.id === styleId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setStyleId(preset.id)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {preset.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {preset.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Editable Cue List & Exports */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daftar Baris Subtitle ({cues.length})
            </h3>
            <button
              type="button"
              onClick={addCue}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Baris
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile('subtitle-celeng-konten.srt', buildSrtContent(cues), 'text/plain;charset=utf-8')}
              disabled={cues.length === 0}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh .SRT
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('subtitle-celeng-konten.vtt', buildVttContent(cues), 'text/vtt;charset=utf-8')}
              disabled={cues.length === 0}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh .VTT
            </button>
            <button
              type="button"
              onClick={handleApplyToEditor}
              disabled={cues.length === 0}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              Terapkan ke Editor
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto pr-1">
          {cues.map((cue) => {
            const isCurrent = activeCue?.id === cue.id;
            return (
              <div
                key={cue.id}
                onClick={() => setPlayheadSec(cue.startSec + 0.1)}
                className={`py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center px-2 rounded-lg transition-colors cursor-pointer ${
                  isCurrent ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                }`}
              >
                <div className="sm:col-span-3 flex items-center gap-1.5">
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={cue.startSec}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCue(cue.id, { startSec: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <span className="text-xs text-slate-400">–</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    value={cue.endSec}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateCue(cue.id, { endSec: Math.max(cue.startSec + 0.2, Number(e.target.value) || 1) })}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={cue.text}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => updateCue(cue.id, { text: e.target.value })}
                  className="sm:col-span-6 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={cue.highlightWord}
                  placeholder="Kata sorot"
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => updateCue(cue.id, { highlightWord: e.target.value })}
                  className="sm:col-span-2 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-amber-700 dark:text-amber-300"
                />
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeCue(cue.id);
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    title="Hapus baris"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
