export type LanguageCode = 'id' | 'jv' | 'su' | 'min' | 'ban' | 'bug' | 'en';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';
export type ExportResolution = '720p' | '1080p' | '1440p' | '2160p';
export type ColorFilter = 'natural' | 'warm-cinema' | 'cool-noir' | 'vintage' | 'hdr-crisp' | 'high-contrast';
export type SoundtrackPreset = 'none' | 'ambient-pad' | 'lofi-calm' | 'upbeat-synth' | 'cinematic-drone';
export type TextAnimation = 'fade' | 'slide-up' | 'typewriter' | 'zoom-pop' | 'bounce' | 'none';
export type TransitionType =
  | 'fade'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'flash'
  | 'cut'
  | 'wipe-left'
  | 'wipe-circle'
  | 'spin-zoom'
  | 'whip-pan'
  | 'glitch-split'
  | 'light-leak'
  | 'cinema-curtain'
  | 'blur-dissolve';
export type TransitionEasing = 'smooth' | 'snappy' | 'dramatic';
export type ParticleEffect = 'none' | 'orbs' | 'confetti' | 'rays' | 'rain' | 'grain';
export type MotionPreset = 'ken-burns' | 'pan-right' | 'pan-left' | 'pulse' | 'shake' | 'static';
export type VisualStyle =
  | 'seedance-motion'
  | 'ghibli'
  | 'cartoon-3d'
  | 'anime'
  | 'cinematic-epic'
  | 'illustration-2d'
  | 'realistic'
  | 'nusantara-fantasy'
  | 'claymation'
  | 'standard';
export type VoicePreset = 'none' | 'Kore' | 'Charon' | 'Puck' | 'Zephyr' | 'Fenrir';
export type VisualBackdrop =
  | 'cave-desert'
  | 'mountain-sky'
  | 'nature-forest'
  | 'ocean-horizon'
  | 'city-night'
  | 'historic-ruins'
  | 'spiritual-light'
  | 'cozy-room';
export type CharacterPresetId =
  | 'pemuda-kahfi'
  | 'pahlawan-nusantara'
  | 'pengembara-gurun'
  | 'narator-modern';
export type SocialPlatform =
  | 'YouTube'
  | 'YouTube Shorts'
  | 'TikTok'
  | 'Instagram Reels'
  | 'Facebook Reels'
  | 'X';

export interface SceneItem {
  id: string;
  headline: string;
  subtitle: string;
  durationSec: number;
  bgType: 'image' | 'gradient' | 'custom' | 'video';
  bgImage: string;
  bgVideoUrl?: string;
  bgColorA: string;
  bgColorB: string;
  textColor: string;
  accentColor: string;
  fontSize: number;
  textAnimation: TextAnimation;
  transition: TransitionType;
  transitionDuration?: number;
  transitionEasing?: TransitionEasing;
  effect: ParticleEffect;
  motion: MotionPreset;
  speed: number;
  overlayOpacity: number;
  keyframeScaleStart: number;
  keyframeScaleEnd: number;
  keyframeYOffset: number;
  stickerLabel: string;
  narration?: string;
  voiceOverUrl?: string;
  voicePreset?: VoicePreset;
  visualStyle?: VisualStyle;
  visualBackdrop?: VisualBackdrop;
  visualPrompt?: string;
  visualSearchQuery?: string;
  realisticCharacterEnabled?: boolean;
  characterPreset?: CharacterPresetId;
}

export interface StudioProject {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: number;
  status: 'draft' | 'ready' | 'published';
  soundtrackPreset: SoundtrackPreset;
  colorFilter: ColorFilter;
  language: LanguageCode;
  thumbnailImage: string;
  copyrightSafe: boolean;
  durationSec: number;
  scenes: SceneItem[];
  tags: string[];
  visualStyle?: VisualStyle;
  voicePreset?: VoicePreset;
  voiceVolume?: number;
  realisticCharacterEnabled?: boolean;
  characterPreset?: CharacterPresetId;
  updatedAtIso?: string;
}

