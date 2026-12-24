import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  Film,
  LayoutTemplate,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Save,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AspectRatio,
  ColorFilter,
  ExportResolution,
  LanguageCode,
  MotionPreset,
  ParticleEffect,
  SceneItem,
  SoundtrackPreset,
  STUDIO_MEDIA,
  StudioProject,
  TextAnimation,
  TransitionType,
  VisualBackdrop,
  VisualStyle,
  VoicePreset,
} from '../types/studio';
import { getResolutionDimensions, renderSceneFrame } from '../lib/canvasRenderer';
import { scheduleSoundtrackOnContext, sharedAudioEngine } from '../lib/audioEngine';
import { createDefaultScene } from '../lib/defaultData';
import { TranslationStrings } from '../lib/i18n';
import { makeSafeId } from '../lib/firebase';
import { IntroTemplatesSection } from './IntroTemplatesSection';
import { TransitionsPanel } from './TransitionsPanel';
import { analyzeSceneTransitions } from '../lib/sceneTransitionDetector';
import { VISUAL_STYLES, VOICE_PRESETS, getVoicePresetMeta } from '../lib/visualStyles';
import {
  AutoTransitionMood,
  AutoTransitionSuggestion,
  detectAutoTransitionsAi,
  fetchSceneVisualImage,
  generateVoiceOverAi,
} from '../lib/api';

const BACKDROP_OPTIONS: Array<{ id: VisualBackdrop; label: string }> = [
  { id: 'cave-desert', label: 'Gua & Gurun Senja' },
  { id: 'historic-ruins', label: 'Reruntuhan Sejarah' },
  { id: 'spiritual-light', label: 'Cahaya Spiritual' },
  { id: 'nature-forest', label: 'Hutan & Padang Hijau' },
  { id: 'ocean-horizon', label: 'Lautan & Cakrawala' },
  { id: 'city-night', label: 'Kota Malam' },
  { id: 'mountain-sky', label: 'Pegunungan & Awan' },
  { id: 'cozy-room', label: 'Ruangan Hangat' },
];

function measureWavDurationSec(dataUrl: string, fallbackSec = 4): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const timer = window.setTimeout(() => {
      audio.src = '';
      resolve(fallbackSec);
    }, 4500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      resolve(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : fallbackSec);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      resolve(fallbackSec);
    };
    audio.src = dataUrl;
  });
}

interface VideoEditorViewProps {
  t: TranslationStrings;
  project: StudioProject;
  ownerId: string;
  language: LanguageCode;
  onChangeProject: (next: StudioProject) => void;
  onSaveProject: (project: StudioProject) => Promise<void>;
}

const FILTERS: Array<{ id: ColorFilter; label: string }> = [
  { id: 'natural', label: 'Natural' },
  { id: 'warm-cinema', label: 'Warm Cinema' },
  { id: 'cool-noir', label: 'Cool Noir' },
  { id: 'vintage', label: 'Vintage Film' },
  { id: 'hdr-crisp', label: 'HDR Crisp' },
  { id: 'high-contrast', label: 'Kontras Tinggi' },
];

const SOUNDTRACKS: Array<{ id: SoundtrackPreset; label: string }> = [
  { id: 'ambient-pad', label: 'Ambient Pad (Bebas Royalti)' },
  { id: 'lofi-calm', label: 'Lo-Fi Tenang (Bebas Royalti)' },
  { id: 'upbeat-synth', label: 'Upbeat Synth (Bebas Royalti)' },
  { id: 'cinematic-drone', label: 'Cinematic Drone (Bebas Royalti)' },
  { id: 'none', label: 'Tanpa Musik' },
];

