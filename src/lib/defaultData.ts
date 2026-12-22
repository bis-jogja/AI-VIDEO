import {
  AbTest,
  CommentEntry,
  FlowWorkflow,
  ScheduledPost,
  SceneItem,
  STUDIO_MEDIA,
  StudioProject,
} from '../types/studio';

export function createDefaultScene(overrides?: Partial<SceneItem>): SceneItem {
  const media = STUDIO_MEDIA[0];
  return {
    id: `scn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    headline: 'Judul Adegan Utama',
    subtitle: 'Tambahkan narasi singkat agar penonton bertahan hingga akhir.',
    durationSec: 4,
    bgType: 'image',
    bgImage: media.url,
    bgColorA: media.bgA,
    bgColorB: media.bgB,
    textColor: '#ffffff',
    accentColor: media.accent,
    fontSize: 56,
    textAnimation: 'slide-up',
    transition: 'fade',
    effect: 'orbs',
    motion: 'ken-burns',
    speed: 1,
    overlayOpacity: 0.48,
    keyframeScaleStart: 1.0,
    keyframeScaleEnd: 1.12,
    keyframeYOffset: 0,
    stickerLabel: '',
    ...overrides,
  };
}

export function createStarterProject(ownerId = 'local'): StudioProject {
  const scenes: SceneItem[] = [
    createDefaultScene({
      id: 'scene_intro',
      headline: 'Pesona Nusantara dalam 4K',
      subtitle: 'Dari gemerlap Jakarta senja hingga ketenangan sawah Bali.',
      durationSec: 4,
      bgImage: STUDIO_MEDIA[0].url,
      accentColor: '#f59e0b',
      textAnimation: 'zoom-pop',
      transition: 'fade',
      effect: 'rays',
      motion: 'ken-burns',
      stickerLabel: 'BAB 01',
    }),
    createDefaultScene({
      id: 'scene_bali',
      headline: 'Embun Pagi di Terasering Bali',
      subtitle: 'Harmoni alam, tradisi subak, dan cahaya matahari terbit.',
      durationSec: 4,
      bgImage: STUDIO_MEDIA[1].url,
      accentColor: '#10b981',
      textAnimation: 'slide-up',
      transition: 'slide-left',
      effect: 'orbs',
      motion: 'pan-right',
      stickerLabel: 'BALI',
    }),
    createDefaultScene({
      id: 'scene_raja',
      headline: 'Laguna Biru Raja Ampat',
      subtitle: 'Keindahan bawah laut terbaik di jantung timur Indonesia.',
      durationSec: 4,
      bgImage: STUDIO_MEDIA[3].url,
      accentColor: '#06b6d4',
      textAnimation: 'fade',
      transition: 'zoom',
      effect: 'grain',
      motion: 'pan-left',
      stickerLabel: 'PAPUA BARAT',
    }),
    createDefaultScene({
      id: 'scene_cta',
      headline: 'Kuliner & Cerita Tanpa Batas',
      subtitle: 'Simpan, bagikan, dan ikuti episode perjalanan berikutnya.',
      durationSec: 4,
      bgImage: STUDIO_MEDIA[4].url,
      accentColor: '#f97316',
      textAnimation: 'typewriter',
      transition: 'flash',
      effect: 'confetti',
      motion: 'pulse',
      stickerLabel: 'SUBSCRIBE',
    }),
  ];

  return {
    id: 'proj_starter_nusantara',
    ownerId,
    title: 'Dokumenter Singkat: Pesona Nusantara 4K',
    description: 'Video sinematik 4 adegan dengan animasi teks, transisi halus, dan audio bebas hak cipta bawaan.',
    aspectRatio: '16:9',
    resolution: '1080p',
    fps: 30,
    status: 'ready',
    soundtrackPreset: 'ambient-pad',
    colorFilter: 'warm-cinema',
    language: 'id',
    thumbnailImage: STUDIO_MEDIA[1].url,
    copyrightSafe: true,
    durationSec: scenes.reduce((sum, s) => sum + s.durationSec, 0),
    scenes,
    tags: ['nusantara', 'travel indonesia', 'dokumenter 4k', 'bali', 'raja ampat'],
  };
}

export const STARTER_WORKFLOW: FlowWorkflow = {
  id: 'flow_starter_youtube',
  ownerId: 'local',
  name: 'Alur Otomatis Konten YouTube & Shorts',
  niche: 'Wisata & Kuliner Indonesia',
  language: 'id',
  videoCount: 5,
  steps: [
    { id: 'st_trend', type: 'trend', label: 'Analisis Tren Lokal', enabled: true },
    { id: 'st_batch', type: 'batch', label: 'Hasilkan Rangkaian Video', enabled: true },
    { id: 'st_translate', type: 'translate', label: 'Adaptasi Multi-Bahasa', enabled: true },
    { id: 'st_copyright', type: 'copyright', label: 'Audit Hak Cipta & Monetisasi', enabled: true },
    { id: 'st_seo', type: 'seo', label: 'Optimasi Judul & Tag SEO', enabled: true },
    { id: 'st_social', type: 'social', label: 'Paket Teaser Media Sosial', enabled: true },
  ],
  lastRunSummary: '',
  status: 'idle',
};

export const STARTER_SCHEDULES: ScheduledPost[] = [
  {
    id: 'sch_demo_1',
    ownerId: 'local',
    title: 'Pesona Nusantara 4K — Episode 1',
    platform: 'YouTube',
    scheduledAt: '2026-12-23T19:00',
    timezone: 'WIB',
    caption: 'Jelajahi sudut terbaik Indonesia mulai dari Jakarta senja hingga Raja Ampat dengan visual 4K tanpa watermark.',
    hashtags: '#PesonaIndonesia #Travel4K #Nusantara',
    status: 'scheduled',
    optimalSlot: true,
  },
  {
    id: 'sch_demo_2',
    ownerId: 'local',
    title: 'Teaser Sawah Bali Pagi',
    platform: 'YouTube Shorts',
    scheduledAt: '2026-12-24T12:00',
    timezone: 'WIB',
    caption: 'Tenangnya pagi di terasering Bali dalam 30 detik. Komen kota asalmu!',
    hashtags: '#Bali #ShortsIndonesia #AlamIndonesia',
    status: 'draft',
    optimalSlot: true,
  },
];

export const STARTER_AB_TESTS: AbTest[] = [
  {
    id: 'ab_demo_1',
    ownerId: 'local',
    name: 'Uji Judul Episode Nusantara',
    variantATitle: '5 Sudut Indonesia yang Bikin Betah Nonton Sampai Habis',
    variantBTitle: 'Dokumenter 4K: Rahasia Cahaya Pagi di Bali & Raja Ampat',
    variantAColor: '#4f46e5',
    variantBColor: '#d97706',
    impressionsA: 4200,
    clicksA: 294,
    impressionsB: 4180,
    clicksB: 389,
    status: 'running',
  },
];

export const STARTER_COMMENTS: CommentEntry[] = [
  {
    id: 'cmt_demo_1',
    ownerId: 'local',
    videoTitle: 'Dokumenter Singkat: Pesona Nusantara 4K',
    authorName: 'Rina Kusuma',
    commentText: 'Transisinya halus banget dan musiknya adem! Bikin versi Jogja sama Makassar dong kak.',
    sentiment: 'positive',
    sentimentReason: 'Apresiasi terhadap kualitas visual/musik serta permintaan episode lanjutan.',
    aiReply: 'Terima kasih banyak Kak Rina! Ide Jogja dan Makassar langsung masuk daftar episode berikutnya ya. Ditunggu!',
    status: 'pending',
  },
];

// Clearly marked starter performance curve for visual reference before live channel import
export const SAMPLE_RETENTION_DATA = [
  { detik: '0d', retensi: 100, rataRata: 100 },
  { detik: '10d', retensi: 84, rataRata: 72 },
  { detik: '30d', retensi: 71, rataRata: 58 },
  { detik: '1m', retensi: 64, rataRata: 49 },
  { detik: '2m', retensi: 59, rataRata: 43 },
  { detik: '3m', retensi: 56, rataRata: 39 },
  { detik: '4m', retensi: 52, rataRata: 35 },
  { detik: '5m', retensi: 48, rataRata: 31 },
];

export const SAMPLE_PERFORMANCE_SERIES = [
  { hari: 'Sen', tayangan: 3200, jamTonton: 145, ctr: 6.4 },
  { hari: 'Sel', tayangan: 4100, jamTonton: 190, ctr: 7.1 },
  { hari: 'Rab', tayangan: 3850, jamTonton: 172, ctr: 6.8 },
  { hari: 'Kam', tayangan: 5400, jamTonton: 256, ctr: 8.3 },
  { hari: 'Jum', tayangan: 6800, jamTonton: 318, ctr: 9.1 },
  { hari: 'Sab', tayangan: 7900, jamTonton: 374, ctr: 9.4 },
  { hari: 'Min', tayangan: 7250, jamTonton: 342, ctr: 8.9 },
];

// 7 days x 12 bi-hourly blocks (00:00 - 22:00 WIB)
export const AUDIENCE_HEATMAP_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const AUDIENCE_HEATMAP_HOURS = ['06', '08', '10', '12', '14', '16', '18', '19', '20', '21', '22'];
export const AUDIENCE_HEATMAP_VALUES: number[][] = [
  [1, 2, 3, 4, 3, 4, 5, 5, 5, 4, 2],
  [1, 2, 3, 4, 3, 3, 4, 5, 5, 4, 2],
  [1, 2, 3, 4, 3, 4, 5, 5, 4, 3, 2],
  [2, 2, 3, 4, 3, 4, 5, 5, 5, 4, 3],
  [2, 3, 3, 4, 4, 5, 5, 5, 5, 5, 4],
  [2, 3, 4, 5, 5, 5, 5, 5, 5, 5, 4],
  [2, 3, 5, 5, 5, 5, 5, 5, 4, 3, 2],
];