export interface ScheduledPost {
  id: string;
  ownerId: string;
  title: string;
  platform: SocialPlatform;
  scheduledAt: string;
  timezone: 'WIB' | 'WITA' | 'WIT';
  caption: string;
  hashtags: string;
  status: 'scheduled' | 'published' | 'draft';
  optimalSlot: boolean;
}

export interface AbTest {
  id: string;
  ownerId: string;
  name: string;
  variantATitle: string;
  variantBTitle: string;
  variantAColor: string;
  variantBColor: string;
  impressionsA: number;
  clicksA: number;
  impressionsB: number;
  clicksB: number;
  status: 'running' | 'completed';
}

export interface CommentEntry {
  id: string;
  ownerId: string;
  videoTitle: string;
  authorName: string;
  commentText: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  sentimentReason: string;
  aiReply: string;
  status: 'pending' | 'replied';
}

export interface FlowStep {
  id: string;
  type: 'trend' | 'batch' | 'translate' | 'copyright' | 'seo' | 'social';
  label: string;
  enabled: boolean;
}

export interface FlowWorkflow {
  id: string;
  ownerId: string;
  name: string;
  niche: string;
  language: LanguageCode;
  videoCount: number;
  steps: FlowStep[];
  lastRunSummary: string;
  status: 'idle' | 'completed';
}

export type ActiveWorkspace =
  | 'overview'
  | 'editor'
  | 'render-queue'
  | 'ai-studio'
  | 'flow'
  | 'youtube'
  | 'schedule';

export interface YouTubeSeoResult {
  titles: Array<{ title: string; angle: string; hookStrength: string }>;
  description: string;
  tags: string[];
  thumbnailIdeas: Array<{ headline: string; visualComposition: string; contrastTip: string }>;
  copyrightNotes: string[];
  monetizationChecklist: Array<{ item: string; status: 'aman' | 'perhatian'; advice: string }>;
}

export interface TrendTopicItem {
  topic: string;
  format: string;
  audienceHook: string;
  whyNow: string;
  bestUploadWindow: string;
}

export interface SocialTeaserItem {
  platform: SocialPlatform;
  hook: string;
  caption: string;
  hashtags: string;
}

export interface TranslationBundleItem {
  language: LanguageCode;
  label: string;
  title: string;
  script: string;
  cta: string;
}

const ASSET_BASE = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
const assetUrl = (p: string) => `${ASSET_BASE}/${p.replace(/^\/+/, '')}`;

export const STUDIO_MEDIA = [
  {
    id: 'jakarta',
    label: 'Jakarta Senja',
    url: assetUrl('src/assets/images/studio_hero_jakarta_1797943251218.jpg'),
    accent: '#f59e0b',
    bgA: '#1e293b',
    bgB: '#7c2d12',
  },
  {
    id: 'bali',
    label: 'Sawah Bali Pagi',
    url: assetUrl('src/assets/images/studio_scene_nature_1797943249791.jpg'),
    accent: '#10b981',
    bgA: '#064e3b',
    bgB: '#1e293b',
  },
  {
    id: 'studio',
    label: 'Meja Sutradara',
    url: assetUrl('src/assets/images/studio_scene_tech_1797943251102.jpg'),
    accent: '#6366f1',
    bgA: '#0f172a',
    bgB: '#312e81',
  },
  {
    id: 'raja-ampat',
    label: 'Raja Ampat',
    url: assetUrl('src/assets/images/studio_scene_ocean_1797943252203.jpg'),
    accent: '#06b6d4',
    bgA: '#083344',
    bgB: '#0f172a',
  },
  {
    id: 'kuliner',
    label: 'Kuliner Nusantara',
    url: assetUrl('src/assets/images/studio_scene_culinary_1797943254071.jpg'),
    accent: '#f97316',
    bgA: '#431407',
    bgB: '#1c1917',
  },
];
