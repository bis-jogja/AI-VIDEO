import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Film,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { LanguageCode, StudioProject } from '../types/studio';
import {
  buildProjectFromIntroTemplate,
  INTRO_TEMPLATES_4K,
  IntroTemplate,
} from '../lib/introTemplates';
import { getResolutionDimensions, renderSceneFrame } from '../lib/canvasRenderer';

interface IntroTemplatesSectionProps {
  ownerId: string;
  language: LanguageCode;
  onUseTemplate: (project: StudioProject) => void;
  onSaveTemplateOnly?: (project: StudioProject) => Promise<void>;
  compact?: boolean;
}

export const IntroTemplatesSection: React.FC<IntroTemplatesSectionProps> = ({
  ownerId,
  language,
  onUseTemplate,
  onSaveTemplateOnly,
  compact = false,
}) => {
  const [ratioFilter, setRatioFilter] = useState<'all' | '16:9' | '9:16'>('all');
  const [previewTemplate, setPreviewTemplate] = useState<IntroTemplate | null>(null);
  const [customName, setCustomName] = useState('');
  const [customTagline, setCustomTagline] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [savedFeedback, setSavedFeedback] = useState('');

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  const filtered = useMemo(() => {
    if (ratioFilter === 'all') return INTRO_TEMPLATES_4K;
    return INTRO_TEMPLATES_4K.filter((tpl) => tpl.aspectRatio === ratioFilter);
  }, [ratioFilter]);

  const previewDims = useMemo(() => {
    return getResolutionDimensions(previewTemplate?.aspectRatio || '16:9', '720p');
  }, [previewTemplate?.aspectRatio]);

  // Preload template images once modal opens
  useEffect(() => {
    if (!previewTemplate) return;
    previewTemplate.scenes.forEach((sc) => {
      if (sc.bgImage && !imageCacheRef.current.has(sc.bgImage)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = sc.bgImage;
        imageCacheRef.current.set(sc.bgImage, img);
      }
    });
  }, [previewTemplate]);

  // Real-time animated preview loop inside modal
  useEffect(() => {
    if (!previewTemplate || !isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastRef.current = performance.now();
    const total = Math.max(1, previewTemplate.durationSec);
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastRef.current) / 1000);
      lastRef.current = now;
      setElapsedSec((prev) => (prev + dt >= total ? 0 : prev + dt));
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [previewTemplate, isPlaying]);

  // Render preview frame on canvas
  useEffect(() => {
    if (!previewTemplate) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let acc = 0;
    let currentScene = previewTemplate.scenes[0];
    let localProgress = 0;
    let sceneIdx = 0;

    for (let i = 0; i < previewTemplate.scenes.length; i++) {
      const s = previewTemplate.scenes[i];
      if (elapsedSec <= acc + s.durationSec || i === previewTemplate.scenes.length - 1) {
        currentScene = s;
        sceneIdx = i;
        localProgress = Math.max(0, Math.min(1, (elapsedSec - acc) / s.durationSec));
        break;
      }
      acc += s.durationSec;
    }

    renderSceneFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      scene: {
        ...currentScene,
        id: `preview_${sceneIdx}`,
        headline:
          sceneIdx === 0 && customName.trim()
            ? customName.trim()
            : currentScene.headline,
        subtitle:
          sceneIdx === 0 && customTagline.trim()
            ? customTagline.trim()
            : currentScene.subtitle,
      },
      progress: localProgress,
      globalTimeSec: elapsedSec,
      colorFilter: previewTemplate.colorFilter,
      imageCache: imageCacheRef.current,
    });
  }, [previewTemplate, elapsedSec, customName, customTagline, previewDims]);

  const openPreview = (tpl: IntroTemplate) => {
    setPreviewTemplate(tpl);
    setCustomName('');
    setCustomTagline('');
    setElapsedSec(0);
    setIsPlaying(true);
    setSavedFeedback('');
  };

  const applyTemplate = (tpl: IntroTemplate, name?: string, tagline?: string) => {
    const project = buildProjectFromIntroTemplate(tpl, ownerId, language, name, tagline);
    setPreviewTemplate(null);
    onUseTemplate(project);
  };

  const handleSaveCopy = async (tpl: IntroTemplate) => {
    if (!onSaveTemplateOnly) return;
    const project = buildProjectFromIntroTemplate(tpl, ownerId, language, customName, customTagline);
    await onSaveTemplateOnly(project);
    setSavedFeedback('Tersimpan di proyek');
    window.setTimeout(() => setSavedFeedback(''), 2200);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className={`${compact ? 'text-base' : 'text-xl'} font-semibold text-slate-900 dark:text-slate-100`}>
            Template Intro 4K Siap Pakai
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Transisi sinematik otomatis, musik bebas hak cipta, dan ekspor 2160p tanpa tanda air.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg self-start sm:self-auto">
          {[
            { id: 'all', label: 'Semua' },
            { id: '16:9', label: '16:9 YouTube' },
            { id: '9:16', label: '9:16 Shorts' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRatioFilter(opt.id as typeof ratioFilter)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                ratioFilter === opt.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-5`}>
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="group border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="aspect-video relative bg-slate-950 overflow-hidden">
              <img
                src={tpl.thumbnail}
                alt={tpl.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
              <div className="absolute top-3 left-3 text-[11px] font-medium text-white/95">
                {tpl.category} · 4K {tpl.fps}fps
              </div>
              <button
                type="button"
                onClick={() => openPreview(tpl)}
                aria-label={`Pratinjau ${tpl.title}`}
                className="absolute inset-0 flex items-center justify-center bg-slate-950/0 group-hover:bg-slate-950/30 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-105">
                  <Play className="w-4 h-4 ml-0.5" />
                </span>
              </button>
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-slate-200 tabular-nums">
                <span>{tpl.aspectRatio} · {tpl.scenes.length} adegan</span>
                <span>{tpl.durationSec}d</span>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col gap-3">
              <div className="space-y-1 flex-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tpl.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {tpl.description}
                </p>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {tpl.transitionLabel}
              </p>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="flex-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Film className="w-3.5 h-3.5" />
                  Pakai di Editor 4K
                </button>
                <button
                  type="button"
                  onClick={() => openPreview(tpl)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                >
                  Pratinjau
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Live Preview & Quick Customize Modal */}
      {previewTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {previewTemplate.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  4K {previewTemplate.fps}fps · {previewTemplate.aspectRatio} · {previewTemplate.transitionLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                aria-label="Tutup pratinjau"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid lg:grid-cols-12 gap-5 p-5 items-start">
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-xl bg-slate-950 p-3 flex items-center justify-center min-h-[260px] max-h-[420px] overflow-hidden">
                  <canvas
                    ref={previewCanvasRef}
                    width={previewDims.width}
                    height={previewDims.height}
                    className="max-w-full max-h-[380px] w-auto h-auto rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Jeda' : 'Putar'}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={previewTemplate.durationSec}
                    step={0.05}
                    value={elapsedSec}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setElapsedSec(Number(e.target.value));
                    }}
                    className="flex-1 accent-indigo-600"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {elapsedSec.toFixed(1)}s / {previewTemplate.durationSec}s
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nama Kanal / Judul Utama
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={previewTemplate.scenes[0].headline}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Subjudul / Tagline
                  </label>
                  <textarea
                    rows={3}
                    value={customTagline}
                    onChange={(e) => setCustomTagline(e.target.value)}
                    placeholder={previewTemplate.scenes[0].subtitle}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => applyTemplate(previewTemplate, customName, customTagline)}
                    className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                  >
                    Buka di Editor 4K
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {onSaveTemplateOnly && (
                    <button
                      type="button"
                      onClick={() => void handleSaveCopy(previewTemplate)}
                      className="w-full py-2 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      {savedFeedback || 'Simpan ke Daftar Proyek'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
