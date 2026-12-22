import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Loader2,
  Play,
  Save,
} from 'lucide-react';
import { FlowWorkflow, LanguageCode } from '../types/studio';
import { runFlowStepAi } from '../lib/api';

interface FlowAutomationViewProps {
  language: LanguageCode;
  workflow: FlowWorkflow;
  onSaveWorkflow: (wf: FlowWorkflow) => Promise<void>;
}

interface StepOutput {
  stepId: string;
  headline: string;
  summary: string;
  items: string[];
}

export const FlowAutomationView: React.FC<FlowAutomationViewProps> = ({
  language,
  workflow,
  onSaveWorkflow,
}) => {
  const [draft, setDraft] = useState<FlowWorkflow>(workflow);
  const [running, setRunning] = useState(false);
  const [activeStepId, setActiveStepId] = useState('');
  const [outputs, setOutputs] = useState<StepOutput[]>([]);
  const [error, setError] = useState('');
  const [savedNote, setSavedNote] = useState('');

  useEffect(() => {
    if (!running) {
      setDraft(workflow);
    }
  }, [workflow, running]);

  const toggleStep = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
    }));
  };

  const handleSave = async () => {
    setSavedNote('');
    await onSaveWorkflow(draft);
    setSavedNote('Alur tersimpan');
    window.setTimeout(() => setSavedNote(''), 2000);
  };

  const handleRunPipeline = async () => {
    const enabled = draft.steps.filter((s) => s.enabled);
    if (enabled.length === 0 || !draft.niche.trim()) return;

    setRunning(true);
    setError('');
    setOutputs([]);
    const collected: StepOutput[] = [];

    try {
      for (const step of enabled) {
        setActiveStepId(step.id);
        const res = await runFlowStepAi({
          stepType: step.type,
          niche: draft.niche.trim(),
          language: draft.language || language,
          videoCount: draft.videoCount,
        });
        const out: StepOutput = {
          stepId: step.id,
          headline: res.headline,
          summary: res.summary,
          items: res.items || [],
        };
        collected.push(out);
        setOutputs([...collected]);
      }

      const summary = `${collected.length} langkah selesai dijalankan untuk "${draft.niche}".`;
      const updated: FlowWorkflow = {
        ...draft,
        status: 'completed',
        lastRunSummary: summary.slice(0, 1900),
      };
      setDraft(updated);
      await onSaveWorkflow(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan alur otomatisasi.');
    } finally {
      setActiveStepId('');
      setRunning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Flow Otomatisasi Alur Kerja
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Rangkai dan jalankan otomatisasi riset tren, ide massal, adaptasi bahasa, audit hak cipta, SEO, hingga distribusi sosial dalam satu eksekusi.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {savedNote && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400">{savedNote}</span>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan Alur
          </button>
          <button
            type="button"
            onClick={() => void handleRunPipeline()}
            disabled={running}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Menjalankan...' : 'Jalankan Semua Langkah'}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pipeline Builder */}
        <div className="lg:col-span-5 space-y-4">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nama Alur Kerja
              </label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Niche Target
                </label>
                <input
                  type="text"
                  value={draft.niche}
                  onChange={(e) => setDraft({ ...draft, niche: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Target Video
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={draft.videoCount}
                  onChange={(e) =>
                    setDraft({ ...draft, videoCount: Math.max(1, Math.min(20, Number(e.target.value) || 5)) })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {draft.steps.map((step, idx) => {
              const done = outputs.some((o) => o.stepId === step.id);
              const isCurrent = activeStepId === step.id;
              return (
                <React.Fragment key={step.id}>
                  <button
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      step.enabled
                        ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                        : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        0{idx + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {step.label}
                      </span>
                    </div>
                    <span className="text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5">
                      {isCurrent && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />}
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                      <span className={step.enabled ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}>
                        {step.enabled ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </span>
                  </button>
                  {idx < draft.steps.length - 1 && (
                    <div className="flex justify-center">
                      <ArrowDown className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Right: Execution Output Stream */}
        <div className="lg:col-span-7 space-y-4">
          {error && (
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {outputs.length === 0 ? (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Siap menjalankan pipeline produksi
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Klik langkah di sebelah kiri untuk mengaktifkan atau menonaktifkan tahapan, lalu tekan Jalankan Semua Langkah untuk menghasilkan output nyata secara berurutan.
              </p>
              {draft.lastRunSummary && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 pt-2">
                  Eksekusi terakhir: {draft.lastRunSummary}
                </p>
              )}
            </div>
          ) : (
            outputs.map((out, idx) => (
              <div
                key={out.stepId}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {idx + 1}. {out.headline}
                  </h3>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">Selesai</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {out.summary}
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {out.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
