import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Film,
  Layers,
  Loader2,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ActiveWorkspace,
  AspectRatio,
  LanguageCode,
  STUDIO_MEDIA,
  StudioProject,
  VisualStyle,
} from '../types/studio';
import { fetchSceneVisualImage, generateBatchVideos } from '../lib/api';
import { VISUAL_STYLES, getVisualStyleMeta } from '../lib/visualStyles';
import { createDefaultScene } from '../lib/defaultData';
import { TranslationStrings } from '../lib/i18n';
import { makeSafeId } from '../lib/firebase';
import { IntroTemplatesSection } from './IntroTemplatesSection';

const PRIMARY_STYLE_IDS: VisualStyle[] = [
  'seedance-motion',
  'ghibli',
  'cartoon-3d',
  'anime',
  'cinematic-epic',
  'illustration-2d',
];

const QUICK_STORY_TOPICS = [
  'Kisah Ashabul Kahfi',
  'Sejarah Majapahit',
  'Kisah Inspiratif Sahabat Nabi',
];

interface OverviewViewProps {
  t: TranslationStrings;
  language: LanguageCode;
  projects: StudioProject[];
  ownerId: string;
  onOpenProject: (project: StudioProject) => void;
  onSaveProject: (project: StudioProject) => Promise<void>;
  onSaveProjectsBatch: (newProjects: StudioProject[]) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onNavigate: (ws: ActiveWorkspace) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  t,
  language,
  projects,
  ownerId,
  onOpenProject,
  onSaveProject,
  onSaveProjectsBatch,
  onDeleteProject,
  onNavigate,
}) => {
  const [niche, setNiche] = useState('Kisah Ashabul Kahfi & Sejarah Peradaban Islam');
  const [count, setCount] = useState(5);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [style, setStyle] = useState('hangat, sinematik, dan menyentuh hati');
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('ghibli');
  const [showAllStyles, setShowAllStyles] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState('');
  const [summary, setSummary] = useState('');

  const primaryStyles = VISUAL_STYLES.filter((s) => PRIMARY_STYLE_IDS.includes(s.id));
  const extraStyles = VISUAL_STYLES.filter((s) => !PRIMARY_STYLE_IDS.includes(s.id));
  const visibleStyles = showAllStyles ? VISUAL_STYLES : primaryStyles;

  const handleBatchGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!niche.trim()) return;
    setLoading(true);
    setLoadingStep('Menyusun naskah & adegan sesuai cerita...');
    setError('');
    setSummary('');
    try {
      const result = await generateBatchVideos({
        niche: niche.trim(),
        language,
        count,
        aspectRatio,
        style,
        visualStyle,
      });

      // Deduplicate English Wikimedia queries so batch image matching stays fast & free
      const uniqueQueries = Array.from(
        new Set(
          result.videos
            .flatMap((v) => v.scenes.slice(0, 6).map((sc) => (sc.visualSearchQuery || '').trim()))
            .filter(Boolean)
        )
      ).slice(0, 18);

      const imageByQuery = new Map<string, string>();
      if (uniqueQueries.length > 0) {
        setLoadingStep(`Mencocokkan visual topik (0/${uniqueQueries.length})...`);
        let doneCount = 0;
        for (let i = 0; i < uniqueQueries.length; i += 3) {
          const chunk = uniqueQueries.slice(i, i + 3);
          const outcomes = await Promise.allSettled(
            chunk.map((q) => fetchSceneVisualImage(q))
          );
          outcomes.forEach((outcome, idx) => {
            doneCount += 1;
            if (outcome.status === 'fulfilled' && outcome.value?.imageUrl) {
              imageByQuery.set(chunk[idx], outcome.value.imageUrl);
            }
          });
          setLoadingStep(`Mencocokkan visual topik (${doneCount}/${uniqueQueries.length})...`);
        }
      }

      const activeStyleMeta = getVisualStyleMeta(visualStyle);
      const generatedProjects: StudioProject[] = result.videos.map((v) => {
        const scenes = v.scenes.slice(0, 6).map((sc, sIdx) => {
          const q = (sc.visualSearchQuery || '').trim();
          const matchedUrl = q ? imageByQuery.get(q) || '' : '';
          return createDefaultScene({
            id: makeSafeId('scn'),
            headline: sc.headline.slice(0, 120),
            subtitle: sc.subtitle.slice(0, 220),
            narration: (sc.narration || sc.subtitle).slice(0, 700),
            durationSec: Math.max(4, Math.min(12, sc.durationSec || 6)),
            bgType: matchedUrl ? 'image' : 'gradient',
            bgImage: matchedUrl,
            bgColorA: sc.bgColorA || '#10243d',
            bgColorB: sc.bgColorB || '#264653',
            accentColor: sc.accentColor || '#f59e0b',
            visualStyle,
            visualBackdrop: sc.visualBackdrop || 'historic-ruins',
            visualPrompt: sc.visualPrompt || '',
            visualSearchQuery: q,
            textAnimation: sIdx === 0 ? 'zoom-pop' : 'slide-up',
            transition:
              visualStyle === 'seedance-motion'
                ? sIdx % 2 === 0
                  ? 'blur-dissolve'
                  : 'light-leak'
                : visualStyle === 'cinematic-epic'
                  ? 'cinema-curtain'
                  : visualStyle === 'ghibli'
                    ? 'fade'
                    : sIdx % 2 === 0
                      ? 'fade'
                      : 'slide-left',
            effect:
              visualStyle === 'seedance-motion' ||
              visualStyle === 'ghibli' ||
              visualStyle === 'cinematic-epic'
                ? 'rays'
                : sIdx === 0
                  ? 'rays'
                  : 'orbs',
            motion: sIdx % 2 === 0 ? 'ken-burns' : 'pan-right',
          });
        });

        const firstPhoto = scenes.find((s) => s.bgImage)?.bgImage || '';
        const totalDuration = scenes.reduce((sum, s) => sum + s.durationSec, 0);
        return {
          id: makeSafeId('proj'),
          ownerId,
          title: v.title.slice(0, 140),
          description: `${v.hook} — ${v.description}`.slice(0, 1400),
          aspectRatio,
          resolution: '1080p',
          fps: 30,
          status: 'draft',
          soundtrackPreset:
            visualStyle === 'cinematic-epic' ? 'cinematic-drone' : 'ambient-pad',
          colorFilter:
            visualStyle === 'seedance-motion' ||
            visualStyle === 'ghibli' ||
            visualStyle === 'cinematic-epic'
              ? 'warm-cinema'
              : 'natural',
          visualStyle,
          language,
          thumbnailImage: firstPhoto,
          copyrightSafe: true,
          durationSec: Math.max(4, totalDuration),
          scenes,
          tags: (v.tags || []).slice(0, 12),
        };
      });

      await onSaveProjectsBatch(generatedProjects);
      setSummary(
        `${generatedProjects.length} proyek video bergaya ${activeStyleMeta.label} berhasil dibuat dengan adegan sesuai topik. ${result.batchSummary}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat batch video.');
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-10">
      {/* Split Hero Anchor */}
      <section className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
          <h1
            className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            {t.heroTitle}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            {t.heroSubtitle}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Film className="w-4 h-4" />
              {t.openEditor}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai-studio')}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              Studio AI &amp; Storyboard
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>Ekspor hingga 4K</span>
            <span aria-hidden="true">·</span>
            <span>Tanpa tanda air</span>
            <span aria-hidden="true">·</span>
            <span>Audio bebas hak cipta</span>
            <span aria-hidden="true">·</span>
            <span>7 bahasa Nusantara</span>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[260px]">
          <img
            src={STUDIO_MEDIA[0].url}
            alt="Jakarta senja dalam kualitas sinematik 4K"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
          <div className="absolute bottom-5 left-5 right-5 text-white space-y-1">
            <p className="text-xs font-medium text-amber-300">Proyek Unggulan</p>
            <p className="text-lg font-semibold leading-snug">
              Dokumenter Singkat: Pesona Nusantara 4K
            </p>
            <p className="text-xs text-slate-300">4 adegan · Transisi halus · 1080p–4K</p>
          </div>
        </div>
      </section>

      {/* Studio Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {[
          { label: 'Proyek Aktif', value: String(projects.length), note: 'Tersimpan lokal & cloud' },
          { label: 'Resolusi Ekspor', value: '4K', note: '720p, 1080p, 2K, 2160p' },
          { label: 'Bahasa Didukung', value: '7', note: 'Indonesia, Jawa, Sunda, Minang, Bali, Bugis, EN' },
          { label: 'Biaya Fitur', value: 'Gratis', note: 'Tanpa tanda air atau batas proyek' },
        ].map((item) => (
          <div key={item.label} className="py-5 px-4 lg:px-6 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {item.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.note}</p>
          </div>
        ))}
      </section>

      {/* Batch Video Generator (Puluhan Video Sekali Klik) */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {t.batchTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t.batchSubtitle}</p>
          </div>
          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
            Hingga 20 video / klik
          </span>
        </div>

        <form onSubmit={handleBatchGenerate} className="space-y-5">
          {/* Panel Pilihan Gaya Visual AI */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Pilih Gaya Visual AI
                </span>
              </div>
              {extraStyles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllStyles((prev) => !prev)}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {showAllStyles ? 'Tampilkan 6 gaya utama' : `Lihat ${extraStyles.length} gaya lainnya`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {visibleStyles.map((st) => {
                const selected = visualStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setVisualStyle(st.id)}
                    aria-pressed={selected}
                    className={`group text-left rounded-lg border overflow-hidden transition-colors flex flex-col ${
                      selected
                        ? 'border-indigo-600 ring-2 ring-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/35'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className={`h-10 w-full bg-gradient-to-br ${st.accentGradient} relative`}>
                      {selected && (
                        <span className="w-5 h-5 rounded-md bg-white text-indigo-600 flex items-center justify-center shadow-sm absolute top-2 right-2">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 space-y-1 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                        {st.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                        {st.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {visualStyle === 'seedance-motion' && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Mode gratis ini menerapkan koreografi gerak kamera halus, transisi cahaya cair, dan sapuan cahaya sinematik langsung di kanvas browser beserta <em>prompt</em> video bergaya Seedance siap salin per adegan (bukan koneksi langsung ke server cloud video berbayar Seedance milik ByteDance).
              </p>
            )}
          </div>

          <div className="grid md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Niche, Sejarah, atau Judul Kisah
              </label>
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Contoh: Kisah Ashabul Kahfi atau Sejarah Nusantara"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Jumlah Video
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
              >
                {[3, 5, 10, 15, 20].map((num) => (
                  <option key={num} value={num}>
                    {num} video
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Rasio Layar
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="16:9">16:9 YouTube</option>
                <option value="9:16">9:16 Shorts / TikTok</option>
                <option value="1:1">1:1 Feed</option>
                <option value="4:5">4:5 Portrait</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={loading || !niche.trim()}
                className="w-full px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                {loading ? loadingStep || 'Membuat Batch...' : t.batchAction}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <label htmlFor="batch-style" className="shrink-0">
                Gaya narasi:
              </label>
              <input
                id="batch-style"
                type="text"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="flex-1 max-w-sm px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Contoh cepat:</span>
              {QUICK_STORY_TOPICS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setNiche(preset)}
                  className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-800 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </form>

        {error && (
          <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 text-sm text-amber-900 dark:text-amber-200 space-y-3">
            <p>{error}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('editor')}
                className="px-3.5 py-1.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white inline-flex items-center gap-1.5"
              >
                <Film className="w-3.5 h-3.5" />
                Buat Video di Editor Sekarang
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('intro-templates-section');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="px-3.5 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs font-medium"
              >
                Pilih Template Intro 4K
              </button>
            </div>
          </div>
        )}
        {summary && (
          <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-200">
            {summary}
          </div>
        )}
      </section>

      {/* 4K Cinematic Intro Templates */}
      <div id="intro-templates-section">
      <IntroTemplatesSection
        ownerId={ownerId}
        language={language}
        onUseTemplate={(proj) => {
          void onSaveProject(proj);
          onOpenProject(proj);
        }}
        onSaveTemplateOnly={onSaveProject}
      />
      </div>

      {/* Saved Projects Library */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            {t.projectsTitle}
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('render-queue')}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4" />
              Ekspor Batch 4K
            </button>
            <button
              type="button"
              onClick={() => {
                const blank: StudioProject = {
                  id: makeSafeId('proj'),
                  ownerId,
                  title: 'Proyek Video Baru',
                  description: 'Proyek animasi baru siap disesuaikan di editor.',
                  aspectRatio: '16:9',
                  resolution: '1080p',
                  fps: 30,
                  status: 'draft',
                  soundtrackPreset: 'ambient-pad',
                  colorFilter: 'natural',
                  language,
                  thumbnailImage: STUDIO_MEDIA[2].url,
                  copyrightSafe: true,
                  durationSec: 8,
                  scenes: [
                    createDefaultScene({
                      headline: 'Pembuka Menarik',
                      subtitle: 'Tarik perhatian penonton dalam 3 detik pertama.',
                      bgImage: STUDIO_MEDIA[2].url,
                      accentColor: '#6366f1',
                    }),
                    createDefaultScene({
                      headline: 'Poin Utama Video',
                      subtitle: 'Sampaikan inti cerita dengan animasi halus.',
                      bgImage: STUDIO_MEDIA[1].url,
                      accentColor: '#10b981',
                      transition: 'slide-left',
                    }),
                  ],
                  tags: ['celeng konten', 'video baru'],
                };
                onOpenProject(blank);
              }}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t.newProject}
            </button>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Belum ada proyek tersimpan. Buat proyek baru atau jalankan Batch Generator di atas.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('editor')}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-500"
            >
              {t.openEditor}
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => (
              <div
                key={proj.id}
                className="group border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl overflow-hidden flex flex-col"
              >
                <div
                  className="aspect-video relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${proj.scenes[0]?.bgColorA || '#0f172a'}, ${proj.scenes[0]?.bgColorB || '#1e293b'})`,
                  }}
                >
                  {proj.thumbnailImage && (
                    <img
                      src={proj.thumbnailImage}
                      alt={proj.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white tabular-nums">
                    <span>{proj.aspectRatio} · {proj.resolution}</span>
                    <span>{proj.durationSec}d</span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="space-y-1 flex-1">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                      {proj.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {proj.description}
                    </p>
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                    <span>{proj.scenes.length} adegan</span>
                    {proj.visualStyle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{getVisualStyleMeta(proj.visualStyle).label}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{proj.status}</span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj)}
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-white transition-colors"
                    >
                      Buka di Editor
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteProject(proj.id)}
                      aria-label={`Hapus ${proj.title}`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
