import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mic,
  Palette,
  Sparkles,
  UserRound,
  Wand2,
} from 'lucide-react';
import {
  AspectRatio,
  CharacterPresetId,
  LanguageCode,
  MotionPreset,
  ParticleEffect,
  STUDIO_MEDIA,
  StudioProject,
  TextAnimation,
  TransitionType,
  TranslationBundleItem,
  VisualStyle,
  VoicePreset,
} from '../types/studio';
import {
  GeneratedStoryboard,
  fetchSceneVisualImage,
  generateStoryboard,
  generateVoiceOverAi,
  translateContentBundle,
} from '../lib/api';
import { VISUAL_STYLES, VOICE_PRESETS, getVoicePresetMeta } from '../lib/visualStyles';
import { CHARACTER_PRESETS } from '../lib/characterPresets';
import { LANGUAGE_OPTIONS } from '../lib/i18n';
import { createDefaultScene } from '../lib/defaultData';
import { makeSafeId } from '../lib/firebase';
import { AudioCleanerPanel } from './AudioCleanerPanel';
import { AutoSubtitlePanel } from './AutoSubtitlePanel';
import { Particle3DStudioPanel } from './Particle3DStudioPanel';
import { Character3DPreview } from './Character3DPreview';

function measureAudioDurationSec(dataUrl: string, fallbackSec = 4): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const timer = window.setTimeout(() => {
      audio.src = '';
      resolve(fallbackSec);
    }, 4500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fallbackSec;
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      resolve(fallbackSec);
    };
    audio.src = dataUrl;
  });
}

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

  // Storyboard / 1-click creator state
  const [topic, setTopic] = useState('Kisah Ashabul Kahfi: Pemuda Beriman di Dalam Gua');
  const [sceneCount, setSceneCount] = useState(5);
  const [tone, setTone] = useState('hangat, sinematik, dan menyentuh hati');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('ghibli');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>('Kore');
  const [realisticCharacterEnabled, setRealisticCharacterEnabled] = useState(true);
  const [characterPreset, setCharacterPreset] = useState<CharacterPresetId>('pemuda-kahfi');
  const [sbLoading, setSbLoading] = useState(false);
  const [oneClickRunning, setOneClickRunning] = useState(false);
  const [oneClickStatus, setOneClickStatus] = useState('');
  const [oneClickWarning, setOneClickWarning] = useState('');
  const [sbError, setSbError] = useState('');
  const [storyboard, setStoryboard] = useState<GeneratedStoryboard | null>(null);
  const [previewImages, setPreviewImages] = useState<Record<number, string>>({});
  const [previewAudios, setPreviewAudios] = useState<Record<number, string>>({});
  const [copiedPromptIdx, setCopiedPromptIdx] = useState<number | null>(null);
  const [copiedAllPrompts, setCopiedAllPrompts] = useState(false);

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

  const handleGenerateStoryboard = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!topic.trim()) return;
    setSbLoading(true);
    setSbError('');
    setOneClickWarning('');
    setPreviewImages({});
    setPreviewAudios({});
    try {
      const res = await generateStoryboard({
        topic: topic.trim(),
        language,
        sceneCount,
        tone,
        aspectRatio,
        visualStyle,
        realisticCharacterEnabled,
        characterPreset,
      });
      setStoryboard(res);
    } catch (err) {
      setSbError(err instanceof Error ? err.message : 'Gagal membuat storyboard.');
    } finally {
      setSbLoading(false);
    }
  };

  const buildAndEnrichProject = async (sb: GeneratedStoryboard): Promise<{ project: StudioProject; warnings: string[] }> => {
    const warnings: string[] = [];
    const total = sb.scenes.length;
    const voiceMeta = getVoicePresetMeta(voicePreset);
    const enrichedScenes = new Array<ReturnType<typeof createDefaultScene>>(total);
    const imgMap: Record<number, string> = {};
    const audioMap: Record<number, string> = {};

    const usedUrls: string[] = [];
    const preferHuman =
      realisticCharacterEnabled ||
      visualStyle === 'seedance-motion' ||
      visualStyle === 'realistic' ||
      visualStyle === 'cinematic-epic';
    const motionCycle = ['ken-burns', 'pan-right', 'pulse', 'pan-left'] as const;
    const seedanceTransitions = ['blur-dissolve', 'light-leak', 'wipe-circle', 'zoom'] as const;

    // Fetch unique topic images sequentially to prevent duplicate photos across scenes, while generating TTS in parallel
    const processScene = async (idx: number) => {
      const s = sb.scenes[idx];
      setOneClickStatus(`Mencari visual unik & membuat suara adegan ${idx + 1}/${total}...`);

      const [imgOutcome, voOutcome] = await Promise.allSettled([
        s.visualSearchQuery
          ? fetchSceneVisualImage(s.visualSearchQuery, { excludeUrls: [...usedUrls], preferHuman })
          : Promise.resolve({ imageUrl: null, originalUrl: undefined }),
        voicePreset !== 'none'
          ? generateVoiceOverAi({
              text: (s.narration || s.subtitle || s.headline).slice(0, 600),
              voice: voicePreset,
              style: voiceMeta.stylePrompt,
              language,
            })
          : Promise.resolve(null),
      ]);

      let matchedUrl = '';
      if (imgOutcome.status === 'fulfilled' && imgOutcome.value?.imageUrl) {
        matchedUrl = imgOutcome.value.imageUrl;
        imgMap[idx] = matchedUrl;
        usedUrls.push(matchedUrl);
        if (imgOutcome.value.originalUrl) usedUrls.push(imgOutcome.value.originalUrl);
      }

      let voiceOverUrl = '';
      let durationSec = Math.max(4, Math.min(20, s.durationSec || 6));
      if (voOutcome.status === 'fulfilled' && voOutcome.value?.audioDataUrl) {
        voiceOverUrl = voOutcome.value.audioDataUrl;
        audioMap[idx] = voiceOverUrl;
        const measured = await measureAudioDurationSec(voiceOverUrl, durationSec);
        durationSec = Math.max(durationSec, Math.min(25, Math.ceil(measured + 0.6)));
      } else if (voOutcome.status === 'rejected' && voicePreset !== 'none') {
        const msg = voOutcome.reason instanceof Error ? voOutcome.reason.message : 'gagal';
        if (!warnings.some((w) => w.includes('Voice-over'))) {
          warnings.push(`Voice-over sebagian dilewati (${msg}). Anda bisa membuat ulang per adegan di tab Audio Editor.`);
        }
      }

      const usePhoto = Boolean(matchedUrl);
      const zoomIn = idx % 2 === 0;
      enrichedScenes[idx] = createDefaultScene({
        id: makeSafeId('scn'),
        headline: s.headline.slice(0, 120),
        subtitle: s.subtitle.slice(0, 240),
        narration: (s.narration || s.subtitle).slice(0, 700),
        voiceOverUrl: voiceOverUrl || undefined,
        voicePreset,
        visualStyle,
        visualBackdrop: s.visualBackdrop || 'nature-forest',
        visualPrompt: s.visualPrompt || '',
        visualSearchQuery: s.visualSearchQuery || '',
        bgType: usePhoto ? 'image' : 'gradient',
        bgImage: matchedUrl,
        bgColorA: s.bgColorA || '#10243d',
        bgColorB: s.bgColorB || '#264653',
        accentColor: s.accentColor || '#f59e0b',
        durationSec,
        keyframeScaleStart: zoomIn ? 1.0 : 1.16,
        keyframeScaleEnd: zoomIn ? 1.18 : 1.02,
        textAnimation: s.textAnimation,
        transition:
          visualStyle === 'seedance-motion'
            ? seedanceTransitions[idx % seedanceTransitions.length]
            : s.transition,
        effect: s.effect,
        motion:
          visualStyle === 'seedance-motion'
            ? motionCycle[idx % motionCycle.length]
            : s.motion,
        stickerLabel: (s.stickerLabel || '').slice(0, 24),
      });
    };

    for (let i = 0; i < total; i++) {
      await processScene(i);
    }

    setPreviewImages((prev) => ({ ...prev, ...imgMap }));
    setPreviewAudios((prev) => ({ ...prev, ...audioMap }));

    const firstPhoto = enrichedScenes.find((sc) => sc.bgImage)?.bgImage || '';
    const project: StudioProject = {
      id: makeSafeId('proj'),
      ownerId,
      title: sb.title.slice(0, 140),
      description: sb.description.slice(0, 1400),
      aspectRatio,
      resolution: '1080p',
      fps: 30,
      status: 'ready',
      soundtrackPreset: 'ambient-pad',
      colorFilter: visualStyle === 'realistic' ? 'natural' : visualStyle === 'ghibli' ? 'warm-cinema' : 'natural',
      visualStyle,
      voicePreset,
      voiceVolume: 1,
      language,
      thumbnailImage: firstPhoto,
      copyrightSafe: true,
      durationSec: Math.round(enrichedScenes.reduce((sum, s) => sum + s.durationSec, 0)),
      scenes: enrichedScenes,
      tags: (sb.tags || []).slice(0, 15),
    };

    return { project, warnings };
  };

  const handleOneClickCreateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || oneClickRunning) return;
    setOneClickRunning(true);
    setSbError('');
    setOneClickWarning('');
    setOneClickStatus('Menyusun naskah & alur visual sesuai topik...');
    try {
      const sb = await generateStoryboard({
        topic: topic.trim(),
        language,
        sceneCount,
        tone,
        aspectRatio,
        visualStyle,
        realisticCharacterEnabled,
        characterPreset,
      });
      setStoryboard(sb);

      const { project, warnings } = await buildAndEnrichProject(sb);
      if (warnings.length > 0) setOneClickWarning(warnings.join(' '));
      setOneClickStatus('Video siap! Membuka Editor Video...');
      onSendProjectToEditor(project);
    } catch (err) {
      setSbError(err instanceof Error ? err.message : 'Gagal membuat video otomatis.');
    } finally {
      setOneClickRunning(false);
      setOneClickStatus('');
    }
  };

  const handleSendStoryboardToEditor = async () => {
    if (!storyboard || oneClickRunning) return;
    setOneClickRunning(true);
    setSbError('');
    setOneClickWarning('');
    try {
      const { project, warnings } = await buildAndEnrichProject(storyboard);
      if (warnings.length > 0) setOneClickWarning(warnings.join(' '));
      onSendProjectToEditor(project);
    } catch (err) {
      setSbError(err instanceof Error ? err.message : 'Gagal menyiapkan visual & voice-over.');
    } finally {
      setOneClickRunning(false);
      setOneClickStatus('');
    }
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
            onSubmit={handleOneClickCreateVideo}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Pembuat Video AI 1 Klik
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Otomatis menyusun naskah, mencari visual sesuai topik, memilih gaya animasi, dan mengisi suara Voice-Over AI dalam 1 kali klik.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Cerita / Topik Video
              </label>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Kisah Ashabul Kahfi, Sejarah Majapahit, Tutorial Kopi Susu..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Palette className="w-3.5 h-3.5 text-indigo-500" />
                Gaya Animasi &amp; Visual
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {VISUAL_STYLES.map((st) => {
                  const selected = visualStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setVisualStyle(st.id)}
                      className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-3 h-3 rounded-full bg-gradient-to-br ${st.accentGradient} shrink-0`} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {st.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {st.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  <UserRound className="w-3.5 h-3.5 text-indigo-500" />
                  Preset Karakter Manusia 3D
                </label>
                <button
                  type="button"
                  role="switch"
                  aria-checked={realisticCharacterEnabled}
                  onClick={() => setRealisticCharacterEnabled((prev) => !prev)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    realisticCharacterEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span className="sr-only">Aktifkan Preset Karakter Manusia 3D</span>
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      realisticCharacterEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
              {realisticCharacterEnabled && (
                <div className="space-y-2 pt-1">
                  <select
                    value={characterPreset}
                    onChange={(e) => setCharacterPreset(e.target.value as CharacterPresetId)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {CHARACTER_PRESETS.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                  <Character3DPreview presetId={characterPreset} compact />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Mic className="w-3.5 h-3.5 text-indigo-500" />
                Suara Voice-Over AI
              </label>
              <select
                value={voicePreset}
                onChange={(e) => setVoicePreset(e.target.value as VoicePreset)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {VOICE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.desc}
                  </option>
                ))}
              </select>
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

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={oneClickRunning || sbLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {oneClickRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {oneClickRunning ? oneClickStatus || 'Membuat Video...' : 'Buat Video Lengkap (1 Klik)'}
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateStoryboard()}
                disabled={oneClickRunning || sbLoading}
                className="w-full py-2 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-800 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                {sbLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                {sbLoading ? 'Menyusun Storyboard...' : 'Tinjau Storyboard Saja'}
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Gratis penuh: visual memakai foto domain publik yang cocok dengan topik (Wikimedia Commons) + latar ilustrasi bergaya animasi pilihan Anda, dan suara memakai AI Voice-Over TTS.
            </p>

            {oneClickWarning && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200">
                {oneClickWarning}
              </div>
            )}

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
              <div className="py-16 text-center space-y-2.5">
                <Sparkles className="w-7 h-7 text-indigo-500 mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Siap Membuat Video Bersuara dalam 1 Klik
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Tulis cerita atau topik, pilih gaya animasi (seperti Ghibli Studio, Realistis, Kartun 3D, atau Anime), pilih suara narator AI, lalu klik <strong>Buat Video Lengkap (1 Klik)</strong>.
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
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const formatted = storyboard.scenes
                          .map((sc, idx) => {
                            const txt = (sc.visualPrompt || '').trim() || `${sc.headline}. ${sc.narration || sc.subtitle}`;
                            return `Adegan ${idx + 1} (${sc.durationSec}d): ${txt}`;
                          })
                          .join('\n\n');
                        void navigator.clipboard.writeText(formatted);
                        setCopiedAllPrompts(true);
                        window.setTimeout(() => setCopiedAllPrompts(false), 2000);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedAllPrompts ? 'Semua Prompt Disalin!' : 'Salin Semua Prompt (Dreamina / Seedance)'}
                    </button>
                    <button
                      type="button"
                      disabled={oneClickRunning}
                      onClick={() => void handleSendStoryboardToEditor()}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {oneClickRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                      {oneClickRunning ? oneClickStatus || 'Menyiapkan...' : 'Lengkapi Visual & Suara ke Editor'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gratis: salin semua prompt ke Dreamina/Seedance lalu unggah klip MP4/WebM hasilnya di Editor Video, atau langsung render dengan latar ilustrasi Anime/Ghibli halus bawaan.
                </p>

                <div className="space-y-3">
                  {storyboard.scenes.map((sc, idx) => {
                    const matchedImg = previewImages[idx];
                    const audioUrl = previewAudios[idx];
                    return (
                      <div
                        key={idx}
                        className="flex gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <div className="w-20 shrink-0 space-y-1">
                          {matchedImg ? (
                            <img
                              src={matchedImg}
                              alt={sc.headline}
                              className="w-20 h-14 rounded-md object-cover border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div
                              className="w-20 h-14 rounded-md border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[10px] font-mono text-white"
                              style={{
                                background: `linear-gradient(135deg, ${sc.bgColorA || '#10243d'}, ${sc.bgColorB || '#264653'})`,
                              }}
                            >
                              0{idx + 1}
                            </div>
                          )}
                          <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            0{idx + 1} · {sc.durationSec}d
                          </span>
                        </div>

                        <div className="space-y-1.5 flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {sc.headline}
                          </p>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {sc.narration || sc.subtitle}
                          </p>
                          {audioUrl && (
                            <audio controls src={audioUrl} className="w-full h-8" />
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Latar: {sc.visualBackdrop || 'otomatis'}</span>
                            <span>Transisi: {sc.transition}</span>
                            {sc.visualPrompt && (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(sc.visualPrompt);
                                  setCopiedPromptIdx(idx);
                                  window.setTimeout(() => setCopiedPromptIdx(null), 1600);
                                }}
                                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                <Copy className="w-3 h-3" />
                                {copiedPromptIdx === idx ? 'Prompt disalin' : 'Salin prompt visual'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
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
