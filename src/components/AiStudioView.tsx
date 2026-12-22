import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  Globe,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  LanguageCode,
  MotionPreset,
  ParticleEffect,
  STUDIO_MEDIA,
  StudioProject,
  TextAnimation,
  TransitionType,
  TranslationBundleItem,
} from '../types/studio';
import {
  GeneratedStoryboard,
  generateStoryboard,
  translateContentBundle,
} from '../lib/api';
import { LANGUAGE_OPTIONS } from '../lib/i18n';
import { createDefaultScene } from '../lib/defaultData';
import { makeSafeId } from '../lib/firebase';
import { AudioCleanerPanel } from './AudioCleanerPanel';
import { AutoSubtitlePanel } from './AutoSubtitlePanel';
import { Particle3DStudioPanel } from './Particle3DStudioPanel';

interface AiStudioViewProps {
  language: LanguageCode;
  ownerId: string;
  activeProject: StudioProject;
  onSendProjectToEditor: (project: StudioProject) => void;
}

const MOTION_PRESETS: Array<{
  id: string;
  name: string;
  description: string;
  motion: MotionPreset;
  textAnimation: TextAnimation;
  transition: TransitionType;
  effect: ParticleEffect;
}> = [
  {
    id: 'cinema',
    name: 'Sinematik Dokumenter',
    description: 'Gerakan Ken Burns lambat, transisi cross-fade, dan partikel sinar lembut.',
    motion: 'ken-burns',
    textAnimation: 'fade',
    transition: 'fade',
    effect: 'rays',
  },
  {
    id: 'shorts-energetic',
    name: 'Dinamis Shorts & TikTok',
    description: 'Zoom pop cepat, perpindahan slide kiri, dan partikel bokeh aktif.',
    motion: 'pulse',
    textAnimation: 'zoom-pop',
    transition: 'slide-left',
    effect: 'orbs',
  },
  {
    id: 'storyteller',
    name: 'Cerita & Edukasi',
    description: 'Teks efek ketik bertahap dengan geseran kamera tenang untuk retensi tinggi.',
    motion: 'pan-right',
    textAnimation: 'typewriter',
    transition: 'fade',
    effect: 'grain',
  },
  {
    id: 'celebration',
    name: 'Peluncuran & Promo',
    description: 'Bounce typografi, transisi flash singkat, dan aksen confetti.',
    motion: 'pan-left',
    textAnimation: 'bounce',
    transition: 'flash',
    effect: 'confetti',
  },
];

