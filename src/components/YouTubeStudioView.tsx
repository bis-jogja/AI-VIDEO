import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  Send,
  TrendingUp,
} from 'lucide-react';
import {
  AbTest,
  CommentEntry,
  LanguageCode,
  TrendTopicItem,
  YouTubeSeoResult,
} from '../types/studio';
import {
  analyzeCommentWithAi,
  generateTrends,
  generateYouTubeSeo,
} from '../lib/api';
import {
  SAMPLE_PERFORMANCE_SERIES,
  SAMPLE_RETENTION_DATA,
} from '../lib/defaultData';
import { makeSafeId } from '../lib/firebase';

interface YouTubeStudioViewProps {
  language: LanguageCode;
  ownerId: string;
  abTests: AbTest[];
  comments: CommentEntry[];
  onSaveAbTest: (test: AbTest) => Promise<void>;
  onSaveComment: (comment: CommentEntry) => Promise<void>;
}

export const YouTubeStudioView: React.FC<YouTubeStudioViewProps> = ({
  language,
  ownerId,
  abTests,
  comments,
  onSaveAbTest,
  onSaveComment,
}) => {
  const [subTab, setSubTab] = useState<'analytics' | 'seo' | 'trends' | 'ab' | 'comments'>('analytics');

  // SEO state
  const [seoTopic, setSeoTopic] = useState('Dokumenter 4K Pesona Nusantara: Bali & Raja Ampat');
  const [seoScript, setSeoScript] = useState('');
  const [seoLoading, setSeoLoading] = useState(false);
  const [seoError, setSeoError] = useState('');
  const [seoResult, setSeoResult] = useState<YouTubeSeoResult | null>(null);
  const [copiedText, setCopiedText] = useState('');

  // Trends state
  const [trendNiche, setTrendNiche] = useState('Teknologi, AI & Kreativitas Digital');
  const [trendRegion, setTrendRegion] = useState('Indonesia');
  const [trendLoading, setTrendLoading] = useState(false);
  const [trendError, setTrendError] = useState('');
  const [trendOverview, setTrendOverview] = useState('');
  const [trendTopics, setTrendTopics] = useState<TrendTopicItem[]>([]);

  // A/B Test creation state
  const [newTestName, setNewTestName] = useState('');
  const [newVarA, setNewVarA] = useState('');
  const [newVarB, setNewVarB] = useState('');

  // Comment assistant state
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentVideo, setCommentVideo] = useState('Dokumenter Singkat: Pesona Nusantara 4K');
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentError, setCommentError] = useState('');

  const handleRunSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seoTopic.trim()) return;
    setSeoLoading(true);
    setSeoError('');
    try {
      const res = await generateYouTubeSeo({
        topic: seoTopic.trim(),
        script: seoScript.trim(),
        language,
      });
      setSeoResult(res);
    } catch (err) {
      setSeoError(err instanceof Error ? err.message : 'Gagal menjalankan optimasi SEO.');
    } finally {
      setSeoLoading(false);
    }
  };

  const handleRunTrends = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trendNiche.trim()) return;
    setTrendLoading(true);
    setTrendError('');
    try {
      const res = await generateTrends({
        niche: trendNiche.trim(),
        region: trendRegion,
        language,
      });
      setTrendOverview(res.overview);
      setTrendTopics(res.topics || []);
    } catch (err) {
      setTrendError(err instanceof Error ? err.message : 'Gagal menganalisis tren.');
    } finally {
      setTrendLoading(false);
    }
  };

  const handleCreateAbTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTestName.trim() || !newVarA.trim() || !newVarB.trim()) return;
    await onSaveAbTest({
      id: makeSafeId('ab'),
      ownerId,
      name: newTestName.trim().slice(0, 120),
      variantATitle: newVarA.trim().slice(0, 140),
      variantBTitle: newVarB.trim().slice(0, 140),
      variantAColor: '#4f46e5',
      variantBColor: '#d97706',
      impressionsA: 0,
      clicksA: 0,
      impressionsB: 0,
      clicksB: 0,
      status: 'running',
    });
    setNewTestName('');
    setNewVarA('');
    setNewVarB('');
  };

  const handleAnalyzeComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setCommentLoading(true);
    setCommentError('');
    try {
      const res = await analyzeCommentWithAi({
        commentText: commentText.trim(),
        videoTitle: commentVideo.trim(),
        authorName: commentAuthor.trim() || 'Penonton',
        language,
      });
      await onSaveComment({
        id: makeSafeId('cmt'),
        ownerId,
        videoTitle: commentVideo.trim().slice(0, 140) || 'Video Studio',
        authorName: (commentAuthor.trim() || 'Penonton').slice(0, 80),
        commentText: commentText.trim().slice(0, 1000),
        sentiment: res.sentiment,
        sentimentReason: res.sentimentReason.slice(0, 300),
        aiReply: res.aiReply.slice(0, 1000),
        status: 'pending',
      });
      setCommentAuthor('');
      setCommentText('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Gagal menganalisis komentar.');
    } finally {
      setCommentLoading(false);
    }
  };

  const copyToClipboard = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedText(key);
    window.setTimeout(() => setCopiedText(''), 1800);
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            YouTube Studio &amp; Analitik Kreator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Retensi penonton, optimasi judul/tag/thumbnail SEO, cek kelayakan monetisasi, radar tren, uji A/B, dan asisten komentar AI.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto">
          {[
            { id: 'analytics', label: 'Performa & Retensi' },
            { id: 'seo', label: 'SEO & Monetisasi' },
            { id: 'trends', label: 'Tren Viral' },
            { id: 'ab', label: 'Uji A/B' },
            { id: 'comments', label: 'Komentar & Sentimen' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Ringkasan mingguan (data referensi contoh sebelum sinkronisasi laporan kanal YouTube Anda).
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            {[
              { label: 'Total Tayangan (7h)', value: '38.500', sub: 'Referensi pola mingguan' },
              { label: 'Jam Tonton (7h)', value: '1.797 jam', sub: 'Target YPP: 4.000 jam/thn' },
              { label: 'Rata-rata CTR', value: '8,0%', sub: 'Thumbnail kontras tinggi' },
              { label: 'Retensi 30 Detik', value: '71%', sub: 'Hook pembuka 3 detik aktif' },
            ].map((stat) => (
              <div key={stat.label} className="p-5 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {stat.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Kurva Retensi Penonton (%)
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Video vs Rata-rata Niche
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={SAMPLE_RETENTION_DATA}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="detik" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="retensi"
                      name="Proyek Anda (%)"
                      stroke="#4f46e5"
                      fill="#4f46e5"
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="rataRata"
                      name="Rata-rata Niche (%)"
                      stroke="#94a3b8"
                      fill="#94a3b8"
                      fillOpacity={0.08}
                      strokeWidth={1.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Tayangan Harian (7 Hari Terakhir)
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Puncak: Sabtu 19.00 WIB
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={SAMPLE_PERFORMANCE_SERIES}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="hari" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="tayangan" name="Tayangan" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'seo' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRunSeo}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Optimasi Judul, Tag, Hak Cipta &amp; Monetisasi
            </h2>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Topik / Judul Awal
              </label>
              <input
                type="text"
                value={seoTopic}
                onChange={(e) => setSeoTopic(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ringkasan / Skrip (Opsional)
              </label>
              <textarea
                rows={4}
                value={seoScript}
                onChange={(e) => setSeoScript(e.target.value)}
                placeholder="Tempel ringkasan isi video untuk pemeriksaan keamanan monetisasi yang lebih akurat..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={seoLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {seoLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {seoLoading ? 'Menganalisis...' : 'Hasilkan Paket SEO & Audit'}
            </button>
            {seoError && <p className="text-xs text-red-600 dark:text-red-400">{seoError}</p>}
          </form>

          <div className="lg:col-span-7 space-y-4">
            {!seoResult ? (
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Masukkan topik video untuk mendapatkan 5 judul CTR terbaik, deskripsi SEO, tagar pencarian, konsep thumbnail, dan daftar periksa monetisasi YouTube.
              </div>
            ) : (
              <>
                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Rekomendasi Judul Terbaik
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {seoResult.titles.map((item, idx) => (
                      <div key={idx} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.angle} · {item.hookStrength}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(`t_${idx}`, item.title)}
                          className="text-xs text-slate-500 hover:text-indigo-600 shrink-0 inline-flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedText === `t_${idx}` ? 'Disalin' : 'Salin'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Deskripsi &amp; Tag SEO
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard('desc', `${seoResult.description}\n\nTags: ${seoResult.tags.join(', ')}`)
                      }
                      className="text-xs text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedText === 'desc' ? 'Disalin' : 'Salin Semua'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
                    {seoResult.description}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    Tag: {seoResult.tags.join(' · ')}
                  </p>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Pemeriksaan Hak Cipta &amp; Kesiapan Monetisasi
                  </h3>
                  <div className="space-y-2">
                    {seoResult.monetizationChecklist.map((chk, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium text-slate-800 dark:text-slate-200">{chk.item}</p>
                          <p className="text-slate-500 dark:text-slate-400">{chk.advice}</p>
                        </div>
                        <span
                          className={`whitespace-nowrap shrink-0 font-medium ${
                            chk.status === 'aman'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {chk.status === 'aman' ? 'Aman' : 'Perlu cek'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {subTab === 'trends' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRunTrends}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 grid md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-6 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Niche Konten
              </label>
              <input
                type="text"
                value={trendNiche}
                onChange={(e) => setTrendNiche(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-3 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Wilayah Audiens
              </label>
              <select
                value={trendRegion}
                onChange={(e) => setTrendRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="Indonesia">Indonesia (Nasional)</option>
                <option value="Jawa">Jawa</option>
                <option value="Sumatera">Sumatera</option>
                <option value="Bali & Nusa Tenggara">Bali &amp; Nusa Tenggara</option>
                <option value="Sulawesi & Timur">Sulawesi &amp; Timur</option>
                <option value="Global">Global</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={trendLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                {trendLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
                Analisis Tren
              </button>
            </div>
          </form>

          {trendError && <p className="text-sm text-red-600 dark:text-red-400">{trendError}</p>}
          {trendOverview && (
            <p className="text-sm text-slate-700 dark:text-slate-300">{trendOverview}</p>
          )}

          {trendTopics.length > 0 && (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {trendTopics.map((item, idx) => (
                <div
                  key={idx}
                  className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-2"
                >
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {item.format} · {item.bestUploadWindow}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.topic}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{item.audienceHook}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-500">{item.whyNow}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'ab' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateAbTest}
            className="lg:col-span-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Buat Eksperimen A/B Baru
            </h2>
            <input
              type="text"
              placeholder="Nama eksperimen"
              value={newTestName}
              onChange={(e) => setNewTestName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Judul Varian A"
              value={newVarA}
              onChange={(e) => setNewVarA(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Judul Varian B"
              value={newVarB}
              onChange={(e) => setNewVarB(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Mulai Uji A/B
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {abTests.map((test) => {
              const ctrA = test.impressionsA > 0 ? (test.clicksA / test.impressionsA) * 100 : 0;
              const ctrB = test.impressionsB > 0 ? (test.clicksB / test.impressionsB) * 100 : 0;
              const winner = ctrA === ctrB ? 'Seri' : ctrA > ctrB ? 'Varian A Unggul' : 'Varian B Unggul';

              return (
                <div
                  key={test.id}
                  className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {test.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Status: {test.status === 'running' ? 'Berjalan' : 'Selesai'} · {winner}
                      </p>
                    </div>
                    {test.status === 'running' && (
                      <button
                        type="button"
                        onClick={() => void onSaveAbTest({ ...test, status: 'completed' })}
                        className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Selesaikan
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-indigo-600 dark:text-indigo-400">Varian A</span>
                        <span className="tabular-nums">CTR {ctrA.toFixed(1)}%</span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200">{test.variantATitle}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>{test.clicksA} klik / {test.impressionsA} tayang</span>
                        {test.status === 'running' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveAbTest({
                                ...test,
                                impressionsA: test.impressionsA + 100,
                                clicksA: test.clicksA + 8,
                              })
                            }
                            className="text-indigo-600 dark:text-indigo-400 font-medium"
                          >
                            +100 data
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-amber-600 dark:text-amber-400">Varian B</span>
                        <span className="tabular-nums">CTR {ctrB.toFixed(1)}%</span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200">{test.variantBTitle}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>{test.clicksB} klik / {test.impressionsB} tayang</span>
                        {test.status === 'running' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveAbTest({
                                ...test,
                                impressionsB: test.impressionsB + 100,
                                clicksB: test.clicksB + 9,
                              })
                            }
                            className="text-amber-600 dark:text-amber-400 font-medium"
                          >
                            +100 data
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'comments' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAnalyzeComment}
            className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Analisis Sentimen &amp; Balasan Otomatis
            </h2>
            <input
              type="text"
              placeholder="Nama penonton (opsional)"
              value={commentAuthor}
              onChange={(e) => setCommentAuthor(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Judul video"
              value={commentVideo}
              onChange={(e) => setCommentVideo(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <textarea
              rows={4}
              placeholder="Tempel komentar penonton di sini..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={commentLoading || !commentText.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              {commentLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Analisis &amp; Buat Balasan
            </button>
            {commentError && <p className="text-xs text-red-600 dark:text-red-400">{commentError}</p>}
          </form>

          <div className="lg:col-span-7 space-y-3">
            {comments.map((cmt) => (
              <div
                key={cmt.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {cmt.authorName} · {cmt.videoTitle}
                  </span>
                  <span
                    className={`font-medium ${
                      cmt.sentiment === 'positive'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : cmt.sentiment === 'negative'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {cmt.sentiment === 'positive'
                      ? 'Positif'
                      : cmt.sentiment === 'negative'
                        ? 'Negatif'
                        : 'Netral'}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">“{cmt.commentText}”</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{cmt.sentimentReason}</p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                  <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    Draf balasan: {cmt.aiReply}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`c_${cmt.id}`, cmt.aiReply)}
                    className="text-xs text-indigo-600 dark:text-indigo-400 shrink-0"
                  >
                    {copiedText === `c_${cmt.id}` ? 'Disalin' : 'Salin'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
