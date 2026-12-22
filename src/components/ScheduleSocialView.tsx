import React, { useState } from 'react';
import {
  Calendar,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  LanguageCode,
  ScheduledPost,
  SocialPlatform,
  SocialTeaserItem,
} from '../types/studio';
import {
  AUDIENCE_HEATMAP_DAYS,
  AUDIENCE_HEATMAP_HOURS,
  AUDIENCE_HEATMAP_VALUES,
} from '../lib/defaultData';
import { generateSocialTeasers } from '../lib/api';
import { makeSafeId } from '../lib/firebase';

interface ScheduleSocialViewProps {
  language: LanguageCode;
  ownerId: string;
  schedules: ScheduledPost[];
  onSaveSchedule: (post: ScheduledPost) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const PLATFORMS: SocialPlatform[] = [
  'YouTube',
  'YouTube Shorts',
  'TikTok',
  'Instagram Reels',
  'Facebook Reels',
  'X',
];

const PLATFORM_URLS: Record<SocialPlatform, string> = {
  YouTube: 'https://studio.youtube.com/',
  'YouTube Shorts': 'https://studio.youtube.com/',
  TikTok: 'https://www.tiktok.com/creator-center/upload',
  'Instagram Reels': 'https://www.instagram.com/',
  'Facebook Reels': 'https://business.facebook.com/',
  X: 'https://x.com/compose/tweet',
};

export const ScheduleSocialView: React.FC<ScheduleSocialViewProps> = ({
  language,
  ownerId,
  schedules,
  onSaveSchedule,
  onDeleteSchedule,
}) => {
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('YouTube');
  const [scheduledAt, setScheduledAt] = useState('2026-12-25T19:00');
  const [timezone, setTimezone] = useState<'WIB' | 'WITA' | 'WIT'>('WIB');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('#CelengKonten #KreatorIndonesia');

  const [teaserTitle, setTeaserTitle] = useState('Pesona Nusantara 4K — Episode 1');
  const [teaserSummary, setTeaserSummary] = useState('Perjalanan visual dari Jakarta senja menuju Raja Ampat.');
  const [teaserLoading, setTeaserLoading] = useState(false);
  const [teaserError, setTeaserError] = useState('');
  const [teasers, setTeasers] = useState<SocialTeaserItem[]>([]);
  const [copiedKey, setCopiedKey] = useState('');

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onSaveSchedule({
      id: makeSafeId('sch'),
      ownerId,
      title: title.trim().slice(0, 140),
      platform,
      scheduledAt,
      timezone,
      caption: caption.trim().slice(0, 1500),
      hashtags: hashtags.trim().slice(0, 400),
      status: 'scheduled',
      optimalSlot: scheduledAt.includes('19:') || scheduledAt.includes('20:') || scheduledAt.includes('12:'),
    });
    setTitle('');
    setCaption('');
  };

