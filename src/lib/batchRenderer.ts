import { ExportResolution, StudioProject } from '../types/studio';
import { getResolutionDimensions, renderSceneFrame } from './canvasRenderer';
import { RoyaltyFreeAudioEngine } from './audioEngine';

export interface RenderQueueJob {
  id: string;
  projectId: string;
  title: string;
  aspectRatio: StudioProject['aspectRatio'];
  resolution: ExportResolution;
  fps: number;
  width: number;
  height: number;
  durationSec: number;
  status: 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';
  progress: number; // 0..100
  error?: string;
  blobUrl?: string;
  fileName?: string;
  sizeBytes?: number;
  renderTimeSec?: number;
  mimeExt?: string;
  projectSnapshot: StudioProject;
}

export function createRenderJob(
  project: StudioProject,
  resolution: ExportResolution,
  fps: number
): RenderQueueJob {
  const dims = getResolutionDimensions(project.aspectRatio, resolution);
  const durationSec = Math.max(
    1,
    project.scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
  );
  return {
    id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId: project.id,
    title: project.title,
    aspectRatio: project.aspectRatio,
    resolution,
    fps,
    width: dims.width,
    height: dims.height,
    durationSec,
    status: 'queued',
    progress: 0,
    projectSnapshot: project,
  };
}

function getSceneAtTime(project: StudioProject, sec: number) {
  let acc = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const s = project.scenes[i];
    const effDur = Math.max(1, s.durationSec / (s.speed || 1));
    if (sec <= acc + effDur || i === project.scenes.length - 1) {
      const localProgress = Math.max(0, Math.min(1, (sec - acc) / effDur));
      return {
        scene: s,
        index: i,
        progress: localProgress,
        prevScene: i > 0 ? project.scenes[i - 1] : undefined,
      };
    }
    acc += effDur;
  }
  return { scene: project.scenes[0], index: 0, progress: 0, prevScene: undefined };
}

function pickSupportedMimeType(): string {
  const preferred = [
    'video/mp4;codecs=avc1',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  return preferred.find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';
}

export async function renderProjectToVideoBlob(
  job: RenderQueueJob,
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<{
  blobUrl: string;
  fileName: string;
  sizeBytes: number;
  renderTimeSec: number;
  mimeExt: string;
}> {
  const startedAt = performance.now();
  const { projectSnapshot: project, width, height, durationSec, resolution, fps } = job;

  if (!project.scenes || project.scenes.length === 0) {
    throw new Error('Proyek tidak memiliki adegan untuk dirender.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kanvas render 4K tidak tersedia di browser ini.');
  }

  // Dedicated image cache per concurrent render job
  const imageCache = new Map<string, HTMLImageElement>();
  await Promise.all(
    project.scenes.map(
      (sc) =>
        new Promise<void>((resolve) => {
          if (!sc.bgImage) return resolve();
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            imageCache.set(sc.bgImage, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = sc.bgImage;
        })
    )
  );

  if (signal.aborted) {
    throw new Error('Render dibatalkan.');
  }

  const stream = canvas.captureStream(fps);
  // Dedicated audio engine per job so simultaneous exports never interfere
  const localAudio = new RoyaltyFreeAudioEngine();
  if (project.soundtrackPreset !== 'none') {
    try {
      localAudio.start(project.soundtrackPreset, 0.2);
      const track = localAudio.getStreamTrack();
      if (track) stream.addTrack(track);
    } catch {
      // Proceed silently with video-only track if audio context is blocked
    }
  }

  const mimeType = pickSupportedMimeType();
  const bitrate =
    resolution === '2160p'
      ? 16_000_000
      : resolution === '1440p'
        ? 10_000_000
        : resolution === '1080p'
          ? 6_000_000
          : 3_500_000;

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(250);
  const renderStart = performance.now();

  try {
    await new Promise<void>((resolve, reject) => {
      const step = (now: number) => {
        if (signal.aborted) {
          reject(new Error('Render dibatalkan.'));
          return;
        }
        const elapsed = (now - renderStart) / 1000;
        const pct = Math.min(99, Math.round((elapsed / durationSec) * 100));
        onProgress(pct);

        const current = getSceneAtTime(project, Math.min(elapsed, durationSec));
        renderSceneFrame({
          ctx,
          width,
          height,
          scene: current.scene,
          progress: current.progress,
          globalTimeSec: elapsed,
          colorFilter: project.colorFilter,
          imageCache,
          prevScene: current.prevScene,
          prevProgress: 1,
        });

        if (elapsed >= durationSec) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  } catch (err) {
    recorder.stop();
    localAudio.stop();
    await stopped;
    throw err;
  }

  recorder.stop();
  localAudio.stop();
  const blob = await stopped;
  onProgress(100);

  const mimeExt = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const safeSlug = project.title.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'video';
  const fileName = `${safeSlug}-${resolution}-no-watermark.${mimeExt}`;
  const blobUrl = URL.createObjectURL(blob);
  const renderTimeSec = Number(((performance.now() - startedAt) / 1000).toFixed(1));

  return {
    blobUrl,
    fileName,
    sizeBytes: blob.size,
    renderTimeSec,
    mimeExt,
  };
}