export const VideoEditorView: React.FC<VideoEditorViewProps> = ({
  t,
  project,
  ownerId,
  language,
  onChangeProject,
  onSaveProject,
}) => {
  const [activeSceneId, setActiveSceneId] = useState<string>(project.scenes[0]?.id || '');
  const [inspectorTab, setInspectorTab] = useState<'scene' | 'motion' | 'transitions' | 'audio' | 'export'>('scene');
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState('');
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [autoDetectingTransitions, setAutoDetectingTransitions] = useState(false);
  const [autoTransitionError, setAutoTransitionError] = useState('');
  const [autoTransitionSummary, setAutoTransitionSummary] = useState('');
  const [autoTransitionSuggestions, setAutoTransitionSuggestions] = useState<AutoTransitionSuggestion[]>([]);
  const [voiceVolume, setVoiceVolume] = useState<number>(project.voiceVolume ?? 1);
  const [voBusy, setVoBusy] = useState(false);
  const [voStatus, setVoStatus] = useState('');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedAllPrompts, setCopiedAllPrompts] = useState(false);
  const [videoReadyTick, setVideoReadyTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const createdVideoUrlsRef = useRef<string[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const voAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastVoSceneIdRef = useRef<string>('');
  const lastVoTimeRef = useRef<number>(0);

  const totalDuration = useMemo(
    () => Math.max(1, project.scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)),
    [project.scenes]
  );

  const activeSceneIndex = useMemo(() => {
    const idx = project.scenes.findIndex((s) => s.id === activeSceneId);
    return idx >= 0 ? idx : 0;
  }, [project.scenes, activeSceneId]);

  const activeScene = project.scenes[activeSceneIndex] || project.scenes[0];

  // Preload scene background images and muted looping video clips into cache
  useEffect(() => {
    project.scenes.forEach((sc) => {
      if (sc.bgImage && !imageCacheRef.current.has(sc.bgImage)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = sc.bgImage;
        imageCacheRef.current.set(sc.bgImage, img);
      }
      if (sc.bgType === 'video' && sc.bgVideoUrl && !videoCacheRef.current.has(sc.bgVideoUrl)) {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.playsInline = true;
        video.loop = true;
        video.preload = 'auto';
        video.onloadeddata = () => setVideoReadyTick((t) => t + 1);
        video.onseeked = () => setVideoReadyTick((t) => t + 1);
        video.src = sc.bgVideoUrl;
        videoCacheRef.current.set(sc.bgVideoUrl, video);
      }
    });
  }, [project.scenes]);

  // Keep activeSceneId valid when switching projects
  useEffect(() => {
    if (!project.scenes.some((s) => s.id === activeSceneId)) {
      setActiveSceneId(project.scenes[0]?.id || '');
      setPlayheadSec(0);
    }
  }, [project.id, project.scenes, activeSceneId]);

  // Clear AI transition suggestions and sync voice volume when switching projects
  useEffect(() => {
    setAutoTransitionSuggestions([]);
    setAutoTransitionSummary('');
    setAutoTransitionError('');
    setVoiceVolume(project.voiceVolume ?? 1);
    setVoStatus('');
    if (voAudioRef.current) {
      voAudioRef.current.pause();
      voAudioRef.current = null;
    }
    lastVoSceneIdRef.current = '';
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Locate scene & local progress from playhead time
  const getSceneAtTime = (sec: number) => {
    let acc = 0;
    for (let i = 0; i < project.scenes.length; i++) {
      const s = project.scenes[i];
      const effDur = Math.max(1, s.durationSec / (s.speed || 1));
      if (sec <= acc + effDur || i === project.scenes.length - 1) {
        const localProgress = Math.max(0, Math.min(1, (sec - acc) / effDur));
        return { scene: s, index: i, progress: localProgress };
      }
      acc += effDur;
    }
    return { scene: project.scenes[0], index: 0, progress: 0 };
  };

  // Preview resolution keeps editing silky smooth; export switches to true up to 4K
  const previewDims = useMemo(() => {
    return getResolutionDimensions(project.aspectRatio, '720p');
  }, [project.aspectRatio]);

  // Draw frame whenever playhead, scene, or visual controls change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeScene) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const current = isPlaying
      ? getSceneAtTime(playheadSec)
      : { scene: activeScene, index: activeSceneIndex, progress: getSceneProgressForActive(playheadSec) };

    if (!current.scene) return;
    const prevScene = current.index > 0 ? project.scenes[current.index - 1] : undefined;
    renderSceneFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      scene: current.scene,
      progress: current.progress,
      globalTimeSec: playheadSec,
      colorFilter: project.colorFilter,
      brightness,
      contrast,
      saturation,
      imageCache: imageCacheRef.current,
      prevScene,
      prevProgress: 1,
      videoCache: videoCacheRef.current,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playheadSec, activeScene, project.colorFilter, brightness, contrast, saturation, previewDims, isPlaying, videoReadyTick]);

  function getSceneStartTime(index: number) {
    let acc = 0;
    for (let i = 0; i < index && i < project.scenes.length; i++) {
      acc += Math.max(1, project.scenes[i].durationSec / (project.scenes[i].speed || 1));
    }
    return acc;
  }

  function getSceneProgressForActive(sec: number) {
    const acc = getSceneStartTime(activeSceneIndex);
    const effDur = Math.max(1, (activeScene?.durationSec || 4) / (activeScene?.speed || 1));
    if (sec >= acc && sec <= acc + effDur) {
      return (sec - acc) / effDur;
    }
    return 0.35;
  }

  const handlePreviewActiveTransition = () => {
    setPlayheadSec(getSceneStartTime(activeSceneIndex));
    setIsPlaying(true);
  };

  const handlePreviewSceneById = (sceneId: string) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx < 0) return;
    setActiveSceneId(sceneId);
    setPlayheadSec(getSceneStartTime(idx));
    setIsPlaying(true);
  };

  const handleRunAutoDetectTransitions = async (mood: AutoTransitionMood) => {
    if (project.scenes.length < 2) return;
    setAutoDetectingTransitions(true);
    setAutoTransitionError('');
    try {
      const signatures = analyzeSceneTransitions(project.scenes, imageCacheRef.current);
      const result = await detectAutoTransitionsAi({
        projectTitle: project.title,
        colorFilter: project.colorFilter,
        aspectRatio: project.aspectRatio,
        moodFilter: mood,
        language,
        scenes: signatures,
      });
      setAutoTransitionSummary(result.directorSummary || '');
      setAutoTransitionSuggestions(result.detectedCuts || []);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal menganalisis perubahan adegan otomatis.';
      setAutoTransitionError(message);
    } finally {
      setAutoDetectingTransitions(false);
    }
  };

  const handleApplyTransitionSuggestion = (suggestion: AutoTransitionSuggestion) => {
    const nextScenes = project.scenes.map((s) =>
      s.id === suggestion.sceneId
        ? {
            ...s,
            transition: suggestion.transition,
            transitionDuration: suggestion.transitionDuration,
            transitionEasing: suggestion.transitionEasing,
          }
        : s
    );
    onChangeProject({ ...project, scenes: nextScenes });
    handlePreviewSceneById(suggestion.sceneId);
  };

  const handleApplyAllTransitionSuggestions = () => {
    if (autoTransitionSuggestions.length === 0) return;
    const byId = new Map(autoTransitionSuggestions.map((s) => [s.sceneId, s]));
    const nextScenes = project.scenes.map((s) => {
      const match = byId.get(s.id);
      if (!match) return s;
      return {
        ...s,
        transition: match.transition,
        transitionDuration: match.transitionDuration,
        transitionEasing: match.transitionEasing,
      };
    });
    onChangeProject({ ...project, scenes: nextScenes });
    setPlayheadSec(0);
    setIsPlaying(true);
  };

  // Real-time playback loop + royalty-free Web Audio playback
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      sharedAudioEngine.stop();
      return;
    }

    if (!muted) {
      sharedAudioEngine.start(project.soundtrackPreset, 0.22);
    }

    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      setPlayheadSec((prev) => {
        const next = prev + dt;
        if (next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      sharedAudioEngine.stop();
    };
  }, [isPlaying, totalDuration, project.soundtrackPreset, muted]);

  // Sync AI voice-over WAV playback with playhead & duck background music while speaking
  useEffect(() => {
    const stopVo = () => {
      if (voAudioRef.current) {
        voAudioRef.current.pause();
        voAudioRef.current.onended = null;
        voAudioRef.current = null;
      }
      lastVoSceneIdRef.current = '';
    };

    if (!isPlaying || muted) {
      stopVo();
      if (isPlaying && !muted) {
        sharedAudioEngine.setVolume(0.22);
      }
      return;
    }

    const current = getSceneAtTime(playheadSec);
    const looped = playheadSec < lastVoTimeRef.current - 0.8;
    lastVoTimeRef.current = playheadSec;

    if (!current.scene) {
      stopVo();
      return;
    }

    const voUrl = current.scene.voiceOverUrl;
    if (!voUrl) {
      stopVo();
      sharedAudioEngine.setVolume(0.22);
      return;
    }

    if (looped || lastVoSceneIdRef.current !== current.scene.id) {
      stopVo();
      const audio = new Audio(voUrl);
      audio.volume = Math.max(0, Math.min(1, voiceVolume));
      const sceneStart = getSceneStartTime(current.index);
      const offsetSec = Math.max(0, playheadSec - sceneStart);
      if (offsetSec > 0.25) {
        audio.currentTime = offsetSec;
      }
      sharedAudioEngine.setVolume(0.07);
      audio.onended = () => {
        sharedAudioEngine.setVolume(0.22);
      };
      voAudioRef.current = audio;
      lastVoSceneIdRef.current = current.scene.id;
      void audio.play().catch(() => {
        sharedAudioEngine.setVolume(0.22);
      });
    } else if (voAudioRef.current) {
      voAudioRef.current.volume = Math.max(0, Math.min(1, voiceVolume));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playheadSec, muted, voiceVolume, project.scenes]);

  // Sync muted looping background video clips with playhead during preview
  useEffect(() => {
    const current = isPlaying ? getSceneAtTime(playheadSec) : { scene: activeScene, index: activeSceneIndex, progress: 0 };
    const activeUrl = current.scene?.bgType === 'video' ? current.scene.bgVideoUrl : undefined;

    videoCacheRef.current.forEach((video, url) => {
      if (isPlaying && url === activeUrl) {
        if (video.paused) {
          void video.play().catch(() => {});
        }
      } else if (!video.paused) {
        video.pause();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playheadSec, activeScene, activeSceneIndex, project.scenes]);

  // Ensure voice-over audio & video clips stop and blob URLs are revoked when editor unmounts
  useEffect(() => {
    return () => {
      if (voAudioRef.current) {
        voAudioRef.current.pause();
        voAudioRef.current = null;
      }
      videoCacheRef.current.forEach((video) => {
        video.pause();
        video.src = '';
      });
      videoCacheRef.current.clear();
      createdVideoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdVideoUrlsRef.current = [];
    };
  }, []);

  const handleFindTopicImage = async () => {
    if (!activeScene || mediaBusy) return;
    const query = (activeScene.visualSearchQuery || activeScene.headline || project.title).trim();
    if (!query) return;
    setMediaBusy(true);
    setVoStatus('Mencari foto sesuai topik...');
    try {
      const style = activeScene.visualStyle || project.visualStyle;
      const preferHuman =
        style === 'seedance-motion' ||
        style === 'realistic' ||
        style === 'cinematic-epic';
      const excludeUrls = project.scenes
        .map((s) => s.bgImage)
        .filter((u): u is string => Boolean(u));
      const res = await fetchSceneVisualImage(query, { excludeUrls, preferHuman });
      if (res.imageUrl) {
        const cached = new Image();
        cached.crossOrigin = 'anonymous';
        cached.src = res.imageUrl;
        imageCacheRef.current.set(res.imageUrl, cached);
        updateActiveScene({ bgType: 'image', bgImage: res.imageUrl });
        setVoStatus(`Visual baru ditemukan${res.sourceTitle ? `: ${res.sourceTitle}` : ''}`);
      } else {
        setVoStatus('Tidak ada foto cocok ditemukan; memakai latar ilustrasi bergaya.');
        updateActiveScene({ bgType: 'gradient', bgImage: '' });
      }
    } catch (err) {
      setVoStatus(err instanceof Error ? err.message : 'Gagal mencari foto.');
    } finally {
      setMediaBusy(false);
    }
  };

  const handleGenerateVoiceForScene = async (scene: SceneItem, preset: VoicePreset): Promise<Partial<SceneItem> | null> => {
    if (preset === 'none') {
      return { voiceOverUrl: undefined, voicePreset: 'none' };
    }
    const text = (scene.narration || scene.subtitle || scene.headline).trim();
    if (!text) return null;
    const meta = getVoicePresetMeta(preset);
    const res = await generateVoiceOverAi({
      text: text.slice(0, 650),
      voice: preset,
      style: meta.stylePrompt,
      language,
    });
    const measured = await measureWavDurationSec(res.audioDataUrl, scene.durationSec);
    return {
      voiceOverUrl: res.audioDataUrl,
      voicePreset: preset,
      durationSec: Math.max(scene.durationSec, Math.min(25, Math.ceil(measured + 0.6))),
    };
  };

  const handleGenerateActiveVoiceOver = async () => {
    if (!activeScene || voBusy) return;
    const preset = project.voicePreset || activeScene.voicePreset || 'Kore';
    setVoBusy(true);
    setVoStatus('Membuat suara Voice-Over AI...');
    try {
      const patch = await handleGenerateVoiceForScene(activeScene, preset);
      if (patch) {
        updateActiveScene(patch);
        setVoStatus(preset === 'none' ? 'Voice-over dimatikan.' : 'Voice-over adegan berhasil dibuat!');
      }
    } catch (err) {
      setVoStatus(err instanceof Error ? err.message : 'Gagal membuat suara AI.');
    } finally {
      setVoBusy(false);
    }
  };

  const handleGenerateAllVoiceOvers = async () => {
    if (voBusy) return;
    const preset = project.voicePreset && project.voicePreset !== 'none' ? project.voicePreset : 'Kore';
    setVoBusy(true);
    let updatedCount = 0;
    const nextScenes = [...project.scenes];
    try {
      for (let i = 0; i < nextScenes.length; i++) {
        setVoStatus(`Membuat suara adegan ${i + 1}/${nextScenes.length}...`);
        const patch = await handleGenerateVoiceForScene(nextScenes[i], preset);
        if (patch) {
          nextScenes[i] = { ...nextScenes[i], ...patch };
          updatedCount += 1;
        }
      }
      onChangeProject({
        ...project,
        voicePreset: preset,
        scenes: nextScenes,
        durationSec: Math.round(
          nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
        ),
      });
      setVoStatus(`Voice-over selesai untuk ${updatedCount}/${nextScenes.length} adegan!`);
    } catch (err) {
      if (updatedCount > 0) {
        onChangeProject({
          ...project,
          voicePreset: preset,
          scenes: nextScenes,
          durationSec: Math.round(
            nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
          ),
        });
      }
      setVoStatus(err instanceof Error ? err.message : 'Sebagian voice-over gagal dibuat.');
    } finally {
      setVoBusy(false);
    }
  };

  const updateActiveScene = (patch: Partial<SceneItem>) => {
    if (!activeScene) return;
    const nextScenes = project.scenes.map((s) => (s.id === activeScene.id ? { ...s, ...patch } : s));
    onChangeProject({
      ...project,
      scenes: nextScenes,
      durationSec: Math.round(
        nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
      ),
    });
  };

  const handleAddScene = () => {
    if (project.scenes.length >= 20) return;
    const media = STUDIO_MEDIA[project.scenes.length % STUDIO_MEDIA.length];
    const next = createDefaultScene({
      id: makeSafeId('scn'),
      bgImage: media.url,
      accentColor: media.accent,
      headline: `Adegan ${project.scenes.length + 1}`,
      subtitle: 'Tambahkan pesan kunci atau subjudul otomatis.',
    });
    const nextScenes = [...project.scenes, next];
    onChangeProject({
      ...project,
      scenes: nextScenes,
      durationSec: Math.round(
        nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
      ),
    });
    setActiveSceneId(next.id);
  };

  const handleSplitScene = () => {
    if (!activeScene || project.scenes.length >= 20) return;
    const half = Math.max(1, Math.round(activeScene.durationSec / 2));
    const partB: SceneItem = {
      ...activeScene,
      id: makeSafeId('scn'),
      headline: `${activeScene.headline} (Bag. 2)`.slice(0, 120),
      durationSec: half,
      transition: 'cut',
    };
    const nextScenes = [...project.scenes];
    nextScenes[activeSceneIndex] = { ...activeScene, durationSec: half };
    nextScenes.splice(activeSceneIndex + 1, 0, partB);
    onChangeProject({
      ...project,
      scenes: nextScenes,
      durationSec: Math.round(
        nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
      ),
    });
    setActiveSceneId(partB.id);
  };

  const handleDuplicateScene = () => {
    if (!activeScene || project.scenes.length >= 20) return;
    const copy: SceneItem = { ...activeScene, id: makeSafeId('scn') };
    const nextScenes = [...project.scenes];
    nextScenes.splice(activeSceneIndex + 1, 0, copy);
    onChangeProject({
      ...project,
      scenes: nextScenes,
      durationSec: Math.round(
        nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
      ),
    });
    setActiveSceneId(copy.id);
  };

  const handleDeleteScene = () => {
    if (project.scenes.length <= 1 || !activeScene) return;
    const nextScenes = project.scenes.filter((s) => s.id !== activeScene.id);
    onChangeProject({
      ...project,
      scenes: nextScenes,
      durationSec: Math.round(
        nextScenes.reduce((sum, s) => sum + Math.max(1, s.durationSec / (s.speed || 1)), 0)
      ),
    });
    setActiveSceneId(nextScenes[0].id);
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      createdVideoUrlsRef.current.push(url);
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.loop = true;
      video.preload = 'auto';
      video.onloadeddata = () => {
        setVideoReadyTick((t) => t + 1);
      };
      video.onseeked = () => {
        setVideoReadyTick((t) => t + 1);
      };
      video.src = url;
      video.load();
      videoCacheRef.current.set(url, video);
      updateActiveScene({ bgType: 'video', bgVideoUrl: url });
      setVoStatus(`Klip video "${file.name}" berhasil dimasukkan ke adegan (muted agar selaras dengan Voice-Over AI).`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl) return;
      const img = new Image();
      img.onload = () => {
        let finalUrl = rawUrl;
        try {
          const maxDim = 960;
          const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 960) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 540) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            finalUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
        } catch {
          finalUrl = rawUrl;
        }
        const cached = new Image();
        cached.src = finalUrl;
        imageCacheRef.current.set(finalUrl, cached);
        updateActiveScene({ bgType: 'custom', bgImage: finalUrl, bgVideoUrl: undefined });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleCopyAllPrompts = () => {
    const formatted = project.scenes
      .map((sc, idx) => {
        const promptText =
          (sc.visualPrompt || '').trim() ||
          `${sc.headline}. ${sc.subtitle || sc.narration || ''}`.trim();
        return `Adegan ${idx + 1} (${sc.durationSec}d): ${promptText}`;
      })
      .join('\n\n');
    void navigator.clipboard.writeText(formatted);
    setCopiedAllPrompts(true);
    window.setTimeout(() => setCopiedAllPrompts(false), 2000);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveFeedback('');
    try {
      await onSaveProject(project);
      setSaveFeedback(t.saved);
      window.setTimeout(() => setSaveFeedback(''), 2500);
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : 'Gagal menyimpan.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportThumbnail = () => {
    if (!activeScene) return;
    const offscreen = document.createElement('canvas');
    offscreen.width = 1280;
    offscreen.height = 720;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;
    renderSceneFrame({
      ctx,
      width: 1280,
      height: 720,
      scene: activeScene,
      progress: 0.45,
      globalTimeSec: 1.5,
      colorFilter: project.colorFilter,
      brightness,
      contrast,
      saturation,
      imageCache: imageCacheRef.current,
    });
    const url = offscreen.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-thumbnail.png`;
    a.click();
    setExportMessage('Thumbnail PNG 1280x720 tanpa tanda air berhasil diunduh.');
  };

  const handleExportVideo = async () => {
    if (isExporting || project.scenes.length === 0) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(0);
    setExportMessage('');

    let exportAudioCtx: AudioContext | null = null;
    try {
      const dims = getResolutionDimensions(project.aspectRatio, project.resolution);
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = dims.width;
      exportCanvas.height = dims.height;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Kanvas ekspor tidak tersedia.');

      // Ensure images loaded before capture
      await Promise.all(
        project.scenes.map(
          (sc) =>
            new Promise<void>((resolve) => {
              if (!sc.bgImage) return resolve();
              const cached = imageCacheRef.current.get(sc.bgImage);
              if (cached && cached.complete) return resolve();
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => {
                imageCacheRef.current.set(sc.bgImage, img);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = sc.bgImage;
            })
        )
      );

      const stream = exportCanvas.captureStream(project.fps);

      // Mix background music + all scene AI voice-over WAVs into a single synchronized audio track
      const hasAnyVo = project.scenes.some((sc) => Boolean(sc.voiceOverUrl));
      const hasMusic = project.soundtrackPreset !== 'none';
      if (hasAnyVo || hasMusic) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        exportAudioCtx = new AudioCtx();
        if (exportAudioCtx.state === 'suspended') {
          await exportAudioCtx.resume();
        }
        const mixDest = exportAudioCtx.createMediaStreamDestination();

        // Schedule procedural background music (ducked lower if voice-over exists)
        if (hasMusic) {
          scheduleSoundtrackOnContext(
            exportAudioCtx,
            mixDest,
            project.soundtrackPreset,
            totalDuration,
            hasAnyVo ? 0.08 : 0.22
          );
        }

        // Decode and schedule every scene's voice-over at its exact timeline start
        if (hasAnyVo) {
          const voGain = exportAudioCtx.createGain();
          voGain.gain.value = Math.max(0, Math.min(1.2, voiceVolume));
          voGain.connect(mixDest);

          const baseTime = exportAudioCtx.currentTime + 0.04;
          for (let i = 0; i < project.scenes.length; i++) {
            const sc = project.scenes[i];
            if (!sc.voiceOverUrl) continue;
            try {
              const resp = await fetch(sc.voiceOverUrl);
              const arrBuf = await resp.arrayBuffer();
              const decoded = await exportAudioCtx.decodeAudioData(arrBuf);
              const src = exportAudioCtx.createBufferSource();
              src.buffer = decoded;
              src.connect(voGain);
              src.start(baseTime + getSceneStartTime(i));
            } catch {
              // skip invalid clip without failing export
            }
          }
        }

        const mixedTrack = mixDest.stream.getAudioTracks()[0];
        if (mixedTrack) stream.addTrack(mixedTrack);
      }

      const preferredTypes = [
        'video/mp4;codecs=avc1',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType =
        preferredTypes.find((type) =>
          typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
        ) || 'video/webm';

      const chunks: Blob[] = [];
      const bitrate =
        project.resolution === '2160p'
          ? 16_000_000
          : project.resolution === '1440p'
            ? 10_000_000
            : project.resolution === '1080p'
              ? 6_000_000
              : 3_500_000;

      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(250);
      const startTime = performance.now();
      let lastExportSceneId = '';

      await new Promise<void>((resolve) => {
        const renderLoop = (now: number) => {
          const elapsed = (now - startTime) / 1000;
          const pct = Math.min(100, Math.round((elapsed / totalDuration) * 100));
          setExportProgress(pct);

          const current = getSceneAtTime(Math.min(elapsed, totalDuration));
          if (current.scene.id !== lastExportSceneId) {
            lastExportSceneId = current.scene.id;
            const activeVidUrl =
              current.scene.bgType === 'video' ? current.scene.bgVideoUrl : undefined;
            videoCacheRef.current.forEach((vid, url) => {
              if (url === activeVidUrl) {
                try {
                  vid.currentTime = 0;
                } catch {
                  // ignore seek errors before metadata
                }
                void vid.play().catch(() => {});
              } else if (!vid.paused) {
                vid.pause();
              }
            });
          }

          const prevScene = current.index > 0 ? project.scenes[current.index - 1] : undefined;
          renderSceneFrame({
            ctx,
            width: dims.width,
            height: dims.height,
            scene: current.scene,
            progress: current.progress,
            globalTimeSec: elapsed,
            colorFilter: project.colorFilter,
            brightness,
            contrast,
            saturation,
            imageCache: imageCacheRef.current,
            prevScene,
            prevProgress: 1,
            videoCache: videoCacheRef.current,
          });

          if (elapsed >= totalDuration) {
            resolve();
          } else {
            requestAnimationFrame(renderLoop);
          }
        };
        requestAnimationFrame(renderLoop);
      });

      videoCacheRef.current.forEach((vid) => vid.pause());

      recorder.stop();
      sharedAudioEngine.stop();
      const blob = await donePromise;
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${project.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}-${project.resolution}.${ext}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);

      setExportMessage(
        `Video ${project.resolution} (${dims.width}×${dims.height}, ${ext.toUpperCase()}) ${
          hasAnyVo ? 'lengkap dengan Voice-Over AI ' : ''
        }tanpa tanda air selesai diunduh.`
      );
    } catch (err) {
      sharedAudioEngine.stop();
      setExportMessage(err instanceof Error ? err.message : 'Gagal mengekspor video.');
    } finally {
      if (exportAudioCtx) {
        await exportAudioCtx.close().catch(() => {});
      }
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="h-full flex flex-col max-w-[1600px] mx-auto px-4 lg:px-6 py-4 gap-4">
      {/* Editor Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <input
            type="text"
            value={project.title}
            onChange={(e) => onChangeProject({ ...project, title: e.target.value.slice(0, 140) })}
            className="text-base font-semibold bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-slate-100 truncate min-w-[200px] max-w-md"
          />
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            {project.aspectRatio} · {project.resolution} · {totalDuration.toFixed(1)}d
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {saveFeedback && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              {saveFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setShowTemplateModal(true);
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Template 4K
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {t.saveCloud}
          </button>
          <button
            type="button"
            onClick={handleExportThumbnail}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Thumbnail
          </button>
          <button
            type="button"
            onClick={() => void handleExportVideo()}
            disabled={isExporting}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {isExporting ? `Merender ${exportProgress}%` : `${t.export4k} (${project.resolution})`}
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="px-3.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 text-xs text-indigo-800 dark:text-indigo-200">
          {exportMessage}
        </div>
      )}

      {showTemplateModal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setShowTemplateModal(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] overflow-y-auto bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pilih Template Intro 4K
              </span>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                aria-label="Tutup daftar template"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <IntroTemplatesSection
              ownerId={ownerId}
              language={language}
              compact
              onUseTemplate={(nextProj) => {
                onChangeProject(nextProj);
                setActiveSceneId(nextProj.scenes[0]?.id || '');
                setPlayheadSec(0);
                setShowTemplateModal(false);
                void onSaveProject(nextProj);
              }}
            />
          </div>
        </div>
      )}

      {/* Main Split: Canvas Stage + Right Inspector */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Live Canvas Preview */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 flex items-center justify-center min-h-[340px] max-h-[520px] overflow-hidden">
            <canvas
              ref={canvasRef}
              width={previewDims.width}
              height={previewDims.height}
              className="max-w-full max-h-[460px] w-auto h-auto rounded-lg shadow-lg"
            />
          </div>

          {/* Transport Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? t.pausePreview : t.playPreview}
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label="Toggle suara"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 ml-1">
                {playheadSec.toFixed(1)}s / {totalDuration.toFixed(1)}s
              </span>
            </div>

            <div className="flex-1 min-w-[160px] max-w-md flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={totalDuration}
                step={0.05}
                value={Math.min(playheadSec, totalDuration)}
                onChange={(e) => {
                  setIsPlaying(false);
                  const sec = Number(e.target.value);
                  setPlayheadSec(sec);
                  const hit = getSceneAtTime(sec);
                  setActiveSceneId(hit.scene.id);
                }}
                className="w-full accent-indigo-600"
              />
            </div>

            <span className="text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
              {t.copyrightSafeLabel}
            </span>
          </div>

          {/* Multi-Scene Timeline Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Timeline Adegan ({project.scenes.length}/20)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddScene}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.addScene}
                </button>
                <button
                  type="button"
                  onClick={handleSplitScene}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Potong
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateScene}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplikat
                </button>
                <button
                  type="button"
                  onClick={handleDeleteScene}
                  disabled={project.scenes.length <= 1}
                  className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.deleteScene}
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {project.scenes.map((sc, idx) => {
                const selected = sc.id === activeScene?.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveSceneId(sc.id);
                    }}
                    className={`shrink-0 w-44 text-left rounded-lg border overflow-hidden transition-colors ${
                      selected
                        ? 'border-indigo-600 ring-2 ring-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div
                      className="h-16 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${sc.bgColorA || '#0f172a'}, ${sc.bgColorB || '#1e293b'})`,
                      }}
                    >
                      {sc.bgImage && sc.bgType !== 'gradient' && sc.bgType !== 'video' && (
                        <img
                          src={sc.bgImage}
                          alt={sc.headline}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-85"
                        />
                      )}
                      {sc.bgType === 'video' && sc.bgVideoUrl && (
                        <video
                          src={sc.bgVideoUrl}
                          muted
                          playsInline
                          className="w-full h-full object-cover opacity-90"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 to-transparent" />
                      <span className="absolute bottom-1 left-2 text-[11px] font-mono tabular-nums text-white inline-flex items-center gap-1">
                        #{idx + 1} · {sc.durationSec}d
                        {sc.bgType === 'video' && sc.bgVideoUrl && <Film className="w-3 h-3 text-cyan-300" />}
                        {sc.voiceOverUrl && <Mic className="w-3 h-3 text-emerald-300" />}
                      </span>
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {sc.headline}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {sc.transition} · {sc.textAnimation}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            {[
              { id: 'scene', label: 'Adegan' },
              { id: 'motion', label: 'Animasi' },
              { id: 'transitions', label: 'Transisi' },
              { id: 'audio', label: 'Audio' },
              { id: 'export', label: 'Ekspor' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id as typeof inspectorTab)}
                className={`py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  inspectorTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {inspectorTab === 'scene' && activeScene && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Teks Judul Adegan
                </label>
                <input
                  type="text"
                  value={activeScene.headline}
                  onChange={(e) => updateActiveScene({ headline: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Subjudul / Auto-Caption
                </label>
                <textarea
                  rows={2}
                  value={activeScene.subtitle}
                  onChange={(e) => updateActiveScene({ subtitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Label Atas
                  </label>
                  <input
                    type="text"
                    value={activeScene.stickerLabel}
                    onChange={(e) => updateActiveScene({ stickerLabel: e.target.value })}
                    placeholder="BAB 01"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Durasi (detik)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={activeScene.durationSec}
                    onChange={(e) =>
                      updateActiveScene({ durationSec: Math.max(1, Math.min(20, Number(e.target.value) || 4)) })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Narasi Voice-Over Adegan
                </label>
                <textarea
                  rows={2}
                  value={activeScene.narration ?? activeScene.subtitle}
                  onChange={(e) => updateActiveScene({ narration: e.target.value })}
                  placeholder="Kalimat yang akan dibacakan oleh suara AI..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Gaya Animasi &amp; Visual
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextStyle = activeScene.visualStyle || project.visualStyle || 'ghibli';
                      onChangeProject({
                        ...project,
                        visualStyle: nextStyle,
                        scenes: project.scenes.map((s) => ({ ...s, visualStyle: nextStyle })),
                      });
                    }}
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Terapkan ke semua
                  </button>
                </div>
                <select
                  value={activeScene.visualStyle || project.visualStyle || 'standard'}
                  onChange={(e) => updateActiveScene({ visualStyle: e.target.value as VisualStyle })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {VISUAL_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Latar Cerita Artistik
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={activeScene.visualBackdrop || 'nature-forest'}
                    onChange={(e) =>
                      updateActiveScene({
                        visualBackdrop: e.target.value as VisualBackdrop,
                        bgType: 'gradient',
                        bgImage: '',
                      })
                    }
                    className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {BACKDROP_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={mediaBusy}
                    onClick={() => void handleFindTopicImage()}
                    title="Cari foto domain publik yang cocok dengan adegan ini"
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                  >
                    {mediaBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    Cari Foto
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {activeScene.visualPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(activeScene.visualPrompt || '');
                        setCopiedPrompt(true);
                        window.setTimeout(() => setCopiedPrompt(false), 1600);
                      }}
                      className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedPrompt ? 'Prompt visual disalin!' : 'Salin prompt visual adegan'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyAllPrompts}
                    className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedAllPrompts ? 'Semua prompt disalin!' : 'Salin Semua Prompt (Dreamina / Seedance)'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Latar Visual Studio
                  </label>
                  <div className="flex items-center gap-2">
                    {activeScene.bgType === 'video' && activeScene.bgVideoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const prevUrl = activeScene.bgVideoUrl;
                          const vid = prevUrl ? videoCacheRef.current.get(prevUrl) : undefined;
                          if (vid) vid.pause();
                          updateActiveScene({
                            bgType: activeScene.bgImage ? 'image' : 'gradient',
                            bgVideoUrl: undefined,
                          });
                        }}
                        className="text-[11px] text-red-600 dark:text-red-400 hover:underline"
                      >
                        Hapus Klip
                      </button>
                    )}
                    <label className="text-xs font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      Unggah Foto / Klip Video
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/webm"
                        onChange={handleUploadImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                {activeScene.bgType === 'video' && activeScene.bgVideoUrl && (
                  <p className="text-[11px] text-cyan-700 dark:text-cyan-300">
                    Klip video aktif (MP4/WebM, diputar berulang &amp; dibisukan agar selaras dengan Voice-Over AI).
                  </p>
                )}
                <div className="grid grid-cols-5 gap-1.5">
                  {STUDIO_MEDIA.map((media) => (
                    <button
                      key={media.id}
                      type="button"
                      onClick={() =>
                        updateActiveScene({
                          bgType: 'image',
                          bgImage: media.url,
                          bgVideoUrl: undefined,
                          accentColor: media.accent,
                        })
                      }
                      title={media.label}
                      className={`h-11 rounded-md overflow-hidden border ${
                        activeScene.bgImage === media.url && activeScene.bgType !== 'video'
                          ? 'border-indigo-500 ring-2 ring-indigo-500/40'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <img
                        src={media.url}
                        alt={media.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ukuran Font ({activeScene.fontSize}px)
                  </label>
                  <input
                    type="range"
                    min={32}
                    max={92}
                    value={activeScene.fontSize}
                    onChange={(e) => updateActiveScene({ fontSize: Number(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Warna Aksen
                  </label>
                  <input
                    type="color"
                    value={activeScene.accentColor}
                    onChange={(e) => updateActiveScene({ accentColor: e.target.value })}
                    className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {inspectorTab === 'motion' && activeScene && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Animasi Teks
                  </label>
                  <select
                    value={activeScene.textAnimation}
                    onChange={(e) => updateActiveScene({ textAnimation: e.target.value as TextAnimation })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="slide-up">Slide Up</option>
                    <option value="zoom-pop">Zoom Pop</option>
                    <option value="typewriter">Typewriter</option>
                    <option value="bounce">Bounce</option>
                    <option value="fade">Fade</option>
                    <option value="none">Tanpa Animasi</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Transisi Adegan
                  </label>
                  <select
                    value={activeScene.transition}
                    onChange={(e) => updateActiveScene({ transition: e.target.value as TransitionType })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="fade">Cross Fade</option>
                    <option value="slide-left">Slide Left</option>
                    <option value="slide-right">Slide Right</option>
                    <option value="zoom">Zoom</option>
                    <option value="flash">Flash</option>
                    <option value="wipe-left">Wipe Cahaya</option>
                    <option value="wipe-circle">Iris Reveal</option>
                    <option value="cinema-curtain">Tirai Sinema</option>
                    <option value="light-leak">Light Leak</option>
                    <option value="blur-dissolve">Blur Dissolve</option>
                    <option value="spin-zoom">Spin Zoom</option>
                    <option value="whip-pan">Whip Pan</option>
                    <option value="glitch-split">Glitch Split</option>
                    <option value="cut">Hard Cut</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Efek Visual
                  </label>
                  <select
                    value={activeScene.effect}
                    onChange={(e) => updateActiveScene({ effect: e.target.value as ParticleEffect })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="orbs">Bokeh Orbs</option>
                    <option value="rays">Sun Rays</option>
                    <option value="confetti">Confetti</option>
                    <option value="rain">Rain Drops</option>
                    <option value="grain">Film Grain</option>
                    <option value="none">Bersih</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Gerak Kamera
                  </label>
                  <select
                    value={activeScene.motion}
                    onChange={(e) => updateActiveScene({ motion: e.target.value as MotionPreset })}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="ken-burns">Ken Burns</option>
                    <option value="pan-right">Pan Kanan</option>
                    <option value="pan-left">Pan Kiri</option>
                    <option value="pulse">Pulse</option>
                    <option value="shake">Dynamic Shake</option>
                    <option value="static">Statis</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Filter Warna (Color Grading)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeProject({ ...project, colorFilter: f.id })}
                      className={`px-2.5 py-1.5 text-xs rounded-md border text-left transition-colors ${
                        project.colorFilter === f.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Kecerahan</span>
                    <span className="tabular-nums">{brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={140}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Kontras</span>
                    <span className="tabular-nums">{contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={150}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Saturasi</span>
                    <span className="tabular-nums">{saturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
              </div>
            </div>
          )}

          {inspectorTab === 'transitions' && activeScene && (
            <TransitionsPanel
              scene={activeScene}
              scenes={project.scenes}
              onUpdateScene={updateActiveScene}
              onApplyToAll={(patch) =>
                onChangeProject({
                  ...project,
                  scenes: project.scenes.map((s) => ({ ...s, ...patch })),
                })
              }
              onPreviewTransition={handlePreviewActiveTransition}
              onPreviewSceneById={handlePreviewSceneById}
              onRunAutoDetect={handleRunAutoDetectTransitions}
              onApplySuggestion={handleApplyTransitionSuggestion}
              onApplyAllSuggestions={handleApplyAllTransitionSuggestions}
              autoDetecting={autoDetectingTransitions}
              autoError={autoTransitionError}
              autoSummary={autoTransitionSummary}
              autoSuggestions={autoTransitionSuggestions}
            />
          )}

          {inspectorTab === 'audio' && (
            <div className="space-y-4">
              {/* Voice-Over AI Panel */}
              <div className="space-y-2.5 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-indigo-500" />
                  <label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Voice-Over AI (Narasi Suara)
                  </label>
                </div>
                <select
                  value={project.voicePreset || 'Kore'}
                  onChange={(e) => onChangeProject({ ...project, voicePreset: e.target.value as VoicePreset })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {VOICE_PRESETS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Volume Suara Narator</span>
                    <span className="tabular-nums">{Math.round(voiceVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.05}
                    value={voiceVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      setVoiceVolume(vol);
                      onChangeProject({ ...project, voiceVolume: vol });
                    }}
                    className="w-full accent-indigo-600"
                  />
                </div>

                {activeScene?.voiceOverUrl && (
                  <audio controls src={activeScene.voiceOverUrl} className="w-full h-8" />
                )}

                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    disabled={voBusy || !activeScene}
                    onClick={() => void handleGenerateActiveVoiceOver()}
                    className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    {voBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                    {activeScene?.voiceOverUrl ? 'Ulangi Suara Adegan Ini' : 'Buat Suara Adegan Ini'}
                  </button>
                  <button
                    type="button"
                    disabled={voBusy}
                    onClick={() => void handleGenerateAllVoiceOvers()}
                    className="w-full py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-800 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Buat Suara Semua Adegan
                  </button>
                </div>

                {voStatus && (
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-300">{voStatus}</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Musik Latar Bebas Hak Cipta
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Audio dihasilkan secara matematis dan otomatis mengecil saat suara narator berbicara.
                </p>
                <div className="space-y-1.5 pt-1">
                  {SOUNDTRACKS.map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => onChangeProject({ ...project, soundtrackPreset: track.id })}
                      className={`w-full px-3 py-2.5 text-left text-xs font-medium rounded-lg border transition-colors ${
                        project.soundtrackPreset === track.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {track.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeScene && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Kecepatan Adegan Aktif</span>
                    <span className="tabular-nums">{activeScene.speed}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.25}
                    value={activeScene.speed}
                    onChange={(e) => updateActiveScene({ speed: Number(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
              )}
            </div>
          )}

          {inspectorTab === 'export' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Rasio Aspek
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['16:9', '9:16', '1:1', '4:5'] as AspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onChangeProject({ ...project, aspectRatio: ratio })}
                      className={`py-2 text-xs font-medium rounded-lg border ${
                        project.aspectRatio === ratio
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {ratio} {ratio === '16:9' ? '(YouTube)' : ratio === '9:16' ? '(Shorts/TikTok)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Resolusi Ekspor (Tanpa Tanda Air)
                </label>
                <select
                  value={project.resolution}
                  onChange={(e) =>
                    onChangeProject({ ...project, resolution: e.target.value as ExportResolution })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                >
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="1440p">1440p 2K QHD</option>
                  <option value="2160p">2160p 4K Ultra HD</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Frame Rate (FPS)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[24, 30, 60].map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => onChangeProject({ ...project, fps })}
                      className={`py-2 text-xs font-medium rounded-lg border tabular-nums ${
                        project.fps === fps
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={() => void handleExportVideo()}
                  disabled={isExporting}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  {isExporting ? `Merender ${exportProgress}%` : `Unduh Video ${project.resolution}`}
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  File dirender langsung di browser dalam format MP4/WebM tanpa watermark. Gunakan 1080p untuk hasil cepat atau 2160p untuk master 4K.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
