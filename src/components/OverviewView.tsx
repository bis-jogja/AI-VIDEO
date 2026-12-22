import React, { useState } from 'react';
import {
  ArrowRight,
  Film,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ActiveWorkspace,
  AspectRatio,
  LanguageCode,
  STUDIO_MEDIA,
  StudioProject,
} from '../types/studio';
import { generateBatchVideos } from '../lib/api';
import { createDefaultScene } from '../lib/defaultData';
import { TranslationStrings } from '../lib/i18n';
import { makeSafeId } from '../lib/firebase';
import { IntroTemplatesSection } from './IntroTemplatesSection';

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
  const [niche, setNiche] = useState('Tips Produktivitas & Teknologi Kreatif');
  const [count, setCount] = useState(10);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [style, setStyle] = useState('ringkas dan visual dinamis');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState('');

  const handleBatchGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!niche.trim()) return;
    setLoading(true);
    setError('');
    setSummary('');
    try {
      const result = await generateBatchVideos({
        niche: niche.trim(),
        language,
        count,
        aspectRatio,
        style,
      });

      const generatedProjects: StudioProject[] = result.videos.map((v, idx) => {
        const media = STUDIO_MEDIA[Math.abs(v.mediaIndex ?? idx) % STUDIO_MEDIA.length];
        const scenes = v.scenes.slice(0, 6).map((sc, sIdx) => {
          const scMedia = STUDIO_MEDIA[(idx + sIdx) % STUDIO_MEDIA.length];
          return createDefaultScene({
            id: makeSafeId('scn'),
            headline: sc.headline.slice(0, 120),
            subtitle: sc.subtitle.slice(0, 220),
            durationSec: Math.max(2, Math.min(12, sc.durationSec || 4)),
            bgImage: scMedia.url,
            accentColor: scMedia.accent,
            textAnimation: sIdx === 0 ? 'zoom-pop' : 'slide-up',
            transition: sIdx % 2 === 0 ? 'fade' : 'slide-left',
            effect: sIdx === 0 ? 'rays' : 'orbs',
            motion: sIdx % 2 === 0 ? 'ken-burns' : 'pan-right',
          });
        });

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
          soundtrackPreset: 'lofi-calm',
          colorFilter: 'warm-cinema',
          language,
          thumbnailImage: media.url,
          copyrightSafe: true,
          durationSec: Math.max(3, totalDuration),
          scenes,
          tags: (v.tags || []).slice(0, 12),
        };
      });

      await onSaveProjectsBatch(generatedProjects);
      setSummary(
        `${generatedProjects.length} proyek video berhasil dibuat dan disimpan. ${result.batchSummary}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat batch video.');
    } finally {
      setLoading(false);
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

        <form onSubmit={handleBatchGenerate} className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Niche atau Topik Utama
            </label>
            <input
              type="text"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Contoh: Kuliner Daerah Indonesia atau Fakta Sejarah"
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
              {[5, 10, 15, 20].map((num) => (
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
              <option value="9:16">9:16 Shorts / TikTok</option>
              <option value="16:9">16:9 YouTube</option>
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
              {loading ? 'Membuat Batch...' : t.batchAction}
            </button>
          </div>

          <div className="md:col-span-12 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <label htmlFor="batch-style" className="shrink-0">
              Gaya narasi:
            </label>
            <input
              id="batch-style"
              type="text"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="flex-1 max-w-md px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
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
                <div className="aspect-video relative bg-slate-900 overflow-hidden">
                  <img
                    src={proj.thumbnailImage || STUDIO_MEDIA[0].url}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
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

                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span>{proj.scenes.length} adegan</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.copyrightSafe ? 'Aman hak cipta' : 'Periksa audio'}</span>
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
