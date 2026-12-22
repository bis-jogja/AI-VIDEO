import React, { useMemo, useState } from 'react';
import { Check, Loader2, Play, Sparkles, Wand2 } from 'lucide-react';
import { SceneItem, TransitionEasing, TransitionType } from '../types/studio';
import { AutoTransitionMood, AutoTransitionSuggestion } from '../lib/api';

interface TransitionsPanelProps {
  scene: SceneItem;
  scenes: SceneItem[];
  onUpdateScene: (patch: Partial<SceneItem>) => void;
  onApplyToAll: (patch: Pick<SceneItem, 'transition' | 'transitionDuration' | 'transitionEasing'>) => void;
  onPreviewTransition: () => void;
  onPreviewSceneById: (sceneId: string) => void;
  onRunAutoDetect: (mood: AutoTransitionMood) => Promise<void>;
  onApplySuggestion: (suggestion: AutoTransitionSuggestion) => void;
  onApplyAllSuggestions: () => void;
  autoDetecting: boolean;
  autoError: string;
  autoSummary: string;
  autoSuggestions: AutoTransitionSuggestion[];
}

interface TransitionPresetMeta {
  id: TransitionType;
  label: string;
  category: 'Dasar' | 'Sinematik' | 'Energi';
  accent: string;
}

const TRANSITION_CATALOG: TransitionPresetMeta[] = [
  { id: 'fade', label: 'Cross Fade', category: 'Dasar', accent: 'from-slate-500 to-indigo-500' },
  { id: 'cut', label: 'Hard Cut', category: 'Dasar', accent: 'from-slate-700 to-slate-400' },
  { id: 'slide-left', label: 'Slide Kiri', category: 'Dasar', accent: 'from-sky-600 to-indigo-500' },
  { id: 'slide-right', label: 'Slide Kanan', category: 'Dasar', accent: 'from-indigo-500 to-sky-600' },
  { id: 'zoom', label: 'Zoom In', category: 'Dasar', accent: 'from-violet-600 to-fuchsia-500' },
  { id: 'flash', label: 'Flash Putih', category: 'Energi', accent: 'from-amber-200 to-white' },
  { id: 'wipe-left', label: 'Wipe Cahaya', category: 'Sinematik', accent: 'from-cyan-500 to-indigo-600' },
  { id: 'wipe-circle', label: 'Iris Reveal', category: 'Sinematik', accent: 'from-indigo-950 via-amber-400 to-indigo-950' },
  { id: 'cinema-curtain', label: 'Tirai Sinema', category: 'Sinematik', accent: 'from-slate-950 via-amber-500 to-slate-950' },
  { id: 'light-leak', label: 'Light Leak', category: 'Sinematik', accent: 'from-amber-400 via-orange-500 to-rose-500' },
  { id: 'blur-dissolve', label: 'Blur Dissolve', category: 'Sinematik', accent: 'from-teal-500 to-blue-600' },
  { id: 'spin-zoom', label: 'Spin Zoom', category: 'Energi', accent: 'from-purple-600 to-pink-500' },
  { id: 'whip-pan', label: 'Whip Pan', category: 'Energi', accent: 'from-emerald-500 to-cyan-500' },
  { id: 'glitch-split', label: 'Glitch Split', category: 'Energi', accent: 'from-cyan-400 via-slate-900 to-rose-500' },
];

const CHANGE_TYPE_LABELS: Record<AutoTransitionSuggestion['changeType'], string> = {
  pembuka: 'Pembuka',
  'kontras-tinggi': 'Kontras Tinggi',
  'perubahan-warna': 'Ganti Warna',
  'tempo-cepat': 'Tempo Cepat',
  'transisi-halus': 'Perpindahan Halus',
};

const EASING_LABELS: Record<TransitionEasing, string> = {
  smooth: 'Halus',
  snappy: 'Tajam',
  dramatic: 'Dramatis',
};

const LABEL_MAP = Object.fromEntries(TRANSITION_CATALOG.map((item) => [item.id, item.label])) as Record<
  TransitionType,
  string
>;

