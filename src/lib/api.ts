import {
  AspectRatio,
  CharacterPresetId,
  LanguageCode,
  MotionPreset,
  ParticleEffect,
  SocialTeaserItem,
  TextAnimation,
  TransitionType,
  TranslationBundleItem,
  TrendTopicItem,
  VisualBackdrop,
  VisualStyle,
  VoicePreset,
  YouTubeSeoResult,
} from '../types/studio';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke server AI. Periksa koneksi internet Anda lalu coba lagi.');
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => ({})) : {};

  if (!response.ok) {
    if (!isJson && (response.status === 404 || response.status === 405)) {
      throw new Error(
        'Layanan AI memerlukan server aplikasi aktif (tidak tersedia di hosting statis GitHub Pages). Fitur Editor, Transisi Manual, Ekspor 4K, dan Jadwal tetap berjalan normal.'
      );
    }
    throw new Error(data?.error || `Permintaan gagal (${response.status})`);
  }
  if (!isJson) {
    throw new Error('Respons server tidak valid. Pastikan backend server sedang berjalan.');
  }
  return data as T;
}

export interface GeneratedStoryboard {
  title: string;
  description: string;
  tags: string[];
  copyrightNotes: string;
  scenes: Array<{
    headline: string;
    subtitle: string;
    narration: string;
    visualSearchQuery: string;
    visualPrompt: string;
    visualBackdrop: VisualBackdrop;
    bgColorA: string;
    bgColorB: string;
    accentColor: string;
    durationSec: number;
    mediaIndex: number;
    textAnimation: TextAnimation;
    transition: TransitionType;
    effect: ParticleEffect;
    motion: MotionPreset;
    stickerLabel: string;
  }>;
}

export interface BatchGeneratedResponse {
  batchSummary: string;
  videos: Array<{
    title: string;
    hook: string;
    description: string;
    bestUploadTime: string;
    mediaIndex: number;
    tags: string[];
    scenes: Array<{
      headline: string;
      subtitle: string;
      narration?: string;
      visualSearchQuery?: string;
      visualPrompt?: string;
      visualBackdrop?: VisualBackdrop;
      bgColorA?: string;
      bgColorB?: string;
      accentColor?: string;
      durationSec: number;
    }>;
  }>;
}

export function generateStoryboard(params: {
  topic: string;
  language: LanguageCode;
  sceneCount: number;
  tone: string;
  aspectRatio: AspectRatio;
  visualStyle?: VisualStyle;
  realisticCharacterEnabled?: boolean;
  characterPreset?: CharacterPresetId;
}) {
  return postJson<GeneratedStoryboard>('/api/ai/storyboard', params);
}

export function generateVoiceOverAi(params: {
  text: string;
  voice: Exclude<VoicePreset, 'none'>;
  style?: string;
  language: LanguageCode;
}) {
  return postJson<{ audioDataUrl: string; mimeType: string; voice: string }>('/api/ai/voiceover', params);
}

export function fetchSceneVisualImage(
  query: string,
  opts?: { excludeUrls?: string[]; preferHuman?: boolean }
) {
  return postJson<{ imageUrl: string | null; originalUrl?: string; sourceTitle?: string }>(
    '/api/media/scene-image',
    {
      query,
      excludeUrls: opts?.excludeUrls || [],
      preferHuman: Boolean(opts?.preferHuman),
    }
  );
}

export function generateBatchVideos(params: {
  niche: string;
  language: LanguageCode;
  count: number;
  aspectRatio: AspectRatio;
  style: string;
  visualStyle?: VisualStyle;
  realisticCharacterEnabled?: boolean;
  characterPreset?: CharacterPresetId;
}) {
  return postJson<BatchGeneratedResponse>('/api/ai/batch-generate', params);
}

export function generateYouTubeSeo(params: {
  topic: string;
  script: string;
  language: LanguageCode;
}) {
  return postJson<YouTubeSeoResult>('/api/ai/youtube-seo', params);
}

export function generateTrends(params: {
  niche: string;
  region: string;
  language: LanguageCode;
}) {
  return postJson<{ overview: string; topics: TrendTopicItem[] }>('/api/ai/trends', params);
}

export function analyzeCommentWithAi(params: {
  commentText: string;
  videoTitle: string;
  authorName: string;
  language: LanguageCode;
}) {
  return postJson<{
    sentiment: 'positive' | 'neutral' | 'negative';
    sentimentReason: string;
    aiReply: string;
  }>('/api/ai/comment-assistant', params);
}

export function translateContentBundle(params: {
  title: string;
  script: string;
  cta: string;
  targets: LanguageCode[];
}) {
  return postJson<{ translations: TranslationBundleItem[] }>('/api/ai/translate', params);
}

export function generateSocialTeasers(params: {
  title: string;
  summary: string;
  language: LanguageCode;
}) {
  return postJson<{ teasers: SocialTeaserItem[] }>('/api/ai/social-teasers', params);
}

export function runFlowStepAi(params: {
  stepType: string;
  niche: string;
  language: LanguageCode;
  videoCount: number;
}) {
  return postJson<{ headline: string; summary: string; items: string[] }>('/api/ai/flow-step', params);
}

export function getAudioEnhanceRecommendation(params: {
  sourceName: string;
  durationSec: number;
  peakDb: number;
  rmsDb: number;
  noiseFloorDb: number;
  snrDb: number;
  language: LanguageCode;
}) {
  return postJson<{
    noiseReduction: number;
    vocalClarity: number;
    rumbleCutHz: number;
    compression: number;
    summary: string;
  }>('/api/ai/audio-enhance-plan', params);
}

export interface SubtitleCueItem {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  highlightWord: string;
}

export function generateSubtitlesAi(params: {
  script: string;
  language: LanguageCode;
  totalDurationSec: number;
  pacing: 'fast' | 'normal' | 'cinema';
  styleName: string;
}) {
  return postJson<{
    styleTip: string;
    cues: Array<{
      startSec: number;
      endSec: number;
      text: string;
      highlightWord: string;
    }>;
  }>('/api/ai/subtitles', params);
}

export function transcribeAudioFile(params: {
  audioBase64: string;
  mimeType: string;
  language: LanguageCode;
}) {
  return postJson<{ transcript: string }>('/api/ai/transcribe-audio', params);
}

export type AutoTransitionMood = 'all' | 'cinematic' | 'energetic' | 'minimal';

export interface AutoTransitionSuggestion {
  sceneId: string;
  changeType: 'pembuka' | 'kontras-tinggi' | 'perubahan-warna' | 'tempo-cepat' | 'transisi-halus';
  changeScore: number;
  transition: TransitionType;
  transitionDuration: number;
  transitionEasing: 'smooth' | 'snappy' | 'dramatic';
  reason: string;
}

export function detectAutoTransitionsAi(params: {
  projectTitle: string;
  colorFilter: string;
  aspectRatio: AspectRatio;
  moodFilter: AutoTransitionMood;
  language: LanguageCode;
  scenes: Array<{
    sceneId: string;
    index: number;
    headline: string;
    subtitle: string;
    stickerLabel: string;
    durationSec: number;
    motion: MotionPreset;
    effect: ParticleEffect;
    avgLuminance: number;
    saturation: number;
    warmth: number;
    visualDelta: number;
    luminanceJump: number;
    colorShift: number;
  }>;
}) {
  return postJson<{
    directorSummary: string;
    detectedCuts: AutoTransitionSuggestion[];
  }>('/api/ai/auto-transitions', params);
}
