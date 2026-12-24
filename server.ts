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

// Audio transcription requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
]);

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
    const visualStyle = sanitizeString(req.body?.visualStyle, 40, 'ghibli');
    const realisticCharacterEnabled = Boolean(req.body?.realisticCharacterEnabled);
    const characterPreset = sanitizeString(req.body?.characterPreset, 40, 'pemuda-kahfi');

    if (!topic) {
      res.status(400).json({ error: 'Topik video wajib diisi.' });
      return;
    }

    const styleHints: Record<string, string> = {
      'seedance-motion': 'Seedance cinematic multi-shot video prompt: smooth slow dolly-in camera movement, fluid realistic motion, atmospheric lighting continuity, authentic historical wardrobe and environment',
      ghibli: 'Studio Ghibli hand-painted watercolor anime style, warm golden sky, expressive clouds, nostalgic lighting',
      'cartoon-3d': 'High-detail realistic 3D animated film render, soft volumetric lighting, vivid depth of field, authentic textures',
      anime: 'Japanese cinematic anime cel-shaded art, crisp linework, dramatic light glow',
      'cinematic-epic': 'Epic historical cinematic widescreen film still, golden hour rays, grand ancient atmosphere, 35mm anamorphic depth',
      'illustration-2d': '2D stylized cartoon storybook illustration, crisp ink lines, warm vibrant gouache palette',
      realistic: 'Photorealistic live-action cinema film frame, natural 35mm depth of field, authentic people and environments',
      'nusantara-fantasy': 'Atmospheric Indonesian heritage fantasy art, warm golden mist, silhouettes',
      claymation: 'Handcrafted claymation stop-motion diorama, tactile studio lighting',
      standard: 'Clean natural cinematic photography',
    };
    const characterHints: Record<string, string> = {
      'pemuda-kahfi': 'Consistent realistic 3D/live-action human protagonist: young Middle Eastern man in his early 20s, accurate human facial anatomy, expressive eyes, sand-olive linen robe, simple turban, leather sash, natural human posture and motion',
      'pahlawan-nusantara': 'Consistent realistic 3D/live-action human protagonist: Indonesian historical hero in his late 20s, accurate human facial anatomy, emerald heritage tunic, gold batik sash, traditional headdress, dignified posture',
      'pengembara-gurun': 'Consistent realistic 3D/live-action human protagonist: wise traveler in his 40s, weathered authentic facial anatomy, deep indigo cloak, cream tunic, carved wooden walking staff',
      'narator-modern': 'Consistent realistic 3D/live-action human protagonist: modern documentary host in his early 30s, natural balanced human anatomy, slate charcoal tailored jacket, expressive storytelling hands',
    };
    const styleHint = styleHints[visualStyle] || styleHints.ghibli;
    const characterDirective = realisticCharacterEnabled
      ? `\nWAJIB TOKOH UTAMA MANUSIA KONSISTEN: ${characterHints[characterPreset] || characterHints['pemuda-kahfi']}. Sertakan deskripsi anatomi wajah, pakaian, ekspresi, dan aksi tokoh manusia ini di SETIAP "visualPrompt" agar tokoh konsisten hidup antar adegan.`
      : '';

    const data = await runStructuredJson(
      `Buatkan storyboard animasi & video siap edit untuk topik/cerita: "${topic}".
Jumlah adegan: ${sceneCount}. Bahasa teks & narasi suara: ${language}. Gaya penyampaian: ${tone}. Rasio: ${aspectRatio}. Gaya visual pilihan pengguna: ${visualStyle} (${styleHint}).${characterDirective}

ATURAN WAJIB agar visual BENAR-BENAR NYAMBUNG dengan isi cerita (misalnya jika topiknya "Ashabul Kahfi", setiap visual harus tentang gua kuno, pemuda beriman, padang gurun senja, anjing setia, cahaya ilahi — BUKAN pemandangan makanan atau kota modern):
- "narration": 1-2 kalimat narasi suara voice-over yang alami, hidup, dan enak diucapkan (sekitar 14-24 kata) untuk dibacakan oleh TTS pada adegan ini.
- "headline": judul singkat di layar (3-6 kata).
- "subtitle": ringkasan 1 kalimat untuk caption/subtitle di layar.
- "visualSearchQuery": 2-4 kata kunci BAHASA INGGRIS yang BERBEDA DAN SPESIFIK untuk tiap adegan pada foto/lukisan publik Wikimedia Commons. Jika cerita melibatkan tokoh manusia (seperti Ashabul Kahfi, sahabat, sejarah raja/tokoh), WAJIB sertakan subjek manusia/lukisan bersejarah pada sebagian besar adegan dan JANGAN ulang kata kunci yang sama antar adegan (contoh bervariasi: "seven sleepers cave painting", "desert travelers robes sunset", "ancient stone cave sunlight", "bedouin men campfire night", "old oil painting sleeping youth"). Hindari kata abstrak seperti "concept", "story", "background".
- "visualPrompt": prompt video/gambar realistis bahasa Inggris yang spesifik dan siap pakai untuk Seedance/AI Video, berisi: [jenis shot kamera berbeda per adegan: wide/medium/close-up/low-angle] + [deskripsi fisik tokoh manusia utama yang konsisten (pakaian, ekspresi, tindakan)] + [latar lokasi] + [gerakan kamera halus] + gaya "${styleHint}".
- "visualBackdrop": pilih SATU kategori latar artistik paling sesuai isi adegan: "cave-desert" | "mountain-sky" | "nature-forest" | "ocean-horizon" | "city-night" | "historic-ruins" | "spiritual-light" | "cozy-room".
- "bgColorA", "bgColorB", "accentColor": kode warna hex (#RRGGBB) harmonis yang menggambarkan suasana adegan ini.
- "durationSec": durasi estimasi (6-10 detik agar cukup untuk narasi suara).`,
      'Anda adalah sutradara video dokumenter & animasi senior Indonesia. Pastikan setiap adegan memiliki visual, warna, dan narasi suara yang 100% relevan dengan topik cerita, orisinal, aman hak cipta YouTube, dan kuat mempertahankan retensi penonton.',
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
                narration: { type: 'string' },
                visualSearchQuery: { type: 'string' },
                visualPrompt: { type: 'string' },
                visualBackdrop: {
                  type: 'string',
                  enum: [
                    'cave-desert',
                    'mountain-sky',
                    'nature-forest',
                    'ocean-horizon',
                    'city-night',
                    'historic-ruins',
                    'spiritual-light',
                    'cozy-room',
                  ],
                },
                bgColorA: { type: 'string' },
                bgColorB: { type: 'string' },
                accentColor: { type: 'string' },
                durationSec: { type: 'integer' },
                mediaIndex: { type: 'integer' },
                textAnimation: { type: 'string', enum: ['fade', 'slide-up', 'typewriter', 'zoom-pop', 'bounce'] },
                transition: {
                  type: 'string',
                  enum: [
                    'fade',
                    'slide-left',
                    'slide-right',
                    'zoom',
                    'flash',
                    'wipe-left',
                    'wipe-circle',
                    'cinema-curtain',
                    'light-leak',
                    'blur-dissolve',
                  ],
                },
                effect: { type: 'string', enum: ['none', 'orbs', 'confetti', 'rays', 'rain', 'grain'] },
                motion: { type: 'string', enum: ['ken-burns', 'pan-right', 'pan-left', 'pulse', 'static'] },
                stickerLabel: { type: 'string' },
              },
              required: [
                'headline',
                'subtitle',
                'narration',
                'visualSearchQuery',
                'visualPrompt',
                'visualBackdrop',
                'bgColorA',
                'bgColorB',
                'accentColor',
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

app.post('/api/ai/voiceover', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY belum tersedia di server. Silakan periksa panel Settings > Secrets.');
    }
    const text = sanitizeString(req.body?.text, 700);
    const voiceRaw = sanitizeString(req.body?.voice, 24, 'Kore');
    const style = sanitizeString(
      req.body?.style,
      160,
      'Warm, clear, expressive storyteller narrator speaking naturally'
    );
    const langCode = sanitizeString(req.body?.language, 10, 'id');
    const allowedVoices = new Set(['Kore', 'Charon', 'Puck', 'Zephyr', 'Fenrir']);
    const voice = allowedVoices.has(voiceRaw) ? voiceRaw : 'Kore';
    const ttsLang = langCode === 'en' ? 'en-US' : 'id-ID';

    if (!text) {
      res.status(400).json({ error: 'Teks narasi voice-over tidak boleh kosong.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: ttsLang,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Model suara tidak mengembalikan data audio.' });
      return;
    }
    const mimeType = audio.mime_type || 'audio/wav';
    res.json({
      audioDataUrl: `data:${mimeType};base64,${audio.data}`,
      mimeType,
      voice,
    });
  } catch (error) {
    handleApiError(res, error);
  }
});