  const handleGenerateTeasers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teaserTitle.trim()) return;
    setTeaserLoading(true);
    setTeaserError('');
    try {
      const res = await generateSocialTeasers({
        title: teaserTitle.trim(),
        summary: teaserSummary.trim(),
        language,
      });
      setTeasers(res.teasers || []);
    } catch (err) {
      setTeaserError(err instanceof Error ? err.message : 'Gagal membuat teaser sosial.');
    } finally {
      setTeaserLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Jadwal Unggah Optimal &amp; Distribusi Sosial
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Pilih jam penonton paling aktif, buat teaser lintas platform otomatis, dan kelola antrean unggahan YouTube, TikTok, Reels, dan X.
        </p>
      </div>

      {/* Optimal Audience Heatmap */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Peta Waktu Penonton Aktif (WIB)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Rekomendasi unggah utama: Kamis–Minggu, 19.00–21.00 WIB
          </span>
        </div>

        <table className="w-full min-w-[560px] text-xs border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-12 text-left text-slate-400 font-normal">Hari</th>
              {AUDIENCE_HEATMAP_HOURS.map((hr) => (
                <th key={hr} className="text-center text-slate-400 font-mono font-normal">
                  {hr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AUDIENCE_HEATMAP_DAYS.map((day, dIdx) => (
              <tr key={day}>
                <td className="text-slate-600 dark:text-slate-300 font-medium">{day}</td>
                {AUDIENCE_HEATMAP_VALUES[dIdx].map((val, hIdx) => (
                  <td
                    key={hIdx}
                    className={`h-7 rounded ${
                      val === 5
                        ? 'bg-indigo-600'
                        : val === 4
                          ? 'bg-indigo-400 dark:bg-indigo-500/70'
                          : val === 3
                            ? 'bg-indigo-200 dark:bg-indigo-700/50'
                            : val === 2
                              ? 'bg-slate-200 dark:bg-slate-800'
                              : 'bg-slate-100 dark:bg-slate-900'
                    }`}
                    title={`${day} ${AUDIENCE_HEATMAP_HOURS[hIdx]}:00 WIB — tingkat aktivitas ${val}/5`}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Teaser Generator */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Pembuat Teaser Otomatis Lintas Platform
        </h2>
        <form onSubmit={handleGenerateTeasers} className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Judul Video Utama
            </label>
            <input
              type="text"
              value={teaserTitle}
              onChange={(e) => setTeaserTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="md:col-span-5 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Ringkasan Singkat
            </label>
            <input
              type="text"
              value={teaserSummary}
              onChange={(e) => setTeaserSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={teaserLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {teaserLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Buat Teaser
            </button>
          </div>
        </form>
        {teaserError && <p className="text-xs text-red-600 dark:text-red-400">{teaserError}</p>}

        {teasers.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {teasers.map((ts, idx) => (
              <div
                key={idx}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2 flex flex-col"
              >
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {ts.platform}
                </p>
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">{ts.hook}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 flex-1">{ts.caption}</p>
                <p className="text-[11px] text-slate-500">{ts.hashtags}</p>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      void onSaveSchedule({
                        id: makeSafeId('sch'),
                        ownerId,
                        title: `${teaserTitle} (${ts.platform})`.slice(0, 140),
                        platform: ts.platform,
                        scheduledAt,
                        timezone,
                        caption: `${ts.hook}\n${ts.caption}`.slice(0, 1400),
                        hashtags: ts.hashtags.slice(0, 400),
                        status: 'scheduled',
                        optimalSlot: true,
                      });
                    }}
                    className="flex-1 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                  >
                    Jadwalkan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(`${ts.hook}\n\n${ts.caption}\n\n${ts.hashtags}`);
                      setCopiedKey(`ts_${idx}`);
                      window.setTimeout(() => setCopiedKey(''), 1800);
                    }}
                    className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    title="Salin"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {copiedKey === `ts_${idx}` && (
                    <span className="text-[11px] text-emerald-600">Disalin</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Schedule Form & Queue */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddSchedule}
          className="lg:col-span-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tambah Jadwal Unggah
            </h2>
          </div>

          <input
            type="text"
            placeholder="Judul video atau teaser"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value as 'WIB' | 'WITA' | 'WIT')}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="WIB">WIB</option>
              <option value="WITA">WITA</option>
              <option value="WIT">WIT</option>
            </select>
          </div>

          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
          />

          <textarea
            rows={3}
            placeholder="Caption atau deskripsi singkat"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />

          <input
            type="text"
            placeholder="Tagar"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Simpan ke Jadwal
          </button>
        </form>

        <div className="lg:col-span-8 space-y-3">
          {schedules.length === 0 ? (
            <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada jadwal unggah. Tambahkan dari formulir di samping atau hasil teaser otomatis.
            </div>
          ) : (
            schedules.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.platform}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {item.scheduledAt.replace('T', ' ')} {item.timezone}
                    </span>
                    {item.optimalSlot && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Jam optimal
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  {item.caption && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {item.caption}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={PLATFORM_URLS[item.platform]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    Buka {item.platform}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void onDeleteSchedule(item.id)}
                    aria-label="Hapus jadwal"
                    className="p-2 rounded-md border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
