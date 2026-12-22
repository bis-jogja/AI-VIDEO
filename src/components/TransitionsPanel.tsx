import React from 'react';
import { Check, Play, Sparkles } from 'lucide-react';
import { SceneItem, TransitionEasing, TransitionType } from '../types/studio';

interface TransitionsPanelProps {
  scene: SceneItem;
  sceneCount: number;
  onUpdateScene: (patch: Partial<SceneItem>) => void;
  onApplyToAll: (patch: Pick<SceneItem, 'transition' | 'transitionDuration' | 'transitionEasing'>) => void;
  onPreviewTransition: () => void;
}

interface TransitionPresetMeta {
  id: TransitionType;
  label: string;
  category: 'Dasar' | 'Sinematik' | 'Energi';
  accent: string;
  previewStyle: string;
}

const TRANSITION_CATALOG: TransitionPresetMeta[] = [
  { id: 'fade', label: 'Cross Fade', category: 'Dasar', accent: 'from-slate-500 to-indigo-500', previewStyle: 'opacity-80' },
  { id: 'cut', label: 'Hard Cut', category: 'Dasar', accent: 'from-slate-700 to-slate-400', previewStyle: '' },
  { id: 'slide-left', label: 'Slide Kiri', category: 'Dasar', accent: 'from-sky-600 to-indigo-500', previewStyle: '' },
  { id: 'slide-right', label: 'Slide Kanan', category: 'Dasar', accent: 'from-indigo-500 to-sky-600', previewStyle: '' },
  { id: 'zoom', label: 'Zoom In', category: 'Dasar', accent: 'from-violet-600 to-fuchsia-500', previewStyle: '' },
  { id: 'flash', label: 'Flash Putih', category: 'Energi', accent: 'from-amber-200 to-white', previewStyle: '' },
  { id: 'wipe-left', label: 'Wipe Cahaya', category: 'Sinematik', accent: 'from-cyan-500 to-indigo-600', previewStyle: '' },
  { id: 'wipe-circle', label: 'Iris Reveal', category: 'Sinematik', accent: 'from-indigo-950 via-amber-400 to-indigo-950', previewStyle: '' },
  { id: 'cinema-curtain', label: 'Tirai Sinema', category: 'Sinematik', accent: 'from-slate-950 via-amber-500 to-slate-950', previewStyle: '' },
  { id: 'light-leak', label: 'Light Leak', category: 'Sinematik', accent: 'from-amber-400 via-orange-500 to-rose-500', previewStyle: '' },
  { id: 'blur-dissolve', label: 'Blur Dissolve', category: 'Sinematik', accent: 'from-teal-500 to-blue-600', previewStyle: '' },
  { id: 'spin-zoom', label: 'Spin Zoom', category: 'Energi', accent: 'from-purple-600 to-pink-500', previewStyle: '' },
  { id: 'whip-pan', label: 'Whip Pan', category: 'Energi', accent: 'from-emerald-500 to-cyan-500', previewStyle: '' },
  { id: 'glitch-split', label: 'Glitch Split', category: 'Energi', accent: 'from-cyan-400 via-slate-900 to-rose-500', previewStyle: '' },
];

export const TransitionsPanel: React.FC<TransitionsPanelProps> = ({
  scene,
  sceneCount,
  onUpdateScene,
  onApplyToAll,
  onPreviewTransition,
}) => {
  const duration = scene.transitionDuration ?? 0.55;
  const easing: TransitionEasing = scene.transitionEasing ?? 'smooth';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Transisi Sinematik ({TRANSITION_CATALOG.length})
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

      {/* Transition Grid */}
      <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
        {TRANSITION_CATALOG.map((item) => {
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
              <div className={`h-8 w-full bg-gradient-to-r ${item.accent} relative`}>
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
        Terapkan ke Semua {sceneCount} Adegan
      </button>
    </div>
  );
};