const ALLOWED_MEDIA_HOSTS = new Set(['upload.wikimedia.org', 'commons.wikimedia.org']);

app.post('/api/media/scene-image', async (req: Request, res: Response) => {
  try {
    const query = sanitizeString(req.body?.query, 120);
    const preferHuman = Boolean(req.body?.preferHuman);
    const excludeSet = new Set<string>(
      Array.isArray(req.body?.excludeUrls)
        ? req.body.excludeUrls
            .filter((u: unknown): u is string => typeof u === 'string')
            .map((u: string) => u.trim())
            .slice(0, 80)
        : []
    );
    if (!query) {
      res.json({ imageUrl: null, sourceTitle: '' });
      return;
    }

    const apiUrl = new URL('https://commons.wikimedia.org/w/api.php');
    apiUrl.searchParams.set('action', 'query');
    apiUrl.searchParams.set('format', 'json');
    apiUrl.searchParams.set('generator', 'search');
    apiUrl.searchParams.set('gsrnamespace', '6'); // File namespace
    apiUrl.searchParams.set('gsrlimit', '20');
    apiUrl.searchParams.set('gsrsearch', `${query} filetype:bitmap`);
    apiUrl.searchParams.set('prop', 'imageinfo');
    apiUrl.searchParams.set('iiprop', 'url|size|mime');
    apiUrl.searchParams.set('iiurlwidth', '1280');

    const upstream = await fetch(apiUrl.toString(), {
      headers: {
        'User-Agent': 'CelengKontenStudio/1.0 (https://celeng-konten.app; creator-video-studio)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      res.json({ imageUrl: null, sourceTitle: '' });
      return;
    }

    const json = (await upstream.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              width?: number;
              height?: number;
              mime?: string;
            }>;
          }
        >;
      };
    };

    const pages = Object.values(json.query?.pages || {});
    const badWords = /diagram|chart|map|logo|icon|coat of arms|flag|stamp|coin|manuscript|text|scan|document|table|floorplan|sketch/i;
    const humanWords = /man|men|woman|women|person|people|youth|boy|girl|traveler|pilgrim|sleepers|portrait|warrior|scholar|king|shepherd|bedouin|painting|fresco|mural|figure/i;

    const candidates = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info) return null;
        const mime = info.mime || '';
        if (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp')) {
          return null;
        }
        const title = p.title || '';
        if (badWords.test(title)) return null;
        const w = info.width || 0;
        const h = info.height || 0;
        if (w < 500 || h < 320) return null;
        const ratio = w / h;
        if (ratio < 0.5 || ratio > 2.6) return null;
        const rawUrl = info.thumburl || info.url || '';
        if (!rawUrl.startsWith('https://')) return null;
        try {
          const parsed = new URL(rawUrl);
          if (!ALLOWED_MEDIA_HOSTS.has(parsed.hostname)) return null;
        } catch {
          return null;
        }
        const proxiedUrl = `/api/media/proxy?url=${encodeURIComponent(rawUrl)}`;
        if (excludeSet.has(rawUrl) || excludeSet.has(proxiedUrl)) return null;

        let score = Math.min(w, 2000) / 1000 + (ratio >= 1.15 && ratio <= 2.0 ? 1.5 : 0.4);
        if (preferHuman && humanWords.test(title)) {
          score += 2.2;
        }
        return {
          title,
          rawUrl,
          proxiedUrl,
          score,
        };
      })
      .filter((x): x is { title: string; rawUrl: string; proxiedUrl: string; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score);

    const best = candidates[0];
    if (!best) {
      res.json({ imageUrl: null, sourceTitle: '' });
      return;
    }

    res.json({ imageUrl: best.proxiedUrl, originalUrl: best.rawUrl, sourceTitle: best.title });
  } catch (err) {
    console.warn('Scene image lookup error:', err instanceof Error ? err.message : err);
    res.json({ imageUrl: null, sourceTitle: '' });
  }
});