export const TransitionsPanel: React.FC<TransitionsPanelProps> = ({
  scene,
  scenes,
  onUpdateScene,
  onApplyToAll,
  onPreviewTransition,
  onPreviewSceneById,
  onRunAutoDetect,
  onApplySuggestion,
  onApplyAllSuggestions,
  autoDetecting,
  autoError,
  autoSummary,
  autoSuggestions,
}) => {
  const [moodFilter, setMoodFilter] = useState<AutoTransitionMood>('cinematic');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Dasar' | 'Sinematik' | 'Energi'>('Semua');

  const duration = scene.transitionDuration ?? 0.55;
  const easing: TransitionEasing = scene.transitionEasing ?? 'smooth';

  const filteredCatalog = useMemo(() => {
    if (categoryFilter === 'Semua') return TRANSITION_CATALOG;
    return TRANSITION_CATALOG.filter((item) => item.category === categoryFilter);
  }, [categoryFilter]);

  const sceneIndexById = useMemo(() => {
    const map = new Map<string, number>();
    scenes.forEach((s, i) => map.set(s.id, i));
    return map;
  }, [scenes]);

  return (
    <div className="space-y-4">
      {/* AI Automatic Scene-Change Transition Filter */}
      <div className="rounded-lg border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Filter Transisi Otomatis AI
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
              Deteksi perubahan warna, kecerahan, dan tempo antar klip lalu pilihkan transisi yang pas.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 p-0.5 bg-white/80 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-md">
          {[
            { id: 'all', label: 'Cerdas' },
            { id: 'cinematic', label: 'Sinema' },
            { id: 'energetic', label: 'Energi' },
            { id: 'minimal', label: 'Minimal' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMoodFilter(m.id as AutoTransitionMood)}
              className={`py-1 text-[11px] font-medium rounded transition-colors ${
                moodFilter === m.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={autoDetecting || scenes.length < 2}
          onClick={() => onRunAutoDetect(moodFilter)}
          className="w-full py-2 px-3 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          {autoDetecting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menganalisis {scenes.length} adegan...
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              Deteksi Perubahan Adegan
            </>
          )}
        </button>

        {scenes.length < 2 && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Tambahkan minimal 2 adegan di timeline untuk menjalankan deteksi otomatis.
          </p>
        )}

        {autoError && (
          <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-md px-2.5 py-2 leading-snug">
            {autoError}
          </p>
        )}

        {autoSuggestions.length > 0 && (
          <div className="space-y-2 pt-1.5 border-t border-indigo-200/70 dark:border-indigo-900/60">
            {autoSummary && (
              <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">
                {autoSummary}
              </p>
            )}
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
              {autoSuggestions.map((s) => {
                const idx = sceneIndexById.get(s.sceneId) ?? 0;
                const matchedScene = scenes.find((sc) => sc.id === s.sceneId);
                const applied =
                  matchedScene &&
                  matchedScene.transition === s.transition &&
                  Math.abs((matchedScene.transitionDuration ?? 0.55) - s.transitionDuration) < 0.03 &&
                  (matchedScene.transitionEasing ?? 'smooth') === s.transitionEasing;
                return (
                  <div
                    key={s.sceneId}
                    className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        {idx === 0 ? 'Adegan 1 (Masuk)' : `Klip ${idx} → ${idx + 1}`}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {CHANGE_TYPE_LABELS[s.changeType]} · {s.changeScore}%
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                      {LABEL_MAP[s.transition] || s.transition} · {s.transitionDuration.toFixed(2)}d ·{' '}
                      {EASING_LABELS[s.transitionEasing]}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {s.reason}
                    </p>
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onPreviewSceneById(s.sceneId)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Play className="w-2.5 h-2.5" />
                        Putar
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(applied)}
                        onClick={() => onApplySuggestion(s)}
                        className={`px-2 py-1 rounded text-[10px] font-medium inline-flex items-center gap-1 transition-colors ${
                          applied
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                            : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white'
                        }`}
                      >
                        {applied ? (
                          <>
                            <Check className="w-2.5 h-2.5" />
                            Dipakai
                          </>
                        ) : (
                          'Pakai'
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onApplyAllSuggestions}
              className="w-full py-1.5 px-2.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-[11px] font-medium transition-colors"
            >
              Terapkan Semua Rekomendasi AI ({autoSuggestions.length} Adegan)
            </button>
          </div>
        )}
      </div>

      {/* Header + Category Filter */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Pustaka Transisi ({filteredCatalog.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onPreviewTransition}
            className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-slate-800 dark:hover:bg-white"
          >
            <Play className="w-3 h-3" />
            Pratinjau
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          {(['Semua', 'Dasar', 'Sinematik', 'Energi'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`py-1 text-[11px] font-medium rounded-md transition-colors ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Transition Grid */}
      <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
        {filteredCatalog.map((item) => {
          const active = scene.transition === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onUpdateScene({ transition: item.id })}
              className={`group text-left rounded-lg border overflow-hidden transition-colors ${
                active
                  ? 'border-indigo-600 ring-1 ring-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-950/40'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div className={`h-7 w-full bg-gradient-to-r ${item.accent} relative`}>
                {active && (
                  <span className="absolute right-1.5 top-1.5 w-4 h-4 rounded-full bg-slate-950/80 text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-slate-900 dark:text-slate-100 truncate">
                  {item.label}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                  {item.category}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Duration & Easing */}
      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-700 dark:text-slate-300 font-medium">Durasi Perpindahan</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {duration.toFixed(2)}d
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={1.2}
            step={0.05}
            value={duration}
            onChange={(e) => onUpdateScene({ transitionDuration: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
        </div>

        <div className="space-y-1">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Kurva Gerak (Easing)
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
            {[
              { id: 'smooth', label: 'Halus' },
              { id: 'snappy', label: 'Tajam' },
              { id: 'dramatic', label: 'Dramatis' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateScene({ transitionEasing: opt.id as TransitionEasing })}
                className={`py-1.5 text-[11px] font-medium rounded-md transition-colors ${
                  easing === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() =>
          onApplyToAll({
            transition: scene.transition,
            transitionDuration: duration,
            transitionEasing: easing,
          })
        }
        className="w-full py-2 px-3 rounded-lg border border-indigo-600/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-xs font-medium transition-colors"
      >
        Terapkan Gaya Ini ke Semua {scenes.length} Adegan
      </button>
    </div>
  );
};
