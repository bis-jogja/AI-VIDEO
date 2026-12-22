import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';

const LANG_NAMES: Record<string, string> = {
  id: 'Bahasa Indonesia',
  jv: 'Basa Jawa (natural polite ngoko/krama sesuai konteks)',
  su: 'Basa Sunda (natural ramah)',
  min: 'Baso Minangkabau',
  ban: 'Basa Bali',
  bug: 'Basa Ugi (Bugis)',
  en: 'English',
};

function sanitizeString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function getLangName(code: unknown): string {
  const key = sanitizeString(code, 10, 'id');
  return LANG_NAMES[key] || LANG_NAMES.id;
}

async function runStructuredJson<T>(
  prompt: string,
  systemInstruction: string,
  schema: Record<string, unknown>
): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY belum tersedia di server. Silakan periksa panel Settings > Secrets.');
  }

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Model tidak mengembalikan output teks.');
  }
  return JSON.parse(raw) as T;
}

function handleApiError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses permintaan AI.';
  console.error('API Error:', message);
  const status = message.includes('429') ? 429 : message.includes('API_KEY') ? 503 : 500;
  res.status(status).json({ error: message });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, modelConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/storyboard', async (req: Request, res: Response) => {
  try {
    const topic = sanitizeString(req.body?.topic, 300);
    const language = getLangName(req.body?.language);
    const sceneCount = Math.min(8, Math.max(3, Number(req.body?.sceneCount) || 5));
    const tone = sanitizeString(req.body?.tone, 100, 'edukatif dan sinematik');
    const aspectRatio = sanitizeString(req.body?.aspectRatio, 10, '16:9');

    if (!topic) {
      res.status(400).json({ error: 'Topik video wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Buatkan storyboard animasi & video siap edit untuk topik: "${topic}". Jumlah adegan: ${sceneCount}. Bahasa: ${language}. Gaya/tone: ${tone}. Rasio: ${aspectRatio}. Pastikan konten orisinal, aman hak cipta YouTube, dan kuat mempertahankan retensi penonton.`,
      'Anda adalah sutradara video, penulis skrip YouTube, dan desainer motion graphics Indonesia. Gunakan bahasa alami, ringkas, tajam, dan siap masuk timeline editor.',
      {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          copyrightNotes: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                headline: { type: 'string' },
                subtitle: { type: 'string' },
                durationSec: { type: 'integer' },
                mediaIndex: { type: 'integer' },
                textAnimation: { type: 'string', enum: ['fade', 'slide-up', 'typewriter', 'zoom-pop', 'bounce'] },
                transition: { type: 'string', enum: ['fade', 'slide-left', 'slide-right', 'zoom', 'flash'] },
                effect: { type: 'string', enum: ['none', 'orbs', 'confetti', 'rays', 'rain', 'grain'] },
                motion: { type: 'string', enum: ['ken-burns', 'pan-right', 'pan-left', 'pulse', 'static'] },
                stickerLabel: { type: 'string' },
              },
              required: [
                'headline',
                'subtitle',
                'durationSec',
                'mediaIndex',
                'textAnimation',
                'transition',
                'effect',
                'motion',
                'stickerLabel',
              ],
            },
          },
        },
        required: ['title', 'description', 'tags', 'copyrightNotes', 'scenes'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/batch-generate', async (req: Request, res: Response) => {
  try {
    const niche = sanitizeString(req.body?.niche, 240);
    const language = getLangName(req.body?.language);
    const count = Math.min(20, Math.max(2, Number(req.body?.count) || 10));
    const aspectRatio = sanitizeString(req.body?.aspectRatio, 10, '9:16');
    const style = sanitizeString(req.body?.style, 80, 'edukatif cepat');

    if (!niche) {
      res.status(400).json({ error: 'Niche atau tema utama wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Buatkan tepat ${count} ide dan blueprint video berbeda dalam sekali jalan untuk niche "${niche}". Bahasa: ${language}. Format rasio: ${aspectRatio}. Gaya: ${style}. Setiap item harus punya hook 3 detik, judul menarik tanpa clickbait melanggar kebijakan YouTube, 3 adegan inti (headline & subtitle singkat), tags relevan, dan slot jam unggah terbaik WIB.`,
      'Anda adalah produser konten massal profesional. Hasilkan daftar proyek video yang bervariasi, orisinal, aman monetisasi YouTube, dan mudah langsung diedit atau dijadwalkan.',
      {
        type: 'object',
        properties: {
          batchSummary: { type: 'string' },
          videos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                hook: { type: 'string' },
                description: { type: 'string' },
                bestUploadTime: { type: 'string' },
                mediaIndex: { type: 'integer' },
                tags: { type: 'array', items: { type: 'string' } },
                scenes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      headline: { type: 'string' },
                      subtitle: { type: 'string' },
                      durationSec: { type: 'integer' },
                    },
                    required: ['headline', 'subtitle', 'durationSec'],
                  },
                },
              },
              required: ['title', 'hook', 'description', 'bestUploadTime', 'mediaIndex', 'tags', 'scenes'],
            },
          },
        },
        required: ['batchSummary', 'videos'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/youtube-seo', async (req: Request, res: Response) => {
  try {
    const topic = sanitizeString(req.body?.topic, 300);
    const script = sanitizeString(req.body?.script, 2000);
    const language = getLangName(req.body?.language);

    if (!topic) {
      res.status(400).json({ error: 'Judul atau topik video wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Analisis dan optimasi SEO YouTube untuk topik: "${topic}". Konteks skrip: "${script || 'belum diisi'}". Bahasa: ${language}. Berikan 5 judul alternatif terbaik, deskripsi SEO lengkap beserta struktur timestamp, 12 tags pencarian, 3 konsep thumbnail kontras tinggi, catatan keamanan hak cipta, dan daftar periksa monetisasi YouTube.`,
      'Anda adalah spesialis strategi pertumbuhan YouTube Indonesia. Berikan rekomendasi konkret, realistis, tanpa klaim menyesatkan, ramah pedoman pengiklan YouTube.',
      {
        type: 'object',
        properties: {
          titles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                angle: { type: 'string' },
                hookStrength: { type: 'string' },
              },
              required: ['title', 'angle', 'hookStrength'],
            },
          },
          description: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          thumbnailIdeas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                headline: { type: 'string' },
                visualComposition: { type: 'string' },
                contrastTip: { type: 'string' },
              },
              required: ['headline', 'visualComposition', 'contrastTip'],
            },
          },
          copyrightNotes: { type: 'array', items: { type: 'string' } },
          monetizationChecklist: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                item: { type: 'string' },
                status: { type: 'string', enum: ['aman', 'perhatian'] },
                advice: { type: 'string' },
              },
              required: ['item', 'status', 'advice'],
            },
          },
        },
        required: ['titles', 'description', 'tags', 'thumbnailIdeas', 'copyrightNotes', 'monetizationChecklist'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/trends', async (req: Request, res: Response) => {
  try {
    const niche = sanitizeString(req.body?.niche, 200);
    const region = sanitizeString(req.body?.region, 100, 'Indonesia');
    const language = getLangName(req.body?.language);

    if (!niche) {
      res.status(400).json({ error: 'Bidang atau niche wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Berikan 6 topik konten yang berpotensi tinggi untuk niche "${niche}" di wilayah "${region}". Bahasa output: ${language}. Sertakan format yang paling cocok, hook pembuka penonton, alasan relevansi saat ini, dan jam unggah terbaik WIB.`,
      'Anda adalah analis tren media digital Asia Tenggara. Berikan sudut pandang segar, praktis, dan ramah retensi penonton tanpa berita hoaks.',
      {
        type: 'object',
        properties: {
          overview: { type: 'string' },
          topics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topic: { type: 'string' },
                format: { type: 'string' },
                audienceHook: { type: 'string' },
                whyNow: { type: 'string' },
                bestUploadWindow: { type: 'string' },
              },
              required: ['topic', 'format', 'audienceHook', 'whyNow', 'bestUploadWindow'],
            },
          },
        },
        required: ['overview', 'topics'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/comment-assistant', async (req: Request, res: Response) => {
  try {
    const commentText = sanitizeString(req.body?.commentText, 1000);
    const videoTitle = sanitizeString(req.body?.videoTitle, 140);
    const authorName = sanitizeString(req.body?.authorName, 80, 'Penonton');
    const language = getLangName(req.body?.language);

    if (!commentText) {
      res.status(400).json({ error: 'Teks komentar wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Analisis sentimen dan buatkan balasan ramah untuk komentar berikut pada video "${videoTitle || 'Video Studio'}". Penulis: ${authorName}. Komentar: "${commentText}". Bahasa balasan: ${language}.`,
      'Anda adalah asisten pengelola komunitas kreator YouTube yang hangat, empatik, singkat, dan membangun interaksi positif tanpa bahasa robotik.',
      {
        type: 'object',
        properties: {
          sentiment: { type: 'string', enum: ['positive', 'neutral', 'negative'] },
          sentimentReason: { type: 'string' },
          aiReply: { type: 'string' },
        },
        required: ['sentiment', 'sentimentReason', 'aiReply'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/translate', async (req: Request, res: Response) => {
  try {
    const title = sanitizeString(req.body?.title, 180);
    const script = sanitizeString(req.body?.script, 2000);
    const cta = sanitizeString(req.body?.cta, 200, 'Jangan lupa subscribe dan simpan video ini.');
    const targets: string[] = Array.isArray(req.body?.targets)
      ? req.body.targets.slice(0, 7).map((t: unknown) => sanitizeString(t, 10))
      : ['id', 'jv', 'su', 'min', 'ban', 'bug', 'en'];

    if (!title && !script) {
      res.status(400).json({ error: 'Judul atau naskah wajib diisi.' });
      return;
    }

    const targetDesc = targets.map((code) => `${code} (${getLangName(code)})`).join(', ');
    const data = await runStructuredJson(
      `Terjemahkan dan adaptasikan secara alami (bukan terjemahan kaku kata demi kata) konten video berikut ke bahasa: ${targetDesc}.\nJudul: ${title}\nNaskah: ${script}\nCTA: ${cta}`,
      'Anda adalah penerjemah budaya dan lokalisasi bahasa Nusantara (Indonesia, Jawa, Sunda, Minang, Bali, Bugis) dan Inggris.',
      {
        type: 'object',
        properties: {
          translations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                language: { type: 'string', enum: ['id', 'jv', 'su', 'min', 'ban', 'bug', 'en'] },
                label: { type: 'string' },
                title: { type: 'string' },
                script: { type: 'string' },
                cta: { type: 'string' },
              },
              required: ['language', 'label', 'title', 'script', 'cta'],
            },
          },
        },
        required: ['translations'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/social-teasers', async (req: Request, res: Response) => {
  try {
    const title = sanitizeString(req.body?.title, 180);
    const summary = sanitizeString(req.body?.summary, 1000);
    const language = getLangName(req.body?.language);

    if (!title) {
      res.status(400).json({ error: 'Judul video wajib diisi.' });
      return;
    }

    const data = await runStructuredJson(
      `Buatkan paket teaser media sosial untuk mempromosikan video "${title}". Ringkasan: "${summary || title}". Bahasa: ${language}. Buat untuk masing-masing platform: YouTube Shorts, TikTok, Instagram Reels, Facebook Reels, dan X.`,
      'Anda adalah manajer distribusi konten multi-platform. Sesuaikan gaya hook, panjang caption, dan tagar dengan kebiasaan tiap platform.',
      {
        type: 'object',
        properties: {
          teasers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                platform: {
                  type: 'string',
                  enum: ['YouTube Shorts', 'TikTok', 'Instagram Reels', 'Facebook Reels', 'X'],
                },
                hook: { type: 'string' },
                caption: { type: 'string' },
                hashtags: { type: 'string' },
              },
              required: ['platform', 'hook', 'caption', 'hashtags'],
            },
          },
        },
        required: ['teasers'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/audio-enhance-plan', async (req: Request, res: Response) => {
  try {
    const sourceName = sanitizeString(req.body?.sourceName, 120, 'Rekaman Vokal');
    const durationSec = Math.max(0.5, Math.min(7200, Number(req.body?.durationSec) || 5));
    const peakDb = Number(req.body?.peakDb ?? -6);
    const rmsDb = Number(req.body?.rmsDb ?? -22);
    const noiseFloorDb = Number(req.body?.noiseFloorDb ?? -42);
    const snrDb = Number(req.body?.snrDb ?? 18);
    const language = getLangName(req.body?.language);

    const data = await runStructuredJson(
      `Berdasarkan pengukuran akustik rekaman audio "${sourceName}" (durasi ${durationSec} detik, peak ${peakDb} dBFS, RMS ${rmsDb} dBFS, noise floor ${noiseFloorDb} dBFS, SNR ${snrDb} dB), tentukan pengaturan optimal pembersih bising dan penguat vokal (noiseReduction 10-95, vocalClarity 10-95, rumbleCutHz 50-150, compression 10-95) serta berikan 1-2 kalimat saran praktis dalam ${language}.`,
      'Anda adalah sound engineer mastering podcast & YouTube profesional. Rekomendasikan nilai DSP yang aman agar suara tetap alami tanpa terdengar robotik.',
      {
        type: 'object',
        properties: {
          noiseReduction: { type: 'integer' },
          vocalClarity: { type: 'integer' },
          rumbleCutHz: { type: 'integer' },
          compression: { type: 'integer' },
          summary: { type: 'string' },
        },
        required: ['noiseReduction', 'vocalClarity', 'rumbleCutHz', 'compression', 'summary'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/ai/flow-step', async (req: Request, res: Response) => {
  try {
    const stepType = sanitizeString(req.body?.stepType, 40);
    const niche = sanitizeString(req.body?.niche, 200);
    const language = getLangName(req.body?.language);
    const videoCount = Math.min(20, Math.max(1, Number(req.body?.videoCount) || 5));

    if (!niche || !stepType) {
      res.status(400).json({ error: 'Parameter alur kerja tidak lengkap.' });
      return;
    }

    const stepDescriptions: Record<string, string> = {
      trend: `Identifikasi 3 tren paling relevan untuk niche "${niche}"`,
      batch: `Rancang ringkasan ${videoCount} judul & hook video berbeda untuk "${niche}"`,
      translate: `Buat contoh adaptasi hook "${niche}" ke Bahasa Indonesia, Jawa, Sunda, dan Inggris`,
      copyright: `Berikan daftar audit singkat keamanan hak cipta & monetisasi YouTube untuk "${niche}"`,
      seo: `Buat paket kata kunci, struktur deskripsi, dan strategi thumbnail untuk "${niche}"`,
      social: `Buat jadwal distribusi teaser lintas YouTube Shorts, TikTok, dan Reels selama 7 hari untuk "${niche}"`,
    };

    const data = await runStructuredJson(
      `${stepDescriptions[stepType] || `Susun output langkah otomatisasi ${stepType} untuk ${niche}`}. Bahasa utama: ${language}. Berikan output ringkas namun langsung dapat dipakai.`,
      'Anda adalah orkestrator alur produksi konten video. Tulis poin-poin tajam, siap eksekusi.',
      {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          summary: { type: 'string' },
          items: { type: 'array', items: { type: 'string' } },
        },
        required: ['headline', 'summary', 'items'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const publicDist = fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : path.resolve(__dirname, '..', 'dist');
    app.use(express.static(publicDist));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(publicDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KarsaStudio server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