app.get('/api/media/proxy', async (req: Request, res: Response) => {
  try {
    const target = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!target) {
      res.status(400).send('Missing url');
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(target);
    } catch {
      res.status(400).send('Invalid url');
      return;
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_MEDIA_HOSTS.has(parsed.hostname)) {
      res.status(403).send('Host not allowed');
      return;
    }

    const upstream = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'CelengKontenStudio/1.0 (https://celeng-konten.app; creator-video-studio)',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      res.status(upstream.status).send('Image fetch failed');
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      res.status(415).send('Unsupported content type');
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buffer);
  } catch {
    res.status(502).send('Proxy error');
  }
});

app.post('/api/ai/batch-generate', async (req: Request, res: Response) => {
  try {
    const niche = sanitizeString(req.body?.niche, 240);
    const language = getLangName(req.body?.language);
    const count = Math.min(20, Math.max(2, Number(req.body?.count) || 10));
    const aspectRatio = sanitizeString(req.body?.aspectRatio, 10, '9:16');
    const style = sanitizeString(req.body?.style, 80, 'edukatif cepat');
    const visualStyle = sanitizeString(req.body?.visualStyle, 40, 'ghibli');
    const realisticCharacterEnabled = Boolean(req.body?.realisticCharacterEnabled);
    const characterPreset = sanitizeString(req.body?.characterPreset, 40, 'pemuda-kahfi');

    if (!niche) {
      res.status(400).json({ error: 'Niche atau tema utama wajib diisi.' });
      return;
    }

    const styleHints: Record<string, string> = {
      'seedance-motion': 'Seedance cinematic multi-shot video prompt: smooth slow dolly-in camera movement, fluid realistic motion, atmospheric lighting continuity, authentic historical wardrobe and environment',
      ghibli: 'Studio Ghibli hand-painted watercolor anime style, warm golden sky, expressive clouds, nostalgic lighting',
      'cartoon-3d': 'High-detail realistic 3D animated film render, soft volumetric lighting, vivid depth of field, authentic textures',
      anime: 'Japanese cinematic anime cel-shaded art, crisp linework, dramatic light glow',
      'cinematic-epic': 'Epic historical cinematic widescreen film still, golden hour rays, grand ancient atmosphere, 35mm anamorphic depth',
      'illustration-2d': '2D stylized cartoon storybook illustration, crisp ink lines, warm vibrant gouache palette',
      realistic: 'Photorealistic live-action cinema film frame, natural 35mm depth of field, authentic people and environments',
      'nusantara-fantasy': 'Atmospheric Indonesian heritage fantasy art, warm golden mist, silhouettes',
      claymation: 'Handcrafted claymation stop-motion diorama, tactile studio lighting',
      standard: 'Clean natural cinematic photography',
    };
    const characterHints: Record<string, string> = {
      'pemuda-kahfi': 'Consistent realistic 3D/live-action human protagonist: young Middle Eastern man in his early 20s, accurate human facial anatomy, expressive eyes, sand-olive linen robe, simple turban, leather sash, natural human posture and motion',
      'pahlawan-nusantara': 'Consistent realistic 3D/live-action human protagonist: Indonesian historical hero in his late 20s, accurate human facial anatomy, emerald heritage tunic, gold batik sash, traditional headdress, dignified posture',
      'pengembara-gurun': 'Consistent realistic 3D/live-action human protagonist: wise traveler in his 40s, weathered authentic facial anatomy, deep indigo cloak, cream tunic, carved wooden walking staff',
      'narator-modern': 'Consistent realistic 3D/live-action human protagonist: modern documentary host in his early 30s, natural balanced human anatomy, slate charcoal tailored jacket, expressive storytelling hands',
    };
    const styleHint = styleHints[visualStyle] || styleHints.ghibli;
    const characterDirective = realisticCharacterEnabled
      ? `\nWAJIB TOKOH UTAMA MANUSIA KONSISTEN: ${characterHints[characterPreset] || characterHints['pemuda-kahfi']}. Sertakan deskripsi anatomi manusia, pakaian, ekspresi, dan aksi tokoh utama ini pada SETIAP "visualPrompt", dan arahkan "visualSearchQuery" ke foto/lukisan tokoh manusia yang relevan.`
      : '';

    const data = await runStructuredJson(
      `Buatkan tepat ${count} ide dan blueprint video berbeda dalam sekali jalan untuk niche/tema: "${niche}".
Bahasa: ${language}. Format rasio: ${aspectRatio}. Gaya narasi: ${style}. Gaya visual AI pilihan pengguna: ${visualStyle} (${styleHint}).${characterDirective}

ATURAN WAJIB agar setiap adegan BENAR-BENAR NYAMBUNG dengan narasi sejarah atau kisah (contoh: untuk kisah Ashabul Kahfi atau sejarah Islam/Nusantara, visual harus bertema gua kuno, gurun senja, reruntuhan batu sejarah, cahaya spiritual, langit malam berbintang — BUKAN makanan atau kota modern acak):
- Setiap video memiliki hook 3 detik, judul menarik tanpa clickbait melanggar kebijakan YouTube, deskripsi singkat, tags relevan, slot jam unggah terbaik WIB, dan 3 adegan inti.
- Untuk setiap adegan sertakan:
  - "headline": judul singkat layar (3-6 kata).
  - "subtitle": ringkasan 1 kalimat caption.
  - "narration": 1-2 kalimat narasi suara alami untuk dibacakan voice-over (sekitar 12-20 kata).
  - "visualSearchQuery": 2-4 kata kunci BAHASA INGGRIS spesifik dan BERBEDA antar setiap adegan pada foto/lukisan publik Wikimedia Commons. Jika cerita melibatkan manusia (seperti Ashabul Kahfi), sertakan subjek manusia/lukisan bersejarah yang bervariasi (contoh: "seven sleepers cave painting", "desert travelers robes sunset", "ancient cave sunlight", "bedouin men night campfire").
  - "visualPrompt": prompt video realistis bahasa Inggris siap pakai untuk Seedance/AI Video, berisi jenis shot kamera berbeda + deskripsi fisik tokoh manusia utama yang konsisten (pakaian, ekspresi, aksi) + latar + gerakan kamera halus + gaya "${styleHint}".
  - "visualBackdrop": pilih SATU kategori latar artistik paling sesuai: "cave-desert" | "mountain-sky" | "nature-forest" | "ocean-horizon" | "city-night" | "historic-ruins" | "spiritual-light" | "cozy-room".
  - "bgColorA", "bgColorB", "accentColor": kode warna hex (#RRGGBB) harmonis sesuai suasana cerita adegan.
  - "durationSec": 5 hingga 8 detik.`,
      'Anda adalah produser konten sejarah, edukasi, dan animasi profesional Indonesia. Pastikan setiap visual, palet warna, backdrop, dan narasi 100% selaras dengan topik cerita pengguna, orisinal, aman monetisasi YouTube, dan mudah langsung diedit atau dirender.',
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
                      narration: { type: 'string' },
                      visualSearchQuery: { type: 'string' },
                      visualPrompt: { type: 'string' },
                      visualBackdrop: {
                        type: 'string',
                        enum: [
                          'cave-desert',
                          'mountain-sky',
                          'nature-forest',
                          'ocean-horizon',
                          'city-night',
                          'historic-ruins',
                          'spiritual-light',
                          'cozy-room',
                        ],
                      },
                      bgColorA: { type: 'string' },
                      bgColorB: { type: 'string' },
                      accentColor: { type: 'string' },
                      durationSec: { type: 'integer' },
                    },
                    required: [
                      'headline',
                      'subtitle',
                      'narration',
                      'visualSearchQuery',
                      'visualPrompt',
                      'visualBackdrop',
                      'bgColorA',
                      'bgColorB',
                      'accentColor',
                      'durationSec',
                    ],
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

app.post('/api/ai/subtitles', async (req: Request, res: Response) => {
  try {
    const script = sanitizeString(req.body?.script, 4000);
    const language = getLangName(req.body?.language);
    const totalDurationSec = Math.min(600, Math.max(4, Number(req.body?.totalDurationSec) || 20));
    const pacing = sanitizeString(req.body?.pacing, 20, 'normal');
    const styleName = sanitizeString(req.body?.styleName, 60, 'Hormozi Pop');

    if (!script) {
      res.status(400).json({ error: 'Naskah atau transkrip audio wajib diisi terlebih dahulu.' });
      return;
    }

    const pacingGuide =
      pacing === 'fast'
        ? 'Potongan sangat cepat (2-4 kata per baris, ritme Shorts/TikTok).'
        : pacing === 'cinema'
          ? 'Potongan santai dan rapi (6-10 kata per baris, ritme dokumenter/YouTube).'
          : 'Potongan seimbang (4-7 kata per baris, mudah dibaca di layar ponsel dan desktop).';

    const data = await runStructuredJson(
      `Ubah naskah berikut menjadi daftar cue subtitle berwaktu (berurutan, tidak saling tumpang tindih, mulai dari 0 detik hingga sekitar ${totalDurationSec} detik) untuk gaya teks dinamis "${styleName}". Bahasa output: ${language}. ${pacingGuide}\n\nPilih 1 kata kunci paling kuat di setiap baris sebagai highlightWord (harus ada di dalam teks baris tersebut). Sertakan catatan gaya singkat (styleTip).\n\nNaskah:\n"""\n${script}\n"""`,
      'Anda adalah editor subtitle dan motion typography profesional untuk YouTube, Reels, dan TikTok Indonesia. Buat jeda waktu yang realistis sesuai kecepatan baca alami penonton.',
      {
        type: 'object',
        properties: {
          styleTip: { type: 'string' },
          cues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                startSec: { type: 'number' },
                endSec: { type: 'number' },
                text: { type: 'string' },
                highlightWord: { type: 'string' },
              },
              required: ['startSec', 'endSec', 'text', 'highlightWord'],
            },
          },
        },
        required: ['styleTip', 'cues'],
      }
    );

    res.json(data);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post(
  '/api/ai/transcribe-audio',
  express.json({ limit: '12mb' }),
  async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY belum tersedia di server. Silakan periksa panel Settings > Secrets.');
      }
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
      const rawMime = sanitizeString(req.body?.mimeType, 40, 'audio/mp3').toLowerCase();
      const mimeType = rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a' ? 'audio/mp4' : rawMime;
      const language = getLangName(req.body?.language);

      if (!audioBase64) {
        res.status(400).json({ error: 'Data file audio tidak ditemukan.' });
        return;
      }
      if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
        res.status(400).json({ error: 'Format audio tidak didukung. Gunakan MP3, WAV, WebM, OGG, atau M4A.' });
        return;
      }
      if (audioBase64.length > 10_500_000) {
        res.status(413).json({ error: 'Ukuran audio terlalu besar (maksimal ~7 MB).' });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: `Transkripsikan ucapan di audio ini secara akurat dan rapi dalam ${language}. Tulis hanya teks transkrip tanpa komentar tambahan.`,
          },
        ],
        store: false,
      });

      const transcript = interaction.output_text?.trim() || '';
      if (!transcript) {
        res.status(422).json({ error: 'Tidak ada ucapan yang terdeteksi pada file audio.' });
        return;
      }
      res.json({ transcript });
    } catch (error) {
      handleApiError(res, error);
    }
  }
);

