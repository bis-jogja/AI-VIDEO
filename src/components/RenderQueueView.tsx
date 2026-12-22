import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ExportResolution, STUDIO_MEDIA, StudioProject } from '../types/studio';
import { RenderQueueJob } from '../lib/batchRenderer';

interface RenderQueueViewProps {
  projects: StudioProject[];
  jobs: RenderQueueJob[];
  isProcessing: boolean;
  concurrency: number;
  onChangeConcurrency: (val: number) => void;
  onEnqueueProjects: (selected: StudioProject[], resolution: ExportResolution, fps: number) => void;
  onStartQueue: () => void;
  onCancelAll: () => void;
  onRetryJob: (jobId: string) => void;
  onRemoveJob: (jobId: string) => void;
  onClearCompleted: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const RenderQueueView: React.FC<RenderQueueViewProps> = ({
  projects,
  jobs,
  isProcessing,
  concurrency,
  onChangeConcurrency,
  onEnqueueProjects,
  onStartQueue,
  onCancelAll,
  onRetryJob,
  onRemoveJob,
  onClearCompleted,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    projects.slice(0, 3).map((p) => p.id)
  );
  const [resolution, setResolution] = useState<ExportResolution>('2160p');
  const [fps, setFps] = useState<number>(30);
  const [autoDownload, setAutoDownload] = useState<boolean>(true);

  const toggleProject = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    if (selectedIds.length === projects.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(projects.map((p) => p.id));
    }
  };

  const handleAddSelected = () => {
    const picked = projects.filter((p) => selectedIds.includes(p.id));
    if (picked.length === 0) return;
    onEnqueueProjects(picked, resolution, fps);
  };

  const handleDownloadJob = (job: RenderQueueJob) => {
    if (!job.blobUrl || !job.fileName) return;
    const link = document.createElement('a');
    link.href = job.blobUrl;
    link.download = job.fileName;
    link.click();
  };

  const handleDownloadAllCompleted = () => {
    const completed = jobs.filter((j) => j.status === 'completed' && j.blobUrl);
    completed.forEach((job, idx) => {
      window.setTimeout(() => handleDownloadJob(job), idx * 450);
    });
  };

  const stats = useMemo(() => {
    const rendering = jobs.filter((j) => j.status === 'rendering').length;
    const queued = jobs.filter((j) => j.status === 'queued').length;
    const completed = jobs.filter((j) => j.status === 'completed').length;
    const totalBytes = jobs.reduce((sum, j) => sum + (j.sizeBytes || 0), 0);
    return { rendering, queued, completed, totalBytes };
  }, [jobs]);