export const AiStudioView: React.FC<AiStudioViewProps> = ({
  language,
  ownerId,
  activeProject,
  onSendProjectToEditor,
}) => {
  const [tab, setTab] = useState<'storyboard' | 'particles' | 'subtitles' | 'audio' | 'thumbnail' | 'motion' | 'translate'>('storyboard');

  // Storyboard state
  const [topic, setTopic] = useState('5 Kebiasaan Pagi Kreator Sukses di Indonesia');
  const [sceneCount, setSceneCount] = useState(5);
  const [tone, setTone] = useState('informatif, hangat, dan tajam');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [sbLoading, setSbLoading] = useState(false);
  const [sbError, setSbError] = useState('');
  const [storyboard, setStoryboard] = useState<GeneratedStoryboard | null>(null);

  // Thumbnail Composer state
  const [thumbHeadline, setThumbHeadline] = useState('RAHASIA RETENSINYA!');
  const [thumbSub, setThumbSub] = useState('Panduan Praktis 2026');
  const [thumbMediaUrl, setThumbMediaUrl] = useState(STUDIO_MEDIA[0].url);
  const [thumbAccent, setThumbAccent] = useState('#f59e0b');
  const [thumbAlign, setThumbAlign] = useState<'left' | 'center'>('left');
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Translation state
  const [trTitle, setTrTitle] = useState(activeProject.title);
  const [trScript, setTrScript] = useState(
    'Halo semuanya! Di video ini kita menjelajahi keindahan alam Indonesia dan tips membuat animasi 4K gratis langsung dari browser.'
  );
  const [trTargets, setTrTargets] = useState<LanguageCode[]>(['id', 'jv', 'su', 'min', 'ban', 'bug', 'en']);
  const [trLoading, setTrLoading] = useState(false);
  const [trError, setTrError] = useState('');
  const [translations, setTranslations] = useState<TranslationBundleItem[]>([]);
  const [copiedLang, setCopiedLang] = useState('');

  useEffect(() => {
    setTrTitle(activeProject.title);
  }, [activeProject.id, activeProject.title]);

  // Render live Thumbnail canvas
  useEffect(() => {
    if (tab !== 'thumbnail') return;
    const canvas = thumbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const draw = (loadedImg?: HTMLImageElement) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (loadedImg && loadedImg.naturalWidth > 0) {
        const ratio = loadedImg.naturalWidth / loadedImg.naturalHeight;
        const cRatio = w / h;
        let dw = w;
        let dh = h;
        if (ratio > cRatio) {
          dh = h;
          dw = dh * ratio;
        } else {
          dw = w;
          dh = dw / ratio;
        }
        ctx.drawImage(loadedImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#312e81');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      const scrim = ctx.createLinearGradient(0, 0, w, 0);
      if (thumbAlign === 'left') {
        scrim.addColorStop(0, 'rgba(2,6,23,0.92)');
        scrim.addColorStop(0.65, 'rgba(2,6,23,0.55)');
        scrim.addColorStop(1, 'rgba(2,6,23,0.18)');
      } else {
        scrim.addColorStop(0, 'rgba(2,6,23,0.55)');
        scrim.addColorStop(0.5, 'rgba(2,6,23,0.72)');
        scrim.addColorStop(1, 'rgba(2,6,23,0.55)');
      }
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);

      const x = thumbAlign === 'left' ? 78 : w / 2;
      ctx.textAlign = thumbAlign;

      ctx.fillStyle = thumbAccent;
      ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(thumbSub.toUpperCase(), x, 250);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 94px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 22;

      const words = thumbHeadline.split(/\s+/);
      let line = '';
      const lines: string[] = [];
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > (thumbAlign === 'left' ? 780 : 1020)) {
          if (line) lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      lines.slice(0, 3).forEach((ln, idx) => {
        ctx.fillText(ln, x, 350 + idx * 102);
      });
    };

    img.onload = () => draw(img);
    img.onerror = () => draw();
    img.src = thumbMediaUrl;
  }, [tab, thumbHeadline, thumbSub, thumbMediaUrl, thumbAccent, thumbAlign]);

  const handleGenerateStoryboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setSbLoading(true);
    setSbError('');
    try {
      const res = await generateStoryboard({
        topic: topic.trim(),
        language,
        sceneCount,
        tone,
        aspectRatio,
      });
      setStoryboard(res);
    } catch (err) {
      setSbError(err instanceof Error ? err.message : 'Gagal membuat storyboard.');
    } finally {
      setSbLoading(false);
    }
  };

  const handleSendStoryboardToEditor = () => {
    if (!storyboard) return;
    const scenes = storyboard.scenes.map((s, idx) => {
      const media = STUDIO_MEDIA[Math.abs(s.mediaIndex ?? idx) % STUDIO_MEDIA.length];
      return createDefaultScene({
        id: makeSafeId('scn'),
        headline: s.headline.slice(0, 120),
        subtitle: s.subtitle.slice(0, 220),
        durationSec: Math.max(2, Math.min(15, s.durationSec || 4)),
        bgImage: media.url,
        accentColor: media.accent,
        textAnimation: s.textAnimation,
        transition: s.transition,
        effect: s.effect,
        motion: s.motion,
        stickerLabel: (s.stickerLabel || '').slice(0, 24),
      });
    });

    const project: StudioProject = {
      id: makeSafeId('proj'),
      ownerId,
      title: storyboard.title.slice(0, 140),
      description: storyboard.description.slice(0, 1400),
      aspectRatio,
      resolution: '1080p',
      fps: 30,
      status: 'ready',
      soundtrackPreset: 'ambient-pad',
      colorFilter: 'warm-cinema',
      language,
      thumbnailImage: scenes[0]?.bgImage || STUDIO_MEDIA[0].url,
      copyrightSafe: true,
      durationSec: scenes.reduce((sum, s) => sum + s.durationSec, 0),
      scenes,
      tags: (storyboard.tags || []).slice(0, 15),
    };
    onSendProjectToEditor(project);
  };

  const handleDownloadThumb = () => {
    const canvas = thumbCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'celeng-konten-thumbnail-1280x720.png';
    link.click();
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trTitle.trim() && !trScript.trim()) return;
    setTrLoading(true);
    setTrError('');
    try {
      const res = await translateContentBundle({
        title: trTitle.trim(),
        script: trScript.trim(),
        cta: 'Jangan lupa sukai, simpan, dan ikuti kanal ini.',
        targets: trTargets,
      });
      setTranslations(res.translations || []);
    } catch (err) {
      setTrError(err instanceof Error ? err.message : 'Gagal menerjemahkan konten.');
    } finally {
      setTrLoading(false);
    }
  };

  const toggleTargetLang = (code: LanguageCode) => {
    setTrTargets((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Studio AI, Visual &amp; Bahasa
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Storyboard otomatis, pustaka partikel 3D, subtitle dinamis AI, pembersih bising audio, desainer thumbnail, koreografi gerak, dan bahasa Nusantara.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto">
          {[
            { id: 'storyboard', label: 'Storyboard' },
            { id: 'particles', label: 'Partikel 3D' },
            { id: 'subtitles', label: 'Subtitle AI' },
            { id: 'audio', label: 'Pembersih Audio' },
            { id: 'thumbnail', label: 'Thumbnail' },
            { id: 'motion', label: 'Koreografi' },
            { id: 'translate', label: 'Multi-Bahasa' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'storyboard' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerateStoryboard}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Sutradara Storyboard AI
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Topik Video
              </label>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Jumlah Adegan
                </label>
                <select
                  value={sceneCount}
                  onChange={(e) => setSceneCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                >
                  {[3, 4, 5, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} adegan
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rasio
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="16:9">16:9 YouTube</option>
                  <option value="9:16">9:16 Shorts / TikTok</option>
                  <option value="1:1">1:1 Feed</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Gaya Penyampaian
              </label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={sbLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {sbLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {sbLoading ? 'Menyusun Storyboard...' : 'Buat Storyboard'}
            </button>

            {sbError && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                <p>{sbError}</p>
                <button
                  type="button"
                  onClick={() => onSendProjectToEditor(activeProject)}
                  className="px-3 py-1.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium inline-flex items-center gap-1"
                >
                  Langsung Edit di Video Editor
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </form>

          <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
            {!storyboard ? (
              <div className="py-12 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Hasil storyboard multi-adegan akan muncul di sini dan siap dikirim langsung ke timeline Editor Video.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="space-y-1 flex-1 min-w-[200px]">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {storyboard.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {storyboard.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendStoryboardToEditor}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    Kirim ke Editor
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  {storyboard.scenes.map((sc, idx) => (
                    <div
                      key={idx}
                      className="flex gap-4 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 w-10 shrink-0 pt-0.5">
                        0{idx + 1} · {sc.durationSec}d
                      </span>
                      <div className="space-y-1 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {sc.headline}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{sc.subtitle}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-500">
                          Animasi: {sc.textAnimation} · Transisi: {sc.transition} · Gerak: {sc.motion}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-emerald-700 dark:text-emerald-400 pt-1">
                  Catatan Hak Cipta: {storyboard.copyrightNotes}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'thumbnail' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 flex items-center justify-center">
            <canvas
              ref={thumbCanvasRef}
              width={1280}
              height={720}
              className="w-full h-auto rounded-lg"
            />
          </div>

          <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Desainer Thumbnail 1280×720
              </h2>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Teks Utama
              </label>
              <input
                type="text"
                value={thumbHeadline}
                onChange={(e) => setThumbHeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Subjudul Kontras
              </label>
              <input
                type="text"
                value={thumbSub}
                onChange={(e) => setThumbSub(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Latar Visual
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {STUDIO_MEDIA.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setThumbMediaUrl(m.url);
                      setThumbAccent(m.accent);
                    }}
                    className={`h-11 rounded-md overflow-hidden border ${
                      thumbMediaUrl === m.url ? 'border-indigo-500 ring-2 ring-indigo-500/40' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <img src={m.url} alt={m.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Perataan Teks
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setThumbAlign('left')}
                    className={`py-1 text-xs rounded ${thumbAlign === 'left' ? 'bg-white dark:bg-slate-800 shadow-sm' : ''}`}
                  >
                    Kiri
                  </button>
                  <button
                    type="button"
                    onClick={() => setThumbAlign('center')}
                    className={`py-1 text-xs rounded ${thumbAlign === 'center' ? 'bg-white dark:bg-slate-800 shadow-sm' : ''}`}
                  >
                    Tengah
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Warna Aksen
                </label>
                <input
                  type="color"
                  value={thumbAccent}
                  onChange={(e) => setThumbAccent(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer bg-transparent"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadThumb}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Unduh Thumbnail PNG
            </button>
          </div>
        </div>
      )}

      {tab === 'motion' && (
        <div className="grid sm:grid-cols-2 gap-5">
          {MOTION_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {preset.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">{preset.description}</p>
                <p className="text-xs text-slate-500 dark:text-slate-500">
                  Kamera: {preset.motion} · Teks: {preset.textAnimation} · Transisi: {preset.transition} · Efek: {preset.effect}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const updated: StudioProject = {
                    ...activeProject,
                    scenes: activeProject.scenes.map((s) => ({
                      ...s,
                      motion: preset.motion,
                      textAnimation: preset.textAnimation,
                      transition: preset.transition,
                      effect: preset.effect,
                    })),
                  };
                  onSendProjectToEditor(updated);
                }}
                className="self-start px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white inline-flex items-center gap-1.5"
              >
                Terapkan ke Proyek Aktif
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'translate' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleTranslate}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Lokalisasi Bahasa Nusantara
              </h2>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Judul Video
              </label>
              <input
                type="text"
                value={trTitle}
                onChange={(e) => setTrTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Naskah / Subtitle
              </label>
              <textarea
                rows={4}
                value={trScript}
                onChange={(e) => setTrScript(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Bahasa Tujuan
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => toggleTargetLang(opt.code)}
                    className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors ${
                      trTargets.includes(opt.code)
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={trLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {trLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
              {trLoading ? 'Menerjemahkan...' : 'Adaptasi Semua Bahasa'}
            </button>
            {trError && <p className="text-xs text-red-600 dark:text-red-400">{trError}</p>}
          </form>

          <div className="lg:col-span-7 space-y-3">
            {translations.length === 0 ? (
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Pilih bahasa daerah Nusantara dan Inggris, lalu jalankan adaptasi otomatis untuk mendapatkan judul, naskah, dan CTA alami.
              </div>
            ) : (
              translations.map((item) => (
                <div
                  key={item.language}
                  className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(`${item.title}\n\n${item.script}\n\n${item.cta}`);
                        setCopiedLang(item.language);
                        window.setTimeout(() => setCopiedLang(''), 1800);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedLang === item.language ? 'Disalin' : 'Salin'}
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.script}
                  </p>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{item.cta}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {tab === 'particles' && (
        <Particle3DStudioPanel
          activeProject={activeProject}
          onApplyToProject={onSendProjectToEditor}
        />
      )}
      {tab === 'subtitles' && (
        <AutoSubtitlePanel
          language={language}
          activeProject={activeProject}
          onApplyToProject={onSendProjectToEditor}
        />
      )}
      {tab === 'audio' && <AudioCleanerPanel language={language} />}
    </div>
  );
};
