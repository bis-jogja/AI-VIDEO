import { VisualStyle, VoicePreset } from '../types/studio';

export interface VisualStyleMeta {
  id: VisualStyle;
  label: string;
  shortDesc: string;
  promptHint: string;
  accentGradient: string;
}

export const VISUAL_STYLES: VisualStyleMeta[] = [
  {
    id: 'seedance-motion',
    label: 'Gaya Seedance (Gratis)',
    shortDesc: 'Koreografi kamera halus ala Seedance, transisi sinema cair, & prompt siap salin.',
    promptHint: 'Seedance cinematic multi-shot storytelling video prompt, smooth slow dolly-in camera movement, fluid natural subject motion, golden atmospheric depth, consistent historical wardrobe and setting',
    accentGradient: 'from-cyan-500 via-indigo-500 to-fuchsia-500',
  },
  {
    id: 'ghibli',
    label: 'Studio Ghibli',
    shortDesc: 'Cat air hangat, awan lembut, dan cahaya senja puitis ala film animasi Jepang.',
    promptHint: 'Studio Ghibli hand-painted watercolor anime style, soft warm sunlight, lush sky clouds, nostalgic cinematic atmosphere',
    accentGradient: 'from-amber-400 via-emerald-400 to-sky-500',
  },
  {
    id: 'cartoon-3d',
    label: 'Realistis 3D',
    shortDesc: 'Render 3D halus, pencahayaan volumetrik dramatis, dan detail karakter hidup.',
    promptHint: 'High-detail realistic 3D animated film render, volumetric cinematic lighting, expressive depth of field, rich authentic textures',
    accentGradient: 'from-sky-500 via-indigo-500 to-violet-600',
  },
  {
    id: 'anime',
    label: 'Anime Jepang',
    shortDesc: 'Kontras cel-shading tajam, garis artistik bersih, dan kilau cahaya dramatis.',
    promptHint: 'High-budget Japanese cinematic anime style, dramatic cel-shading, crisp line art, glowing rim light',
    accentGradient: 'from-indigo-600 via-purple-500 to-rose-500',
  },
  {
    id: 'cinematic-epic',
    label: 'Sinematik Epik',
    shortDesc: 'Nuansa film sejarah layar lebar dengan kontras emas-biru dan bingkai epik.',
    promptHint: 'Epic historical cinematic widescreen film still, dramatic golden hour shafts of light, grand ancient atmosphere, 35mm anamorphic depth',
    accentGradient: 'from-amber-600 via-orange-500 to-slate-800',
  },
  {
    id: 'illustration-2d',
    label: 'Kartun 2D',
    shortDesc: 'Gaya kartun 2D bergaris tinta bersih dan palet warna buku cerita yang hidup.',
    promptHint: '2D stylized cartoon storybook illustration, crisp ink linework, warm vibrant gouache palette, expressive historical composition',
    accentGradient: 'from-orange-500 via-rose-500 to-amber-400',
  },
  {
    id: 'realistic',
    label: 'Live-Action',
    shortDesc: 'Nuansa film dokumenter nyata dengan kedalaman warna alami.',
    promptHint: 'Photorealistic live-action cinematic film frame, 35mm lens depth of field, natural lighting, authentic textures and people',
    accentGradient: 'from-slate-700 via-amber-600 to-stone-500',
  },
  {
    id: 'nusantara-fantasy',
    label: 'Fantasi Nusantara',
    shortDesc: 'Nuansa emas hangat, siluet mistis, dan atmosfer legenda epik Nusantara.',
    promptHint: 'Atmospheric Indonesian heritage fantasy illustration, golden lantern glow, mystical mist, ornate silhouettes',
    accentGradient: 'from-amber-600 via-yellow-500 to-emerald-600',
  },
  {
    id: 'claymation',
    label: 'Stop-Motion Clay',
    shortDesc: 'Tekstur miniatur hangat dengan ritme bingkai klasik stop-motion.',
    promptHint: 'Handcrafted claymation stop-motion diorama, tactile matte textures, miniature studio spotlighting',
    accentGradient: 'from-teal-500 via-emerald-400 to-amber-300',
  },
  {
    id: 'standard',
    label: 'Alami / Standar',
    shortDesc: 'Tampilan bersih tanpa filter gaya tambahan.',
    promptHint: 'Clean balanced visual composition, natural colors',
    accentGradient: 'from-slate-600 to-indigo-600',
  },
];

export interface VoicePresetMeta {
  id: VoicePreset;
  label: string;
  desc: string;
  stylePrompt: string;
}

export const VOICE_PRESETS: VoicePresetMeta[] = [
  {
    id: 'Kore',
    label: 'Kore — Wanita Hangat',
    desc: 'Jelas, lembut, cocok untuk kisah inspiratif & edukasi.',
    stylePrompt: 'Warm, clear, expressive storyteller narrator speaking naturally',
  },
  {
    id: 'Charon',
    label: 'Charon — Pria Dokumenter',
    desc: 'Berwibawa, tenang, cocok untuk kisah sejarah & dokumenter.',
    stylePrompt: 'Deep, calm, authoritative documentary narrator speaking clearly',
  },
  {
    id: 'Puck',
    label: 'Puck — Pria Energik',
    desc: 'Aktif dan bersahabat untuk Shorts, Reels, dan fakta cepat.',
    stylePrompt: 'Engaging, friendly, lively storytelling host speaking naturally',
  },
  {
    id: 'Zephyr',
    label: 'Zephyr — Wanita Ramah',
    desc: 'Ringan dan mudah diikuti untuk tutorial & narasi santai.',
    stylePrompt: 'Bright, approachable, articulate narrator speaking smoothly',
  },
  {
    id: 'Fenrir',
    label: 'Fenrir — Pria Epik',
    desc: 'Dramatis dan penuh penghayatan untuk legenda & kisah besar.',
    stylePrompt: 'Dramatic, soulful epic storyteller narrator with measured pacing',
  },
  {
    id: 'none',
    label: 'Tanpa Voice-Over',
    desc: 'Hanya subtitle & musik latar.',
    stylePrompt: '',
  },
];

export function getVisualStyleMeta(style?: VisualStyle): VisualStyleMeta {
  return VISUAL_STYLES.find((s) => s.id === style) || VISUAL_STYLES[0];
}

export function getVoicePresetMeta(preset?: VoicePreset): VoicePresetMeta {
  return VOICE_PRESETS.find((v) => v.id === preset) || VOICE_PRESETS[0];
}