app.post('/api/ai/auto-transitions', async (req: Request, res: Response) => {
  try {
    const projectTitle = sanitizeString(req.body?.projectTitle, 140, 'Proyek Video');
    const colorFilter = sanitizeString(req.body?.colorFilter, 40, 'natural');
    const aspectRatio = sanitizeString(req.body?.aspectRatio, 10, '16:9');
    const moodFilter = sanitizeString(req.body?.moodFilter, 24, 'all');
    const language = getLangName(req.body?.language);
    const scenesInput = Array.isArray(req.body?.scenes) ? req.body.scenes.slice(0, 20) : [];

    if (scenesInput.length < 2) {
      res.status(400).json({ error: 'Minimal dibutuhkan 2 adegan untuk mendeteksi perubahan antar klip.' });
      return;
    }

    const moodGuide: Record<string, string> = {
      cinematic: 'Utamakan gaya sinematik elegan: cinema-curtain, light-leak, blur-dissolve, wipe-circle, dan fade.',
      energetic: 'Utamakan transisi berenergi tinggi: whip-pan, spin-zoom, glitch-split, flash, dan zoom.',
      minimal: 'Utamakan transisi bersih & profesional: fade, blur-dissolve, wipe-left, slide-left, dan cut.',
      all: 'Kombinasikan seluruh 14 transisi secara cerdas sesuai lompatan visual, warna, dan tempo antar klip.',
    };

    const sanitizedScenes = scenesInput.map((s: Record<string, unknown>, idx: number) => ({
      sceneId: sanitizeString(s?.sceneId, 80, `scene-${idx}`),
      index: idx,
      headline: sanitizeString(s?.headline, 120),
      subtitle: sanitizeString(s?.subtitle, 180),
      stickerLabel: sanitizeString(s?.stickerLabel, 40),
      durationSec: Math.max(1, Math.min(20, Number(s?.durationSec) || 4)),
      motion: sanitizeString(s?.motion, 24, 'ken-burns'),
      effect: sanitizeString(s?.effect, 24, 'none'),
      avgLuminance: Number(s?.avgLuminance ?? 0.5),
      saturation: Number(s?.saturation ?? 0.4),
      warmth: Number(s?.warmth ?? 0),
      visualDelta: Math.max(0, Math.min(100, Number(s?.visualDelta ?? 50))),
      luminanceJump: Number(s?.luminanceJump ?? 0),
      colorShift: Math.max(0, Math.min(100, Number(s?.colorShift ?? 40))),
    }));

    const validTransitions = [
      'fade',
      'slide-left',
      'slide-right',
      'zoom',
      'flash',
      'cut',
      'wipe-left',
      'wipe-circle',
      'spin-zoom',
      'whip-pan',
      'glitch-split',
      'light-leak',
      'cinema-curtain',
      'blur-dissolve',
    ];

    const data = await runStructuredJson<{
      directorSummary: string;
      detectedCuts: Array<{
        sceneId: string;
        changeType: string;
        changeScore: number;
        transition: string;
        transitionDuration: number;
        transitionEasing: string;
        reason: string;
      }>;
    }>(
      `Analisis perubahan adegan untuk proyek "${projectTitle}" (rasio ${aspectRatio}, filter warna ${colorFilter}). Bahasa alasan: ${language}.
Arahan gaya filter: ${moodGuide[moodFilter] || moodGuide.all}

Berikut data hasil pengukuran visual & konteks teks tiap klip secara berurutan:
${JSON.stringify(sanitizedScenes, null, 2)}

Tugas Anda:
1. Untuk setiap klip (jumlah item di detectedCuts harus sama persis dengan jumlah klip input dan mempertahankan sceneId yang sama):
   - Deteksi jenis perubahan adegan dari klip sebelumnya ke klip ini (changeType: "pembuka" untuk klip pertama, atau "kontras-tinggi" | "perubahan-warna" | "tempo-cepat" | "transisi-halus").
   - Berikan changeScore (0-100) yang mencerminkan seberapa kuat perpindahan visual/naratifnya.
   - Pilih transition terbaik dari enum yang tersedia (hindari mengulang transisi persis sama secara berturut-turut kecuali memang sangat cocok).
   - Atur transitionDuration antara 0.25 hingga 1.1 detik.
   - Pilih transitionEasing: "smooth", "snappy", atau "dramatic".
   - Tulis reason singkat (maksimal 14 kata) mengapa transisi itu cocok untuk perubahan adegan tersebut.
2. Tulis directorSummary (1 kalimat ringkas) tentang ritme keseluruhan transisi.`,
      'Anda adalah editor film dan sutradara motion graphics senior. Anda membaca delta kecerahan (luminanceJump), perubahan warna (colorShift), skor perubahan visual (visualDelta), durasi, dan konteks cerita untuk menentukan transisi sinematik yang mulus dan menjaga retensi penonton.',
      {
        type: 'object',
        properties: {
          directorSummary: { type: 'string' },
          detectedCuts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sceneId: { type: 'string' },
                changeType: {
                  type: 'string',
                  enum: ['pembuka', 'kontras-tinggi', 'perubahan-warna', 'tempo-cepat', 'transisi-halus'],
                },
                changeScore: { type: 'integer' },
                transition: {
                  type: 'string',
                  enum: validTransitions,
                },
                transitionDuration: { type: 'number' },
                transitionEasing: {
                  type: 'string',
                  enum: ['smooth', 'snappy', 'dramatic'],
                },
                reason: { type: 'string' },
              },
              required: [
                'sceneId',
                'changeType',
                'changeScore',
                'transition',
                'transitionDuration',
                'transitionEasing',
                'reason',
              ],
            },
          },
        },
        required: ['directorSummary', 'detectedCuts'],
      }
    );

    const normalizedCuts = (data.detectedCuts || []).map((item) => ({
      ...item,
      changeScore: Math.max(0, Math.min(100, Math.round(Number(item.changeScore) || 0))),
      transition: validTransitions.includes(item.transition) ? item.transition : 'fade',
      transitionDuration: Math.max(0.2, Math.min(1.2, Number((Number(item.transitionDuration) || 0.55).toFixed(2)))),
      transitionEasing:
        item.transitionEasing === 'snappy' || item.transitionEasing === 'dramatic'
          ? item.transitionEasing
          : 'smooth',
    }));

    res.json({
      directorSummary: data.directorSummary,
      detectedCuts: normalizedCuts,
    });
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
    console.log(`Celeng Konten server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