  const autoDownloadedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!autoDownload) return;
    jobs.forEach((job) => {
      if (job.status === 'completed' && job.blobUrl && !autoDownloadedIdsRef.current.has(job.id)) {
        autoDownloadedIdsRef.current.add(job.id);
        handleDownloadJob(job);
      }
    });
  }, [jobs, autoDownload]);

  const handleStartWithAutoInfo = () => {
    onStartQueue();
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Antrean Render Batch 4K
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pilih beberapa proyek sekaligus untuk dirender bersamaan dalam resolusi hingga 4K (3840×2160) tanpa tanda air.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {stats.completed > 0 && (
            <button
              type="button"
              onClick={handleDownloadAllCompleted}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Semua ({stats.completed})
            </button>
          )}
          {isProcessing ? (
            <button
              type="button"
              onClick={onCancelAll}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              Hentikan Render
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartWithAutoInfo}
              disabled={stats.queued === 0}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Mulai Render ({stats.queued})
            </button>
          )}
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {[
          { label: 'Menunggu Antrean', value: String(stats.queued) },
          { label: 'Aktif Bersamaan', value: `${stats.rendering} / ${concurrency}` },
          { label: 'Selesai Dirender', value: String(stats.completed) },
          { label: 'Total Ukuran File', value: formatBytes(stats.totalBytes) },
        ].map((m) => (
          <div key={m.label} className="p-5 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">{m.label}</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Project Selector & Global 4K Preset */}
        <section className="lg:col-span-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pilih Proyek ({selectedIds.length}/{projects.length})
            </h2>
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {selectedIds.length === projects.length ? 'Batalkan Semua' : 'Pilih Semua'}
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada proyek tersimpan untuk diekspor.
              </p>
            ) : (
              projects.map((proj) => {
                const checked = selectedIds.includes(proj.id);
                return (
                  <label
                    key={proj.id}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProject(proj.id)}
                      className="accent-indigo-600 w-4 h-4 rounded shrink-0"
                    />
                    <img
                      src={proj.thumbnailImage || STUDIO_MEDIA[0].url}
                      alt={proj.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-8 rounded-md object-cover shrink-0 bg-slate-900"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {proj.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {proj.aspectRatio} · {proj.scenes.length} adegan · {proj.durationSec}d
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Resolusi
              </label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as ExportResolution)}
                className="w-full px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              >
                <option value="2160p">4K (2160p)</option>
                <option value="1440p">2K (1440p)</option>
                <option value="1080p">FHD (1080p)</option>
                <option value="720p">HD (720p)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Frame Rate
              </label>
              <select
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="w-full px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Paralel
              </label>
              <select
                value={concurrency}
                onChange={(e) => onChangeConcurrency(Number(e.target.value))}
                className="w-full px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
              >
                <option value={1}>1 video</option>
                <option value={2}>2 video</option>
                <option value={3}>3 video</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={autoDownload}
              onChange={(e) => setAutoDownload(e.target.checked)}
              className="accent-indigo-600"
            />
            Unduh otomatis begitu tiap video selesai (tanpa tanda air).
          </label>

          <button
            type="button"
            onClick={handleAddSelected}
            disabled={selectedIds.length === 0}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Tambahkan {selectedIds.length} Proyek ke Antrean
          </button>
        </section>

        {/* Right: Active Concurrent Queue List */}
        <section className="lg:col-span-7 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daftar Antrean Ekspor ({jobs.length})
            </h2>
            {stats.completed > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Bersihkan Selesai
              </button>
            )}
          </div>

          {jobs.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-sm text-slate-500 dark:text-slate-400">
              <p>Antrean masih kosong.</p>
              <p className="text-xs">
                Pilih satu atau lebih proyek di sebelah kiri, atur resolusi 4K dan jumlah render paralel, lalu klik Tambahkan ke Antrean.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {jobs.map((job) => (
                <div key={job.id} className="py-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {job.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {job.width}×{job.height} ({job.resolution}) · {job.fps}fps · {job.durationSec.toFixed(1)}d
                        {job.sizeBytes ? ` · ${formatBytes(job.sizeBytes)}` : ''}
                        {job.renderTimeSec ? ` · ${job.renderTimeSec}s render` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {job.status === 'rendering' && (
                        <span className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {job.progress}%
                        </span>
                      )}
                      {job.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleDownloadJob(job)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh
                        </button>
                      )}
                      {(job.status === 'failed' || job.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => onRetryJob(job.id)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                          title="Coba ulang"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {job.status !== 'rendering' && (
                        <button
                          type="button"
                          onClick={() => onRemoveJob(job.id)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          title="Hapus dari antrean"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Track */}
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        job.status === 'completed'
                          ? 'bg-emerald-500'
                          : job.status === 'failed' || job.status === 'cancelled'
                            ? 'bg-red-500'
                            : 'bg-indigo-600'
                      }`}
                      style={{ width: `${job.progress}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {job.status === 'completed' && (
                      <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Selesai tanpa tanda air ({job.mimeExt?.toUpperCase()})
                      </span>
                    )}
                    {job.status === 'queued' && <span>Menunggu slot render paralel</span>}
                    {job.status === 'rendering' && <span>Sedang merender frame &amp; audio bebas royalti...</span>}
                    {(job.status === 'failed' || job.status === 'cancelled') && (
                      <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                        <XCircle className="w-3 h-3" />
                        {job.error || 'Dibatalkan'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
